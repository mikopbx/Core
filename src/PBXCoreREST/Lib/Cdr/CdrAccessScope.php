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

namespace MikoPBX\PBXCoreREST\Lib\Cdr;

use MikoPBX\Common\Providers\AclProvider;
use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Modules\Config\CDRConfigInterface;
use Throwable;

/**
 * The part of the CDR a REST session is allowed to access.
 *
 * Modules (e.g. ModuleUsersUI) restrict it through the applyACLFiltersToCDRQuery hook.
 * Every REST action which reads or deletes cdr_general rows must apply the scope.
 *
 * For a role other than administrators the scope is fail-closed: if the filters
 * cannot be applied reliably, the session sees nothing.
 *
 * @package MikoPBX\PBXCoreREST\Lib\Cdr
 */
class CdrAccessScope
{
    private const string NOTHING = '1=0';

    /**
     * @param string               $conditions PHQL conditions of the module filters, empty - no restriction
     * @param array<string, mixed> $bind       Bind values of the conditions
     */
    private function __construct(
        private readonly string $conditions,
        private readonly array $bind
    ) {
    }

    /**
     * Collects the module filters for the session.
     *
     * @param array<string, mixed> $sessionContext REST session context (role, user_name)
     */
    public static function fromSession(array $sessionContext): self
    {
        $role = $sessionContext['role'] ?? null;
        // Localhost and API keys carry no role
        $failClosed = $role !== null && $role !== AclProvider::ROLE_ADMINS;

        if ($failClosed && PBXConfModulesProvider::getFailedModules() !== []) {
            return self::deny('some modules failed to load');
        }

        $parameters = ['conditions' => '', 'bind' => []];
        try {
            PBXConfModulesProvider::hookModulesMethod(
                CDRConfigInterface::APPLY_ACL_FILTERS_TO_CDR_QUERY,
                [&$parameters, $sessionContext],
                $failClosed
            );
        } catch (Throwable $e) {
            return self::deny('a module filter failed: ' . $e->getMessage());
        }

        if ($failClosed && array_diff(array_keys($parameters), ['conditions', 'bind']) !== []) {
            return self::deny('a module filter returned unsupported query parameters');
        }

        return new self((string)($parameters['conditions'] ?? ''), (array)($parameters['bind'] ?? []));
    }

    /**
     * True if the session may access only a part of the records.
     */
    public function isRestricted(): bool
    {
        return $this->conditions !== '';
    }

    /**
     * Adds the restriction to Phalcon query parameters.
     *
     * @param array<string, mixed> $parameters find()/count() parameters with optional conditions and bind
     * @return array<string, mixed>
     */
    public function applyTo(array $parameters): array
    {
        if (!$this->isRestricted()) {
            return $parameters;
        }

        $bind = (array)($parameters['bind'] ?? []);
        // A shared placeholder name would let a request value replace the filter value
        if (array_intersect_key($this->bind, $bind) !== []) {
            return self::deny('a module filter reuses a placeholder of the query')->applyTo($parameters);
        }

        // Parentheses keep an OR of one part from widening the other one
        $conditions = (string)($parameters['conditions'] ?? '');
        $parameters['conditions'] = $conditions === ''
            ? "({$this->conditions})"
            : "({$this->conditions}) AND ({$conditions})";

        $bind += $this->bind;
        if ($bind !== []) {
            $parameters['bind'] = $bind;
        }

        return $parameters;
    }

    private static function deny(string $reason): self
    {
        SystemMessages::sysLogMsg(self::class, "CDR access denied: {$reason}", LOG_WARNING);
        return new self(self::NOTHING, []);
    }
}
