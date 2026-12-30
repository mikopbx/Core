<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Services;

use MikoPBX\PBXCoreREST\Lib\AsteriskManagersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\AsteriskRestUsersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\EmployeesManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\ProvidersManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\SysLogsManagementProcessor;
use MikoPBX\PBXCoreREST\Lib\SIPStackProcessor;
use MikoPBX\PBXCoreREST\Services\ApiKeyPermissionChecker;
use MikoPBX\PBXCoreREST\Services\SecretAccessPolicy;
use PHPUnit\Framework\TestCase;

/**
 * GHSA-xf6q-cf9m-2mcc: a restricted API key reads a stored credential only with
 * `write` on the resource that owns it.
 */
class SecretAccessPolicyTest extends TestCase
{
    /**
     * @param array<string, string> $allowedPaths
     * @return array<string, mixed>
     */
    private function keyData(array $allowedPaths, string $full = '0'): array
    {
        return [
            'id' => 99,
            'full_permissions' => $full,
            'allowed_paths' => json_encode($allowedPaths),
        ];
    }

    /**
     * @param array<string, mixed> $keyData
     */
    private function check(array $keyData, string $path, string $method = 'GET'): bool
    {
        return (new ApiKeyPermissionChecker())->checkPermission((object)$keyData, $path, $method);
    }

    public function testGetSecretDeniedForReadKeyOnSip(): void
    {
        $key = $this->keyData(['/api/v3/sip' => 'read']);
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
    }

    public function testGetSecretDeniedForWriteKeyOnSipOnly(): void
    {
        // /sip writes are status operations (forceCheck, clearAuthFailureStats), not secret changes
        $key = $this->keyData(['/api/v3/sip' => 'write']);
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
    }

    public function testGetSecretDeniedForReadOnEmployees(): void
    {
        $key = $this->keyData(['/api/v3/sip' => 'read', '/api/v3/employees' => 'read']);
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
    }

    public function testGetSecretAllowedWithWriteOnEmployees(): void
    {
        $key = $this->keyData(['/api/v3/sip' => 'read', '/api/v3/employees' => 'write']);
        $this->assertTrue($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
        $this->assertTrue($this->check($key, '/pbxcore/api/v3/sip/200:getSecret/?x=1'));
    }

    public function testGetSecretStillNeedsAccessToSip(): void
    {
        $key = $this->keyData(['/api/v3/employees' => 'write']);
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
    }

    public function testGetSecretCaseVariantAndHeadAreCovered(): void
    {
        $key = $this->keyData(['/api/v3/sip' => 'write']);
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:GETSECRET'));
        $this->assertFalse($this->check($key, '/pbxcore/api/v3/sip/200:getSecret', 'HEAD'));
    }

    public function testFullPermissionsKeyKeepsAccess(): void
    {
        $key = $this->keyData([], '1');
        $this->assertTrue($this->check($key, '/pbxcore/api/v3/sip/200:getSecret'));
    }

    public function testOtherReadMethodsAreNotCaughtByPrefix(): void
    {
        // getLogsList must not be treated as getLogs/getSecret-like by prefix
        $key = $this->keyData(['/api/v3/syslog' => 'read', '/api/v3/sip' => 'read']);
        $this->assertTrue($this->check($key, '/pbxcore/api/v3/syslog:getLogsList'));
        $this->assertTrue($this->check($key, '/pbxcore/api/v3/sip/200:getStatus'));
        $this->assertNull(SecretAccessPolicy::sensitiveMethodOwner('/api/v3/sip/200:getSecretStats'));
    }

    public function testGrantedOwners(): void
    {
        $owners = SecretAccessPolicy::grantedOwners($this->keyData([
            '/api/v3/employees' => 'read',
            '/api/v3/asterisk-managers' => 'write',
            '/api/v3/sip-providers' => 'write',
            '/api/v3/providers' => 'write',
        ]));
        $this->assertSame(
            [SecretAccessPolicy::ASTERISK_MANAGERS, SecretAccessPolicy::SIP_PROVIDERS],
            $owners
        );
    }

    public function testReadOnSyslogOpensOnlyOrdinaryLogs(): void
    {
        $this->assertTrue(SecretAccessPolicy::filtersProcessor(SysLogsManagementProcessor::class));
        $context = fn(string $action): array => [
            SecretAccessPolicy::CONTEXT_KEY => SecretAccessPolicy::grantedOwners(
                $this->keyData(['/api/v3/syslog' => $action])
            ),
        ];

        foreach (['system/messages', 'php/php-error.log', 'nginx/tcpDump.log'] as $file) {
            $this->assertTrue(SecretAccessPolicy::mayReadLogFile($context('read'), $file), $file);
        }
        $sensitive = [
            'tcpDump/eth0.pcap',
            'tcpDump/eth0_out.log',
            'debug-mikopbx-queries.log',
            'debug-cdr-queries.log',
            'debug-recording-storage-queries.log',
            'ModuleExample/db/queries.log',
            'ModuleExample/db/queries.log.2.gz',
        ];
        foreach ($sensitive as $file) {
            $this->assertFalse(SecretAccessPolicy::mayReadLogFile($context('read'), $file), $file);
            $this->assertTrue(SecretAccessPolicy::mayReadLogFile($context('write'), $file), $file);
            $this->assertTrue(SecretAccessPolicy::mayReadLogFile([], $file), "no API key: $file");
        }
    }

    public function testIsRestrictedKey(): void
    {
        $this->assertTrue(SecretAccessPolicy::isRestrictedKey(['full_permissions' => '0']));
        $this->assertTrue(SecretAccessPolicy::isRestrictedKey([]));
        $this->assertFalse(SecretAccessPolicy::isRestrictedKey(['full_permissions' => '1']));
        // Must agree with ApiKeyPermissionChecker, which only accepts the string '1'
        $this->assertTrue(SecretAccessPolicy::isRestrictedKey(['full_permissions' => 1]));
        $this->assertTrue(SecretAccessPolicy::isRestrictedKey(['full_permissions' => true]));
        $this->assertFalse(
            (new ApiKeyPermissionChecker())->checkPermission(
                (object)['id' => 1, 'full_permissions' => 1, 'allowed_paths' => ''],
                '/pbxcore/api/v3/employees',
                'GET'
            )
        );
    }

    public function testNonStringFullPermissionsGrantsNoOwners(): void
    {
        foreach ([1, true] as $value) {
            $keyData = [
                'id' => 99,
                'full_permissions' => $value,
                'allowed_paths' => json_encode(['/api/v3/employees' => 'read']),
            ];
            $this->assertTrue(SecretAccessPolicy::isRestrictedKey($keyData));
            $this->assertSame([], SecretAccessPolicy::grantedOwners($keyData), var_export($value, true));
        }
    }

    public function testFiltersProcessor(): void
    {
        $this->assertTrue(SecretAccessPolicy::filtersProcessor(EmployeesManagementProcessor::class));
        $this->assertTrue(SecretAccessPolicy::filtersProcessor('\\' . ProvidersManagementProcessor::class));
        $this->assertFalse(SecretAccessPolicy::filtersProcessor('MikoPBX\\PBXCoreREST\\Lib\\CdrManagementProcessor'));
        $this->assertFalse(SecretAccessPolicy::filtersProcessor(''));
    }

    public function testPaginatedListShapesAreFiltered(): void
    {
        foreach (['data', 'items'] as $listKey) {
            $data = $this->redact(EmployeesManagementProcessor::class, [], [
                $listKey => [
                    ['id' => '1', 'sip_secret' => 'a'],
                    ['id' => '2', 'sip_secret' => 'b'],
                ],
                'total' => 2,
            ]);
            $this->assertArrayNotHasKey('sip_secret', $data[$listKey][0], $listKey);
            $this->assertArrayNotHasKey('sip_secret', $data[$listKey][1], $listKey);
            $this->assertSame(2, $data['total']);
        }

        $data = $this->redact(EmployeesManagementProcessor::class, [SecretAccessPolicy::EMPLOYEES], [
            'items' => [['id' => '1', 'sip_secret' => 'a']],
        ]);
        $this->assertSame('a', $data['items'][0]['sip_secret']);
    }

    public function testEmptyListIsUntouched(): void
    {
        $this->assertSame([], $this->redact(EmployeesManagementProcessor::class, [], []));
    }

    /**
     * @param list<string>|null $owners
     * @param array<mixed> $data
     * @return array<mixed>
     */
    private function redact(string $processor, ?array $owners, array $data): array
    {
        $request = ['processor' => $processor, 'sessionContext' => ['auth_type' => 'bearer_token']];
        if ($owners !== null) {
            $request['sessionContext'][SecretAccessPolicy::CONTEXT_KEY] = $owners;
        }
        return SecretAccessPolicy::redact($request, ['result' => true, 'data' => $data])['data'];
    }

    public function testRecordFieldsRemovedWithoutOwnerWrite(): void
    {
        $cases = [
            [EmployeesManagementProcessor::class, 'sip_secret'],
            [AsteriskManagersManagementProcessor::class, 'secret'],
            [AsteriskRestUsersManagementProcessor::class, 'password'],
            [SIPStackProcessor::class, 'secret'],
        ];
        foreach ($cases as [$processor, $field]) {
            $data = $this->redact($processor, [], ['id' => '1', $field => 'S3cret']);
            $this->assertArrayNotHasKey($field, $data, $processor);
            $this->assertSame('1', $data['id']);
        }
    }

    public function testRecordFieldsKeptWithOwnerWrite(): void
    {
        $data = $this->redact(
            EmployeesManagementProcessor::class,
            [SecretAccessPolicy::EMPLOYEES],
            ['id' => '1', 'sip_secret' => 'S3cret']
        );
        $this->assertSame('S3cret', $data['sip_secret']);

        // a leading backslash in the envelope does not bypass the map
        $data = $this->redact('\\' . EmployeesManagementProcessor::class, [], ['sip_secret' => 'S3cret']);
        $this->assertArrayNotHasKey('sip_secret', $data);
    }

    public function testUnrestrictedCallerIsNotFiltered(): void
    {
        $data = $this->redact(EmployeesManagementProcessor::class, null, ['sip_secret' => 'S3cret']);
        $this->assertSame('S3cret', $data['sip_secret']);
    }

    public function testProviderSecretFollowsProviderType(): void
    {
        $sip = ['id' => 'SIP-1', 'type' => 'SIP', 'secret' => 'S3cret'];
        $iax = ['id' => 'IAX-1', 'type' => 'IAX', 'secret' => 'S3cret'];

        $data = $this->redact(ProvidersManagementProcessor::class, [SecretAccessPolicy::SIP_PROVIDERS], $sip);
        $this->assertSame('S3cret', $data['secret']);

        $data = $this->redact(ProvidersManagementProcessor::class, [SecretAccessPolicy::SIP_PROVIDERS], $iax);
        $this->assertArrayNotHasKey('secret', $data);

        $data = $this->redact(ProvidersManagementProcessor::class, [SecretAccessPolicy::IAX_PROVIDERS], $iax);
        $this->assertSame('S3cret', $data['secret']);

        $data = $this->redact(
            ProvidersManagementProcessor::class,
            [SecretAccessPolicy::SIP_PROVIDERS, SecretAccessPolicy::IAX_PROVIDERS],
            ['secret' => 'S3cret']
        );
        $this->assertArrayNotHasKey('secret', $data, 'Unknown type never reveals the secret');
    }

    public function testListOfRecordsIsFiltered(): void
    {
        $data = $this->redact(AsteriskManagersManagementProcessor::class, [], [
            ['id' => '1', 'secret' => 'a'],
            ['id' => '2', 'secret' => 'b'],
        ]);
        $this->assertArrayNotHasKey('secret', $data[0]);
        $this->assertArrayNotHasKey('secret', $data[1]);
    }

    public function testOtherProcessorsUntouched(): void
    {
        $data = $this->redact('MikoPBX\\PBXCoreREST\\Lib\\CdrManagementProcessor', [], ['secret' => 'x']);
        $this->assertSame('x', $data['secret']);
    }
}
