<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Common;

use MikoPBX\PBXCoreREST\Lib\Common\TextFieldProcessor;
use PHPUnit\Framework\TestCase;

/**
 * Dangerous tags are removed even when they are not closed.
 */
final class TextFieldProcessorTest extends TestCase
{
    /**
     * @dataProvider unclosedTags
     */
    public function testUnclosedTagIsRemoved(string $value): void
    {
        self::assertDoesNotMatchRegularExpression(
            '/<\/?(script|iframe|object|embed|applet|meta|link|style)\b/i',
            TextFieldProcessor::sanitizeForStorage($value)
        );
    }

    public static function unclosedTags(): array
    {
        return [
            'srcdoc' => ['<iframe srcdoc="&lt;script&gt;x()&lt;/script&gt;">'],
            'mixed case and slash' => ['<IfRaMe/srcdoc=x>'],
            'unterminated' => ['Sales <iframe srcdoc=x '],
            'nested' => ['<ifr<iframe>ame srcdoc=x>'],
            'script' => ['<script src=//host/x.js>'],
            'embed' => ['<embed src=//host/x>'],
            'closing tag' => ['</style>'],
        ];
    }

    /**
     * @dataProvider plainTexts
     */
    public function testPlainTextIsKept(string $value): void
    {
        self::assertSame($value, TextFieldProcessor::sanitizeForStorage($value));
    }

    public static function plainTexts(): array
    {
        return [
            ['Sales & Support <2001>'],
            ['a < b > c'],
            ['Style "Metal" links'],
            ['Отдел продаж'],
            ['<link-1> x'],
            ['<style-guide> dept'],
        ];
    }
}
