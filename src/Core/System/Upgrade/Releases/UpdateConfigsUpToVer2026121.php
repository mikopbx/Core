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

namespace MikoPBX\Core\System\Upgrade\Releases;

use MikoPBX\Core\System\Configs\IptablesConf;
use MikoPBX\Core\System\Upgrade\UpgradeSystemConfigInterface;
use Phalcon\Di\Injectable;

/**
 * Class UpdateConfigsUpToVer2026121
 *
 * Stores the default "all networks" firewall rule on stations without network filters
 * (left empty by a factory reset), so the first new rule no longer closes the station
 * for every other network (#1273). The result equals the shipped database: with the firewall
 * on, an empty table ("allow all") becomes the default categories.
 *
 * @package MikoPBX\Core\System\Upgrade\Releases
 */
class UpdateConfigsUpToVer2026121 extends Injectable implements UpgradeSystemConfigInterface
{
    public const string PBX_VERSION = '2026.12.1';

    /**
     * Main update method
     *
     * @return void
     */
    public function processUpdate(): void
    {
        $created = IptablesConf::restoreDefaultCatchAll();
        if ($created > 0) {
            echo "Stored {$created} default firewall rule(s) for all networks\n";
        } elseif ($created < 0) {
            echo "Failed to store default firewall rules, see the system log\n";
        }
    }
}
