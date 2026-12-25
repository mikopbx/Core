<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Core\Asterisk\Configs\AsteriskConfigClass;
use MikoPBX\Core\System\Util;
use PHPUnit\Framework\TestCase;

/**
 * A stored value must not add a line or a comment to an Asterisk config file.
 */
final class ConfigValueTest extends TestCase
{
    /**
     * @dataProvider values
     */
    public function testFirstLine(string $value, string $expected): void
    {
        self::assertSame($expected, AsteriskConfigClass::firstLine($value));
    }

    public static function values(): array
    {
        return [
            'plain'             => ['S3cret"$#=[]', 'S3cret"$#=[]'],
            'empty'             => ['', ''],
            'LF'                => ["a\nb", 'a'],
            'CRLF'              => ["a\r\nb", 'a'],
            'NUL'               => ["a\0b", 'a'],
            'leading LF'        => ["\na", ''],
            'comment'           => ['a;b', 'a'],
            'block comment'     => ['a;--', 'a'],
            'leading comment'   => [';--a', ''],
            'escaped semicolon' => ['a\;b', 'a\;b'],
            'escaped, then not' => ['a\;b;--c', 'a\;b'],
        ];
    }

    public function testManualAttributesLoseCommentsOnly(): void
    {
        $attributes = "; note\n[endpoint] ; note\nsend_pai=yes;--\n;trust_id_inbound=yes\n"
            . "outbound_proxy=sip:10.0.0.1\\;lr\n[aor]\nqualify_frequency=30 ; note";

        self::assertSame(
            [
                'endpoint' => ['send_pai' => 'yes', 'outbound_proxy' => 'sip:10.0.0.1\;lr'],
                'aor'      => ['qualify_frequency' => '30'],
            ],
            array_filter(Util::parseIniSettings($attributes))
        );
    }
}
