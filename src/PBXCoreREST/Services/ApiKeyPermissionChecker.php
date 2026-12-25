<?php
/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov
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

use MikoPBX\Common\Models\ApiKeys;
use MikoPBX\PBXCoreREST\Attributes\ActionType;

/**
 * Service for checking API Key permissions against request paths
 *
 * This service implements the permission checking logic for API Keys,
 * validating whether an API Key has the required permissions to access
 * a specific REST API endpoint.
 *
 * @package MikoPBX\PBXCoreREST\Services
 */
class ApiKeyPermissionChecker
{
    /**
     * Resource bases whose grant covers ALL deeper `/`-segment-bounded sub-routes.
     *
     * These are resources with multi-segment routes that the simplified
     * permission UI renders as a single base entry (today: only the firewall
     * bouncer LAPI surface — `/v1/decisions/stream`, `/v1/whitelist`).
     *
     * Adding a path here is a deliberate scope-widening: any key that grants
     * the base path will cover EVERY sub-route under it. Resources that own
     * nested REST controllers (notably `/api/v3/modules`, where third-party
     * modules may register their own controllers at
     * `/api/v3/modules/<module>/...`) must NOT appear here, or a key granted
     * the parent resource would silently inherit access to all child
     * controllers it was never explicitly granted.
     */
    private const ASCEND_ALLOWED_RESOURCES = [
        '/api/v3/firewall-bouncer',
    ];

    /**
     * Custom methods served over POST that only read data, so `read` is enough.
     *
     * Matched exactly on the normalized path; every other POST requires `write`.
     */
    private const array READ_ONLY_POST_METHODS = [
        '/api/v3/syslog:getLogFromFile',
        '/api/v3/syslog:getLogTimeRange',
    ];

    /**
     * Cache for logging availability check
     * Null = not yet checked, true = available, false = not available
     */
    private ?bool $loggingAvailable = null;
    /**
     * Check if API Key has permission to access the requested resource
     *
     * Permission checking logic:
     * 1. If full_permissions === '1' → allow everything
     * 2. Parse allowed_paths JSON to get path → action mapping
     * 3. Normalize request path (remove query params, trailing slash)
     * 4. Convert request path to base resource path (remove ID if present)
     * 5. Map HTTP method to ActionType (GET → READ, POST/PUT/DELETE/PATCH → WRITE,
     *    except READ_ONLY_POST_METHODS → READ)
     * 6. Check if path exists in permissions
     * 7. Validate action hierarchy (write includes read)
     *
     * Examples:
     * - API Key with {"/api/v3/extensions": "write"} can:
     *   ✅ GET /api/v3/extensions (write includes read)
     *   ✅ POST /api/v3/extensions
     *   ✅ PUT /api/v3/extensions/123
     *   ✅ DELETE /api/v3/extensions/123
     *   ❌ GET /api/v3/cdr (no permissions for cdr)
     *
     * - API Key with {"/api/v3/cdr": "read"} can:
     *   ✅ GET /api/v3/cdr
     *   ❌ POST /api/v3/cdr (only read)
     *
     * @param object $apiKey API Key model or object with permissions
     *                       Must have properties: id, full_permissions, allowed_paths
     *                       Accepts ApiKeys model or stdClass for flexibility
     * @param string $requestPath Request path (e.g., "/api/v3/extensions")
     * @param string $httpMethod HTTP method (GET, POST, PUT, DELETE, PATCH)
     * @return bool True if access allowed, false otherwise
     */
    public function checkPermission(
        object $apiKey,
        string $requestPath,
        string $httpMethod
    ): bool {
        // STEP 1: Check full permissions flag
        // WHY: If API Key has full permissions, no need to check details
        if ($apiKey->full_permissions === '1') {
            $this->logDebug($apiKey, $requestPath, $httpMethod, true, 'full_permissions=1');
            return true;
        }

        // STEP 2: Parse allowed_paths JSON
        // WHY: Extract path → action mapping from JSON field
        $permissions = $this->parseAllowedPaths($apiKey->allowed_paths);
        if (empty($permissions)) {
            $this->logDebug($apiKey, $requestPath, $httpMethod, false, 'empty permissions');
            return false;
        }

        // STEP 3: Normalize request path
        // WHY: Ensure consistent path format for comparison
        $normalizedPath = $this->normalizePath($requestPath);

        // STEP 4: Convert to base resource path
        // WHY: Permissions are checked at resource level, not individual records
        // Example: /api/v3/extensions/123 → /api/v3/extensions
        $basePath = $this->extractBasePath($normalizedPath);

        // STEP 5: Check if path exists in permissions
        //
        // Exact match handles the common case where the granted path equals
        // the resource base ({"/api/v3/extensions": "write"} vs
        // /api/v3/extensions/123 — the ID is already stripped in step 4).
        //
        // For multi-segment routes that live UNDER a known resource base — e.g.
        // the firewall-bouncer LAPI surface at
        // /api/v3/firewall-bouncer/v1/decisions/stream, granted via the
        // standard preset {"/api/v3/firewall-bouncer": "read"} — we accept the
        // grant only if the granted base appears in `ASCEND_ALLOWED_RESOURCES`
        // AND is a strict path-prefix of the request along `/` boundaries.
        //
        // The whitelist exists to prevent a single grant from silently widening
        // into deeper REST sub-trees that may be owned by other controllers.
        // In particular, third-party modules can register their own REST
        // controllers under `/api/v3/modules/<module>/...`; without this
        // restriction, a key granted only the built-in `/api/v3/modules`
        // resource would inherit access to every nested module controller.
        $matchedPath = null;
        if (isset($permissions[$basePath])) {
            $matchedPath = $basePath;
        } else {
            foreach (self::ASCEND_ALLOWED_RESOURCES as $whitelistedBase) {
                if (!isset($permissions[$whitelistedBase])) {
                    continue;
                }
                if ($basePath === $whitelistedBase
                    || str_starts_with($basePath, $whitelistedBase . '/')
                ) {
                    $matchedPath = $whitelistedBase;
                    break;
                }
            }
        }

        if ($matchedPath === null) {
            $this->logDebug($apiKey, $requestPath, $httpMethod, false, "path not in permissions: {$basePath}");
            return false;
        }

        // STEP 6: Get granted action type from permissions
        // WHY: Convert string 'read'/'write' to ActionType enum
        $grantedActionString = $permissions[$matchedPath];
        $grantedAction = ActionType::tryFrom($grantedActionString);

        if ($grantedAction === null) {
            $this->logDebug($apiKey, $requestPath, $httpMethod, false, "invalid action: {$grantedActionString}");
            return false;
        }

        // STEP 7: Map HTTP method to required action type
        // WHY: Different HTTP methods require different permission levels
        $requestedAction = self::isReadOnlyPostMethod($httpMethod, $normalizedPath)
            ? ActionType::READ
            : $this->methodToAction($httpMethod);

        // STEP 8: Check action hierarchy
        // WHY: write includes read, admin includes everything
        // Example: API Key with 'write' can do 'read' operations
        $allowed = $grantedAction->includes($requestedAction);

        $this->logDebug(
            $apiKey,
            $requestPath,
            $httpMethod,
            $allowed,
            "granted={$grantedAction->value}, requested={$requestedAction->value}"
        );

        // STEP 9: Credential-returning custom methods (GHSA-xf6q-cf9m-2mcc)
        // WHY: GET maps to READ above; a method that returns a stored credential also
        // needs `write` on the resource owning that credential, whatever the HTTP verb.
        $secretOwner = SecretAccessPolicy::sensitiveMethodOwner($normalizedPath);
        if ($allowed && $secretOwner !== null) {
            $allowed = $this->checkPermission($apiKey, $secretOwner, 'POST');
            $this->logDebug(
                $apiKey,
                $requestPath,
                $httpMethod,
                $allowed,
                "sensitive method, requires write on {$secretOwner}"
            );
        }

        return $allowed;
    }

    /**
     * Whether the request is a POST custom method that only reads data
     *
     * @param string $httpMethod HTTP method
     * @param string $normalizedPath Path without query, /pbxcore prefix and trailing slash
     * @return bool True if `read` permission is enough
     */
    public static function isReadOnlyPostMethod(string $httpMethod, string $normalizedPath): bool
    {
        return strtoupper($httpMethod) === 'POST'
            && in_array($normalizedPath, self::READ_ONLY_POST_METHODS, true);
    }

    /**
     * Parse allowed_paths JSON field to array
     *
     * @param string|null $allowedPaths JSON string like {"\/api\/v3\/ext": "write"}
     * @return array<string, string> Parsed permissions map (path => action)
     */
    private function parseAllowedPaths(?string $allowedPaths): array
    {
        if (empty($allowedPaths)) {
            return [];
        }

        $decoded = json_decode($allowedPaths, true);

        // Ensure it's an array and not malformed JSON
        if (!is_array($decoded)) {
            return [];
        }

        return $decoded;
    }

    /**
     * Normalize request path for consistent comparison
     *
     * Normalization rules:
     * - Remove query parameters: /api/v3/ext?page=1 → /api/v3/ext
     * - Remove /pbxcore prefix: /pbxcore/api/v3/ext → /api/v3/ext
     * - Remove trailing slash: /api/v3/ext/ → /api/v3/ext
     * - Keep leading slash
     *
     * @param string $path Raw request path
     * @return string Normalized path
     */
    private function normalizePath(string $path): string
    {
        // Remove query parameters
        $path = explode('?', $path)[0];

        // Remove /pbxcore prefix if present (full path vs API path)
        $path = preg_replace('#^/pbxcore#', '', $path);

        // Remove trailing slash
        $path = rtrim($path, '/');

        return $path;
    }

    /**
     * Extract base resource path from request path
     *
     * Converts resource-level paths to collection-level paths:
     * - /api/v3/extensions/123 → /api/v3/extensions
     * - /api/v3/extensions → /api/v3/extensions
     * - /api/v3/extensions:method → /api/v3/extensions
     * - /api/v3/extensions/123:method → /api/v3/extensions
     *
     * Logic:
     * 1. Split by '/' to get path segments
     * 2. If last segment contains ':' (custom method), remove it
     * 3. If last segment looks like ID (not a word), remove it
     * 4. Join segments back
     *
     * @param string $path Normalized path
     * @return string Base resource path
     */
    private function extractBasePath(string $path): string
    {
        // Remove custom method suffix if present (:method)
        // Example: /api/v3/extensions:getDefault → /api/v3/extensions
        $pathWithoutMethod = preg_replace('/:[^\/]+$/', '', $path);

        // Ensure we have a string (preg_replace can return null on error)
        if ($pathWithoutMethod === null) {
            $pathWithoutMethod = $path;
        }

        // Split path into segments
        $segments = explode('/', $pathWithoutMethod);

        // Remove empty segments
        $segments = array_filter($segments, fn($s) => $s !== '');

        // Check if last segment looks like a resource ID
        // Resource IDs typically contain numbers, hyphens, or special prefixes
        // Resource names are typically kebab-case words (extensions, call-queues, etc)
        $lastSegment = end($segments);

        // Ensure we have a valid segment (end() returns false on empty array)
        if ($lastSegment === false) {
            return '/';
        }

        // If last segment contains numbers or is all digits, it's likely an ID
        // Examples of IDs: 123, EXTENSION-123, SIP-201, abc-123-def
        // Examples of resources: extensions, call-queues, incoming-routes
        if ($this->looksLikeId($lastSegment)) {
            // Remove the ID segment
            array_pop($segments);
        }

        // Reconstruct path with leading slash
        return '/' . implode('/', $segments);
    }

    /**
     * Check if a path segment looks like a resource ID rather than a resource name
     *
     * Resource IDs typically:
     * - Pure numeric: 123, 456
     * - Prefixed IDs: SIP-201, IAX-100, EXTENSION-123
     * - UUIDs: 550e8400-e29b-41d4-a716-446655440000
     * - Mixed starting with digit: 123abc
     *
     * Resource names are:
     * - Lowercase kebab-case: extensions, call-queues, incoming-routes
     * - CamelCase or PascalCase without numbers: IvrMenu, SIPProviders
     * - Short codes: api, v3, pbx
     *
     * @param string $segment Path segment to check
     * @return bool True if looks like ID
     */
    private function looksLikeId(string $segment): bool
    {
        // Pure numeric ID (123, 456)
        if (ctype_digit($segment)) {
            return true;
        }

        // UUID pattern (8-4-4-4-12)
        if (preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i', $segment)) {
            return true;
        }

        // MikoPBX prefixed ID pattern: UPPERCASE-digits(HEX)
        // Examples: SIP-201, IAX-100, EXTENSION-123, CONFERENCE-ROOM-1, SIP-TRUNK-DEADC0DE
        // Must have at least one uppercase letter, a hyphen, and end with digits or uppercase A-F letters
        if (preg_match('/^(?:[A-Z]+-)+[A-F0-9]+$/', $segment)) {
            return true;
        }

        // Mixed alphanumeric starting with digit (unlikely resource name)
        // Examples: 123abc, 456def
        if (preg_match('/^\d+[a-zA-Z]/', $segment)) {
            return true;
        }

        // Lowercase with embedded numbers (user-123, extension-456)
        // Resource names don't typically have numbers
        if (preg_match('/^[a-z]+-\d+/', $segment)) {
            return true;
        }

        // Otherwise it's a resource name
        // Examples: extensions, call-queues, api, v3, SIPProviders, IvrMenu
        return false;
    }

    /**
     * Map HTTP method to ActionType
     *
     * Mapping rules:
     * - GET → READ (viewing data)
     * - POST, PUT, PATCH, DELETE → WRITE (modifying data)
     * - Default → READ (safe fallback)
     *
     * @param string $method HTTP method
     * @return ActionType Required action type
     */
    private function methodToAction(string $method): ActionType
    {
        return match(strtoupper($method)) {
            'GET' => ActionType::READ,
            'POST', 'PUT', 'PATCH', 'DELETE' => ActionType::WRITE,
            default => ActionType::READ
        };
    }

    /**
     * Check if logging is available (cached for performance)
     *
     * Checks if SystemMessages class exists and DI container is initialized.
     * Result is cached to avoid repeated checks during multiple permission checks.
     *
     * @return bool True if logging is available
     */
    private function isLoggingAvailable(): bool
    {
        // Return cached result if already checked
        if ($this->loggingAvailable !== null) {
            return $this->loggingAvailable;
        }

        // Check if SystemMessages class exists
        if (!class_exists(\MikoPBX\Core\System\SystemMessages::class)) {
            $this->loggingAvailable = false;
            return false;
        }

        // Check if DI container is available
        try {
            $di = \Phalcon\Di\Di::getDefault();
            $this->loggingAvailable = ($di !== null);
            return $this->loggingAvailable;
        } catch (\Throwable $e) {
            // DI not available in test environment
            $this->loggingAvailable = false;
            return false;
        }
    }

    /**
     * Log permission check for debugging
     *
     * Logs to system log if SystemMessages class is available
     *
     * @param object $apiKey API Key being checked (must have id property)
     * @param string $requestPath Request path
     * @param string $httpMethod HTTP method
     * @param bool $allowed Check result
     * @param string $reason Reason for decision
     * @return void
     */
    private function logDebug(
        object $apiKey,
        string $requestPath,
        string $httpMethod,
        bool $allowed,
        string $reason
    ): void {
        // Early return if logging is not available
        if (!$this->isLoggingAvailable()) {
            return;
        }

        $result = $allowed ? 'ALLOWED' : 'DENIED';
        $message = sprintf(
            'API Key permission check: %s | apiKey=%s | path=%s | method=%s | reason=%s',
            $result,
            $apiKey->id ?? 'unknown',
            $requestPath,
            $httpMethod,
            $reason
        );

        \MikoPBX\Core\System\SystemMessages::sysLogMsg(
            __CLASS__,
            $message,
            LOG_DEBUG
        );
    }
}
