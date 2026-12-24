<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\Core\System;

use Phalcon\Di\Injectable;

require_once 'Globals.php';

/**
 * Entry point for MikoPBX when deployed in container environments (Docker, LXC).
 *
 * This class is responsible for initializing the system, configuring environment settings,
 * preparing databases, and handling system startup and shutdown behaviors.
 *
 * Supports both Docker and LXC containers with unified cloud provisioning.
 */
class ContainerEntrypoint extends Injectable
{
    private const string PATH_DB = '/cf/conf/mikopbx.db';
    public float $workerStartTime;
    private string $stageMessage = '';
    private float $stageStartTime = 0.0;

    /**
     * Constructor for the ContainerEntrypoint class.
     * Registers the shutdown handler and enables asynchronous signal handling.
     */
    public function __construct()
    {
        pcntl_async_signals(true);
        register_shutdown_function([$this, 'shutdownHandler']);
    }

    /**
     * Outputs a formatted message to console
     * @param string $message
     * @param bool $newLine
     */
    private function echoMessage(string $message, bool $newLine = true): void
    {
        echo $message;
        if ($newLine) {
            echo PHP_EOL;
        }
    }

    /**
     * Echoes a start message to the console.
     * @param string $message The message to echo.
     */
    private function echoStartMsg(string $message): void
    {
        SystemMessages::echoStartMsg($message);
        $this->stageMessage = $message;
        $this->stageStartTime = microtime(true);
    }

    /**
     * Echoes a result message to the console.
     * @param string $result The result of the stage.
     */
    private function echoResultMsg(string $result = SystemMessages::RESULT_DONE): void
    {
        $elapsedTime = 0.0;
        if ($this->stageStartTime > 0) {
            $elapsedTime = round(microtime(true) - $this->stageStartTime, 2);
        }
        SystemMessages::echoResultMsgWithTime($this->stageMessage, $result, $elapsedTime);
        $this->stageMessage = '';
        $this->stageStartTime = 0.0;
    }

    /**
     * Handles the shutdown event for the container.
     * Logs the time taken since the worker start and any last-minute errors.
     */
    public function shutdownHandler(): void
    {
        $e = error_get_last();
        $delta = round(microtime(true) - $this->workerStartTime, 2);
        if ($e === null) {
            // Don't output anything on normal startup completion
            // The shutdown handler runs after the welcome message is displayed
        } else {
            $details = (string)print_r($e, true);
            SystemMessages::sysLogMsg(static::class, "Container stopped after $delta seconds with error: $details", LOG_ERR);
        }
    }

    /**
     * Initiates the startup sequence for the MikoPBX system.
     * Processes include system log initialization, database preparation, settings retrieval and application,
     * and triggering system startup routines.
     */
    public function start(): void
    {
        $this->workerStartTime = microtime(true);
        $syslogd = Util::which('syslogd');
        // Start the system log.
        Processes::mwExecBg($syslogd . ' -S -C512');

        // Let php-fpm workers (www) detect LXC; they cannot read the container environment.
        System::refreshLxcMarker();
        System::refreshDockerFirewallMarker();

        // user.id / group.id live in /cf/private (#1367)
        Storage::preparePrivateDir();

        // Update WWW user id and group id.
        $this->changeWwwUserID();

        // Diagnose volume permissions
        $this->diagnosePermissions();

        // Prepare database
        $this->prepareDatabase();

        // Cloud provisioning moved to SystemLoader::startSystem() after Redis is running
        // This allows using ORM instead of direct SQLite queries

        // Start the MikoPBX system.
        $this->startTheMikoPBXSystem();
    }

    /**
     * Updates the system user 'www' with new user and group IDs if they are provided through environment variables
     * or from existing configuration files.
     */
    private function changeWwwUserID(): void
    {
        $newUserId = getenv('ID_WWW_USER');
        $newGroupId = getenv('ID_WWW_GROUP');
        // Output message only if we need to change permissions
        $showMessage = false;
        // Root-owned directory that www can not write: see Storage::preparePrivateDir()
        $privateDir = Directories::getDir(Directories::CORE_PRIVATE_DIR);
        $pidIdPath = "$privateDir/user.id";
        $pidGrPath = "$privateDir/group.id";

        if (empty($newUserId)) {
            $newUserId = $this->readIdFile($pidIdPath);
        }
        if (empty($newGroupId)) {
            $newGroupId = $this->readIdFile($pidGrPath);
        }
        // The values end up in sed and find commands run as root: accept non-zero numeric ids only
        $newUserId = $this->numericIdOrEmpty($newUserId, 'ID_WWW_USER');
        $newGroupId = $this->numericIdOrEmpty($newGroupId, 'ID_WWW_GROUP');

        $userID = 'www';
        $grep = Util::which('grep');
        $find = Util::which('find');
        $sed = Util::which('sed');
        $cut = Util::which('cut');
        $chgrp = Util::which('chgrp');
        $currentUserId = trim((string)shell_exec("$grep '^$userID:' < /etc/passwd | $cut -d ':' -f 3"));
        $currentGroupId = trim((string)shell_exec("$grep '^$userID:' < /etc/group | $cut -d ':' -f 3"));

        $databaseDir = dirname(self::PATH_DB);
        $databaseDirOwner = is_dir($databaseDir) ? fileowner($databaseDir) : false;
        // The image has the requested uid, but the volumes still have another one: back to the default uid
        $volumesDiffer = $databaseDirOwner > 0 && (string)$databaseDirOwner !== $newUserId;

        $needUserUpdate = ($currentUserId !== '' && !empty($newUserId)
            && ($currentUserId !== $newUserId || $volumesDiffer));
        $needGroupUpdate = ($currentGroupId !== '' && !empty($newGroupId) && $currentGroupId !== $newGroupId);

        if ($needUserUpdate || $needGroupUpdate) {
            $this->echoStartMsg(' - Configuring user permissions...');

            // Before www gets the ids: afterwards its own files would match too
            $keepWithRoot = ContainerWwwIds::keepImageFilesWithRoot(
                $needUserUpdate ? $newUserId : '',
                $needGroupUpdate ? $newGroupId : '',
                ContainerWwwIds::mountPoints((string)file_get_contents('/proc/self/mountinfo'))
            );
            passthru(implode(' && ', $keepWithRoot), $exitCode);
            if ($exitCode !== 0) {
                SystemMessages::sysLogMsg(static::class, 'Cannot prepare image files: www ids not changed', LOG_ERR);
                $this->echoResultMsg(SystemMessages::RESULT_FAILED);
                return;
            }

            // The files are checked every time: a volume can come from another installation.
            // Files first, accounts last: /etc survives a restart and would hide an interrupted run
            if ($needUserUpdate) {
                if ($this->readIdFile($pidIdPath) !== $newUserId) {
                    $this->writeIdFile($pidIdPath, $newUserId);
                }
                $commands = ContainerWwwIds::moveFilesToNewUser(
                    $currentUserId,
                    $newUserId,
                    $databaseDirOwner,
                    $databaseDir
                );
                $commands[] = "$sed -i 's/^$userID:x:$currentUserId:/$userID:x:$newUserId:/' /etc/passwd";
                $this->runCommands($commands);
            }

            if ($needGroupUpdate) {
                if ($this->readIdFile($pidGrPath) !== $newGroupId) {
                    $this->writeIdFile($pidGrPath, $newGroupId);
                }
                $this->runCommands([
                    "$find / -not -path '/proc/*' -not -path '/sys/*' -group $currentGroupId -exec $chgrp -h $newGroupId {} +",
                    "$sed -i 's/^\\($userID:x:[0-9]*\\):[0-9]*:/\\1:$newGroupId:/' /etc/passwd",
                    // The very last: $currentGroupId is read from here
                    "$sed -i 's/$userID:x:$currentGroupId:/$userID:x:$newGroupId:/g' /etc/group",
                ]);
            }

            $this->echoResultMsg();

            // Show details after completion
            if ($needUserUpdate) {
                $this->echoMessage("   Updated user ID: $currentUserId → $newUserId");
            }
            if ($needGroupUpdate) {
                $this->echoMessage("   Updated group ID: $currentGroupId → $newGroupId");
            }
        }
    }

    /**
     * @param array<int, string> $commands
     */
    private function runCommands(array $commands): void
    {
        foreach ($commands as $command) {
            passthru($command, $exitCode);
            if ($exitCode !== 0) {
                SystemMessages::sysLogMsg(static::class, "Exit code $exitCode: $command", LOG_WARNING);
            }
        }
    }

    /**
     * Returns the id if it is a valid non-zero uid or gid, an empty string otherwise.
     *
     * Zero in any spelling ('0', '00') is refused: it would give www the root uid or gid.
     *
     * @param string|false $value Value from the environment or from user.id / group.id.
     * @param string $name Name for the warning.
     */
    private function numericIdOrEmpty(string|false $value, string $name): string
    {
        $value = trim((string)$value);
        $id = ContainerWwwIds::normalizeId($value);
        if ($value !== '' && $id === '') {
            SystemMessages::sysLogMsg(static::class, "Ignored $name value: not a valid non-zero id", LOG_WARNING);
        }
        return $id;
    }

    /**
     * @return string|false Trimmed content of user.id / group.id, or false when the file is missing.
     */
    private function readIdFile(string $path): string|false
    {
        $content = is_file($path) ? file_get_contents($path) : false;
        return $content === false ? false : trim($content);
    }

    /**
     * Without the file a container started without the variables falls back to the id of the image: say so.
     */
    private function writeIdFile(string $path, string $id): void
    {
        if (file_put_contents($path, $id) === false) {
            SystemMessages::sysLogMsg(static::class, "Cannot write $path", LOG_WARNING);
        }
    }

    /**
     * Diagnoses permissions for critical directories and provides helpful feedback.
     * Checks write access to mounted volumes and suggests correct UID/GID if issues found.
     */
    private function diagnosePermissions(): void
    {
        $this->echoStartMsg(' - Diagnosing volume permissions...');

        $criticalPaths = [
            '/cf' => 'Configuration storage',
            '/storage' => 'Data storage'
        ];

        $hasIssues = false;
        $issueDetails = [];
        $currentUserId = posix_getuid();
        $currentGroupId = posix_getgid();
        $userInfo = posix_getpwuid($currentUserId);
        $userName = $userInfo['name'] ?? 'unknown';

        foreach ($criticalPaths as $path => $description) {
            if (!file_exists($path)) {
                $issueDetails[] = "   ✗ $path ($description) - directory does not exist";
                $hasIssues = true;
                continue;
            }

            // Test write access by attempting to create a temporary file
            $testFile = $path . '/.write_test_' . uniqid();
            $canWrite = @file_put_contents($testFile, 'test');

            if ($canWrite === false) {
                $stat = stat($path);
                if ($stat === false) {
                    $issueDetails[] = "   ✗ $path ($description) - cannot read directory stats";
                    $hasIssues = true;
                    continue;
                }
                $owner = posix_getpwuid($stat['uid']);
                $group = posix_getgrgid($stat['gid']);

                $issueDetails[] = sprintf(
                    "   ✗ %s (%s) - NO WRITE ACCESS\n" .
                    "     Directory owner: UID=%d GID=%d (%s:%s)\n" .
                    "     Container user:  UID=%d GID=%d (%s)",
                    $path,
                    $description,
                    $stat['uid'],
                    $stat['gid'],
                    $owner['name'] ?? 'unknown',
                    $group['name'] ?? 'unknown',
                    $currentUserId,
                    $currentGroupId,
                    $userName
                );
                $hasIssues = true;
            } else {
                @unlink($testFile);
                $issueDetails[] = "   ✓ $path ($description) - write access OK";
            }
        }

        if ($hasIssues) {
            $this->echoResultMsg(SystemMessages::RESULT_WARNING);
            $this->echoMessage("\n┌─────────────────────────────────────────────────────────────────┐");
            $this->echoMessage("│ ⚠️  VOLUME PERMISSION ISSUES DETECTED                            │");
            $this->echoMessage("└─────────────────────────────────────────────────────────────────┘\n");

            foreach ($issueDetails as $detail) {
                $this->echoMessage($detail);
            }

            $this->echoMessage("\n┌─────────────────────────────────────────────────────────────────┐");
            $this->echoMessage("│ 💡 SOLUTION: Set correct user permissions                       │");
            $this->echoMessage("└─────────────────────────────────────────────────────────────────┘\n");
            $this->echoMessage("To fix this issue, restart the container with environment variables:");
            $this->echoMessage("\n  docker run ... \\");
            $this->echoMessage("    -e ID_WWW_USER=\"\$(id -u www-user)\" \\");
            $this->echoMessage("    -e ID_WWW_GROUP=\"\$(id -g www-user)\" \\");
            $this->echoMessage("    ...\n");
            $this->echoMessage("Where 'www-user' is the user that owns the mounted directories.");
            $this->echoMessage("\nFor detailed instructions, see:");
            $this->echoMessage("https://github.com/mikopbx/Core/wiki/Docker-Installation\n");

            SystemMessages::sysLogMsg(
                static::class,
                "Volume permission issues detected. Container user UID=$currentUserId GID=$currentGroupId cannot write to mounted volumes.",
                LOG_WARNING
            );
        } else {
            $this->echoResultMsg();
            $this->echoMessage("   All volumes accessible (UID=$currentUserId GID=$currentGroupId)");
        }
    }

    /**
     * Prepares the SQLite database for use, checking for table existence and restoring from defaults if necessary.
     * @return array<int, string> An array containing the results of the database check commands.
     */
    public function prepareDatabase(): array
    {
        $this->echoStartMsg(' - Preparing database...');
        $sqlite3 = Util::which('sqlite3');
        $rm = Util::which('rm');
        $cp = Util::which('cp');
        $out = [];
        // Before the root probe: a sticky /cf/conf left by #1227 builds would make it fail under
        // fs.protected_regular=2, and an empty answer below resets the configuration (#1367).
        $this->giveDatabaseToWww();
        Processes::mwExec("$sqlite3 " . self::PATH_DB . ' .tables', $out);
        if ($out !== null && trim(implode('', $out)) === '') {
            Util::mwMkdir(dirname(self::PATH_DB));
            Processes::mwExec("$rm -rf " . self::PATH_DB . "; $cp /conf.default/mikopbx.db " . self::PATH_DB);
        }
        // Again: the probe or the copy above may have created root-owned files
        $this->giveDatabaseToWww();
        $this->echoResultMsg();
        return [];
    }

    /**
     * Gives php-fpm (www) the database directory, as Storage::saveFstab() does on the regular image (#1227).
     *
     * A database kept from an older version may still be root-owned. Root's own files are in
     * /cf/private, so /cf/conf needs no sticky bit: with it, fs.protected_regular=2 (Ubuntu and Debian
     * hosts) stops root from opening www's database and the container does not boot (#1367).
     * /cf itself is left as it is: on Docker it can be a host bind mount.
     */
    private function giveDatabaseToWww(): void
    {
        // chmod 755 also clears the sticky bit set by builds from #1227. A license-v2 left behind by
        // Storage::preparePrivateDir() keeps root and its 0600 key.
        $dir = dirname(self::PATH_DB);
        Util::addRegularWWWRights($dir, "$dir/license-v2");
    }

    /**
     * Executes the final commands to start the MikoPBX system, clearing temporary files and running system scripts.
     */
    public function startTheMikoPBXSystem(): void
    {
        $rm = Util::which('rm');
        shell_exec("$rm -rf /tmp/*");

        // LXC: keep the inherited output; lxc-entrypoint relays it to the Proxmox console
        // without blocking the boot (#1456). Docker/bare-metal: use /dev/console.
        $toConsole = System::isLxc() ? '' :
            'if test -c /dev/console && test -r /dev/console && test -w /dev/console; then ' .
            'exec </dev/console >/dev/console 2>/dev/console; fi; ';

        $commands = $toConsole .
            '/etc/rc/bootup 2>/dev/null && ' .
            '/etc/rc/bootup_pbx 2>/dev/null';
        passthru($commands);
    }
}

// Record system boot start time using monotonic clock (hrtime)
// This avoids issues with NTP time synchronization during boot
$bootStartTime = hrtime(true);
file_put_contents('/tmp/system_boot_start_time', $bootStartTime);

// Output startup message
echo PHP_EOL . " - Starting MikoPBX in container..." . PHP_EOL;
$main = new ContainerEntrypoint();
$main->start();
