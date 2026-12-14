<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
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

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Common\Models\CallDetailRecordsTmp;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\Workers\WorkerCallEvents;

/**
 * Names the destination extension of a call that was never dialled.
 *
 * A busy extension and one without contacts skip Dial(), so no dial_create_chan names them and
 * the missed call would be stored with an empty dst_name. lua (event_dial_dst_name) sends the
 * endpoint's callerid name instead; this action only fills dst_name and leaves closing the row
 * and its dialstatus to the hangup / dial_end handlers.
 */
class ActionDialDstName
{
    /**
     * @param WorkerCallEvents $worker The worker instance.
     * @param array<string, mixed> $data UNIQUEID, dst_num, dst_name.
     */
    public static function execute(WorkerCallEvents $worker, array $data): void
    {
        $uniqueId = (string)($data['UNIQUEID'] ?? '');
        $dstNum = (string)($data['dst_num'] ?? '');
        $name = DestinationNameResolver::validate($dstNum, (string)($data['dst_name'] ?? ''));
        if ($name === '' || $uniqueId === '') {
            return;
        }

        // No src_chan in the filter: event_dial records orign_chan / QUEUE_SRC_CHAN for Local
        // callers. No endtime either: dial_end may close the row before this event is handled.
        $rows = CallDetailRecordsTmp::find([
            'UNIQUEID=:id: AND dst_num=:dst_num: AND dst_chan="" AND dst_name=""',
            'bind' => [
                'id' => $uniqueId,
                'dst_num' => $dstNum,
            ],
        ]);
        self::nameRows($rows, $name);
    }

    /**
     * Writes the destination name to the selected rows.
     *
     * @param iterable<object> $rows CDR rows of the undialled destination.
     * @param string $name Validated display name.
     * @return int Number of rows saved.
     */
    private static function nameRows(iterable $rows, string $name): int
    {
        $saved = 0;
        foreach ($rows as $row) {
            $row->writeAttribute('dst_name', $name);
            if ($row->save()) {
                ++$saved;
                continue;
            }
            SystemMessages::sysLogMsg(__CLASS__, implode(' ', $row->getMessages()), LOG_DEBUG);
        }

        return $saved;
    }
}
