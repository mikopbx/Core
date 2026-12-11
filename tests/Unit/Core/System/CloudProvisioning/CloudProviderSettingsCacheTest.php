<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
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

namespace MikoPBX\Tests\Unit\Core\System\CloudProvisioning;

use GuzzleHttp\Promise\FulfilledPromise;
use GuzzleHttp\Promise\PromiseInterface;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Core\System\CloudProvisioning\CloudProvider;
use MikoPBX\Tests\Unit\AbstractUnitTest;
use Phalcon\Di\Di;

/**
 * Issue #1437: provisioning writes PbxSettings into SQLite — directly and through the ORM —
 * while the following boot stage reads the same keys through getValueByKey(). On a first
 * start that served the cached pre-provisioning values: authorized_keys was written empty
 * and the welcome banner reported SSH password auth as disabled.
 *
 * The tests need the MikoPBX database (/cf/conf/mikopbx.db) and Redis, so they run inside
 * the container; outside it they are skipped.
 */
final class CloudProviderSettingsCacheTest extends AbstractUnitTest
{
    private const string TEST_KEY = PbxSettings::RTP_STUN_SERVER;
    private const string DB_PATH = '/cf/conf/mikopbx.db';
    private const string CACHE_HASH = 'PbxSettings';

    private string $originalValue = '';
    private TestableCloudProvider $provider;

    protected function setUp(): void
    {
        parent::setUp();
        if (!file_exists(self::DB_PATH)) {
            self::markTestSkipped('Needs the MikoPBX SQLite database and Redis - run inside the container.');
        }
        $this->originalValue = PbxSettings::getValueByKey(self::TEST_KEY, false);
        $this->provider = new TestableCloudProvider();
    }

    protected function tearDown(): void
    {
        if (file_exists(self::DB_PATH)) {
            $messages = [];
            PbxSettings::setValueByKey(self::TEST_KEY, $this->originalValue, $messages);
            PbxSettings::rebuildCache();
        }
        parent::tearDown();
    }

    public function testDirectWriteIsVisibleThroughCachedRead(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'stale.example.org:3478', $messages));
        PbxSettings::rebuildCache();
        self::assertSame(
            'stale.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'Precondition: the cache holds the pre-provisioning value.'
        );

        self::assertTrue($this->provider->writeDirect(self::TEST_KEY, 'fresh.example.org:3478'));

        self::assertSame(
            'fresh.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'A direct SQLite write must be visible through getValueByKey() in the same boot.'
        );
        self::assertContains(self::TEST_KEY, $this->provider->changedSettings());
    }

    public function testDirectWriteKeepsMultilineValueIntact(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'stale.example.org:3478', $messages));
        PbxSettings::rebuildCache();

        $multiline = "ssh-rsa AAAAB3NzaC1yc2E\nssh-ed25519 BBBBC3NzaC1lZDI1";
        self::assertTrue($this->provider->writeDirect(self::TEST_KEY, $multiline));

        self::assertSame(
            $multiline,
            PbxSettings::getValueByKey(self::TEST_KEY),
            'Multi-line values (SSH keys) must reach the cache verbatim.'
        );
    }

    public function testOrmWriteIsVisibleThroughCachedRead(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'stale.example.org:3478', $messages));
        PbxSettings::rebuildCache();
        self::assertSame(
            'stale.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'Precondition: the cache holds the pre-provisioning value.'
        );

        // DockerCloud/LxcCloud apply ENV and Proxmox overrides through the ORM, not the
        // direct SQLite helper; save() alone leaves the Redis hash stale.
        $this->provider->writeOrm(self::TEST_KEY, 'fresh.example.org:3478');

        self::assertSame(
            'fresh.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY),
            'An ORM write during provisioning must be visible through getValueByKey() in the same boot.'
        );
        self::assertSame(
            'fresh.example.org:3478',
            PbxSettings::getValueByKey(self::TEST_KEY, false),
            'The value must also be stored in the database.'
        );
    }

    public function testDirectWriteDoesNotCreatePartialCacheHash(): void
    {
        $messages = [];
        self::assertTrue(PbxSettings::setValueByKey(self::TEST_KEY, 'stale.example.org:3478', $messages));
        $redis = Di::getDefault()->getShared(ManagedCacheProvider::SERVICE_NAME)->getAdapter();
        $redis->select(ManagedCacheProvider::DATABASE_INDEX);
        $redis->del(self::CACHE_HASH);

        self::assertTrue($this->provider->writeDirect(self::TEST_KEY, 'fresh.example.org:3478'));

        self::assertSame(
            0,
            (int)$redis->exists(self::CACHE_HASH),
            'A direct write must not create the settings hash with a single field: '
            . 'getAllPbxSettings() would take it for a complete cache.'
        );
        $all = PbxSettings::getAllPbxSettings();
        self::assertSame('fresh.example.org:3478', $all[self::TEST_KEY]);
        self::assertSame(
            PbxSettings::getValueByKey(PbxSettings::PBX_NAME, false),
            $all[PbxSettings::PBX_NAME],
            'Other settings must be loaded from the database, not replaced by defaults.'
        );
    }
}

/**
 * Exposes the protected direct SQLite write helper of CloudProvider.
 */
final class TestableCloudProvider extends CloudProvider
{
    public function checkAvailability(): PromiseInterface
    {
        return new FulfilledPromise(false);
    }

    public function provision(): bool
    {
        return false;
    }

    public function writeDirect(string $key, string $value): bool
    {
        return $this->updatePbxSettingsDirect($key, $value);
    }

    public function writeOrm(string $key, string $value): void
    {
        $this->updatePbxSettings($key, $value);
    }

    /**
     * @return array<string>
     */
    public function changedSettings(): array
    {
        return $this->getChangedSettings();
    }
}
