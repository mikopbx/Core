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

use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\CallDetailRecords;
use MikoPBX\Common\Models\CallDetailRecordsTmp;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Util;
use Throwable;

/**
 * Class InsertDataToDB
 * This class is responsible for inserting data into the database for call events.
 *
 *  @package MikoPBX\Core\Workers\Libs\WorkerCallEvents
 */
class InsertDataToDB
{
    /*
     * Execute the insertion of data into the database.
     *
     * @param array $data The data to be inserted.
     * @param string $channel Channel data, additional filter.
     * @return void
     */
    public static function execute($data, string $channel = ''): void
    {
        if (empty($data['UNIQUEID'])) {
            SystemMessages::sysLogMsg(__FUNCTION__, 'UNIQUEID is empty ' . json_encode($data), LOG_DEBUG);
            return;
        }

        try {
            $is_new = false;
            $filter = [
                "UNIQUEID=:id: AND linkedid=:linkedid:",
                'bind' => [
                    'id' => $data['UNIQUEID'],
                    'linkedid' => $data['linkedid']
                ],
            ];
            if ($channel !== '') {
                $filter[0] .= " AND (src_chan = :chan: OR dst_chan = :chan: )";
                $filter['bind']['chan'] = $channel;
            }
            /** @var CallDetailRecordsTmp $m_data */
            $m_data = CallDetailRecordsTmp::findFirst($filter);
            if ($m_data === null && self::isOriginateEnd($data)) {
                // The result of a leg without a row in the temporary table. It is not a new call:
                // the attempt outlived the call its row is filed under, see OriginateAttemptResult.
                self::closeOriginateAttemptInHistory($filter, $data);

                return;
            }
            if ($m_data === null) {
                // Create a new call record.
                $m_data = new CallDetailRecordsTmp();
                $is_new = true;
            } elseif (self::isOriginateEnd($data)) {
                self::closeOriginateAttempt($m_data, $data);

                return;
            } elseif (self::isOriginateDial($data)) {
                self::processingOriginateData($data, $m_data);
                // Further processing is not required.
                return;
            }

            self::fillCdrData($m_data, $data, $is_new);
        } catch (Throwable $e) {
            // Prevent crash loop when CDR DB is unavailable or table is missing (issue #1000).
            // Recovery is handled at worker startup via DatabaseProviderBase::ensureCdrTables().
            CriticalErrorsHandler::handleExceptionWithSyslog($e);
        }
    }

    /**
     * Check if the data represents an originate dial
     *
     * @param array $data The data to be checked
     * @return bool
     */
    private static function isOriginateDial(array $data): bool
    {
        return isset($data['IS_ORGNT']) && $data['IS_ORGNT'] !== false && $data['action'] === 'dial';
    }

    private static function isOriginateEnd(array $data): bool
    {
        return ($data['action_extra'] ?? '') === 'originate_end';
    }

    /**
     * Closes the row of an originate attempt that is still in the temporary table with the result
     * of its leg, see OriginateAttemptResult. Only what the event brings is written, the durations
     * are left to WorkerCdr.
     *
     * @param CallDetailRecordsTmp $row The row of the attempt.
     * @param array<string, mixed> $data The originate_end event.
     */
    private static function closeOriginateAttempt(CallDetailRecordsTmp $row, array $data): void
    {
        $columns = OriginateAttemptResult::columns($row->toArray(), $data);
        $names = ['dialstatus', 'answer', 'endtime'];
        $row->assign(array_intersect_key($columns, array_flip($names)), $names);
        // WorkerCdr may have claimed the row and computed its totals from the old result already;
        // its update would overwrite this one. Release the claim, the next round computes it anew.
        $row->writeAttribute('processing_token', '');
        $row->writeAttribute('processing_started_at', 0);
        if (!$row->save()) {
            SystemMessages::sysLogMsg(__FUNCTION__, implode(' ', $row->getMessages()), LOG_ERR);
        }
    }

    /**
     * Closes the row of an originate attempt that is in the call history already, see
     * OriginateAttemptResult. A row that has a result of its own is left alone, and an attempt
     * without any row gets none: the event carries a result, not a call.
     *
     * @param array<string, mixed> $filter The row of the attempt by UNIQUEID and linkedid.
     * @param array<string, mixed> $data The originate_end event.
     */
    private static function closeOriginateAttemptInHistory(array $filter, array $data): void
    {
        /** @var CallDetailRecords $row */
        $row = CallDetailRecords::findFirst($filter);
        if ($row === null || !OriginateAttemptResult::isPending($row)) {
            return;
        }
        $columns = OriginateAttemptResult::columns($row->toArray(), $data);
        if (OriginateAttemptResult::isLoggedElsewhere((string)$row->appname, (string)$columns['disposition'])) {
            // An answered attempt never enters the history (CallDetailRecordsTmp::afterSave()):
            // the conversation has a row of its own. This one was moved there before it had a result.
            if (!$row->delete()) {
                SystemMessages::sysLogMsg(__FUNCTION__, implode(' ', $row->getMessages()), LOG_ERR);
            }

            return;
        }
        $row->assign($columns, array_keys($columns));
        if (!$row->update()) {
            SystemMessages::sysLogMsg(__FUNCTION__, implode(' ', $row->getMessages()), LOG_ERR);
        }
    }

    /**
     * Process the originate data. This package can come twice during dial.
     *
     * @param array $data The originate data.
     * @param CallDetailRecordsTmp $m_data The call detail records.
     *
     * @return void
     */
    private static function processingOriginateData(array $data, CallDetailRecordsTmp $m_data): void
    {
        if (empty($m_data->endtime)) {
            // If it's an originate dial, it can come twice.
            if (!empty($m_data->src_num) && $m_data->src_num === $data['dst_num']) {
                $m_data->dst_num = $data['src_num'];
                $m_data->save();
            }
        } else {
            // Previous calls are completed. The current call is new, for example, through a backup provider.
            // Change the identifier of the previous calls.
            $m_data->UNIQUEID .= Util::generateRandomString(5);
            // Clear the recording file path.
            $m_data->recordingfile = "";
            $m_data->save();

            $new_m_data = new CallDetailRecordsTmp();
            $new_m_data->UNIQUEID = $data['UNIQUEID'];
            $new_m_data->start = $data['start'];
            $new_m_data->src_chan = $m_data->src_chan;
            $new_m_data->src_num = $m_data->src_num;
            $new_m_data->dst_num = $data['src_num'];
            $new_m_data->did = $data['did'];
            $new_m_data->from_account = $data['from_account'];
            $new_m_data->linkedid = $data['linkedid'];
            $new_m_data->transfer = $data['transfer'];

            $res = $new_m_data->save();
            if (!$res) {
                SystemMessages::sysLogMsg(__FUNCTION__, implode(' ', $m_data->getMessages()), LOG_ERR);
            }
        }
    }

    /**
     * Fill Call Detail Records data.
     *
     * @param CallDetailRecordsTmp $m_data The CallDetailRecordsTmp object to fill with data.
     * @param array $data The data to fill the CallDetailRecordsTmp object with.
     * @param bool $is_new Indicates whether it's a new record.
     * @return void
     */
    private static function fillCdrData(CallDetailRecordsTmp $m_data, array $data, bool $is_new): void
    {
        $f_list = $m_data->toArray();

        // Fill call history data.
        foreach ($data as $attribute => $value) {
            if (!array_key_exists($attribute, $f_list)) {
                continue;
            }

            // Skip filling UNIQUEID attribute if it's not a new record.
            if ($is_new === false && 'UNIQUEID' === $attribute) {
                continue;
            }
            $m_data->writeAttribute($attribute, $value);
        }
        $res = $m_data->save();
        if (!$res) {
            SystemMessages::sysLogMsg(__FUNCTION__, implode(' ', $m_data->getMessages()), LOG_ERR);
        }
    }
}
