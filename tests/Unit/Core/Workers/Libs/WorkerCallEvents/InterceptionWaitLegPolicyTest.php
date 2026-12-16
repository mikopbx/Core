<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCallEvents\InterceptionWaitLegPolicy;
use PHPUnit\Framework\TestCase;
use stdClass;

final class InterceptionWaitLegPolicyTest extends TestCase
{
    private const LINKED_ID = 'mikopbx-1797370783.0';

    private const UNIQUE_ID = 'mikopbx-1797370783.9_5f7dA2';

    public function testTheRowOfTheLegTakenByTheInterceptionIsDropped(): void
    {
        self::assertTrue(InterceptionWaitLegPolicy::isTakenWait($this->dialRow(), $this->hangup()));
    }

    public function testOtherRowsAndHangupsAreLeftAlone(): void
    {
        $hangup = $this->hangup();
        $anotherAttempt = $this->dialRow();
        $anotherAttempt->UNIQUEID = 'mikopbx-1797370783.10_Aa01bB';
        $anotherCall = $this->dialRow();
        $anotherCall->linkedid = 'mikopbx-1797370801.0';
        $dialled = $this->dialRow();
        $dialled->dst_chan = 'PJSIP/233-00000001';
        $answered = $this->dialRow();
        $answered->answer = '2026-12-16 00:39:49.915';

        self::assertFalse(InterceptionWaitLegPolicy::isTakenWait($anotherAttempt, $hangup));
        self::assertFalse(InterceptionWaitLegPolicy::isTakenWait($anotherCall, $hangup));
        self::assertFalse(InterceptionWaitLegPolicy::isTakenWait($dialled, $hangup));
        self::assertFalse(InterceptionWaitLegPolicy::isTakenWait($answered, $hangup));

        // The leg ended without the interception taking the call: a declined leg or a timeout.
        $missed = $hangup;
        $missed['interception_taken'] = '';
        self::assertFalse(InterceptionWaitLegPolicy::isTakenWait($this->dialRow(), $missed));
    }

    private function dialRow(): stdClass
    {
        $row = new stdClass();
        $row->UNIQUEID = self::UNIQUE_ID;
        $row->linkedid = self::LINKED_ID;
        $row->answer = '';
        $row->dst_chan = '';

        return $row;
    }

    /**
     * @return array<string, string>
     */
    private function hangup(): array
    {
        return [
            'interception_taken' => '1',
            'UNIQUEID' => self::UNIQUE_ID,
            'linkedid' => self::LINKED_ID,
        ];
    }
}
