<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Files;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\Files\GetFileContentAction;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use ReflectionProperty;

/**
 * GET /files/{path} must not serve logs: they belong to the syslog API and its permission.
 */
class GetFileContentActionLogsTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = (string)realpath(sys_get_temp_dir()) . '/files_logs_' . bin2hex(random_bytes(4));
        mkdir($this->root . '/log', 0o755, true);
        symlink($this->root . '/log', $this->root . '/loglink');
        // The configured directory may be a symlink, the checked path is always resolved
        (new ReflectionProperty(Directories::class, 'dirCache'))
            ->setValue(null, [Directories::CORE_LOGS_DIR => $this->root . '/loglink']);
    }

    protected function tearDown(): void
    {
        Directories::reset();
        unlink($this->root . '/loglink');
        rmdir($this->root . '/log');
        rmdir($this->root);
        parent::tearDown();
    }

    /**
     * @dataProvider pathProvider
     */
    public function testIsLogFile(string $path, bool $expected): void
    {
        $method = new ReflectionMethod(GetFileContentAction::class, 'isLogFile');
        $this->assertSame($expected, $method->invoke(null, $this->root . $path));
    }

    /**
     * @return array<string, array{string, bool}>
     */
    public static function pathProvider(): array
    {
        return [
            'access log' => ['/log/nginx/access.log', true],
            'rotated log' => ['/log/nginx/access.log.0.gz', true],
            'neighbour with the same prefix' => ['/logs-export/report.txt', false],
            'other data' => ['/media/custom/hello.wav', false],
        ];
    }
}
