<?php
/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\PBXCoreREST\Lib\Cdr;

use MikoPBX\Common\Models\CallDetailRecords;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use MikoPBX\PBXCoreREST\Lib\Common\ServerTimeMeta;

/**
 * Get CDR metadata action (date range from last N records)
 *
 * Returns lightweight metadata about CDR records without fetching full data.
 * Used for initializing date range picker with meaningful default period.
 *
 * WHY: Avoids double request on page load (HEAD for metadata + GET for data)
 * Instead of fetching 100 full records just to get dates, we return only
 * the earliest and latest timestamps.
 *
 * @package MikoPBX\PBXCoreREST\Lib\Cdr
 */
class GetMetadataAction
{
    /**
     * Get CDR metadata (date range from last N records)
     *
     * Returns:
     * - earliestDate: Start date from the last N records
     * - latestDate: End date from the last N records
     * - hasRecords: Whether database has any CDR records
     * - _meta: server_timezone, server_timezone_offset and server_now (PBX wall-clock time)
     *
     * @param array<string, mixed> $data Request parameters (limit for sample size)
     * @param array<string, mixed> $sessionContext REST session context, used for module ACL filters
     * @return PBXApiResult
     */
    public static function main(array $data, array $sessionContext): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;

        try {
            // Sample size (default 100 records)
            // WHY: 100 records provide meaningful date range without overwhelming query
            $limit = max(1, min(intval($data['limit'] ?? 100), 1000));

            // Start dates of the last N records visible to the session
            $starts = CallDetailRecords::find(
                CdrAccessScope::fromSession($sessionContext)->applyTo([
                    'columns' => 'start',
                    'order' => 'start DESC',
                    'limit' => $limit,
                ])
            )->toArray();
            $starts = array_column($starts, 'start');

            $res->data = [
                'earliestDate' => $starts === [] ? null : min($starts),
                'latestDate' => $starts === [] ? null : max($starts),
                'hasRecords' => $starts !== [],
                'sampleSize' => count($starts),
                // PBX "now" for the date picker: "today" is the PBX day, not the browser one
                '_meta' => ServerTimeMeta::buildWithNow(),
            ];

            $res->success = true;

        } catch (\Exception $e) {
            $res->success = false;
            $res->messages['error'][] = $e->getMessage();
            $res->httpCode = 500;
        }

        return $res;
    }
}
