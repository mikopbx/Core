<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Files;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\Files\DownloadNewFirmwareAction;
use MikoPBX\PBXCoreREST\Lib\Files\UploadFileAction;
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
