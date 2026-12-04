<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerModelsEvents\Actions;

use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadModuleStateAction;
use PHPUnit\Framework\TestCase;

/**
 * The aggregate module-state hash is recomputed from the live DB when the reload
 * action runs, so a disable/enable pair committed inside one reload window collapses
 * back to the original hash and neither edge triggers a worker refresh. These tests
 * pin the per-module comparison that recovers those edges from the event payload.
 */
final class ReloadModuleStateEdgeTest extends TestCase
{
    public function testDisableEdgeIsVisibleEvenWhenLiveStateAlreadyReturnedToEnabled(): void
    {
        // Baseline: module enabled. The event carries the disable that was committed
        // and then undone before this action ran.
        $baseline = ['ModuleExample' => $this->state('0')];

        self::assertTrue(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                $this->state('1'),
                $baseline
            )
        );
    }

    public function testEnableEdgeIsVisibleAgainstDisabledBaseline(): void
    {
        $baseline = ['ModuleExample' => $this->state('1')];

        self::assertTrue(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                $this->state('0'),
                $baseline
            )
        );
    }

    public function testUnchangedModuleDoesNotTriggerRefresh(): void
    {
        $baseline = ['ModuleExample' => $this->state('0')];

        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                $this->state('0'),
                $baseline
            )
        );
    }

    public function testVersionChangeIsAnEdge(): void
    {
        $baseline = ['ModuleExample' => $this->state('0', '1.0')];

        self::assertTrue(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                $this->state('0', '1.1'),
                $baseline
            )
        );
    }

    public function testUnknownBaselineMapFallsBackToAggregateHashOnly(): void
    {
        // null means "baseline unavailable" (absent, or a legacy bare-hash value).
        // It must NOT be read as "no modules", or every event would look like a
        // newly appeared module and force a refresh.
        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline($this->state('0'), null)
        );
    }

    public function testEnabledNewcomerIsAnEdge(): void
    {
        self::assertTrue(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline($this->state('0'), [])
        );
    }

    public function testDisabledNewcomerIsNotAnEdge(): void
    {
        // A fresh install lands disabled; the enable that follows is the edge.
        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline($this->state('1'), [])
        );
    }

    public function testDeletionWithoutModuleDataIsLeftToTheAggregateHash(): void
    {
        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                [],
                ['ModuleExample' => $this->state('0')]
            )
        );
    }

    public function testFieldsAbsentFromPayloadAreNotTreatedAsChanges(): void
    {
        $baseline = ['ModuleExample' => $this->state('0', '1.0', 'MIKO')];

        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline(
                ['uniqid' => 'ModuleExample'],
                $baseline
            )
        );
    }

    public function testScalarTypesAreNormalisedBeforeComparison(): void
    {
        $baseline = ['ModuleExample' => $this->state('0', '1.0')];
        $payload = ['uniqid' => 'ModuleExample', 'disabled' => 0, 'version' => '1.0'];

        self::assertFalse(
            ReloadModuleStateAction::moduleStateChangedAgainstBaseline($payload, $baseline)
        );
    }

    /**
     * @return array{uniqid: string, version: string, disabled: string, developer: string}
     */
    private function state(string $disabled, string $version = '1.0', string $developer = 'MIKO'): array
    {
        return [
            'uniqid' => 'ModuleExample',
            'version' => $version,
            'disabled' => $disabled,
            'developer' => $developer,
        ];
    }
}
