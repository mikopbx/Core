<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2024 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\Core\System;

use MikoPBX\Common\Models\LanInterfaces;
use MikoPBX\Core\System\Configs\DnsConf;
use MikoPBX\Core\Utilities\IpAddressHelper;

/**
 * Class Udhcpc
 *
 * @package MikoPBX\Core\System
 */
class Udhcpc extends Network
{
    /**
     * Main entry point for DHCP events
     *
     * @param string $action Event type: 'deconfig', 'bound', 'renew'
     * @return void
     */
    public function configure(string $action): void
    {
        $canManageNetwork = System::canManageNetwork();

        if (!$canManageNetwork) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                "Docker environment - skipping network commands, updating database only",
                LOG_DEBUG
            );
        }

        SystemMessages::sysLogMsg(__METHOD__, "Processing DHCP event: $action", LOG_INFO);

        // Skip network commands only when we can't manage network (Docker)
        // LXC and bare-metal should run full network configuration
        $skipNetworkCommands = !$canManageNetwork;

        if ($action === 'deconfig' && (Util::isT2SdeLinux() || System::isLxc())) {
            /**
             * Perform deconfiguration for T2SDE Linux and LXC containers.
             */
            $this->deconfigAction($skipNetworkCommands);
        } elseif ('bound' === $action || 'renew' === $action) {
            if (Util::isSystemctl()) {
                /**
                 * Perform configuration renewal and bound actions using systemctl (systemd-based systems).
                 */
                $this->renewBoundSystemCtlAction($skipNetworkCommands);
            } elseif (Util::isT2SdeLinux() || System::isLxc()) {
                /**
                 * Perform configuration renewal and bound actions for T2SDE Linux and LXC containers.
                 */
                $this->renewBoundAction($skipNetworkCommands);
            }
        }
    }

    /**
     * Performs deconfiguration of the udhcpc configuration.
     *
     * @param bool $skipNetworkCommands Whether to skip network commands (true for Docker, false for LXC/bare-metal)
     */
    private function deconfigAction(bool $skipNetworkCommands = false): void
    {
        $interface = trim(getenv('interface'));

        // Skip network commands when skipNetworkCommands is true (Docker)
        if (!$skipNetworkCommands) {
            // For MIKO LFS Edition.
            $ifconfig = Util::which('ifconfig');
            $safeInterface = escapeshellarg($interface);

            // Bring the interface up.
            Processes::mwExec("$ifconfig $safeInterface up");

            // Set a default IP configuration for the interface.
            Processes::mwExec("$ifconfig $safeInterface 192.168.2.1 netmask 255.255.255.0");
        }

        // Clear DHCP configuration from database
        // This is now safe because ReloadNetworkAction detects there's no mode change
        // (dhcp stays '1') and passes skipDhcpRestart=true to prevent killing DHCP client
        // Database accurately reflects that DHCP lease was lost
        $data = [
            'ipaddr' => '',
            'subnet' => '',
            'gateway' => '',
        ];
        $this->updateIfSettings($data, $interface);

        // Don't clear DNS on deconfig — keep user-configured DNS servers
        // until DHCP renew/bound provides new ones. Clearing here causes
        // loss of secondary DNS on clouds that return only 1 DNS server (issue #984).
    }

    /**
     * Renews and configures the network settings after successful DHCP negotiation using systemd environment variables.
     * For OS systemctl (Debian).
     *  Configures LAN interface FROM dhcpc (renew_bound).
     * @param bool $skipNetworkCommands Whether to skip network commands (true for Docker, false for LXC/bare-metal)
     * @return void
     */
    public function renewBoundSystemCtlAction(bool $skipNetworkCommands = false): void
    {
        $prefix = "new_";

        // Initialize the environment variables array.
        $env_vars = [
            'broadcast' => 'broadcast_address',
            'interface' => 'interface',
            'ip' => 'ip_address',
            'router' => 'routers',
            'timesvr' => '',
            'namesvr' => 'netbios_name_servers',
            'dns' => 'domain_name_servers',
            'hostname' => 'host_name',
            'subnet' => 'subnet_mask',
            'serverid' => '',
            'ipttl' => '',
            'lease' => 'new_dhcp_lease_time',
            'domain' => 'domain_name',
        ];

        // Get the values of environment variables.
        foreach ($env_vars as $key => $value) {
            $env_vars[$key] = trim(getenv("$prefix$value"));
        }

        /** @var LanInterfaces $if_data */
        $if_data = LanInterfaces::findFirst([
            'conditions' => 'interface = :iface:',
            'bind' => ['iface' => $env_vars['interface']]
        ]);
        $is_inet = ($if_data !== null) ? (string)$if_data->internet : '0';

        $named_dns = [];
        if ('' !== $env_vars['dns']) {
            $named_dns = explode(' ', $env_vars['dns']);
        }

        // Save information to the database.
        $data = [
            'subnet' => '',
            'ipaddr' => $env_vars['ip'],
            'gateway' => $env_vars['router'],
        ];
        if (Verify::isIpAddress($env_vars['ip'])) {
            $data['subnet'] = $this->netMaskToCidr($env_vars['subnet']);
        }
        SystemMessages::sysLogMsg(
            'Udhcpc',
            "renewBoundSystemCtlAction: interface={$env_vars['interface']}, ip={$env_vars['ip']}, gateway={$env_vars['router']}, subnet={$data['subnet']}",
            LOG_INFO
        );
        $this->updateIfSettings($data, $env_vars['interface']);

        // Only update DNS fields that DHCP actually provided.
        // If DHCP returns only one DNS server, don't clear the user-configured secondary DNS.
        $data = [];
        if (isset($named_dns[0])) {
            $data['primarydns'] = $named_dns[0];
        }
        if (isset($named_dns[1])) {
            $data['secondarydns'] = $named_dns[1];
        }
        if (!empty($env_vars['domain'])) {
            $data['domain'] = $env_vars['domain'];
        }
        SystemMessages::sysLogMsg(
            'Udhcpc',
            "renewBoundSystemCtlAction DNS: interface={$env_vars['interface']}, dns1=" . ($data['primarydns'] ?? 'unchanged')
            . ", dns2=" . ($data['secondarydns'] ?? 'unchanged') . ", domain=" . ($data['domain'] ?? 'unchanged'),
            LOG_INFO
        );
        if (!empty($data)) {
            $this->updateDnsSettings($data, $env_vars['interface']);
        }

        // Restart DNS only after the DHCP servers are stored in the database: reStart()
        // regenerates dnsmasq.conf from LanInterfaces, so an earlier restart would still
        // use the previous (or default public) upstreams.
        if ($is_inet === '1') {
            $dnsConf = new DnsConf();
            $dnsConf->reStart();
        }

        // Set MTU (skip when skipNetworkCommands is true)
        if (!$skipNetworkCommands) {
            Processes::mwExec('/etc/rc/networking_set_mtu ' . escapeshellarg($env_vars['interface']));
        }
    }

    /**
     * Processes DHCP renewal and binding for network interfaces.
     *
     * This function configures the network interface based on DHCP lease information.
     * It sets up the interface IP, subnet mask, default gateway, and static routes.
     * It also handles interface configuration deinitialization, DNS settings update, and MTU settings.
     *
     * @param bool $skipNetworkCommands Whether to skip network commands (true for Docker, false for LXC/bare-metal)
     * @return void
     */
    public function renewBoundAction(bool $skipNetworkCommands = false): void
    {
        // Initialize an array to store environment variables related to network configuration.
        $env_vars = [
            'broadcast' => '', // 10.0.0.255
            'interface' => '', // eth0
            'ip' => '', // 10.0.0.249
            'router' => '', // 10.0.0.1
            'timesvr' => '',
            'namesvr' => '',
            'dns' => '', // 10.0.0.254
            'hostname' => '', // bad
            'subnet' => '', // 255.255.255.0
            'serverid' => '', // 10.0.0.1
            'ipttl' => '',
            'lease' => '', // 86400
            'domain' => '', // bad
            'mtu' => '' , // 1500
            'staticroutes' => '', // 0.0.0.0/0 10.0.0.1 169.254.169.254/32 10.0.0.65 0.0.0.0/0 10.0.0.1
            'mask' => '', // 24
        ];

        // Check for debug mode to enable logging.
        $debugMode = $this->di->getShared('config')->path('core.debugMode');

        // Retrieve and trim the values of the required environment variables.
        foreach ($env_vars as $key => $value) {
            $env_vars[$key] = trim(getenv($key));
        }
        unset($value);

        // Get interface data for both Docker and non-Docker environments
        $if_data = LanInterfaces::findFirst([
            'conditions' => 'interface = :iface:',
            'bind' => ['iface' => $env_vars['interface']]
        ]);
        $is_inet = ($if_data !== null) ? (int)$if_data->internet : 0;

        // Skip network configuration when skipNetworkCommands is true (Docker)
        if (!$skipNetworkCommands) {
            // Escape shell arguments for security
            $safeInterface = escapeshellarg($env_vars['interface']);
            $safeIp = escapeshellarg($env_vars['ip']);
            $safeBroadcast = !empty($env_vars['broadcast']) ? escapeshellarg($env_vars['broadcast']) : '';
            $safeSubnet = !empty($env_vars['subnet']) ? escapeshellarg($env_vars['subnet']) : '';

            // Configure broadcast address if provided, otherwise leave it blank.
            $BROADCAST = !empty($safeBroadcast) ? "broadcast $safeBroadcast" : "";

            // Handle subnet mask for /32 assignments and other cases.
            $NET_MASK = (!empty($env_vars['subnet']) && $env_vars['subnet'] !== '255.255.255.255') ? "netmask $safeSubnet" : "";

            // Configure the network interface with the provided IP, broadcast, and subnet mask.
            $ifconfig = Util::which('ifconfig');
            Processes::mwExec("$ifconfig $safeInterface $safeIp $BROADCAST $NET_MASK");


            // Remove any existing default gateway routes associated with this interface.
            while (true) {
                $out = [];
                Processes::mwExec("route del default gw 0.0.0.0 dev $safeInterface", $out);
                if (trim(implode('', $out)) !== '') {
                    // An error occurred, indicating that all routes have been cleared.
                    break;
                }
                if ($debugMode) {
                    break;
                } // Otherwise, it will be an infinite loop.
            }

            // Add a default gateway route if a router address is provided and the interface is for the internet.
            if (!empty($env_vars['router']) && $is_inet === 1) {
                // Only add the default route if this interface is for the internet.
                $routers = explode(' ', $env_vars['router']);
                foreach ($routers as $router) {
                    $safeRouter = escapeshellarg($router);
                    Processes::mwExec("route add default gw $safeRouter dev $safeInterface");
                }
            }

            // Add custom static routes if any are provided.
            $this->addStaticRoutes($env_vars['staticroutes'], $env_vars['interface'], $is_inet === 1);

            // Add custom routes.
            $this->addCustomStaticRoutes($env_vars['interface']);
        }

        // Setup DNS.
        $named_dns = [];
        if ('' !== $env_vars['dns']) {
            $named_dns = explode(' ', $env_vars['dns']);
        }

        // Restart DNS (skip when skipNetworkCommands is true as DNS is managed differently)
        if (!$skipNetworkCommands && $is_inet === 1) {
            $dnsConf = new DnsConf();
            $dnsConf->reStart();
        }

        // Save information to the database.
        $data = [
            'subnet' => '',
            'ipaddr' => $env_vars['ip'],
            'gateway' => $env_vars['router'],
        ];
        if (Verify::isIpAddress($env_vars['ip'])) {
            $data['subnet'] = $this->netMaskToCidr($env_vars['subnet']);
        }

        SystemMessages::sysLogMsg(
            'Udhcpc',
            "renewBoundAction: interface={$env_vars['interface']}, ip={$env_vars['ip']}, gateway={$env_vars['router']}, subnet={$data['subnet']}",
            LOG_INFO
        );
        $this->updateIfSettings($data, $env_vars['interface']);

        // Only update DNS fields that DHCP actually provided.
        // If DHCP returns only one DNS server, don't clear the user-configured secondary DNS.
        $data = [];
        if (isset($named_dns[0])) {
            $data['primarydns'] = $named_dns[0];
        }
        if (isset($named_dns[1])) {
            $data['secondarydns'] = $named_dns[1];
        }
        if (!empty($env_vars['domain'])) {
            $data['domain'] = $env_vars['domain'];
        }
        SystemMessages::sysLogMsg(
            'Udhcpc',
            "renewBoundAction DNS: interface={$env_vars['interface']}, dns1=" . ($data['primarydns'] ?? 'unchanged')
            . ", dns2=" . ($data['secondarydns'] ?? 'unchanged') . ", domain=" . ($data['domain'] ?? 'unchanged'),
            LOG_INFO
        );
        if (!empty($data)) {
            $this->updateDnsSettings($data, $env_vars['interface']);
        }

        // Restart DNS only after the DHCP servers are stored in the database: reStart()
        // regenerates dnsmasq.conf from LanInterfaces, so an earlier restart would still
        // use the previous (or default public) upstreams.
        if (!$skipNetworkCommands && $is_inet === 1) {
            $dnsConf = new DnsConf();
            $dnsConf->reStart();
        }

        // Set MTU (skip when skipNetworkCommands is true)
        if (!$skipNetworkCommands) {
            Processes::mwExec('/etc/rc/networking_set_mtu ' . escapeshellarg($env_vars['interface']));
        }
    }

    /**
     * Add static routes based on DHCP provided static routes information.
     * Parses the `staticroutes` environment variable and adds each route to the system.
     *
     * @param string $staticRoutes The static routes string from DHCP, format: "destination gateway"
     * @param string $interface The network interface to add routes to, e.g., eth0
     * @param bool $isInternet Whether the interface is the internet interface; only then a default route is allowed
     * @return void
     */
    private function addStaticRoutes(string $staticRoutes, string $interface, bool $isInternet): void
    {
        $rejected = [];
        $routes = self::parseStaticRoutes($staticRoutes, $isInternet, $rejected);
        foreach ($rejected as $item) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Ignoring DHCP static route: ' . addcslashes($item, "\0..\37\177"),
                LOG_WARNING
            );
        }

        $ip = Util::which('ip');
        foreach ($routes as [$destination, $gateway]) {
            Processes::mwExec(self::buildStaticRouteCommand($ip, $destination, $gateway, $interface));
        }
    }

    /**
     * Parse the DHCP `staticroutes` option into validated route pairs.
     *
     * The value comes from the DHCP server and is untrusted. Only IPv4 destinations
     * (optionally with a /0-32 prefix) and IPv4 gateways are accepted; anything else is
     * skipped and reported in $rejected. A /0 destination is a default route and, like the
     * `router` option, is accepted only for the internet interface. Duplicate destinations
     * keep the first gateway.
     *
     * @param string $staticRoutes Space-separated "destination gateway" pairs.
     * @param bool $allowDefaultRoute Whether a /0 destination may be installed.
     * @param array<int, string> $rejected Receives the skipped pairs or the unpaired trailing item, with a reason.
     * @return array<int, array{0: string, 1: string}> List of [destination, gateway].
     */
    private static function parseStaticRoutes(
        string $staticRoutes,
        bool $allowDefaultRoute,
        array &$rejected = []
    ): array {
        $rejected = [];
        $items = preg_split('/\s+/', trim($staticRoutes), -1, PREG_SPLIT_NO_EMPTY);
        if (empty($items)) {
            return [];
        }

        $routes = [];
        $countItems = count($items);
        for ($i = 0; $i + 1 < $countItems; $i += 2) {
            $destination = self::normalizeRouteDestination($items[$i]);
            $gateway = $items[$i + 1];

            if ($destination === null || !IpAddressHelper::isIpv4($gateway)) {
                $rejected[] = "{$items[$i]} $gateway (invalid address)";
                continue;
            }
            if (!$allowDefaultRoute && str_ends_with($destination, '/0')) {
                $rejected[] = "$destination $gateway (default route on non-internet interface)";
                continue;
            }
            if (!array_key_exists($destination, $routes)) {
                $routes[$destination] = [$destination, $gateway];
            }
        }
        if ($countItems % 2 !== 0) {
            $rejected[] = $items[$countItems - 1] . ' (unpaired item)';
        }

        return array_values($routes);
    }

    /**
     * Normalize a route destination: an IPv4 address or IPv4 CIDR with a /0-32 prefix.
     *
     * @param string $destination Destination as received from DHCP.
     * @return string|null "address/prefix", the bare address, or null when invalid.
     */
    private static function normalizeRouteDestination(string $destination): ?string
    {
        if (!str_contains($destination, '/')) {
            return IpAddressHelper::isIpv4($destination) ? $destination : null;
        }
        $cidr = IpAddressHelper::normalizeCidr($destination);
        if ($cidr === false || $cidr['version'] !== IpAddressHelper::IP_VERSION_4) {
            return null;
        }
        return "{$cidr['ip']}/{$cidr['prefix']}";
    }

    /**
     * Build the shell command that adds one static route.
     *
     * @param string $ip Path to the ip binary.
     * @param string $destination Validated destination.
     * @param string $gateway Validated gateway.
     * @param string $interface Network interface name.
     * @return string
     */
    private static function buildStaticRouteCommand(
        string $ip,
        string $destination,
        string $gateway,
        string $interface
    ): string {
        return "$ip route add " . escapeshellarg($destination)
            . ' via ' . escapeshellarg($gateway)
            . ' dev ' . escapeshellarg($interface);
    }
}
