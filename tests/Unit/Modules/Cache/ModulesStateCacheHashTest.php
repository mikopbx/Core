<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Modules\Cache;

use MikoPBX\Modules\Cache\ModulesStateCache;
use PHPUnit\Framework\TestCase;
use ReflectionClass;

/**
 * The baseline grew from a bare md5 into a hash plus a per-module map. The hash must
 * stay byte-identical to the old calculation: a different digest would look like a
 * module-state change on every upgraded system and restart the module-aware workers
 * once for nothing.
 */
final class ModulesStateCacheHashTest extends TestCase
{
    public function testHashMatchesTheHistoricalCalculation(): void
    {
        $rows = [
            $this->row('ModuleZulu', '2.0', '1', 'MIKO'),
            $this->row('ModuleAlpha', '1.0', '0', 'MIKO'),
        ];

        // Historical algorithm: unsorted list of rows, usort by uniqid, md5 of JSON.
        $legacy = $rows;
        usort($legacy, static function ($a, $b) {
            return strcmp($a['uniqid'], $b['uniqid']);
        });
        $expected = md5(json_encode($legacy));

        $sorted = [];
        foreach ($legacy as $row) {
            $sorted[$row['uniqid']] = $row;
        }

        self::assertSame($expected, $this->cache()->hashOfModuleStates($sorted));
    }

    public function testNullColumnsStayNullSoTheDigestDoesNotDrift(): void
    {
        // Modules installed without a version/developer (ModuleGetSsl,
        // ModulePhoneBook, ModuleConnectorFMC, ModuleNotifier on a real PBX) have
        // NULL columns. json_encode writes them as null; casting to string would
        // write "" and change the digest, so every upgraded system would see a
        // phantom module-state change and restart the module-aware workers.
        $rows = [
            [
                'uniqid' => 'ModuleGetSsl',
                'version' => null,
                'disabled' => '0',
                'developer' => null,
            ],
            [
                'uniqid' => 'ModuleZulu',
                'version' => '2.0',
                'disabled' => '1',
                'developer' => 'MIKO',
            ],
        ];

        $legacy = $rows;
        usort($legacy, static function ($a, $b) {
            return strcmp($a['uniqid'], $b['uniqid']);
        });
        $expected = md5(json_encode($legacy));

        $sorted = [];
        foreach ($legacy as $row) {
            $sorted[$row['uniqid']] = $row;
        }

        $cache = $this->cache();
        self::assertSame($expected, $cache->hashOfModuleStates($sorted));
        self::assertNotSame(
            $cache->hashOfModuleStates($sorted),
            $cache->hashOfModuleStates([
                'ModuleGetSsl' => [
                    'uniqid' => 'ModuleGetSsl',
                    'version' => '',
                    'disabled' => '0',
                    'developer' => '',
                ],
                'ModuleZulu' => $sorted['ModuleZulu'],
            ]),
            'null and empty string must not collapse to the same digest'
        );
    }

    public function testHashCoversEveryStateField(): void
    {
        $base = ['ModuleAlpha' => $this->row('ModuleAlpha', '1.0', '0', 'MIKO')];

        $changedDisabled = ['ModuleAlpha' => $this->row('ModuleAlpha', '1.0', '1', 'MIKO')];
        $changedVersion = ['ModuleAlpha' => $this->row('ModuleAlpha', '1.1', '0', 'MIKO')];
        $changedDeveloper = ['ModuleAlpha' => $this->row('ModuleAlpha', '1.0', '0', 'OTHER')];

        $cache = $this->cache();
        $baseHash = $cache->hashOfModuleStates($base);

        self::assertNotSame($baseHash, $cache->hashOfModuleStates($changedDisabled));
        self::assertNotSame($baseHash, $cache->hashOfModuleStates($changedVersion));
        self::assertNotSame($baseHash, $cache->hashOfModuleStates($changedDeveloper));
    }

    public function testEmptyModuleSetHashesToTheEmptyList(): void
    {
        self::assertSame(md5(json_encode([])), $this->cache()->hashOfModuleStates([]));
    }

    private function cache(): ModulesStateCache
    {
        // No DI: the hash helpers are pure, so skip the constructor that resolves
        // the managed cache service.
        return (new ReflectionClass(ModulesStateCache::class))->newInstanceWithoutConstructor();
    }

    /**
     * @return array{uniqid: string, version: string, disabled: string, developer: string}
     */
    private function row(string $uniqid, string $version, string $disabled, string $developer): array
    {
        return [
            'uniqid' => $uniqid,
            'version' => $version,
            'disabled' => $disabled,
            'developer' => $developer,
        ];
    }
}
