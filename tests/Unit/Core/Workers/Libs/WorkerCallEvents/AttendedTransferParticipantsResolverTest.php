<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCallEvents\AttendedTransferParticipantsResolver;
use PHPUnit\Framework\TestCase;

final class AttendedTransferParticipantsResolverTest extends TestCase
{
    public function testResolvesCallerAndAnsweredQueueAgentWhenEveryLegHasSameLinkedId(): void
    {
        $linkedId = 'mikopbx-1787063084.68';
        $rows = [
            (object)[
                'UNIQUEID' => 'mikopbx-1787063084.70_IGv1Y5',
                'linkedid' => $linkedId,
                'src_chan' => 'PJSIP/SIP-1692280724-0000001e',
                'src_num' => '74952292333',
                'src_name' => 'MIKO LCC',
                'src_call_id' => 'provider-call-id',
                'dst_chan' => 'PJSIP/204-0000001f',
                'dst_num' => '204',
                'dst_name' => 'Виктор',
                'dst_call_id' => '204-call-id',
                'did' => '74952292333',
                'answer' => '2026-08-18 17:24:47.038',
            ],
            (object)[
                'UNIQUEID' => 'mikopbx-1787063092.74',
                'linkedid' => $linkedId,
                'src_chan' => 'PJSIP/204-0000001f',
                'src_num' => '204',
                'dst_chan' => 'Queue:2001',
                'dst_num' => '2001',
                'answer' => '2026-08-18 17:24:57.745',
                'endtime' => '2026-08-18 17:24:57.745',
            ],
            (object)[
                'UNIQUEID' => 'mikopbx-1787063092.77_Oo03T6',
                'linkedid' => $linkedId,
                'src_chan' => 'PJSIP/204-0000001f',
                'src_num' => '204',
                'dst_chan' => 'PJSIP/203-00000020',
                'dst_num' => '203',
                'answer' => '',
                'endtime' => '2026-08-18 17:24:56.079',
            ],
            (object)[
                'UNIQUEID' => 'mikopbx-1787063092.75_9YG0r3',
                'linkedid' => $linkedId,
                'src_chan' => 'PJSIP/204-0000001f',
                'src_num' => '204',
                'src_name' => 'Виктор',
                'src_call_id' => '204-call-id',
                'dst_chan' => 'PJSIP/201-00000021',
                'dst_num' => '201',
                'dst_name' => 'Алексей',
                'dst_call_id' => '201-call-id',
                'did' => '74952292333',
                'answer' => '2026-08-18 17:24:57.702',
                // CEL delivery order is not guaranteed: this leg may already be closed.
                'endtime' => '2026-08-18 17:25:01.552',
            ],
        ];

        $result = AttendedTransferParticipantsResolver::resolve(
            $rows,
            ['PJSIP/204-0000001f'],
            ['PJSIP/SIP-1692280724-0000001e'],
            ['PJSIP/201-00000021']
        );

        self::assertSame(
            [
                'src_chan' => 'PJSIP/SIP-1692280724-0000001e',
                'src_num' => '74952292333',
                'src_name' => 'MIKO LCC',
                'src_call_id' => 'provider-call-id',
                'dst_chan' => 'PJSIP/201-00000021',
                'dst_num' => '201',
                'dst_name' => 'Алексей',
                'dst_call_id' => '201-call-id',
                'did' => '74952292333',
                'selected_uniqueids' => [
                    'mikopbx-1787063084.70_IGv1Y5',
                    'mikopbx-1787063092.75_9YG0r3',
                ],
            ],
            $result
        );
    }

    /**
     * Customer call mikopbx-1796132722.9175: 1358 called the client, then called 1205 and its
     * phone joined them with REFER + Replaces. 1358 is the caller of both legs; the old code
     * filled only dst_* and created neither the row nor the recording of the client with 1205.
     * The row takes each party's number, name and call-id from the leg it came from.
     */
    public function testTransfererWhoCalledBothPartiesGivesTheLaterPartyTheCallerSide(): void
    {
        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            self::customerRows(),
            ['PJSIP/1358-00000a5d', 'PJSIP/1358-00000a2d'],
            ['PJSIP/SIP-1689170019-00000a2e', 'PJSIP/1205-00000a5e'],
            'mikopbx-1796132722.9175'
        );

        self::assertSame(
            [
                'parties' => [
                    'src_chan' => 'PJSIP/1205-00000a5e',
                    'src_num' => '1205',
                    'src_name' => 'Самохвалов Юрий',
                    'src_call_id' => '1205-call-id',
                    'dst_chan' => 'PJSIP/SIP-1689170019-00000a2e',
                    'dst_num' => '79261314580',
                    'dst_name' => '',
                    'dst_call_id' => 'provider-call-id',
                    'did' => '',
                ],
                'linkedid' => 'mikopbx-1796132722.9175',
                'stop_channels' => ['PJSIP/SIP-1689170019-00000a2e', 'PJSIP/1205-00000a5e'],
            ],
            $result
        );
    }

    /**
     * The phone may send the REFER on either dialog: CEL then swaps the transferer channels and
     * the transferee with the target. Rows may also come in any order. The row stays the same,
     * and so does the linkedid: the joined call keeps the one of the earlier call, not the
     * transferee's (here 1205's, from the consultation).
     */
    public function testRowDoesNotDependOnTheDialogTheReferCameOnOrOnRowOrder(): void
    {
        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            array_reverse(self::customerRows()),
            ['PJSIP/1358-00000a2d', 'PJSIP/1358-00000a5d'],
            ['PJSIP/1205-00000a5e', 'PJSIP/SIP-1689170019-00000a2e'],
            'mikopbx-1796132888.9352'
        );

        self::assertSame('PJSIP/1205-00000a5e', $result['parties']['src_chan'] ?? null);
        self::assertSame('PJSIP/SIP-1689170019-00000a2e', $result['parties']['dst_chan'] ?? null);
        self::assertSame('mikopbx-1796132722.9175', $result['linkedid']);
    }

    /** The client called the transferer, who called a colleague: every party keeps its side. */
    public function testCallerOfTheTransfererStaysTheCaller(): void
    {
        $rows = [
            self::row('L1', 'PJSIP/SIP-1-00000001', 'PJSIP/201-00000002', '2026-12-01 10:00:00.100', '74951112233'),
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/202-00000004', '2026-12-01 10:00:20.100'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000002', 'PJSIP/201-00000003'],
            [],
            'L1'
        );

        self::assertSame(
            [
                'src_chan' => 'PJSIP/SIP-1-00000001',
                'src_num' => 'SIP-1',
                'src_name' => 'Абонент SIP-1',
                'src_call_id' => 'SIP-1-call-id',
                'dst_chan' => 'PJSIP/202-00000004',
                'dst_num' => '202',
                'dst_name' => 'Абонент 202',
                'dst_call_id' => '202-call-id',
                'did' => '74951112233',
            ],
            $result['parties']
        );
    }

    /** The transferer called B first and then took a call from C: B stays the callee, C the caller. */
    public function testMixedSidesKeepTheirSidesWhenTheTransfererCalledFirst(): void
    {
        $rows = [
            self::row('L1', 'PJSIP/201-00000001', 'PJSIP/202-00000002', '2026-12-01 10:00:00.100'),
            self::row('L2', 'PJSIP/203-00000003', 'PJSIP/201-00000004', '2026-12-01 10:00:20.100'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000001', 'PJSIP/201-00000004'],
            [],
            'L1'
        );

        self::assertSame('PJSIP/203-00000003', $result['parties']['src_chan'] ?? null);
        self::assertSame('PJSIP/202-00000002', $result['parties']['dst_chan'] ?? null);
    }

    /** B and then C called the transferer: B, the earlier caller, keeps the caller side. */
    public function testTransfererCalledByBothPartiesGivesTheLaterPartyTheCalleeSide(): void
    {
        $rows = [
            self::row('L1', 'PJSIP/202-00000001', 'PJSIP/201-00000002', '2026-12-01 10:00:00.100'),
            self::row('L2', 'PJSIP/203-00000003', 'PJSIP/201-00000004', '2026-12-01 10:00:20.100'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000002', 'PJSIP/201-00000004'],
            [],
            'L2'
        );

        self::assertSame(
            [
                'src_chan' => 'PJSIP/202-00000001',
                'src_num' => '202',
                'src_name' => 'Абонент 202',
                'src_call_id' => '202-call-id',
                'dst_chan' => 'PJSIP/203-00000003',
                'dst_num' => '203',
                'dst_name' => 'Абонент 203',
                'dst_call_id' => '203-call-id',
                'did' => '',
            ],
            $result['parties']
        );
    }

    /**
     * A leg of the consultation call still open but never answered (a parallel leg whose hangup
     * is not processed yet) must not take the place of the answered one; its recording is
     * stopped like every open leg of the transferer.
     */
    public function testAnsweredLegWinsOverAnOpenUnansweredLegOfTheSameCall(): void
    {
        $unanswered = self::row('L2', 'PJSIP/201-00000003', 'PJSIP/204-00000005', '2026-12-01 10:00:20.300');
        $unanswered->answer = '';
        $rows = [
            self::row('L1', 'PJSIP/201-00000001', 'PJSIP/202-00000002', '2026-12-01 10:00:00.100'),
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/203-00000004', '2026-12-01 10:00:20.100'),
            $unanswered,
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000001', 'PJSIP/201-00000003'],
            [],
            'L1'
        );

        self::assertSame('PJSIP/203-00000004', $result['parties']['src_chan'] ?? null);
        self::assertSame('PJSIP/202-00000002', $result['parties']['dst_chan'] ?? null);
        self::assertSame(
            ['PJSIP/202-00000002', 'PJSIP/203-00000004', 'PJSIP/204-00000005'],
            $result['stop_channels']
        );
    }

    /** Among answered open legs of one call, the one CEL names is the party. */
    public function testCelNamedLegWinsAmongAnsweredLegsOfTheSameCall(): void
    {
        $rows = [
            self::row('L1', 'PJSIP/201-00000001', 'PJSIP/202-00000002', '2026-12-01 10:00:00.100'),
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/203-00000004', '2026-12-01 10:00:20.100'),
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/204-00000005', '2026-12-01 10:00:20.300'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000001', 'PJSIP/201-00000003'],
            ['PJSIP/202-00000002', 'PJSIP/203-00000004'],
            'L1'
        );

        self::assertSame('PJSIP/203-00000004', $result['parties']['src_chan'] ?? null);
    }

    /**
     * Closed legs, legs without the transferer, a leg with the transferer on both sides and a
     * leg without the other party give no party: with one call left there is no row to create.
     */
    public function testNoPartiesWhenOnlyOneCallHasAnOpenLegWithTheTransferer(): void
    {
        $closed = self::row('L2', 'PJSIP/201-00000003', 'PJSIP/203-00000004', '2026-12-01 10:00:20.100');
        $closed->endtime = '2026-12-01 10:00:25.000';
        $rows = [
            self::row('L1', 'PJSIP/201-00000001', 'PJSIP/202-00000002', '2026-12-01 10:00:00.100'),
            $closed,
            self::row('L2', 'PJSIP/205-00000006', 'PJSIP/206-00000007', '2026-12-01 10:00:21.100'),
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/201-00000001', '2026-12-01 10:00:22.100'),
            self::row('L2', 'PJSIP/201-00000003', '', '2026-12-01 10:00:23.100'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000001', 'PJSIP/201-00000003'],
            [],
            'L1'
        );

        self::assertSame(
            ['parties' => null, 'linkedid' => null, 'stop_channels' => ['PJSIP/202-00000002']],
            $result
        );
    }

    /** Both calls started within the same millisecond: the transferee's call counts as the earlier. */
    public function testStartTieMakesTheTransfereeCallTheEarlierOne(): void
    {
        $rows = [
            self::row('L2', 'PJSIP/201-00000003', 'PJSIP/203-00000004', '2026-12-01 10:00:00.100'),
            self::row('L1', 'PJSIP/201-00000001', 'PJSIP/202-00000002', '2026-12-01 10:00:00.100'),
        ];

        $result = AttendedTransferParticipantsResolver::resolveAcrossCalls(
            $rows,
            ['PJSIP/201-00000001', 'PJSIP/201-00000003'],
            [],
            'L1'
        );

        self::assertSame('PJSIP/203-00000004', $result['parties']['src_chan'] ?? null);
        self::assertSame('PJSIP/202-00000002', $result['parties']['dst_chan'] ?? null);
        self::assertSame('L1', $result['linkedid']);
    }

    /**
     * The two answered legs of mikopbx-1796132722.9175 as they were open at the transfer.
     *
     * @return list<object>
     */
    private static function customerRows(): array
    {
        return [
            (object)[
                'UNIQUEID' => 'mikopbx-1796132722.9177_ghb6Yh',
                'linkedid' => 'mikopbx-1796132722.9175',
                'start' => '2026-12-01 16:45:23.881',
                'answer' => '2026-12-01 16:45:32.823',
                'endtime' => '',
                'src_chan' => 'PJSIP/1358-00000a2d',
                'src_num' => '1358',
                'src_name' => 'Елисеева Юлия',
                'src_call_id' => '35f69f84-18e6-4a8a-a030-a3c945f15878',
                'dst_chan' => 'PJSIP/SIP-1689170019-00000a2e',
                'dst_num' => '79261314580',
                'dst_name' => '',
                'dst_call_id' => 'provider-call-id',
                'did' => '',
            ],
            (object)[
                'UNIQUEID' => 'mikopbx-1796132888.9352_c3y33H',
                'linkedid' => 'mikopbx-1796132888.9352',
                'start' => '2026-12-01 16:48:08.697',
                'answer' => '2026-12-01 16:48:18.433',
                'endtime' => '',
                'src_chan' => 'PJSIP/1358-00000a5d',
                'src_num' => '1358',
                'src_name' => 'Елисеева Юлия',
                'src_call_id' => '0_502772072@10.0.100.5',
                'dst_chan' => 'PJSIP/1205-00000a5e',
                'dst_num' => '1205',
                'dst_name' => 'Самохвалов Юрий',
                'dst_call_id' => '1205-call-id',
                'did' => '',
            ],
        ];
    }

    /** An answered open leg; a party's number and call-id derive from its channel. */
    private static function row(
        string $linkedId,
        string $srcChannel,
        string $dstChannel,
        string $start,
        string $did = ''
    ): object {
        $number = static fn(string $channel): string => (string)preg_replace(
            '/^PJSIP\/(.+)-[0-9a-f]+$/',
            '$1',
            $channel
        );

        return (object)[
            'UNIQUEID' => $linkedId . '_' . $start,
            'linkedid' => $linkedId,
            'start' => $start,
            'answer' => $start,
            'endtime' => '',
            'src_chan' => $srcChannel,
            'src_num' => $number($srcChannel),
            'src_name' => 'Абонент ' . $number($srcChannel),
            'src_call_id' => $number($srcChannel) . '-call-id',
            'dst_chan' => $dstChannel,
            'dst_num' => $number($dstChannel),
            'dst_name' => $dstChannel === '' ? '' : 'Абонент ' . $number($dstChannel),
            'dst_call_id' => $dstChannel === '' ? '' : $number($dstChannel) . '-call-id',
            'did' => $did,
        ];
    }
}
