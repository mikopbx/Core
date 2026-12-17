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

use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;

/**
 * Class EnableAction
 * 
 * Enables the firewall and fail2ban services.
 *
 * @package MikoPBX\PBXCoreREST\Lib\Firewall
 */
class EnableFirewallAction
{
    /**
     * Enable firewall and fail2ban
     *
     * @param array<string, mixed> $data Request data (clientIp, force) for the lockout guard
     * @return PBXApiResult The result of the enable operation
     */
    public static function main(array $data = []): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;

        try {
            // Shared db-write mutex + transaction: the lockout check and both switches are
            // serialized with rule changes and stored together (#1273)
            BaseActionHelper::executeInTransaction(function () use ($data, $res): void {
                // Already on: the stored rules apply now, so only a worsening is refused
                $firewallOn = (int)PbxSettings::getValueByKey(PbxSettings::PBX_FIREWALL_ENABLED, false) === 1;
                $allowedBefore = !$firewallOn || LockoutGuard::clientAllowed($data);
                if (!LockoutGuard::allows($data, $res, $allowedBefore)) {
                    throw new \DomainException('Enabling would lock the client out');
                }
                $switches = [
                    PbxSettings::PBX_FAIL2BAN_ENABLED => 'Fail2Ban',
                    PbxSettings::PBX_FIREWALL_ENABLED => 'Firewall',
                ];
                foreach ($switches as $key => $name) {
                    $setting = PbxSettings::findFirstByKey($key);
                    if (!$setting) {
                        $setting = new PbxSettings();
                        $setting->key = $key;
                    }
                    $setting->value = '1';
                    if (!$setting->save()) {
                        foreach ($setting->getMessages() as $error) {
                            $res->messages['error'][] = "Failed to enable $name: " . $error->getMessage();
                        }
                        throw new \DomainException("Failed to enable $name");
                    }
                }
            });

            // Firewall will be reloaded automatically by PbxSettings model events

            $res->data = [
                'firewallEnabled' => '1',
                'fail2banEnabled' => '1'
            ];
            $res->messages['info'][] = 'Firewall and Fail2Ban have been enabled';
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