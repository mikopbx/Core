<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerModelsEvents\Actions;

use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\UpdatePasskeysLoginAction;
use PDO;
use PDOException;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;

/**
 * #1518: a write made while a SELECT is still open fails at once with "database is locked".
 * The action must wait for busy_timeout instead.
 * Runs in the PBX container: needs the application DI and its database.
 */
final class UpdatePasskeysLoginLockTest extends TestCase
{
    private const int BUSY_TIMEOUT_MS = 300;
    private const string OLD_LOGIN = 'lock-test-1518';

    private ?PDO $writer = null;

    protected function tearDown(): void
    {
        $this->writer = null; // closing the connection releases its write lock
        $db = Di::getDefault()->get('db');
        $db->execute('PRAGMA busy_timeout=5000');
        $db->execute("DELETE FROM m_UserPasskeys WHERE login LIKE '" . self::OLD_LOGIN . "%'");
    }

    public function testLoginUpdateWaitsForForeignWriter(): void
    {
        require_once 'Globals.php';
        $di = Di::getDefault();
        $db = $di->get('db');

        $this->writer = new PDO('sqlite:' . $di->getShared('config')->path('database.dbfile'));
        $this->writer->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->writer->exec('PRAGMA busy_timeout=5000');
        $insert = $this->writer->prepare(
            "INSERT INTO m_UserPasskeys (login, credential_id, public_key, counter, name, created_at)"
            . " VALUES (?, ?, 'key', 0, 'test', '2026-12-26')"
        );
        $insert->execute([self::OLD_LOGIN, self::OLD_LOGIN . '-a']);
        $insert->execute([self::OLD_LOGIN, self::OLD_LOGIN . '-b']);

        $db->execute('PRAGMA busy_timeout=' . self::BUSY_TIMEOUT_MS);
        $this->writer->exec('BEGIN IMMEDIATE');
        $start = microtime(true);
        try {
            (new UpdatePasskeysLoginAction())->execute([[
                'recordId' => PbxSettings::WEB_ADMIN_LOGIN,
                'changedFields' => ['value' => ['old' => self::OLD_LOGIN, 'new' => self::OLD_LOGIN . '-new']],
            ]]);
            self::fail('The write lock is held, the update cannot succeed');
        } catch (PDOException $e) {
            $waitedMs = (microtime(true) - $start) * 1000;
            self::assertStringContainsString('database is locked', $e->getMessage());
            self::assertGreaterThanOrEqual(self::BUSY_TIMEOUT_MS * 0.8, $waitedMs, 'busy_timeout was not applied');
        }
    }
}
