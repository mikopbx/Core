<?php

namespace MikoPBX\Modules\Cache;

use MikoPBX\Common\Models\PbxExtensionModules;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use Phalcon\Cache\Adapter\Redis;
use Phalcon\Di\Injectable;

/**
 * Manages caching of modules state to determine when worker restart is needed
 */
class ModulesStateCache extends Injectable
{
    private const string CACHE_KEY = 'modules:state:hash';

    // Long-lived baseline. This is only an optimisation to avoid a spurious
    // one-off worker refresh: when the key is absent at runtime,
    // ReloadModuleStateAction can no longer prove the module set is unchanged
    // and refreshes the workers to be safe. A short TTL made that "unknown"
    // state (and the extra restart) a daily occurrence, so keep the baseline
    // for a month; it is rewritten on every real module-state change anyway.
    private const int CACHE_TTL = 2592000; // 30 days

    private Redis $cache;

    public function __construct()
    {
        $this->cache = $this->di->get(ManagedCacheProvider::SERVICE_NAME);
    }

    /**
     * Snapshot of every installed module's state, keyed by uniqid and sorted by it.
     *
     * The per-module map is kept alongside the aggregate hash because the hash alone
     * cannot answer "did THIS module change?": it is recomputed from the live DB, so a
     * disable/enable pair that commits within one reload window collapses back to the
     * original hash and both edges become invisible. Comparing an event's own payload
     * against the per-module baseline recovers those edges.
     *
     * Each row holds the keys uniqid, version, disabled and developer, in that order.
     *
     * Values are kept exactly as the model yields them, including NULLs: modules
     * installed without a version/developer (ModuleGetSsl, ModulePhoneBook, …) have
     * NULL columns, and json_encode writes those as `null`. Casting them to string
     * would change the digest and make every upgraded system look like it had a
     * module-state change.
     *
     * @return array<string, array<string, string|null>>
     */
    public function calculateCurrentModuleStates(): array
    {
        $stateData = [];

        foreach (PbxExtensionModules::find() as $module) {
            $stateData[] = [
                'uniqid' => $module->uniqid,
                'version' => $module->version,
                'disabled' => $module->disabled,
                'developer' => $module->developer,
            ];
        }

        // Sort by uniqid to ensure consistent hash
        usort($stateData, static function ($a, $b) {
            return strcmp($a['uniqid'], $b['uniqid']);
        });

        $states = [];
        foreach ($stateData as $row) {
            $states[(string)$row['uniqid']] = $row;
        }

        return $states;
    }

    /**
     * Aggregate hash of a module-state snapshot.
     *
     * Kept byte-identical to the historical calculation (sorted list of rows, same
     * key order) so upgrading to the structured baseline does not look like a state
     * change and does not trigger a one-off worker restart.
     *
     * @param array<string, array<string, string|null>> $states
     * @return string
     */
    public function hashOfModuleStates(array $states): string
    {
        return md5(json_encode(array_values($states)));
    }

    /**
     * Calculate current modules state hash
     *
     * @return string
     */
    public function calculateCurrentStateHash(): string
    {
        return $this->hashOfModuleStates($this->calculateCurrentModuleStates());
    }

    /**
     * Get cached modules state hash
     *
     * @return string|null
     */
    public function getCachedStateHash(): ?string
    {
        $cached = $this->cache->get(self::CACHE_KEY);
        if (is_array($cached)) {
            return $cached['hash'] ?? null;
        }

        // Baseline written before the per-module map existed: a bare hash string.
        return is_string($cached) ? $cached : null;
    }

    /**
     * Per-module baseline the cached hash was computed from.
     *
     * Returns null when there is no usable map — either no baseline at all, or one
     * written by an older version as a bare hash. Callers must then fall back to the
     * aggregate-hash comparison only, and must NOT read null as "no modules".
     *
     * @return array<string, array<string, string|null>>|null
     */
    public function getCachedModuleStates(): ?array
    {
        $cached = $this->cache->get(self::CACHE_KEY);
        if (!is_array($cached) || !isset($cached['modules']) || !is_array($cached['modules'])) {
            return null;
        }

        return $cached['modules'];
    }

    /**
     * Update cached state with current state
     *
     * @return void
     */
    public function updateCachedState(): void
    {
        $states = $this->calculateCurrentModuleStates();
        $this->cache->set(
            self::CACHE_KEY,
            ['hash' => $this->hashOfModuleStates($states), 'modules' => $states],
            self::CACHE_TTL
        );
    }
}
