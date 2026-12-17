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

namespace MikoPBX\PBXCoreREST\Lib\Firewall;

use MikoPBX\Common\Models\NetworkFilters;
use MikoPBX\Common\Providers\TranslationProvider;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;

/**
 * Class DeleteRecordAction
 * 
 * Deletes a firewall rule (NetworkFilter and associated FirewallRules are cascade deleted).
 *
 * @package MikoPBX\PBXCoreREST\Lib\Firewall
 */
class DeleteRecordAction
{
    /**
     * Delete a firewall rule by ID
     *
     * @param string $id NetworkFilter ID
     * @param array<string, mixed> $data Request data (clientIp, force) for the lockout guard
     * @return PBXApiResult The result of the delete operation
     */
    public static function main(string $id, array $data = []): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;

        if (empty($id)) {
            $res->messages['error'][] = 'ID is required';
            $res->success = false;
            return $res;
        }

        try {
            // Shared db-write mutex + transaction: the lockout check sees the state after the
            // delete, and concurrent deletes cannot both pass it (#1273)
            BaseActionHelper::executeInTransaction(function () use ($id, $data, $res): void {
                $networkFilter = NetworkFilters::findFirstById($id);
                if (!$networkFilter) {
                    $res->messages['error'][] = "Firewall rule with ID '$id' not found";
                    throw new \DomainException('not found');
                }
                $allowedBefore = LockoutGuard::clientAllowed($data);
                // Delete the NetworkFilter (FirewallRules will be cascade deleted)
                if (!$networkFilter->delete()) {
                    foreach ($networkFilter->getMessages() as $error) {
                        $res->messages['error'][] = $error->getMessage();
                    }
                    throw new \DomainException('delete failed');
                }
                // An empty table accepts everything and the next rule would close the station
                // for every other network again (#1273): keep at least one rule
                if (NetworkFilters::count() === 0) {
                    $res->httpCode = 409;
                    $res->messages['error'][] = TranslationProvider::translate('fw_LastRuleDeleteRefused');
                    throw new \DomainException('Last network filter');
                }
                if (!LockoutGuard::allows($data, $res, $allowedBefore)) {
                    throw new \DomainException('Change would lock the client out');
                }
            });

            // Firewall will be reloaded automatically by model events

            $res->data = ['id' => $id];
            $res->messages['info'][] = "Firewall rule with ID '$id' has been deleted";
            $res->success = true;
        } catch (\DomainException) {
            // Messages are filled inside the callback; the transaction is rolled back
            $res->success = false;
        } catch (\Exception $e) {
            $res->messages['error'][] = $e->getMessage();
            $res->success = false;
        }

        return $res;
    }
}