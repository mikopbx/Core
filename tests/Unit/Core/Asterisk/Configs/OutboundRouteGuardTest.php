<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\OutgoingContext;
use Phalcon\Di\Di;
use Phalcon\Di\FactoryDefault;
use Phalcon\Logger\Adapter\Stream;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;
use ReflectionClass;

/**
 * The provider, "begins with" pattern, prepend, rest digits and trim of an outbound route are written
 * into extensions.conf. A stored route whose provider or pattern could alter the dialplan must not be
 * generated, the prepend keeps only what the dialplan filter keeps, and the integer fields are written
 * as the integers they were checked as.
 */
final class OutboundRouteGuardTest extends TestCase
{
    // Where SystemMessages::sysLogMsg() reports a skipped route
    private string $logFile;

    protected function setUp(): void
    {
        $this->logFile = sys_get_temp_dir() . '/outbound-route-' . bin2hex(random_bytes(6)) . '.log';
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

    public function testSafeRoutesAreKept(): void
    {
        $routes = [
            ['id' => 1, 'providerid' => 'SIP-TRUNK-1A2B3C4D', 'numberbeginswith' => '', 'prepend' => ''],
            ['id' => 2, 'providerid' => 'SIP-1683372701', 'numberbeginswith' => '(8|7)9', 'prepend' => '+7'],
            ['id' => 3, 'providerid' => 'IAX-1A2B3C4D', 'numberbeginswith' => null, 'prepend' => null],
            ['id' => 4, 'providerid' => 'SIP-TRUNK-1A2B3C4D', 'numberbeginswith' => '0', 'prepend' => '0'],
        ];

        $safe = OutgoingContext::configSafeRoutes($routes);

        self::assertSame(['', '+7', '', '0'], array_column($safe, 'prepend'));
        self::assertSame([1, 2, 3, 4], array_column($safe, 'id'));
        self::assertSame([], $this->logLines());
    }

    public function testStoredPrependKeepsWhatTheDialplanFilterKeeps(): void
    {
        // The admin cabinet once accepted `w`; FILTER() in the dialplan always dropped it
        $routes = [
            5 => ['id' => 5, 'providerid' => 'SIP-1', 'numberbeginswith' => '8', 'prepend' => '9w'],
            6 => ['id' => 6, 'providerid' => 'SIP-1', 'numberbeginswith' => '8', 'prepend' => "8)\nsame=>n,NoOp(x"],
        ];

        $safe = OutgoingContext::configSafeRoutes($routes);

        self::assertSame([5 => '9', 6 => '8'], array_column($safe, 'prepend', 'id'));
        self::assertSame([], $this->logLines());
    }

    public function testRouteThatCanAlterTheDialplanIsLeftOut(): void
    {
        $byPattern = [
            'id' => 5,
            'providerid' => 'SIP-1',
            'numberbeginswith' => "1\" \${EXTEN})}\"==\"1\"]?AGI(/bin/sh,-c,id):NoOp())\n;",
            'prepend' => '',
        ];
        $byProvider = ['id' => 6, 'providerid' => "SIP-1\n[probe]", 'numberbeginswith' => '8', 'prepend' => ''];
        $orphan = ['id' => 7, 'providerid' => '', 'numberbeginswith' => '8', 'prepend' => ''];
        $kept = ['id' => 8, 'providerid' => 'SIP-1', 'numberbeginswith' => '8', 'prepend' => ''];

        $safe = OutgoingContext::configSafeRoutes([10 => $byPattern, 11 => $byProvider, 12 => $orphan, 13 => $kept]);

        // A route without a provider is left to the generator, which skips it without a warning
        self::assertSame([12 => $orphan, 13 => $kept], $safe);
        $log = $this->logLines();
        self::assertCount(2, $log);
        self::assertStringContainsString('Skipped outbound route with an invalid provider or pattern: 5', $log[0]);
        self::assertStringContainsString('Skipped outbound route with an invalid provider or pattern: 6', $log[1]);
    }

    public function testIntegerFieldsAreWrittenAsIntegers(): void
    {
        $generator = (new ReflectionClass(OutgoingContext::class))->newInstanceWithoutConstructor();
        $route = [
            'id' => 8,
            'providerid' => 'SIP-1',
            'numberbeginswith' => '8',
            'restnumbers' => "10}\$\"\nsame => n,NoOp(probe)",
            'trimfrombegin' => "1}\nsame => n,NoOp(probe)",
        ];

        $regex = (new \ReflectionMethod(OutgoingContext::class, 'generateOutgoingRegexPattern'))
            ->invoke($generator, $route);
        $trim = (new \ReflectionMethod(OutgoingContext::class, 'initTrimVariables'))->invoke($generator, $route);

        self::assertStringContainsString('${REGEX("^8[0-9]{10}$" ${EXTEN})}', $regex);
        self::assertStringNotContainsString('probe', $regex);
        self::assertSame('${EXTEN:1}', $trim);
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
