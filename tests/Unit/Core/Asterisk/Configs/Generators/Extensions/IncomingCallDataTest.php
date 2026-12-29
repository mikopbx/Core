<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs\Generators\Extensions;

use MikoPBX\Common\Models\Sip;
use MikoPBX\Core\Asterisk\AGIBase;
use MikoPBX\Core\Asterisk\CdrDb;
use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;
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
    public function testRouteContinuesOnlyWithTheFilteredDid(): void
    {
        $guard = IncomingContexts::generateNumberGuard();

        self::assertStringContainsString('Set(cleanDid=${FILTER(-0-9A-Za-z*#+_.@,${CUT(EXTEN,\;,1)})})', $guard);
        // Unconditional: a number like "100):x" makes LEN() and FILTER() see the same short value.
        self::assertStringContainsString("\t" . 'same => n,Goto(${CONTEXT},${cleanDid},did-clean)', $guard);
        // Goto with an empty number keeps the raw one.
        self::assertLessThan(
            strpos($guard, 'Goto(${CONTEXT},${cleanDid},did-clean)'),
            strpos($guard, 'ExecIf($["${cleanDid}x" == "x"]?Hangup())')
        );
        self::assertRawValueIsNotParsed(substr($guard, 0, strpos($guard, '(did-clean)')), 'EXTEN');
    }

    public function testRouteCleansTheCallerData(): void
    {
        $guard = IncomingContexts::generateNumberGuard();

        self::assertStringContainsString(
            '"${CALLERID(num-valid)}" == "1"]?Set(CALLERID(num)=${FILTER(-0-9A-Za-z*#+_.@,${CUT(CALLERID(num),\;,1)})})',
            $guard
        );
        self::assertStringContainsString('Set(CALLERID(dnid)=${EXTEN})', $guard);
        self::assertStringContainsString('Set(CALLERID(rdnis)=${FILTER(-0-9A-Za-z*#+_.@,${CALLERID(rdnis)})})', $guard);
        // The name keeps quotes and brackets, so it is not set inside ExecIf().
        self::assertStringContainsString(
            "\t" . 'same => n,Set(CALLERID(name)=${FILTER(\x20-\xff,${CALLERID(name)})})',
            $guard
        );
    }

    /**
     * FILTER() drops a "-" at the end of the list, it takes it for an unfinished range.
     */
    public function testHyphenIsTheFirstSafeCharacter(): void
    {
        self::assertStringStartsWith('-', ExtensionsConf::SAFE_NUMBER_CHARS);
        self::assertStringEndsNotWith('-', ExtensionsConf::SAFE_NUMBER_CHARS);
    }

    public function testCleanNumberGotoIsUnconditionalAndNeverEmpty(): void
    {
        $conf = ExtensionsConf::generateCleanNumberGoto('number');

        self::assertStringContainsString("\t" . 'same => n,Goto(${CONTEXT},${number},$[${PRIORITY} + 1])', $conf);
        self::assertLessThan(
            strpos($conf, 'Goto('),
            strpos($conf, 'ExecIf($["${number}x" == "x"]?Hangup())')
        );
        // A name of a system extension (voicemail) has no digits and is kept.
        self::assertStringContainsString('Set(number=${FILTER(-0-9A-Za-z*#+_.@,${EXTEN})})', $conf);
    }

    public function testNumberForwardedByThePhoneIsReplacedByTheFilteredOne(): void
    {
        $method = new ReflectionMethod(InternalContexts::class, 'generatePhoneRedirect');
        $conf = $method->invoke(new InternalContextsTestFixture());

        $guard = strpos($conf, ExtensionsConf::getLocalNameGuard());
        $clean = strpos($conf, ExtensionsConf::generateCleanNumberGoto('cleanNumber'));
        self::assertNotFalse($guard);
        self::assertNotFalse($clean);
        self::assertLessThan($clean, $guard);
        self::assertLessThan(strpos($conf, 'GotoIf('), $clean);
    }

    /**
     * "):" in the name cuts LEN(), so the colon is looked for by the name of the variable.
     */
    public function testLocalNameGuardLooksForAColonFirst(): void
    {
        self::assertStringContainsString('${FIELDQTY(CHANNEL,:)} > 1 || ', ExtensionsConf::getLocalNameGuard());
    }

    public function testContactsOfAPhoneAreFiltered(): void
    {
        $method = new ReflectionMethod(InternalContexts::class, 'dialContacts');
        $filter = $method->invoke(null, '${EXTEN}');

        self::assertSame(1, preg_match('/^\$\{FILTER\((.+?),\$\{PJSIP_DIAL_CONTACTS\(\$\{EXTEN\}\)\}\)\}$/', $filter, $match));
        foreach ([',', '(', ')', '"', '$', '{', '}', ' ', '|'] as $char) {
            self::assertStringNotContainsString($char, $match[1]);
        }
    }

    /**
     * @dataProvider didSources
     */
    public function testDidFromAHeaderIsNotParsed(string $source, string $variable, string $header): void
    {
        $dialplan = (new CallerIdDidProcessor('SIP-TRUNK-TEST', [
            'did_source' => $source,
            'did_custom_header' => 'X-DID',
        ]))->generateIncomingProcessingContext();

        self::assertStringContainsString("Set(newDid=\${FILTER(0-9a-zA-Z*#+,\${{$variable}})})", $dialplan);
        self::assertRawValueIsNotParsed($dialplan, $variable);
        self::assertRawValueIsNotParsed($dialplan, $header);
    }

    /**
     * @dataProvider parsers
     */
    public function testCustomHeadersAreNotParsed(string $start, string $end): void
    {
        $dialplan = (new CallerIdDidProcessor('SIP-TRUNK-TEST', [
            'did_source' => Sip::DID_SOURCE_CUSTOM,
            'did_custom_header' => 'X-DID',
            'did_parser_start' => $start,
            'did_parser_end' => $end,
            'cid_source' => Sip::CALLERID_SOURCE_CUSTOM,
            'cid_custom_header' => 'X-CID',
            'cid_parser_start' => $start,
            'cid_parser_end' => $end,
        ]))->generateIncomingProcessingContext();

        self::assertStringContainsString("\tsame => n,Set(didNum=", $dialplan);
        self::assertStringContainsString("\tsame => n,Set(fromCid=", $dialplan);
        foreach (['tmpDidHeader', 'tmpCidHeader', 'didNum'] as $variable) {
            self::assertRawValueIsNotParsed($dialplan, $variable);
        }
    }

    public static function parsers(): array
    {
        return [['', ''], ['<', ''], ['', '>'], ['<', '>']];
    }

    public static function didSources(): array
    {
        return [
            [Sip::DID_SOURCE_TO, 'toNum', 'toNum'],
            [Sip::DID_SOURCE_DIVERSION, 'divNum', 'tmpDiversion'],
            [Sip::DID_SOURCE_CUSTOM, 'didNum', 'tmpDidHeader'],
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

    /**
     * The raw value may not be a part of ExecIf(), GotoIf(), GosubIf() or $[...]. Only a quoted LEN() and a
     * quoted FILTER() are allowed there: whatever the value is, their result is digits or safe characters.
     */
    private static function assertRawValueIsNotParsed(string $dialplan, string $variable): void
    {
        $safe = '/"\$\{(?:LEN\(|FILTER\([-0-9A-Za-z*#+_.@]+,)\$\{' . $variable . '\}\)\}x?"/';
        foreach (preg_grep('/ExecIf|GotoIf|GosubIf|\$\[/', explode("\n", $dialplan)) as $line) {
            $rest = preg_replace($safe, '', $line);
            self::assertDoesNotMatchRegularExpression('/\b' . $variable . '\b(?!=)/', $rest, $line);
        }
    }
}
