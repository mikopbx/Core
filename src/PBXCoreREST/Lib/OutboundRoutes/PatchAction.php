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

namespace MikoPBX\PBXCoreREST\Lib\OutboundRoutes;

use MikoPBX\Common\Models\OutgoingRoutingTable;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;

/**
 * Patch (partial update) an outbound route
 *
 * Saves the provided fields through SaveRecordAction, so a partial update gets
 * the same sanitization and validation as create/update (provider, "begins
 * with" pattern, prepend, integer fields). Only the provided fields are checked
 * and written; fields left out or sent as null remain unchanged.
 *
 * @api {patch} /pbxcore/api/v3/outbound-routes/:id Partial update outbound route
 * @apiVersion 3.0.0
 * @apiName Patch
 * @apiGroup OutboundRoutes
 *
 * @apiParam {String} id Route ID
 * @apiParam {String} [rulename] Rule name
 * @apiParam {String} [providerid] Provider ID
 * @apiParam {String} [numberbeginswith] Number pattern prefix
 * @apiParam {String} [restnumbers] Remaining digits count
 * @apiParam {String} [trimfrombegin] Digits to trim from beginning
 * @apiParam {String} [prepend] Prefix to add
 * @apiParam {String} [note] Additional notes
 * @apiParam {String} [priority] Rule priority
 *
 * @apiSuccess {Boolean} result Operation result
 * @apiSuccess {Object} data Updated outbound route data
 */
class PatchAction
{
    /**
     * Partially update an outbound route
     *
     * @param array $data Route data with id and the fields to update
     * @return PBXApiResult
     */
    public static function main(array $data): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;

        $id = $data['id'] ?? null;
        if (!is_scalar($id) || (string)$id === '') {
            $res->messages['error'][] = 'Route ID is required';
            return $res;
        }
        $id = (string)$id;

        $route = OutgoingRoutingTable::findFirstById($id);
        if ($route === null) {
            $res->messages['error'][] = 'Outbound route not found';
            $res->httpCode = 404;
            return $res;
        }

        // SaveRecordAction always writes the name and the provider; a value stored before the
        // current rules must not block an update of another field, so the rest is left out.
        $fields = [
            'rulename' => $route->rulename ?? '',
            'providerid' => $route->providerid ?? '',
        ];
        $known = DataStructure::getSanitizationRules();
        foreach ($data as $key => $value) {
            if ($key !== 'id' && $value !== null && array_key_exists($key, $known)) {
                $fields[$key] = $value;
            }
        }
        $fields['id'] = $id;
        $fields['httpMethod'] = 'PATCH';

        return SaveRecordAction::main($fields);
    }
}
