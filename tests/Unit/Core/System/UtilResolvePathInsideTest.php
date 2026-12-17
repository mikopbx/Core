<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System;

use MikoPBX\Core\System\Util;
use PHPUnit\Framework\TestCase;

/**
 * Util::resolvePathInside() is the shared path-confinement check for REST actions
 * (firmware status/upgrade, CSV import, sound conversion).
 */
final class UtilResolvePathInsideTest extends TestCase
{
    private string $tmpDir = '';

    protected function setUp(): void
    {
        parent::setUp();
        // realpath: on macOS sys_get_temp_dir() sits behind the /var -> /private/var symlink.
        $this->tmpDir = realpath(sys_get_temp_dir()) . '/resolve_inside_' . bin2hex(random_bytes(4));
        mkdir("{$this->tmpDir}/root/sub", 0o755, true);
        mkdir("{$this->tmpDir}/root2");
        mkdir("{$this->tmpDir}/outside");
        touch("{$this->tmpDir}/root/sub/file");
        touch("{$this->tmpDir}/root2/file");
    }

    protected function tearDown(): void
    {
        exec('rm -rf ' . escapeshellarg($this->tmpDir));
        parent::tearDown();
    }

    public function testReturnsCanonicalPathOfDescendant(): void
    {
        $root = "{$this->tmpDir}/root";

        $this->assertSame("$root/sub/file", Util::resolvePathInside($root, "$root//sub/./file"));
        $this->assertSame("$root/sub", Util::resolvePathInside("$root/", "$root/sub/"));
    }

    public function testRootItselfIsNotInside(): void
    {
        $root = "{$this->tmpDir}/root";

        $this->assertNull(Util::resolvePathInside($root, $root));
        $this->assertNull(Util::resolvePathInside($root, "$root/sub/.."));
    }

    public function testSiblingWithSamePrefixIsOutside(): void
    {
        $this->assertNull(Util::resolvePathInside("{$this->tmpDir}/root", "{$this->tmpDir}/root2/file"));
    }

    public function testTraversalAndSymlinkEscapesAreOutside(): void
    {
        $root = "{$this->tmpDir}/root";
        symlink("{$this->tmpDir}/outside", "$root/link");

        $this->assertNull(Util::resolvePathInside($root, "$root/../outside"));
        $this->assertNull(Util::resolvePathInside($root, "$root/link"));
    }

    public function testSymlinkedRootIsResolved(): void
    {
        symlink("{$this->tmpDir}/root", "{$this->tmpDir}/root-link");

        $this->assertSame(
            "{$this->tmpDir}/root/sub/file",
            Util::resolvePathInside("{$this->tmpDir}/root-link", "{$this->tmpDir}/root/sub/file")
        );
    }

    public function testMissingPathsAndNulBytesAreRejected(): void
    {
        $root = "{$this->tmpDir}/root";

        $this->assertNull(Util::resolvePathInside($root, "$root/absent"));
        $this->assertNull(Util::resolvePathInside("{$this->tmpDir}/absent", "$root/sub/file"));
        $this->assertNull(Util::resolvePathInside($root, "$root/sub\0/file"));
    }
}
