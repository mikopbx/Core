<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\Core\Asterisk\Configs\ExternalPhonesConf;
use Phalcon\Di\Di;
use Phalcon\Di\FactoryDefault;
use Phalcon\Logger\Adapter\Stream;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionProperty;

/**
 * The dial string of an external phone is the value of Set() and the exten argument of Goto() in the
 * internal context of extensions.conf. A stored value that is not a plain string of allowed characters
 * must not be generated, while a dial string saved with spaces around it keeps working.
 */
final class ExternalPhoneDialstringGuardTest extends TestCase
{
    // Where SystemMessages::sysLogMsg() reports a skipped phone
    private string $logFile;

    protected function setUp(): void
    {
        $this->logFile = sys_get_temp_dir() . '/external-phone-dialstring-' . bin2hex(random_bytes(6)) . '.log';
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

    public function testStoredDialStringsAreGeneratedTrimmed(): void
    {
        $phones = [
            ['id' => 7, 'extension' => '79164577878', 'dialstring' => ' 79164577878 '],
            ['id' => 8, 'extension' => '201', 'dialstring' => null],
            ['id' => 9, 'extension' => '74951234567', 'dialstring' => 'SIP/SIP-1698919803/74951234567'],
            ['id' => 10, 'extension' => '201', 'dialstring' => ''],
        ];

        $safe = ExternalPhonesConf::configSafeExternalPhones($phones);

        self::assertSame(['79164577878', '', 'SIP/SIP-1698919803/74951234567', ''], array_column($safe, 'dialstring'));
        self::assertSame([], $this->logLines());
    }

    public function testStoredDialStringThatCanAlterTheDialplanIsLeftOut(): void
    {
        $injected = [
            'id' => 11,
            'extension' => '79164577878',
            'dialstring' => "79164577878\nexten => _X!,1,Goto(outgoing,\${EXTEN},1)",
        ];
        $kept = ['id' => 12, 'extension' => '201', 'dialstring' => '201'];

        $safe = ExternalPhonesConf::configSafeExternalPhones([5 => $injected, 6 => $kept]);

        self::assertSame([6 => $kept], $safe);
        $log = $this->logLines();
        self::assertCount(1, $log);
        self::assertStringContainsString('Skipped external phone with an invalid dial string: 11', $log[0]);
    }

    public function testDialplanHoldsTheCheckedDialStringOnly(): void
    {
        $injected = [
            'id' => 13,
            'extension' => '79164577878',
            'dialstring' => "79164577878\nsame => n,NoOp(probe)",
        ];
        $padded = ['id' => 14, 'extension' => '201', 'dialstring' => " 201\r\n"];

        $generator = (new ReflectionClass(ExternalPhonesConf::class))->newInstanceWithoutConstructor();
        $phones = new ReflectionProperty($generator, 'arrExternalPhones');
        $phones->setAccessible(true);
        $phones->setValue($generator, ExternalPhonesConf::configSafeExternalPhones([$injected, $padded]));

        self::assertSame(
            "exten => _201,1,Set(EXTERNALPHONE=201)\n\t"
            . "same => n,Goto(outgoing,201,1)\n\t"
            . "same => n,AGI(check_redirect.php,\${BLINDTRANSFER})\n\n",
            $generator->extensionGenInternal()
        );
        self::assertCount(1, $this->logLines());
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
