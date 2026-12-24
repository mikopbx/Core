<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs\Generators;

use MikoPBX\Common\Models\Codecs;
use MikoPBX\Core\Asterisk\Configs\Generators\CodecSync;
use PDO;
use PDOException;
use Phalcon\Di\Di;
use PHPUnit\Framework\TestCase;

/**
 * #1503: a write made while a SELECT is still open fails at once with "database is locked",
 * so a factory reset stopped halfway. The codec reset must wait for busy_timeout instead.
 * Runs in the PBX container: needs the application DI and its database. Nothing is written to it.
 */
final class CodecSyncLockTest extends TestCase
{
    private const int BUSY_TIMEOUT_MS = 300;

    public function testCodecResetWaitsForForeignWriter(): void
    {
        require_once 'Globals.php';
        $di = Di::getDefault();
        self::assertGreaterThan(1, Codecs::count());
        $db = $di->get('db');
        $db->execute('PRAGMA busy_timeout=' . self::BUSY_TIMEOUT_MS);

        $writer = new PDO('sqlite:' . $di->getShared('config')->path('database.dbfile'));
        $writer->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $writer->exec('PRAGMA busy_timeout=5000');
        $writer->exec('BEGIN IMMEDIATE');
        $start = microtime(true);
        try {
            CodecSync::applyDefaultCodecSet();
            self::fail('The write lock is held, the codec reset cannot succeed');
        } catch (PDOException $e) {
            $waitedMs = (microtime(true) - $start) * 1000;
            self::assertStringContainsString('database is locked', $e->getMessage());
            self::assertGreaterThanOrEqual(self::BUSY_TIMEOUT_MS * 0.8, $waitedMs, 'busy_timeout was not applied');
        } finally {
            $writer->exec('ROLLBACK');
            $db->execute('PRAGMA busy_timeout=5000');
        }
    }
}
