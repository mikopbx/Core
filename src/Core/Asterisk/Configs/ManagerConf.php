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

namespace MikoPBX\Core\Asterisk\Configs;


use MikoPBX\Common\Models\AsteriskManagerUsers;
use MikoPBX\Common\Models\NetworkFilters;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Core\System\Directories;
use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\System;
use MikoPBX\Core\System\Util;

/**
 * Class ManagerConf
 *
 * Represents the configuration for manager.conf.
 *
 * @package MikoPBX\Core\Asterisk\Configs
 */
class ManagerConf extends AsteriskConfigClass
{
    // The module hook applying priority
    public int $priority = 1000;

    protected string $description = 'manager.conf';

    /**
     * Generates the configuration for manager.conf.
     */
    protected function generateConfigProtected(): void
    {
        // List of channel variables
        $vars = [
            'DIALEDPEERNUMBER',
            'BLKVM_CHANNEL',
            'BRIDGEPEER',
            'INTERCHANNEL',
            'FROM_DID',
            'mikoidconf',
            'conf_1c',
            '1cautoanswer',
            'extenfrom1c',
            'spyee',
            'datafrom1c',
            'CDR(lastapp)',
            'CDR(channel)',
            'CDR(src)',
            'CDR(dst)',
            'CDR(recordingfile)',
        ];
        $amiPort = PbxSettings::getPortByKey(PbxSettings::AMI_PORT);

        // Generate the configuration content
        $conf = "[general]\n" .
            "enabled = yes\n" .
            "port = {$amiPort};\n" .
            "bindaddr = 0.0.0.0\n" .
            "displayconnects = no\n" .
            "allowmultiplelogin = yes\n" .
            "webenabled = yes\n" .
            "timestampevents = yes\n" .
            'channelvars=' . implode(',', $vars) . "\n" .
            "httptimeout = 60\n\n";

        if (PbxSettings::getValueByKey(PbxSettings::AMI_ENABLED) === '1') {
            // Fetch the Asterisk manager users
            /** @var \MikoPBX\Common\Models\AsteriskManagerUsers $managers */
            /** @var \MikoPBX\Common\Models\AsteriskManagerUsers $user */
            $managers = AsteriskManagerUsers::find();
            $result   = [];

            // Iterate through each manager user
            foreach ($managers as $user) {
                $arr_data = $user->toArray();

                $acl = NetworkFilters::getAclByFilterId($user->networkfilterid, "AMI user $user->username");
                $arr_data['permit'] = $acl['permit'];
                $arr_data['deny']   = $acl['deny'];
                $result[]           = $this->hardenManagerRow($arr_data);
            }

            // In Docker, read ACL deny rules once and apply to each user
            $aclDenyRules = '';
            if (System::isDocker()) {
                $asteriskEtcDir = Directories::getDir(Directories::AST_ETC_DIR);
                $fail2banDenyFile = $asteriskEtcDir . '/fail2ban_manager_deny.conf';
                $networkFiltersDenyFile = $asteriskEtcDir . '/manager_network_filters_deny.conf';

                // Collect unique deny rules from both files
                $denyRules = [];

                // Read fail2ban deny rules
                if (file_exists($fail2banDenyFile)) {
                    $fail2banContent = file_get_contents($fail2banDenyFile);
                    // Extract only deny= lines (skip comments)
                    $lines = explode("\n", $fail2banContent);
                    foreach ($lines as $line) {
                        $trimmedLine = trim($line);
                        if (str_starts_with($trimmedLine, 'deny=')) {
                            // Extract the IP/subnet part
                            $subnet = substr($trimmedLine, 5); // Remove 'deny='
                            $denyRules[$subnet] = true; // Use as key to avoid duplicates
                        }
                    }
                }

                // Read network filters deny rules
                if (file_exists($networkFiltersDenyFile)) {
                    $networkContent = file_get_contents($networkFiltersDenyFile);
                    // Extract only deny= lines (skip comments)
                    $lines = explode("\n", $networkContent);
                    foreach ($lines as $line) {
                        $trimmedLine = trim($line);
                        if (str_starts_with($trimmedLine, 'deny=')) {
                            // Extract the IP/subnet part
                            $subnet = substr($trimmedLine, 5); // Remove 'deny='
                            $denyRules[$subnet] = true; // Use as key to avoid duplicates
                        }
                    }
                }

                // Build unique deny rules string
                foreach (array_keys($denyRules) as $subnet) {
                    $aclDenyRules .= "deny=$subnet\n";
                }
            }

            // Generate configuration for each manager user
            foreach ($result as $user) {
                $conf .= '[' . $user['username'] . "]\n";
                $conf .= 'secret=' . $user['secret'] . "\n";

                // Add ACL deny rules for each user (inline instead of include)
                if (!empty($aclDenyRules)) {
                    $conf .= $aclDenyRules;
                }

                if (trim($user['deny']) !== '') {
                    $conf .= 'deny=' . $user['deny'] . "\n";
                }
                if (trim($user['permit']) !== '') {
                    $conf .= 'permit=' . $user['permit'] . "\n";
                }

                $keys  = [
                    'call',
                    'cdr',
                    'originate',
                    'reporting',
                    'agent',
                    'config',
                    'dialplan',
                    'dtmf',
                    'log',
                    'system',
                    'command',
                    'verbose',
                    'user',
                ];
                $read  = '';
                $write = '';

                // Generate read and write permissions
                foreach ($keys as $perm) {
                    if ($user[$perm] === 'readwrite') {
                        $read  .= ('' === $read) ? $perm : ",$perm";
                        $write .= ('' === $write) ? $perm : ",$perm";
                    } elseif ($user[$perm] === 'write') {
                        $write .= ('' === $write) ? $perm : ",$perm";
                    } elseif ($user[$perm] === 'read') {
                        $read .= ('' === $read) ? $perm : ",$perm";
                    }
                }
                if ($read !== '') {
                    $conf .= "read=$read\n";
                }

                if ($write !== '') {
                    $conf .= "write=$write\n";
                }

                // System event filters (always present)
                $conf .= "eventfilter=!UserEvent: CdrConnector\n";
                $conf .= "eventfilter=!UserEvent: Ping_\n";

                // Add custom event filters from database
                if (!empty($user['eventfilter'])) {
                    // Split by newlines and add each filter as separate eventfilter line
                    $filters = preg_split('/\r\n|\r|\n/', trim($user['eventfilter']));
                    foreach ($filters as $filter) {
                        $filter = trim($filter);
                        if (!empty($filter)) {
                            $conf .= "eventfilter=$filter\n";
                        }
                    }
                } else {
                    // Default event filter if none specified
                    $conf .= "eventfilter=!Event: Newexten\n";
                }
                $conf .= "\n";
            }
            $conf .= "\n";
        }

        // Configuration for phpagi user
        $conf .= '[phpagi]' . "\n";
        $conf .= 'secret=phpagi' . "\n";
        
        // phpagi is internal user, no need for fail2ban ACL
        // It only connects from localhost
        
        $conf .= 'deny=0.0.0.0/0.0.0.0' . "\n";
        $conf .= 'permit=127.0.0.1/255.255.255.255' . "\n";
        $conf .= 'read=all' . "\n";
        $conf .= 'write=all' . "\n";
        $conf .= "eventfilter=!Event: Newexten\n";
        $conf .= "eventfilter=!Event: RTCPSent\n";
        $conf .= "eventfilter=!Event: RTCPReceived\n";
        $conf .= "\n";

        // Call the hook modules method for generating additional configuration
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::GENERATE_MANAGER_CONF);

        // Write the configuration content to the file
        $this->saveConfig($conf, $this->description);
    }

    /**
     * Strips CR/LF/NUL from every string field of a manager row before it is interpolated into
     * the line-based manager.conf, so a REST-supplied username, secret, permit or deny cannot
     * inject extra AMI directives or a new [section] header (bypassing network filters, fail2ban
     * ACLs and SYSTEM_MANAGERS protection). Mirrors SIPConf/IAXConf, which apply firstLines() to
     * each peer row.
     *
     * eventfilter is exempt: it is intentionally parsed line by line below and each line is
     * re-emitted as its own eventfilter= directive, so it cannot inject other options.
     *
     * @param array<string, mixed> $row Manager row (AsteriskManagerUsers::toArray() plus permit/deny).
     * @return array<string, mixed> The row with single-line string fields.
     */
    protected function hardenManagerRow(array $row): array
    {
        return self::firstLines($row, array_merge(self::CONFIG_EXEMPT_FIELDS, ['eventfilter']));
    }

    /**
     * Reloads the Asterisk manager module and HTTP module.
     */
    public static function reload(): void
    {
        $conf = new self();
        $conf->generateConfig();

        // Also generate and reload HTTP configuration
        $httpConf = new HttpConf();
        $httpConf->generateConfig();

        $asterisk = Util::which('asterisk');
        Processes::mwExec("$asterisk -rx 'module reload manager'");
        Processes::mwExec("$asterisk -rx 'module reload http'");
    }
}