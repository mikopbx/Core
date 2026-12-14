<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

/**
 * Validates the display name a CDR row stores for its destination extension.
 *
 * Used where dst_name is set outside dial_create_chan:
 * - a pickup row is cloned from the intercepted party's leg (see
 *   {@see \MikoPBX\Core\Workers\Libs\WorkerCallEvents\ActionDialAnswer::fillPickUpCdr()}) and must
 *   be renamed after the extension that actually answered;
 * - a busy extension or one without contacts is never dialled
 *   (see {@see \MikoPBX\Core\Workers\Libs\WorkerCallEvents\ActionDialDstName}).
 */
final class DestinationNameResolver
{
    /**
     * Resolves the destination extension's display name.
     *
     * @param string   $dstNum Number of the destination extension.
     * @param callable  $lookup fn(string $number): string - resolves a display name from a
     *                          number (e.g. Extensions::getCidByPhoneNumber). By convention it
     *                          returns the number itself when the name is unknown.
     * @return string The extension's display name, or '' when it cannot be resolved.
     */
    public static function resolve(string $dstNum, callable $lookup): string
    {
        $dstNum = trim($dstNum);
        if ($dstNum === '') {
            return '';
        }

        return self::validate($dstNum, (string)$lookup($dstNum));
    }

    /**
     * Validates a display name already known for the destination extension, e.g. one an event
     * carried in.
     *
     * An empty name or the bare number means "no name available": return '' rather than keeping a
     * stale name (a pickup row's cloned one) or writing the number as a name.
     *
     * @param string $dstNum Number of the destination extension.
     * @param string $name   Display name candidate.
     * @return string The cleaned display name, or '' when it cannot be used.
     */
    public static function validate(string $dstNum, string $name): string
    {
        $name = trim($name);
        if ($name === '' || $name === trim($dstNum)) {
            return '';
        }

        return strip_tags($name);
    }
}
