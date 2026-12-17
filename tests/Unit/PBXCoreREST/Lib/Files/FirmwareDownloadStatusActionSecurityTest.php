<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Files;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\Files\FirmwareDownloadStatusAction;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;
use ReflectionProperty;

/**
 * GHSA-q35g-m799-x8pp: files:firmwareStatus fed dirname(filename) into a shell process lookup
 * and returned that directory's `error`/`progress` files. Only "<uploadDir>/<version>/update.img"
 * may pass, and the directory is checked before any filesystem access or process lookup.
 */
final class FirmwareDownloadStatusActionSecurityTest extends TestCase
{
    private string $tmpDir = '';

    private string $uploadDir = '';

    private ?Di $previousDi = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tmpDir = sys_get_temp_dir() . '/fw_status_' . bin2hex(random_bytes(4));
        $this->uploadDir = $this->tmpDir . '/upload_cache';
        mkdir($this->uploadDir, 0o755, true);
        (new ReflectionProperty(Directories::class, 'dirCache'))
            ->setValue(null, [Directories::WWW_UPLOAD_DIR => $this->uploadDir]);
        // Processes::mwExec() must really run (no debugMode echo) for the injection check.
        $this->previousDi = Di::getDefault();
        Di::reset();
    }

    protected function tearDown(): void
    {
        Directories::reset();
        if ($this->previousDi !== null) {
            Di::setDefault($this->previousDi);
        }
        $this->removeTree($this->tmpDir);
        parent::tearDown();
    }

    public function testReporterPayloadIsRejectedWithoutRunningIt(): void
    {
        $proof = $this->tmpDir . '/pwned';
        $res = FirmwareDownloadStatusAction::main("/tmp/x'&touch $proof #/firmware.img");

        $this->assertRejected($res);
        $this->assertFileDoesNotExist($proof);
    }

    public function testPayloadInsideUploadDirVersionIsRejected(): void
    {
        $proof = $this->tmpDir . '/pwned';
        $res = FirmwareDownloadStatusAction::main("{$this->uploadDir}/x'&touch $proof #/update.img");

        $this->assertRejected($res);
        $this->assertFileDoesNotExist($proof);
    }

    public function testDirectoryOutsideUploadDirIsNotRead(): void
    {
        $outside = $this->tmpDir . '/outside';
        mkdir($outside);
        file_put_contents("$outside/progress", '42');
        file_put_contents("$outside/error", 'secret');

        $res = FirmwareDownloadStatusAction::main("$outside/update.img");

        $this->assertRejected($res);
        $this->assertStringNotContainsString('secret', json_encode($res->getResult()));
    }

    public function testParentTraversalIsRejected(): void
    {
        file_put_contents("{$this->tmpDir}/progress", '100');

        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}/../update.img"));
        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}/./update.img"));
        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}/a/../../x/update.img"));
    }

    public function testNulByteIsRejectedNotThrown(): void
    {
        mkdir("{$this->uploadDir}/2026.1.1");

        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}\0x/2026.1.1/update.img"));
    }

    public function testVersionSymlinkLeavingUploadDirIsRejected(): void
    {
        $outside = $this->tmpDir . '/outside';
        mkdir($outside);
        file_put_contents("$outside/progress", '100');
        symlink($outside, "{$this->uploadDir}/2026.1.1");

        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}/2026.1.1/update.img"));
    }

    public function testOtherFileNameIsRejected(): void
    {
        mkdir("{$this->uploadDir}/2026.1.1");
        file_put_contents("{$this->uploadDir}/2026.1.1/progress", '100');

        $this->assertRejected(FirmwareDownloadStatusAction::main("{$this->uploadDir}/2026.1.1/firmware.img"));
    }

    public function testCompletedDownloadReportsConfiguredPath(): void
    {
        mkdir("{$this->uploadDir}/2026.1.1");
        file_put_contents("{$this->uploadDir}/2026.1.1/progress", '100');

        // A differently spelled path to the same directory is answered in the producer's form.
        $res = FirmwareDownloadStatusAction::main("{$this->uploadDir}//2026.1.1/update.img");

        $this->assertTrue($res->success);
        $this->assertSame('DOWNLOAD_COMPLETE', $res->data['d_status']);
        $this->assertSame("{$this->uploadDir}/2026.1.1/update.img", $res->data['filePath']);
    }

    public function testStartedDownloadWithoutProgressIsNotFound(): void
    {
        mkdir("{$this->uploadDir}/2026.1.1");

        $res = FirmwareDownloadStatusAction::main("{$this->uploadDir}/2026.1.1/update.img");

        $this->assertFalse($res->success);
        $this->assertNull($res->httpCode);
        $this->assertSame('0', $res->data['d_status_progress']);
    }

    private function assertRejected(object $res): void
    {
        $this->assertFalse($res->success);
        $this->assertSame(400, $res->httpCode);
        $this->assertSame(['Invalid firmware file name'], $res->messages['error'] ?? null);
        $this->assertSame([], $res->data);
    }

    private function removeTree(string $path): void
    {
        if (is_link($path) || is_file($path)) {
            unlink($path);
            return;
        }
        if (!is_dir($path)) {
            return;
        }
        foreach (scandir($path) ?: [] as $entry) {
            if ($entry !== '.' && $entry !== '..') {
                $this->removeTree("$path/$entry");
            }
        }
        rmdir($path);
    }
}
