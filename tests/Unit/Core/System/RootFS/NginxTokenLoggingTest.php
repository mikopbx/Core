<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\System\RootFS;

use PHPUnit\Framework\TestCase;

/**
 * Tokens from the query string must not reach access.log, everything else must stay
 * visible to the exploit scanner jail.
 */
class NginxTokenLoggingTest extends TestCase
{
    private const string NGINX_CONF = __DIR__ . '/../../../../../src/Core/System/RootFS/etc/nginx/nginx.conf';

    /**
     * @dataProvider requestProvider
     */
    public function testRequestLine(string $request, string $expected): void
    {
        $config = (string)file_get_contents(self::NGINX_CONF);
        $this->assertStringContainsString('"$request_without_token"', $config);
        $this->assertStringNotContainsString('"$request"', $config);
        $this->assertSame(1, preg_match('/^\s*"~(\^.+\$)" "/m', $config, $match));

        $logged = preg_match('~' . $match[1] . '~', $request, $parts)
            ? $parts['request_head'] . '***' . $parts['request_tail']
            : $request;
        $this->assertSame($expected, $logged);
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function requestProvider(): array
    {
        return [
            'JWT' => [
                'GET /pbxcore/api/nchan/sub/event-bus?msg_id=-1&token=eyJh-b.eyJz_c.Si-g HTTP/1.1',
                'GET /pbxcore/api/nchan/sub/event-bus?msg_id=-1&token=*** HTTP/1.1',
            ],
            'playback token' => [
                'GET /pbxcore/api/v3/cdr:playback?token=0a1b2c&format=mp3 HTTP/1.1',
                'GET /pbxcore/api/v3/cdr:playback?token=***&format=mp3 HTTP/1.1',
            ],
            'traversal in the token' => [
                'GET /x?token=../../etc/passwd HTTP/1.1',
                'GET /x?token=../../etc/passwd HTTP/1.1',
            ],
            'traversal after the token' => [
                'GET /x?token=a/../../etc/passwd HTTP/1.1',
                'GET /x?token=***/../../etc/passwd HTTP/1.1',
            ],
            'no token' => ['GET /.env HTTP/1.1', 'GET /.env HTTP/1.1'],
        ];
    }
}
