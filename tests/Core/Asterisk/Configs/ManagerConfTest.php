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

namespace MikoPBX\Tests\Core\Asterisk\Configs;

use MikoPBX\Core\Asterisk\Configs\ManagerConf;
use MikoPBX\Tests\Unit\AbstractUnitTest;

/**
 * Regression test for the manager.conf CR/LF injection reported against ManagerConf:
 * a REST-supplied username/secret with an embedded line break could inject arbitrary AMI
 * directives or a new [section] header into /etc/asterisk/manager.conf. hardenManagerRow()
 * strips CR/LF/NUL from the row before it is rendered.
 */
class ManagerConfTest extends AbstractUnitTest
{
    private function invokeHarden(array $row): array
    {
        $conf = (new \ReflectionClass(ManagerConf::class))->newInstanceWithoutConstructor();

        return $this->invokeMethod($conf, 'hardenManagerRow', [$row]);
    }

    /**
     * The reported payload in secret collapses to its first line, so none of the injected
     * deny/permit/read/write directives or the [ignored] header survive.
     */
    public function testHardenManagerRowStripsNewlineInjectionFromSecret(): void
    {
        $payload = "pass\ndeny=0.0.0.0/0.0.0.0\npermit=0.0.0.0/0.0.0.0\nread=all\nwrite=all\n\n[ignored]";

        $row = $this->invokeHarden(['username' => 'ops', 'secret' => $payload]);

        $this->assertSame('pass', $row['secret']);
    }

    /**
     * A newline in username cannot break out of the [section] header.
     */
    public function testHardenManagerRowStripsNewlineInjectionFromUsername(): void
    {
        $row = $this->invokeHarden(['username' => "ops\nwrite=all", 'secret' => 'x']);

        $this->assertSame('ops', $row['username']);
    }

    /**
     * permit/deny (from network filters), CRLF and NUL variants are hardened too.
     * A NUL byte truncates the value at that point (firstLine uses strcspn on "\r\n\0").
     */
    public function testHardenManagerRowStripsPermitDenyAndCrNul(): void
    {
        $row = $this->invokeHarden([
            'deny'   => "0.0.0.0/0.0.0.0\r\nwrite=all",
            'permit' => "127.0.0.1/255.255.255.255\nread=all",
            'secret' => "pass\0injected",
        ]);

        $this->assertSame('0.0.0.0/0.0.0.0', $row['deny']);
        $this->assertSame('127.0.0.1/255.255.255.255', $row['permit']);
        $this->assertSame('pass', $row['secret']);
    }

    /**
     * eventfilter must stay multi-line: it is intentionally parsed line by line and each line
     * is re-emitted as its own eventfilter= directive, so collapsing it would drop filters.
     */
    public function testHardenManagerRowKeepsEventfilterMultiline(): void
    {
        $eventfilter = "!Event: Newexten\n!UserEvent: CdrConnector";

        $row = $this->invokeHarden(['username' => 'ops', 'secret' => 'x', 'eventfilter' => $eventfilter]);

        $this->assertSame($eventfilter, $row['eventfilter']);
    }

    /**
     * Regression guard: a benign row is returned unchanged.
     */
    public function testHardenManagerRowLeavesBenignRowUnchanged(): void
    {
        $row = [
            'username' => 'operator',
            'secret'   => 'S3cret',
            'deny'     => '0.0.0.0/0.0.0.0',
            'permit'   => '127.0.0.1/255.255.255.255',
            'call'     => 'readwrite',
        ];

        $this->assertSame($row, $this->invokeHarden($row));
    }
}
