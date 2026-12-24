<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System\Configs;

require_once 'Globals.php';

use MikoPBX\Core\System\Configs\IptablesConf;
use MikoPBX\Core\System\Processes;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * Rejected firewall commands are reported and reversed port ranges never reach iptables, see #1485.
 */
class IptablesConfRejectedCommandsTest extends TestCase
{
    public function testFailedCommandIsReportedAndTheRestStillRuns(): void
    {
        $out = [];
        $failed = [];
        Processes::mwExecCommands(['echo one', 'echo bad; exit 4', 'echo two'], $out, '', $failed);

        $this->assertSame([['command' => 'echo bad; exit 4', 'code' => 4, 'output' => ['bad']]], $failed);
        $this->assertSame(['echo one;', 'one', 'echo bad; exit 4;', 'bad', 'echo two;', 'two'], $out);
    }

    /**
     * @dataProvider portRanges
     */
    public function testPortRange(mixed $from, mixed $to, bool $expected): void
    {
        $method = new ReflectionMethod(IptablesConf::class, 'isValidPortRange');
        $method->setAccessible(true);
        $this->assertSame($expected, $method->invoke(null, $from, $to));
    }

    public function portRanges(): array
    {
        return [
            'range'                 => ['10000', '20000', true],
            'single port'           => ['5060', '5060', true],
            'reversed'              => ['20000', '10000', false],
            'compared as numbers'   => ['9000', '10000', true],
            'reversed as numbers'   => ['10000', '9000', false],
            'invalid end'           => ['10000', '70000', false],
            'shell characters'      => ['1;reboot', '2', false],
        ];
    }
}
