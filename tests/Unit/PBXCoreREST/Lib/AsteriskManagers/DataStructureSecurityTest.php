<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\AsteriskManagers;

use MikoPBX\PBXCoreREST\Lib\AsteriskManagers\DataStructure;
use PHPUnit\Framework\TestCase;

/**
 * SaveRecordAction answers 422 to every error of DataStructure::validateInputData(). The username
 * and the secret are written into manager.conf, so the schema must reject values that could add
 * a directive or a [section] there.
 */
final class DataStructureSecurityTest extends TestCase
{
    /**
     * @dataProvider unsafeInput
     */
    public function testUnsafeInputIsRejected(string $field, string $value): void
    {
        $errors = DataStructure::validateInputData([$field => $value]);

        self::assertCount(1, $errors);
        self::assertStringContainsString("'{$field}'", $errors[0]);
    }

    public static function unsafeInput(): array
    {
        return [
            'secret LF'               => ['secret', "pass\nwrite=all"],
            'secret CRLF'             => ['secret', "pass\r\nread=all"],
            'secret comment'          => ['secret', 'pass;--'],
            'secret NUL'              => ['secret', "pass\0x"],
            'username LF'             => ['username', "ops\nwrite=all"],
            'username section append' => ['username', 'admin](+)'],
            'username comment'        => ['username', 'ops;--'],
        ];
    }

    public function testSafeInputIsAccepted(): void
    {
        self::assertSame([], DataStructure::validateInputData([
            'username' => 'Оператор 1 (CRM)',
            'secret'   => 'S3cret\;Pass[123]',
        ]));
    }

    /**
     * The sanitizer must pass an unsafe username on to the validation, not replace it by its digits.
     */
    public function testUsernamePatternIsNotASanitizationRule(): void
    {
        self::assertStringNotContainsString(
            'regex:',
            json_encode(DataStructure::getSanitizationRules()['username'], JSON_THROW_ON_ERROR)
        );
    }
}
