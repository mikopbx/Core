<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\Common\Library;

use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\PbxSettings;
use Phalcon\Db\Adapter\Pdo\Sqlite;
use Throwable;

/**
 * Main database connection that publishes changed settings to Redis after a successful commit.
 *
 * The Phalcon commitTransaction event cannot do it: it fires before the PDO commit (#1462).
 */
class MainDatabaseConnection extends Sqlite
{
    public function commit(bool $nesting = true): bool
    {
        $result = parent::commit($nesting);

        // A nested commit leaves the outer transaction open
        if (!$this->isUnderTransaction()) {
            try {
                PbxSettings::flushPendingCacheUpdates();
            } catch (Throwable $e) {
                // The data is committed: a cache failure must not look like a failed save
                CriticalErrorsHandler::handleExceptionWithSyslog($e);
            }
        }

        return $result;
    }
}
