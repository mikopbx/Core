<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\System;

use MikoPBX\Common\Models\ApiKeys;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\PBXCoreREST\Lib\System\RestoreDefaultSettingsAction;
use MikoPBX\Tests\Unit\AbstractUnitTest;
use Phalcon\Di\Di;

/**
 * The factory reset deletes API keys and locks new ones until the reboot, or changes nothing.
 * Destructive for the keys of the station: skipped when it has any.
 */
class RestoreDefaultSettingsApiKeysTest extends AbstractUnitTest
{
    private const string TRIGGER = 'test_keep_api_keys';

    protected function setUp(): void
    {
        parent::setUp();
        if (ApiKeys::count() > 0) {
            $this->markTestSkipped('The station has API keys');
        }
        $this->assertTrue($this->newKey()->save());
    }

    protected function tearDown(): void
    {
        $db = Di::getDefault()->get('db');
        $db->execute('DROP TRIGGER IF EXISTS ' . self::TRIGGER);
        $db->execute("DELETE FROM m_ApiKeys WHERE description = 'reset test'");
        PbxSettings::setValueByKey(PbxSettings::API_KEYS_LOCKED, '0');
        parent::tearDown();
    }

    public function testDeletesKeysAndLocksNewOnes(): void
    {
        $loadedBefore = ApiKeys::findFirst();
        $this->assertTrue(RestoreDefaultSettingsAction::deleteApiKeys());
        $this->assertSame(0, ApiKeys::count());
        $this->assertSame('1', $this->storedLock());

        // Neither a new key nor a record read before the reset is stored
        $this->assertFalse($this->newKey()->save());
        $this->assertFalse($loadedBefore->save());
        $this->assertSame(0, ApiKeys::count());

        // Boot removes the lock
        $this->assertTrue(PbxSettings::setValueByKey(PbxSettings::API_KEYS_LOCKED, '0'));
        $this->assertTrue($this->newKey()->save());
        $this->assertSame(1, ApiKeys::count());
    }

    public function testFailureChangesNothing(): void
    {
        $db = Di::getDefault()->get('db');
        $db->execute(
            'CREATE TRIGGER ' . self::TRIGGER . " BEFORE DELETE ON m_ApiKeys BEGIN SELECT RAISE(ABORT, 'kept'); END"
        );
        $error = '';
        $this->assertFalse(RestoreDefaultSettingsAction::deleteApiKeys($error));
        $this->assertStringContainsString('kept', $error);
        $this->assertSame(1, ApiKeys::count());
        $this->assertNotSame('1', $this->storedLock());
        $this->assertFalse($db->isUnderTransaction());
    }

    private function newKey(): ApiKeys
    {
        $key = new ApiKeys();
        $key->description = 'reset test';
        $key->key_hash = 'x';
        return $key;
    }

    private function storedLock(): ?string
    {
        return PbxSettings::findFirstByKey(PbxSettings::API_KEYS_LOCKED)?->value;
    }
}
