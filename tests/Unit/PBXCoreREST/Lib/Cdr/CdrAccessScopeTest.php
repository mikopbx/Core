<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\Cdr;

use MikoPBX\Common\Models\CallDetailRecords;
use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Core\Workers\Libs\WorkerCallEvents\DeleteCDR;
use MikoPBX\PBXCoreREST\Lib\Cdr\CdrAccessScope;
use MikoPBX\PBXCoreREST\Lib\Cdr\DeleteRecordAction;
use MikoPBX\PBXCoreREST\Lib\Cdr\GetListAction;
use MikoPBX\PBXCoreREST\Lib\Cdr\GetMetadataAction;
use MikoPBX\PBXCoreREST\Lib\Cdr\GetRecordAction;
use MikoPBX\PBXCoreREST\Lib\Cdr\GetStatsByProviderAction;
use Phalcon\Db\Adapter\Pdo\Sqlite;
use Phalcon\Di\Di;
use Phalcon\Di\FactoryDefault;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use RuntimeException;

/**
 * GHSA-7gqh-7qm3-8gj5: module CDR filters apply to every REST path which reads or deletes records.
 *
 * The session of the restricted role sees calls of extension 201 only.
 * linkedid mikopbx-mixed has a hidden earliest leg (id 2) and a visible one (id 3).
 */
class CdrAccessScopeTest extends TestCase
{
    private const array RESTRICTED = ['role' => 'UsersUIRoleID1', 'user_name' => 'operator'];
    private const array ADMIN = ['role' => 'admins', 'user_name' => 'admin'];

    private object $module;

    protected function setUp(): void
    {
        $di = new FactoryDefault\Cli();
        Di::reset();
        Di::setDefault($di);

        $db = new Sqlite(['dbname' => ':memory:']);
        $columns = [];
        foreach (array_keys(get_class_vars(CallDetailRecords::class)) as $name) {
            $columns[$name] = "\"{$name}\" TEXT DEFAULT ''";
        }
        $columns['id'] = '"id" INTEGER PRIMARY KEY';
        $db->execute('CREATE TABLE cdr_general (' . implode(',', $columns) . ')');
        $rows = [
            [1, 'mikopbx-own', '2026-01-01 10:00:00', '201', '202', '/monitor/own.mp3'],
            [2, 'mikopbx-mixed', '2026-01-02 10:00:00', '9901', '9902', '/monitor/shared.wav'],
            [3, 'mikopbx-mixed', '2026-01-02 10:00:05', '9901', '201', '/monitor/shared.mp3'],
            [4, 'mikopbx-foreign', '2026-01-03 10:00:00', '9901', '9902', ''],
        ];
        foreach ($rows as [$id, $linkedid, $start, $src, $dst, $file]) {
            $db->execute(
                'INSERT INTO cdr_general (id, linkedid, start, src_num, dst_num, recordingfile, duration, billsec)'
                . ' VALUES (?,?,?,?,?,?,10,5)',
                [$id, $linkedid, $start, $src, $dst, $file]
            );
        }
        $di->setShared('dbCDR', $db);

        // Response formatting looks up where each recording is stored
        $storage = new Sqlite(['dbname' => ':memory:']);
        $storage->execute(
            'CREATE TABLE m_RecordingStorage (id INTEGER PRIMARY KEY, recordingfile TEXT, storage_location TEXT,'
            . ' s3_key TEXT, uploaded_at TEXT, file_size INTEGER)'
        );
        $di->setShared('dbRecordingStorage', $storage);
        $di->setShared('logger', new class {
            public function __call(string $name, array $arguments): void
            {
            }
        });

        // CallDetailRecords::initialize() asks for enabled modules: there is no main database
        // or Redis here, so settings fall back to defaults and the module list comes from the cache
        $di->setShared('managedCache', new class {
            public function getAdapter(): object
            {
                // Not a \Redis, so settings skip the cache; model events only list and delete keys
                return new class {
                    /** @return string[] */
                    public function keys(string $pattern): array
                    {
                        return [];
                    }
                };
            }

            public function getPrefix(): string
            {
                return '';
            }

            /** @return array<int, array<string, string>> */
            public function get(string $key): array
            {
                return [['uniqid' => 'ModuleAbsent']];
            }
        });
        $errorHandler = new class {
            public function captureException(\Throwable $e): void
            {
            }

            public function handleException(\Throwable $e): void
            {
            }
        };
        $di->setShared('sentryErrorHandler', $errorHandler);
        $di->setShared('whoopsErrorHandler', $errorHandler);
        $di->setShared('config', new \Phalcon\Config\Config(['core' => ['modulesDir' => sys_get_temp_dir()]]));

        $this->module = new class {
            public string $mode = 'selected';

            public function getMethodPriority(string $method): int
            {
                return 0;
            }

            public function applyACLFiltersToCDRQuery(array &$parameters, array $sessionContext = []): void
            {
                if (($sessionContext['role'] ?? 'admins') === 'admins') {
                    return;
                }
                if ($this->mode === 'broken') {
                    throw new RuntimeException('filter failure');
                }
                $parameters['bind']['filteredExtensions'] = ['201'];
                $parameters['conditions'] = 'src_num IN ({filteredExtensions:array})'
                    . ' OR dst_num IN ({filteredExtensions:array})';
            }
        };
        // DI rebinds $this inside a service closure
        $module = $this->module;
        $di->setShared(PBXConfModulesProvider::SERVICE_NAME, fn () => [$module]);
    }

    public function testGroupedListHidesForeignLegs(): void
    {
        $result = GetListAction::main(['linkedid' => 'mikopbx-mixed'], self::RESTRICTED);

        $this->assertTrue($result->success, json_encode($result->messages));
        $this->assertSame(1, $result->data['pagination']['total']);
        $records = $result->data['records'][0]['records'];
        $this->assertSame([3], array_column($records, 'id'));
    }

    public function testListTotalsAndPaging(): void
    {
        $data = ['dateFrom' => '2026-01-01', 'dateTo' => '2026-01-31', 'limit' => 1, 'offset' => 1];

        $grouped = GetListAction::main($data, self::RESTRICTED);
        $this->assertTrue($grouped->success, json_encode($grouped->messages));
        $this->assertSame(2, $grouped->data['pagination']['total']);
        $this->assertSame('mikopbx-own', $grouped->data['records'][0]['linkedid']);

        $admin = GetListAction::main($data, self::ADMIN);
        $this->assertSame(3, $admin->data['pagination']['total']);
        $this->assertSame('mikopbx-mixed', $admin->data['records'][0]['linkedid']);
        $this->assertCount(2, $admin->data['records'][0]['records']);

        $flat = GetListAction::main(['grouped' => 'false', 'search' => '990'], self::RESTRICTED);
        $this->assertTrue($flat->success, json_encode($flat->messages));
        $this->assertSame(1, $flat->data['pagination']['total']);
        $this->assertSame([3], array_column($flat->data['records'], 'id'));
    }

    public function testEverySortFieldWorksInGroupedMode(): void
    {
        $fields = ['id', 'start', 'linkedid', 'src_num', 'dst_num', 'did', 'disposition', 'duration', 'billsec'];
        foreach ($fields as $field) {
            $result = GetListAction::main(['sort' => $field, 'dateFrom' => '2026-01-01'], self::RESTRICTED);
            $this->assertTrue($result->success, $field . ' ' . json_encode($result->messages));
            $this->assertCount(2, $result->data['records'], $field);
        }
    }

    public function testRecordLookupRespectsFilter(): void
    {
        $this->assertSame(404, GetRecordAction::main('2', self::RESTRICTED)->httpCode);
        $this->assertSame(404, GetRecordAction::main('mikopbx-foreign', self::RESTRICTED)->httpCode);
        $this->assertSame(3, GetRecordAction::main('mikopbx-mixed', self::RESTRICTED)->data['id']);
        $this->assertSame(200, GetRecordAction::main('4', self::ADMIN)->httpCode);
        $this->assertSame(200, GetRecordAction::main('4', [])->httpCode);
    }

    public function testDeleteIsRejectedBeforeDispatch(): void
    {
        $this->assertSame(404, DeleteRecordAction::main('2', [], self::RESTRICTED)->httpCode);
        $this->assertSame(404, DeleteRecordAction::main('mikopbx-foreign', [], self::RESTRICTED)->httpCode);
        $this->assertSame(403, DeleteRecordAction::main('mikopbx-mixed', [], self::RESTRICTED)->httpCode);
        $this->assertSame(4, (int)CallDetailRecords::count());
    }

    public function testWorkerDeletesAllowedRowsOnly(): void
    {
        $reply = json_decode(DeleteCDR::execute([
            'id' => 'mikopbx-mixed',
            'isLinkedId' => true,
            'restricted' => true,
            'allowedIds' => [3],
        ]), true);

        $this->assertTrue($reply['success']);
        $this->assertSame(
            [1, 2, 4],
            array_map('intval', array_column(CallDetailRecords::find(['order' => 'id'])->toArray(), 'id'))
        );
    }

    public function testWorkerRejectsEmptyAllowList(): void
    {
        $reply = json_decode(DeleteCDR::execute(['id' => '1', 'restricted' => true, 'allowedIds' => []]), true);

        $this->assertFalse($reply['success']);
        $this->assertSame(4, (int)CallDetailRecords::count());
    }

    public function testRecordingSharedWithKeptRowIsDetected(): void
    {
        $method = new ReflectionMethod(DeleteCDR::class, 'isRecordingShared');

        $this->assertTrue($method->invoke(null, '/monitor/shared.mp3', [3]));
        $this->assertFalse($method->invoke(null, '/monitor/shared.mp3', [2, 3]));
        $this->assertFalse($method->invoke(null, '/monitor/own.mp3', [1]));
    }

    public function testMetadataCoversVisibleRecordsOnly(): void
    {
        $result = GetMetadataAction::main([], self::RESTRICTED);

        $this->assertTrue($result->success, json_encode($result->messages));
        $this->assertSame(2, $result->data['sampleSize']);
        $this->assertSame('2026-01-02 10:00:05', $result->data['latestDate']);
    }

    public function testStatsAreForbiddenForRestrictedSession(): void
    {
        $this->assertSame(403, GetStatsByProviderAction::main([], self::RESTRICTED)->httpCode);
    }

    public function testBrokenFilterHidesEverything(): void
    {
        $this->module->mode = 'broken';

        $this->assertSame(404, GetRecordAction::main('1', self::RESTRICTED)->httpCode);
        $this->assertSame(200, GetRecordAction::main('1', self::ADMIN)->httpCode);
    }

    public function testReusedPlaceholderHidesEverything(): void
    {
        $scope = CdrAccessScope::fromSession(self::RESTRICTED);
        $query = $scope->applyTo([
            'conditions' => 'id = :filteredExtensions:',
            'bind' => ['filteredExtensions' => 4],
        ]);

        $this->assertNull(CallDetailRecords::findFirst($query));
    }
}
