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
        $this->assertStringContainsString('"$request_logged"', $config);
        $this->assertStringNotContainsString('"$request"', $config);

        $logged = $this->applyMap($config, '$request', '$request_without_token', $request);
        $logged = $this->applyMap($config, '$request_without_token', '$request_logged', $logged);
        $this->assertSame($expected, $logged);
    }

    /**
     * Applies an nginx map block: the first matching regex wins, otherwise the source is kept.
     */
    private function applyMap(string $config, string $source, string $target, string $value): string
    {
        $header = preg_quote("map $source $target {", '/');
        $this->assertSame(1, preg_match('/' . $header . '(.*?)\n    }/s', $config, $block));
        $this->assertGreaterThan(0, preg_match_all('/^\s*"~(\*?)(.+?)" (.+);$/m', $block[1], $rules, PREG_SET_ORDER));

        foreach ($rules as [, $caseless, $pattern, $result]) {
            if (!preg_match('~' . $pattern . '~' . ($caseless === '*' ? 'i' : ''), $value, $parts)) {
                continue;
            }
            if ($result === $source) {
                return $value;
            }
            return (string)preg_replace_callback(
                '/\$\{(\w+)}/',
                static fn(array $name): string => $parts[$name[1]],
                trim($result, '"')
            );
        }
        return $value;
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
            'encoded traversal in the token' => [
                'GET /x?token=%2e%2E/etc/passwd HTTP/1.1',
                'GET /x?token=%2e%2E/etc/passwd HTTP/1.1',
            ],
            'traversal after the token' => [
                'GET /x?token=a&f=../../etc/passwd HTTP/1.1',
                'GET /x?token=***&f=../../etc/passwd HTTP/1.1',
            ],
            'capitalized name' => [
                'GET /x?Token=eyJh.eyJz.Si HTTP/1.1',
                'GET /x?Token=*** HTTP/1.1',
            ],
            'base64 padding and escapes' => [
                'GET /x?token=ab+c/d%3D== HTTP/1.1',
                'GET /x?token=*** HTTP/1.1',
            ],
            'download link' => [
                'GET /pbxcore/files/cache/AbC123/employees.csv HTTP/1.1',
                'GET /pbxcore/files/cache/***/employees.csv HTTP/1.1',
            ],
            'no token' => ['GET /.env HTTP/1.1', 'GET /.env HTTP/1.1'],
        ];
    }
}
