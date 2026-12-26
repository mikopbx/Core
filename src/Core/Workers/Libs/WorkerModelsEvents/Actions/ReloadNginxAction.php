<?php

namespace MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions;

use MikoPBX\Core\System\Configs\NginxConf;
use RuntimeException;

class ReloadNginxAction implements ReloadActionInterface
{
    /**
     * Regenerates Nginx configuration and applies it with a graceful reload:
     * a restart drops the requests in progress without an answer (#1538).
     *
     * This includes regenerating main HTTP/HTTPS configs with IPv6 listeners
     * when IPv6 is enabled on network interfaces.
     *
     * @param array $parameters
     * @return void
     */
    public function execute(array $parameters = []): void
    {
        $nginxConf = new NginxConf();
        $nginxConf->generateConf();
        if (!$nginxConf->reload()) {
            throw new RuntimeException('Unable to apply the generated nginx configuration');
        }
    }
}
