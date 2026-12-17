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

namespace MikoPBX\PBXCoreREST\Lib\Providers;

use MikoPBX\Common\Library\ProviderDialplanFieldValidator;
use MikoPBX\Common\Models\Providers;
use MikoPBX\Common\Models\Sip;
use MikoPBX\Common\Models\Iax;
use MikoPBX\Common\Models\SipHosts;
use MikoPBX\PBXCoreREST\Lib\Common\AbstractDataStructure;
use MikoPBX\PBXCoreREST\Lib\Common\OpenApiSchemaProvider;
use MikoPBX\PBXCoreREST\Lib\Common\SearchIndexTrait;

/**
 * Data structure for Providers with OpenAPI schema support
 *
 * Handles data transformation for SIP and IAX providers.
 * Implements OpenApiSchemaProvider to provide typed schemas for OpenAPI specification.
 *
 * Polymorphic schema - contains fields for both SIP and IAX providers.
 * The 'type' field determines which fields are relevant.
 *
 * @package MikoPBX\PBXCoreREST\Lib\Providers
 */
class DataStructure extends AbstractDataStructure implements OpenApiSchemaProvider
{
    use SearchIndexTrait;

    /**
     * Placeholder returned instead of the stored secret of an outbound provider.
     * Sending it back on update keeps the stored password.
     */
    public const string MASKED_SECRET = 'XXXXXXXX';

    /**
     * Provider id (uniqid) format. A custom id on create must match it: the id is written into
     * pjsip.conf/iax.conf section names and extensions.conf contexts and application arguments.
     */
    public const string ID_PATTERN = '^(SIP|IAX)-(PROVIDER-|TRUNK-)?[A-Z0-9]{8,32}$';

    /**
     * Whether GET returns the mask instead of the stored secret: only a non-empty secret
     * of an outbound registration is hidden. SaveRecordAction and CopyRecordAction rely
     * on the same rule to recognize the mask coming back.
     *
     * @param Sip|Iax $config SIP/IAX configuration
     */
    public static function isSecretMasked(Sip|Iax $config): bool
    {
        [$outbound] = Providers::getRegistrationTypes($config instanceof Iax ? 'IAX' : 'SIP');
        return !empty($config->secret) && $config->getEffectiveRegistrationType() === $outbound;
    }

    /**
     * Create complete data array from Provider model
     *
     * @param Providers $provider Provider model
     * @return array<string, mixed> Complete provider data structure
     */
    public static function createFromModel($provider): array
    {
        // Start with base structure
        $data = self::createBaseStructure($provider);
        
        // Override id with uniqid for API consistency
        $data['id'] = $provider->uniqid;
        
        // Remove fields not needed for providers
        unset($data['extension']);
        unset($data['uniqid']);  // Remove uniqid from API response
        
        // Add provider specific fields
        $data['type'] = $provider->type;
        $data['note'] = $provider->note ?? '';
        
        // Get type-specific configuration
        $providerType = $provider->type ?? '';
        $configType = ucfirst(strtolower($providerType));
        $config = $provider->$configType;
        
        if ($config) {
            if ($provider->type === 'SIP') {
                $data = array_merge($data, self::getSipData($config));
                $data['additionalHosts'] = self::getAdditionalHosts($config->uniqid);
            } else {
                $data = array_merge($data, self::getIaxData($config));
            }
        }
        
        // Handle null values for consistent JSON output
        $data = self::handleNullValues($data, ['note']);

        // Apply OpenAPI schema formatting to convert types automatically
        // This ensures consistency with API documentation
        $data = self::formatBySchema($data, 'detail');

        return $data;
    }
    
    /**
     * Create simplified data structure for list display
     *
     * Optimized for table/grid display with minimal data.
     * Includes essential fields and computed representations.
     *
     * @param Providers $provider Provider model instance
     * @return array<string, mixed> Simplified data structure for list display
     */
    public static function createForList($provider): array
    {
        // Use unified base method for list creation
        $data = parent::createForList($provider);

        // Replace numeric id with uniqid for v3 API
        $data['id'] = $provider->uniqid;
        unset($data['uniqid']); // Remove uniqid field to avoid duplication

        // Remove extension field not needed for providers
        unset($data['extension']);

        // Add provider-specific essential fields
        $data['type'] = $provider->type;
        $data['note'] = $provider->note ?? '';
        $data['disabled'] = false;
        $data['represent'] = '';

        // Get type-specific configuration
        $providerType = $provider->type ?? '';
        $configType = ucfirst(strtolower($providerType));
        $config = $provider->$configType;

        if ($config) {
            $data['disabled'] = $config->disabled === '1';
            $data['represent'] = $config->getRepresent();
            $data['username'] = $config->username ?? '';
            $data['host'] = $config->host ?? '';
            $data['registration_type'] = $config->getEffectiveRegistrationType();

            // Type-specific fields
            if ($provider->type === 'SIP') {
                $data['transport'] = $config->transport ?? Sip::TRANSPORT_AUTO;
                // Empty port = SRV-based discovery (RFC 3263). Expose as 0 in API.
                $data['port'] = ($config->port === '' || $config->port === null) ? 0 : (int)$config->port;
            } else {
                // IAX provider
                $data['port'] = (int)($config->port ?? 4569);
            }
        }

        // Generate status class for UI styling
        $data['statusClass'] = $data['disabled'] ? 'grey' : '';

        // Generate search index automatically from all fields
        $data['search_index'] = self::generateAutoSearchIndex($data);

        // Apply OpenAPI list schema formatting to ensure proper types
        // This guarantees consistency with API documentation
        $data = self::formatBySchema($data, 'list');

        return $data;
    }
    
    /**
     * Create data structure for dropdown/select options
     *
     * @param Providers $provider Provider model
     * @return array<string, mixed> Select option data
     */
    public static function createForSelect($provider): array
    {
        $providerType = $provider->type ?? '';
        $configType = ucfirst(strtolower($providerType));
        $config = $provider->$configType;
        
        return [
            'id' => $provider->uniqid,  // Use uniqid as id for API consistency
            'type' => $provider->type,
            'name' => $config ? $config->getRepresent() : $provider->note,
            'disabled' => $config ? ($config->disabled === '1') : false,
            'represent' => $config ? $config->getRepresent() : $provider->note
        ];
    }
    
    /**
     * Extract SIP provider data from model
     *
     * @param Sip $sip SIP configuration model
     * @return array<string, mixed> SIP-specific data
     */
    private static function getSipData(Sip $sip): array
    {
        // Resolved type: a legacy record keeps it empty and relies on noregister
        $regType = $sip->getEffectiveRegistrationType();
        $secret = self::isSecretMasked($sip) ? self::MASKED_SECRET : ($sip->secret ?? '');
        
        // Get network filter representation using unified helper
        $networkfilterRepresent = self::getNetworkFilterRepresentation($sip->networkfilterid);
        
        return [
            'disabled' => $sip->disabled === '1',
            'username' => $sip->username ?? '',
            'secret' => $secret,
            'host' => $sip->host ?? '',
            // Empty port = SRV-based discovery (RFC 3263). Expose as 0 in API.
            'port' => ($sip->port === '' || $sip->port === null) ? 0 : (int)$sip->port,
            'transport' => $sip->transport ?? Sip::TRANSPORT_AUTO,
            'qualify' => $sip->qualify === '1',
            'qualifyfreq' => (int)($sip->qualifyfreq ?? 60),
            'registration_type' => $regType,
            'description' => $sip->description ?? '',
            'networkfilterid' => (!empty($sip->networkfilterid) ? $sip->networkfilterid : 'none'),
            'networkfilter_represent' => $networkfilterRepresent,
            'manualattributes' => $sip->getManualAttributes(),
            'dtmfmode' => $sip->dtmfmode ?? 'auto',
            'fromuser' => $sip->fromuser ?? '',
            'fromdomain' => $sip->fromdomain ?? '',
            'outbound_proxy' => $sip->outbound_proxy ?? '',
            'disablefromuser' => $sip->disablefromuser === '1',
            // CallerID and DID source fields
            'cid_source' => $sip->cid_source ?? Sip::CALLERID_SOURCE_DEFAULT,
            'cid_custom_header' => $sip->cid_custom_header ?? '',
            'cid_parser_start' => $sip->cid_parser_start ?? '',
            'cid_parser_end' => $sip->cid_parser_end ?? '',
            'cid_parser_regex' => $sip->cid_parser_regex ?? '',
            'did_source' => $sip->did_source ?? Sip::DID_SOURCE_DEFAULT,
            'did_custom_header' => $sip->did_custom_header ?? '',
            'did_parser_start' => $sip->did_parser_start ?? '',
            'did_parser_end' => $sip->did_parser_end ?? '',
            'did_parser_regex' => $sip->did_parser_regex ?? '',
            'cid_did_debug' => $sip->cid_did_debug === '1',
        ];
    }
    
    /**
     * Extract IAX provider data from model
     *
     * @param Iax $iax IAX configuration model
     * @return array<string, mixed> IAX-specific data
     */
    private static function getIaxData(Iax $iax): array
    {
        // Resolved type: a legacy record keeps it empty and relies on noregister
        $regType = $iax->getEffectiveRegistrationType();
        $secret = self::isSecretMasked($iax) ? self::MASKED_SECRET : ($iax->secret ?? '');
        
        // Get network filter representation using unified helper
        $networkfilterRepresent = self::getNetworkFilterRepresentation($iax->networkfilterid);
        
        return [
            'disabled' => $iax->disabled === '1',
            'username' => $iax->username ?? '',
            'secret' => $secret,
            'host' => $iax->host ?? '',
            'port' => (int)($iax->port ?? 4569),
            'registration_type' => $regType,
            'description' => $iax->description ?? '',
            'manualattributes' => $iax->getManualAttributes(),
            'networkfilterid' => (!empty($iax->networkfilterid) ? $iax->networkfilterid : 'none'),
            'networkfilter_represent' => $networkfilterRepresent
        ];
    }
    
    /**
     * Get additional SIP hosts for provider
     *
     * @param string $sipUniqid SIP unique identifier
     * @return array<int, array<string, string>> Array of additional hosts
     */
    private static function getAdditionalHosts(string $sipUniqid): array
    {
        $hosts = [];
        $sipHosts = SipHosts::find([
            'conditions' => 'provider_id = :uid:',
            'bind' => ['uid' => $sipUniqid],
            'order' => 'id ASC'
        ]);

        // Phalcon's ResultsetInterface is iterable despite PHPStan's warning
        if ($sipHosts !== false) {
            /** @phpstan-ignore-next-line */
            foreach ($sipHosts as $host) {
                $hosts[] = [
                    'id' => (string)$host->id,
                    'address' => (string)($host->address ?? '')
                ];
            }
        }

        return $hosts;
    }

    /**
     * Get OpenAPI schema for provider list item
     *
     * ✨ Inherits field definitions from getParameterDefinitions() - Single Source of Truth.
     * This schema matches the structure returned by createForList() method.
     * Works for both SIP and IAX providers (polymorphic schema).
     *
     * @return array<string, mixed> OpenAPI schema definition
     */
    public static function getListItemSchema(): array
    {
        $definitions = self::getParameterDefinitions();
        $requestParams = $definitions['request'];
        $responseFields = $definitions['response'];

        $properties = [];

        // ✨ Inherit request parameters used in list view (NO duplication!)
        $listFields = ['type', 'description', 'note', 'disabled', 'username', 'host', 'port', 'registration_type', 'transport'];
        foreach ($listFields as $field) {
            if (isset($requestParams[$field])) {
                $properties[$field] = $requestParams[$field];
                // Transform description key: rest_param_* → rest_schema_*
                $properties[$field]['description'] = str_replace('rest_param_', 'rest_schema_', $properties[$field]['description']);
                // Remove sanitization and validation-only properties
                unset($properties[$field]['sanitize'], $properties[$field]['minLength'], $properties[$field]['required']);
            }
        }

        // ✨ Inherit response-only fields for list (NO duplication!)
        $listResponseFields = ['id', 'represent', 'statusClass'];
        foreach ($listResponseFields as $field) {
            if (isset($responseFields[$field])) {
                $properties[$field] = $responseFields[$field];
            }
        }

        // Add search_index field for list (not in predefined response fields)
        $properties['search_index'] = [
            'type' => 'string',
            'description' => 'rest_schema_provider_search_index',
            'example' => 'main sip trunk sip.provider.com trunk001'
        ];

        return [
            'type' => 'object',
            'required' => ['id', 'type', 'disabled'],
            'properties' => $properties
        ];
    }

    /**
     * Get OpenAPI schema for detailed provider record
     *
     * ✨ Inherits field definitions from getParameterDefinitions() - Single Source of Truth.
     * This schema is polymorphic - contains both SIP and IAX specific fields.
     * The 'type' field determines which fields are relevant.
     *
     * @return array<string, mixed> OpenAPI schema definition
     */
    public static function getDetailSchema(): array
    {
        $definitions = self::getParameterDefinitions();
        $requestParams = $definitions['request'];
        $responseFields = $definitions['response'];

        $properties = [];

        // ✨ Inherit ALL request parameters for detail view (NO duplication!)
        foreach ($requestParams as $field => $definition) {
            // Skip writeOnly fields if any exist
            if (isset($definition['writeOnly']) && $definition['writeOnly']) {
                continue;
            }

            $properties[$field] = $definition;
            // Transform description key: rest_param_* → rest_schema_*
            $properties[$field]['description'] = str_replace('rest_param_', 'rest_schema_', $properties[$field]['description']);
            // Remove sanitization and validation-only properties
            unset($properties[$field]['sanitize'], $properties[$field]['minLength'], $properties[$field]['required']);
        }

        // ✨ Inherit response-only fields for detail (NO duplication!)
        $detailResponseFields = ['id', 'networkfilter_represent'];
        foreach ($detailResponseFields as $field) {
            if (isset($responseFields[$field])) {
                $properties[$field] = $responseFields[$field];
            }
        }

        return [
            'type' => 'object',
            'required' => ['id', 'type'],
            'properties' => $properties
        ];
    }

    /**
     * Get related schemas for OpenAPI components
     *
     * ✨ Inherits from getParameterDefinitions()['related'] section (NO duplication!)
     *
     * Returns schemas for nested objects used in provider responses.
     *
     * @return array<string, array<string, mixed>> Related schemas
     */
    public static function getRelatedSchemas(): array
    {
        $definitions = self::getParameterDefinitions();
        return $definitions['related'] ?? [];
    }

    /**
     * Get all field definitions with complete metadata
     *
     * ✨ SINGLE SOURCE OF TRUTH for ALL field definitions.
     * Each field includes type, validation, sanitization, defaults, and examples.
     *
     * Polymorphic schema - contains fields for both SIP and IAX providers.
     * The 'type' field determines which fields are relevant.
     *
     * @return array<string, array<string, mixed>> Complete field definitions
     */
    private static function getAllFieldDefinitions(): array
    {
        return [
            // ========== RESPONSE-ONLY FIELDS ==========
            'id' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_id',
                'pattern' => self::ID_PATTERN,
                'readOnly' => true,
                'example' => 'SIP-TRUNK-12345ABC'
            ],
            'represent' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_represent',
                'readOnly' => true,
                'example' => '<i class="globe icon"></i> Main SIP Trunk'
            ],
            'statusClass' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_status_class',
                'readOnly' => true,
                'example' => ''
            ],
            'networkfilter_represent' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_networkfilter_represent',
                'readOnly' => true,
                'example' => '<i class="filter icon"></i> Office Network'
            ],

            // ========== COMMON WRITABLE FIELDS (SIP + IAX) ==========
            'type' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_type',
                'enum' => ['SIP', 'IAX'],
                'sanitize' => 'string',
                'required' => true,
                'example' => 'SIP'
            ],
            'note' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_note',
                'maxLength' => 500,
                'sanitize' => 'text',
                'default' => '',
                'example' => 'Additional provider notes'
            ],
            'description' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_description',
                'minLength' => 1,
                'maxLength' => 255,
                'sanitize' => 'text',
                'required' => true,
                'example' => 'Main SIP Trunk'
            ],
            'disabled' => [
                'type' => 'boolean',
                'description' => 'rest_schema_provider_disabled',
                'sanitize' => 'bool',
                'default' => false,
                'example' => false
            ],
            'username' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_username',
                'pattern' => '^[a-zA-Z0-9_.+*\\-]+$',
                'maxLength' => 100,
                'sanitize' => 'string',
                'example' => 'trunk001'
            ],
            'secret' => [
                'type' => 'string',
                // Written into a line-based Asterisk config file
                'x-single-line' => true,
                'description' => 'rest_schema_provider_secret',
                'maxLength' => 100,
                'sanitize' => 'string',
                'example' => 'SecurePass123'
            ],
            'host' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_host',
                // RFC 1035 hostname cap is 253 octets; downstream gate
                // SIPConf::isValidHostname() enforces strlen > 253 → reject.
                // Matching the schema limit here means 254/255-byte input
                // surfaces as HTTP 422 at schema validation instead of
                // bubbling out of executeInTransaction() as HTTP 500
                // (symmetric with additionalHosts[].address; round N+2
                // correctness review).
                'maxLength' => 253,
                'sanitize' => 'string',
                // Accept hostnames (RFC 1123), IPv4 literals, and IPv6 with or
                // without brackets. Reject anything that could be interpreted as
                // a shell/log-injection vector — whitespace, newlines, $, `, ;,
                // |, &, etc. The value flows into syslog messages and (after
                // escapeshellarg) into nslookup, so a strict whitelist here is
                // the cheapest defence-in-depth.
                //
                // Empty string is allowed for INBOUND providers that have no
                // outgoing host. Non-empty values MUST contain at least one
                // `.` (FQDN/IPv4) or `:` (IPv6) — single-label values like
                // "pbx1" / "localhost" are almost always typos and fail the
                // downstream SIPConf::isAcceptableAdditionalHost() gate
                // anyway. Pre-2026.x they bubbled out of executeInTransaction
                // as HTTP 500; pinning the lookahead here surfaces them at
                // schema validation as HTTP 422, symmetric with the
                // additionalHosts[].address pattern (security review M4).
                'pattern' => '^$|^(?=.*[.:])[a-zA-Z0-9._\-:\[\]]+$',
                'example' => 'sip.provider.com'
            ],
            'port' => [
                'type' => 'integer',
                'description' => 'rest_schema_provider_port',
                'minimum' => 0,
                'maximum' => 65535,
                'sanitize' => 'int',
                'default' => 5060,  // SIP default, IAX uses 4569; 0 = SRV-based discovery (SIP only, RFC 3263)
                'example' => 5060
            ],
            'registration_type' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_registration_type',
                'enum' => ['none', 'outbound', 'inbound'],
                'sanitize' => 'string',
                'required' => true,
                'example' => 'outbound'
            ],
            'manualattributes' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_manualattributes',
                'sanitize' => 'string',
                'default' => '',
                'example' => 'context=from-trunk\nallow=ulaw,alaw'
            ],
            'networkfilterid' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_networkfilterid',
                'pattern' => '^([0-9]+|none)$',
                'sanitize' => 'string',
                'default' => 'none',
                'example' => '1'
            ],

            // ========== SIP-SPECIFIC FIELDS ==========
            'transport' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_transport',
                'enum' => ['udp,tcp', 'udp', 'tcp', 'tls', 'udp-ipv6', 'tcp-ipv6', 'tls-ipv6'],
                'sanitize' => 'string',
                'default' => 'udp,tcp',
                'example' => 'udp'
            ],
            'qualify' => [
                'type' => 'boolean',
                'description' => 'rest_schema_provider_qualify',
                'sanitize' => 'bool',
                'default' => true,
                'example' => true
            ],
            'qualifyfreq' => [
                'type' => 'integer',
                'description' => 'rest_schema_provider_qualifyfreq',
                'minimum' => 10,
                'maximum' => 3600,
                'sanitize' => 'int',
                'default' => 60,
                'example' => 60
            ],
            'dtmfmode' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_dtmfmode',
                'enum' => ['auto', 'auto_info', 'inband', 'rfc4733', 'info'],
                'sanitize' => 'string',
                'default' => 'auto',
                'example' => 'rfc4733'
            ],
            'fromuser' => [
                'type' => 'string',
                // Written into a line-based Asterisk config file
                'x-single-line' => true,
                'description' => 'rest_schema_provider_fromuser',
                'maxLength' => 100,
                'sanitize' => 'string',
                'default' => '',
                'example' => 'customuser'
            ],
            'fromdomain' => [
                'type' => 'string',
                // Written into a line-based Asterisk config file
                'x-single-line' => true,
                'description' => 'rest_schema_provider_fromdomain',
                'maxLength' => 255,
                'sanitize' => 'string',
                'default' => '',
                'example' => 'mydomain.com'
            ],
            'outbound_proxy' => [
                'type' => 'string',
                // Written into a line-based Asterisk config file
                'x-single-line' => true,
                'description' => 'rest_schema_provider_outbound_proxy',
                'maxLength' => 255,
                'sanitize' => 'string',
                'default' => '',
                'example' => 'proxy.provider.com:5060'
            ],
            'disablefromuser' => [
                'type' => 'boolean',
                'description' => 'rest_schema_provider_disablefromuser',
                'sanitize' => 'bool',
                'default' => false,
                'example' => false
            ],

            // ========== CALLERID AND DID SOURCE FIELDS (SIP ONLY) ==========
            'cid_source' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_cid_source',
                'sanitize' => 'string',
                'default' => 'default',
                'example' => 'default'
            ],
            'cid_custom_header' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_cid_custom_header',
                'maxLength' => 100,
                'pattern' => ProviderDialplanFieldValidator::HEADER_NAME_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => 'X-CallerID'
            ],
            'cid_parser_start' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_cid_parser_start',
                'maxLength' => 1,
                'pattern' => ProviderDialplanFieldValidator::DELIMITER_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => '<'
            ],
            'cid_parser_end' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_cid_parser_end',
                'maxLength' => 1,
                'pattern' => ProviderDialplanFieldValidator::DELIMITER_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => '>'
            ],
            'cid_parser_regex' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_cid_parser_regex',
                'maxLength' => 255,
                'sanitize' => 'string',
                'default' => '',
                'example' => '/(\d+)/'
            ],
            'did_source' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_did_source',
                'sanitize' => 'string',
                'default' => 'default',
                'example' => 'default'
            ],
            'did_custom_header' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_did_custom_header',
                'maxLength' => 100,
                'pattern' => ProviderDialplanFieldValidator::HEADER_NAME_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => 'X-DID'
            ],
            'did_parser_start' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_did_parser_start',
                'maxLength' => 1,
                'pattern' => ProviderDialplanFieldValidator::DELIMITER_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => '<'
            ],
            'did_parser_end' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_did_parser_end',
                'maxLength' => 1,
                'pattern' => ProviderDialplanFieldValidator::DELIMITER_PATTERN,
                'sanitize' => 'string',
                'default' => '',
                'example' => '>'
            ],
            'did_parser_regex' => [
                'type' => 'string',
                'description' => 'rest_schema_provider_did_parser_regex',
                'maxLength' => 255,
                'sanitize' => 'string',
                'default' => '',
                'example' => '/(\d+)/'
            ],
            'cid_did_debug' => [
                'type' => 'boolean',
                'description' => 'rest_schema_provider_cid_did_debug',
                'sanitize' => 'bool',
                'default' => false,
                'example' => false
            ],

            // ========== NESTED STRUCTURES ==========
            'additionalHosts' => [
                'type' => 'array',
                'description' => 'rest_schema_provider_additional_hosts',
                'sanitize' => 'array',
                'items' => [
                    '$ref' => '#/components/schemas/ProviderHost'
                ],
                'default' => [],
                'example' => [
                    ['id' => '1', 'address' => 'backup.provider.com']
                ]
            ],
        ];
    }

    /**
     * Get complete parameter definitions for request and response
     *
     * ✨ Inherits ALL fields from getAllFieldDefinitions() - Single Source of Truth.
     *
     * Structure:
     * - 'request': Request parameters (writable fields, referenced by ApiParameterRef)
     * - 'response': Response-only fields (only in API responses, not in requests)
     * - 'related': Related schemas for nested objects (referenced by $ref in OpenAPI)
     *
     * Polymorphic schema - contains fields for both SIP and IAX providers.
     * The 'type' field determines which fields are relevant.
     *
     * @return array<string, array<string, mixed>> Parameter definitions
     */
    public static function getParameterDefinitions(): array
    {
        $allFields = self::getAllFieldDefinitions();

        // Separate writable fields (for requests) and response-only fields
        $writableFields = [];
        $responseOnlyFields = [];

        foreach ($allFields as $fieldName => $fieldDef) {
            if (!empty($fieldDef['readOnly'])) {
                $responseOnlyFields[$fieldName] = $fieldDef;
            } else {
                // For request section, use rest_param_* descriptions
                $requestField = $fieldDef;
                $requestField['description'] = str_replace('rest_schema_', 'rest_param_', $fieldDef['description']);
                $writableFields[$fieldName] = $requestField;
            }
        }

        return [
            // ========== REQUEST PARAMETERS ==========
            // Used in API requests (POST, PUT, PATCH)
            // Referenced by ApiParameterRef in Controller
            'request' => $writableFields,

            // ========== RESPONSE-ONLY FIELDS ==========
            // Only in API responses, not in requests
            // Used by getListItemSchema() and getDetailSchema()
            'response' => $responseOnlyFields,

            // ========== RELATED SCHEMAS ==========
            // Nested object schemas referenced by $ref in OpenAPI
            // Used by getRelatedSchemas() method
            'related' => [
                'ProviderHost' => [
                    'type' => 'object',
                    'required' => ['id', 'address'],
                    'properties' => [
                        'id' => [
                            'type' => 'string',
                            'description' => 'rest_schema_provider_host_id',
                            'example' => '1'
                        ],
                        'address' => [
                            'type' => 'string',
                            'description' => 'rest_schema_provider_host_address',
                            // RFC 1035 hostname limit is 253 octets; the
                            // downstream gate SIPConf::isValidHostname()
                            // enforces strlen > 253 → reject. Matching the
                            // schema limit means a 254-byte input is
                            // rejected at schema validation (HTTP 422)
                            // instead of silently dropping inside
                            // updateAdditionalHosts() with SIP-IDENT-DROP
                            // and no HTTP error (security review M3).
                            'maxLength' => 253,
                            // Additional hosts are admin-controlled trust whitelist
                            // entries for identify match=. Accepts both IP/CIDR
                            // literals (used verbatim) and hostnames (resolved by
                            // WorkerSipDnsResolver + Redis cache, same pipeline as
                            // provider.host). Character whitelist is provider.host's
                            // plus `/` for CIDR notation; structural validation
                            // happens at save time via
                            // SIPConf::isAcceptableAdditionalHost() in
                            // SaveRecordAction::updateAdditionalHosts.
                            //
                            // The pattern requires the input to contain at least one
                            // `.` (FQDN/IPv4), `:` (IPv6) or `/` (CIDR) — single-label
                            // values like "localhost" or "pbx1" therefore fail OpenAPI
                            // validation with HTTP 422 instead of silently dropping
                            // server-side (see code-review finding #7).
                            // PCRE pattern is wrapped in `/.../` by SchemaValidator,
                            // so `/` MUST be escaped as `\/` inside the regex.
                            'pattern' => '^(?=.*[.:\/])[a-zA-Z0-9._\-:\[\]\/]+$',
                            'example' => 'sip.example.com'
                        ]
                    ]
                ],
                // Custom method: getHistory, getStats
                'dateFrom' => [
                    'type' => 'string',
                    'format' => 'date-time',
                    'description' => 'rest_param_dateFrom',
                    'sanitize' => 'string',
                    'example' => '2025-01-01T00:00:00'
                ],
                'dateTo' => [
                    'type' => 'string',
                    'format' => 'date-time',
                    'description' => 'rest_param_dateTo',
                    'sanitize' => 'string',
                    'example' => '2025-01-31T23:59:59'
                ],
                // Custom method: getList filter, getForSelect
                'type' => [
                    'type' => 'string',
                    'description' => 'rest_param_pvd_type',
                    'enum' => ['SIP', 'IAX'],
                    'sanitize' => 'string',
                    'example' => 'SIP'
                ],
                'registered' => [
                    'type' => 'boolean',
                    'description' => 'rest_param_pvd_registered',
                    'sanitize' => 'bool',
                    'example' => true
                ],
                // Custom method: updateStatus
                'action' => [
                    'type' => 'string',
                    'description' => 'rest_param_pvd_action',
                    'enum' => ['register', 'unregister', 'refresh'],
                    'required' => true,
                    'sanitize' => 'string',
                    'example' => 'register'
                ],
                // Aliases for compatibility (from/to → dateFrom/dateTo)
                'from' => [
                    'type' => 'string',
                    'format' => 'date-time',
                    'description' => 'rest_param_pvd_from',
                    'sanitize' => 'string',
                    'example' => '2025-10-01T00:00:00Z'
                ],
                'to' => [
                    'type' => 'string',
                    'format' => 'date-time',
                    'description' => 'rest_param_pvd_to',
                    'sanitize' => 'string',
                    'example' => '2025-10-08T23:59:59Z'
                ]
            ]
        ];
    }

    // getSanitizationRules() inherited from AbstractDataStructure
    // Auto-generated from getParameterDefinitions() - Single Source of Truth
}
