<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System;

use MikoPBX\Core\System\Processes;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;

/**
 * GHSA-q35g-m799-x8pp: getPidOfProcess() put addslashes($name) inside a single-quoted
 * shell argument, so a quote in the name ended the argument and ran the rest as root.
 * The lookup must stay a grep match in which a backslash (PHP class names) is literal.
 */
final class ProcessesGetPidOfProcessTest extends TestCase
{
    private ?Di $previousDi = null;

    /** @var resource|null */
    private $helper = null;

    private string $marker = '';

    protected function setUp(): void
    {
        parent::setUp();
        // mwExec() only echoes the command when core.debugMode is set; run it for real.
        $this->previousDi = Di::getDefault();
        Di::reset();
        $this->marker = sys_get_temp_dir() . '/ghsa_q35g_' . bin2hex(random_bytes(4));
    }

    protected function tearDown(): void
    {
        if ($this->helper !== null) {
            proc_terminate($this->helper, 9);
            proc_close($this->helper);
            $this->helper = null;
        }
        @unlink($this->marker);
        if ($this->previousDi !== null) {
            Di::setDefault($this->previousDi);
        }
        parent::tearDown();
    }

    public function testQuoteInNameDoesNotRunShellCommand(): void
    {
        $result = Processes::getPidOfProcess("x'; touch {$this->marker} #");

        $this->assertFileDoesNotExist($this->marker);
        $this->assertSame('', $result);
    }

    public function testFindsProcessByClassNameWithBackslashes(): void
    {
        $name = 'Ghsa\\Q35g\\Workers\\Marker' . bin2hex(random_bytes(4));
        $pid = $this->startHelper($name);

        $this->assertSame((string)$pid, Processes::getPidOfProcess($name));
    }

    public function testMissingClassNameYieldsNoGrepDiagnostics(): void
    {
        // Guards the escaping itself: a lone backslash reaching grep (escapeshellarg without
        // doubling) makes GNU grep warn on stderr, which the 2>&1 in mwExec() turns into a "PID".
        $this->assertSame('', Processes::getPidOfProcess('Ghsa\\Core\\Workers\\Absent' . bin2hex(random_bytes(4))));
    }

    public function testNameStartingWithDashIsAPattern(): void
    {
        $name = '--ghsa-q35g-' . bin2hex(random_bytes(4));
        $pid = $this->startHelper($name);

        $this->assertSame((string)$pid, Processes::getPidOfProcess($name));
    }

    public function testExcludeFiltersMatchingLines(): void
    {
        $name = 'Ghsa\\Q35g\\Exclude' . bin2hex(random_bytes(4));
        $pid = $this->startHelper($name);

        $this->assertSame((string)$pid, Processes::getPidOfProcess($name));
        $this->assertSame('', Processes::getPidOfProcess($name, 'Ghsa\\Q35g\\Exclude'));
    }

    /**
     * Starts `sh -c 'sleep 30; :' <name>` so <name> shows up in `ps -o args`.
     * The trailing `:` keeps sh from exec'ing sleep and losing the argument.
     */
    private function startHelper(string $name): int
    {
        $pipes = [];
        // Detach stdio: an orphaned sleep holding PHPUnit's pipe would stall the isolated test.
        $devNull = ['file', '/dev/null', 'r+'];
        $this->helper = proc_open(['sh', '-c', 'sleep 30; :', $name], [$devNull, $devNull, $devNull], $pipes);
        $this->assertIsResource($this->helper);
        $pid = proc_get_status($this->helper)['pid'];
        // Wait until ps shows the shell's own command line (not the forked PHP one yet).
        for ($i = 0; $i < 50; $i++) {
            if (str_contains((string)shell_exec("ps -p $pid -o args="), $name)) {
                break;
            }
            usleep(50000);
        }

        return $pid;
    }
}
