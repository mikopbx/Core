<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;
use MikoPBX\Core\Asterisk\Configs\ExtensionsOutWorkTimeConf;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\IncomingContexts;
use Phalcon\Di\Di;
use Phalcon\Di\FactoryDefault;
use Phalcon\Logger\Adapter\Stream;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;

/**
 * The DID of an incoming route is an exten line of extensions.conf: in the incoming context of
 * its provider and in the restriction contexts of its time conditions. A stored value that is
 * not a DID or a pattern must not be generated, while a number saved with spaces around it by
 * the admin cabinet before the REST API keeps working.
 */
final class IncomingRouteDidGuardTest extends TestCase
{
    // Where SystemMessages::sysLogMsg() reports a skipped route
    private string $logFile;

    protected function setUp(): void
    {
        $this->logFile = sys_get_temp_dir() . '/incoming-route-did-' . bin2hex(random_bytes(6)) . '.log';
        $di = new FactoryDefault();
        $di->setShared(LoggerProvider::SERVICE_NAME, new Logger('test', ['main' => new Stream($this->logFile)]));
        Di::setDefault($di);
    }

    protected function tearDown(): void
    {
        Di::reset();
        if (file_exists($this->logFile)) {
            unlink($this->logFile);
        }
    }

    public function testStoredNumbersAreGeneratedTrimmed(): void
    {
        $routes = [
            ['id' => 7, 'number' => ' 4951234567 ', 'extension' => '201'],
            ['id' => 8, 'number' => null, 'extension' => ''],
            ['id' => 9, 'number' => '_X.', 'extension' => ''],
            ['id' => 10, 'number' => '0', 'extension' => ''],
        ];

        $safe = IncomingContexts::configSafeRoutes($routes);

        self::assertSame(['4951234567', '', '_X.', '0'], array_column($safe, 'number'));
        self::assertSame([], $this->logLines());
    }

    public function testStoredNumberThatCanAlterTheDialplanIsLeftOut(): void
    {
        $injected = ['id' => 11, 'number' => "2987\nexten => 2986,1,NoOp(probe)", 'extension' => '201'];
        $kept = ['id' => 12, 'number' => '4951234567', 'extension' => '201'];

        $safe = IncomingContexts::configSafeRoutes([5 => $injected, 6 => $kept]);

        self::assertSame([6 => $kept], $safe);
        $log = $this->logLines();
        self::assertCount(1, $log);
        self::assertStringContainsString('Skipped incoming route with an invalid DID: 11', $log[0]);
    }

    /** @dataProvider restrictionExtensProvider */
    public function testTimeConditionRestrictionIsWrittenAsChecked(mixed $number, ?string $expected): void
    {
        self::assertSame($expected, ExtensionsOutWorkTimeConf::getRestrictionExtens($number));
    }

    public static function restrictionExtensProvider(): array
    {
        return [
            'no number' => ['', ExtensionsConf::ALL_EXTENSION],
            'null number' => [null, ExtensionsConf::ALL_EXTENSION],
            'zero, as it has always been generated' => ['0', ExtensionsConf::ALL_EXTENSION],
            'zero with spaces around it never stood for any number' => [' 0 ', '0'],
            'zero with a tab kept after it never stood for any number' => ["0\t", '0'],
            'DID' => ['4951234567', '4951234567'],
            'number with spaces around it' => [' 4951234567 ', '4951234567'],
            'line break kept around a section name' => ["\n[outgoing]", '[outgoing]'],
            'carriage return and line feed kept around a number' => ["2987\r\n", '2987'],
            'NUL kept around a number' => ["4957\0", '4957'],
            'pattern' => ['_X.', '_X.'],
            'pattern with a class' => ['_495[1-3]', '_495[1-3]'],
            'line break inside' => ["4951234567\nexten => 2986,1,NoOp(probe)", null],
            'comma' => ['2987,1,NoOp(probe)', null],
            'unclosed class' => ['_495[1-3', null],
        ];
    }

    /**
     * @return array<int, string> The lines written to the log so far.
     */
    private function logLines(): array
    {
        if (!file_exists($this->logFile)) {
            return [];
        }

        return array_values(array_filter(array_map('trim', file($this->logFile))));
    }
}
