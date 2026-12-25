<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\AsteriskManagers;

use MikoPBX\PBXCoreREST\Lib\AsteriskManagers\SaveRecordAction;
use PHPUnit\Framework\TestCase;

/**
 * Security regression: the REST asterisk-managers endpoint must reject CR/LF/NUL in
 * username and secret with HTTP 422, before any database access. Those values are
 * interpolated into the line-oriented /etc/asterisk/manager.conf, so an embedded line
 * break would let a caller inject arbitrary AMI directives or a new [section] header
 * (bypassing network filters, fail2ban ACLs and SYSTEM_MANAGERS protection).
 */
final class SaveRecordActionSecurityTest extends TestCase
{
    /**
     * @dataProvider controlCharProvider
     */
    public function testSaveRejectsControlCharsBeforeDatabaseAccess(array $data): void
    {
        $result = SaveRecordAction::main($data + ['httpMethod' => 'POST']);

        self::assertFalse($result->success);
        self::assertSame(422, $result->httpCode);
        self::assertNotEmpty($result->messages['error']);
    }

    public static function controlCharProvider(): array
    {
        $injection = "pass\ndeny=0.0.0.0/0.0.0.0\npermit=0.0.0.0/0.0.0.0\nread=all\nwrite=all";

        return [
            'secret LF injection'   => [['username' => 'ops', 'secret' => $injection]],
            'secret CRLF injection' => [['username' => 'ops', 'secret' => "pass\r\nread=all"]],
            'username LF injection'  => [['username' => "ops\nwrite=all", 'secret' => 'validSecret1']],
            'username NUL byte'      => [['username' => "ops\0admin", 'secret' => 'validSecret1']],
        ];
    }

    /**
     * A clean username/secret passes the control-character guard (it does not reject
     * legitimate input). The call may fail later for other reasons; it must NOT fail
     * with the control-character 422 message.
     */
    public function testCleanInputPassesControlCharGuard(): void
    {
        $result = SaveRecordAction::main([
            'username'   => 'legit_ops',
            'secret'     => 'S3cretPass123',
            'httpMethod' => 'POST',
        ]);

        foreach ($result->messages['error'] ?? [] as $error) {
            self::assertStringNotContainsString('must not contain line breaks or null bytes', $error);
        }
    }
}
