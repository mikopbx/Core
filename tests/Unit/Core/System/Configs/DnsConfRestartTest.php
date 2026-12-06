<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System\Configs;

use MikoPBX\Core\System\Configs\DnsConf;
use PHPUnit\Framework\TestCase;

/**
 * Checks which restart path DnsConf::reStart() selects.
 *
 * Monit is not running during the boot process, so a "monit restart dnsmasq" issued
 * from the DHCP "bound" handler is a no-op. The daemon must be restarted directly in
 * that window, otherwise it keeps the upstreams it was started with.
 *
 * @package MikoPBX\Tests\Unit\Core\System\Configs
 */
final class DnsConfRestartTest extends TestCase
{
    public function testDaemonIsRestartedDirectlyWhenMonitIsNotRunning(): void
    {
        $dnsConf = new TestableDnsConf();
        $dnsConf->monitAvailable = false;

        self::assertTrue($dnsConf->reStart());
        self::assertSame(['resolveConfGenerate', 'generateMonitConf', 'restartWithoutMonit'], $dnsConf->calls);
    }

    public function testDaemonIsRestartedThroughMonitWhenItIsRunning(): void
    {
        $dnsConf = new TestableDnsConf();
        $dnsConf->monitAvailable = true;

        self::assertTrue($dnsConf->reStart());
        self::assertSame(['resolveConfGenerate', 'generateMonitConf', 'monitRestart'], $dnsConf->calls);
    }
}

final class TestableDnsConf extends DnsConf
{
    public bool $monitAvailable = true;
    /** @var array<int, string> Methods called by reStart(), in order. */
    public array $calls = [];

    public function __construct()
    {
    }

    public function resolveConfGenerate(array $dns = []): void
    {
        // No filesystem access in unit tests.
        $this->calls[] = 'resolveConfGenerate';
    }

    public function generateMonitConf(): bool
    {
        $this->calls[] = 'generateMonitConf';
        return true;
    }

    public function monitRestart(bool $waitStart = true): bool
    {
        $this->calls[] = 'monitRestart';
        return true;
    }

    protected function canRestartViaMonit(): bool
    {
        return $this->monitAvailable;
    }

    protected function restartWithoutMonit(): bool
    {
        $this->calls[] = 'restartWithoutMonit';
        return true;
    }
}
