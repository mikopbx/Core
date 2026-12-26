<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Services;

use MikoPBX\PBXCoreREST\Controllers\Syslog\RestController;
use MikoPBX\PBXCoreREST\Lib\OpenAPI\GetSimplifiedPermissionsAction;
use MikoPBX\PBXCoreREST\Services\ApiKeyPermissionChecker;
use MikoPBX\PBXCoreREST\Services\ApiMetadataRegistry;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * Reading a log is served over POST, but must not require the right to erase it.
 */
class ApiKeyPermissionCheckerReadOnlyPostTest extends TestCase
{
    private const string SYSLOG = '/pbxcore/api/v3/syslog';

    private function isAllowed(array $allowedPaths, string $path, string $method = 'POST'): bool
    {
        $key = (object)[
            'id' => 99,
            'full_permissions' => '0',
            'allowed_paths' => json_encode($allowedPaths),
        ];
        return (new ApiKeyPermissionChecker())->checkPermission($key, $path, $method);
    }

    /**
     * @dataProvider readMethods
     */
    public function testReadKeyMayReadLogs(string $method): void
    {
        $this->assertTrue($this->isAllowed(['/api/v3/syslog' => 'read'], self::SYSLOG . ":$method"));
        $this->assertTrue($this->isAllowed(['/api/v3/syslog' => 'write'], self::SYSLOG . ":$method"));
    }

    public function readMethods(): array
    {
        return [['getLogFromFile'], ['getLogTimeRange']];
    }

    /**
     * @dataProvider writeMethods
     */
    public function testOtherPostMethodsStillNeedWrite(string $method): void
    {
        $this->assertFalse($this->isAllowed(['/api/v3/syslog' => 'read'], self::SYSLOG . ":$method"));
        $this->assertTrue($this->isAllowed(['/api/v3/syslog' => 'write'], self::SYSLOG . ":$method"));
    }

    public function writeMethods(): array
    {
        return [
            ['eraseFile'],
            ['startCapture'],
            ['stopCapture'],
            ['prepareArchive'],
            ['downloadLogFile'],
            ['downloadArchive'],
        ];
    }

    /**
     * @dataProvider lookalikes
     */
    public function testExceptionIsExact(string $path, string $method): void
    {
        $permissions = ['/api/v3/syslog' => 'read', '/api/v3/cdr' => 'read'];
        $this->assertFalse($this->isAllowed($permissions, $path, $method));
    }

    public function lookalikes(): array
    {
        return [
            'collection' => [self::SYSLOG, 'POST'],
            'longer name' => [self::SYSLOG . ':getLogFromFileX', 'POST'],
            'method chained' => [self::SYSLOG . ':getLogFromFile:eraseFile', 'POST'],
            'with record id' => [self::SYSLOG . '/1:getLogFromFile', 'POST'],
            'other resource' => ['/pbxcore/api/v3/cdr:getLogFromFile', 'POST'],
            'other verb' => [self::SYSLOG . ':getLogFromFile', 'DELETE'],
        ];
    }

    public function testNoGrantOnSyslogIsDenied(): void
    {
        $this->assertFalse($this->isAllowed(['/api/v3/cdr' => 'write'], self::SYSLOG . ':getLogFromFile'));
    }

    public function testPermissionListShowsMethodsUnderRead(): void
    {
        $metadata = (new ApiMetadataRegistry())->scanControllers([RestController::class]);
        // The description is not under test and its translation needs the DI container
        foreach ($metadata['resources'] as &$resource) {
            $resource['resource']['description'] = '';
        }
        unset($resource);

        $build = new ReflectionMethod(GetSimplifiedPermissionsAction::class, 'generateSimplifiedStructure');
        $endpoints = $build->invoke(null, $metadata)['resources']['/api/v3/syslog']['endpoints'];

        foreach (['getLogFromFile', 'getLogTimeRange'] as $method) {
            $this->assertContains("POST /api/v3/syslog:$method", $endpoints['read']);
            $this->assertNotContains("POST /api/v3/syslog:$method", $endpoints['write']);
        }
        $this->assertContains('POST /api/v3/syslog:eraseFile', $endpoints['write']);
        $this->assertNotContains('POST /api/v3/syslog:eraseFile', $endpoints['read']);
    }
}
