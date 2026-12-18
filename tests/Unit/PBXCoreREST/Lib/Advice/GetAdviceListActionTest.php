<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Advice;

use MikoPBX\Common\Providers\EventBusProvider;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Core\Workers\WorkerPrepareAdvice;
use MikoPBX\PBXCoreREST\Lib\Advice\GetAdviceListAction;
use MikoPBX\Tests\Unit\AbstractUnitTest;
use Phalcon\Di\Di;

/**
 * Regression for mikopbx/Core#1353: Phalcon cache get() returns false when the key expires
 * between its has() and GET. foreach on false threw, so the advice list was not published.
 */
class GetAdviceListActionTest extends AbstractUnitTest
{
    public function testFalseCacheValueIsSkippedAndValidAdviceIsPublished(): void
    {
        $validKey = WorkerPrepareAdvice::getCacheKey(WorkerPrepareAdvice::ARR_ADVICE_TYPES[0]['type']);
        $message = ['messageTpl' => 'adv_TestMessage', 'messageParams' => []];

        $cache = new class ($validKey, $message) {
            public function __construct(private string $validKey, private array $message)
            {
            }

            public function get(string $key): mixed
            {
                return $key === $this->validKey ? ['warning' => [$this->message, 'WebAdminPassword']] : false;
            }
        };
        $eventBus = new class {
            public array $published = [];

            public function publish(string $channel, array $data): void
            {
                $this->published[] = [$channel, $data];
            }
        };

        $di = Di::getDefault();
        $di->setShared(ManagedCacheProvider::SERVICE_NAME, $cache);
        $di->setShared(EventBusProvider::SERVICE_NAME, $eventBus);

        // Production runs under Whoops, which turns the foreach warning into an exception
        set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
            throw new \ErrorException($message, 0, $severity, $file, $line);
        });
        try {
            $res = GetAdviceListAction::main();
        } finally {
            restore_error_handler();
        }

        $expected = ['warning' => [$message, 'WebAdminPassword']];
        $this->assertTrue($res->success);
        $this->assertSame($expected, $res->data['advice']);
        $this->assertCount(1, $eventBus->published);
        $this->assertSame('advice', $eventBus->published[0][0]);
        $this->assertSame($expected, $eventBus->published[0][1]['data']['advice']);
    }
}
