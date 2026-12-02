<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCallEvents\TransferHangupRowPolicy;
use PHPUnit\Framework\TestCase;

final class TransferHangupRowPolicyTest extends TestCase
{
    public function testSkipsTwoRingingLegsOfACallerBlindTransferredIntoAQueue(): void
    {
        // mikopbx-1796022243.119: the caller hung up while queue 7 still rang both contacts of
        // 236; the provider channel's transfer_dial_hangup found exactly these two open rows.
        $rows = [
            self::leg('PJSIP/236-00000039', ''),
            self::leg('PJSIP/236-0000003a', ''),
        ];

        self::assertSame(TransferHangupRowPolicy::SKIP_UNANSWERED, TransferHangupRowPolicy::resolve($rows));
        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve(array_reverse($rows))
        );
    }

    public function testSkipsConversationPlusRingingConsultationLeg(): void
    {
        // #1100: the transferer hangs up while the destination still rings.
        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('PJSIP/236-00000039', ''),
            ])
        );
    }

    public function testSkipsConversationPlusUnansweredQueueConsultation(): void
    {
        // A queue consulted between its rounds is an unanswered leg as well; pseudo channels
        // are not exempted here on purpose.
        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('Queue:2200', ''),
            ])
        );
    }

    public function testBillsACompletedTransfer(): void
    {
        self::assertSame(
            TransferHangupRowPolicy::REDIRECT,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('PJSIP/236-00000039', '2026-10-29 13:24:40.517'),
            ])
        );
    }

    public function testTreatsASingleUnansweredRowAsAFailedTransfer(): void
    {
        self::assertSame(
            TransferHangupRowPolicy::FAIL_REDIRECT,
            TransferHangupRowPolicy::resolve([self::leg('PJSIP/236-00000039', '')])
        );
        self::assertSame(
            TransferHangupRowPolicy::NONE,
            TransferHangupRowPolicy::resolve([self::leg('PJSIP/236-00000039', '2026-10-29 13:24:40.517')])
        );
    }

    public function testTreatsMissingAnswerAsUnanswered(): void
    {
        $nullAnswer = self::leg('PJSIP/236-00000039', 'x');
        $nullAnswer['answer'] = null;
        $noAnswerKey = self::leg('PJSIP/236-0000003a', 'x');
        unset($noAnswerKey['answer']);

        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve([$nullAnswer, $noAnswerKey])
        );
    }

    public function testDoesNothingWithoutRowsOrWithThreeRows(): void
    {
        self::assertSame(TransferHangupRowPolicy::NONE, TransferHangupRowPolicy::resolve([]));
        self::assertSame(
            TransferHangupRowPolicy::NONE,
            TransferHangupRowPolicy::resolve([self::leg('a', ''), self::leg('b', ''), self::leg('c', '')])
        );
    }

    /**
     * @return array<string, mixed>
     */
    private static function leg(string $dstChan, string $answer): array
    {
        return [
            'src_chan' => 'PJSIP/SIP-PROVIDER-AAA880B194BA809EA72C0FCC4D6363AB-0000001b',
            'dst_chan' => $dstChan,
            'src_num' => '79912923381',
            'dst_num' => '236',
            'answer' => $answer,
            'endtime' => '',
            'transfer' => '1',
        ];
    }
}
