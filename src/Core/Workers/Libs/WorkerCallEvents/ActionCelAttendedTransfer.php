<?php
/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;


use MikoPBX\Common\Models\CallDetailRecordsTmp;
use MikoPBX\Core\Asterisk\AsteriskManager;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Util;
use MikoPBX\Core\Workers\WorkerCallEvents;

/**
 * Class ActionCelAttendedTransfer
 * This class is responsible for handling certain events when a call is transfer.
 *
 * @package MikoPBX\Core\Workers\Libs\WorkerCallEvents
 */
class ActionCelAttendedTransfer
{
    /**
     * Executes the action when a Call Event Log (CEL) answer event occurs.
     *
     * @param WorkerCallEvents $worker Instance of WorkerCallEvents.
     * @param array $data Data related to the event.
     * @return void
     * @throws \Exception
     */
    public static function execute(WorkerCallEvents $worker, array $data): void
    {
        $extra = json_decode($data['Extra'], true);
        $am = Util::getAstManager('off');
        $transfereeChannel = (string)($extra['transferee_channel_name'] ?? '');
        $transfereeChan = $transfereeChannel;
        if (stripos($transfereeChannel, 'local') === 0) {
            // The transferee is the Local leg of a queue member. ATTENDEDTRANSFER names another
            // channel of the same call for a DTMF transfer; a REFER leaves it empty, then the
            // leg itself carries the call's linkedid.
            $transfereeChan = (string)$am->GetVar($transfereeChannel, 'ATTENDEDTRANSFER', '', false);
            if ($transfereeChan === '') {
                $transfereeChan = $transfereeChannel;
            }
        }
        $chanId1 = self::linkedIdOfChannel($worker, $am, (string)$extra['channel2_name']);
        $chanId2 = self::linkedIdOfChannel($worker, $am, $transfereeChan);
        if (empty($chanId1) || empty($chanId2)) {
            return;
        }

        if ($chanId1 === $chanId2) {
            self::handleSameLinkedIdTransfer(
                $worker,
                $data,
                $extra,
                $am,
                $chanId1,
                $transfereeChan
            );
            return;
        }

        if($chanId1 !== $chanId2){
            $filter = [
                'linkedid=:linkedid1: OR linkedid=:linkedid2:',
                'bind' => [
                    'linkedid1' => $chanId1,
                    'linkedid2' => $chanId2,
                ],
            ];
            $resolved = AttendedTransferParticipantsResolver::resolveAcrossCalls(
                CallDetailRecordsTmp::find($filter),
                [(string)$extra['channel2_name'], (string)$data['Channel']],
                [
                    (string)$transfereeChan,
                    $transfereeChannel,
                    (string)($extra['transfer_target_channel_name'] ?? ''),
                ],
                (string)$chanId2
            );
            foreach ($resolved['stop_channels'] as $channel) {
                $worker->StopMixMonitor($channel, 'sipAttendedTransfer');
            }
            $n_data = $resolved['parties'] ?? [];
            if ($n_data === []) {
                SystemMessages::sysLogMsg(
                    __CLASS__,
                    sprintf(
                        'Unable to resolve attended transfer parties: linkedids=%s,%s channel=%s channel2=%s'
                        . ' transferee=%s target=%s',
                        $chanId1,
                        $chanId2,
                        (string)($data['Channel'] ?? ''),
                        (string)($extra['channel2_name'] ?? ''),
                        $transfereeChannel,
                        (string)($extra['transfer_target_channel_name'] ?? '')
                    ),
                    LOG_WARNING
                );
            }
            $n_data['action'] = 'sip_transfer';
            // The linkedid the joined call keeps; without resolved parties fall back to the
            // transferee's call as before.
            $linkedId = $resolved['linkedid'] ?? $chanId2;
            $eventTime = self::eventTime($data);
            $m_data = CallDetailRecordsTmp::find($filter);
            foreach ($m_data as $row) {
                // Set new linked ID.
                if ($row->linkedid !== $linkedId) {
                    $row->writeAttribute('linkedid', $linkedId);
                }
                if(empty($row->endtime)){
                    if(in_array($row->src_chan, [$extra['channel2_name'], $data['Channel']], true)) {
                        $row->writeAttribute('endtime', self::endTimeFor($eventTime, (string)$row->answer));
                    }elseif(in_array($row->dst_chan, [$extra['channel2_name'], $data['Channel']], true)){
                        $row->writeAttribute('endtime', self::endTimeFor($eventTime, (string)$row->answer));
                    }
                }
                $row->save();
            }
            $n_data['start']    = $eventTime;
            $n_data['answer']   = $eventTime;
            $n_data['linkedid'] = $linkedId;
            $n_data['UNIQUEID'] = $linkedId . Util::generateRandomString();
            $n_data['transfer'] = '0';
            if(isset($n_data['dst_chan'], $n_data['src_chan'])){
                if ($worker->enableMonitor($n_data['src_num'] ?? '', $n_data['dst_num'] ?? '')) {
                    $n_data['recordingfile'] = $worker->MixMonitor($n_data['dst_chan'], $n_data['UNIQUEID'], '', '', 'hangupChanCheckSipAttTrtansfer');
                    $n_data['rec_src_channel'] = $worker->getRecSrcChannel($n_data['dst_chan'], $n_data['src_chan'] ?? '', $n_data['dst_chan']);
                }
                InsertDataToDB::execute($n_data);
                // Sending UserEvent
                $am->UserEvent('CdrConnector', ['AgiData' => AsteriskManager::encodeCdrData($n_data)]);
            }
        }
    }

    /**
     * The linkedid of the call a channel belongs to. Local channels are not among the worker's
     * active channels (the queue leg of an agent is a Local channel), so Asterisk is asked for
     * theirs while the channel still exists.
     */
    private static function linkedIdOfChannel(
        WorkerCallEvents $worker,
        AsteriskManager $am,
        string $channel
    ): string {
        $linkedId = $worker->getActiveChanId($channel);
        if ($linkedId === '' && stripos($channel, 'local') === 0) {
            $linkedId = (string)$am->GetVar($channel, 'CHANNEL(linkedid)', '', false);
        }

        return $linkedId;
    }

    /**
     * Handles queue attended transfers where Asterisk already assigned one linkedid
     * to the original and consultation bridges before emitting ATTENDEDTRANSFER.
     */
    private static function handleSameLinkedIdTransfer(
        WorkerCallEvents $worker,
        array $data,
        array $extra,
        AsteriskManager $am,
        string $linkedId,
        string $transfereeChannel
    ): void {
        $filter = [
            'linkedid=:linkedid:',
            'bind' => ['linkedid' => $linkedId],
        ];
        $rows = CallDetailRecordsTmp::find($filter);
        $participants = AttendedTransferParticipantsResolver::resolve(
            $rows,
            [
                (string)($data['Channel'] ?? ''),
                (string)($extra['channel2_name'] ?? ''),
            ],
            [
                $transfereeChannel,
                (string)($extra['transferee_channel_name'] ?? ''),
            ],
            [
                (string)($extra['transfer_target_channel_name'] ?? ''),
            ]
        );
        if ($participants === null) {
            SystemMessages::sysLogMsg(
                __CLASS__,
                sprintf(
                    'Unable to resolve same-linkedid attended transfer: linkedid=%s channel=%s channel2=%s transferee=%s target=%s',
                    $linkedId,
                    (string)($data['Channel'] ?? ''),
                    (string)($extra['channel2_name'] ?? ''),
                    (string)($extra['transferee_channel_name'] ?? ''),
                    (string)($extra['transfer_target_channel_name'] ?? '')
                ),
                LOG_WARNING
            );
            return;
        }

        $selectedUniqueIds = array_fill_keys($participants['selected_uniqueids'], true);
        $eventTime = self::eventTime($data);

        $worker->StopMixMonitor(
            $participants['src_chan'],
            'handleSameLinkedIdTransfer'
        );
        $worker->StopMixMonitor(
            $participants['dst_chan'],
            'handleSameLinkedIdTransfer'
        );

        foreach (CallDetailRecordsTmp::find($filter) as $row) {
            if (!isset($selectedUniqueIds[(string)$row->UNIQUEID])) {
                continue;
            }

            if (empty($row->endtime)) {
                $row->writeAttribute('endtime', self::endTimeFor($eventTime, (string)$row->answer));
            }
            $row->writeAttribute('transfer', 0);
            $row->save();
        }

        unset($participants['selected_uniqueids']);
        $participants['action'] = 'sip_transfer';
        $participants['start'] = $eventTime;
        $participants['answer'] = $eventTime;
        $participants['linkedid'] = $linkedId;
        $participants['UNIQUEID'] = $linkedId . '_' . Util::generateRandomString();
        $participants['transfer'] = '0';
        if ($worker->enableMonitor($participants['src_num'], $participants['dst_num'])) {
            $participants['recordingfile'] = $worker->MixMonitor(
                $participants['dst_chan'],
                $participants['UNIQUEID'],
                '',
                '',
                'handleSameLinkedIdTransfer'
            );
            $participants['rec_src_channel'] = $worker->getRecSrcChannel(
                $participants['dst_chan'],
                $participants['src_chan'],
                $participants['dst_chan']
            );
        }

        InsertDataToDB::execute($participants);
        $am->UserEvent(
            'CdrConnector',
            ['AgiData' => AsteriskManager::encodeCdrData($participants)]
        );
    }

    /**
     * The time to stamp the transfer with: the CEL event time. It is reported to the second
     * (cel.conf dateformat %F %T), so it is never later than the transfer itself, whatever the
     * worker's backlog: the row the transfer opens cannot start after its own hangup, and
     * endTimeFor() keeps the rows it closes from ending before their answer.
     */
    private static function eventTime(array $data): string
    {
        $eventTime = trim((string)($data['EventTime'] ?? ''));

        return $eventTime !== '' ? $eventTime : (string)Util::getNowDate();
    }

    /**
     * The end of a row closed by the transfer: never before its answer. A leg answered and
     * transferred within the second CEL truncates the transfer time to would otherwise end
     * before its answer and be billed as NOANSWER.
     */
    public static function endTimeFor(string $eventTime, string $answer): string
    {
        return ($answer !== '' && $answer > $eventTime) ? $answer : $eventTime;
    }
}
