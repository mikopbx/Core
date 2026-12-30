<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\SysLogs;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use MikoPBX\PBXCoreREST\Lib\SysLogsManagementProcessor;
use MikoPBX\PBXCoreREST\Services\SecretAccessPolicy;
use Phalcon\Config\Config;
use Phalcon\Di\Di;
use Phalcon\Di\DiInterface;
use Phalcon\Logger\Adapter\Noop;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;

/**
 * A key with `read` on /syslog reads ordinary logs, but not traffic captures and SQL debug logs.
 */
final class SyslogReadPolicyTest extends TestCase
{
    private const string LINE = '2026-12-29 10:00:00 synthetic-marker';

    private const array METHODS = ['getLogFromFile', 'getLogTimeRange'];

    private const array ORDINARY = [
        'system/messages',
        'asterisk/messages.1',
        'ModuleExample/worker.log',
        'nginx/tcpDump.log',
    ];

    private const array SENSITIVE = [
        'tcpDump/eth0.pcap',
        'tcpDump/eth0_out.log',
        'debug-mikopbx-queries.log',
        'debug-cdr-queries.log',
        'debug-recording-storage-queries.log',
        'ModuleExample/db/queries.log',
        'ModuleExample/db/queries.log.1',
    ];

    private string $testDir;
    private ?DiInterface $previousDi;

    protected function setUp(): void
    {
        $this->testDir = sys_get_temp_dir() . '/syslog-policy-test-' . bin2hex(random_bytes(6));
        foreach ([...self::ORDINARY, ...self::SENSITIVE] as $file) {
            $path = "$this->testDir/log/$file";
            if (!is_dir(dirname($path))) {
                mkdir(dirname($path), 0755, true);
            }
            file_put_contents($path, self::LINE . PHP_EOL);
        }
        symlink("$this->testDir/log/tcpDump/eth0.pcap", "$this->testDir/log/system/link.log");
        mkdir("$this->testDir/cache");

        $this->previousDi = Di::getDefault();
        $di = new Di();
        $di->setShared('config', new Config([
            'core' => ['logsDir' => "$this->testDir/log", 'debugMode' => false],
            'www' => ['downloadCacheDir' => "$this->testDir/cache"],
        ]));
        $di->setShared('logger', new Logger('messages', ['main' => new Noop()]));
        Di::setDefault($di);
        Directories::reset();
    }

    protected function tearDown(): void
    {
        exec('rm -rf ' . escapeshellarg($this->testDir));
        Directories::reset();
        if ($this->previousDi === null) {
            Di::reset();
        } else {
            Di::setDefault($this->previousDi);
        }
    }

    /**
     * @param array<string, string>|null $allowedPaths null: no API key (JWT session, localhost)
     */
    private function request(string $method, string $filename, ?array $allowedPaths): PBXApiResult
    {
        $request = ['action' => $method, 'data' => ['filename' => $filename], 'sessionContext' => []];
        if ($allowedPaths !== null) {
            $request['sessionContext'][SecretAccessPolicy::CONTEXT_KEY] = SecretAccessPolicy::grantedOwners(
                ['id' => 99, 'full_permissions' => '0', 'allowed_paths' => json_encode($allowedPaths)]
            );
        }
        return SysLogsManagementProcessor::callBack($request);
    }

    private function assertReadable(PBXApiResult $result, string $method, string $case): void
    {
        $this->assertTrue($result->success, $case);
        if ($method === 'getLogFromFile') {
            $this->assertStringContainsString('synthetic-marker', $result->data['content'], $case);
        } else {
            $this->assertNotNull($result->data['time_range']['start'], $case);
        }
    }

    public function testReadKeyReadsOrdinaryLogs(): void
    {
        foreach (self::METHODS as $method) {
            foreach (self::ORDINARY as $file) {
                $result = $this->request($method, $file, ['/api/v3/syslog' => 'read']);
                $this->assertReadable($result, $method, "$method $file");
            }
        }
    }

    public function testReadKeyIsDeniedCapturesAndSqlLogs(): void
    {
        $aliases = [
            'system/link.log',
            'system/../tcpDump/eth0.pcap',
            './/debug-cdr-queries.log',
        ];
        foreach (self::METHODS as $method) {
            foreach ([...self::SENSITIVE, ...$aliases] as $file) {
                $result = $this->request($method, $file, ['/api/v3/syslog' => 'read']);
                $this->assertFalse($result->success, "$method $file");
                $this->assertContains($result->httpCode, [400, 403], "$method $file");
                $this->assertSame([], $result->data, "$method $file");
            }
            $denied = $this->request($method, 'tcpDump/eth0.pcap', ['/api/v3/syslog' => 'read']);
            $this->assertSame(403, $denied->httpCode);
        }
    }

    public function testWriteKeyAndSessionsKeepAccess(): void
    {
        foreach (self::METHODS as $method) {
            foreach (self::SENSITIVE as $file) {
                foreach ([['/api/v3/syslog' => 'write'], null] as $allowedPaths) {
                    $result = $this->request($method, $file, $allowedPaths);
                    $this->assertReadable($result, $method, "$method $file");
                }
            }
        }
    }
}
