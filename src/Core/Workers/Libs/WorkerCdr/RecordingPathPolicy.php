<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCdr;

/** Whether a CDR recording path refers to audio that exists or will exist. */
final class RecordingPathPolicy
{
    /** Same threshold as WorkerWav2Webm: a WAV holding only its 44-byte header carries no audio. */
    public const int MIN_SOURCE_BYTES = 100;

    private const array SOURCE_EXTENSIONS = ['wav', 'wav16', 'wav48'];

    /**
     * A row keeps its recording path only when some audio is behind it: the converted file itself,
     * a source file with audio (stereo tracks included), or a copy already offloaded to S3 (the
     * local file is removed after upload, so its absence proves nothing). Header-only sources are
     * not audio: WorkerWav2Webm deletes them and never produces the .webm the path points to, so a
     * row left with such a path would reference a recording that never existed.
     *
     * @param string $path CDR recordingfile, any extension.
     * @param callable(string):int|false $sizeOf File size in bytes, false when the file is absent.
     * @param callable(string):bool $isOffloaded Whether the path was uploaded to S3.
     */
    public static function hasRecording(string $path, callable $sizeOf, callable $isOffloaded): bool
    {
        $path = trim($path);
        if ($path === '') {
            return false;
        }
        if ($sizeOf($path) !== false) {
            return true;
        }
        $base = self::withoutExtension($path);
        foreach (self::SOURCE_EXTENSIONS as $ext) {
            foreach ([$base . '.' . $ext, $base . '_in.' . $ext, $base . '_out.' . $ext] as $source) {
                $size = $sizeOf($source);
                if ($size !== false && $size >= self::MIN_SOURCE_BYTES) {
                    return true;
                }
            }
        }
        return $isOffloaded($path);
    }

    /** The path without its last extension, like Util::trimExtensionForFile() but without the dependency. */
    private static function withoutExtension(string $path): string
    {
        $dot = strrpos($path, '.');
        $slash = strrpos($path, '/');
        if ($dot === false || ($slash !== false && $dot < $slash)) {
            return $path;
        }
        return substr($path, 0, $dot);
    }
}
