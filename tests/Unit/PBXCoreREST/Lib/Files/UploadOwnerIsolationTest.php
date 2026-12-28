<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Files;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\Files\DownloadNewFirmwareAction;
use MikoPBX\PBXCoreREST\Lib\Files\UploadFileAction;
use MikoPBX\PBXCoreREST\Lib\FilesManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\SoundFilesManagementProcessor;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use ReflectionProperty;

/**
 * GHSA-6g8v-hrp7-qh52: no files endpoint may change an upload that belongs to another user.
 */
final class UploadOwnerIsolationTest extends TestCase
{
    private string $tmpDir = '';

    private string $uploadDir = '';

    protected function setUp(): void
    {
        parent::setUp();
        $this->tmpDir = (string)realpath(sys_get_temp_dir()) . '/upload_owner_' . bin2hex(random_bytes(4));
        $this->uploadDir = $this->tmpDir . '/www_cache/upload_cache';
        mkdir($this->uploadDir . '/victim', 0o755, true);
        file_put_contents($this->uploadDir . '/victim/module.zip', 'original');
        (new ReflectionProperty(Directories::class, 'dirCache'))->setValue(null, [
            Directories::WWW_UPLOAD_DIR => $this->uploadDir,
            Directories::CORE_TEMP_DIR => $this->tmpDir,
        ]);
    }

    protected function tearDown(): void
    {
        Directories::reset();
        exec('rm -rf ' . escapeshellarg($this->tmpDir));
        parent::tearDown();
    }

    private function isWorkerInputPath(string $path): bool
    {
        return (new ReflectionMethod(FilesManagementProcessor::class, 'isWorkerInputPath'))->invoke(null, $path);
    }

    public function testUploadAndInstallDirectoriesAreNotWritable(): void
    {
        symlink($this->uploadDir, $this->tmpDir . '/link');
        $paths = [
            "$this->uploadDir/victim/module.zip",
            "$this->uploadDir/victim/merge_settings",
            "$this->uploadDir/new/dir/file.txt",
            "$this->tmpDir//www_cache/./upload_cache//victim/module.zip",
            "$this->tmpDir/link/victim/module.zip",
            "$this->tmpDir/link/new/file.txt",
            "$this->tmpDir/module-operations/uid/module.zip",
            "$this->tmpDir//module-operations//uid/module.zip",
        ];
        foreach ($paths as $path) {
            $this->assertTrue($this->isWorkerInputPath($path), $path);
        }
    }

    public function testOtherDirectoriesStayWritable(): void
    {
        $this->assertFalse($this->isWorkerInputPath("$this->tmpDir/file.txt"));
        $this->assertFalse($this->isWorkerInputPath("$this->tmpDir/new/dir/file.txt"));
        $this->assertFalse($this->isWorkerInputPath("$this->tmpDir/www_cache/upload_cache_other/file.txt"));
    }

    public function testFirmwareDownloadCannotTargetAnotherUpload(): void
    {
        $method = new ReflectionMethod(DownloadNewFirmwareAction::class, 'downloadDir');
        $first = UploadFileAction::uploadOwner(['token_id' => '1']);
        $second = UploadFileAction::uploadOwner(['token_id' => '2']);
        $upload = UploadFileAction::scopedUploadId('818-Modulezip', $first);

        $this->assertNotSame("$this->uploadDir/$upload", $method->invoke(null, $this->uploadDir, $upload, $second));
        $this->assertNotSame(
            $method->invoke(null, $this->uploadDir, '2026.12.21', $first),
            $method->invoke(null, $this->uploadDir, '2026.12.21', $second)
        );
    }

    /**
     * @return array{action: string, data: array<string, mixed>, sessionContext: array<string, string>}
     */
    private function putRequest(string $path, mixed $content): array
    {
        return [
            'action' => 'update',
            'data' => ['id' => $path, 'content' => $content],
            'sessionContext' => ['token_id' => '1'],
        ];
    }

    public function testPutRejectsStorageAndWorkerDirectories(): void
    {
        $paths = [
            "$this->uploadDir/victim/module.zip",
            '/storage/usbdisk1/mikopbx/astspool/outgoing/unit-test.call',
            '/storage/usbdisk1/mikopbx/tmp/log-settings-sys.json',
        ];
        foreach ($paths as $path) {
            $result = FilesManagementProcessor::callBack($this->putRequest($path, 'replaced'));
            $this->assertFalse($result->success, $path);
        }
        $this->assertSame('original', file_get_contents("$this->uploadDir/victim/module.zip"));
        $this->assertFileDoesNotExist($paths[1]);
    }

    public function testPutWritesTextIntoTmpButDoesNotFollowSymlinks(): void
    {
        $dir = '/tmp/' . basename($this->tmpDir) . '_put';
        mkdir($dir);
        try {
            $this->assertTrue(FilesManagementProcessor::callBack($this->putRequest("$dir/a.txt", 'text'))->success);
            $this->assertSame('text', file_get_contents("$dir/a.txt"));

            $this->assertFalse(FilesManagementProcessor::callBack($this->putRequest("$dir/b.txt", ['x']))->success);
            $this->assertFileDoesNotExist("$dir/b.txt");

            symlink("$dir/target.txt", "$dir/link.txt");
            $this->assertFalse(FilesManagementProcessor::callBack($this->putRequest("$dir/link.txt", 'x'))->success);
            $this->assertFileDoesNotExist("$dir/target.txt");
        } finally {
            exec('rm -rf ' . escapeshellarg($dir));
        }
    }

    public function testFirmwareDownloadIsSeparatedFromUploadsOfTheSameOwner(): void
    {
        $method = new ReflectionMethod(DownloadNewFirmwareAction::class, 'downloadDir');
        $owner = UploadFileAction::uploadOwner(['token_id' => '1']);

        $this->assertNotSame(
            "$this->uploadDir/" . UploadFileAction::scopedUploadId('fw1', $owner),
            $method->invoke(null, $this->uploadDir, 'fw1', $owner)
        );
    }

    public function testConvertUsesTheOwnerOfTheRequest(): void
    {
        $owner = UploadFileAction::uploadOwner(['token_id' => '2']);
        $dir = "$this->uploadDir/" . UploadFileAction::scopedUploadId('package', $owner);
        mkdir($dir);
        file_put_contents("$dir/module.zip", 'original');

        $result = SoundFilesManagementProcessor::callBack([
            'action' => 'convertAudioFile',
            'data' => ['temp_filename' => "$dir/module.zip", 'category' => 'custom', 'uploadOwner' => $owner],
            'sessionContext' => ['token_id' => '1'],
        ]);

        $this->assertFalse($result->success);
        $this->assertFileExists("$dir/module.zip");
    }

    public function testSoundRouteRejectsOtherCategories(): void
    {
        foreach (['archive', 'firmware', '', 'unknown'] as $category) {
            $result = SoundFilesManagementProcessor::callBack([
                'action' => 'uploadFile',
                'data' => ['category' => $category],
                'sessionContext' => [],
            ]);
            $this->assertSame(['Invalid sound file category'], $result->messages['error'] ?? null);
        }
    }
}
