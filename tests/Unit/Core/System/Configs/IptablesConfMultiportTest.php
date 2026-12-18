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

namespace MikoPBX\Tests\Unit\Core\System\Configs;

require_once 'Globals.php';

use MikoPBX\Core\System\Configs\IptablesConf;
use PHPUnit\Framework\TestCase;
use ReflectionClass;

/**
 * A multiport match holds at most 15 slots (a range takes two), see #1460.
 */
class IptablesConfMultiportTest extends TestCase
{
    /**
     * @param array<string, array<string, array<string>>> $options
     * @return array<string>
     */
    private function makeCommands(array $options): array
    {
        // The constructor reads PbxSettings from Redis; the tested methods use no settings.
        $reflection = new ReflectionClass(IptablesConf::class);
        $conf = $reflection->newInstanceWithoutConstructor();
        $method = $reflection->getMethod('makeCmdMultiportBySubnet');
        $method->setAccessible(true);
        $commands = [];
        $method->invokeArgs($conf, [$options, &$commands]);
        return $commands;
    }

    /**
     * @param array<string> $commands
     * @return array<array<string>> Port list of every command.
     */
    private function portLists(array $commands): array
    {
        return array_map(static function (string $cmd): array {
            self::assertMatchesRegularExpression('/--dport (\S+) -j ACCEPT$/', $cmd);
            preg_match('/--dport (\S+)/', $cmd, $m);
            return explode(',', $m[1]);
        }, $commands);
    }

    private static function slots(array $ports): int
    {
        return array_sum(array_map(static fn($p) => str_contains($p, ':') ? 2 : 1, $ports));
    }

    public function testSixteenPortsSplitIntoTwoCommands(): void
    {
        $ports = array_map('strval', range(8000, 8015));
        $lists = $this->portLists($this->makeCommands(['10.0.0.0/8' => ['tcp' => $ports]]));

        $this->assertCount(2, $lists);
        $this->assertSame(15, self::slots($lists[0]));
        $this->assertSame($ports, array_merge(...$lists));
    }

    public function testRangeIsNeverSplitAndCountsAsTwoSlots(): void
    {
        $ports = array_map('strval', range(8000, 8013));
        $ports[] = '10000:20000';
        $lists = $this->portLists($this->makeCommands(['10.0.0.0/8' => ['udp' => $ports]]));

        $this->assertCount(2, $lists);
        $this->assertSame(['10000:20000'], $lists[1]);
        foreach ($lists as $list) {
            $this->assertLessThanOrEqual(15, self::slots($list));
        }
        $this->assertSame($ports, array_merge(...$lists));
    }

    public function testFifteenSlotsAndDuplicatesStayInOneCommand(): void
    {
        $ports = array_map('strval', range(8000, 8012));
        $ports[] = '10000:20000';
        $ports[] = '8000';
        $commands = $this->makeCommands(['0.0.0.0/0' => ['tcp' => $ports, 'icmp' => ['0']]]);

        $this->assertCount(2, $commands);
        $this->assertSame([array_slice($ports, 0, 14)], $this->portLists([$commands[0]]));
        $this->assertStringContainsString('-p icmp', $commands[1]);
    }
}
