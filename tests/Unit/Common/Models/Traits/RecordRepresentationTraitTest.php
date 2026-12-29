<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Common\Models\Traits;

use MikoPBX\Common\Models\Traits\RecordRepresentationTrait;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;

/**
 * Object names inside HTML messages are shown as text, icons are kept.
 */
final class RecordRepresentationTraitTest extends TestCase
{
    /**
     * @dataProvider representations
     */
    public function testOnlyIconsAreKept(string $represent, string $expected): void
    {
        $record = new class {
            use RecordRepresentationTrait;
        };
        $method = new ReflectionMethod($record, 'escapeRepresent');

        self::assertSame($expected, $method->invoke($record, $represent));
    }

    public static function representations(): array
    {
        $nested = '<i class="icons"><i class="user outline icon"></i></i>';

        return [
            'number' => ["$nested Smith & Co <201>", "$nested Smith &amp; Co &lt;201&gt;"],
            'single quotes' => ["<i class='icon clock outline' ></i>09:00", "<i class='icon clock outline' ></i>09:00"],
            'iframe' => [
                '<i class="users icon"></i> <iframe srcdoc="&lt;b&gt;">',
                '<i class="users icon"></i> &lt;iframe srcdoc=&quot;&lt;b&gt;&quot;&gt;',
            ],
            'icon with a handler' => [
                '<i class="x icon" onclick="y()"></i>',
                '&lt;i class=&quot;x icon&quot; onclick=&quot;y()&quot;&gt;</i>',
            ],
        ];
    }
}
