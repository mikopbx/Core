<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

namespace MikoPBX\PBXCoreREST\Lib\System;

use MikoPBX\Common\Library\Auth\AuthEpoch;
use MikoPBX\Common\Models\AsteriskManagerUsers;
use MikoPBX\Common\Models\AsteriskRestUsers;
use MikoPBX\Common\Models\CallQueueMembers;
use MikoPBX\Common\Models\CallQueues;
use MikoPBX\Common\Models\CustomFiles;
use MikoPBX\Common\Models\ExtensionForwardingRights;
use MikoPBX\Common\Models\Extensions;
use MikoPBX\Common\Models\Iax;
use MikoPBX\Common\Models\IncomingRoutingTable;
use MikoPBX\Common\Models\IvrMenu;
use MikoPBX\Common\Models\IvrMenuActions;
use MikoPBX\Common\Models\NetworkFilters;
use MikoPBX\Common\Models\OutgoingRoutingTable;
use MikoPBX\Common\Models\OutWorkTimes;
use MikoPBX\Common\Models\PbxExtensionModules;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Common\Models\Sip;
use MikoPBX\Common\Models\SoundFiles;
use MikoPBX\Common\Models\UserPasskeys;
use MikoPBX\Common\Models\Users;
use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Core\Asterisk\CdrDb;
use MikoPBX\Core\Asterisk\Configs\Generators\CodecSync;
use MikoPBX\Core\Asterisk\Configs\MusicOnHoldConf;
use MikoPBX\Core\System\Directories;
use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Upgrade\UpdateDatabase;
use MikoPBX\Core\System\Util;
use MikoPBX\Core\System\System;
use MikoPBX\Core\System\Configs\MonitConf;
use MikoPBX\Core\System\Configs\CronConf;
use MikoPBX\Core\System\Configs\IptablesConf;
use MikoPBX\Core\System\Configs\SyslogConf;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use MikoPBX\PBXCoreREST\Services\TokenValidationService;
use Phalcon\Di\Di;
use Phalcon\Di\Injectable;

/**
 * Returns MikoPBX into default settings stage without any extensions, providers, cdr and sound files
 *
 * @package MikoPBX\PBXCoreREST\Lib\System
 */
class RestoreDefaultSettingsAction extends Injectable
{
    private static ?SystemMaintenanceEvents $eventPublisher = null;
    /**
     * Restore default system settings with optional async progress reporting
     *
     * @param string $asyncChannelId Optional channel ID for WebSocket events
     * @return PBXApiResult An object containing the result of the API call.
     */
    public static function main(string $asyncChannelId = ''): PBXApiResult
    {
        $res            = new PBXApiResult();
        $res->processor = __METHOD__;
        $di             = DI::getDefault();
        if ($di === null) {
            $res->messages[] = 'Error on DI initialize';
            return $res;
        }

        // Enable WAL mode for SQLite to prevent database locking during mass deletions
        // WAL (Write-Ahead Logging) allows concurrent readers while writer is active
        // This is CRITICAL for avoiding "database is locked" errors during cleanup
        try {
            $db = $di->get('db');
            $db->execute('PRAGMA journal_mode=WAL');
            $db->execute('PRAGMA busy_timeout=30000');  // 30 seconds timeout for lock acquisition
            SystemMessages::sysLogMsg(__METHOD__, 'SQLite WAL mode enabled for cleanup operation', LOG_INFO);
        } catch (\Exception $e) {
            SystemMessages::sysLogMsg(__METHOD__, 'Failed to enable WAL mode: ' . $e->getMessage(), LOG_WARNING);
            // Continue anyway - not critical
        }

        // Initialize event publisher if channel ID provided
        if (!empty($asyncChannelId)) {
            self::$eventPublisher = new SystemMaintenanceEvents($asyncChannelId);
        }

        // First step, after the busy timeout is set: end every admin session (#1235).
        // Requests already authorized finish; any token issued before this point, or by a refresh
        // racing it, is rejected from now on.
        // Without it the reset would wipe the data and leave old sessions alive: stop before deleting.
        $epochError = '';
        if (!AuthEpoch::bump($epochError)) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Factory reset aborted: failed to revoke admin sessions (AuthEpoch): ' . $epochError,
                LOG_ERR
            );
            $res->messages['error'][] = 'Factory reset aborted: failed to revoke admin sessions';
            $res->httpCode = 500;
            // The delete-all modal restores itself only on a failed final stage
            self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_FINAL, [
                'progress' => 100,
                'result' => false,
                'messages' => $res->messages['error'],
            ]);
            return $res;
        }

        // API keys go first: if they cannot be deleted, stop while the other data is still in place.
        $keysError = '';
        if (!self::deleteApiKeys($keysError)) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Factory reset aborted: failed to delete API keys: ' . $keysError,
                LOG_ERR
            );
            $res->messages['error'][] = 'Factory reset aborted: failed to delete API keys';
            $res->httpCode = 500;
            self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_FINAL, [
                'progress' => 100,
                'result' => false,
                'messages' => $res->messages['error'],
            ]);
            return $res;
        }

        $rm     = Util::which('rm');

        // Stage: Prepare
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_PREPARE, [
            'messageKey' => 'gs_DeleteAllStageStarting',
            'progress' => 0
        ]);

        // Stop monit to prevent service restarts during cleanup
        self::stopMonit();

        // Change incoming rule to default action
        IncomingRoutingTable::resetDefaultRoute();

        // Stage: Clean database tables
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_CLEAN_TABLES, [
            'messageKey' => 'gs_DeleteAllStageCleaningTables',
            'progress' => 10
        ]);

        // STEP 1: Pre-cleaning - clear all foreign key references to sound files
        // This prevents RESTRICT violations when deleting SoundFiles later
        self::preCleaning($res);

        // STEP 2: Clean main tables (CallQueues, IvrMenu, OutWorkTimes, IncomingRoutingTable, etc.)
        self::cleaningMainTables($res);

        // STEP 3: Clean other extensions (deletes Extensions with circular dependencies)
        self::cleaningOtherExtensions($res);

        // Stage: Clean files
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_CLEAN_FILES, [
            'messageKey' => 'gs_DeleteAllStageCleaningFiles',
            'progress' => 30
        ]);

        // STEP 4: Clean sound files LAST - after all references are deleted
        // SoundFiles has RESTRICT relations to CallQueues, OutWorkTimes, IvrMenu, IncomingRoutingTable
        // All these tables are already cleaned in previous steps, so deletion should succeed
        self::cleaningSoundFiles($res);

        self::cleaningBackups();
        self::cleaningFail2Ban();

        // Stage: Clean logs
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_CLEAN_LOGS, [
            'messageKey' => 'gs_DeleteAllStageCleaningLogs',
            'progress' => 50
        ]);
        self::cleaningSystemLogs();

        // Stage: Delete modules
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_CLEAN_MODULES, [
            'messageKey' => 'gs_DeleteAllStageRemovingModules',
            'progress' => 60
        ]);

        // Delete module records from database
        // #1503: here and below, read all rows before the first write, see CodecSync::applyDefaultCodecSet()
        $records = PbxExtensionModules::find();
        foreach (iterator_to_array($records, false) as $record) {
            if (! $record->delete()) {
                $res->messages[] = $record->getMessages();
                $res->success    = false;
            }
        }

        // Delete ALL content in custom_modules directory
        $mediaMountPoint = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);
        $customModulesDir = $mediaMountPoint . '/mikopbx/custom_modules/';

        if (file_exists($customModulesDir)) {
            // Get all items in the directory
            $items = glob($customModulesDir . '*');

            foreach ($items as $item) {
                // Remove everything - files and directories
                if (is_dir($item)) {
                    Processes::mwExec("$rm -rf " . escapeshellarg($item));
                } else {
                    unlink($item);
                }
            }
        }

        // Stage: Reset PBX settings
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_RESET_SETTINGS, [
            'messageKey' => 'gs_DeleteAllStageResettingSettings',
            'progress' => 80
        ]);

        // Reset PBXSettings
        $defaultValues = PbxSettings::getDefaultArrayValues();
        $fixedKeys = [
            PbxSettings::PBX_NAME,
            PbxSettings::PBX_DESCRIPTION,
            PbxSettings::PBX_LICENSE,
            PbxSettings::SSH_PORT,               // Keep SSH port
            PbxSettings::SSH_PASSWORD,
            PbxSettings::SSH_RSA_KEY,
            PbxSettings::SSH_DSS_KEY,
            PbxSettings::SSH_ID_RSA,
            PbxSettings::SSH_ID_RSA_PUB,
            PbxSettings::SSH_AUTHORIZED_KEYS,
            PbxSettings::SSH_ECDSA_KEY,
            PbxSettings::SSH_LANGUAGE,
            PbxSettings::WEB_PORT,               // Keep web port
            PbxSettings::WEB_HTTPS_PORT,         // Keep HTTPS port
            PbxSettings::WEB_HTTPS_PUBLIC_KEY,
            PbxSettings::WEB_HTTPS_PRIVATE_KEY,
            PbxSettings::REDIRECT_TO_HTTPS,
            PbxSettings::PBX_LANGUAGE,
            PbxSettings::PBX_VERSION,
            PbxSettings::WEB_ADMIN_LOGIN,
            PbxSettings::WEB_ADMIN_PASSWORD,
            PbxSettings::WEB_ADMIN_LANGUAGE,
            PbxSettings::AUTH_EPOCH,             // Never go back to an older session generation
            PbxSettings::API_KEYS_LOCKED,        // Removed at boot, see deleteApiKeys()
        ];
        foreach ($defaultValues as $key => $defaultValue) {
            if (in_array($key, $fixedKeys, true)) {
                continue;
            }
            $record = PbxSettings::findFirstByKey($key);
            if ($record === null) {
                $record = new PbxSettings();
                $record->key = $key;
            }
            $record->value = $defaultValue;
            $record->save();
        }

        // Reset codecs to the canonical default set (single source of truth in CodecSync)
        CodecSync::applyDefaultCodecSet();

        // #1273: store "all networks" again, otherwise the first new rule closes the station.
        // After module removal and settings reset, so only core categories and default ports are stored.
        PBXConfModulesProvider::recreateModulesProvider();
        IptablesConf::restoreDefaultCatchAll();

        // Delete CallRecords from database
        $cdr = CdrDb::getPathToDB();
        Processes::mwExec("$rm -rf $cdr*");
        $dbUpdater = new UpdateDatabase();
        $dbUpdater->updateDatabaseStructure();

        // Delete CallRecords sound files
        $callRecordsPath = $di->getShared('config')->path('asterisk.monitordir');
        $storagePath = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);
        if (stripos($callRecordsPath, $storagePath) !== false) {
            Processes::mwExec("$rm -rf $callRecordsPath/*");
        }

        // Synchronize parking slots (smart sync - no mass delete/recreate)
        self::createParkingSlots();

        // Stage: Finalizing
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_FINAL, [
            'messageKey' => 'gs_DeleteAllStageFinalizing',
            'progress' => 95
        ]);

        // Second bump: also end sessions minted during the wipe, e.g. by a passkey deleted later
        // in the reset, and undo an in-flight write of an older generation (#1235).
        // A failure must not stop the reboot of a wiped system: report it and go on. Such sessions
        // then survive until Redis restarts, their access tokens until they expire.
        if (!AuthEpoch::bump($epochError)) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Failed to revoke sessions opened during the reset: ' . $epochError,
                LOG_ERR
            );
            $res->messages['error'][] = 'Failed to revoke admin sessions opened during the reset';
        }

        // Check if there were errors during deletion
        if (!$res->success && !empty($res->messages)) {
            // Log errors but continue with restart
            SystemMessages::sysLogMsg(__METHOD__, 'Some errors occurred during reset: ' . json_encode($res->messages), LOG_WARNING);

            // Reset was mostly successful, continue with restart
            $res->success = true;
        }

        // Stage: Complete
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_FINAL, [
            'messageKey' => 'gs_DeleteAllStageCompleted',
            'progress' => 100,
            'result' => true
        ]);

        // Mark operation as successful (redundant but clear)
        $res->success = true;

        // Send restart notification if async
        if (!empty($asyncChannelId)) {
            // Give time for completion message to be sent
            sleep(1);

            self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_RESTART, [
                'messageKey' => 'gs_DeleteAllStageRestarting',
                'progress' => 100,
                'restart' => true
            ]);

            // Give more time for the restart message to be sent and processed
            sleep(3);
        }

        // Initiate system restart using unified method
        System::reboot();

        return $res;
    }

    /**
     * Publish event to WebSocket if event publisher is initialized
     */
    private static function publishEvent(string $stage, array $data): void
    {
        if (self::$eventPublisher !== null) {
            self::$eventPublisher->pushMessageToBrowser($stage, $data);
        }
    }

    /**
     * Cleans fail2ban database
     */
    private static function cleaningFail2Ban(): void
    {
        $mediaMountPoint = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);
        $fail2banDb = $mediaMountPoint . '/mikopbx/fail2ban/fail2ban.sqlite3';
        if (file_exists($fail2banDb)) {
            unlink($fail2banDb);
        }
    }

    /**
     * Cleans all system and module logs.
     *
     * #1126: the files are truncated in place, not unlinked. rsyslogd, nginx, asterisk and php-fpm keep their
     * log files open; after an unlink they would write into an orphaned inode and everything the reset logs
     * after this point (the evidence needed to diagnose it) would be lost. Rotated generations are not held
     * open and are deleted. rsyslogd gets a HUP afterwards so it reopens its files.
     */
    private static function cleaningSystemLogs(): void
    {
        $mediaMountPoint = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);
        $logBaseDir = rtrim($mediaMountPoint, '/') . '/mikopbx/log';
        if (!is_dir($logBaseDir)) {
            return;
        }
        // Require a canonical root: also rejects symlinks in any parent of the configured media path.
        if (realpath($logBaseDir) !== $logBaseDir) {
            SystemMessages::sysLogMsg(__METHOD__, "Logs are not cleaned: $logBaseDir is not a canonical path", LOG_WARNING);
            return;
        }
        foreach (glob($logBaseDir . '/*', GLOB_ONLYDIR) ?: [] as $dir) {
            self::purgeLogFiles($dir);
        }
        // Debug log files in the root log directory
        foreach (glob($logBaseDir . '/*.log') ?: [] as $debugLog) {
            if (!is_link($debugLog) && is_file($debugLog)) {
                file_put_contents($debugLog, '');
            }
        }
        $killall = Util::which('killall');
        Processes::mwExec("$killall -HUP " . SyslogConf::PROC_NAME);
    }

    /**
     * Truncates the live log files of a directory in place and deletes rotated generations
     * (messages.1, messages.2.gz, access.log.0, ...). Subdirectories are handled the same way.
     * Skip existing symlinks, including directory cycles. This assumes the tree is not concurrently
     * replaced: pathname-based PHP checks cannot prevent a check/open race or detect hard links.
     */
    private static function purgeLogFiles(string $dir): void
    {
        if (is_link($dir) || !is_dir($dir)) {
            return;
        }
        foreach (glob($dir . '/*') ?: [] as $path) {
            if (is_link($path)) {
                continue;
            }
            if (is_dir($path)) {
                self::purgeLogFiles($path);
            } elseif (is_file($path)) {
                if (preg_match('/\.(\d+|gz)$/', basename($path)) === 1) {
                    unlink($path);
                } else {
                    file_put_contents($path, '');
                }
            }
        }
    }

    /**
     * Perform pre-cleaning operations on specific columns of certain models.
     * This clears foreign key references to prevent RESTRICT violations during deletion.
     *
     * @param PBXApiResult $res The result object to store any error messages.
     *
     * @return void
     */
    public static function preCleaning(PBXApiResult &$res): void
    {
        $preCleaning = [
            CallQueues::class => [
                'redirect_to_extension_if_empty',
                'redirect_to_extension_if_unanswered',
                'redirect_to_extension_if_repeat_exceeded',
                'periodic_announce_sound_id',  // Clear sound file references
                'moh_sound_id'                  // Clear sound file references
            ],
            IvrMenu::class => [
                'timeout_extension',
                'audio_message_id'              // Clear sound file references
            ],
            OutWorkTimes::class => [
                'audio_message_id'              // Clear sound file references
            ],
            IncomingRoutingTable::class => [
                'audio_message_id'              // Clear sound file references (including default route id=1)
            ]
        ];
        foreach ($preCleaning as $class => $columns) {
            $records = call_user_func([$class, 'find']);
            foreach (iterator_to_array($records, false) as $record) {
                foreach ($columns as $column) {
                    $record->$column = '';
                }
                if (! $record->save()) {
                    $res->messages[] = $record->getMessages();
                    $res->success    = false;
                }
            }
        }
    }

    /**
     * Perform cleaning operations on main tables.
     *
     * @param PBXApiResult $res The result object to store any error messages.
     *
     * @return void
     */
    public static function cleaningMainTables(PBXApiResult &$res): void
    {
        // Define the models and conditions for cleaning
        $clearThisModels = [
            [ExtensionForwardingRights::class => ''],
            [OutWorkTimes::class => ''],
            [IvrMenuActions::class => ''],
            [CallQueueMembers::class => ''],
            [OutgoingRoutingTable::class => ''],
            [IncomingRoutingTable::class => 'id>1'],
            [Sip::class => ''], // All SIP providers
            [Iax::class => ''], // All IAX providers
            [AsteriskManagerUsers::class => ''],
            [AsteriskRestUsers::class => ''], // All ARI users
            [UserPasskeys::class => ''], // All WebAuthn passkeys
            [Extensions::class => 'type="' . Extensions::TYPE_IVR_MENU . '"'],  // IVR Menu
            [Extensions::class => 'type="' . Extensions::TYPE_CONFERENCE . '"'],  // CONFERENCE
            [Extensions::class => 'type="' . Extensions::TYPE_QUEUE . '"'],  // QUEUE
            [Users::class => ''], // Delete all users with their extensions
            [CustomFiles::class => ''],
            [NetworkFilters::class => ''] // Delete all network filters
        ];

        $db = Di::getDefault()->get('db');
        // Iterate over each model and perform deletion based on conditions
        foreach ($clearThisModels as $modelParams) {
            foreach ($modelParams as $key => $value) {
                // Log which model we're deleting for debugging
                $condition = empty($value) ? 'all records' : $value;
                SystemMessages::sysLogMsg(__METHOD__, "Deleting from {$key} ({$condition})", LOG_INFO);

                try {
                    // #1503: take the write lock before the first read, so SQLite waits for busy_timeout.
                    // A failed table is rolled back as a whole and no transaction stays open.
                    $records = null; // close the read a failed table may have left open
                    $db->begin();
                    $db->execute('UPDATE m_PbxSettings SET value = value WHERE 0');
                    $deleted = true;
                    $records = call_user_func([$key, 'find'], $value);
                    $count = count($records);

                    if ($count > 0) {
                        SystemMessages::sysLogMsg(__METHOD__, "Found {$count} records in {$key}, starting deletion...", LOG_INFO);

                        $deleted = $records->delete();
                        if (!$deleted) {
                            // If deletion fails, add error messages to the result object
                            $errorMsg = "Failed to delete from {$key}: " . implode(', ', $records->getMessages());
                            SystemMessages::sysLogMsg(__METHOD__, $errorMsg, LOG_ERR);
                            $res->messages[] = $errorMsg;
                            $res->success = false;
                        } else {
                            SystemMessages::sysLogMsg(__METHOD__, "Successfully deleted {$count} records from {$key}", LOG_INFO);
                        }
                    } else {
                        SystemMessages::sysLogMsg(__METHOD__, "No records found in {$key}, skipping", LOG_INFO);
                    }
                    $deleted ? $db->commit() : $db->rollback();
                } catch (\Throwable $e) {
                    // Catch database locking or other exceptions
                    while ($db->isUnderTransaction()) {
                        $db->rollback(); // one level per call: Resultset::delete() opens a nested one
                    }
                    $errorMsg = "Exception deleting from {$key}: " . $e->getMessage();
                    SystemMessages::sysLogMsg(__METHOD__, $errorMsg, LOG_ERR);
                    $res->messages[] = $errorMsg;
                    $res->success = false;
                }
            }
        }
        // FirewallRules will be automatically deleted due to CASCADE relation with NetworkFilters
    }

    /**
     * Deletes all API keys and locks the creation of new ones until the reboot, both or neither.
     *
     * The REST API keeps working during the reset. ApiKeys::beforeSave() checks the lock,
     * SystemLoader removes it at boot.
     *
     * @param string $error Set to the reason of a failure
     * @return bool False when nothing was changed
     */
    public static function deleteApiKeys(string &$error = ''): bool
    {
        $db = Di::getDefault()->get('db');
        try {
            $db->begin();
            // Raw SQL: the first statement is a write, so SQLite waits for busy_timeout (#1503)
            $db->execute('DELETE FROM m_ApiKeys');
            $messages = [];
            if (!PbxSettings::setValueByKey(PbxSettings::API_KEYS_LOCKED, '1', $messages)) {
                throw new \RuntimeException(implode('; ', $messages) ?: 'save failed');
            }
            $db->commit();
        } catch (\Throwable $e) {
            while ($db->isUnderTransaction()) {
                $db->rollback();
            }
            $error = $e->getMessage();
            return false;
        }
        TokenValidationService::clearCache();
        return true;
    }

    /**
     * Perform cleaning operations on other extensions.
     * Deletes all extensions except system ones, parking slots, and special dialplan applications.
     *
     * @param PBXApiResult $res The result object to store any error messages.
     *
     * @return void
     */
    public static function cleaningOtherExtensions(PBXApiResult &$res): void
    {
        // System dialplan applications that should not be deleted
        $systemDialplanApps = [
            '000063',   // Reads back the extension
            '000064',   // 0000MILLI
            '10003246', // Echo test
        ];

        // Define the parameters for querying the extensions to delete
        // Use type-based filtering for SYSTEM and PARKING, plus specific dialplan app numbers
        $parameters = [
            'conditions' => 'type NOT IN ({excludedTypes:array}) AND number NOT IN ({excludedNumbers:array})',
            'bind' => [
                'excludedTypes' => [
                    Extensions::TYPE_SYSTEM,
                    Extensions::TYPE_PARKING
                ],
                'excludedNumbers' => $systemDialplanApps
            ],
        ];

        $stopDeleting   = false;
        $countRecords   = Extensions::count($parameters);
        $deleteAttempts = 0;
        while ($stopDeleting === false) {
            $record = Extensions::findFirst($parameters);
            if ($record === null) {
                $stopDeleting = true;
                continue;
            }
            if (! $record->delete()) {
                $deleteAttempts += 1;
            }
            if ($deleteAttempts > $countRecords * 10) {
                $stopDeleting    = true; // Prevent loop
                $res->messages[] = $record->getMessages();
            }
        }
    }

    /**
     * Clean up custom and MOH sound files.
     * This method should be called LAST, after all tables that reference SoundFiles are deleted.
     *
     * @param PBXApiResult $res The result object to store any error messages.
     *
     * @return void
     */
    public static function cleaningSoundFiles(PBXApiResult &$res): void
    {
        $rm     = Util::which('rm');
        $storagePath = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);

        // Delete both custom and MOH files
        $categories = [
            SoundFiles::CATEGORY_CUSTOM,
            SoundFiles::CATEGORY_MOH
        ];

        foreach ($categories as $category) {
            $parameters = [
                'conditions' => 'category = :category:',
                'bind'       => [
                    'category' => $category,
                ],
            ];
            $records = SoundFiles::find($parameters);

            foreach (iterator_to_array($records, false) as $record) {
                try {
                    // Delete file from disk if it exists and is within storage path
                    if (stripos($record->path, $storagePath) !== false && file_exists($record->path)) {
                        Processes::mwExec("$rm -rf " . escapeshellarg($record->path));
                    }

                    // ALWAYS delete the database record, even if file doesn't exist or is outside storage
                    // This fixes the issue where test files in /tmp/ leave orphaned DB records
                    if (! $record->delete()) {
                        $errorMessages = $record->getMessages();
                        SystemMessages::sysLogMsg(
                            __METHOD__,
                            "Failed to delete SoundFile '{$record->name}' (id={$record->id}): " . implode(', ', $errorMessages),
                            LOG_WARNING
                        );
                        // Store error but don't stop the process
                        $res->messages['warning'][] = "Failed to delete sound file: {$record->name}";
                    }
                } catch (\Exception $e) {
                    // Catch any database locking or constraint errors
                    SystemMessages::sysLogMsg(
                        __METHOD__,
                        "Exception deleting SoundFile '{$record->name}' (id={$record->id}): " . $e->getMessage(),
                        LOG_WARNING
                    );
                    $res->messages['warning'][] = "Exception deleting sound file: {$record->name} - " . $e->getMessage();
                }
            }
        }

        // Restore default MOH files (2 default melodies), same as web interface behavior
        MusicOnHoldConf::restoreDefaultMoh();
    }

    /**
     * Deletes main database (CF) backups
     * @return void
     */
    public static function cleaningBackups(): void
    {
        $di = Di::getDefault();
        $dir = $di->getShared('config')->path('core.mediaMountPoint') . '/mikopbx/backup';
        if (file_exists($dir)) {
            $chAttr     = Util::which('chattr');
            Processes::mwExec("$chAttr -i -R $dir");
            $rm     = Util::which('rm');
            Processes::mwExec("$rm -rf $dir/*");
        }
    }

    /**
     * Synchronize parking extensions with current settings.
     * Uses smart sync approach: only creates missing slots and deletes extra ones.
     * WHY: Delete-recreate pattern is inefficient and causes database locks.
     *
     * @return void
     */
    public static function createParkingSlots(): void
    {
        // STEP 1: Calculate required parking slot numbers from settings
        $startSlot = intval(PbxSettings::getValueByKey(PbxSettings::PBX_CALL_PARKING_START_SLOT));
        $endSlot = intval(PbxSettings::getValueByKey(PbxSettings::PBX_CALL_PARKING_END_SLOT));
        $reservedSlot = intval(PbxSettings::getValueByKey(PbxSettings::PBX_CALL_PARKING_EXT));

        // Build array of required slot numbers
        $requiredNumbers = range($startSlot, $endSlot);
        $requiredNumbers[] = $reservedSlot;
        $requiredNumbers = array_unique($requiredNumbers); // Remove duplicates if any
        $requiredNumbersMap = array_flip($requiredNumbers); // For fast lookup

        SystemMessages::sysLogMsg(
            __CLASS__,
            'Synchronizing parking slots: required range ' . $startSlot . '-' . $endSlot . ' + reserved ' . $reservedSlot,
            LOG_INFO
        );

        // STEP 2: Get existing parking slots from database
        $existingSlots = Extensions::findByType(Extensions::TYPE_PARKING);
        $existingSlotsMap = [];
        foreach ($existingSlots as $slot) {
            $existingSlotsMap[$slot->number] = $slot;
        }

        // STEP 3: Delete extra slots (exist in DB but not required)
        $deletedCount = 0;
        foreach ($existingSlotsMap as $number => $slot) {
            if (!isset($requiredNumbersMap[$number])) {
                // This slot should not exist - delete it
                if ($slot->delete()) {
                    $deletedCount++;
                    SystemMessages::sysLogMsg(
                        __CLASS__,
                        "Deleted extra parking slot: {$number}",
                        LOG_DEBUG
                    );
                } else {
                    // Log error but continue
                    $messages = implode(', ', $slot->getMessages());
                    SystemMessages::sysLogMsg(
                        __CLASS__,
                        "Failed to delete extra parking slot {$number}: {$messages}",
                        LOG_WARNING
                    );
                }
            }
        }

        // STEP 4: Create missing slots (required but not exist in DB)
        $createdCount = 0;
        foreach ($requiredNumbers as $number) {
            if (!isset($existingSlotsMap[$number])) {
                // This slot is missing - create it
                $record = new Extensions();
                $record->type = Extensions::TYPE_PARKING;
                $record->number = (string)$number;
                $record->show_in_phonebook = '0';

                if ($record->create()) {
                    $createdCount++;
                    SystemMessages::sysLogMsg(
                        __CLASS__,
                        "Created missing parking slot: {$number}",
                        LOG_DEBUG
                    );
                } else {
                    // Log error but continue
                    $messages = implode(', ', $record->getMessages());
                    SystemMessages::sysLogMsg(
                        __CLASS__,
                        "Failed to create parking slot {$number}: {$messages}",
                        LOG_ERR
                    );
                }
            }
        }

        SystemMessages::sysLogMsg(
            __CLASS__,
            "Parking slots synchronized: {$createdCount} created, {$deletedCount} deleted, " .
            (count($requiredNumbers) - $createdCount) . ' already existed',
            LOG_INFO
        );
    }

    /**
     * Stop critical services to prevent interference during cleanup
     */
    private static function stopMonit(): void
    {
        // Update progress
        self::publishEvent(SystemMaintenanceEvents::DELETE_ALL_STAGE_PREPARE, [
            'messageKey' => 'gs_DeleteAllStageStoppingServices',
            'progress' => 5
        ]);

        // Stop cron first (while monit is still running)
        $cronConf = new CronConf();
        $cronConf->stop();

        // Now stop monit itself to prevent it from restarting services
        MonitConf::stopMonit();
    }
}
