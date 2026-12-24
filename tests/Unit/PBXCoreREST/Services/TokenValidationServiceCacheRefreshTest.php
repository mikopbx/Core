<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Services;

use MikoPBX\Common\Models\ApiKeys;
use MikoPBX\Common\Models\NetworkFilters;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\PBXCoreREST\Http\Request;
use MikoPBX\PBXCoreREST\Lib\ApiKeys\DeleteRecordAction;
use MikoPBX\PBXCoreREST\Lib\ApiKeys\SaveRecordAction;
use MikoPBX\PBXCoreREST\Services\TokenValidationService;
use MikoPBX\Tests\Unit\AbstractUnitTest;
use Phalcon\Di\Di;
use Phalcon\Events\Event;
use Phalcon\Events\Manager;

/**
 * A changed or deleted API key takes effect on the next request.
 *
 * Runs against the real managed cache (Redis) and the real database of the container.
 */
class TokenValidationServiceCacheRefreshTest extends AbstractUnitTest
{
    /** @var array<int, string> */
    private array $ids = [];
    private ?NetworkFilters $filter = null;

    public function setUp(): void
    {
        parent::setUp();
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REQUEST_URI'] = '/pbxcore/api/v3/employees';
        $_SERVER['REMOTE_ADDR'] = '192.0.2.10';
    }

    public function tearDown(): void
    {
        foreach ($this->ids as $id) {
            ApiKeys::findFirstById($id)?->delete();
        }
        $this->filter?->delete();
        TokenValidationService::clearCache();
        unset(
            $_SERVER['HTTP_AUTHORIZATION'],
            $_SERVER['REQUEST_METHOD'],
            $_SERVER['REQUEST_URI'],
            $_SERVER['REMOTE_ADDR']
        );
        parent::tearDown();
    }

    /**
     * @return array{string, string} token and record id
     */
    private function createKey(): array
    {
        $token = bin2hex(random_bytes(32));
        $res = SaveRecordAction::main([
            'description' => 'cache refresh test',
            'key' => $token,
            'full_permissions' => true,
            'httpMethod' => 'POST',
        ]);
        $this->assertTrue($res->success, 'API key was not created');
        $id = (string)$res->data['id'];
        $this->ids[] = $id;
        // Mark last_used_at as synced: the worker's write would lock the database during the test
        Di::getDefault()->getShared(ManagedCacheProvider::SERVICE_NAME)
            ->set('bearer_tokens:last_used:' . $id . ':sync', time(), 120);

        return [$token, $id];
    }

    private function isAccepted(string $token): bool
    {
        $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
        $request = new Request();
        $request->setRoutedPath($_SERVER['REQUEST_URI']);

        return (new TokenValidationService(Di::getDefault()))->validate($request)->isValid();
    }

    public function testDeletedKeyIsRefusedByNextRequest(): void
    {
        [$token, $id] = $this->createKey();
        [$otherToken] = $this->createKey();
        $this->assertTrue($this->isAccepted($token));
        $this->assertTrue($this->isAccepted($otherToken));

        $this->assertTrue(DeleteRecordAction::main($id)->success);

        $this->assertFalse($this->isAccepted($token), 'deleted key');
        $this->assertTrue($this->isAccepted($otherToken), 'other key');
    }

    public function testLostGenerationKeyDoesNotRestoreOldEntries(): void
    {
        $cache = Di::getDefault()->getShared(ManagedCacheProvider::SERVICE_NAME);
        $cache->delete('bearer_tokens:generation'); // as Redis eviction does
        [$token, $id] = $this->createKey();
        $cache->delete('bearer_tokens:generation');
        $this->assertTrue($this->isAccepted($token));

        $this->assertTrue(DeleteRecordAction::main($id)->success);
        $cache->delete('bearer_tokens:generation');

        $this->assertFalse($this->isAccepted($token), 'deleted key');
    }

    /**
     * @param array<string, mixed> $restriction
     */
    private function assertRestrictionAppliesToNextRequest(array $restriction): void
    {
        [$token, $id] = $this->createKey();
        $this->assertTrue($this->isAccepted($token));

        $res = SaveRecordAction::main(
            ['id' => $id, 'description' => 'cache refresh test', 'httpMethod' => 'PATCH'] + $restriction
        );
        $this->assertTrue($res->success, 'API key was not updated');

        $this->assertFalse($this->isAccepted($token));
    }

    public function testChangedPermissionsApplyToNextRequest(): void
    {
        $this->assertRestrictionAppliesToNextRequest(
            ['full_permissions' => false, 'allowed_paths' => ['/api/v3/extensions' => 'read']]
        );
    }

    public function testChangedNetworkFilterAppliesToNextRequest(): void
    {
        $this->filter = new NetworkFilters();
        $this->filter->permit = '198.51.100.0/24'; // does not contain REMOTE_ADDR
        $this->filter->deny = '0.0.0.0/0';
        $this->filter->description = 'cache refresh test';
        $this->assertTrue($this->filter->save());

        $this->assertRestrictionAppliesToNextRequest(['networkfilterid' => (string)$this->filter->id]);
    }

    public function testLookupOverlappingDeletionDoesNotCacheTheKeyAgain(): void
    {
        [$token, $id] = $this->createKey();

        // Delete the key while validate() is reading it from the database
        $modelsManager = Di::getDefault()->getShared('modelsManager');
        $events = $modelsManager->getEventsManager() ?? new Manager();
        $modelsManager->setEventsManager($events);
        $deleted = false;
        $events->attach('model:afterFetch', function (Event $event, $model) use (&$deleted, $id): void {
            if (!$deleted && $model instanceof ApiKeys && (string)$model->id === $id) {
                $deleted = true;
                $deleted = DeleteRecordAction::main($id)->success;
            }
        });

        $this->assertTrue($this->isAccepted($token), 'request that overlaps the deletion');
        $this->assertTrue($deleted, 'the key must be deleted during the lookup');
        $this->assertFalse($this->isAccepted($token), 'deleted key');
    }
}
