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

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\System;

use MikoPBX\Core\System\Util;
use MikoPBX\PBXCoreREST\Lib\System\UpgradeFromImageAction;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * Unit tests for the single-disk layout detection that gates the pre-upgrade
 * warning (GitHub #1077).
 *
 * The heavy safety work (preserving partition 4) happens in the shell scripts
 * post-reboot; here we lock down the pure decision function that decides whether
 * Storage and system share one physical disk. It must:
 *   - report single-disk ONLY when both disks are the same non-empty name,
 *   - never misfire on a two-disk layout (the branch we must not break),
 *   - treat unknown/empty disk names as "not single-disk" (fail safe: no false warning).
 */
final class UpgradeFromImageActionTest extends TestCase
{
    /**
     * @dataProvider layoutCases
     */
    public function testIsSingleDiskLayout(string $storageDisk, string $systemDisk, bool $expected): void
    {
        $this->assertSame(
            $expected,
            UpgradeFromImageAction::isSingleDiskLayout($storageDisk, $systemDisk),
            "storageDisk='$storageDisk' systemDisk='$systemDisk'"
        );
    }

    public static function layoutCases(): array
    {
        return [
            // Single-disk: Storage partition 4 sits on the same disk as the system.
            'same disk sda'                 => ['sda', 'sda', true],
            'same disk vda (virtio)'        => ['vda', 'vda', true],
            'same disk nvme'                => ['nvme0n1', 'nvme0n1', true],

            // Two-disk: separate Storage disk — MUST NOT be flagged (protected branch).
            'system sda / storage sdb'      => ['sdb', 'sda', false],
            'system vda / storage vdb'      => ['vdb', 'vda', false],
            'system sda / storage nvme'     => ['nvme0n1', 'sda', false],

            // Degenerate / unresolved inputs must fail safe to "not single-disk".
            'both empty'                    => ['', '', false],
            'empty storage disk'            => ['', 'sda', false],
            'empty system disk'             => ['sda', '', false],

            // Substring look-alikes must not be treated as equal.
            'sda vs sda1 lookalike'         => ['sda1', 'sda', false],
            'sda vs sdaa lookalike'         => ['sdaa', 'sda', false],
        ];
    }

    /**
     * #1295: on LXC the IMG upgrade is refused before the image path is checked or a script is written.
     */
    public function testRefusesUpgradeInLxcContainer(): void
    {
        putenv('container=lxc');
        try {
            $res = UpgradeFromImageAction::main('/nonexistent/mikopbx.img');
        } finally {
            putenv('container');
        }

        $this->assertFalse($res->success);
        $this->assertCount(1, $res->messages);
        $this->assertStringContainsString('lxc', strtolower((string)$res->messages[0]));
        $this->assertNotContains('Invalid image file location', $res->messages);
        $this->assertArrayNotHasKey('imageFileLocation', $res->data);
    }

    /**
     * #1491: the initramfs of current images is xz-compressed. Reading it with gunzip only failed every time,
     * and the upgrade silently ran the old system's pbx_firmware instead of the new image's one.
     */
    public function testExtractsUpdateScriptFromXzInitramfs(): void
    {
        $xz = Util::which('xz');
        $cpio = Util::which('cpio');
        if (!is_executable($xz) || !is_executable($cpio)) {
            $this->markTestSkipped('xz and cpio are needed to build an initramfs fixture');
        }
        $dir = sys_get_temp_dir() . '/upgrade-initramfs-' . uniqid('', true);
        mkdir("$dir/root/sbin", 0700, true);
        try {
            $script = "#!/bin/bash\necho new-image-pbx_firmware\n";
            file_put_contents("$dir/root/sbin/pbx_firmware", $script);
            exec(
                'cd ' . escapeshellarg("$dir/root") . " && find . | $cpio -o -H newc 2>/dev/null"
                . " | $xz -6 --check=crc32 > " . escapeshellarg("$dir/initramfs.igz"),
                $out,
                $rc
            );
            $this->assertSame(0, $rc, 'could not build the xz initramfs fixture');

            $extract = new ReflectionMethod(UpgradeFromImageAction::class, 'extractFileFromInitramfs');
            $extract->setAccessible(true);
            $extract->invoke(null, "$dir/initramfs.igz", 'sbin/pbx_firmware', "$dir/pbx_firmware");

            $this->assertSame($script, (string)file_get_contents("$dir/pbx_firmware"));
        } finally {
            exec('rm -rf ' . escapeshellarg($dir));
        }
    }
}
