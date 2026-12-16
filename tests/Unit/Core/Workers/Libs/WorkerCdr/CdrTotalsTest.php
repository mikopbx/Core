<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCdr;

use MikoPBX\Core\Workers\Libs\WorkerCdr\CdrTotals;
use PHPUnit\Framework\TestCase;

final class CdrTotalsTest extends TestCase
{
    /**
     * @dataProvider calls
     */
    public function testDurationAndBilledTime(
        string $start,
        string $answer,
        string $end,
        int $duration,
        int $billsec
    ): void {
        $totals = CdrTotals::of($start, $answer, $end);

        self::assertSame($duration, $totals['duration']);
        self::assertSame($billsec, $totals['billsec']);
    }

    /**
     * @return array<string, array{string, string, string, int, int}>
     */
    public function calls(): array
    {
        $start = '2026-12-16 10:00:00.100';
        $end = '2026-12-16 10:00:30.900';

        return [
            'answered call' => [$start, '2026-12-16 10:00:05.200', $end, 30, 25],
            'never answered' => [$start, '', $end, 30, 0],
            'answered at the very end' => [$start, $end, $end, 30, 0],
            // The end before the start must not make a negative duration.
            'end before start' => [$end, '', $start, 0, 0],
        ];
    }

    /**
     * @dataProvider dispositions
     */
    public function testDisposition(int $billsec, string $dialstatus, string $disposition): void
    {
        self::assertSame($disposition, CdrTotals::disposition($billsec, $dialstatus));
    }

    /**
     * @return array<string, array{int, string, string}>
     */
    public function dispositions(): array
    {
        return [
            'billed time answers' => [12, 'BUSY', 'ANSWERED'],
            'busy' => [0, 'BUSY', 'BUSY'],
            'cancelled' => [0, 'CANCEL', 'CANCEL'],
            'no status' => [0, '', 'NOANSWER'],
            'answered without billed time' => [0, 'ANSWERED', 'NOANSWER'],
        ];
    }
}
