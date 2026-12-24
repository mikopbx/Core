<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System;

use MikoPBX\Core\System\ContainerWwwIds;
use PHPUnit\Framework\TestCase;

/**
 * ID_WWW_USER and ID_WWW_GROUP: accepted values and the files that change owner.
 */
final class ContainerWwwIdsTest extends TestCase
{
    private string $sandbox = '';

    protected function tearDown(): void
    {
        if ($this->sandbox !== '') {
            shell_exec('rm -rf ' . escapeshellarg($this->sandbox));
        }
    }

    /**
     * @dataProvider ids
     */
    public function testNormalizeId(string $value, string $expected): void
    {
        self::assertSame($expected, ContainerWwwIds::normalizeId($value));
    }

    public static function ids(): array
    {
        return [
            ['1000', '1000'],
            ['01000', '1000'],
            ['4294967294', '4294967294'],
            ['4294967295', ''],
            ['4294967296', ''],
            ['99999999999999999999', ''],
            ['0', ''],
            ['00', ''],
            ['-1', ''],
            ['1000; id', ''],
            ['', ''],
        ];
    }

    public function testMountPointsAreDecodedAndRootIsLeftOut(): void
    {
        $mountInfo = "1 0 0:1 / / rw - overlay overlay rw\n"
            . "2 1 0:2 / /proc rw - proc proc rw\n"
            . "3 1 0:3 /x /mnt/my\\040backup rw shared:1 - ext4 /dev/sda1 rw\n";

        self::assertSame(['/proc', '/mnt/my backup'], ContainerWwwIds::mountPoints($mountInfo));
    }

    public function testOnlyImageFilesReturnToRoot(): void
    {
        if (posix_getuid() !== 0) {
            self::markTestSkipped('chown needs root');
        }
        $this->sandbox = sys_get_temp_dir() . '/www-ids-' . bin2hex(random_bytes(4));
        $image = "$this->sandbox/bin/tool";
        $other = "$this->sandbox/bin/other";
        $mounted = "$this->sandbox/mnt/[a] b/file";
        foreach ([$image, $other, $mounted] as $file) {
            is_dir(dirname($file)) || mkdir(dirname($file), 0755, true);
            touch($file);
            chown($file, $file === $other ? 1011 : 1000);
            chgrp($file, 1000);
        }

        $commands = ContainerWwwIds::keepImageFilesWithRoot('1000', '1000', [dirname($mounted)], $this->sandbox);
        shell_exec(implode('; ', $commands));

        clearstatcache();
        self::assertSame([0, 0], [fileowner($image), filegroup($image)]);
        self::assertSame([1011, 0], [fileowner($other), filegroup($other)]);
        self::assertSame([1000, 1000], [fileowner($mounted), filegroup($mounted)]);
    }

    public function testNoCommandsForIdsThatDoNotChange(): void
    {
        self::assertSame([], ContainerWwwIds::keepImageFilesWithRoot('', '', []));
    }

    /**
     * @dataProvider volumeOwners
     * @param array<int, string> $expectedOwners Uids whose files are given to www.
     */
    public function testFilesMoveFromTheUidTheVolumesReallyHave(int|false $owner, array $expectedOwners): void
    {
        $commands = ContainerWwwIds::moveFilesToNewUser('1011', '1000', $owner, '/cf/conf');

        self::assertCount(count($expectedOwners), $commands);
        foreach ($expectedOwners as $i => $uid) {
            self::assertStringContainsString(" -user $uid -exec ", $commands[$i]);
            self::assertStringContainsString("-not -path '/cf/conf' ", $commands[$i]);
            self::assertStringEndsWith(' -h 1000 {} +', $commands[$i]);
        }
    }

    public static function volumeOwners(): array
    {
        return [
            'database already moved, another volume may not be' => [1000, ['1011']],
            'user.id written, owners never changed' => [1011, ['1011']],
            'moved to another id before' => [1500, ['1011', '1500']],
            'root-owned database from an old version' => [0, ['1011']],
            'new volume' => [false, ['1011']],
        ];
    }
}
