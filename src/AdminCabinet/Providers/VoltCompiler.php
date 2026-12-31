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

namespace MikoPBX\AdminCabinet\Providers;

use Phalcon\Mvc\View\Engine\Volt\Compiler;

/**
 * Volt compiler that publishes compiled templates atomically.
 *
 * php-fpm workers may compile the same template at the same time. A plain write
 * lets them mix their output in one file, and the template stays broken.
 *
 * @package MikoPBX\AdminCabinet\Providers
 */
class VoltCompiler extends Compiler
{
    /**
     * Writes to a unique file in the same directory, then renames it over the target.
     *
     * @param string $filename Compiled template path.
     * @param mixed $data Compiled template.
     * @param int $flags Flags for file_put_contents.
     * @param resource|null $context Stream context.
     * @return int|false Written bytes, false on failure as in the parent method.
     */
    protected static function phpFilePutContents(
        string $filename,
        $data,
        int $flags = 0,
        $context = null
    ): int|false {
        // Not derived from the target name, which may already be at the 255-byte limit
        $temporary = dirname($filename) . '/' . bin2hex(random_bytes(8)) . '.tmp';
        $written = file_put_contents($temporary, $data, $flags, $context);
        if ($written === false || !rename($temporary, $filename)) {
            if (is_file($temporary)) {
                unlink($temporary);
            }
            return false;
        }
        return $written;
    }
}
