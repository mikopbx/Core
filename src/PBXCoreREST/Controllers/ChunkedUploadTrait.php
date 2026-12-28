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

namespace MikoPBX\PBXCoreREST\Controllers;

use MikoPBX\Core\System\SystemMessages;

/**
 * Receives a chunk of a file (Resumable.js) and passes it to the backend worker.
 *
 * @package MikoPBX\PBXCoreREST\Controllers
 */
trait ChunkedUploadTrait
{
    /**
     * Handle chunked file upload (Resumable.js support)
     *
     * The worker runs as root and copies every path of the `files` list, so the list is built only
     * from the files PHP has received. A list sent by the client is dropped.
     *
     * @return void
     */
    private function handleChunkedUpload(): void
    {
        $requestData = self::sanitizeData($this->request->getData(), $this->filter);
        $requestData['files'] = [];

        // hasFiles() does not count a file PHP has refused, its error is reported below
        $uploadedFiles = $this->request->getUploadedFiles();
        if ($uploadedFiles === []) {
            $this->sendErrorResponse('No file uploaded', 400);
            return;
        }

        $identifier = trim((string)($requestData['resumableIdentifier'] ?? ''));
        if (!preg_match('/^[a-zA-Z0-9_-]+$/D', $identifier)) {
            $this->sendErrorResponse('Invalid identifier', 400);
            return;
        }

        if (strlen($identifier) > 255) {
            $this->sendErrorResponse('Identifier too long', 400);
            return;
        }

        $requestData['resumableIdentifier'] = $identifier;

        foreach ($uploadedFiles as $file) {
            if ($file->getError()) {
                $message = 'Error ' . $file->getError() . ' in file ' . $file->getTempName();
                $this->sendErrorResponse($message, 400);
                SystemMessages::sysLogMsg('UploadFile', $message, LOG_ERR);
                return;
            }

            $requestData['files'][] = [
                'file_path' => $file->getTempName(),
                'file_size' => $file->getSize(),
                'file_error' => $file->getError(),
                'file_name' => $file->getName(),
                'file_type' => $file->getType()
            ];
        }

        usleep(100000); // Brief delay as in original implementation

        // Send to backend worker with 'uploadFile' action (legacy action name)
        $this->sendRequestToBackendWorker(
            $this->processorClass,
            'uploadFile',
            $requestData
        );
    }
}
