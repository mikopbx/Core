<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs\Generators\Extensions;

use MikoPBX\Common\Models\Sip;
use MikoPBX\Core\Asterisk\AGIBase;
use MikoPBX\Core\Asterisk\CdrDb;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\CallerIdDidProcessor;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\IncomingContexts;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\InternalContexts;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionMethod;

/**
 * Asterisk substitutes variables before it parses a line: a caller number or a DID inside $[...] or
 * inside the application of ExecIf() is executed as dialplan.
 */
final class IncomingCallDataTest extends TestCase
{
    public function testRouteCleansTheDidAndTheCallerNumberFirst(): void
    {
        $guard = IncomingContexts::generateNumberGuard();

        self::assertStringContainsString('Set(cleanDid=${FILTER(0-9A-Za-z*#+_.@-,${CUT(EXTEN,\;,1)})})', $guard);
        self::assertStringContainsString('Goto(${CONTEXT},${cleanDid},1)', $guard);
        self::assertStringContainsString(
            '(did-clean),Set(CALLERID(num)=${FILTER(0-9A-Za-z*#+_.@-,${CUT(CALLERID(num),\;,1)})})',
            $guard
        );
        self::assertRawValueIsOnlyMeasured($guard, 'EXTEN');
    }

    public function testNumberForwardedByThePhoneIsOnlyMeasuredUntilItIsClean(): void
    {
        $method = new ReflectionMethod(InternalContexts::class, 'generatePhoneRedirect');
        $lines = explode("\n", $method->invoke(new InternalContextsTestFixture()));
        $clean = array_key_first(preg_grep('/Goto\(\$\{CONTEXT\},\$\{cleanNumber\},/', $lines));

        self::assertNotNull($clean);
        self::assertRawValueIsOnlyMeasured(implode("\n", array_slice($lines, 0, $clean + 1)), 'EXTEN');
    }

    /**
     * @dataProvider didSources
     */
    public function testDidFromAHeaderIsOnlyMeasuredUntilItIsClean(string $source, string $variable): void
    {
        $dialplan = (new CallerIdDidProcessor('SIP-TRUNK-TEST', [
            'did_source' => $source,
            'did_custom_header' => 'X-DID',
        ]))->generateIncomingProcessingContext();

        self::assertStringContainsString("Set(newDid=\${FILTER(0-9a-zA-Z*#+,\${{$variable}})})", $dialplan);
        self::assertRawValueIsOnlyMeasured($dialplan, $variable);
    }

    public static function didSources(): array
    {
        return [
            [Sip::DID_SOURCE_TO, 'toNum'],
            [Sip::DID_SOURCE_DIVERSION, 'divNum'],
            [Sip::DID_SOURCE_CUSTOM, 'didNum'],
        ];
    }

    public function testAgiLineInjectedByTheCallerNumberIsIgnored(): void
    {
        $agi = (new ReflectionClass(AGIBase::class))->newInstanceWithoutConstructor();
        $agi->request = [];
        $agi->in = fopen('php://memory', 'wb+');
        fwrite($agi->in, "agi_uniqueid: mikopbx-1.0\nagi_callerid: 7\nagi_uniqueid: x.wav,,id #\n"
            . "agi_extension: 100\nagi_dnid: 1111\nagi_extension: 1111\n\n");
        rewind($agi->in);
        (new ReflectionMethod(AGIBase::class, 'readRequestData'))->invoke($agi);

        self::assertSame('mikopbx-1.0', $agi->request['agi_uniqueid']);
        self::assertSame('7', $agi->request['agi_callerid']);
        self::assertSame('1111', $agi->request['agi_extension']);
    }

    public function testRecordingNameHasNoArgumentSeparator(): void
    {
        self::assertStringEndsWith('/x.wav__id__', CdrDb::MeetMeSetRecFilename('x.wav,,id #'));
        self::assertStringEndsWith('/mikopbx-1.0_aB', CdrDb::MeetMeSetRecFilename('mikopbx-1.0_aB'));
    }

    private static function assertRawValueIsOnlyMeasured(string $dialplan, string $variable): void
    {
        foreach (preg_grep('/ExecIf|GotoIf|GosubIf|\$\[/', explode("\n", $dialplan)) as $line) {
            $rest = str_replace("\${LEN(\${{$variable}})}", '', $line);
            self::assertStringNotContainsString("\${{$variable}}", $rest, $line);
        }
    }
}
