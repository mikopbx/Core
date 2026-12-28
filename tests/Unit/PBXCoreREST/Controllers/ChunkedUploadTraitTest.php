<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Controllers;

use MikoPBX\Common\Providers\LoggerProvider;
use MikoPBX\PBXCoreREST\Controllers\BaseRestController;
use MikoPBX\PBXCoreREST\Controllers\ChunkedUploadTrait;
use Phalcon\Di\FactoryDefault;
use Phalcon\Http\Request;
use Phalcon\Logger\Adapter\Noop;
use Phalcon\Logger\Logger;
use PHPUnit\Framework\TestCase;

/**
 * GHSA-6g8v-hrp7-qh52: the worker copies every path of the `files` list as root,
 * so the list may contain only the files PHP has received.
 */
final class ChunkedUploadTraitTest extends TestCase
{
    /**
     * @param array<string, mixed> $data Request data sent by the client
     * @param array<string, mixed> $files Content of $_FILES
     */
    private function upload(array $data, array $files): object
    {
        $_FILES = $files;
        $request = new class extends Request {
            /** @var array<string, mixed> */
            public array $data = [];

            /** @return array<string, mixed> */
            public function getData(): array
            {
                return $this->data;
            }
        };
        $request->data = $data;
        $di = new FactoryDefault();
        $di->setShared('request', $request);
        $di->setShared(LoggerProvider::SERVICE_NAME, new Logger('test', ['main' => new Noop()]));
        $controller = new class extends BaseRestController {
            use ChunkedUploadTrait;

            protected string $processorClass = 'Processor';

            /** @var array<string, mixed>|null */
            public ?array $job = null;

            /** @var array{string, int}|null */
            public ?array $error = null;

            public function run(): void
            {
                $this->handleChunkedUpload();
            }

            public function sendRequestToBackendWorker(
                string $processor,
                string $actionName,
                mixed $payload = null,
                string $moduleName = '',
                int $maxTimeout = 30,
                int $priority = 0
            ): void {
                $this->job = $payload;
            }

            protected function sendErrorResponse(string $message, int $statusCode = 400): void
            {
                $this->error = [$message, $statusCode];
            }
        };
        $controller->setDI($di);
        $controller->run();

        return $controller;
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function received(int $error = UPLOAD_ERR_OK): array
    {
        return ['file' => [
            'name' => 'a.wav', 'type' => 'audio/wav', 'tmp_name' => '/tmp/php-received', 'error' => $error, 'size' => 1,
        ]];
    }

    public function testListSentByTheClientIsDropped(): void
    {
        $forged = [['file_path' => '/etc/shadow']];

        $withoutFile = $this->upload(['resumableIdentifier' => 'id', 'files' => $forged], []);
        $this->assertNull($withoutFile->job);
        $this->assertSame(['No file uploaded', 400], $withoutFile->error);

        $withFile = $this->upload(['resumableIdentifier' => 'id', 'files' => $forged], $this->received());
        $this->assertNull($withFile->error);
        $this->assertSame(['/tmp/php-received'], array_column($withFile->job['files'], 'file_path'));
    }

    public function testInvalidIdentifierIsRejected(): void
    {
        foreach ([[], ['resumableIdentifier' => 'a/b'], ['resumableIdentifier' => str_repeat('a', 256)]] as $data) {
            $result = $this->upload($data, $this->received());
            $this->assertNull($result->job);
            $this->assertSame(400, $result->error[1]);
        }
    }

    public function testUploadErrorIsReported(): void
    {
        $result = $this->upload(['resumableIdentifier' => 'id'], $this->received(UPLOAD_ERR_INI_SIZE));

        $this->assertNull($result->job);
        $this->assertStringStartsWith('Error ' . UPLOAD_ERR_INI_SIZE, $result->error[0]);
    }
}
