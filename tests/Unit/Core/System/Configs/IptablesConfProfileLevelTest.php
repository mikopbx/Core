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

namespace MikoPBX\Tests\Unit\Core\System\Configs;

require_once 'Globals.php';

use MikoPBX\Core\System\Configs\IptablesConf;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * The `firewall profile:` line must reach system/messages on boot and on slow reloads (#1067).
 */
class IptablesConfProfileLevelTest extends TestCase
{
    private function levelFor(float $totalSeconds, bool $booting): int
    {
        $method = new ReflectionMethod(IptablesConf::class, 'profileLogLevel');
        $method->setAccessible(true);
        return $method->invoke(null, $totalSeconds, $booting);
    }

    public function testBootRunIsAlwaysLoggedAsWarning(): void
    {
        $this->assertSame(LOG_WARNING, $this->levelFor(0.0, true));
        $this->assertSame(LOG_WARNING, $this->levelFor(224.36, true));
    }

    public function testFastReloadStaysAtInfo(): void
    {
        $this->assertSame(LOG_INFO, $this->levelFor(0.0, false));
        $this->assertSame(LOG_INFO, $this->levelFor(4.99, false));
    }

    public function testSlowReloadIsLoggedAsWarning(): void
    {
        $this->assertSame(LOG_WARNING, $this->levelFor(5.0, false));
    }
}
