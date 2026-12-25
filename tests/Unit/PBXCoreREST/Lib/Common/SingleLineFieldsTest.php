<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Common;

use MikoPBX\Core\Asterisk\Configs\AriConf;
use MikoPBX\PBXCoreREST\Lib\AsteriskRestUsers\DataStructure as AriUsers;
use MikoPBX\PBXCoreREST\Lib\Employees\DataStructure as Employees;
use MikoPBX\PBXCoreREST\Lib\GeneralSettings\SaveSettingsAction;
use MikoPBX\PBXCoreREST\Lib\MailSettings\DataStructure as MailSettings;
use PHPUnit\Framework\TestCase;

/**
 * Values written into Asterisk config files are rejected by the API if they hold a line break or ";".
 */
final class SingleLineFieldsTest extends TestCase
{
    private const array UNSAFE = ["value\nx=1", "value\rx=1", 'value;x'];

    public function testAriUser(): void
    {
        foreach (self::UNSAFE as $value) {
            self::assertCount(1, AriUsers::validateInputData(['username' => $value]));
            self::assertCount(1, AriUsers::validateInputData(['password' => $value]));
        }
        self::assertSame([], AriUsers::validateInputData(['username' => 'crm (1)', 'password' => 'S3c#ret[1]']));
    }

    public function testEmployeeSecret(): void
    {
        foreach (self::UNSAFE as $value) {
            self::assertCount(1, Employees::validateInputData(['sip_secret' => $value]));
        }
        self::assertSame([], Employees::validateInputData(['sip_secret' => 'S3c#ret[1]']));
    }

    public function testMailUsername(): void
    {
        foreach (self::UNSAFE as $value) {
            self::assertFalse(MailSettings::validateEmailFields(['MailSMTPUsername' => $value])['valid']);
        }
        self::assertTrue(MailSettings::validateEmailFields(['MailSMTPUsername' => 'DOMAIN\user'])['valid']);
    }

    /**
     * @dataProvider generalSettings
     */
    public function testGeneralSettings(string $key, string $safeValue): void
    {
        $validate = new \ReflectionMethod(SaveSettingsAction::class, 'validateSettingsSchema');

        foreach (["1\nx", '1;x'] as $value) {
            self::assertNotEmpty($validate->invoke(null, [$key => $value]));
        }
        self::assertSame([], $validate->invoke(null, [$key => $safeValue]));
    }

    public static function generalSettings(): array
    {
        return [
            'in schema: STUN'      => ['RTPStunServer', 'stun.example.com:3478'],
            'in schema: transfer'  => ['PBXFeatureBlindTransfer', '**'],
            'in schema: origins'   => ['ARIAllowedOrigins', 'http://a:3000, https://b'],
            'out of schema: realm' => ['SIPRealm', 'pbx.example.com'],
            'out of schema: mail'  => ['MailSMTPUsername', 'box@example.com'],
        ];
    }

    public function testAriConfigSection(): void
    {
        $section = new \ReflectionMethod(AriConf::class, 'generateUserSection');

        self::assertNull($section->invoke(null, 'admin](+)', 'x'));
        self::assertNull($section->invoke(null, "admin\nx", 'x'));
        self::assertSame(
            "[crm]\ntype = user\npassword = pass\npassword_format = plain\n",
            $section->invoke(null, 'crm', "pass\n[evil]")
        );
    }
}
