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
use PHPUnit\Framework\TestCase;

/**
 * Regression test for the manager.conf injection: a stored username, secret or event filter must
 * not add a directive, a [section] or a block comment to /etc/asterisk/manager.conf.
 */
class ManagerConfTest extends TestCase
{
    private const string PAYLOAD = "pass\ndeny=0.0.0.0/0.0.0.0\npermit=0.0.0.0/0.0.0.0\nread=all\nwrite=all\n\n[x]";

    private function harden(array $row): ?array
    {
        $method = new \ReflectionMethod(ManagerConf::class, 'hardenManagerRow');

        return $method->invoke(null, $row + ['username' => 'ops', 'secret' => 'x', 'eventfilter' => '']);
    }

    public function testLineBreaksAreCutFromValues(): void
    {
        $row = $this->harden([
            'secret' => self::PAYLOAD,
            'deny'   => "0.0.0.0/0.0.0.0\r\nwrite=all",
            'permit' => "127.0.0.1/255.255.255.255\nread=all",
        ]);

        $this->assertSame('pass', $row['secret']);
        $this->assertSame('0.0.0.0/0.0.0.0', $row['deny']);
        $this->assertSame('127.0.0.1/255.255.255.255', $row['permit']);
        $this->assertSame('pass', $this->harden(['secret' => "pass\0injected"])['secret']);
    }

    /**
     * @dataProvider unsafeUsernames
     */
    public function testRowWithUnsafeUsernameIsDropped(?string $username): void
    {
        $this->assertNull($this->harden(['username' => $username]));
    }

    public static function unsafeUsernames(): array
    {
        return [
            'null'                    => [null],
            'empty'                   => [''],
            'line break'              => ["admin\nwrite=all"],
            'trailing line break'     => ["admin\n"],
            'carriage return'         => ["admin\rx"],
            'NUL'                     => ["admin\0x"],
            'section append'          => ['admin](+)'],
            'comment'                 => ['admin;--'],
        ];
    }

    /**
     * ";--" opens a block comment in Asterisk; an escaped ";" is a plain character.
     */
    public function testSemicolonInSecretIsEscaped(): void
    {
        $this->assertSame('pass\;--', $this->harden(['secret' => 'pass;--'])['secret']);
        $this->assertSame('a\;b\;c', $this->harden(['secret' => 'a;b;c'])['secret']);
    }

    public function testEventfilterKeepsLinesAndLosesComments(): void
    {
        $filters = "!Event: Newexten\r\nEvent: Hangup";
        $this->assertSame($filters, $this->harden(['eventfilter' => $filters])['eventfilter']);

        $row = $this->harden(['eventfilter' => "--;write=all\nEvent: A ;-- note\nEvent: B\\;C"]);
        $this->assertSame("--\nEvent: A \nEvent: B\\;C", $row['eventfilter']);
    }

    public function testBenignRowIsUnchanged(): void
    {
        $row = [
            'username'    => 'Оператор 1 (CRM)',
            'secret'      => 'S3cret"$#=[]',
            'deny'        => '0.0.0.0/0.0.0.0',
            'permit'      => '127.0.0.1/255.255.255.255',
            'call'        => 'readwrite',
            'eventfilter' => '!Event: Newexten',
        ];

        $this->assertSame($row, $this->harden($row));
    }
}
