<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Workers;

use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use MikoPBX\PBXCoreREST\Lib\SystemManagementProcessor;

/**
 * System processor whose every call fails with an SQLite lock error (#1457).
 */
final class LockedSystemProcessorFixture extends SystemManagementProcessor
{
    public static int $calls = 0;

    public static function callBack(array $request): PBXApiResult
    {
        self::$calls++;
        throw new \PDOException('SQLSTATE[HY000]: General error: 5 database is locked');
    }
}
