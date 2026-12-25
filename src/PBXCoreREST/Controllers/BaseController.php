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

namespace MikoPBX\PBXCoreREST\Controllers;

use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Common\Providers\RedisClientProvider;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\PBXCoreREST\Http\ForwardedHeaderFilter;
use MikoPBX\PBXCoreREST\Lib\PbxExtensionsProcessor;
use MikoPBX\PBXCoreREST\Services\SecretAccessPolicy;
use MikoPBX\PBXCoreREST\Workers\WorkerApiCommands;
use Phalcon\Filter\Filter;
use Phalcon\Mvc\Controller;
use Throwable;

/**
 * Class BaseController
 * @property \MikoPBX\PBXCoreREST\Http\Response $response
 * @property \MikoPBX\PBXCoreREST\Http\Request $request
 */
class BaseController extends Controller
{
    /**
     * GHSA-234v-gcqg-6x79: the queue lives in the Redis instance that also holds sessions and bans,
     * so an anonymous request may only add a small job. Measured on the encoded envelope.
     */
    public const int MAX_ANONYMOUS_JOB_BYTES = 64 * 1024;

    /** Module webhooks are larger, and their envelope carries the body twice */
    public const int MAX_ANONYMOUS_MODULE_JOB_BYTES = 256 * 1024;

    /**
     * Send a request to the backend worker.
     *
     * @param string $processor The name of the processor.
     * @param string $actionName The name of the action.
     * @param mixed|null $payload The payload data to send with the request.
     * @param string $moduleName The name of the module (only for 'modules' processor).
     * @param int $maxTimeout The maximum timeout for the request in seconds.
     * @param int $priority The priority of the request.
     *
     * @return void
     */
    public function sendRequestToBackendWorker(
        string $processor,
        string $actionName,
        mixed $payload = null,
        string $moduleName = '',
        int $maxTimeout = 30,
        int $priority = 0
    ): void {
        [$debug, $requestMessage] = $this->prepareRequestMessage($processor, $payload, $actionName, $moduleName);

        if ($debug) {
            $maxTimeout = 9999;
        }

        $queued = false;
        try {
            // Initialize Redis connection
            $redis = $this->di->get(RedisClientProvider::SERVICE_NAME);

            // Generate unique request ID and timestamp for staleness check
            $requestMessage['request_id'] = uniqid("req_{$actionName}_", true);
            $requestMessage['created_at'] = microtime(true);
            // #1267: the worker must not drop a job the controller is still waiting for
            $requestMessage['wait_timeout'] = $maxTimeout;

            // Fast-fail: reject request immediately if queue is overloaded
            // Cached to avoid Redis round-trip on every HTTP request
            static $cachedMaxQueueLength = null;
            static $cacheTime = 0;
            $now = time();
            if ($cachedMaxQueueLength === null || $now - $cacheTime > 10) {
                $cachedMaxQueueLength = (int)PbxSettings::getValueByKey(PbxSettings::API_QUEUE_MAX_LENGTH);
                $cacheTime = $now;
            }
            $maxQueueLength = $cachedMaxQueueLength;
            $queueLength = $redis->lLen(WorkerApiCommands::REDIS_API_QUEUE);
            if ($queueLength > $maxQueueLength) {
                SystemMessages::sysLogMsg(
                    static::class,
                    "API queue overloaded: {$queueLength}/{$maxQueueLength} requests, rejecting {$actionName}",
                    LOG_NOTICE
                );
                $this->response
                    ->setPayloadError('Service temporarily unavailable, please retry later')
                    ->setStatusCode(503);
                return;
            }

            $job = self::encodeJob($requestMessage);
            if ($job === null) {
                $this->response->setPayloadError('Invalid request encoding', 400);
                return;
            }
            if (
                $this->isAnonymousRequest()
                && self::isAnonymousJobTooLarge(strlen($job), $requestMessage['processor'])
            ) {
                SystemMessages::sysLogMsg(
                    static::class,
                    "Anonymous request {$actionName} rejected: job of " . strlen($job) . ' bytes',
                    LOG_NOTICE
                );
                $this->response->setPayloadError('Request body too large', 413);
                return;
            }

            // Push request to queue
            $redis->clearLastError();
            try {
                $pushResult = $redis->rpush(WorkerApiCommands::REDIS_API_QUEUE, $job);
            } catch (\RedisException $e) {
                // #1171: an error reply (OOM, READONLY) means Redis rejected the job; a lost reply
                // (read timeout, dropped connection) may have queued it, so it must not look retryable.
                $queued = $redis->getLastError() === null;
                throw $e;
            }

            if ($pushResult <= 0) {
                throw new \RuntimeException("Failed to push request to Redis queue");
            }
            $queued = true;

            // Monitor queue backlog only for critical situations
            if ($queueLength > 20) {
                SystemMessages::sysLogMsg(
                    static::class,
                    "Queue backlog detected: {$queueLength} requests pending",
                    LOG_WARNING
                );
            }

            if ($requestMessage['async']) {
                $this->response->setPayloadSuccess([
                    'success' => true,
                    'processor' => $processor,
                    'action' => $actionName
                ]);
                $this->response->send();
                return;
            }

            // Get response key
            $responseKey = WorkerApiCommands::REDIS_API_RESPONSE_PREFIX . $requestMessage['request_id'];
            $response = null;
            $startTime = microtime(true);
            $retryCount = 0;
            $maxRetries = 5;
            
            // Calculate end time
            $endTime = $startTime + $maxTimeout;
            
            // Polling intervals strategy: fast polling at first, then gradually slow down
            $pollingIntervals = [
                // Fast polling for first second (10ms)
                ['duration' => 1, 'interval' => 10000],
                // Medium polling for next 4 seconds (50ms)
                ['duration' => 4, 'interval' => 50000],
                // Slower polling for next 10 seconds (100ms)
                ['duration' => 10, 'interval' => 100000],
                // Very slow polling for the rest (250ms)
                ['duration' => $maxTimeout, 'interval' => 250000]
            ];
            
            $currentPollingStage = 0;
            $stageStartTime = $startTime;
            $currentInterval = $pollingIntervals[0]['interval'];
            $attempts = 0;
            SystemMessages::sysLogMsg(
                static::class,
                sprintf(
                    "Waiting for response on key: %s",
                    $responseKey,
                ),
                LOG_DEBUG
            );
            while (microtime(true) < $endTime) {
                try {
                    // Check if we need to adjust polling interval
                    $elapsedTime = microtime(true) - $startTime;
                    $stageElapsedTime = microtime(true) - $stageStartTime;
                    
                    if ($currentPollingStage < count($pollingIntervals) - 1 && 
                        $stageElapsedTime >= $pollingIntervals[$currentPollingStage]['duration']) {
                        // Move to next polling stage
                        $currentPollingStage++;
                        $stageStartTime = microtime(true);
                        $currentInterval = $pollingIntervals[$currentPollingStage]['interval'];
                        
                        // Skip logging interval changes to reduce noise
                    }
                    
                    // Check for response
                    $attempts++;
                    $encodedResponse = $redis->get($responseKey);
                    
                    if ($encodedResponse !== false) {
                        $responseTime = microtime(true);
                        $responseDelay = $responseTime - $startTime;
                        
                        // Log only significantly slow responses (>3 seconds)
                        if ($responseDelay > 3.0) {
                            SystemMessages::sysLogMsg(
                                static::class,
                                "Slow response for action {$actionName}: {$responseDelay}s",
                                LOG_NOTICE
                            );
                        }
                        
                        $response = json_decode($encodedResponse, true);
                        break;
                    }
                    
                    // Short sleep before next check
                    usleep($currentInterval);
                    
                } catch (Throwable $exception) {
                    $retryCount++;

                    if ($retryCount > $maxRetries) {
                        SystemMessages::sysLogMsg(
                            static::class,
                            "Max retry attempts exceeded for action {$actionName}: " . $exception->getMessage(),
                            LOG_ERR
                        );
                        throw $exception;
                    }

                    // Log retry attempt only for significant errors
                    if ($retryCount === 1) {
                        SystemMessages::sysLogMsg(
                            static::class,
                            "Connection error for action {$actionName}, retrying: " . $exception->getMessage(),
                            LOG_WARNING
                        );
                    }

                    // Exponential backoff
                    $sleepTime = min(pow(2, $retryCount) * 100000, 2000000);
                    usleep($sleepTime);

                    // Reconnect to Redis
                    $redis = $this->di->get(RedisClientProvider::SERVICE_NAME);
                }
            }

            // Clean up
            try {
                $redis->del($responseKey);
            } catch (Throwable $e) {
                // Ignore cleanup errors
            }

            // Calculate total time taken
            $totalTime = microtime(true) - $startTime;

            if ($response === null) {
                SystemMessages::sysLogMsg(
                    static::class,
                    "Request timeout for action {$actionName}: {$totalTime}s",
                    LOG_WARNING
                );
                $this->response->setPayloadError('Request timeout or worker not responding', 504);
                return;
            }

            // Handle errors first
            if (array_key_exists(WorkerApiCommands::REDIS_JOB_PROCESSING_ERROR, $response)) {
                // Extract HTTP code for error response (default 400)
                $httpCode = $response['httpCode'] ?? 400;
                $this->response->setPayloadError($response[WorkerApiCommands::REDIS_JOB_PROCESSING_ERROR], $httpCode);
                return;
            }

            // Handle special responses (files, large data, streaming) with unified method
            if ($this->handleSpecialResponse($response, $redis)) {
                return;
            }

            // Handle normal response with proper HTTP status code
            // RESTful API: Use proper HTTP codes for different scenarios
            // - 200 OK for success
            // - 422 Unprocessable Entity for validation errors
            // - 409 Conflict for constraint violations
            // Payload is decoded without the assoc flag so nested empty objects ({})
            // and objects with numeric keys are not turned into JSON arrays.
            $payload = (array) json_decode($encodedResponse);
            if (isset($response['result']) && $response['result'] === false) {
                // Business error - use appropriate HTTP code (422 for validation, 409 for conflicts)
                $httpCode = $response['httpCode'] ?? 422;
                $this->response->setPayloadSuccess($payload, $httpCode);
            } else {
                // Success response
                $httpCode = $response['httpCode'] ?? 200;
                $this->response->setPayloadSuccess($payload, $httpCode);
            }

        } catch (Throwable $e) {
            // Log and handle error
            SystemMessages::sysLogMsg(
                static::class,
                "Backend worker error for {$processor}::{$actionName}: " . $e->getMessage(),
                LOG_ERR
            );

            CriticalErrorsHandler::handleExceptionWithSyslog($e);
            // #1171: 503 only when the job surely is not queued; the admin UI retries 503 automatically.
            $this->response->setPayloadError($e->getMessage(), $queued ? 400 : 503);
        }
    }


    /**
     * Sets the response with an error code
     *
     * @param int    $code
     * @param string $description
     */
    protected function sendError(int $code, string $description = ''): void
    {
        $this
            ->response
            ->setPayloadError($this->response->getHttpCodeDescription($code) . ' ' . $description)
            ->setStatusCode($code);
    }

    /**
     * Prepare a request message for sending to backend worker
     *
     * @param string $processor
     * @param mixed $payload
     * @param string $actionName
     * @param string $moduleName
     * @return array
     */
    public function prepareRequestMessage(
        string $processor,
        mixed $payload,
        string $actionName,
        string $moduleName
    ): array {
        // Old style modules, we can remove it after 2025
        if ($processor === 'modules') {
            $processor = PbxExtensionsProcessor::class;
        }

        $requestMessage = [
            'processor' => $processor,
            'data' => $payload,
            'action' => $actionName,
            'async' => false,
            'asyncChannelId' => ''
        ];

        // An async job does not hold a php-fpm child, so anonymous ones could pile up in the queue
        if ($this->request->isAsyncRequest() && !$this->isAnonymousRequest()) {
            $requestMessage['async'] = true;
            $requestMessage['asyncChannelId'] = $this->request->getAsyncRequestChannelId();
        }

        if ($processor === PbxExtensionsProcessor::class) {
            $requestMessage['module'] = $moduleName;
            // #1161: the WAF does not scan GET/HEAD bodies, so modules must not receive them
            $requestMessage['input'] = in_array($this->request->getMethod(), ['GET', 'HEAD'], true)
                ? ''
                : file_get_contents('php://input');
            $requestMessage['REQUEST_METHOD'] = $_SERVER['REQUEST_METHOD'];
        }

        $requestMessage['debug'] = $this->request->isDebugRequest();

        // Add HTTP method to help backend distinguish between CREATE and UPDATE operations
        $requestMessage['httpMethod'] = $this->request->getMethod();

        // Forward a filtered subset of HTTP headers into the worker queue.
        // Authorization / Cookie / Authentication-* are denied unconditionally.
        // Allow-list covers proxy / client metadata; X-Mikopbx-* and X-Module-*
        // prefixes are reserved namespaces for core and module-defined headers.
        // See \MikoPBX\PBXCoreREST\Http\ForwardedHeaderFilter for the policy.
        $requestMessage['httpHeaders'] = ForwardedHeaderFilter::filter(
            $this->request->getHeaders()
        );

        // Pass authentication context for WebAuthn and other security features
        if ($this->request->hasBearerToken()) {
            // Get origin for WebAuthn and other security features
            $origin = $this->request->getScheme() . '://' . $this->request->getHttpHost();

            // For Bearer tokens - include user context from JWT payload or API key
            $sessionContext = [
                'auth_type' => 'bearer_token',
                'token_id' => $this->request->getTokenInfo()['id'] ?? null,
                'origin' => $origin, // For WebAuthn RP ID validation
                'remote_addr' => $this->request->getClientAddress() ?? '',
            ];

            // If JWT token, add user info from payload
            $jwtPayload = $this->request->getJwtPayload();
            if ($jwtPayload) {
                $userId = $jwtPayload['userId'] ?? null;
                $sessionContext['user_name'] = $userId;
                $sessionContext['role'] = $jwtPayload['role'] ?? null;
                // Use userId as session_id for WebAuthn challenge storage
                // Each user can have one active challenge at a time
                // JWT tokens don't have 'jti' field, so we use userId instead
                $sessionContext['session_id'] = $userId;
                // #1207: the worker translates in the language the page is rendered in
                if (isset($jwtPayload['language']) && is_string($jwtPayload['language'])) {
                    $sessionContext['language'] = $jwtPayload['language'];
                }
            }

            // GHSA-xf6q-cf9m-2mcc: the worker strips credentials a restricted API key may not read
            $tokenInfo = $this->request->getTokenInfo();
            if (
                !$jwtPayload
                && $tokenInfo !== null
                && SecretAccessPolicy::filtersProcessor($processor)
                && SecretAccessPolicy::isRestrictedKey($tokenInfo)
            ) {
                $sessionContext[SecretAccessPolicy::CONTEXT_KEY] = SecretAccessPolicy::grantedOwners($tokenInfo);
            }

            $requestMessage['sessionContext'] = $sessionContext;
        }

        return array($requestMessage['debug'], $requestMessage);
    }

    /**
     * Neither a valid JWT or API key, nor a local process
     */
    private function isAnonymousRequest(): bool
    {
        return $this->request->getJwtPayload() === null
            && $this->request->getTokenInfo() === null
            && !$this->request->isLocalHostRequest();
    }

    /**
     * Queue envelope of a request. Non-ASCII text stays unescaped: `\uXXXX` would triple it
     * and count against the limit of an anonymous request.
     *
     * @param array<string, mixed> $requestMessage
     * @return string|null null when the request is not valid UTF-8
     */
    public static function encodeJob(array $requestMessage): ?string
    {
        $job = json_encode($requestMessage, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return $job === false ? null : $job;
    }

    /**
     * Whether the queue envelope of an anonymous request is over its limit
     */
    public static function isAnonymousJobTooLarge(int $bytes, string $processor): bool
    {
        $limit = $processor === PbxExtensionsProcessor::class
            ? self::MAX_ANONYMOUS_MODULE_JOB_BYTES
            : self::MAX_ANONYMOUS_JOB_BYTES;

        return $bytes > $limit;
    }

    /**
     * Sanitize a filename for use in Content-Disposition header.
     *
     * Removes path components, control characters, CRLF sequences, quotes,
     * semicolons and backslashes to prevent HTTP header injection and
     * filename* override attacks (RFC 6266).
     *
     * @param string $name Raw filename
     * @return string Sanitized filename safe for Content-Disposition header
     */
    public static function sanitizeContentDispositionName(string $name): string
    {
        $name = basename($name);
        $name = preg_replace('/[\x00-\x1f\x7f";\\\\\r\n]/', '_', $name);
        return substr($name, 0, 200) ?: 'download';
    }

    /**
     * Recursively sanitizes input data based on the provided filter.
     *
     * @param array $data The data to be sanitized.
     * @param \Phalcon\Filter\FilterInterface $filter The filter object used for sanitization.
     *
     * @return array The sanitized data.
     */
    public static function sanitizeData(array $data, \Phalcon\Filter\FilterInterface $filter): array
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                // Recursively sanitize array values
                $data[$key] = self::sanitizeData($value, $filter);
            } elseif (is_string($value)) {
                // Identifiers are security-sensitive filename/path inputs in some
                // resources. Preserve them verbatim so resource validation can
                // reject whitespace and control characters instead of accepting
                // a value normalized by FILTER_TRIM.
                if ($key === 'id' || $key === 'uniqid') {
                    continue;
                }

                // Check if the string starts with 'http'
                if (stripos($value, 'http') === 0) {
                    // If the string starts with 'http', sanitize it as a URL
                    $data[$key] = $filter->sanitize($value, FILTER::FILTER_URL);
                } else {
                    // Use FILTER_STRING_LEGACY + trim (doesn't encode HTML entities)
                    $data[$key] = $filter->sanitize($value, [FILTER::FILTER_STRING_LEGACY, FILTER::FILTER_TRIM]);
                }
            } elseif (is_numeric($value)) {
                // Sanitize numeric values as integers
                $data[$key] = $filter->sanitize($value, FILTER::FILTER_INT);
            }
        }

        return $data;
    }

    /**
     * Handle special responses from backend worker
     *
     * Unified method for handling all types of special responses:
     * - File-based responses (large data stored in files)
     * - Redis-based large responses (compressed data in Redis)
     * - File streaming (fpassthru for audio/downloads)
     *
     * @param array $response Response from backend worker
     * @param mixed $redis Redis client instance
     * @return bool True if special response was handled, false otherwise
     */
    private function handleSpecialResponse(array $response, $redis): bool
    {
        // Type 1: File-based response (large serialized data)
        if (isset($response[WorkerApiCommands::REDIS_RESPONSE_IN_FILE])) {
            return $this->handleFileBasedResponse($response);
        }

        // Type 2: Redis-based large response (compressed data)
        if (isset($response['large_response_redis'])) {
            return $this->handleLargeRedisResponse($response, $redis);
        }

        // Type 3: File streaming (audio, downloads)
        // WHY is_array: core actions put the descriptor inside `fpassthru`
        // (['filename' => …, …]), while legacy module actions keep the flat 2017
        // layout, where `fpassthru` is just the `true` flag and the descriptor keys
        // sit on `data` itself. The flat shape must fall through to the normal
        // payload path so that ModulesControllerBase::handleFilePassThrough() —
        // which knows its headers (Content-Disposition, text/plain fallback) —
        // still receives it. Passing `true` here raised a TypeError.
        if (isset($response['data']['fpassthru']) && is_array($response['data']['fpassthru'])) {
            return $this->handleFileStreaming($response['data']['fpassthru']);
        }

        // Type 4: Raw JSON body — bypass the {result, data, ...} envelope.
        // Used by endpoints that must match a third-party protocol shape at
        // the top level (e.g. CrowdSec LAPI for the firewall-bouncer routes).
        if (isset($response['data']['raw_json_body'])) {
            return $this->handleRawJsonResponse($response['data']);
        }

        return false;
    }

    /**
     * Emit a pre-serialised JSON body verbatim, without the standard
     * `{result, data, messages, meta}` envelope that
     * {@see \MikoPBX\PBXCoreREST\Http\Response::send()} re-wraps every
     * normal response into.
     *
     * The worker action must put `raw_json_body` (string), and may put
     * `content_type` and `http_code` on `$res->data`. We trust the action
     * to produce well-formed JSON — this path exists precisely so the action
     * can decide the exact wire shape (e.g. CrowdSec LAPI top-level
     * `{new, deleted}`).
     *
     * We call `sendRaw()` here, which bypasses the meta-wrapping in
     * `Response::send()` and marks the response as sent so the trailing
     * {@see \MikoPBX\PBXCoreREST\Middleware\ResponseMiddleware} skips its
     * own `send()` call.
     *
     * @param array<string, mixed> $data Worker action payload.
     */
    private function handleRawJsonResponse(array $data): bool
    {
        $body = (string)$data['raw_json_body'];
        $contentType = (string)($data['content_type'] ?? 'application/json');
        $httpCode = (int)($data['http_code'] ?? 200);

        $this->response->setStatusCode($httpCode);
        $this->response->setContentType($contentType, 'UTF-8');
        $this->response->setContent($body);
        $this->response->sendRaw();

        return true;
    }

    /**
     * Handle file-based response (large serialized data stored in temp files)
     *
     * @param array $response Response data
     * @return bool Always true (response handled)
     */
    private function handleFileBasedResponse(array $response): bool
    {
        $filename = $response[WorkerApiCommands::REDIS_RESPONSE_IN_FILE];

        if (!file_exists($filename)) {
            $this->response->setPayloadError('Response file not found');
            return true;
        }

        $fileContent = file_get_contents($filename);
        if ($fileContent === false) {
            $this->response->setPayloadError('Failed to read response file');
            return true;
        }

        // Handle compression if needed
        if (isset($response['compressed']) && $response['compressed'] === true) {
            $fileContent = gzdecode($fileContent);
            if ($fileContent === false) {
                $this->response->setPayloadError('Failed to decompress response data');
                return true;
            }
        }

        // Deserialize and send response
        $data = unserialize($fileContent);
        unlink($filename); // Clean up temp file
        $this->response->setPayloadSuccess($data);

        return true;
    }

    /**
     * Handle large Redis response (compressed data in Redis)
     *
     * @param array $response Response data
     * @param mixed $redis Redis client
     * @return bool Always true (response handled)
     */
    private function handleLargeRedisResponse(array $response, $redis): bool
    {
        $redisKey = $response['large_response_redis'];
        $compressedData = $redis->get($redisKey);

        if ($compressedData === false) {
            $this->response->setPayloadError('Large response data not found in Redis');
            return true;
        }

        // Clean up Redis key
        $redis->del($redisKey);

        // Decompress and deserialize
        $data = gzdecode($compressedData);
        if ($data === false) {
            $this->response->setPayloadError('Failed to decompress response data');
            return true;
        }

        $response = unserialize($data);
        $this->response->setPayloadSuccess($response);

        return true;
    }

    /**
     * Handle file streaming (audio, downloads with Range support)
     *
     * @param array $fileData File data from backend
     * @return bool Always true (response handled)
     */
    private function handleFileStreaming(array $fileData): bool
    {
        $filename = $fileData['filename'] ?? '';

        if (empty($filename) || !file_exists($filename)) {
            $this->response->setStatusCode(404, 'File Not Found');
            $this->response->send();
            return true;
        }

        // Get file information
        $fileSize = filesize($filename);
        $contentType = $fileData['content_type'] ?? 'application/octet-stream';
        $downloadName = $fileData['download_name'] ?? null;
        $needDelete = $fileData['need_delete'] ?? false;
        $additionalHeaders = $fileData['additional_headers'] ?? [];

        // Disable nginx response buffering for streaming
        // WHY: Without this, nginx buffers the ENTIRE file to disk before sending
        // to client. Large files (10MB+) cause 15-40 second delays before playback.
        // X-Accel-Buffering: no tells nginx to stream chunks immediately.
        $this->response->setHeader('X-Accel-Buffering', 'no');

        // Add additional headers (e.g., X-Audio-Duration)
        foreach ($additionalHeaders as $headerName => $headerValue) {
            $this->response->setHeader($headerName, $headerValue);
        }

        // Check for Range request (for audio/video seeking)
        $rangeHeader = $_SERVER['HTTP_RANGE'] ?? null;

        if ($rangeHeader !== null && $this->isStreamableContent($contentType)) {
            $this->handleRangeRequest($filename, $fileSize, $contentType, $rangeHeader, $downloadName);
        } else {
            $this->handleFullFileRequest($filename, $fileSize, $contentType, $downloadName);
        }

        // Clean up file if requested
        if ($needDelete && file_exists($filename)) {
            unlink($filename);
        }

        return true;
    }

    /**
     * Check if content type supports range requests (streaming)
     *
     * @param string $contentType MIME type
     * @return bool
     */
    private function isStreamableContent(string $contentType): bool
    {
        return str_starts_with($contentType, 'audio/') ||
               str_starts_with($contentType, 'video/');
    }

    /**
     * Handle HTTP Range request for partial content
     *
     * @param string $filename File path
     * @param int $fileSize Total file size
     * @param string $contentType MIME type
     * @param string $rangeHeader Range header value
     * @param string|null $downloadName Optional download filename
     */
    private function handleRangeRequest(
        string $filename,
        int $fileSize,
        string $contentType,
        string $rangeHeader,
        ?string $downloadName = null
    ): void {
        // Parse Range header (e.g., "bytes=0-1023")
        if (!preg_match('/bytes=(\d+)-(\d*)/', $rangeHeader, $matches)) {
            $this->response->setStatusCode(416, 'Range Not Satisfiable');
            $this->response->send();
            return;
        }

        $start = (int)$matches[1];
        $end = !empty($matches[2]) ? (int)$matches[2] : $fileSize - 1;

        // Validate range
        if ($start >= $fileSize || $end >= $fileSize || $start > $end) {
            $this->response->setStatusCode(416, 'Range Not Satisfiable');
            $this->response->setHeader('Content-Range', "bytes */$fileSize");
            $this->response->send();
            return;
        }

        $contentLength = $end - $start + 1;

        // Set partial content headers
        $this->response->setStatusCode(206, 'Partial Content');
        $this->response->setHeader('Content-Type', $contentType);
        $this->response->setHeader('Content-Range', "bytes $start-$end/$fileSize");
        $this->response->setContentLength($contentLength);
        $this->response->setHeader('Accept-Ranges', 'bytes');
        $this->response->setHeader('Content-Transfer-Encoding', 'binary');

        // Set download headers if needed
        if ($downloadName !== null) {
            $safeName = self::sanitizeContentDispositionName($downloadName);
            $this->response->setHeader('Content-Disposition', 'attachment; filename="' . $safeName . '"');
        } else {
            $this->response->setHeader('Content-Disposition', 'inline');
        }

        // Send headers
        $this->response->sendHeaders();

        // Stream partial content
        $fp = fopen($filename, 'rb');
        if ($fp !== false) {
            fseek($fp, $start);
            $remaining = $contentLength;
            $bufferSize = 8192;

            while ($remaining > 0 && !feof($fp)) {
                $bytesToRead = min($bufferSize, $remaining);
                $buffer = fread($fp, $bytesToRead);
                if ($buffer === false) break;

                echo $buffer;
                $remaining -= strlen($buffer);

                // Flush output to client
                if (ob_get_level()) {
                    ob_flush();
                }
                flush();
            }
            fclose($fp);
        }
    }

    /**
     * Handle full file request
     *
     * @param string $filename File path
     * @param int $fileSize File size
     * @param string $contentType MIME type
     * @param string|null $downloadName Optional download filename
     */
    private function handleFullFileRequest(
        string $filename,
        int $fileSize,
        string $contentType,
        ?string $downloadName = null
    ): void {
        // Set response headers
        $this->response->setHeader('Content-Type', $contentType);
        $this->response->setContentLength($fileSize);
        $this->response->setHeader('Content-Transfer-Encoding', 'binary');
        $this->response->setHeader('Accept-Ranges', 'bytes');

        // Set download headers if needed
        if ($downloadName !== null) {
            $safeName = self::sanitizeContentDispositionName($downloadName);
            $this->response->setHeader('Content-Disposition', 'attachment; filename="' . $safeName . '"');
        } else {
            $this->response->setHeader('Content-Disposition', 'inline');
        }

        // Send headers and stream file in chunks
        // WHY: fpassthru() buffers entire file before sending. Chunked streaming
        // ensures first bytes reach nginx immediately, matching handleRangeRequest() behavior.
        $this->response->sendHeaders();

        $fp = fopen($filename, 'rb');
        if ($fp !== false) {
            $bufferSize = 8192;
            while (!feof($fp)) {
                $buffer = fread($fp, $bufferSize);
                if ($buffer === false) {
                    break;
                }
                echo $buffer;
                if (ob_get_level()) {
                    ob_flush();
                }
                flush();
            }
            fclose($fp);
        }
    }
}
