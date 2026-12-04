<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers;

// phpcs:disable PSR1.Files.SideEffects
set_include_path(
    __DIR__ . '/Fixtures' . PATH_SEPARATOR . get_include_path()
);
// phpcs:enable PSR1.Files.SideEffects

use MikoPBX\Core\Workers\Cron\WorkerSafeScriptsCore;
use MikoPBX\Tests\Unit\Core\Workers\Fixtures\TestableModuleSetSupervisor;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionMethod;
use ReflectionProperty;

/**
 * A disabled module's workers are reaped from live state every cycle, but an enabled
 * module can only enter the supervisor's shared provider through a rebuild or a
 * process restart. These tests pin the in-process reconciliation that makes the
 * enable direction self-healing, so it no longer depends on a restart notification
 * that a collapsed module-state hash can swallow.
 */
final class WorkerSafeScriptsModuleSetTest extends TestCase
{
    public function testFirstObservationAlignsProviderWithLiveStateOnce(): void
    {
        // Regression found on a live PBX: the provider is built from a list cached for
        // an hour, not from the DB. A supervisor started after a raw write recorded the
        // live set while its provider held the stale one, so a later disable searched
        // a provider that never had the module and its worker stayed orphaned.
        $worker = $this->newWorker();
        $worker->enabledIds = ['ModuleAlpha'];

        $this->refresh($worker);
        $this->refresh($worker);

        self::assertSame(1, $worker->resetCalls);
        self::assertSame(0, $worker->rebuildCalls);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testFailedInitialAlignmentIsRetriedNextCycle(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = ['ModuleAlpha'];
        $worker->throwOnRebuild = true;

        $this->refresh($worker);

        self::assertNull($this->snapshot($worker));
        self::assertSame(1, $worker->loggedFailures);

        $worker->throwOnRebuild = false;
        $this->refresh($worker);

        self::assertSame(1, $worker->resetCalls);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testUnchangedSetDoesNotRebuild(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = ['ModuleAlpha'];

        $this->refresh($worker);
        $this->refresh($worker);
        $this->refresh($worker);

        self::assertSame(0, $worker->rebuildCalls);
    }

    public function testEnabledModuleAbsentFromProviderTriggersRebuild(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = [];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);

        self::assertSame(1, $worker->rebuildCalls);
        self::assertSame([[], ['ModuleAlpha']], $worker->rebuildArgs[0]);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testDisabledModuleTriggersRebuildAndShrinksTheSnapshot(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = ['ModuleAlpha', 'ModuleBeta'];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);

        self::assertSame(1, $worker->rebuildCalls);
        self::assertSame([['ModuleAlpha', 'ModuleBeta'], ['ModuleAlpha']], $worker->rebuildArgs[0]);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testRebuildIsNotRepeatedOnceTheSnapshotCaughtUp(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = [];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);
        $this->refresh($worker);

        self::assertSame(1, $worker->rebuildCalls);
    }

    public function testReadFailureKeepsSnapshotSoTheNextCycleRetries(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);

        $worker->throwOnRead = true;
        $this->refresh($worker);

        self::assertSame(0, $worker->rebuildCalls);
        self::assertSame(1, $worker->loggedFailures);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));

        $worker->throwOnRead = false;
        $worker->enabledIds = ['ModuleAlpha', 'ModuleBeta'];
        $this->refresh($worker);

        self::assertSame(1, $worker->rebuildCalls);
    }

    public function testRebuildFailureDoesNotAdvanceTheSnapshot(): void
    {
        $worker = $this->newWorker();
        $worker->enabledIds = [];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $worker->throwOnRebuild = true;
        $this->refresh($worker);

        self::assertSame(1, $worker->loggedFailures);
        self::assertSame([], $this->snapshot($worker));

        // The drift is still there, so the following cycle must try again.
        $worker->throwOnRebuild = false;
        $this->refresh($worker);

        self::assertSame(1, $worker->rebuildCalls);
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testWorkersOfDroppedModuleAreCollectedBeforeRebuildAndReapedAfter(): void
    {
        // Regression found on a live PBX: the rebuilt provider no longer lists a
        // disabled module's workers, so the main loop's isDisabledModuleWorker()
        // reaper never sees them and they stay running as orphans (PPID=1).
        $worker = $this->newWorker();
        $worker->providerWorkers = [
            'ModuleBeta' => ['Modules\\ModuleBeta\\bin\\ConnectorDB'],
            'ModuleAlpha' => ['Modules\\ModuleAlpha\\bin\\Worker'],
        ];
        $worker->enabledIds = ['ModuleAlpha', 'ModuleBeta'];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);

        self::assertSame([['ModuleBeta']], $worker->collectedFor);
        self::assertSame(['Modules\\ModuleBeta\\bin\\ConnectorDB'], $worker->reaped);
        // Collection must read the OLD provider: it has to happen before the rebuild.
        self::assertSame(
            ['reset', 'collect', 'rebuild', 'reap:Modules\\ModuleBeta\\bin\\ConnectorDB'],
            $worker->calls
        );
    }

    public function testFirstObservationReapsWorkersOfModuleTheStaleProviderStillHolds(): void
    {
        // The provider is built from an hour-long cached list. A fresh supervisor can
        // start with it still holding a module that is already disabled in the DB,
        // whose worker may be running (e.g. left behind by the previous supervisor).
        // Before alignment existed that worker stayed listed and was reaped by the
        // main loop; aligning without collecting it first would orphan it for good.
        $worker = $this->newWorker();
        $worker->providerIds = ['ModuleAlpha', 'ModuleBeta'];
        $worker->providerWorkers = ['ModuleBeta' => ['Modules\\ModuleBeta\\bin\\ConnectorDB']];
        $worker->enabledIds = ['ModuleAlpha'];

        $this->refresh($worker);

        self::assertSame([['ModuleBeta']], $worker->collectedFor);
        self::assertSame(['Modules\\ModuleBeta\\bin\\ConnectorDB'], $worker->reaped);
        self::assertSame(
            ['collect', 'reset', 'reap:Modules\\ModuleBeta\\bin\\ConnectorDB'],
            $worker->calls
        );
        self::assertSame(['ModuleAlpha'], $this->snapshot($worker));
    }

    public function testFailedReapIsRetriedOnTheNextCycleAfterTheSnapshotMovedOn(): void
    {
        // Once the provider is rebuilt it no longer knows the worker, so the retry
        // cannot come from drift detection — the pending queue has to carry it.
        $connector = 'Modules\\ModuleBeta\\bin\\ConnectorDB';
        $worker = $this->newWorker();
        $worker->providerWorkers = ['ModuleBeta' => [$connector]];
        $worker->enabledIds = ['ModuleBeta'];
        $this->refresh($worker);

        $worker->enabledIds = [];
        $worker->failReapTimes = [$connector => 1];
        $this->refresh($worker);

        self::assertSame([], $worker->reaped);
        self::assertSame(1, $worker->loggedFailures);
        self::assertSame([], $this->snapshot($worker));

        // No drift this cycle: only the queue can bring the worker back.
        $this->refresh($worker);

        self::assertSame([$connector], $worker->reaped);

        // Reaped once, then dropped from the queue.
        $this->refresh($worker);
        self::assertSame([$connector], $worker->reaped);
    }

    public function testPendingReapIsCancelledWhenTheModuleIsEnabledAgain(): void
    {
        // disable -> kill fails -> module re-enabled before the retry. The queued
        // kill must be dropped: by then the worker is legitimate, and killing it
        // would interrupt a live module.
        $connector = 'Modules\\ModuleBeta\\bin\\ConnectorDB';
        $worker = $this->newWorker();
        $worker->providerWorkers = ['ModuleBeta' => [$connector]];
        $worker->enabledIds = ['ModuleBeta'];
        $this->refresh($worker);

        $worker->enabledIds = [];
        $worker->failReapTimes = [$connector => 1];
        $this->refresh($worker);
        self::assertSame([], $worker->reaped);

        $reapAttempts = static fn(array $calls): int => count(
            array_filter($calls, static fn(string $call): bool => $call === 'reap:' . $connector)
        );
        $attemptsBeforeReEnable = $reapAttempts($worker->calls);

        $worker->enabledIds = ['ModuleBeta'];
        $this->refresh($worker);

        self::assertSame([], $worker->reaped);
        self::assertSame(
            $attemptsBeforeReEnable,
            $reapAttempts($worker->calls),
            'the re-enable cycle must not even attempt the queued kill'
        );

        // Cancelled for good: a later cycle with the module still enabled stays quiet.
        $callsBefore = count($worker->calls);
        $this->refresh($worker);
        self::assertSame($callsBefore, count($worker->calls));
    }

    public function testEnableOnlyDriftReapsNothing(): void
    {
        $worker = $this->newWorker();
        $worker->providerWorkers = ['ModuleAlpha' => ['Modules\\ModuleAlpha\\bin\\Worker']];
        $worker->enabledIds = [];
        $this->refresh($worker);

        $worker->enabledIds = ['ModuleAlpha'];
        $this->refresh($worker);

        self::assertSame([], $worker->collectedFor);
        self::assertSame([], $worker->reaped);
        self::assertSame(['reset', 'rebuild'], $worker->calls);
    }

    public function testFailedRebuildReapsNothingSoTheListedReaperStillOwnsTheWorkers(): void
    {
        // While the old provider stays in place the workers are still listed, so the
        // main loop's isDisabledModuleWorker() reaper keeps handling them.
        $worker = $this->newWorker();
        $worker->providerWorkers = ['ModuleBeta' => ['Modules\\ModuleBeta\\bin\\ConnectorDB']];
        $worker->enabledIds = ['ModuleBeta'];
        $this->refresh($worker);

        $worker->enabledIds = [];
        $worker->throwOnRebuild = true;
        $this->refresh($worker);

        self::assertSame([], $worker->reaped);
        self::assertSame(['ModuleBeta'], $this->snapshot($worker));
    }

    public function testNullSnapshotMeansNotObservedRatherThanNoModules(): void
    {
        self::assertFalse(WorkerSafeScriptsCore::moduleSetDrifted(null, []));
        self::assertFalse(WorkerSafeScriptsCore::moduleSetDrifted(null, ['ModuleAlpha']));
        self::assertFalse(WorkerSafeScriptsCore::moduleSetDrifted([], []));
        self::assertTrue(WorkerSafeScriptsCore::moduleSetDrifted([], ['ModuleAlpha']));
        self::assertTrue(WorkerSafeScriptsCore::moduleSetDrifted(['ModuleAlpha'], []));
    }

    private function newWorker(): TestableModuleSetSupervisor
    {
        return (new ReflectionClass(TestableModuleSetSupervisor::class))->newInstanceWithoutConstructor();
    }

    private function refresh(WorkerSafeScriptsCore $worker): void
    {
        (new ReflectionMethod(WorkerSafeScriptsCore::class, 'refreshModuleProviderIfStale'))->invoke($worker);
    }

    /**
     * @return array<int, string>|null
     */
    private function snapshot(WorkerSafeScriptsCore $worker): ?array
    {
        $property = new ReflectionProperty(WorkerSafeScriptsCore::class, 'providerModuleIds');

        return $property->getValue($worker);
    }
}
