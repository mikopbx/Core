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

namespace MikoPBX\Core\System;

/**
 * Commands that apply ID_WWW_USER and ID_WWW_GROUP to the www account.
 *
 * Separate from ContainerEntrypoint, which starts the PBX as soon as its file is loaded.
 */
final class ContainerWwwIds
{
    /** Virtual filesystems and user data: never part of the image. */
    private const array NOT_IMAGE_PATHS = ['/proc', '/sys', '/dev', '/cf', '/storage'];

    /** The kernel reserves 2^32-1 as "no id", larger values wrap around. */
    private const int MAX_ID = 4294967294;

    /**
     * @return string The id without leading zeros, an empty string when it is not in 1..MAX_ID.
     */
    public static function normalizeId(string $value): string
    {
        $id = ctype_digit($value) ? (int)$value : 0;
        return $id > 0 && $id <= self::MAX_ID ? (string)$id : '';
    }

    /**
     * @param string $mountInfo Content of /proc/self/mountinfo.
     * @return array<int, string> Mount points except the root filesystem.
     */
    public static function mountPoints(string $mountInfo): array
    {
        $points = [];
        foreach (explode("\n", $mountInfo) as $line) {
            $point = explode(' ', $line)[4] ?? '/';
            if ($point !== '/') {
                // The kernel writes spaces and backslashes as octal escapes
                $points[] = stripcslashes($point);
            }
        }
        return $points;
    }

    /**
     * Image files stay with root when www takes an id that the image build has used.
     *
     * Mount points are pruned by name: find -xdev still reports the mount point itself, and it can be
     * a directory of the host.
     *
     * @param array<int, string> $mountPoints
     * @return array<int, string>
     */
    public static function keepImageFilesWithRoot(
        string $userId,
        string $groupId,
        array $mountPoints,
        string $root = '/'
    ): array {
        $find = Util::which('find');
        $skip = [];
        foreach (array_unique([...self::NOT_IMAGE_PATHS, ...$mountPoints]) as $path) {
            // find reads the value of -path as a pattern
            $skip[] = '-path ' . escapeshellarg(addcslashes($path, '\\*?['));
        }
        // A file that disappears meanwhile is not a failure
        $base = "$find " . escapeshellarg($root) . ' -ignore_readdir_race \( ' . implode(' -o ', $skip) . ' \) -prune -o';
        $commands = [];
        if ($userId !== '') {
            $commands[] = "$base -user $userId -exec " . Util::which('chown') . ' -h 0 {} +';
        }
        if ($groupId !== '') {
            $commands[] = "$base -group $groupId -exec " . Util::which('chgrp') . ' -h 0 {} +';
        }
        return $commands;
    }

    /**
     * Gives the files of www to its new uid. Run the commands before the account is changed.
     *
     * Volumes hold the uid of the image or, when the requested id has changed, the previous one. The owner of
     * the database directory tells the latter. The directory itself is left out: prepareDatabase() gives it to
     * www afterwards, so an interrupted run still finds the previous uid on the next start.
     *
     * @param int|false $databaseDirOwner False when the directory does not exist yet.
     * @return array<int, string>
     */
    public static function moveFilesToNewUser(
        string $currentUserId,
        string $newUserId,
        int|false $databaseDirOwner,
        string $databaseDir
    ): array {
        $find = Util::which('find');
        $skip = '-not -path ' . escapeshellarg($databaseDir);
        $chown = '-exec ' . Util::which('chown') . " -h $newUserId {} +";
        $commands = ["$find / -not -path '/proc/*' -not -path '/sys/*' $skip -user $currentUserId $chown"];
        if ($databaseDirOwner > 0 && !in_array((string)$databaseDirOwner, [$currentUserId, $newUserId], true)) {
            $commands[] = "$find /cf /storage $skip -user $databaseDirOwner $chown";
        }
        return $commands;
    }
}
