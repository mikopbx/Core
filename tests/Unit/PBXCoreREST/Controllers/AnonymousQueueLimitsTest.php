<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Controllers;

use MikoPBX\PBXCoreREST\Controllers\BaseController;
use MikoPBX\PBXCoreREST\Lib\Passkeys\AuthenticationStartAction;
use MikoPBX\PBXCoreREST\Lib\PbxExtensionsProcessor;
use MikoPBX\PBXCoreREST\Lib\UserPageTracker\UserPageTrackerLib;
use PHPUnit\Framework\TestCase;

/**
 * GHSA-234v-gcqg-6x79: what an anonymous client may put into the shared Redis.
 */
final class AnonymousQueueLimitsTest extends TestCase
{
    public function testJobSizeLimitDependsOnTheProcessor(): void
    {
        $core = BaseController::MAX_ANONYMOUS_JOB_BYTES;
        $module = BaseController::MAX_ANONYMOUS_MODULE_JOB_BYTES;

        self::assertFalse(BaseController::isAnonymousJobTooLarge($core, 'CoreProcessor'));
        self::assertTrue(BaseController::isAnonymousJobTooLarge($core + 1, 'CoreProcessor'));
        self::assertFalse(BaseController::isAnonymousJobTooLarge($module, PbxExtensionsProcessor::class));
        self::assertTrue(BaseController::isAnonymousJobTooLarge($module + 1, PbxExtensionsProcessor::class));
    }

    public function testNonAsciiBodyIsNotInflatedByTheQueueEncoding(): void
    {
        $body = (string)json_encode(['text' => str_repeat('я', 25000)], JSON_UNESCAPED_UNICODE);
        $job = BaseController::encodeJob(['data' => json_decode($body, true), 'input' => $body]);

        self::assertNotNull($job);
        self::assertFalse(BaseController::isAnonymousJobTooLarge(strlen($job), PbxExtensionsProcessor::class));
    }

    public function testRequestThatIsNotUtf8HasNoJob(): void
    {
        self::assertNull(BaseController::encodeJob(['data' => ['login' => "\xff"]]));
    }

    public function testOnlyPagesReadByTheWorkersAreTracked(): void
    {
        self::assertTrue(UserPageTrackerLib::isTrackedPage('AdminCabinet/Extensions/index'));
        self::assertTrue(UserPageTrackerLib::isTrackedPage('AdminCabinet/Providers/modifyiax'));
        self::assertFalse(UserPageTrackerLib::isTrackedPage('AdminCabinet/Extensions/Index'));
        self::assertFalse(UserPageTrackerLib::isTrackedPage("AdminCabinet/Extensions/index\n"));
        self::assertFalse(UserPageTrackerLib::isTrackedPage(str_repeat('A', 4096)));
    }

    /**
     * @dataProvider originProvider
     */
    public function testPasskeyOrigin(mixed $origin, bool $expected): void
    {
        self::assertSame($expected, AuthenticationStartAction::isValidOrigin($origin));
    }

    /**
     * @return array<string, array{mixed, bool}>
     */
    public static function originProvider(): array
    {
        return [
            'host' => ['https://pbx.example.com', true],
            'host and port' => ['http://192.168.1.10:8081', true],
            'IPv6' => ['https://[fd00::1]:8443', true],
            'empty' => ['', false],
            'array' => [['https://pbx.example.com'], false],
            'path' => ['https://pbx.example.com/path', false],
            'query' => ['https://pbx.example.com?a=1', false],
            'trailing newline' => ["https://pbx.example.com\n", false],
            'too long' => ['https://' . str_repeat('a', 248), false],
        ];
    }
}
