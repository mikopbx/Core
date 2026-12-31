<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System\Configs;

use MikoPBX\Core\System\Configs\ACPIDConf;
use PHPUnit\Framework\TestCase;

/**
 * The arm64 image has no standalone acpid, only the BusyBox applet. It was started with
 * the standalone daemon's options, exited with "invalid option -- 'n'", and the power
 * button (EC2 Stop, hypervisor "shut down") was never handled.
 */
final class ACPIDConfTest extends TestCase
{
    private const string ROOTFS = __DIR__ . '/../../../../../src/Core/System/RootFS';

    public function testBusyBoxAppletGetsOnlyOptionsItSupports(): void
    {
        $command = ACPIDConf::buildStartCommand('/bin/busybox acpid');

        self::assertSame("/bin/busybox acpid -c '/etc/acpi' -p /var/run/acpid.pid", $command);
        self::assertStringNotContainsString(' -n', $command);
        self::assertStringNotContainsString('--pidfile', $command);
    }

    public function testStandaloneDaemonKeepsItsCommandLine(): void
    {
        self::assertFalse(ACPIDConf::isBusyBoxApplet('/usr/sbin/acpid'));
        self::assertSame(
            "/usr/sbin/acpid -c '/etc/acpi/events' -n --pidfile /var/run/acpid.pid",
            ACPIDConf::buildStartCommand('/usr/sbin/acpid')
        );
    }

    public function testBusyBoxPowerButtonHandlerShutsTheSystemDown(): void
    {
        $handler = self::ROOTFS . ACPIDConf::BUSYBOX_POWER_HANDLER;

        self::assertFileExists($handler);
        self::assertTrue(is_executable($handler), 'the applet executes the handler file directly');

        $content = (string)file_get_contents($handler);
        self::assertStringStartsWith("#!/bin/sh\n", $content);
        self::assertStringContainsString('/sbin/shutdown', $content);
    }

    public function testAcpidStartsOnAnyArchitectureOutsideContainers(): void
    {
        $loader = (string)file_get_contents(self::ROOTFS . '/../SystemLoader.php');

        self::assertMatchesRegularExpression(
            '/if \(!System::isContainer\(\)\) \{[^{}]*new ACPIDConf\(\)/',
            $loader
        );
    }
}
