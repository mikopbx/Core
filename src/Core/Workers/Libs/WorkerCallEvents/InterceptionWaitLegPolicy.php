<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

/**
 * Whether the dial row of a leg that waited for an interception leg must be dropped.
 *
 * A leg waits in [interception-wait] when the extension it dialled is busy only with an
 * interception leg of the same call. If the employee answers that leg, the interception takes
 * the caller away and the waiting leg is hung up: it never dialled the extension, so its row has
 * no destination channel and no answer. Closed as it is, the row would show a missed call to the
 * employee who did answer; the conversation is the ANSWERED row of the interception leg.
 */
final class InterceptionWaitLegPolicy
{
    /**
     * @param array<string, mixed> $hangup The hangup_chan event of the waiting leg. Its
     *                                     interception_taken flag is set by lua event_hangup_chan()
     *                                     when the intercepted call was answered by the interception.
     */
    public static function isTakenWait(object $row, array $hangup): bool
    {
        $uniqueId = (string)($hangup['UNIQUEID'] ?? '');
        return ($hangup['interception_taken'] ?? '') === '1'
            && $uniqueId !== ''
            && (string)($row->UNIQUEID ?? '') === $uniqueId
            && (string)($row->linkedid ?? '') === (string)($hangup['linkedid'] ?? '')
            && (string)($row->answer ?? '') === ''
            && (string)($row->dst_chan ?? '') === '';
    }
}
