<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2024 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\PBXCoreREST\Lib\Files;

use GuzzleHttp\Psr7\HttpFactory;
use GuzzleHttp\Psr7\UploadedFile;
use MikoPBX\Common\Providers\EventBusProvider;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Common\Providers\TranslationProvider;
use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Util;
use MikoPBX\PBXCoreREST\Lib\PBXApiResult;
use MikoPBX\PBXCoreREST\Workers\WorkerMergeUploadedFile;
use Phalcon\Di\Di;
use Phalcon\Di\Injectable;

/**
 *  Class UploadFile
 *  Process upload files by chunks.
 *
 * @package MikoPBX\PBXCoreREST\Lib\Files
 */
class UploadFileAction extends Injectable
{
    /**
     * Maximum new upload initiations per interval per IP
     */
    private const int MAX_UPLOAD_ATTEMPTS = 15;

    /**
     * Interval to reset upload attempt counter (seconds)
     */
    private const int UPLOAD_ATTEMPTS_INTERVAL = 300;

    /**
     * Longest directory name the storage file system accepts (NAME_MAX)
     */
    private const int MAX_UPLOAD_ID_LENGTH = 255;

    // MIME types allowed for different categories.
    // null = the category is known but the declared MIME is not checked. The
    // declared type is whatever the client OS maps the extension to, and these
    // categories already accepted an empty one, so a whitelist only refused
    // legitimate uploads (#1416: Linux desktops send application/vnd.efi.img
    // for .img, audio/vnd.wave for .wav, Firefox sends video/webm for .webm).
    // Their checks are the extension (AUDIO_EXTENSIONS / FIRMWARE_EXTENSION)
    // and, for sound, the post-merge magic bytes.
    private const ALLOWED_MIME_TYPES = [
        'sound' => null,
        'image' => [
            'image/jpeg',
            'image/png',
            'image/gif',
            'image/webp',
            'image/svg+xml',
            'image/bmp'
        ],
        'csv' => [
            'text/csv',
            'text/plain',
            'application/csv',
            'application/vnd.ms-excel'
        ],
        'archive' => [
            'application/zip',
            'application/x-zip-compressed',
            'application/gzip',
            'application/x-tar',
            'application/x-gzip'
        ],
        'firmware' => null,
    ];

    /** The only extension accepted for the firmware category. */
    private const FIRMWARE_EXTENSION = 'img';

    // Forbidden file extensions (executable files and scripts)
    private const FORBIDDEN_EXTENSIONS = [
        'php', 'php3', 'php4', 'php5', 'phtml', 'jsp', 'asp', 'aspx',
        'js', 'exe', 'bat', 'cmd', 'com', 'scr', 'vbs', 'ps1',
        'sh', 'bash', 'pl', 'py', 'rb', 'jar', 'class', 'war',
        'dll', 'so', 'dylib', 'msi', 'deb', 'rpm'
    ];

    /** Audio containers accepted by the sound-file conversion workflow. */
    private const AUDIO_EXTENSIONS = [
        'wav', 'mp3', 'ogg', 'opus', 'webm', 'm4a', 'aac', 'flac',
    ];

    // Expected MIME type prefixes from finfo_file() for each category.
    // Used to validate actual file content (magic bytes) after merge.
    // Categories not listed here skip magic bytes validation (too generic).
    private const MAGIC_BYTES_MIME_PREFIXES = [
        // libmagic reports audio-only WebM and MP4 (.m4a of any ftyp brand)
        // as video/webm and video/mp4.
        'sound' => ['audio/', 'application/ogg', 'video/webm', 'video/mp4'],
        'image' => ['image/'],
        'archive' => [
            'application/zip', 'application/x-zip', 'application/gzip',
            'application/x-gzip', 'application/x-tar', 'application/x-bzip2',
        ],
    ];

    /**
     * Process upload files by chunks.
     *
     * @param array $parameters The upload parameters.
     *
     * @return PBXApiResult An object containing the result of the API call.
     */
    public static function main(array $parameters): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;
        $di = Di::getDefault();
        if ($di === null) {
            $res->success = false;
            $res->messages[] = 'Dependency injector does not initialized';

            return $res;
        }

        // Rate limit new upload initiations (first chunk only)
        $clientIp = isset($parameters['clientIp']) && is_string($parameters['clientIp'])
            ? $parameters['clientIp'] : '';
        if (!empty($clientIp) && (int)($parameters['resumableChunkNumber'] ?? 0) === 1) {
            $cache = $di->getShared(ManagedCacheProvider::SERVICE_NAME);
            $remaining = self::checkUploadRateLimit($clientIp, $cache);
            if ($remaining <= 0) {
                $res->messages['error'][] = TranslationProvider::translate(
                    'auth_TooManyLoginAttempts',
                    ['interval' => self::UPLOAD_ATTEMPTS_INTERVAL]
                );
                $res->httpCode = 429;
                return $res;
            }
        }

        // Validate file type and security
        $category = $parameters['category'] ?? 'unknown';
        $mimeType = self::resolveMimeType($parameters);

        $validationResult = self::validateFileType(
            $parameters['resumableFilename'],
            $mimeType,
            $category
        );

        if (!$validationResult['valid']) {
            // Category, type and the error text echo client input: strip
            // control characters so a crafted value cannot forge log lines,
            // and cap the length so it cannot bloat the system log.
            $logMessage = sprintf(
                'Upload rejected (category "%s", type "%s"): %s',
                $category,
                $mimeType,
                $validationResult['error']
            );
            SystemMessages::sysLogMsg(
                'UploadFile',
                mb_strimwidth((string)preg_replace('/[\x00-\x1F\x7F]/', ' ', $logMessage), 0, 512, '...'),
                LOG_WARNING
            );
            $res->success = false;
            $res->messages['error'] = $validationResult['error'];
            return $res;
        }
        // Security: resumableIdentifier is HTTP-attacker-controlled and will
        // become part of filesystem + shell paths (via $chunks_dest_file,
        // $settings_file). Restrict it to a safe charset before any
        // interpolation. Empty / malformed values get a deterministic fallback
        // so a crafted request cannot target arbitrary directories.
        $rawIdentifier = (string)($parameters['resumableIdentifier'] ?? '');
        $safeIdentifier = preg_replace('/[^A-Za-z0-9._\-]/', '', $rawIdentifier);
        if ($safeIdentifier === '' || $safeIdentifier !== $rawIdentifier) {
            // Rejecting is safer than silently rewriting because the client
            // uses the identifier to resume/track the upload.
            $res->success = false;
            $res->messages['error'] = 'Invalid resumableIdentifier';
            return $res;
        }
        $parameters['resumableIdentifier'] = self::scopedUploadId(
            $safeIdentifier,
            $parameters['uploadOwner'] ?? self::uploadOwner([])
        );

        // Also coerce the chunk number to an integer — it participates in
        // shell paths below and must not carry metacharacters.
        $parameters['resumableChunkNumber'] = (int)($parameters['resumableChunkNumber'] ?? 0);

        $parameters['uploadDir'] = $di->getShared('config')->path('www.uploadDir');
        $parameters['tempDir'] = "{$parameters['uploadDir']}/{$parameters['resumableIdentifier']}";
        if (!Util::mwMkdir($parameters['tempDir'])) {
            $res->messages[] = 'Temp dir does not exist ' . $parameters['tempDir'];

            return $res;
        }

        $fileName = (string)pathinfo($parameters['resumableFilename'], PATHINFO_FILENAME);
        // Remove unsafe characters but keep hyphens and underscores
        $fileName = preg_replace('/[^\w\-]/', '', $fileName);
        // Add unique prefix only for very short filenames to avoid collisions
        if (strlen($fileName) < 5) {
            $fileName = '' . md5(microtime()) . '-' . $fileName;
        }
        $extension = (string)pathinfo($parameters['resumableFilename'], PATHINFO_EXTENSION);
        // Security: extension from pathinfo() is attacker-controlled too
        // (e.g. "rce;touch /tmp/pwn" parses as extension "rce;touch /tmp/pwn").
        // Limit to a conservative alnum set and cap the length.
        $extension = substr(preg_replace('/[^A-Za-z0-9]/', '', $extension), 0, 16);
        $fileName .= '.' . $extension;
        $parameters['resumableFilename'] = $fileName;
        $parameters['fullUploadedFileName'] = "{$parameters['tempDir']}/$fileName";

        // Delete old progress and result file
        $oldMergeProgressFile = "{$parameters['tempDir']}/merging_progress";
        if (file_exists($oldMergeProgressFile)) {
            unlink($oldMergeProgressFile);
        }
        if (file_exists($parameters['fullUploadedFileName'])) {
            unlink($parameters['fullUploadedFileName']);
        }

        // Get EventBus service
        $eventBus = $di->getShared(EventBusProvider::SERVICE_NAME);
        $uploadId = $parameters['resumableIdentifier'];

        // Publish upload started event (only on first chunk)
        if ($parameters['resumableChunkNumber'] == 1) {
            $eventBus->publish('file-upload', [
                'event' => 'upload-started',
                'data' => [
                    'uploadId' => $uploadId,
                    'category' => $category,
                    'fileName' => $parameters['resumableFilename'],
                    'fileSize' => $parameters['resumableTotalSize'],
                    'chunksTotal' => $parameters['resumableTotalChunks'],
                    'timestamp' => time()
                ]
            ]);
        }

        foreach ($parameters['files'] as $file_data) {
            if (!self::moveUploadedPartToSeparateDir($parameters, $file_data)) {
                $res->messages[] = 'Does not found any uploaded chunks on with path ' . $file_data['file_path'];
                break;
            }
            $res->success = true;
            $res->data['upload_id'] = $parameters['resumableIdentifier'];
            $res->data['filename'] = $parameters['fullUploadedFileName'];

            // Publish chunk uploaded event
            $eventBus->publish('file-upload', [
                'event' => 'chunk-uploaded',
                'data' => [
                    'uploadId' => $uploadId,
                    'chunkNumber' => $parameters['resumableChunkNumber'],
                    'chunksTotal' => $parameters['resumableTotalChunks'],
                    'progress' => round(
                        $parameters['resumableChunkNumber'] / $parameters['resumableTotalChunks'] * 100
                    ),
                    'timestamp' => time()
                ]
            ]);

            if (self::tryToMergeChunksIfAllPartsUploaded($parameters)) {
                $res->data[FilesConstants::D_STATUS] = FilesConstants::UPLOAD_MERGING;

                // Publish chunks complete event
                $eventBus->publish('file-upload', [
                    'event' => 'chunks-complete',
                    'data' => [
                        'uploadId' => $uploadId,
                        'timestamp' => time()
                    ]
                ]);
            } else {
                $res->data[FilesConstants::D_STATUS] = FilesConstants::UPLOAD_WAITING_FOR_NEXT_PART;
            }
        }

        return $res;
    }

    /**
     * Identifies the user or the API key that uploads a file.
     *
     * @param array<string, mixed> $sessionContext Session context of the REST request, empty without a token
     *
     * @return string
     */
    public static function uploadOwner(array $sessionContext): string
    {
        return (string)json_encode([
            $sessionContext['role'] ?? null,
            $sessionContext['user_name'] ?? null,
            isset($sessionContext['token_id']) ? (string)$sessionContext['token_id'] : null,
        ]);
    }

    /**
     * Prefix of every directory that belongs to the owner inside the upload dir.
     *
     * @param string $owner Result of uploadOwner()
     *
     * @return string
     */
    public static function ownerPrefix(string $owner): string
    {
        return substr(hash('sha256', $owner), 0, 16) . '-';
    }

    /**
     * Puts the uploads of every owner into a separate namespace. The browser builds the identifier from the
     * size and the name of the file, so another user could guess it and overwrite a file waiting for its use.
     *
     * An upload_id already issued to the same owner is returned unchanged, so a client may continue with it.
     *
     * @param string $identifier Identifier sent by the client
     * @param string $owner Result of uploadOwner()
     *
     * @return string Upload ID, the client gets it in the response
     */
    public static function scopedUploadId(string $identifier, string $owner): string
    {
        $prefix = self::ownerPrefix($owner);
        if (str_starts_with($identifier, $prefix)) {
            $identifier = substr($identifier, strlen($prefix));
        }
        if (strlen($prefix . $identifier) > self::MAX_UPLOAD_ID_LENGTH) {
            $identifier = hash('sha256', $identifier);
        }

        return $prefix . $identifier;
    }

    /**
     * Moves uploaded file part to separate directory with "upload_id" name on the system uploadDir folder.
     *
     * @param array $parameters data from of resumable request
     * @param array $file_data  data from uploaded file part
     *
     * @return bool
     */
    private static function moveUploadedPartToSeparateDir(array $parameters, array $file_data): bool
    {
        if (! file_exists($file_data['file_path'])) {
            return false;
        }
        $factory          = new HttpFactory();
        $stream           = $factory->createStreamFromFile($file_data['file_path'], 'r');
        $file             = new UploadedFile(
            $stream,
            $file_data['file_size'],
            $file_data['file_error'],
            $file_data['file_name'],
            $file_data['file_type']
        );
        $chunks_dest_file = "{$parameters['tempDir']}"
            . "/{$parameters['resumableFilename']}.part{$parameters['resumableChunkNumber']}";
        if (file_exists($chunks_dest_file)) {
            $rm = Util::which('rm');
            Processes::mwExec("$rm -f " . escapeshellarg($chunks_dest_file));
        }
        $file->moveTo($chunks_dest_file);

        return true;
    }

    /**
     * If the size of all the chunks on the server is equal to the size of the file uploaded starts a merge process.
     *
     * @param array $parameters
     *
     * @return bool
     */
    private static function tryToMergeChunksIfAllPartsUploaded(array $parameters): bool
    {
        $totalFilesOnServerSize = 0;
        foreach (scandir($parameters['tempDir']) as $file) {
            $totalFilesOnServerSize += filesize($parameters['tempDir'] . '/' . $file);
        }

        if ($totalFilesOnServerSize >= $parameters['resumableTotalSize']) {
            // Parts upload complete
            $merge_settings = [
                'fullUploadedFileName' => $parameters['fullUploadedFileName'],
                'tempDir'              => $parameters['tempDir'],
                'resumableFilename'    => $parameters['resumableFilename'],
                'resumableTotalSize'   => $parameters['resumableTotalSize'],
                'resumableTotalChunks' => $parameters['resumableTotalChunks'],
                'category'             => $parameters['category'] ?? 'unknown',
            ];
            $settings_file  = "{$parameters['tempDir']}/merge_settings";
            file_put_contents(
                $settings_file,
                json_encode($merge_settings, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT)
            );

            // We will start the background process to merge parts into one file
            $php               = Util::which('php');
            $workerFilesMergerPath = Util::getFilePathByClassName(WorkerMergeUploadedFile::class);
            Processes::mwExecBg(
                "$php -f $workerFilesMergerPath start " . escapeshellarg($settings_file)
            );

            return true;
        }

        return false;
    }

    /**
     * Check rate limiting for upload initiations
     *
     * @param string $clientIp Client IP address
     * @param \Phalcon\Cache\Adapter\AdapterInterface $cache Cache service
     * @return int Remaining attempts
     */
    private static function checkUploadRateLimit(string $clientIp, $cache): int
    {
        $intervalStart = (int)(floor(time() / self::UPLOAD_ATTEMPTS_INTERVAL)
            * self::UPLOAD_ATTEMPTS_INTERVAL);
        $key = "ratelimit:upload:{$intervalStart}:{$clientIp}";

        $adapter = $cache->getAdapter();
        $adapter->zIncrBy($key, 1, $clientIp);
        $adapter->expire($key, self::UPLOAD_ATTEMPTS_INTERVAL);

        $count = (int)$adapter->zScore($key, $clientIp);

        return max(self::MAX_UPLOAD_ATTEMPTS - $count, 0);
    }

    /**
     * Validate file type, extension and security
     *
     * @param string $filename Original filename
     * @param string $mimeType MIME type from browser
     * @param string $category File category (sound, image, csv, archive, firmware)
     *
     * @return array Validation result with 'valid' boolean and 'error' message
     */
    private static function resolveMimeType(array $parameters): string
    {
        return (string)($parameters['resumableType'] ?? $parameters['file_mime_type'] ?? '');
    }

    private static function validateFileType(string $filename, string $mimeType, string $category): array
    {
        $validationCategory = self::normalizeCategory($category);
        if ($validationCategory === null && !self::isUnspecifiedCategory($category)) {
            return ['valid' => false, 'error' => "Unknown upload category: $category"];
        }

        // Security: pathinfo() preserves any shell meta-characters the client
        // appended to the extension ("hack.php;touch" parses as "php;touch"
        // and would slip past the blacklist below). Normalize to a plain
        // alnum set before comparison so the FORBIDDEN_EXTENSIONS check
        // cannot be bypassed by appending a separator character.
        $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $extension = preg_replace('/[^a-z0-9]/', '', $extension);

        // 1. Check forbidden extensions (security)
        if (in_array($extension, self::FORBIDDEN_EXTENSIONS, true)) {
            return [
                'valid' => false,
                'error' => Util::translate(
                    'sf_UploadForbiddenExtension',
                    false,
                    ['extension' => $extension]
                )
            ];
        }

        // 2. Check MIME type for category
        if ($validationCategory !== null && self::ALLOWED_MIME_TYPES[$validationCategory] !== null) {
            if (!in_array($mimeType, self::ALLOWED_MIME_TYPES[$validationCategory], true)) {
                $error = Util::translate(
                    'sf_UploadInvalidMimeType',
                    false,
                    [
                        'mimetype' => $mimeType,
                        'category' => $category
                    ]
                );
                return [
                    'valid' => false,
                    'error' => strtr($error, [
                        '{mimetype}' => $mimeType,
                        '{category}' => $category,
                    ])
                ];
            }
        }

        if ($validationCategory === 'sound' && !self::isAllowedAudioExtension($extension)) {
            return [
                'valid' => false,
                'error' => Util::translate(
                    'sf_UploadInvalidExtensionForCategory',
                    false,
                    ['extension' => $extension, 'category' => $category]
                ),
            ];
        }

        // 3. .img is accepted only as firmware, and firmware only as .img
        $isFirmware = $validationCategory === 'firmware';
        if (($extension === self::FIRMWARE_EXTENSION) !== $isFirmware) {
            return [
                'valid' => false,
                'error' => $isFirmware
                    ? Util::translate(
                        'sf_UploadInvalidExtensionForCategory',
                        false,
                        ['extension' => $extension, 'category' => $category]
                    )
                    : Util::translate('sf_UploadImgOnlyForFirmware', false),
            ];
        }

        // 4. Additional security check for CSV files
        if ($category === 'csv' && !in_array($extension, ['csv', 'txt'], true)) {
            return [
                'valid' => false,
                'error' => Util::translate(
                    'sf_UploadInvalidExtensionForCategory',
                    false,
                    ['extension' => $extension, 'category' => $category]
                )
            ];
        }

        return ['valid' => true];
    }

    /**
     * Validate file content using magic bytes (finfo).
     *
     * Called after merge to verify that file content matches the declared category.
     * This prevents type spoofing where a malicious file is uploaded with a fake MIME header.
     *
     * @param string $filePath Absolute path to merged file
     * @param string $category File category (sound, image, csv, archive, firmware)
     *
     * @return array{valid: bool, error?: string} Validation result
     */
    public static function validateMagicBytes(string $filePath, string $category): array
    {
        $validationCategory = self::normalizeCategory($category);
        if ($validationCategory === null) {
            return self::isUnspecifiedCategory($category)
                ? ['valid' => true]
                : ['valid' => false, 'error' => "Unknown upload category: $category"];
        }

        // Firmware and CSV content cannot be identified reliably by a short
        // list of magic-byte prefixes, but the category itself is still known.
        if (!isset(self::MAGIC_BYTES_MIME_PREFIXES[$validationCategory])) {
            return ['valid' => true];
        }

        if (!file_exists($filePath) || filesize($filePath) === 0) {
            return ['valid' => false, 'error' => 'File not found or empty'];
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo->file($filePath);

        if ($detectedMime === false) {
            return ['valid' => false, 'error' => 'Unable to detect file type'];
        }

        // Check if detected MIME matches any allowed prefix for this category
        $allowedPrefixes = self::MAGIC_BYTES_MIME_PREFIXES[$validationCategory];
        $matched = false;
        foreach ($allowedPrefixes as $prefix) {
            if (str_starts_with($detectedMime, $prefix)) {
                $matched = true;
                break;
            }
        }

        if (!$matched) {
            return [
                'valid' => false,
                'error' => "File content does not match category '$category': detected '$detectedMime'",
            ];
        }

        // SVG-specific check: reject files containing script tags (XSS vector)
        if ($detectedMime === 'image/svg+xml') {
            $svgResult = self::validateSvgContent($filePath);
            if (!$svgResult['valid']) {
                return $svgResult;
            }
        }

        return ['valid' => true];
    }

    /**
     * Validate an audio filename and its server-detected content type.
     *
     * @return array{valid: bool, error?: string}
     */
    public static function validateAudioFile(string $filePath): array
    {
        $extension = strtolower((string)pathinfo($filePath, PATHINFO_EXTENSION));
        if (!self::isAllowedAudioExtension($extension)) {
            return ['valid' => false, 'error' => "Unsupported audio extension: $extension"];
        }

        return self::validateMagicBytes($filePath, 'sound');
    }

    private static function isAllowedAudioExtension(string $extension): bool
    {
        return in_array(strtolower($extension), self::AUDIO_EXTENSIONS, true);
    }

    /**
     * A client that sends no category at all gets the category-specific checks
     * skipped, not a hard refusal: `category` is declared neither in the
     * endpoint's OpenAPI parameters nor on the sound-files upload route, so
     * requiring it would break every pre-existing API client and module.
     * The controls the security audit relies on do not depend on it: the
     * forbidden extension list and the .img guard still run, the file always
     * lands in upload-cache, and ConvertAudioFileAction re-validates path,
     * category and audio content before mv/FFmpeg ever see it.
     */
    private static function isUnspecifiedCategory(string $category): bool
    {
        return $category === '' || $category === 'unknown';
    }

    private static function normalizeCategory(string $category): ?string
    {
        if ($category === 'custom' || $category === 'moh') {
            return 'sound';
        }

        return array_key_exists($category, self::ALLOWED_MIME_TYPES) ? $category : null;
    }

    /**
     * Check SVG file for dangerous content (embedded scripts, event handlers).
     *
     * @param string $filePath Path to SVG file
     *
     * @return array{valid: bool, error?: string}
     */
    private static function validateSvgContent(string $filePath): array
    {
        $content = file_get_contents($filePath, false, null, 0, 1024 * 100); // Read first 100KB
        if ($content === false) {
            return ['valid' => false, 'error' => 'Unable to read SVG file'];
        }

        $contentLower = strtolower($content);

        // Check for script tags and event handlers
        $dangerousPatterns = [
            '<script',
            'javascript:',
            'onload=',
            'onerror=',
            'onclick=',
            'onmouseover=',
            'onfocus=',
            'onanimationend=',
        ];

        foreach ($dangerousPatterns as $pattern) {
            if (str_contains($contentLower, $pattern)) {
                return [
                    'valid' => false,
                    'error' => 'SVG contains potentially dangerous content',
                ];
            }
        }

        return ['valid' => true];
    }
}
