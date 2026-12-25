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
use MikoPBX\Core\System\SystemMessages;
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
            $usedNames = [];

            // Iterate through each manager user
            foreach ($managers as $user) {
                $arr_data = $user->toArray();

                $acl = NetworkFilters::getAclByFilterId($user->networkfilterid, "AMI user $user->username");
                $arr_data['permit'] = $acl['permit'];
                $arr_data['deny']   = $acl['deny'];
                $arr_data = self::hardenManagerRow($arr_data);
                // Asterisk ignores the case of a username, and a repeated section overrides the first one
                $nameKey = strtolower((string)$user->username);
                if ($arr_data === null || isset($usedNames[$nameKey])) {
                    SystemMessages::sysLogMsg(
                        __METHOD__,
                        "AMI user id=$user->id is skipped: its username is not valid for manager.conf or is repeated",
                        LOG_WARNING
                    );
                    continue;
                }
                $usedNames[$nameKey] = true;
                $result[] = $arr_data;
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
     * Prepares a manager row for manager.conf, so that no stored value can add a line, a [section]
     * or a comment of its own.
     *
     * A row with an unsafe username is dropped, not cut: "admin\nx" cut to "admin" would become
     * a second [admin] section, which overrides the first one.
     *
     * @param array<string, mixed> $row Manager row (AsteriskManagerUsers::toArray() plus permit/deny).
     * @return array<string, mixed>|null The safe row, or null if it must not be written.
     */
    private static function hardenManagerRow(array $row): ?array
    {
        if (preg_match('/' . AsteriskManagerUsers::USERNAME_PATTERN . '/D', (string)$row['username']) !== 1) {
            return null;
        }
        $row = self::firstLines($row, ['eventfilter']);
        // An unescaped ";" cuts the password off, and ";--" opens a block comment that swallows
        // the deny/permit lines below
        $row['secret'] = str_replace(';', '\;', (string)$row['secret']);
        $row['eventfilter'] = self::stripComments((string)($row['eventfilter'] ?? ''));

        return $row;
    }

    /**
     * Cuts every line at its first unescaped ";", as Asterisk does with a comment. Without it
     * ";--" would open a block comment that swallows the lines below.
     *
     * @param string $value Multi-line value.
     * @return string The value without comments.
     */
    private static function stripComments(string $value): string
    {
        return (string)preg_replace('/(?<!\\\\);[^\r\n]*/', '', $value);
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