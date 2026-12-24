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

namespace MikoPBX\Core\System\Configs;

use MikoPBX\Common\Models\{FirewallRules, NetworkFilters, PbxSettings, Sip};
use MikoPBX\Common\Providers\MutexProvider;
use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Core\Asterisk\Configs\SIPConf;
use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\System;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Util;
use MikoPBX\Core\Utilities\IpAddressHelper;
use MikoPBX\Modules\Config\SystemConfigInterface;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use Phalcon\Di\Di;
use Phalcon\Di\Injectable;

/**
 * Class IptablesConf
 *
 * Manages the creation and application of iptables rules, using various configuration settings.
 *
 * @package MikoPBX\Core\System\Configs
 */
class IptablesConf extends Injectable
{
    // Path to the MikoPBX iptables configuration file.
    public const string IP_TABLE_MIKO_CONF = '/etc/iptables/iptables.mikopbx';

    // Path to the SIP scanner User-Agent blacklist file.
    private const string SIP_SCANNER_AGENTS_CONF = '/etc/asterisk/sip_scanner_useragents.conf';

    // A runtime reload longer than this points to a broken host (DNS, egress, module hooks).
    private const float SLOW_PROFILE_SECONDS = 5.0;

    // Run time of generated commands in one reload after which they stop waiting for the xtables lock (#1520).
    private const float LOCK_WAIT_SECONDS = 10.0;

    // What is left of LOCK_WAIT_SECONDS in the current reload.
    private float $lockWaitLeft = self::LOCK_WAIT_SECONDS;

    // Indicates if the firewall is enabled.
    private bool $firewall_enable;

    // Various port settings.
    private string $sipPort;
    private string $tlsPort;
    private string $rtpPorts;
    private int $maxReqSec = 0;

    /**
     * Firewall constructor.
     *
     * Initializes object properties based on configuration settings.
     */
    public function __construct()
    {
        // Check if the firewall is enabled.
        $this->firewall_enable  =  intval(PbxSettings::getValueByKey(PbxSettings::PBX_FIREWALL_ENABLED)) === 1;
        // Get the SIP, TLS, and RTP port settings.
        // Ports go straight into iptables shell commands: read them as integers only.
        $this->sipPort          = (string)PbxSettings::getPortByKey(PbxSettings::SIP_PORT);
        $this->tlsPort          = (string)PbxSettings::getPortByKey(PbxSettings::TLS_PORT);
        $defaultRTPFrom         = PbxSettings::getPortByKey(PbxSettings::RTP_PORT_FROM);
        $defaultRTPTo           = PbxSettings::getPortByKey(PbxSettings::RTP_PORT_TO);
        $this->maxReqSec        = intval(PbxSettings::getValueByKey(PbxSettings::PBX_FIREWALL_MAX_REQ));
        $this->rtpPorts         = "$defaultRTPFrom:$defaultRTPTo";
    }

    /**
     * Applies iptables settings and restarts firewall.
     *
     * The method first checks if a firewall restart process is already running. If not, it starts a new process,
     * applies the configuration and removes the process file. If a process is already running, it simply returns.
     */
    public static function reloadFirewall(): void
    {
        $pid_file = '/var/run/service_reload_firewall.pid';
        if (file_exists($pid_file)) {
            $old_pid = file_get_contents($pid_file);
            $process = Processes::getPidOfProcess("^$old_pid");
            if ($process !== '') {
                return; // another restart process exists
            }
        }
        file_put_contents($pid_file, getmypid());

        // Stop fail2ban before flushing iptables. Flushing INPUT removes fail2ban's jump rules to
        // its f2b-* ipsets/chains, and fail2ban does not notice: "ipset add" keeps succeeding while
        // nothing is blocked. A server that is slow to stop is killed, otherwise its late actionstop
        // would flush the bans the restarted instance has already restored.
        $fail2ban = new Fail2BanConf();
        if (System::canManageFirewall()) {
            $fail2ban->stopAndWait();
        }

        $firewall = new self();
        $firewall->applyConfig();

        // Restart fail2ban to recreate its rules with the current port config
        $fail2ban->reStart();

        if (file_exists($pid_file)) {
            unlink($pid_file);
        }
    }

    /**
     * Applies iptables settings.
     *
     * Drops all existing rules and re-creates them based on the current configuration.
     * If the firewall is enabled, it applies the main and additional firewall rules.
     * Caller is responsible for managing fail2ban lifecycle (stop before, restart after).
     *
     * IMPORTANT: If no firewall rules exist in database, all traffic is allowed (no DROP rule applied).
     * This prevents locking out SSH/WEB access when firewall is enabled without configured rules.
     */
    public function applyConfig(): void
    {
        // Skip iptables configuration when system can't manage firewall
        // Docker: skip (host manages iptables for port forwarding)
        // LXC without CAP_NET_ADMIN: skip
        // LXC with CAP_NET_ADMIN or bare-metal: apply rules
        if (!System::canManageFirewall()) {
            return;
        }

        // Per-phase profiling. One log line at the end pinpoints which phase
        // stalls when "Configuring Firewall" boot stage hangs (e.g. broken VPC,
        // DNS timeouts, slow ipset loads in module hooks).
        $totalStart = hrtime(true);
        $this->lockWaitLeft = self::LOCK_WAIT_SECONDS;
        $phases     = [];

        $t = hrtime(true);
        $this->dropAllRules();
        $phases['drop'] = $this->phaseElapsed($t);

        if ($this->firewall_enable) {
            // Check if any firewall rules exist in database
            // If no rules configured - allow all traffic (don't apply DROP at the end)
            $hasRules = NetworkFilters::count() > 0;

            $arr_command   = [];
            $arr_command[] = $this->getIptablesInputRule('', '-m conntrack --ctstate ESTABLISHED,RELATED');
            // #1458: without these the final ip6tables DROP breaks IPv6 (RFC 4890: PMTU, RA, ND, MLD).
            // The kernel itself rejects ND with hop limit != 255 and MLD from non-link-local sources.
            $arr_command[] = 'ip6tables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT';
            // DHCPv6 replies come from the server's link-local address, so conntrack sees them as NEW
            $arr_command[] = 'ip6tables -A INPUT -s fe80::/10 -p udp --sport 547 --dport 546 -j ACCEPT';
            $icmpv6Types = [
                'packet-too-big',
                'router-advertisement',
                'neighbour-solicitation',
                'neighbour-advertisement',
                '130', '131', '132', '143', // MLD query, report, done, MLDv2 report
            ];
            foreach ($icmpv6Types as $type) {
                $arr_command[] = "ip6tables -A INPUT -p icmpv6 --icmpv6-type $type -j ACCEPT";
            }

            // Drop packets from known SIP scanners by User-Agent string match
            $t = hrtime(true);
            $this->addSipScannerRules($arr_command);
            $phases['scanner'] = $this->phaseElapsed($t);

            if ($this->maxReqSec > 0) {
                $advancedSipRules = [
                    [$this->sipPort, 'udp'],
                    [$this->sipPort, 'tcp'],
                    [$this->tlsPort, 'tcp']
                ];
                foreach ($advancedSipRules as [$port, $protocol]) {
                    $hashlimitRule = "-p $protocol -m state --state NEW"
                        . " -m hashlimit --hashlimit-above {$this->maxReqSec}/sec"
                        . " --hashlimit-burst {$this->maxReqSec}"
                        . " --hashlimit-mode srcip"
                        . " --hashlimit-name SipAttacks";
                    $arr_command[] = $this->getIptablesInputRule($port, $hashlimitRule, 'DROP');
                }
            }
            // Add allowed services (regular subnets only, catch-all separated)
            $catchAllCommands = [];
            $t = hrtime(true);
            $this->addMainFirewallRules($arr_command, $catchAllCommands);
            $phases['main'] = $this->phaseElapsed($t);

            $t = hrtime(true);
            $this->addAdditionalFirewallRules($arr_command);
            $phases['add'] = $this->phaseElapsed($t);

            // Add firewall rules customisation
            $arr_commands_custom = [];
            Util::fileWriteContent('/etc/firewall_additional', '');

            $cat     = Util::which('cat');
            $grep    = Util::which('grep');
            $awk     = Util::which('awk');
            $cmd = "$cat /etc/firewall_additional"
                . " | $grep -v '|' | $grep -v '&'"
                . " | $grep '^iptables' | $awk -F ';' '{print $1}'";
            $t = hrtime(true);
            Processes::mwExec($cmd, $arr_commands_custom);
            $phases['custom_read'] = $this->phaseElapsed($t);

            // Execute regular subnet rules and SIP provider rules
            $t = hrtime(true);
            self::execFirewallCommands($this->withLockWait($arr_command), 'firewall');
            $phases['exec_main'] = $this->phaseElapsed($t);

            $t = hrtime(true);
            self::execFirewallCommands($arr_commands_custom, 'firewall_additional');
            $phases['exec_custom'] = $this->phaseElapsed($t);

            // Allow modules to inject custom iptables rules (e.g., ipset-based GeoIP filtering)
            // Positioned after explicit subnet ACCEPT and SIP provider rules, before catch-all ACCEPT
            $t = hrtime(true);
            PBXConfModulesProvider::hookModulesMethod(SystemConfigInterface::ON_AFTER_IPTABLES_RELOAD);
            $phases['hooks'] = $this->phaseElapsed($t);

            // Apply catch-all rules (0.0.0.0/0, ::/0) AFTER module hooks
            // This ensures GeoIP DROP rules take effect before the catch-all ACCEPT
            if (!empty($catchAllCommands)) {
                $t = hrtime(true);
                self::execFirewallCommands($this->withLockWait($catchAllCommands), 'firewall_catchall');
                $phases['catchall'] = $this->phaseElapsed($t);
            }

            // Drop everything else - but ONLY if rules are configured
            // If no rules exist, allow all traffic to prevent lockout
            if ($hasRules) {
                $t = hrtime(true);
                // IPv4 DROP
                $dropCommand = $this->getIptablesInputRule('', '', 'DROP');
                self::execFirewallCommands($this->withLockWait([$dropCommand]));

                // IPv6 DROP
                $ip6tablesPath = Util::which('ip6tables');
                if (!empty($ip6tablesPath)) {
                    self::execFirewallCommands($this->withLockWait(["$ip6tablesPath -A INPUT -j DROP"]));
                }
                $phases['drop_final'] = $this->phaseElapsed($t);
            }
        }

        $phases['total'] = $this->phaseElapsed($totalStart);
        SystemMessages::sysLogMsg(
            __METHOD__,
            'firewall profile: ' . $this->formatPhases($phases),
            self::profileLogLevel($phases['total'], System::isBooting())
        );
    }

    /**
     * Runs firewall commands and logs every rejected one.
     *
     * A rejected ACCEPT leaves its ports to the final DROP (#1485).
     *
     * @param iterable<string> $commands
     * @param string $logname See Processes::mwExecCommands()
     */
    private static function execFirewallCommands(iterable $commands, string $logname = ''): void
    {
        $out = [];
        $failed = [];
        Processes::mwExecCommands($commands, $out, $logname, $failed);
        foreach ($failed as $failure) {
            $msg = "Firewall command failed with code {$failure['code']}: {$failure['command']}: "
                . implode(' ', $failure['output']);
            SystemMessages::sysLogMsg(__METHOD__, $msg, LOG_ERR);
        }
    }

    /**
     * Makes generated commands wait for the xtables lock within the budget of the reload.
     *
     * Lazy: each command is built after the previous one has run, so it gets only the time left.
     * iptables does not report how long it waited, so the whole run time of a command is charged.
     * With no time left `-w 0` makes a single attempt.
     *
     * @param array<string> $commands
     *
     * @return \Generator<string>
     */
    private function withLockWait(array $commands): \Generator
    {
        foreach ($commands as $command) {
            $option = ' -w ' . (int)$this->lockWaitLeft;
            $start  = hrtime(true);
            yield preg_replace('/^\S*ip6?tables\b/', '$0' . $option, $command);
            $this->lockWaitLeft = max(0.0, $this->lockWaitLeft - (hrtime(true) - $start) / 1_000_000_000);
        }
    }

    /**
     * Syslog level for the `firewall profile:` line.
     *
     * The default core.logsLevel is 4 (LOG_WARNING), so a LOG_INFO line never reaches
     * system/messages. The boot run and a slow runtime reload are logged as warnings to stay
     * visible on production hosts (#1067); a fast runtime reload stays at LOG_INFO.
     */
    private static function profileLogLevel(float $totalSeconds, bool $booting): int
    {
        return ($booting || $totalSeconds >= self::SLOW_PROFILE_SECONDS) ? LOG_WARNING : LOG_INFO;
    }

    /**
     * Returns elapsed seconds since a `hrtime(true)` reference, rounded to 2 decimals.
     *
     * Uses the monotonic clock so the measurement survives NTP step adjustments
     * that can fire during early boot.
     */
    private function phaseElapsed(int $startNs): float
    {
        return round((hrtime(true) - $startNs) / 1_000_000_000, 2);
    }

    /**
     * Formats the phase timing map as a single-line `key=Vs key=Vs …` string.
     *
     * @param array<string, float> $phases
     */
    private function formatPhases(array $phases): string
    {
        $parts = [];
        foreach ($phases as $name => $seconds) {
            $parts[] = sprintf('%s=%.2fs', $name, $seconds);
        }
        return implode(' ', $parts);
    }

    /**
     *  Flushes all firewall rules.
     *
     * It uses the iptables and ip6tables commands to flush the INPUT chain for both IPv4 and IPv6.
     */
    private function dropAllRules(): void
    {
        // Skip when system can't manage firewall (Docker or LXC without capability)
        if (!System::canManageFirewall()) {
            return;
        }

        // Flush IPv4 rules
        $iptablesPath = Util::which('iptables');
        self::execFirewallCommands($this->withLockWait(["$iptablesPath -F INPUT"]));

        // Flush IPv6 rules
        $ip6tablesPath = Util::which('ip6tables');
        if (!empty($ip6tablesPath)) {
            self::execFirewallCommands($this->withLockWait(["$ip6tablesPath -F INPUT"]));
        }
    }

    /**
     * Makes iptables rule string.
     *
     * @param string $dport The destination port for the rule.
     * @param string $other_data Any other data to include in the rule.
     * @param string $action The action to take when the rule matches (default is 'ACCEPT').
     *
     * @return string The iptables rule as a string.
     */
    private function getIptablesInputRule(
        string $dport = '',
        string $other_data = '',
        string $action = 'ACCEPT'
    ): string {
        $data_port = '';
        if (trim($dport) !== '') {
            $data_port = '--dport ' . $dport;
        }
        $other_data = trim($other_data);
        if (trim($action) !== '') {
            $action = '-j ' . $action;
        }
        return "iptables -A INPUT $other_data $data_port $action";
    }

    /**
     * Generates a firewall rule (iptables or ip6tables) based on IP address version.
     *
     * Detects if the subnet is IPv4 or IPv6 and generates the appropriate firewall command.
     *
     * @param string $subnet The subnet or IP address (CIDR notation or single IP).
     * @param string $protocol The protocol (tcp, udp, icmp).
     * @param string $other_data Additional rule parameters.
     * @param string $action The action to take (ACCEPT, DROP, etc.).
     *
     * @return string The firewall rule command (iptables or ip6tables).
     */
    private function getFirewallRule(
        string $subnet,
        string $protocol,
        string $other_data = '',
        string $action = 'ACCEPT'
    ): string {
        $other_data = trim($other_data);
        if (trim($action) !== '') {
            $action = '-j ' . $action;
        }

        // Extract IP address from CIDR notation if present
        $ip = $subnet;
        if (strpos($subnet, '/') !== false) {
            [$ip, ] = explode('/', $subnet, 2);
        }

        // Detect IP version
        $isIpv6 = IpAddressHelper::isIpv6($ip);

        // Generate appropriate firewall command
        if ($isIpv6) {
            if ($protocol === 'icmp') {
                $protocol   = 'icmpv6';
                $other_data = str_replace('--icmp-type', '--icmpv6-type', $other_data);
            }
            return "ip6tables -A INPUT -s $subnet -p $protocol $other_data $action";
        } else {
            return "iptables -A INPUT -s $subnet -p $protocol $other_data $action";
        }
    }

    /**
     * Adds additional firewall rules.
     *
     * @param array $arr_command Reference to the command array.
     *
     * @return void
     */
    private function addAdditionalFirewallRules(array &$arr_command): void
    {
        $db_data  = Sip::find("type = 'friend' AND ( disabled <> '1')");
        // getSipHostsBuckets — split shape {ips, hostnames}. SIPConf's
        // public getSipHosts() is the LEGACY flat shape kept for 3rd-party
        // module compat (code-review finding #5); core consumers use the
        // bucket variant directly.
        $sipHosts = SIPConf::getSipHostsBuckets();

        // Reset SIPConf's process-local resolved-IPs memo BEFORE we start
        // calling readResolvedIps below (reviewer-agent finding R4-2).
        // This iptables generator runs OUTSIDE SIPConf::generateConfigProtected,
        // which is where the memo is normally reset at the top of each pjsip
        // regen. Without an explicit reset here, a long-lived process
        // (WorkerApiCommands, ~weeks of uptime) accumulates memo entries
        // from prior generations and never sees updates that
        // WorkerSipDnsResolver writes to Redis between iptables regens —
        // producing iptables rules pinned to stale ITSP IPs for the
        // lifetime of the worker process.
        SIPConf::resetResolvedIpsMemo();

        $hashArray = [];
        /** @var Sip $data */
        foreach ($db_data as $data) {
            // SIPConf::getSipHostsBuckets() returns
            //   [uniqid => ['ips' => [...], 'hostnames' => [...]]]
            // Shape is guaranteed by getSipHosts construction — no defensive
            // `?? []` on the inner keys, so a future contract break would
            // surface loudly instead of silently dropping firewall rules
            // (code-review finding #9).
            $bucket = $sipHosts[$data->uniqid] ?? ['ips' => [], 'hostnames' => []];

            // Literal IP/CIDR rows go straight into iptables -s.
            // Hostname rows are resolved out-of-band by
            // WorkerSipDnsResolver; we read the same Redis cache that
            // pjsip identify match= reads (SIPConf::readResolvedIps) so
            // identify trust and firewall trust stay end-to-end consistent
            // (code-review finding #7). Until WorkerSipDnsResolver has run
            // at least once for a hostname, its resolved IPs are absent
            // here and incoming SIP from that resolved address will be
            // dropped at INPUT — same behaviour as before the cache
            // existed, no worse.
            $hostsForFirewall = $bucket['ips'];
            foreach ($bucket['hostnames'] as $hostname) {
                $hostKey = SIPConf::normalizeHostnameKey((string)$hostname);
                if ($hostKey === '') {
                    continue;
                }
                foreach (SIPConf::readResolvedIps($hostKey) as $resolvedIp) {
                    $hostsForFirewall[] = $resolvedIp;
                }
            }

            foreach ($hostsForFirewall as $host) {
                // Skip localhost addresses (IPv4 and IPv6)
                if ($host === '127.0.0.1' || $host === '::1') {
                    continue;
                }
                if (in_array($host, $hashArray, true)) {
                    // For every unique host only one string.
                    continue;
                }
                $hashArray[] = $host;

                // Use dual-stack firewall rule generation
                $tcpPorts = "-m multiport --dport $this->sipPort,$this->tlsPort";
                $arr_command[] = $this->getFirewallRule($host, 'tcp', $tcpPorts);
                $udpPorts = "-m multiport --dport $this->sipPort,$this->rtpPorts";
                $arr_command[] = $this->getFirewallRule($host, 'udp', $udpPorts);
            }
        }

        // Allow all local connections (both IPv4 and IPv6)
        $arr_command[] = $this->getIptablesInputRule('', '-s 127.0.0.1 ');
        $arr_command[] = "ip6tables -A INPUT -s ::1 -j ACCEPT";

        unset($db_data, $sipHosts, $hashArray);
    }

    /**
     * Adds the main firewall rules, sorted by NetworkFilter priority.
     *
     * Catch-all rules (0.0.0.0/0, ::/0) are separated into $catchAllCommands
     * so they can be applied AFTER module hooks (e.g., GeoIP ipset DROP).
     *
     * @param array<string> $arr_command Reference to the command array for regular subnet rules.
     * @param array<string> $catchAllCommands Reference to the command array for catch-all rules.
     * @return void
     */
    public function addMainFirewallRules(array &$arr_command, array &$catchAllCommands = []): void
    {
        // Build a map of network filter ID -> filter object, sorted by priority
        $networkFilters = NetworkFilters::find(['order' => 'CAST(priority AS INTEGER) ASC, id ASC']);
        $filterMap = [];
        foreach ($networkFilters as $filter) {
            $filterMap[$filter->id] = $filter;
        }

        // Group firewall rules by subnet then protocol, preserving priority order
        // Structure: $options[$subnet][$protocol][] = $port
        $regularOptions = [];
        $catchAllOptions = [];

        $result = FirewallRules::find('action="allow"');
        /** @var FirewallRules $rule */
        foreach ($result as $rule) {
            // Rule ports are copied from PbxSettings or written by modules; they are
            // interpolated into a shell command, so anything but a valid port is skipped.
            // ICMP rules store port 0 and their ports are never used in the command.
            // An empty or zero portto means a single port, not a range.
            $hasPortTo = !in_array(trim((string)$rule->portto), ['', '0'], true);
            $portTo = $hasPortTo ? $rule->portto : $rule->portfrom;
            if ($rule->protocol !== 'icmp' && !self::isValidPortRange($rule->portfrom, $portTo)) {
                $msg = "Skip firewall rule $rule->id with invalid ports";
                SystemMessages::sysLogMsg('Firewall', $msg, LOG_WARNING);
                continue;
            }
            if ($rule->portfrom !== $rule->portto && $hasPortTo) {
                $port = "$rule->portfrom:$rule->portto";
            } else {
                $port = $rule->portfrom;
            }

            $network_filter = $filterMap[$rule->networkfilterid] ?? null;
            if ($network_filter === null) {
                $msg = "network_filter_id not found $rule->networkfilterid";
                SystemMessages::sysLogMsg('Firewall', $msg, LOG_WARNING);
                continue;
            }

            $permit = $network_filter->permit;
            if ($permit === '0.0.0.0/0' || $permit === '::/0') {
                if ($rule->action !== 'allow') {
                    continue;
                }
                $catchAllOptions[$permit][$rule->protocol][] = $port;
            } else {
                $regularOptions[$permit][$rule->protocol][] = $port;
            }
        }

        // Sort subnets by NetworkFilter priority (filterMap is already sorted)
        $orderedRegular = [];
        foreach ($filterMap as $filter) {
            $permit = $filter->permit;
            if (isset($regularOptions[$permit])) {
                $orderedRegular[$permit] = $regularOptions[$permit];
            }
        }

        // Regular subnet rules — added before module hooks
        $this->makeCmdMultiportBySubnet($orderedRegular, $arr_command);

        // Catch-all rules — to be applied after module hooks
        $this->makeCmdMultiportBySubnet($catchAllOptions, $catchAllCommands);
    }

    /**
     * iptables rejects the whole multiport rule, with all its other ports, for one reversed range (#1485).
     */
    private static function isValidPortRange(mixed $from, mixed $to): bool
    {
        return PbxSettings::isValidPort($from) && PbxSettings::isValidPort($to) && (int)$from <= (int)$to;
    }

    /**
     * Constructs multiport commands grouped by subnet first, then protocol.
     *
     * This ensures iptables rules are ordered by NetworkFilter priority:
     * all rules for subnet A appear before all rules for subnet B.
     *
     * @param array<string, array<string, array<string>>> $options Subnet -> Protocol -> Ports
     * @param array<string> $arr_command Reference to the command array.
     *
     * @return void
     */
    private function makeCmdMultiportBySubnet(array $options, array &$arr_command): void
    {
        foreach ($options as $subnet => $protocols) {
            foreach ($protocols as $protocol => $ports) {
                if ($protocol === 'icmp') {
                    $other_data = '--icmp-type echo-request';
                } else {
                    foreach (self::splitMultiportPorts(array_unique($ports)) as $portsString) {
                        $other_data = "-m multiport --dport $portsString";
                        $arr_command[] = $this->getFirewallRule($subnet, $protocol, $other_data);
                    }
                    continue;
                }

                $arr_command[] = $this->getFirewallRule($subnet, $protocol, $other_data);
            }
        }
    }

    /**
     * Splits ports into multiport lists of at most 15 slots each.
     *
     * The kernel rejects a multiport match with more than 15 slots; a range a:b takes two.
     * The final DROP closes the ports of a rejected command (#1460).
     *
     * @param array<int|string> $ports Single ports and a:b ranges.
     *
     * @return array<string> Comma-separated port lists.
     */
    private static function splitMultiportPorts(array $ports): array
    {
        $groups = [];
        $group = [];
        $slots = 0;
        foreach ($ports as $port) {
            $size = str_contains((string)$port, ':') ? 2 : 1;
            if ($slots + $size > 15) {
                $groups[] = implode(',', $group);
                $group = [];
                $slots = 0;
            }
            $group[] = $port;
            $slots += $size;
        }
        if ($group !== []) {
            $groups[] = implode(',', $group);
        }
        return $groups;
    }

    /**
     * Updates firewall rules according to default template.
     *
     * Normally runs inside the shared 'db-write' mutex + SQLite transaction so
     * the batch update cannot race with parallel API writes from
     * WorkerApiCommands (see GitHub #1020 and Sentry MIKOPBX-KMK/MIKOPBX-KMM).
     *
     * When MutexProvider/Redis is not yet reachable — as happens during early
     * boot and the release-upgrade path (UpdateSystemConfig) — this method
     * degrades to a direct per-row save without transaction. Upgrade code is
     * single-threaded in that phase, so there is no writer to race with.
     */
    public static function updateFirewallRules(): void
    {
        $portSet   = FirewallRules::getProtectedPortSet();
        $portNames = array_keys($portSet);

        $conditions = [
            'conditions' => 'portFromKey IN ({ids:array}) OR portToKey IN ({ids:array})',
            'bind'       => [
                'ids' => $portNames,
            ],
        ];
        $rules = FirewallRules::find($conditions);

        // Materialize only rules that actually change, so we skip
        // taking the mutex and opening a transaction on the common no-op path.
        $toUpdate = [];
        foreach ($rules as $rule) {
            $from = $portSet[$rule->portFromKey] ?? '0';
            $to   = $portSet[$rule->portToKey] ?? '0';
            if ($from === $rule->portfrom && $to === $rule->portto) {
                continue;
            }
            $rule->portfrom = $from;
            $rule->portto   = $to;
            $toUpdate[]     = $rule;
        }

        if (empty($toUpdate)) {
            return;
        }

        $applyUpdates = static function () use ($toUpdate): void {
            foreach ($toUpdate as $rule) {
                if (!$rule->save()) {
                    $messages = array_map(
                        static fn($m) => (string)$m->getMessage(),
                        $rule->getMessages()
                    );
                    throw new \RuntimeException(
                        'IptablesConf::updateFirewallRules failed: ' . implode(', ', $messages)
                    );
                }
            }
        };

        if (self::isMutexAvailable()) {
            BaseActionHelper::executeInTransaction($applyUpdates);
            return;
        }

        // Fallback: early boot / release upgrade — Redis not ready yet.
        $applyUpdates();
    }

    /**
     * Stores the default "all networks" rules when no network filter exists
     *
     * An empty table means "allow everything" (applyConfig adds no final DROP), so the first
     * stored rule used to close the station for every other network (#1273). The shipped
     * database holds 0.0.0.0/0 with every default category allowed; this restores it after a
     * factory reset or on upgrade, together with ::/0, because the final DROP is added to
     * ip6tables as well, also when IPv6 is enabled later. All or nothing; a failure is logged
     * and does not stop the caller.
     *
     * @return int Number of created filters, 0 when filters exist, -1 on failure
     */
    public static function restoreDefaultCatchAll(): int
    {
        $networks = ['0.0.0.0/0' => 'Internet', '::/0' => 'Internet IPv6'];
        $created = 0;
        $store = static function () use ($networks, &$created): void {
            // #1503: take the write lock before the first read, so SQLite waits for busy_timeout
            Di::getDefault()->get('db')->execute('UPDATE m_NetworkFilters SET id = id WHERE 0');
            // Checked inside the transaction: a filter saved concurrently must win over the defaults
            if (NetworkFilters::count() > 0) {
                return;
            }
            $priority = 1;
            foreach ($networks as $network => $description) {
                $filter = new NetworkFilters();
                $filter->permit = $network;
                $filter->deny = $network;
                $filter->description = $description;
                $filter->local_network = '0';
                $filter->newer_block_ip = '0';
                $filter->priority = (string)$priority++;
                if (!$filter->save() || !FirewallRules::createForNetworkFilter((string)$filter->id)) {
                    throw new \RuntimeException("Failed to store default firewall rule $network");
                }
                $created++;
            }
        };

        try {
            if (self::isMutexAvailable()) {
                // Shared db-write mutex, transaction and model events deferred to the commit
                BaseActionHelper::executeInTransaction($store);
            } else {
                // Early boot / release upgrade: Redis is not ready, workers do not run yet
                $db = Di::getDefault()->get('db');
                $db->begin();
                try {
                    $store();
                    $db->commit();
                } catch (\Throwable $e) {
                    $db->rollback();
                    throw $e;
                }
            }
        } catch (\Throwable $e) {
            SystemMessages::sysLogMsg(__METHOD__, $e->getMessage(), LOG_ERR);
            return -1;
        }
        return $created;
    }

    /**
     * Probe MutexProvider / Redis availability.
     *
     * Used by updateFirewallRules() to decide between the mutex-guarded path
     * (runtime) and the direct-write fallback (early boot / upgrade). A failure
     * here is not cached so transient Redis outages auto-recover on the next
     * call.
     */
    private static function isMutexAvailable(): bool
    {
        try {
            $di = Di::getDefault();
            if ($di === null || !$di->has(MutexProvider::SERVICE_NAME)) {
                return false;
            }

            /** @var MutexProvider $mutex */
            $mutex = $di->get(MutexProvider::SERVICE_NAME);

            // Force a real Redis round-trip so providers that defer the
            // connection until first use surface their failure here.
            $mutex->isLocked('iptables-conf-probe');

            return true;
        } catch (\Throwable $e) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Mutex/Redis unavailable, falling back to direct firewall rule writes: '
                . $e->getMessage(),
                LOG_WARNING
            );
            return false;
        }
    }

    /**
     * Generate default SIP scanner User-Agent blacklist config file.
     * Written via Util::fileWriteContent so users can customize it
     * through "Custom system files" in the web interface.
     */
    private function generateScannerAgentsConfig(): void
    {
        $defaultAgents = <<<'CONF'
# Known SIP scanner User-Agents (one per line)
# Edit this file via System Files Customization in web interface
# Lines starting with # are comments
friendly-scanner
sipvicious
sipcli
sip-scan
sipsak
sundayddr
iWar
VaxSIPUserAgent
pplsip
scanSIP
siparmyknife
Gulp
Nmap
CensysInspect
sip-redirector
CONF;
        Util::fileWriteContent(self::SIP_SCANNER_AGENTS_CONF, $defaultAgents);
    }

    /**
     * Add iptables DROP rules for known SIP scanner User-Agent strings.
     * Uses iptables string match (Boyer-Moore algorithm) to inspect
     * SIP packet payload on SIP/TLS ports (UDP+TCP).
     *
     * @param array &$commands Reference to the iptables commands array.
     */
    private function addSipScannerRules(array &$commands): void
    {
        $this->generateScannerAgentsConfig();

        if (!file_exists(self::SIP_SCANNER_AGENTS_CONF)) {
            return;
        }

        $lines = file(self::SIP_SCANNER_AGENTS_CONF, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            return;
        }

        $sipPorts = [
            [$this->sipPort, 'udp'],
            [$this->sipPort, 'tcp'],
            [$this->tlsPort, 'tcp'],
        ];

        foreach ($lines as $line) {
            $agent = trim($line);
            if ($agent === '' || str_starts_with($agent, '#')) {
                continue;
            }
            // Sanitize: only allow alphanumeric, dash, underscore, dot
            if (!preg_match('/^[a-zA-Z0-9._-]+$/', $agent)) {
                continue;
            }
            foreach ($sipPorts as [$port, $protocol]) {
                $rule = "-p $protocol --dport $port"
                    . " -m string --string " . escapeshellarg($agent) . " --algo bm --to 65535";
                $commands[] = $this->getIptablesInputRule('', $rule, 'DROP');
            }
        }
    }
}
