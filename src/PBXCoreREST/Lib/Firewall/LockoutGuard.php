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

namespace MikoPBX\PBXCoreREST\Lib\Firewall;

use MikoPBX\AdminCabinet\Library\Cidr;
use MikoPBX\Common\Models\FirewallRules;
use MikoPBX\Common\Models\NetworkFilters;
use MikoPBX\Common\Providers\TranslationProvider;
use MikoPBX\Core\System\System;
use MikoPBX\Core\Utilities\IpAddressHelper;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;

/**
 * Refuses firewall changes that would cut the requesting client off the web interface (#1273)
 *
 * iptables accepts WEB only from networks whose WEB rule is "allow" and drops the rest;
 * an empty rule set accepts everything. A change that takes the client address out of
 * every allowed network is answered with 409 unless the request carries force=true.
 * A client already outside the stored rules (firewall disabled, access through custom
 * iptables lines) is not refused for changes that do not make it worse.
 */
class LockoutGuard
{
    /**
     * Whether the stored rule set lets the requesting client reach the web interface
     *
     * Call it inside the transaction before the change is written.
     *
     * @param array<string, mixed> $data Request data with clientIp
     * @return bool
     */
    public static function clientAllowed(array $data): bool
    {
        $clientIp = (string)($data['clientIp'] ?? '');
        if ($clientIp === '' || !System::canManageFirewall()) {
            return true;
        }
        return self::isWebAllowed($clientIp, self::loadWebRules());
    }

    /**
     * Checks the stored rule set and fills a 409 answer when it excludes the client
     *
     * Call it after the change is written (inside the transaction, so a refusal rolls it back).
     *
     * @param array<string, mixed> $data Request data with clientIp and force
     * @param PBXApiResult $res Result to fill on refusal
     * @param bool $allowedBefore clientAllowed() before the change; false skips the check
     * @return bool True when the change may proceed
     */
    public static function allows(array $data, PBXApiResult $res, bool $allowedBefore = true): bool
    {
        $clientIp = (string)($data['clientIp'] ?? '');
        $force = filter_var($data['force'] ?? false, FILTER_VALIDATE_BOOLEAN);
        // Docker and LXC without CAP_NET_ADMIN never filter WEB with iptables
        if ($force || !$allowedBefore || $clientIp === '' || !System::canManageFirewall()) {
            return true;
        }
        if (self::isWebAllowed($clientIp, self::loadWebRules())) {
            return true;
        }
        $res->success = false;
        $res->httpCode = 409;
        $res->data = ['lockout' => true, 'clientIp' => $clientIp];
        $res->messages['error'][] = TranslationProvider::translate('fw_LockoutWarning', ['ip' => $clientIp]);
        return false;
    }

    /**
     * Decides whether the client keeps WEB access under the given rule set
     *
     * @param string $clientIp Address the request came from
     * @param array<int, array{permit: string, web: bool}> $rules One entry per network filter
     * @return bool
     */
    public static function isWebAllowed(string $clientIp, array $rules): bool
    {
        // nginx may report an IPv4 client in the IPv4-mapped IPv6 form
        if (stripos($clientIp, '::ffff:') === 0 && IpAddressHelper::isIpv4(substr($clientIp, 7))) {
            $clientIp = substr($clientIp, 7);
        }
        if ($rules === [] || IpAddressHelper::getIpVersion($clientIp) === false) {
            return true;
        }
        // Loopback is accepted before the network rules
        if ($clientIp === '::1' || IpAddressHelper::ipInNetwork($clientIp, '127.0.0.0/8')) {
            return true;
        }
        foreach ($rules as $rule) {
            if ($rule['web'] && IpAddressHelper::ipInNetwork($clientIp, $rule['permit'])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Reads every network filter with its WEB action from the database
     *
     * @return array<int, array{permit: string, web: bool}>
     */
    private static function loadWebRules(): array
    {
        $webAllowed = [];
        foreach (FirewallRules::find(['category = "WEB" AND action = "allow"']) as $rule) {
            $webAllowed[(string)$rule->networkfilterid] = true;
        }
        $calculator = new Cidr();
        $rules = [];
        foreach (NetworkFilters::find() as $filter) {
            $id = (string)$filter->id;
            // Old records may keep the mask in dotted form (192.168.1.0/255.255.255.0)
            [$network, $mask] = array_pad(explode('/', (string)$filter->permit, 2), 2, '');
            if ($mask === '') {
                $mask = str_contains($network, ':') ? '128' : '32';
            } elseif (str_contains($mask, '.')) {
                $mask = (string)$calculator->netmask2cidr($mask);
            }
            $rules[] = ['permit' => "$network/$mask", 'web' => isset($webAllowed[$id])];
        }
        return $rules;
    }
}
