<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Workers;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\PBXCoreREST\Workers\WorkerApiCommands;
use Phalcon\Di\Di;
use Phalcon\Logger\Adapter\Noop;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;

/**
 * #1457: a sync factory reset must not be re-run after "database is locked".
 */
final class WorkerApiCommandsRetryTest extends TestCase
{
    protected function setUp(): void
    {
        $di = new Di();
        $di->setShared(LoggerProvider::SERVICE_NAME, new Logger('test', ['main' => new Noop()]));
        Di::setDefault($di);
        LockedSystemProcessorFixture::$calls = 0;
    }

    public function testFactoryResetRunsOnceOnDatabaseLock(): void
    {
        $this->expectExceptionAndCountCalls('restoreDefault', 1);
    }

    public function testOtherActionsStillRetryOnDatabaseLock(): void
    {
        $this->expectExceptionAndCountCalls('ping', 3);
    }

    private function expectExceptionAndCountCalls(string $action, int $expectedCalls): void
    {
        $worker = (new \ReflectionClass(WorkerApiCommands::class))->newInstanceWithoutConstructor();
        $method = new \ReflectionMethod(WorkerApiCommands::class, 'executeWithRetry');
        try {
            $method->invoke($worker, ['action' => $action, 'data' => []], LockedSystemProcessorFixture::class);
            self::fail('The lock exception must reach the caller');
        } catch (\PDOException $e) {
            self::assertStringContainsString('database is locked', $e->getMessage());
        }
        self::assertSame($expectedCalls, LockedSystemProcessorFixture::$calls);
    }
}
