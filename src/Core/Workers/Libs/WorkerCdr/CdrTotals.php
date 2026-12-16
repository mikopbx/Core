<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCdr;

/**
 * Duration, billed time and disposition of a completed call row.
 *
 * WorkerCdr computes them for every row that leaves the temporary table; the same figures are
 * written to a row of the call history that is closed afterwards.
 */
final class CdrTotals
{
    /**
     * @param string $start When the call started.
     * @param string $answer When the call was answered, empty if it was not.
     * @param string $end When the call ended.
     *
     * @return array{duration: int, billsec: int} Whole seconds.
     */
    public static function of(string $start, string $answer, string $end): array
    {
        $startTime = strtotime($start);
        $answerTime = strtotime($answer);
        $endTime = strtotime($end);

        return [
            'duration' => max(($endTime - $startTime), 0),
            'billsec' => ($endTime && $answerTime) ? ($endTime - $answerTime) : 0,
        ];
    }

    /**
     * A call with billed time is answered. A call without it takes its dial status as the
     * disposition, unless the status says answered: then nothing was really answered.
     */
    public static function disposition(int $billsec, string $dialstatus): string
    {
        if ($billsec > 0) {
            return 'ANSWERED';
        }
        if ('' !== $dialstatus) {
            return $dialstatus === 'ANSWERED' ? 'NOANSWER' : $dialstatus;
        }

        return 'NOANSWER';
    }
}
