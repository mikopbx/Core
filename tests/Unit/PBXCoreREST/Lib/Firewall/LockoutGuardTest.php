<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Firewall;

use MikoPBX\PBXCoreREST\Lib\Firewall\LockoutGuard;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use PHPUnit\Framework\TestCase;

/**
 * #1273: a firewall change must not silently cut the requesting client off the web interface
 */
final class LockoutGuardTest extends TestCase
{
    public function testEmptyRuleSetAllowsEveryone(): void
    {
        $this->assertTrue(LockoutGuard::isWebAllowed('203.0.113.7', []));
    }

    public function testFirstNarrowRuleExcludesOtherNetworks(): void
    {
        $rules = [['permit' => '192.168.100.0/24', 'web' => true]];
        $this->assertTrue(LockoutGuard::isWebAllowed('192.168.100.20', $rules));
        $this->assertFalse(LockoutGuard::isWebAllowed('203.0.113.7', $rules));
    }

    public function testCatchAllKeepsOtherNetworksReachable(): void
    {
        $rules = [
            ['permit' => '192.168.100.0/24', 'web' => true],
            ['permit' => '0.0.0.0/0', 'web' => true],
        ];
        $this->assertTrue(LockoutGuard::isWebAllowed('203.0.113.7', $rules));
    }

    public function testNetworkWithWebBlockedDoesNotAllow(): void
    {
        $rules = [
            ['permit' => '0.0.0.0/0', 'web' => false],
            ['permit' => '10.0.0.0/8', 'web' => true],
        ];
        $this->assertFalse(LockoutGuard::isWebAllowed('203.0.113.7', $rules));
        $this->assertTrue(LockoutGuard::isWebAllowed('10.1.2.3', $rules));
    }

    public function testIpv6ClientNeedsIpv6Rule(): void
    {
        $rules = [['permit' => '0.0.0.0/0', 'web' => true]];
        $this->assertFalse(LockoutGuard::isWebAllowed('2001:db8::5', $rules));
        $rules[] = ['permit' => '::/0', 'web' => true];
        $this->assertTrue(LockoutGuard::isWebAllowed('2001:db8::5', $rules));
    }

    public function testIpv4MappedAddressIsMatchedAsIpv4(): void
    {
        $rules = [['permit' => '192.168.100.0/24', 'web' => true]];
        $this->assertTrue(LockoutGuard::isWebAllowed('::ffff:192.168.100.20', $rules));
        $this->assertFalse(LockoutGuard::isWebAllowed('::ffff:203.0.113.7', $rules));
    }

    public function testLoopbackAndUnparsableAddressesAreNeverRefused(): void
    {
        $rules = [['permit' => '192.168.100.0/24', 'web' => true]];
        $this->assertTrue(LockoutGuard::isWebAllowed('127.0.0.1', $rules));
        $this->assertTrue(LockoutGuard::isWebAllowed('::1', $rules));
        $this->assertTrue(LockoutGuard::isWebAllowed('not-an-ip', $rules));
    }

    public function testForceAndMissingClientSkipTheCheck(): void
    {
        $res = new PBXApiResult();
        $this->assertTrue(LockoutGuard::allows(['clientIp' => '203.0.113.7', 'force' => 'true'], $res));
        $this->assertTrue(LockoutGuard::allows(['force' => false], $res));
        // A client already outside the rules is not refused for unrelated changes
        $this->assertTrue(LockoutGuard::allows(['clientIp' => '203.0.113.7'], $res, false));
        $this->assertNull($res->httpCode);
    }
}
