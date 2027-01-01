<?php

declare(strict_types=1);

namespace Tests\Unit\AdminCabinet;

use MikoPBX\AdminCabinet\Providers\VoltProvider;
use Phalcon\Config\Config;
use Phalcon\Di\Di;
use Phalcon\Mvc\View;
use Phalcon\Mvc\View\Engine\Volt;
use PHPUnit\Framework\TestCase;

/**
 * Core#1549: a compiled template must replace the old file, not be written into it.
 */
final class VoltProviderAtomicCompileTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        $this->dir = sys_get_temp_dir() . '/volt-' . bin2hex(random_bytes(8));
        mkdir($this->dir . '/cache', 0755, true);
        file_put_contents($this->dir . '/page.volt', 'Hello {{ name }}');
    }

    protected function tearDown(): void
    {
        array_map('unlink', glob($this->dir . '/cache/*') ?: []);
        rmdir($this->dir . '/cache');
        array_map('unlink', glob($this->dir . '/*.volt') ?: []);
        rmdir($this->dir);
    }

    public function testCompiledTemplateReplacesTheOldFile(): void
    {
        $compiler = $this->createEngine()->getCompiler();
        $compiler->compile($this->dir . '/page.volt');
        $target = $compiler->getCompiledTemplatePath();
        self::assertSame($this->dir . '/cache', dirname($target));

        // A reader that opened the old file must keep seeing it in full
        file_put_contents($target, 'old content');
        touch($target, time() - 60);
        $reader = fopen($target, 'rb');

        $compiler->compile($this->dir . '/page.volt');

        self::assertSame('old content', stream_get_contents($reader));
        fclose($reader);
        self::assertSame('Hello <?= $name ?>', file_get_contents($target));
        self::assertSame([$target], glob($this->dir . '/cache/*'));
    }

    public function testEngineRendersThroughTheProvider(): void
    {
        $engine = $this->createEngine();

        ob_start();
        $engine->render($this->dir . '/page.volt', ['name' => 'PBX']);
        self::assertSame('Hello PBX', ob_get_clean());
        self::assertSame($engine->getCompiler(), $engine->getCompiler());
        self::assertSame($engine->getDI(), $engine->getCompiler()->getDI());
    }

    /**
     * @dataProvider cacheNameLengths
     */
    public function testRendersWithLongCacheFileName(int $length): void
    {
        // Volt flattens the whole template path into the cache file name
        $flattened = str_replace('/', '%%', $this->dir . '/') . '.volt.php';
        $template = $this->dir . '/' . str_repeat('a', $length - strlen($flattened)) . '.volt';
        file_put_contents($template, 'Hello {{ name }}');
        $engine = $this->createEngine();

        ob_start();
        $engine->render($template, ['name' => 'PBX']);
        self::assertSame('Hello PBX', ob_get_clean());

        $cached = glob($this->dir . '/cache/*');
        self::assertCount(1, $cached);
        self::assertSame($length, strlen(basename($cached[0])));
    }

    public static function cacheNameLengths(): array
    {
        return [[234], [235], [236], [255]];
    }

    private function createEngine(): Volt
    {
        $di = new Di();
        $di->setShared('view', new View());
        $di->setShared('config', new Config([
            'adminApplication' => ['voltCacheDir' => $this->dir . '/cache', 'debugMode' => false],
        ]));
        $di->register(new VoltProvider());
        return $di->getShared(VoltProvider::SERVICE_NAME);
    }
}
