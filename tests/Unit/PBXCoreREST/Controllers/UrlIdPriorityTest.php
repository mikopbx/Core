<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Controllers;

use MikoPBX\PBXCoreREST\Controllers\BaseRestController;
use MikoPBX\PBXCoreREST\Controllers\Files\RestController as FilesController;
use Phalcon\Di\FactoryDefault;
use Phalcon\Http\Request;
use PHPUnit\Framework\TestCase;

/**
 * GHSA-g76c-3785-rxp2: permissions are checked against the URL, so an ID sent
 * in the body must never replace the one from the URL, even when it is "0".
 */
final class UrlIdPriorityTest extends TestCase
{
    private const string BODY_ID = '/storage/usbdisk1/mikopbx/log/system/messages';

    private function container(string $method): FactoryDefault
    {
        $_SERVER['REQUEST_METHOD'] = $method;
        $di = new FactoryDefault();
        $di->setShared('request', new class (self::BODY_ID) extends Request {
            public function __construct(private readonly string $bodyId)
            {
            }

            /** @return array<string, mixed> */
            public function getData(): array
            {
                return ['id' => $this->bodyId, 'filename' => $this->bodyId];
            }
        });

        return $di;
    }

    private function controller(string $method): object
    {
        $controller = new class extends BaseRestController {
            protected string $processorClass = 'Processor';

            /** @var array<string, mixed>|null */
            public ?array $job = null;

            protected function getActionMapping(): array
            {
                return ['PUT' => ['resource' => 'update'], 'POST' => ['collection' => 'create']];
            }

            protected function getAllowedCustomMethods(): array
            {
                return ['GET' => ['status']];
            }

            protected function isResourceLevelMethod(string $method): bool
            {
                return true;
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
        };
        $controller->setDI($this->container($method));

        return $controller;
    }

    public function testCrudUsesTheIdFromTheUrl(): void
    {
        foreach (['0', '12', 'tmp/a.txt'] as $id) {
            foreach (['GET', 'PUT'] as $method) {
                $controller = $this->controller($method);
                $controller->handleCRUDRequest($id);
                $this->assertSame($id, $controller->job['id']);
            }
        }
    }

    public function testCustomMethodUsesTheIdFromTheUrl(): void
    {
        $controller = $this->controller('GET');
        $controller->handleCustomRequest('0', 'status');

        $this->assertSame('0', $controller->job['id']);
    }

    public function testCollectionRequestKeepsTheIdFromTheBody(): void
    {
        $controller = $this->controller('POST');
        $controller->handleCRUDRequest();

        $this->assertSame(self::BODY_ID, $controller->job['id']);
    }

    public function testFilesRequireThePathInTheUrl(): void
    {
        foreach (['GET', 'PUT', 'DELETE'] as $method) {
            $controller = new class extends FilesController {
                public bool $queued = false;
                public ?int $errorCode = null;

                public function sendRequestToBackendWorker(
                    string $processor,
                    string $actionName,
                    mixed $payload = null,
                    string $moduleName = '',
                    int $maxTimeout = 30,
                    int $priority = 0
                ): void {
                    $this->queued = true;
                }

                protected function sendErrorResponse(string $message, int $statusCode = 400): void
                {
                    $this->errorCode = $statusCode;
                }
            };
            $controller->setDI($this->container($method));
            $controller->handleCRUDRequest();

            $this->assertFalse($controller->queued);
            $this->assertSame(400, $controller->errorCode);
        }
    }
}
