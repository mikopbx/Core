<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\IncomingRoutes;

use MikoPBX\Common\Library\DialplanEntityIdentity;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use MikoPBX\PBXCoreREST\Lib\IncomingRoutes\DataStructure;
use PHPUnit\Framework\TestCase;

/**
 * The number (DID) of an incoming route is an exten line of extensions.conf, so the REST API
 * rejects a value that is not a DID or a pattern instead of altering it.
 */
final class NumberValidationTest extends TestCase
{
    /** @dataProvider numberCases */
    public function testNumberValidation(string $number, bool $valid): void
    {
        $data = BaseActionHelper::sanitizeData(['number' => $number], DataStructure::getSanitizationRules());

        self::assertSame($number, $data['number']);
        self::assertSame($valid, DataStructure::validateInputData($data) === []);
        self::assertSame($valid ? $number : null, DialplanEntityIdentity::configSafeRouteNumber($number));
    }

    public static function numberCases(): array
    {
        return [
            'default route' => ['', true],
            'zero' => ['0', true],
            'international DID' => ['+74951234567', true],
            'login' => ['trunk_01.example', true],
            'Asterisk pattern' => ['_[2-5]XX!', true],
            'pattern with a class' => ['_495[1-3]', true],
            'legacy pattern' => ['X!', true],
            'unclosed class' => ['_495[1-3', false],
            'bracket only' => ['[', false],
            'closing bracket first' => ['12]3[', false],
            'empty class' => ['_[]', false],
            'comma' => ['123,456', false],
            'semicolon' => ['123;456', false],
            'line feed' => ["123\n456", false],
            'carriage return' => ["123\r456", false],
            'NUL' => ["123\x00456", false],
            '50 characters of classes' => [str_repeat('[2-5]', 10), true],
            'too long' => [str_repeat('1', 51), false],
            'too long in classes' => [str_repeat('[2-5]', 11), false],
        ];
    }

    public function testSpacesAroundTheNumberAreNotPartOfIt(): void
    {
        // Rows saved by the admin cabinet before the REST API were stored as typed
        $padded = ' 4951234567 ';

        $data = BaseActionHelper::sanitizeData(['number' => $padded], DataStructure::getSanitizationRules());

        self::assertSame('4951234567', $data['number']);
        self::assertSame([], DataStructure::validateInputData($data));
        self::assertSame('4951234567', DialplanEntityIdentity::configSafeRouteNumber($padded));
        self::assertNull(DialplanEntityIdentity::configSafeRouteNumber(" 4951234567\n,1,NoOp(x) "));
        self::assertSame('', DialplanEntityIdentity::configSafeRouteNumber(null));
        self::assertNull(DialplanEntityIdentity::configSafeRouteNumber(['4951234567']));
    }

    public function testAdminCabinetChecksTheNumberWithTheSamePattern(): void
    {
        // The JS string literal escapes the brackets
        $escaped = str_replace(['\[', '\]'], ['\\\\[', '\\\\]'], DialplanEntityIdentity::INCOMING_ROUTE_NUMBER_PATTERN);

        foreach (['src', 'pbx'] as $dir) {
            $source = file_get_contents(
                dirname(__DIR__, 5) . "/sites/admin-cabinet/assets/js/$dir/IncomingRoutes/incoming-route-modify.js"
            );
            self::assertStringContainsString($escaped, $source, $dir);
        }
    }
}
