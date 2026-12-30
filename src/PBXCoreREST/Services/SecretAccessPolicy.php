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

namespace MikoPBX\PBXCoreREST\Services;

use MikoPBX\PBXCoreREST\Lib\AsteriskManagersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\AsteriskRestUsersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\EmployeesManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\ProvidersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\SIPStackProcessor;
use MikoPBX\PBXCoreREST\Lib\SysLogsManagementProcessor;

/**
 * Who may read stored credentials through the REST API with a restricted API key
 * (GHSA-xf6q-cf9m-2mcc).
 *
 * A key with full_permissions=0 sees a credential only when it holds `write` on the
 * resource that OWNS that credential: such a key can overwrite the credential anyway.
 * `read` never reveals it, and neither does `write` on a resource that merely serves it
 * (`/sip`, `/providers` only expose status/diagnostic writes).
 *
 * Two enforcement points share this map:
 * - ApiKeyPermissionChecker denies the custom methods in SENSITIVE_METHODS;
 * - WorkerApiCommands removes the fields in SECRET_FIELDS from every response
 *   of a restricted key (the controller puts the key's grants into the envelope).
 *
 * The syslog read actions enforce mayReadLogFile() themselves: `read` on /syslog opens
 * ordinary logs, but not traffic captures and SQL debug logs.
 *
 * JWT sessions (web UI), localhost requests without a token and full_permissions keys
 * are not restricted. Module REST controllers are not listed here and are not filtered.
 */
final class SecretAccessPolicy
{
    public const string EMPLOYEES = '/api/v3/employees';
    public const string ASTERISK_MANAGERS = '/api/v3/asterisk-managers';
    public const string ASTERISK_REST_USERS = '/api/v3/asterisk-rest-users';
    public const string SIP_PROVIDERS = '/api/v3/sip-providers';
    public const string IAX_PROVIDERS = '/api/v3/iax-providers';
    public const string SYSLOG = '/api/v3/syslog';

    /**
     * Log files that need `write` on /syslog, matched on the path relative to the logs root:
     * traffic captures (StartLogAction writes into tcpDump/) and SQL debug logs
     * (`debug-*-queries.log` of the core, `<module>/db/queries.log`), with rotated copies.
     */
    private const string SENSITIVE_LOG_REGEX = '#^tcpDump(?:/|$)|\.pcap[^/]*$|queries\.log[^/]*$#iD';

    /**
     * sessionContext key holding the owner resources a restricted key may write.
     * Present only for restricted API keys; absence means "not restricted".
     */
    public const string CONTEXT_KEY = 'secret_owners';

    /**
     * Custom REST methods (`/{id}:method`) that return a credential => owning resource.
     * Matched exactly (case-insensitively), never by prefix.
     *
     * @var array<string, string>
     */
    public const array SENSITIVE_METHODS = [
        'getSecret' => self::EMPLOYEES,
    ];

    /** Owner placeholder: SIP or IAX provider resource, chosen by the record's `type`. */
    private const string PROVIDER_BY_TYPE = 'provider-by-type';

    /**
     * Processor => response field => owning resource.
     *
     * This map decides what is removed. The `'format' => 'password'` markers on the same
     * fields in the DataStructures are documentation only; keep both in sync.
     *
     * @var array<string, array<string, string>>
     */
    private const array SECRET_FIELDS = [
        EmployeesManagementProcessor::class => ['sip_secret' => self::EMPLOYEES],
        AsteriskManagersManagementProcessor::class => ['secret' => self::ASTERISK_MANAGERS],
        AsteriskRestUsersManagementProcessor::class => ['password' => self::ASTERISK_REST_USERS],
        ProvidersManagementProcessor::class => ['secret' => self::PROVIDER_BY_TYPE],
        SIPStackProcessor::class => ['secret' => self::EMPLOYEES],
        // No fields to remove: listed so that the worker gets the grants for mayReadLogFile()
        SysLogsManagementProcessor::class => [],
    ];

    /**
     * Owning resource of a sensitive custom method in the request path, or null.
     *
     * @param string $normalizedPath Path without query, /pbxcore prefix and trailing slash
     */
    public static function sensitiveMethodOwner(string $normalizedPath): ?string
    {
        if (preg_match('#:([^/:]+)$#', $normalizedPath, $matches) !== 1) {
            return null;
        }
        $method = strtolower($matches[1]);
        foreach (self::SENSITIVE_METHODS as $name => $owner) {
            if (strtolower($name) === $method) {
                return $owner;
            }
        }
        return null;
    }

    /**
     * Whether the API key data (ApiKeys row) is limited by allowed_paths.
     *
     * @param array<string, mixed> $keyData
     */
    public static function isRestrictedKey(array $keyData): bool
    {
        // Same strict test as ApiKeyPermissionChecker::checkPermission()
        return ($keyData['full_permissions'] ?? '0') !== '1';
    }

    /**
     * Whether responses of this processor may carry credentials covered by the policy.
     */
    public static function filtersProcessor(string $processor): bool
    {
        return isset(self::SECRET_FIELDS[ltrim($processor, '\\')]);
    }

    /**
     * Whether the caller may read the content of a log file.
     *
     * @param array<string, mixed> $sessionContext Session context of the queue envelope
     * @param string $relativePath Resolved (realpath) file path relative to the logs root
     */
    public static function mayReadLogFile(array $sessionContext, string $relativePath): bool
    {
        $granted = $sessionContext[self::CONTEXT_KEY] ?? null;
        return !is_array($granted)
            || in_array(self::SYSLOG, $granted, true)
            || preg_match(self::SENSITIVE_LOG_REGEX, $relativePath) === 0;
    }

    /**
     * Owner resources the restricted key may write, i.e. whose credentials it may read.
     *
     * @param array<string, mixed> $keyData ApiKeys row (full_permissions, allowed_paths)
     * @return list<string>
     */
    public static function grantedOwners(array $keyData): array
    {
        $apiKey = (object)[
            'id' => $keyData['id'] ?? null,
            // Not normalized: must be read exactly as isRestrictedKey() and the checker read it
            'full_permissions' => $keyData['full_permissions'] ?? '0',
            'allowed_paths' => $keyData['allowed_paths'] ?? '',
        ];
        $checker = new ApiKeyPermissionChecker();
        $owners = [];
        foreach (self::allOwners() as $owner) {
            if ($checker->checkPermission($apiKey, $owner, 'POST')) {
                $owners[] = $owner;
            }
        }
        return $owners;
    }

    /**
     * Remove credentials the caller may not read from a worker result.
     *
     * Handles a single record in `data`, a list of records in `data`, and the paginated
     * list shapes `data.data[]` / `data.items[]`.
     *
     * @param array<string, mixed> $request Queue envelope (processor, sessionContext)
     * @param array<string, mixed> $result PBXApiResult::getResult()
     * @return array<string, mixed>
     */
    public static function redact(array $request, array $result): array
    {
        $granted = $request['sessionContext'][self::CONTEXT_KEY] ?? null;
        if (!is_array($granted)) {
            return $result;
        }
        $processor = ltrim((string)($request['processor'] ?? ''), '\\');
        $fields = self::SECRET_FIELDS[$processor] ?? null;
        if ($fields === null || !isset($result['data']) || !is_array($result['data'])) {
            return $result;
        }

        if (array_is_list($result['data'])) {
            $result['data'] = self::redactList($result['data'], $fields, $granted);
            return $result;
        }

        $result['data'] = self::redactRecord($result['data'], $fields, $granted);
        foreach (['data', 'items'] as $listKey) {
            if (isset($result['data'][$listKey]) && is_array($result['data'][$listKey])) {
                $result['data'][$listKey] = self::redactList($result['data'][$listKey], $fields, $granted);
            }
        }
        return $result;
    }

    /**
     * @param array<mixed> $records
     * @param array<string, string> $fields
     * @param array<mixed> $granted
     * @return array<mixed>
     */
    private static function redactList(array $records, array $fields, array $granted): array
    {
        foreach ($records as $index => $record) {
            if (is_array($record)) {
                $records[$index] = self::redactRecord($record, $fields, $granted);
            }
        }
        return $records;
    }

    /**
     * @param array<string|int, mixed> $record
     * @param array<string, string> $fields
     * @param array<mixed> $granted
     * @return array<string|int, mixed>
     */
    private static function redactRecord(array $record, array $fields, array $granted): array
    {
        foreach ($fields as $field => $owner) {
            if (!array_key_exists($field, $record)) {
                continue;
            }
            if ($owner === self::PROVIDER_BY_TYPE) {
                $owner = match (strtoupper((string)($record['type'] ?? ''))) {
                    'SIP' => self::SIP_PROVIDERS,
                    'IAX' => self::IAX_PROVIDERS,
                    default => null,
                };
            }
            if ($owner === null || !in_array($owner, $granted, true)) {
                unset($record[$field]);
            }
        }
        return $record;
    }

    /**
     * @return list<string>
     */
    private static function allOwners(): array
    {
        return [
            self::EMPLOYEES,
            self::ASTERISK_MANAGERS,
            self::ASTERISK_REST_USERS,
            self::SIP_PROVIDERS,
            self::IAX_PROVIDERS,
            self::SYSLOG,
        ];
    }
}
