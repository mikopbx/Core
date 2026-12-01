<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Employees;

use MikoPBX\Common\Library\DialplanEntityIdentity;
use MikoPBX\PBXCoreREST\Lib\Common\BaseActionHelper;
use MikoPBX\PBXCoreREST\Lib\Employees\DataStructure;
use PHPUnit\Framework\TestCase;

/**
 * The dial string of the mobile number of an employee is the value of Set() and the exten argument
 * of Goto() in extensions.conf, so the REST API rejects a value that cannot be written into a
 * dialplan line instead of storing it as sent.
 */
final class DialstringValidationTest extends TestCase
{
    /** @dataProvider dialstringCases */
    public function testDialstringValidation(string $dialstring, bool $valid): void
    {
        $rules = DataStructure::getSanitizationRules();

        $data = BaseActionHelper::sanitizeData(['mobile_dialstring' => $dialstring], $rules);

        self::assertSame($dialstring, $data['mobile_dialstring']);
        self::assertSame($valid, DataStructure::validateInputData($data) === []);
        self::assertSame($valid, DialplanEntityIdentity::isValidDialstring($dialstring));
        self::assertSame($valid ? $dialstring : null, DialplanEntityIdentity::configSafeDialstring($dialstring));
    }

    public static function dialstringCases(): array
    {
        return [
            'empty' => ['', true],
            'mobile number' => ['79164577878', true],
            'international number' => ['+74951234567', true],
            'internal number' => ['201', true],
            'feature code' => ['*72', true],
            'provider' => ['SIP/SIP-1698919803/79164577878', true],
            '255 characters' => [str_repeat('1', 255), true],
            'too long' => [str_repeat('1', 256), false],
            'line feed inside' => ["79164577878\nexten => _X!,1,NoOp(probe)", false],
            'carriage return inside' => ["791\r457", false],
            'NUL' => ["7916\x00457", false],
            'space inside' => ['+7 916 457 77 78', false],
            'comma' => ['7916,1,NoOp(probe)', false],
            'semicolon' => ['7916;1,NoOp(probe)', false],
            'quote' => ['79"x" == "x', false],
            'dollar' => ['${EXTEN}', false],
            'brackets' => ['[7916]', false],
            'parentheses' => ['7916(1)', false],
            'backslash' => ['7916\\1', false],
            'at sign' => ['sip:user@example.com', false],
        ];
    }

    public function testValueThatIsTooLongIsRejectedInsteadOfBeingCut(): void
    {
        $data = BaseActionHelper::sanitizeData(
            ['mobile_dialstring' => str_repeat('1', 256)],
            DataStructure::getSanitizationRules()
        );

        self::assertSame(256, strlen($data['mobile_dialstring']));
        self::assertContains(
            "Field 'mobile_dialstring' must match pattern " . DialplanEntityIdentity::EXTERNAL_PHONE_DIALSTRING_PATTERN,
            DataStructure::validateInputData($data)
        );
    }

    public function testSpacesAroundTheDialStringAreNotPartOfIt(): void
    {
        $padded = " 79164577878\r\n";

        $rules = DataStructure::getSanitizationRules();

        $data = BaseActionHelper::sanitizeData(['mobile_dialstring' => $padded], $rules);

        self::assertSame('79164577878', $data['mobile_dialstring']);
        self::assertSame([], DataStructure::validateInputData($data));
        self::assertSame('79164577878', DialplanEntityIdentity::configSafeDialstring($padded));
        self::assertNull(DialplanEntityIdentity::configSafeDialstring("\n79164577878,1,NoOp(x)"));
    }

    public function testStoredValuesOfOtherTypes(): void
    {
        // No dial string was always generated as an empty value
        self::assertSame('', DialplanEntityIdentity::configSafeDialstring(null));
        self::assertNull(DialplanEntityIdentity::configSafeDialstring(79164577878));
        self::assertNull(DialplanEntityIdentity::configSafeDialstring(['79164577878']));
        self::assertFalse(DialplanEntityIdentity::isValidDialstring(null));
    }

    public function testAdminCabinetChecksTheDialStringWithTheSamePattern(): void
    {
        foreach (['src', 'pbx'] as $dir) {
            $source = file_get_contents(
                dirname(__DIR__, 5) . "/sites/admin-cabinet/assets/js/$dir/Extensions/extension-modify.js"
            );
            self::assertStringContainsString(DialplanEntityIdentity::EXTERNAL_PHONE_DIALSTRING_PATTERN, $source, $dir);
        }
    }
}
