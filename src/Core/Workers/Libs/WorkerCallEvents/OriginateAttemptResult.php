<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCdr\CdrTotals;

/**
 * Closes the row of an originate attempt with the result of its leg.
 *
 * The originate_end event of an attempt carries the result of its leg: the dial status of the Dial()
 * that rang the employee. Two things went wrong with it.
 *
 * A CTI interception rings the employee on a channel of its own, while the row of the attempt is
 * filed under the call it intercepts. That call may end before the leg does: the row then leaves
 * the temporary table with the rest of the call, still carrying the dialstatus of an attempt in
 * progress. The event arrived later and inserted a second row that held nothing but the result.
 * Such a row is closed with the result instead.
 *
 * The event comes twice for an originate whose channel is a Local pair, and the second one has no
 * dial status. It moved the end of the attempt back under the answer the first one had recorded,
 * which left a negative billed time. An event without a status no longer undoes a result.
 */
final class OriginateAttemptResult
{
    /**
     * Whether the row is an originate attempt whose result is not recorded yet.
     */
    public static function isPending(object $row): bool
    {
        return str_starts_with((string)($row->dialstatus ?? ''), 'ORIGINATE');
    }

    /**
     * Whether an attempt with this result is kept out of the call history, as
     * CallDetailRecordsTmp::afterSave() does: an answered interception or originate attempt is
     * logged as the conversation it led to.
     */
    public static function isLoggedElsewhere(string $appname, string $disposition): bool
    {
        return $disposition === 'ANSWERED' && in_array($appname, ['interception', 'originate'], true);
    }

    /**
     * The columns that close the row with the result of the attempt's leg: dialstatus, answer and
     * endtime, with the duration, billed time and disposition they make.
     *
     * @param array<string, mixed> $row The row of the attempt as stored.
     * @param array<string, mixed> $event Its originate_end event: endtime and dialstatus, and answer
     *                                    when the leg was answered.
     *
     * @return array<string, int|string>
     */
    public static function columns(array $row, array $event): array
    {
        $stored = [
            'dialstatus' => (string)($row['dialstatus'] ?? ''),
            'answer' => (string)($row['answer'] ?? ''),
            'endtime' => (string)($row['endtime'] ?? ''),
        ];
        $hasResult = $stored['endtime'] !== '' && !str_starts_with($stored['dialstatus'], 'ORIGINATE');
        if (trim((string)($event['dialstatus'] ?? '')) === '' && $hasResult) {
            // A repeated event without a status: the result recorded before stands.
            $result = $stored;
        } else {
            $result = [
                'dialstatus' => trim((string)($event['dialstatus'] ?? '')),
                'answer' => array_key_exists('answer', $event)
                    ? (string)$event['answer']
                    : $stored['answer'],
                'endtime' => (string)($event['endtime'] ?? ''),
            ];
        }
        $totals = CdrTotals::of((string)($row['start'] ?? ''), $result['answer'], $result['endtime']);

        return $result + [
            'duration' => $totals['duration'],
            'billsec' => $totals['billsec'],
            'disposition' => CdrTotals::disposition($totals['billsec'], $result['dialstatus']),
        ];
    }
}
