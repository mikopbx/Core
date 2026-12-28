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

namespace MikoPBX\PBXCoreREST\Lib;

use MikoPBX\Core\System\Directories;
use MikoPBX\PBXCoreREST\Lib\Files\DownloadNewFirmwareAction;
use MikoPBX\PBXCoreREST\Lib\Files\FilesConstants;
use MikoPBX\PBXCoreREST\Lib\Files\FirmwareDownloadStatusAction;
use MikoPBX\PBXCoreREST\Lib\Files\GetFileContentAction;
use MikoPBX\PBXCoreREST\Lib\Files\RemoveAudioFileAction;
use MikoPBX\PBXCoreREST\Lib\Files\StatusUploadFileAction;
use MikoPBX\PBXCoreREST\Lib\Files\UploadFileAction;
use MikoPBX\Common\Providers\TranslationProvider;
use Phalcon\Di\Injectable;

/**
 * Available actions for file management
 */
enum FileAction: string
{
    // Standard RESTful operations
    case GET_RECORD = 'getRecord';           // GET /files/{path}
    case UPDATE = 'update';                  // PUT /files/{path}
    case DELETE = 'delete';                  // DELETE /files/{path}

    // Custom methods
    case UPLOAD_STATUS = 'uploadStatus';     // GET /files:uploadStatus
    case DOWNLOAD_FIRMWARE = 'downloadFirmware'; // POST /files:downloadFirmware
    case FIRMWARE_STATUS = 'firmwareStatus'; // GET /files:firmwareStatus

    // Legacy compatibility (deprecated - will be removed in future versions)
    case UPLOAD_FILE = 'uploadFile';         // @deprecated Use standard file upload
    case STATUS_UPLOAD_FILE = 'statusUploadFile'; // @deprecated Use uploadStatus
    case REMOVE_AUDIO_FILE = 'removeAudioFile';   // @deprecated Use delete
    case GET_FILE_CONTENT = 'getFileContent';     // @deprecated Use getRecord
    case DOWNLOAD_NEW_FIRMWARE = 'downloadNewFirmware'; // @deprecated Use downloadFirmware
    case FIRMWARE_DOWNLOAD_STATUS = 'firmwareDownloadStatus'; // @deprecated Use firmwareStatus
    case REMOVE_FILE = 'removeFile';         // @deprecated Use delete
    case UPLOAD_FILE_CONTENT = 'uploadFileContent'; // @deprecated Use update
}

/**
 * Class FilesManagementProcessor
 *
 * Processes file management requests for v3 REST API with legacy compatibility
 *
 * RESTful API mapping:
 * - GET /files/{path}              -> getRecord
 * - PUT /files/{path}              -> update
 * - DELETE /files/{path}           -> delete
 *
 * Custom methods:
 * - GET /files:uploadStatus        -> uploadStatus
 * - POST /files:downloadFirmware   -> downloadFirmware
 * - GET /files:firmwareStatus      -> firmwareStatus
 *
 * @package MikoPBX\PBXCoreREST\Lib
 */
class FilesManagementProcessor extends Injectable
{
    /**
     * Processes file management requests with type-safe enum matching
     *
     * @param array<string, mixed> $request
     *
     * @return PBXApiResult An object containing the result of the API call.
     */
    public static function callBack(array $request): PBXApiResult
    {
        $res = new PBXApiResult();
        $res->processor = __METHOD__;

        $actionString = $request['action'];
        $data = $request['data'];

        // Pass client IP from session context for rate limiting
        $data['clientIp'] = $request['sessionContext']['remote_addr'] ?? '';
        $data['uploadOwner'] = UploadFileAction::uploadOwner($request['sessionContext'] ?? []);

        // Type-safe action matching with enum
        $action = FileAction::tryFrom($actionString);

        if ($action === null) {
            $res->messages['error'][] = "Unknown action - $actionString in " . __CLASS__;
            $res->function = $actionString;
            return $res;
        }

        // Execute action using match expression (PHP 8)
        $res = match ($action) {
            // Standard RESTful operations
            FileAction::GET_RECORD,
            FileAction::GET_FILE_CONTENT => self::getFileContent($data),

            FileAction::UPDATE,
            FileAction::UPLOAD_FILE_CONTENT => self::uploadFileContent($data),

            FileAction::DELETE,
            FileAction::REMOVE_AUDIO_FILE,
            FileAction::REMOVE_FILE => self::deleteFile($data),

            // Custom methods
            FileAction::UPLOAD_STATUS,
            FileAction::STATUS_UPLOAD_FILE => self::getUploadStatus($data),

            FileAction::DOWNLOAD_FIRMWARE,
            FileAction::DOWNLOAD_NEW_FIRMWARE => DownloadNewFirmwareAction::main($data),

            FileAction::FIRMWARE_STATUS,
            FileAction::FIRMWARE_DOWNLOAD_STATUS => self::getFirmwareStatus($data),

            // Chunked upload (handled separately)
            FileAction::UPLOAD_FILE => UploadFileAction::main($data)
        };

        $res->function = $actionString;
        return $res;
    }

    /**
     * Get file content by path
     *
     * @param array<string, mixed> $data Request data with id/filename and needOriginal
     * @return PBXApiResult
     */
    private static function getFileContent(array $data): PBXApiResult
    {
        // Support both 'id' (v3 RESTful) and 'filename' (legacy)
        $filename = $data['id'] ?? $data['filename'] ?? '';
        $needOriginal = isset($data['needOriginal']) && $data['needOriginal'] === 'true';

        return GetFileContentAction::main($filename, $needOriginal);
    }

    /**
     * Delete file by path
     *
     * @param array<string, mixed> $data Request data with id/filename
     * @return PBXApiResult
     */
    private static function deleteFile(array $data): PBXApiResult
    {
        // Support both 'id' (v3 RESTful) and 'filename' (legacy)
        $filename = $data['id'] ?? $data['filename'] ?? '';

        // Normalize the file path (add leading slash if missing)
        if (!empty($filename) && !str_starts_with($filename, '/')) {
            $filename = '/' . $filename;
        }

        return RemoveAudioFileAction::main($filename);
    }

    /**
     * Get upload status
     *
     * @param array<string, mixed> $data Request data with upload id
     * @return PBXApiResult
     */
    private static function getUploadStatus(array $data): PBXApiResult
    {
        // Support both 'resumableIdentifier' (v3 API) and 'id' (legacy) for backward compatibility
        $uploadId = $data['resumableIdentifier'] ?? $data['id'] ?? '';

        // The client may ask with the identifier it has sent, not with the upload_id from the response
        if (!empty($uploadId)) {
            $ownStatus = StatusUploadFileAction::main(
                UploadFileAction::scopedUploadId((string)$uploadId, $data['uploadOwner'])
            );
            if ($ownStatus->data[FilesConstants::D_STATUS] !== FilesConstants::STATUS_NOT_FOUND) {
                return $ownStatus;
            }
        }

        return StatusUploadFileAction::main($uploadId);
    }

    /**
     * Get firmware download status
     *
     * @param array<string, mixed> $data Request data with filename
     * @return PBXApiResult
     */
    private static function getFirmwareStatus(array $data): PBXApiResult
    {
        $filename = $data['filename'] ?? '';

        return FirmwareDownloadStatusAction::main($filename);
    }

    /**
     * Directories where file writes are permitted via the PUT /files/{path} API.
     * Intentionally excludes /etc/ (read-only for CustomFiles; write via CustomFiles model workflow)
     * and the storage: the Asterisk call spool, worker settings, uploads and module packages there
     * are processed as root (GHSA-6g8v-hrp7-qh52).
     */
    private const array ALLOWED_WRITE_DIRECTORIES = [
        '/tmp/',
    ];

    /**
     * Whether the path belongs to a directory with uploads or module packages waiting for processing.
     * Only the upload and installation actions may write there.
     *
     * @param string $filename Absolute path, it and its parent directories may not exist yet
     * @return bool
     */
    private static function isWorkerInputPath(string $filename): bool
    {
        // Resolve the existing part of the path, so symlinks and "//" cannot hide the real directory
        $existing = $filename;
        $missing = '';
        while (!file_exists($existing) && dirname($existing) !== $existing) {
            $missing = '/' . basename($existing) . $missing;
            $existing = dirname($existing);
        }
        $target = rtrim((string)realpath($existing), '/') . $missing;
        $uploadDir = Directories::getDir(Directories::WWW_UPLOAD_DIR);
        $tempDir = Directories::getDir(Directories::CORE_TEMP_DIR);
        $protectedDirs = [
            realpath($uploadDir) ?: $uploadDir,
            (realpath($tempDir) ?: $tempDir) . '/module-operations',
        ];
        foreach ($protectedDirs as $dir) {
            if (str_starts_with($target . '/', $dir . '/')) {
                return true;
            }
        }

        return false;
    }

    /**
     * Handle simple file content upload (PUT method)
     *
     * @param array<string, mixed> $data Request data with filename/id and content
     * @return PBXApiResult
     */
    private static function uploadFileContent(array $data): PBXApiResult
    {
        $res = new PBXApiResult();

        // Support both 'id' (v3 RESTful) and 'filename' (legacy)
        $filename = $data['id'] ?? $data['filename'] ?? '';
        $content = $data['content'] ?? '';

        // Normalize the file path (add leading slash if missing)
        // WHY: URL path like 'tmp/file.txt' should become '/tmp/file.txt'
        //      to match GetFileContentAction behavior and create files in correct location
        if (!empty($filename) && !str_starts_with($filename, '/')) {
            $filename = '/' . $filename;
        }

        if (empty($filename)) {
            $res->messages['error'][] = TranslationProvider::translate('rest_err_file_filename_required');
            return $res;
        }

        // Security: reject path traversal sequences and null bytes early,
        // before any filesystem operations (mkdir, realpath)
        if (str_contains($filename, '..') || str_contains($filename, "\0")) {
            $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
            return $res;
        }

        if (empty($content) || !is_scalar($content)) {
            $res->messages['error'][] = TranslationProvider::translate('rest_err_file_content_required');
            return $res;
        }

        try {
            // Security: validate target path BEFORE any filesystem operations.
            // Check the requested directory against the whitelist first to prevent
            // creating arbitrary directory trees outside allowed roots.
            $targetDir = dirname($filename);
            $allowed = false;
            foreach (self::ALLOWED_WRITE_DIRECTORIES as $dir) {
                if (str_starts_with($targetDir . '/', $dir)) {
                    $allowed = true;
                    break;
                }
            }
            if (!$allowed) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }

            // SECURITY (GHSA-6g8v-hrp7-qh52): workers running as root trust the files waiting here
            if (self::isWorkerInputPath($filename)) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }

            // Now safe to create directory (already validated against whitelist)
            if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true)) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_mkdir_failed') . ": $targetDir";
                return $res;
            }

            // Resolve to canonical path after directory exists
            $realParent = realpath($targetDir);
            if ($realParent === false) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_invalid_target_dir');
                return $res;
            }
            $filename = $realParent . '/' . basename($filename);

            // The write would follow a symlink, even a dangling one
            if (is_link($filename) || self::isWorkerInputPath($filename)) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }

            // Re-validate resolved path (prevents symlink escapes)
            $allowed = false;
            foreach (self::ALLOWED_WRITE_DIRECTORIES as $dir) {
                if (str_starts_with($filename . '/', $dir)) {
                    $allowed = true;
                    break;
                }
            }
            if (!$allowed) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }

            // SECURITY (GHSA-x63j-p73m-9prg): the write whitelist above still covers
            // custom_modules/ (module PHP executed by the module nginx servers and by the
            // module workers) and media/avatars/ (served to browsers). A raw content write
            // of a script or markup file there is RCE / stored XSS. Module code must only
            // arrive through the module-install workflow, never this generic endpoint, and
            // no executable/markup type may be dropped into the data tree.
            if (str_contains($filename . '/', '/custom_modules/')) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }
            $forbiddenExtensions = [
                'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phps', 'phar', 'phtml', 'pht',
                'cgi', 'pl', 'py', 'sh', 'lua', 'js', 'mjs',
                'html', 'htm', 'xhtml', 'shtml', 'svg', 'xml', 'xsl', 'xslt', 'mht', 'mhtml',
                'htaccess', 'htpasswd',
            ];
            // Strip trailing dots/spaces so "x.php." (empty pathinfo extension, but a .php
            // file on filesystems that drop the trailing dot) cannot bypass the blocklist.
            $extension = strtolower(pathinfo(rtrim($filename, '. '), PATHINFO_EXTENSION));
            if (in_array($extension, $forbiddenExtensions, true)) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_not_permitted');
                return $res;
            }

            // Write file content
            $bytesWritten = file_put_contents($filename, $content);

            if ($bytesWritten === false) {
                $res->messages['error'][] = TranslationProvider::translate('rest_err_file_write_failed') . ": $filename";
                return $res;
            }

            $res->success = true;
            $res->data = [
                'filename' => $filename,
                'size' => $bytesWritten,
                'message' => 'File uploaded successfully'
            ];

        } catch (\Exception $e) {
            $res->messages['error'][] = "Upload failed: " . $e->getMessage();
        }

        return $res;
    }
}