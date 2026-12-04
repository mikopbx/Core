<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Fixtures;

use MikoPBX\Core\Workers\Cron\WorkerSafeScriptsCore;
use RuntimeException;

/**
 * Supervisor with the live module read, the provider rebuild and the failure log
 * replaced, so the reconciliation decision can be exercised without DI or a DB.
 */
final class TestableModuleSetSupervisor extends WorkerSafeScriptsCore
{
    /** @var array<int, string> */
    public array $enabledIds = [];

    public int $rebuildCalls = 0;

    public int $resetCalls = 0;

    public int $loggedFailures = 0;

    public bool $throwOnRead = false;

    public bool $throwOnRebuild = false;

    /** @var array<int, array{0: array<int, string>, 1: array<int, string>}> */
    public array $rebuildArgs = [];

    /**
     * Workers the pre-rebuild provider registers, per module uniqid.
     *
     * @var array<string, array<int, string>>
     */
    public array $providerWorkers = [];

    /** @var array<int, array<int, string>> */
    public array $collectedFor = [];

    /** @var array<int, string> */
    public array $reaped = [];

    /** @var array<int, string> Order of collect/reset/rebuild/reap:<worker> calls */
    public array $calls = [];

    /**
     * Modules the pre-reset provider holds; null = same as the live enabled set.
     *
     * @var array<int, string>|null
     */
    public ?array $providerIds = null;

    /**
     * How many times reaping a given worker should still fail.
     *
     * @var array<string, int>
     */
    public array $failReapTimes = [];

    protected function readEnabledModuleIds(): array
    {
        if ($this->throwOnRead) {
            throw new RuntimeException('fixture module read failure');
        }

        return $this->enabledIds;
    }

    protected function rebuildModuleProvider(array $previous, array $current): void
    {
        if ($this->throwOnRebuild) {
            throw new RuntimeException('fixture provider rebuild failure');
        }

        $this->rebuildCalls++;
        $this->rebuildArgs[] = [$previous, $current];
        $this->calls[] = 'rebuild';
    }

    protected function resetModuleProvider(): void
    {
        if ($this->throwOnRebuild) {
            throw new RuntimeException('fixture provider reset failure');
        }

        $this->resetCalls++;
        $this->calls[] = 'reset';
    }

    protected function collectModuleWorkers(array $moduleIds): array
    {
        $this->calls[] = 'collect';
        $this->collectedFor[] = $moduleIds;

        $workers = [];
        foreach ($moduleIds as $moduleId) {
            foreach ($this->providerWorkers[$moduleId] ?? [] as $worker) {
                $workers[$worker] = $moduleId;
            }
        }

        return $workers;
    }

    protected function readProviderModuleIds(): array
    {
        return $this->providerIds ?? $this->enabledIds;
    }

    protected function reapModuleWorker(string $worker): void
    {
        $this->calls[] = 'reap:' . $worker;
        if (($this->failReapTimes[$worker] ?? 0) > 0) {
            $this->failReapTimes[$worker]--;
            throw new RuntimeException('fixture reap failure');
        }
        $this->reaped[] = $worker;
    }

    protected function logModuleProviderFailure(string $message): void
    {
        $this->loggedFailures++;
    }
}
