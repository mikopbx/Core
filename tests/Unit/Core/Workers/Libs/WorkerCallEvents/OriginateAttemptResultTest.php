<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCallEvents\OriginateAttemptResult;
use PHPUnit\Framework\TestCase;
use stdClass;

/**
 * The originate_end event of an interception leg closes the row of the attempt, whether it is still
 * in the temporary table or already in the call history, and a repeated event without a dial status
 * does not undo the result recorded before.
 */
final class OriginateAttemptResultTest extends TestCase
{
    private const START = '2026-12-16 10:42:49.896';

    public function testAttemptWithoutAResultIsPending(): void
    {
        self::assertTrue(OriginateAttemptResult::isPending($this->row('ORIGINATE_TRY_INTERCEPTION', '', '')));
        self::assertTrue(OriginateAttemptResult::isPending($this->row('ORIGINATE_TRY_DIAL', '', self::START)));
        self::assertTrue(OriginateAttemptResult::isPending($this->row('ORIGINATE', '', '')));
    }

    public function testAttemptWithAResultIsNotPending(): void
    {
        self::assertFalse(OriginateAttemptResult::isPending($this->row('ANSWERED', self::START, self::START)));
        self::assertFalse(OriginateAttemptResult::isPending($this->row('CANCEL', '', self::START)));
        self::assertFalse(OriginateAttemptResult::isPending($this->row('', '', '')));
    }

    public function testResultOfTheLegClosesTheAttemptThatLeftWithTheCall(): void
    {
        // The call ended and finalised the row while the leg was still ringing.
        $row = $this->row('ORIGINATE_TRY_INTERCEPTION', '', '2026-12-16 10:42:56.365');
        $event = ['endtime' => '2026-12-16 10:43:00.100', 'dialstatus' => 'CANCEL'];

        $columns = OriginateAttemptResult::columns(get_object_vars($row), $event);

        self::assertSame('CANCEL', $columns['dialstatus']);
        self::assertSame('CANCEL', $columns['disposition']);
        self::assertSame('2026-12-16 10:43:00.100', $columns['endtime']);
        self::assertSame('', $columns['answer']);
        self::assertSame(0, $columns['billsec']);
        self::assertSame(11, $columns['duration']);
    }

    public function testAnsweredLegRecordsItsBilledTime(): void
    {
        $row = $this->row('ORIGINATE', '', '');
        $event = [
            'endtime' => '2026-12-16 10:43:20.000',
            'answer' => '2026-12-16 10:43:00.000',
            'dialstatus' => 'ANSWERED',
        ];

        $columns = OriginateAttemptResult::columns(get_object_vars($row), $event);

        self::assertSame('ANSWERED', $columns['disposition']);
        self::assertSame(20, $columns['billsec']);
    }

    public function testRepeatedEventWithoutAStatusKeepsTheRecordedResult(): void
    {
        // The first event recorded an answered attempt, the second one comes without a status:
        // moving the end back under that answer used to leave a negative billed time.
        $row = $this->row('ANSWERED', '2026-12-16 10:43:00.000', '2026-12-16 10:43:02.000');
        $event = ['endtime' => '2026-12-16 10:42:58.000', 'dialstatus' => ''];

        $columns = OriginateAttemptResult::columns(get_object_vars($row), $event);

        self::assertSame('ANSWERED', $columns['dialstatus']);
        self::assertSame('ANSWERED', $columns['disposition']);
        self::assertSame('2026-12-16 10:43:02.000', $columns['endtime']);
        self::assertSame('2026-12-16 10:43:00.000', $columns['answer']);
        self::assertSame(2, $columns['billsec']);
    }

    public function testEventWithoutAStatusStillClosesAnAttemptThatHasNoResult(): void
    {
        // The row was finalised with the call, without any result of its own.
        $row = $this->row('ORIGINATE_TRY_INTERCEPTION', '', '2026-12-16 10:42:56.365');
        $event = ['endtime' => '2026-12-16 10:43:00.100', 'dialstatus' => ''];

        $columns = OriginateAttemptResult::columns(get_object_vars($row), $event);

        self::assertSame('NOANSWER', $columns['disposition']);
        self::assertSame('', $columns['dialstatus']);
        self::assertSame('2026-12-16 10:43:00.100', $columns['endtime']);
    }

    public function testAnEventWithoutAnAnswerKeepsTheAnswerOfTheRow(): void
    {
        $row = $this->row('ANSWERED', '2026-12-16 10:43:00.000', '');
        $event = ['endtime' => '2026-12-16 10:43:30.000', 'dialstatus' => 'ANSWERED'];

        $columns = OriginateAttemptResult::columns(get_object_vars($row), $event);

        self::assertSame('2026-12-16 10:43:00.000', $columns['answer']);
        self::assertSame(30, $columns['billsec']);
    }

    public function testAnsweredInterceptionOrOriginateIsKeptOutOfTheHistory(): void
    {
        self::assertTrue(OriginateAttemptResult::isLoggedElsewhere('interception', 'ANSWERED'));
        self::assertTrue(OriginateAttemptResult::isLoggedElsewhere('originate', 'ANSWERED'));
        self::assertFalse(OriginateAttemptResult::isLoggedElsewhere('interception', 'CANCEL'));
        self::assertFalse(OriginateAttemptResult::isLoggedElsewhere('', 'ANSWERED'));
    }

    private function row(string $dialstatus, string $answer, string $endtime): stdClass
    {
        $row = new stdClass();
        $row->start = self::START;
        $row->answer = $answer;
        $row->endtime = $endtime;
        $row->dialstatus = $dialstatus;

        return $row;
    }
}
