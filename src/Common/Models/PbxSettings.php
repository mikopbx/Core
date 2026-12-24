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

namespace MikoPBX\Common\Models;

use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\PBXSettings\PbxSettingsConstantsTrait;
use MikoPBX\Common\Models\PBXSettings\PbxSettingsDefaultValuesTrait;
use MikoPBX\Common\Providers\MainDatabaseProvider;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Core\System\SystemMessages;
use Phalcon\Di\Di;
use Phalcon\Filter\Validation;
use Phalcon\Filter\Validation\Validator\Uniqueness as UniquenessValidator;

/**
 * Class PbxSettings
 *
 * @method static mixed findFirstByKey(string $string)
 *
 * @package MikoPBX\Common\Models
 */
class PbxSettings extends ModelsBase
{
    use PbxSettingsConstantsTrait;
    use PbxSettingsDefaultValuesTrait;

    private const string CACHE_KEY = 'PbxSettings';

    /**
     * Value getValueByKey() returns for a key that is neither stored nor listed in the defaults.
     */
    public const string UNKNOWN_KEY_VALUE = 'UNKNOWN KEY ADD IT TO DEFAULT VALUES';

    /**
     * Settings that hold a TCP/UDP port number.
     *
     * @var array<string>
     */
    public const array PORT_KEYS = [
        self::WEB_PORT,
        self::WEB_HTTPS_PORT,
        self::SSH_PORT,
        self::SIP_PORT,
        self::TLS_PORT,
        self::EXTERNAL_SIP_PORT,
        self::EXTERNAL_TLS_PORT,
        self::IAX_PORT,
        self::AMI_PORT,
        self::AJAM_PORT,
        self::AJAM_PORT_TLS,
        self::RTP_PORT_FROM,
        self::RTP_PORT_TO,
        self::MAIL_SMTP_PORT,
    ];

    /**
     * Settings were changed in the open main DB transaction: the Redis hash is rebuilt on
     * commit, until then this process reads its own changes from the database (#1462).
     */
    private static bool $rebuildOnCommit = false;

    /**
     * Port keys whose invalid stored value has already been reported to syslog.
     *
     * @var array<string, bool>
     */
    private static array $reportedInvalidPorts = [];

    /**
     * Returns Redis adapter with guaranteed correct database selection.
     *
     * In worker processes, the raw \Redis connection may have been switched
     * to a different database (e.g., DB 1 by RedisClientProvider). This method
     * ensures we always operate on ManagedCacheProvider::DATABASE_INDEX (DB 4).
     *
     * @return \Redis
     */
    private static function getRedisAdapter(): \Redis
    {
        $redis = Di::GetDefault()->getShared(ManagedCacheProvider::SERVICE_NAME)->getAdapter();
        try {
            $redis->select(ManagedCacheProvider::DATABASE_INDEX);
        } catch (\Throwable) {
            // Redis may not be ready during early boot
        }
        return $redis;
    }

    /**
     * Key by which the value is stored
     *
     * @Primary
     * @Column(type="string", nullable=false)
     */
    public string $key = '';

    /**
     * Stored value
     *
     * @Column(type="string", nullable=true)
     */
    public ?string $value = null;


    /**
     *  Returns default or saved values for all predefined keys if it exists on DB
     * 
     * @param bool $useCache true - use cache, false - get from DB
     *
     * @return array
     */
    public static function getAllPbxSettings(bool $useCache = true): array
    {
        $getDefaultArrayValues = self::getDefaultArrayValues();
        $redis = self::getRedisAdapter();
        $currentSettings = [];

        $useCache = $useCache && !self::$rebuildOnCommit;
        if ($useCache) {
           $currentSettings = $redis->hgetall(self::CACHE_KEY) ?? [];
        }

        // If cache is empty or cache is disabled, load from database
        if ($currentSettings === [] || !$useCache) {
            $dbSettings = PbxSettings::find()->toArray();
            
            // Convert database records to key-value format
            $currentSettings = [];
            foreach ($dbSettings as $record) {
                $currentSettings[$record['key']] = $record['value'];
                // Update cache if using cache
                if ($useCache) {
                    $redis->hset(self::CACHE_KEY, $record['key'], $record['value']);
                }
            }
        }
        
        // Merge with default values (database/cache values override defaults)
        foreach ($currentSettings as $key => $value) {
            if (array_key_exists($key, $getDefaultArrayValues)) {
                $getDefaultArrayValues[$key] = $value;
            }
        }

        return $getDefaultArrayValues;
    }

    /**
     * Eagerly rebuilds the whole settings cache hash from the database.
     *
     * The cache hash has no TTL and, although Redis itself is not persisted, its
     * process outlives Asterisk/PHP/worker restarts — so a value written outside
     * the normal helpers (or before the Redis-DB-index desync fix) can stick across
     * service "reboots" and getValueByKey() keeps returning it. Called once at the
     * end of boot (SystemLoader) to guarantee the cache matches the DB. Failures are
     * non-fatal: the cache repopulates lazily on the next read miss.
     *
     * @return void
     */
    public static function rebuildCache(): void
    {
        try {
            $redis = self::getRedisAdapter();
            $attempts = 10;
            do {
                // WATCH: if another process publishes after our read, exec() fails and we read again (#1462).
                // The last attempt always writes: a complete hash is better than none.
                if (--$attempts > 0) {
                    $redis->watch(self::CACHE_KEY);
                }
                $fresh = [];
                foreach (PbxSettings::find()->toArray() as $record) {
                    $fresh[$record['key']] = (string)$record['value'];
                }
                // MULTI: readers see the old or the new hash, never an empty or partial one.
                $redis->multi();
                $redis->del(self::CACHE_KEY);
                if ($fresh !== []) {
                    $redis->hMSet(self::CACHE_KEY, $fresh);
                }
            } while ($redis->exec() === false && $attempts > 0);
        } catch (\Throwable $e) {
            // Never leave the shared connection in MULTI mode.
            try {
                if (isset($redis) && $redis->getMode() === \Redis::MULTI) {
                    $redis->discard();
                }
                isset($redis) && $redis->unwatch();
            } catch (\Throwable) {
            }
            CriticalErrorsHandler::handleExceptionWithSyslog($e); // the data may be committed: never end the request
        }
    }

    /**
     * Clears both generic model cache entries and the dedicated settings hash.
     *
     * PbxSettings stores values in a Redis hash named self::CACHE_KEY rather
     * than only in Phalcon managed-cache keys. Generic ModelsBase::clearCache()
     * deletes that hash with the other PbxSettings* keys, so callers that clear
     * PbxSettings after model changes must rebuild it explicitly. Inside a main DB transaction the rebuild
     * waits for the commit, so other processes never read uncommitted values.
     *
     * @param string $calledClass Full model class name
     * @return void
     */
    public static function clearCache(string $calledClass): void
    {
        if ($calledClass === self::class) {
            self::$rebuildOnCommit = self::isMainDatabaseTransactionActive();
            if (self::$rebuildOnCommit) {
                return; // the generic cleanup would delete the hash as well
            }
        }

        parent::clearCache($calledClass);

        if ($calledClass === self::class) {
            self::rebuildCache();
        }
    }

    /**
     * Returns default or saved value for key if it exists on DB
     *
     * @param $key string value key
     * @param bool $useCache true - use cache, false - get from DB
     * 
     * @return string
     */
    public static function getValueByKey(string $key, bool $useCache = true): string
    {
        $value = self::UNKNOWN_KEY_VALUE;
        $keyExistsInRedis = false;
        $keyExistsInDB = false;
        $useCache = $useCache && !self::$rebuildOnCommit;

        try {
            if ($useCache) {
                $redis = self::getRedisAdapter();
                $keyExistsInRedis = $redis->hexists(self::CACHE_KEY, $key);
                
                if ($keyExistsInRedis) {
                    $cached = $redis->hget(self::CACHE_KEY, $key);
                    if (is_string($cached)) {
                        $value = $cached;
                    } else {
                        // The field vanished between hexists() and hget(): hget() returned false,
                        // which must not be cached as "". Treat it as a cache miss.
                        $keyExistsInRedis = false;
                    }
                }
            }
            
            if (!$keyExistsInRedis) {
                $currentSettings = PbxSettings::findFirstByKey($key);
                
                if ($currentSettings) {
                    $value = $currentSettings->value;
                    $keyExistsInDB = true;
                }
            }
        } catch (\Throwable $e) {
            CriticalErrorsHandler::handleException($e);
        }
        
        if (!$keyExistsInRedis && !$keyExistsInDB) {
            $arrOfDefaultValues = self::getDefaultArrayValues();
            if (array_key_exists($key, $arrOfDefaultValues)) {
                $value = $arrOfDefaultValues[$key];
            }
        } elseif ($useCache && !$keyExistsInRedis) {
            $redis->hset(self::CACHE_KEY, $key, $value);
        }
        return $value;
    }

    /**
     * Set value for a key
     * @param $key string settings key
     * @param $value string value
     * @param $messages array error messages
     * @return bool Whether the save was successful or not.
     */
    public static function setValueByKey(string $key, string $value, array &$messages = []): bool
    {
        $record = self::findFirstByKey($key);
        if ($record === null) {
            $record = new self();
            $record->key = $key;
        }
        if (isset($record->value) && $record->value === $value) {
            self::syncCachedValueAfterSave($key, $value);
            return true;
        }
        $record->value = $value;
        $result = $record->save();
        if (!$result) {
            foreach ($record->getMessages() as $message) {
                $messages[] = $message->getMessage();
            }
        } else {
            self::syncCachedValueAfterSave($key, $value);
        }
        return $result;
    }

    /**
     * Synchronize Redis cache after a successful save.
     *
     * @param string $key Settings key
     * @param string $value Stored value
     */
    private static function syncCachedValueAfterSave(string $key, string $value): void
    {
        if (self::isMainDatabaseTransactionActive()) {
            self::$rebuildOnCommit = true;
            return;
        }

        $redis = self::getRedisAdapter();
        $redis->hset(self::CACHE_KEY, $key, $value);
    }

    /**
     * Checks whether the main database connection currently owns an active transaction.
     *
     * @return bool
     */
    private static function isMainDatabaseTransactionActive(): bool
    {
        $di = Di::getDefault();
        if ($di === null || !$di->has(MainDatabaseProvider::SERVICE_NAME)) {
            return false;
        }

        try {
            return $di->get(MainDatabaseProvider::SERVICE_NAME)->isUnderTransaction();
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Publishes the settings changed in the transaction after its successful commit.
     */
    public static function flushPendingCacheUpdates(): void
    {
        if (self::$rebuildOnCommit) {
            self::clearCache(self::class);
        }
    }

    /**
     * Forgets the settings changed in the transaction after its rollback.
     */
    public static function discardPendingCacheUpdates(): void
    {
        self::$rebuildOnCommit = false;
    }

    /**
     * Drop the cached value for a single key.
     *
     * Direct row deletes via Phalcon's ORM (e.g. ResetToDefaultsAction) bypass
     * setValueByKey/resetValueToDefault and therefore leave the Redis hash
     * holding the stale value, so getValueByKey($key, true) keeps returning the
     * old value instead of falling back to defaults. Callers that delete rows
     * outside those helpers must call this method to keep the cache coherent.
     *
     * Failures are intentionally swallowed: the cache will repopulate on the
     * next read miss in getValueByKey().
     *
     * @param string $key Settings key to invalidate
     * @return void
     */
    public static function invalidateCachedValue(string $key): void
    {
        try {
            $redis = self::getRedisAdapter();
            $redis->hDel(self::CACHE_KEY, $key);
        } catch (\Throwable) {
            // Non-fatal: cache will rebuild on next read miss.
        }
    }

    /**
     * Stores a value written outside setValueByKey() in the settings cache hash.
     *
     * Cloud provisioning updates m_PbxSettings with direct SQLite queries, and the
     * boot sequence reads the same keys back through getValueByKey() later (SSHConf
     * writes authorized_keys from SSHAuthorizedKeys). Without this call the cached
     * pre-provisioning value is served for the rest of the boot (issue #1437).
     *
     * The hash is updated only when it already exists: creating it with a single
     * field would make getAllPbxSettings() treat the cache as complete and skip the
     * other rows. When the hash is missing the first read repopulates it from the DB.
     *
     * @param string $key Settings key
     * @param string $value Value stored in the database
     * @return void
     */
    public static function setCachedValue(string $key, string $value): void
    {
        try {
            $redis = self::getRedisAdapter();
            if (!$redis->exists(self::CACHE_KEY)) {
                return;
            }
            $redis->hset(self::CACHE_KEY, $key, $value);
        } catch (\Throwable) {
            // Non-fatal: cache will rebuild on next read miss.
        }
    }

     /**
     * Resets a general setting value.
     *
     * @param string $db_key The key of the general setting to be reset.
     *
     * @return bool True if the value was successfully reset to default, false otherwise.
     */
    public static function resetValueToDefault(string $key): bool
    {
        $data = PbxSettings::findFirstByKey($key);
        if (null === $data) {
            return true;
        }
        $data->value = PbxSettings::getDefaultArrayValues()[$key]??'';
        
        $result =  $data->update();
        if ($result) {
            self::syncCachedValueAfterSave($key, $data->value);
        }
        return $result;
    }

    /**
     * Initialize the model.
     */
    public function initialize(): void
    {
        $this->setSource('m_PbxSettings');
        parent::initialize();
    }

    /**
     * Perform validation on the model.
     *
     * @return bool Whether the validation was successful or not.
     */
    public function validation(): bool
    {
        $validation = new Validation();
        $validation->add(
            'key',
            new UniquenessValidator(
                [
                    'message' => $this->t('mo_ThisKeyMustBeUniqueForPbxSettingsModels'),
                ]
            )
        );

        // Port values end up in shell commands (iptables, fail2ban, dropbear) and in
        // service configs, so only a plain decimal number in range is accepted.
        if (in_array($this->key, self::PORT_KEYS, true) && !self::isValidPort($this->value)) {
            $this->appendMessage(
                new \Phalcon\Messages\Message(
                    'Port value must be an integer between 1 and 65535',
                    'value',
                    'PortRange'
                )
            );
            return false;
        }

        return $this->validate($validation);
    }

    /**
     * Checks that the value is a decimal port number in the range 1-65535.
     *
     * Strings are accepted only when they consist of digits, so values like
     * "5060; cmd" or "5060\n..." (which (int) would turn into 5060) are rejected.
     *
     * @param mixed $value Value to check
     * @return bool
     */
    public static function isValidPort(mixed $value): bool
    {
        if (is_int($value)) {
            $port = $value;
        } elseif (is_string($value) && preg_match('/^[0-9]{1,5}$/D', $value) === 1) {
            $port = (int)$value;
        } else {
            return false;
        }

        return $port >= 1 && $port <= 65535;
    }

    /**
     * Returns a port setting as an integer that is safe to put into commands and configs.
     *
     * A stored value that is not a valid port (e.g. restored from a backup or written
     * by a pre-fix release) is replaced with the default value and reported to syslog.
     *
     * @param string $key One of PbxSettings::PORT_KEYS
     * @return int
     */
    public static function getPortByKey(string $key): int
    {
        // Surrounding whitespace was accepted by older releases ((int) cast) and is
        // harmless here because only the parsed integer is returned.
        $value = self::getValueByKey($key);
        if (is_string($value)) {
            $value = trim($value);
        }
        if (self::isValidPort($value)) {
            return (int)$value;
        }

        $default = (int)(self::getDefaultArrayValues()[$key] ?? 0);
        // Config generation reads the same keys many times; report each key once per process.
        if (!isset(self::$reportedInvalidPorts[$key])) {
            self::$reportedInvalidPorts[$key] = true;
            SystemMessages::sysLogMsg(
                __METHOD__,
                "Invalid stored value of $key, the default port $default is used instead",
                LOG_WARNING
            );
        }

        return $default;
    }
}
