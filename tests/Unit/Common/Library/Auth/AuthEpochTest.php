<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Common\Library\Auth;

use MikoPBX\Common\Library\Auth\AuthEpoch;
use MikoPBX\Common\Library\Auth\RedisTokenStorage;
use PHPUnit\Framework\TestCase;
use Redis;

/**
 * A factory reset bumps the session generation; tokens of an older one must be
 * rejected, including a refresh that rotates its token across the bump (#1235).
 */
class AuthEpochTest extends TestCase
{
    private ?Redis $redis = null;

    public function testMatchesTreatsMissingClaimAsGenerationZero(): void
    {
        $this->assertTrue(AuthEpoch::matches(['userId' => 'admin'], 0));
        $this->assertFalse(AuthEpoch::matches(['userId' => 'admin'], 1));
    }

    public function testMatchesIsStrict(): void
    {
        $this->assertTrue(AuthEpoch::matches([AuthEpoch::CLAIM => 2], 2));
        $this->assertFalse(AuthEpoch::matches([AuthEpoch::CLAIM => 1], 2));
        $this->assertFalse(AuthEpoch::matches([AuthEpoch::CLAIM => '2'], 2));
    }

    public function testRefreshTokenOfOldGenerationIsRejected(): void
    {
        $redis = $this->connectRedis();
        (new RedisTokenStorage($redis, 0))->save('token-a', ['userId' => 'admin']);

        $afterReset = new RedisTokenStorage($redis, 1);
        $this->assertNull($afterReset->get('token-a'));
        $this->assertFalse($afterReset->exists('token-a'));
        $this->assertTrue((new RedisTokenStorage($redis, 0))->exists('token-a'));
    }

    public function testRotationRacingResetKeepsOldGeneration(): void
    {
        $redis = $this->connectRedis();
        $beforeReset = new RedisTokenStorage($redis, 0);
        $beforeReset->save('token-a', ['userId' => 'admin']);

        // The refresh read its session before the bump and rotates after it
        $session = $beforeReset->get('token-a');
        $this->assertNotNull($session);
        $this->assertTrue($beforeReset->rotate('token-a', 'token-b', $session));

        $this->assertNull((new RedisTokenStorage($redis, 1))->get('token-b'));
    }

    public function testRecordWithoutClaimCountsAsGenerationZero(): void
    {
        $redis = $this->connectRedis();
        // Written by a version without session generations
        $redis->setex('refresh_token:' . hash('sha256', 'legacy'), 60, json_encode(['userId' => 'admin']));

        $this->assertNotNull((new RedisTokenStorage($redis, 0))->get('legacy'));
        $this->assertNull((new RedisTokenStorage($redis, 1))->get('legacy'));
    }

    public function testNewLoginAfterResetIsAccepted(): void
    {
        $redis = $this->connectRedis();
        $afterReset = new RedisTokenStorage($redis, 3);
        $afterReset->save('token-new', ['userId' => 'admin']);

        $this->assertSame(3, $afterReset->get('token-new')[AuthEpoch::CLAIM] ?? null);
    }

    protected function tearDown(): void
    {
        if ($this->redis !== null) {
            $this->redis->flushDB();
            $this->redis->close();
        }
        parent::tearDown();
    }

    private function connectRedis(): Redis
    {
        $redisHost = getenv('MIKOPBX_TEST_REDIS_HOST');
        if ($redisHost === false || $redisHost === '') {
            $this->markTestSkipped('MIKOPBX_TEST_REDIS_HOST must point to a dedicated test Redis server');
        }

        $redis = new Redis();
        $redis->connect($redisHost, (int)(getenv('MIKOPBX_TEST_REDIS_PORT') ?: 6379));
        // Flush only the dedicated test database, never the one the connection started on
        $this->assertTrue($redis->select((int)(getenv('MIKOPBX_TEST_REDIS_DATABASE') ?: 15)));
        $this->redis = $redis;
        $this->redis->flushDB();

        return $this->redis;
    }
}
