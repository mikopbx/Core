<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

declare(strict_types=1);

namespace MikoPBX\Common\Library\Auth;

use MikoPBX\Common\Models\PbxSettings;

/**
 * Generation of admin sessions (#1235).
 *
 * Every access JWT, refresh-token record and passkey session token carries the
 * generation it was issued in. A token of another generation is rejected, so
 * bump() ends every existing session at once: no Redis purge, no lock, and a
 * refresh racing the bump only re-issues tokens of the old, dead generation.
 *
 * The generation lives in SQLite and is read past the PbxSettings Redis cache, so
 * a stale cache entry cannot revive old sessions. It is not writable through the
 * general-settings API and survives the settings reset of restoreDefault. A token
 * without the claim (issued before generations existed) counts as generation 0.
 */
class AuthEpoch
{
    /** Claim name in the JWT payload and in session records */
    public const string CLAIM = 'authEpoch';

    /**
     * Current generation, read from the database, not from the settings cache.
     *
     * A read error is thrown, not turned into the default: generation 0 would
     * accept the tokens of a system before its first reset.
     */
    public static function current(): int
    {
        $record = PbxSettings::findFirstByKey(PbxSettings::AUTH_EPOCH);
        return $record === null ? 0 : (int)$record->value;
    }

    /**
     * Start a new generation: every token issued before this call stops working.
     *
     * A random id, not current + 1: two resets running at once write different
     * values, so the later write still revokes a session issued between them.
     *
     * Never throws: callers decide what a failure means. A failure after the database
     * write (cache sync) still reports false although the old sessions are already dead.
     *
     * @param string $error Set to the reason when the new value could not be saved
     * @return bool False when the new value could not be saved.
     */
    public static function bump(string &$error = ''): bool
    {
        $messages = [];
        try {
            if (PbxSettings::setValueByKey(PbxSettings::AUTH_EPOCH, (string)random_int(1, PHP_INT_MAX), $messages)) {
                return true;
            }
            $error = implode('; ', $messages) ?: 'save failed';
        } catch (\Throwable $e) {
            $error = $e->getMessage();
        }
        return false;
    }

    /**
     * Whether a token payload or session record belongs to the given generation.
     *
     * @param array<string, mixed> $data JWT payload or session record
     */
    public static function matches(array $data, int $current): bool
    {
        return ($data[self::CLAIM] ?? 0) === $current;
    }
}
