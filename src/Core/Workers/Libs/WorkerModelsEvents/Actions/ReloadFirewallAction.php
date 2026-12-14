<?php

namespace MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions;

use MikoPBX\Core\System\Configs\IptablesConf;

class ReloadFirewallAction implements ReloadActionInterface
{
    /**
     * Applies iptables settings and restart firewall.
     *
     * Fail2ban stop/restart is handled inside reloadFirewall(): flushing the INPUT chain removes
     * fail2ban's jump rules, and a running fail2ban would keep "banning" without enforcement.
     *
     * @param array $parameters
     * @return void
     */
    public function execute(array $parameters = []): void
    {
        IptablesConf::updateFirewallRules();
        IptablesConf::reloadFirewall();
    }
}