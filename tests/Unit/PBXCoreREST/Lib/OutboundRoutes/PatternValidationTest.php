<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\OutboundRoutes;

use MikoPBX\Common\Library\DialplanEntityIdentity;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use MikoPBX\PBXCoreREST\Lib\OutboundRoutes\DataStructure;
use PHPUnit\Framework\TestCase;

/**
 * The "begins with" pattern of an outbound route is pasted into a quoted REGEX() argument of
 * extensions.conf and the prepend into a Set() argument, so the REST API rejects a value that
 * could end them, start a substitution or another line instead of storing it.
 */
final class PatternValidationTest extends TestCase
{
    /** @dataProvider beginsWithCases */
    public function testBeginsWithValidation(string $beginsWith, bool $valid): void
    {
        $data = BaseActionHelper::sanitizeData(
            ['numberbeginswith' => $beginsWith],
            DataStructure::getSanitizationRules()
        );

        self::assertSame($beginsWith, $data['numberbeginswith']);
        self::assertSame($valid, DataStructure::validateInputData($data) === []);
        self::assertSame($valid, DialplanEntityIdentity::isConfigSafeOutboundRoute('SIP-TRUNK-1A2B3C4D', $beginsWith));
    }

    public static function beginsWithCases(): array
    {
        return [
            'any number' => ['', true],
            'zero' => ['0', true],
            'international prefix' => ['+7', true],
            'star code' => ['*72', true],
            'alternatives' => ['(8|7)', true],
            'class and quantifier' => ['[2-9]{2}', true],
            'all allowed characters' => ['0123456789#+*()[]{}|-', true],
            '64 characters' => [str_repeat('1', 64), true],
            'too long' => [str_repeat('1', 65), false],
            'reported payload' => ["1\" \${EXTEN})}\"==\"1\"]?AGI(/bin/sh,-c,id):NoOp())\n;", false],
            'short quote escape' => ['1")}"=="1"]?System(id))', false],
            'quote' => ['1"', false],
            'substitution' => ['${SHELL(id)}', false],
            'expression' => ['$[1]', false],
            'comma' => ['1,2', false],
            'semicolon' => ['1;2', false],
            'letters' => ['abc', false],
            'space' => ['1 2', false],
            'backslash' => ['\\d', false],
            'line feed' => ["8\n9", false],
            'carriage return' => ["8\r9", false],
            'NUL' => ["8\x009", false],
        ];
    }

    /** @dataProvider prependCases */
    public function testPrependValidation(string $prepend, bool $valid): void
    {
        $data = BaseActionHelper::sanitizeData(['prepend' => $prepend], DataStructure::getSanitizationRules());

        self::assertSame($prepend, $data['prepend']);
        self::assertSame($valid, DataStructure::validateInputData($data) === []);
    }

    public static function prependCases(): array
    {
        return [
            'nothing' => ['', true],
            'digits' => ['8', true],
            'all allowed characters' => ['+0123456789*#', true],
            '20 characters' => [str_repeat('9', 20), true],
            'too long' => [str_repeat('9', 21), false],
            'closing parenthesis' => ['8)', false],
            'substitution' => ['${SHELL(id)}', false],
            'line feed' => ["8)\nsame => n,NoOp(x", false],
            'comma' => ['8,1', false],
            'letters' => ['abc', false],
        ];
    }

    public function testStoredValuesWithoutProviderOrPatternAreSafe(): void
    {
        self::assertTrue(DialplanEntityIdentity::isConfigSafeOutboundRoute(null, null));
        self::assertTrue(DialplanEntityIdentity::isConfigSafeOutboundRoute('', ''));
        self::assertFalse(DialplanEntityIdentity::isConfigSafeOutboundRoute('SIP-1', ['8']));
        self::assertFalse(DialplanEntityIdentity::isConfigSafeOutboundRoute(['SIP-1'], '8'));
    }

    /** @dataProvider storedProviderCases */
    public function testStoredProvider(string $providerId, bool $safe): void
    {
        self::assertSame($safe, DialplanEntityIdentity::isConfigSafeOutboundRoute($providerId, '8'));
    }

    public static function storedProviderCases(): array
    {
        return [
            'SIP trunk' => ['SIP-TRUNK-1A2B3C4D', true],
            'legacy SIP' => ['SIP-1683372701', true],
            'IAX' => ['IAX-1A2B3C4D', true],
            'line break' => ["SIP-1\n[outgoing]", false],
            'comma' => ['SIP-1,s,1', false],
            'parenthesis' => ['SIP-1)', false],
            'substitution' => ['SIP-${EXTEN}', false],
        ];
    }

    /** @dataProvider storedPrependCases */
    public function testStoredPrependKeepsWhatTheDialplanFilterKeeps(mixed $prepend, string $generated): void
    {
        self::assertSame($generated, DialplanEntityIdentity::configSafePrepend($prepend));
    }

    public static function storedPrependCases(): array
    {
        return [
            'nothing' => ['', ''],
            'null' => [null, ''],
            'digits' => ['810', '810'],
            'integer' => [8, '8'],
            'all allowed characters' => ['+0123456789*#', '+0123456789*#'],
            'dial pause the admin cabinet once accepted' => ['9w', '9'],
            'spaces' => [' 8 ', '8'],
            'line break' => ["8)\nsame => n,NoOp(x", '8'],
            'substitution' => ['${SHELL(id)}', ''],
            'array' => [['8'], ''],
        ];
    }

    /**
     * A value the current admin cabinet form accepts must not be rejected by the API or the generator.
     *
     * @dataProvider adminCabinetCases
     */
    public function testAdminCabinetFormValuesAreAccepted(string $beginsWith, string $prepend): void
    {
        $formBeginsWith = '/^(|[0-9#+\*()\[\-\]\{\}|]{1,64})$/D';
        $formPrepend = '/^[0-9#*+]{0,20}$/D';
        self::assertSame(1, preg_match($formBeginsWith, $beginsWith));
        self::assertSame(1, preg_match($formPrepend, $prepend));

        $data = BaseActionHelper::sanitizeData(
            ['numberbeginswith' => $beginsWith, 'prepend' => $prepend],
            DataStructure::getSanitizationRules()
        );
        self::assertSame([], DataStructure::validateInputData($data));
        self::assertTrue(DialplanEntityIdentity::isConfigSafeOutboundRoute('SIP-TRUNK-1A2B3C4D', $beginsWith));
        self::assertSame($prepend, DialplanEntityIdentity::configSafePrepend($prepend));
    }
    public static function adminCabinetCases(): array
    {
        return [
            'empty' => ['', ''],
            'city' => ['8495', '9'],
            'mobile' => ['(8|7)9', '+7'],
            'pattern' => ['[2-9]{2}', '*#'],
        ];
    }

    public function testAdminCabinetFormUsesTheSameCharacterSets(): void
    {
        $source = file_get_contents(
            dirname(__DIR__, 5) . '/sites/admin-cabinet/assets/js/src/OutboundRoutes/outbound-route-modify.js'
        );

        self::assertStringContainsString("value: '/^(|[0-9#+\\\\*()\\\\[\\\\-\\\\]\\\\{\\\\}|]{1,64})$/'", $source);
        self::assertStringContainsString("value: '/^[0-9#*+]{0,20}$/'", $source);
    }
}
