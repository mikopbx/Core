<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

/** Decides what CreateRowTransfer does with the open transfer rows found at a channel's hangup. */
final class TransferHangupRowPolicy
{
    public const string NONE = 'none';

    public const string SKIP_UNANSWERED = 'skip_unanswered';

    public const string REDIRECT = 'redirect';

    public const string FAIL_REDIRECT = 'fail_redirect';

    /**
     * Two open transfer rows with at least one not answered are never a completed transfer: either
     * the transferer's conversation plus a destination leg that still rings (#1100), or two
     * unanswered legs of one dial (a caller blind-transferred into a queue hangs up while its legs
     * still ring). Nothing is billed at this hangup; a later answer is billed by
     * TransferLegAnsweredAfterTransfererLeft. The rule is the same for hangup_chan and
     * transfer_dial_hangup because the h-extension of the dialling context emits the latter
     * before the hangup handler's former, so the action is deliberately not an input.
     *
     * @param array<int, array<string, mixed>> $rows Open transfer=1 rows of the hanging-up channel.
     */
    public static function resolve(array $rows): string
    {
        if (count($rows) === 2) {
            foreach ($rows as $row) {
                if (empty($row['answer'])) {
                    return self::SKIP_UNANSWERED;
                }
            }
            return self::REDIRECT;
        }
        if (count($rows) === 1 && empty($rows[0]['answer'])) {
            return self::FAIL_REDIRECT;
        }
        return self::NONE;
    }
}
