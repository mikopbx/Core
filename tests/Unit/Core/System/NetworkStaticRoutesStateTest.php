<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\Core\System\Network;
use Phalcon\Config\Config;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * #1446: a route that is in the kernel must stay in the state file, otherwise it can never be removed.
 */
final class NetworkStaticRoutesStateTest extends TestCase
{
    private const ETH0 = "true route replace '10.71.0.0/24' dev 'eth0'";
    private const ETH1 = "true route replace '10.72.0.0/24' dev 'eth1'";
    private const FAILING = "false route replace '10.73.0.0/24' dev 'eth1'";

    private string $stateFile;
    private object $logger;

    protected function setUp(): void
    {
        $this->stateFile = sys_get_temp_dir() . '/' . uniqid('routes-state-', true);
        $this->logger = new class {
            public array $errors = [];

            public function log(int $level, string $message): void
            {
                if ($level === LOG_ERR) {
                    $this->errors[] = $message;
                }
            }
        };
        $di = new Di();
        $di->setShared('config', new Config(['core' => ['debugMode' => false]]));
        $di->setShared(LoggerProvider::SERVICE_NAME, $this->logger);
        Di::setDefault($di);
    }

    protected function tearDown(): void
    {
        if (file_exists($this->stateFile)) {
            unlink($this->stateFile);
        }
        Di::reset();
    }

    /**
     * @param string[] $commands
     */
    private function apply(array $commands): void
    {
        $method = new ReflectionMethod(Network::class, 'applyRouteCommands');
        $method->setAccessible(true);
        $method->invoke(null, $commands, $this->stateFile);
    }

    public function testRenewOnOneInterfaceKeepsRoutesOfOthers(): void
    {
        $this->apply([self::ETH0, self::ETH1]);
        $this->apply([self::ETH0]);
        $this->apply([]);

        self::assertSame(self::ETH0 . "\n" . self::ETH1 . "\n", file_get_contents($this->stateFile));
    }

    public function testFailedCommandIsLoggedAndNotRecorded(): void
    {
        $failing = "ls '/no-such-route'";
        $this->apply([$failing, self::ETH0]);

        self::assertSame(self::ETH0 . "\n", file_get_contents($this->stateFile));
        self::assertCount(1, $this->logger->errors);
        self::assertMatchesRegularExpression('/exit code [1-9]/', $this->logger->errors[0]);
        self::assertStringContainsString($failing, $this->logger->errors[0]);
        self::assertStringContainsString('No such file', $this->logger->errors[0]);
    }

    public function testRecordedRouteSurvivesFailedReapply(): void
    {
        file_put_contents($this->stateFile, self::FAILING . "\n");
        $this->apply([self::FAILING]);

        self::assertSame(self::FAILING . "\n", file_get_contents($this->stateFile));
    }

    public function testStateFileModeDoesNotDependOnUmask(): void
    {
        $previousMask = umask(0);
        try {
            $this->apply([self::ETH0]);
            self::assertSame(0, umask());
        } finally {
            umask($previousMask);
        }

        self::assertSame(0600, fileperms($this->stateFile) & 0777);
    }

    public function testNoStateFileWhenNothingWasApplied(): void
    {
        $this->apply([self::FAILING]);

        self::assertFileDoesNotExist($this->stateFile);
    }
}
