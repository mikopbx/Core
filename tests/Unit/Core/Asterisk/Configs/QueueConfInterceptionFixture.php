<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Core\Asterisk\Configs\QueueConf;

/**
 * Serves one queue without the database.
 */
final class QueueConfInterceptionFixture extends QueueConf
{
    /**
     * @param array<string, mixed> $queue
     */
    public function __construct(private readonly array $queue)
    {
    }

    public function getQueueData(bool $logSkipped = false): array
    {
        return [$this->queue];
    }
}
