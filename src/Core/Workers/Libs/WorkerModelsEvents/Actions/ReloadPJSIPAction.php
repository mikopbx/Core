<?php

namespace MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions;

use MikoPBX\Core\Asterisk\Configs\SIPConf;
use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\Workers\WorkerModelsEvents;

class ReloadPJSIPAction implements ReloadActionInterface
{
    private const int MAX_RETRIES = 3;
    private const int RETRY_DELAY = 30;
    private const string RETRY_KEY = 'sipReloadRetry';

    /**
     * Refreshes SIP configs and reload PJSIP module
     *
     * @param array $parameters
     * @return void
     */
    public function execute(array $parameters = []): void
    {
        if (!SIPConf::reload()) {
            self::scheduleRetry($parameters);
        }
    }

    /**
     * Queues a delayed SIP reload after a failed one, a bounded number of times (#1516).
     *
     * @param array $parameters Parameters of the failed action, a list of parameter sets.
     */
    public static function scheduleRetry(array $parameters = []): void
    {
        // A set without the counter is a new change: it gets the full number of retries
        $done = min(array_map(static fn($set): int => (int)($set[self::RETRY_KEY] ?? 0), $parameters) ?: [0]);
        if ($done >= self::MAX_RETRIES) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'SIP reload failed after ' . self::MAX_RETRIES . ' retries, waiting for the next SIP change',
                LOG_ERR
            );
            return;
        }
        WorkerModelsEvents::invokeAction(self::class, [self::RETRY_KEY => $done + 1], 0, self::RETRY_DELAY);
    }
}
