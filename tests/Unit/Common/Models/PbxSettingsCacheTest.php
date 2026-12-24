<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\Tests\Unit\Common\Models;

require_once 'Globals.php';

use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Common\Providers\MainDatabaseProvider;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;

class PbxSettingsCacheTest extends TestCase
{
    private const TEST_KEY = PbxSettings::RTP_STUN_SERVER;

    private string $originalValue = '';

    protected function setUp(): void
    {
        parent::setUp();
        $this->originalValue = PbxSettings::getValueByKey(self::TEST_KEY, false);
    }

    protected function tearDown(): void
    {
        $messages = [];
        PbxSettings::setValueByKey(self::TEST_KEY, $this->originalValue, $messages);
        PbxSettings::rebuildCache();
        parent::tearDown();
    }

    public function testClearCacheRebuildsDedicatedPbxSettingsHash(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'stale.example.org:3478', $messages));
        PbxSettings::rebuildCache();

        $record = PbxSettings::findFirstByKey(self::TEST_KEY);
        self::assertNotNull($record);

        $connection = $record->getWriteConnection();
        self::assertTrue($connection->execute(
            'UPDATE m_PbxSettings SET value = :value WHERE key = :key',
            [
                'value' => 'fresh.example.org:3478',
                'key' => self::TEST_KEY,
            ]
        ));

        self::assertSame(
            'stale.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'Precondition: cached hash should still contain the stale value before explicit cache clear.'
        );

        PbxSettings::clearCache(PbxSettings::class);

        self::assertSame(
            'fresh.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'PbxSettings::clearCache() must rebuild the dedicated Redis hash from m_PbxSettings.'
        );
    }

    public function testModelEventClearCacheUsesPbxSettingsOverride(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'event-stale.example.org:3478', $messages));
        PbxSettings::rebuildCache();

        $record = PbxSettings::findFirstByKey(self::TEST_KEY);
        self::assertNotNull($record);
        $record->value = 'event-fresh.example.org:3478';
        self::assertTrue($record->update());

        self::assertSame(
            'event-fresh.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'PbxSettings afterSave must dispatch to PbxSettings::clearCache() and rebuild the dedicated Redis hash.'
        );
    }

    public function testUncommittedValueNeverReachesRedis(): void
    {
        $this->saveValue('old');

        try {
            BaseActionHelper::executeInTransaction(function (): void {
                $this->saveValue('new');
                self::assertSame('old', $this->redisValue(), 'Other processes must read the committed value.');
                self::assertSame('new', PbxSettings::getValueByKey(self::TEST_KEY));
                self::assertSame('new', PbxSettings::getAllPbxSettings()[self::TEST_KEY]);
                self::assertSame('old', $this->redisValue(), 'Reads must not publish the uncommitted value.');
                throw new \DomainException('second save failed');
            });
            self::fail('Expected the transaction to fail');
        } catch (\DomainException) {
        }

        self::assertSame('old', $this->redisValue());
        self::assertSame('old', PbxSettings::getValueByKey(self::TEST_KEY));
    }

    public function testCommitPublishesTheNewValue(): void
    {
        $this->saveValue('old');

        BaseActionHelper::executeInTransaction(fn() => $this->saveValue('new'));

        self::assertSame('new', $this->redisValue());
        self::assertSame('new', PbxSettings::getValueByKey(self::TEST_KEY));
    }

    public function testNestedCommitDoesNotPublish(): void
    {
        $this->saveValue('old');
        $db = Di::getDefault()->get(MainDatabaseProvider::SERVICE_NAME);

        $db->begin();
        $db->begin();
        $this->saveValue('new');
        $db->commit();
        self::assertSame('old', $this->redisValue());
        $db->commit();

        self::assertSame('new', $this->redisValue());
    }

    public function testManualRollbackKeepsTheCommittedValue(): void
    {
        $this->saveValue('old');
        $db = Di::getDefault()->get(MainDatabaseProvider::SERVICE_NAME);

        $db->begin();
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'new'));
        $db->rollback();

        self::assertSame('old', $this->redisValue());
    }

    public function testFailedCommitRestoresTheCommittedValue(): void
    {
        $this->saveValue('old');
        $db = Di::getDefault()->get(MainDatabaseProvider::SERVICE_NAME);
        $foreignKeys = (int)$db->fetchColumn('PRAGMA foreign_keys');
        $db->execute('PRAGMA foreign_keys = ON');
        // TEMP: only this connection sees the tables
        $db->execute('CREATE TEMP TABLE t1462p (id INTEGER PRIMARY KEY)');
        $db->execute('CREATE TEMP TABLE t1462c (p INTEGER REFERENCES t1462p (id) DEFERRABLE INITIALLY DEFERRED)');

        try {
            BaseActionHelper::executeInTransaction(function () use ($db): void {
                $this->saveValue('new');
                $db->execute('INSERT INTO t1462c VALUES (99)');
            });
            self::fail('Expected the commit to fail');
        } catch (\PDOException) {
            self::assertSame('old', $this->redisValue());
        } finally {
            $db->execute('DROP TABLE t1462c');
            $db->execute('DROP TABLE t1462p');
            $db->execute("PRAGMA foreign_keys = $foreignKeys");
        }
    }

    public function testRebuildDoesNotOverwriteANewerValue(): void
    {
        $this->saveValue('old');
        $db = Di::getDefault()->get(MainDatabaseProvider::SERVICE_NAME);
        $raced = false;
        $db->getEventsManager()->attach('db:afterQuery', function () use ($db, &$raced): void {
            if ($raced) {
                return;
            }
            $raced = true;
            // Another process commits and publishes between the read and the write of this rebuild
            $other = new \PDO('sqlite:' . $db->getDescriptor()['dbname']);
            $other->prepare('UPDATE m_PbxSettings SET value = ? WHERE key = ?')->execute(['new', self::TEST_KEY]);
            $this->redis()->hSet('PbxSettings', self::TEST_KEY, 'new');
        });

        PbxSettings::rebuildCache();

        self::assertTrue($raced);
        self::assertSame('new', $this->redisValue());
    }

    public function testRebuildSucceedsWhileOthersKeepWriting(): void
    {
        $this->saveValue('new');
        $this->redis()->hSet('PbxSettings', self::TEST_KEY, 'old');
        $busy = true;
        $db = Di::getDefault()->get(MainDatabaseProvider::SERVICE_NAME);
        $db->getEventsManager()->attach('db:afterQuery', function () use (&$busy): void {
            if ($busy) {
                $this->redis()->hSet('PbxSettings', 'disturbance', (string)microtime(true));
            }
        });

        PbxSettings::rebuildCache();
        $busy = false;

        self::assertSame('new', $this->redisValue());
    }

    public function testCachedReadDoesNotWriteToRedis(): void
    {
        $this->saveValue('value');
        $redis = $this->redis();
        $redis->watch('PbxSettings');

        self::assertSame('value', PbxSettings::getValueByKey(self::TEST_KEY));

        self::assertNotFalse($redis->multi()->ping()->exec(), 'A cache hit must not disturb a rebuild.');
    }

    private function saveValue(string $value): void
    {
        $record = PbxSettings::findFirstByKey(self::TEST_KEY) ?? new PbxSettings();
        $record->key = self::TEST_KEY;
        $record->value = $value;
        self::assertTrue($record->save());
    }

    /** The value as other processes see it. */
    private function redisValue(): string|false
    {
        return $this->redis()->hGet('PbxSettings', self::TEST_KEY);
    }

    private function redis(): \Redis
    {
        $redis = Di::getDefault()->getShared(ManagedCacheProvider::SERVICE_NAME)->getAdapter();
        $redis->select(ManagedCacheProvider::DATABASE_INDEX);
        return $redis;
    }
}
