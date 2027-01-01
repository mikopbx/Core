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

namespace MikoPBX\Core\System\Configs;

use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\System;
use MikoPBX\Core\System\Util;

/**
 * Class ACPIDConf
 *
 * Represents the ACPID configuration.
 *
 * @package MikoPBX\Core\System\Configs
 */
class ACPIDConf extends SystemConfigClass
{
    public const string PROC_NAME = 'acpid';

    /**
     * Pid file shared by both acpid flavours and by the Monit check.
     */
    public const string PID_FILE = '/var/run/' . self::PROC_NAME . '.pid';

    /**
     * Rules directory of the standalone acpid (acpid2) shipped in the amd64 image.
     */
    public const string EVENTS_DIR = '/etc/acpi/events';

    /**
     * Config directory of the BusyBox applet: it runs the handler named after the event.
     */
    public const string BUSYBOX_CONF_DIR = '/etc/acpi';

    /**
     * Handler the BusyBox applet runs for the power button (its built-in PWRF mapping).
     */
    public const string BUSYBOX_POWER_HANDLER = self::BUSYBOX_CONF_DIR . '/PWRF/00000080';

    /**
     * Priority level used to sort configuration objects when generating configs.
     * Lower values mean higher priority.
     */
    public int $priority = 1;

    /**
     * True when the image has no standalone acpid and the BusyBox applet is used (arm64).
     */
    private bool $isBusyBoxApplet;

    /**
     * Constructor for the class.
     *
     * Resolves the acpid binary and builds the start command for the flavour found.
     */
    public function __construct()
    {
        parent::__construct();

        $binPath = Util::which(self::PROC_NAME);
        $this->isBusyBoxApplet = self::isBusyBoxApplet($binPath);
        $this->startCommand = self::buildStartCommand($binPath);
    }

    /**
     * Tells whether the resolved acpid is the BusyBox applet.
     *
     * @param string $binPath Result of Util::which('acpid').
     * @return bool
     */
    public static function isBusyBoxApplet(string $binPath): bool
    {
        return str_contains($binPath, 'busybox');
    }

    /**
     * Builds the start command for the resolved acpid.
     *
     * The standalone daemon takes "-n --pidfile" and a rules directory; the BusyBox
     * applet knows neither option and exits with "invalid option", so it gets its own
     * keys and the directory that holds the event handlers.
     *
     * @param string $binPath Result of Util::which('acpid').
     * @return string
     */
    public static function buildStartCommand(string $binPath): string
    {
        if (self::isBusyBoxApplet($binPath)) {
            return "$binPath -c '" . self::BUSYBOX_CONF_DIR . "' -p " . self::PID_FILE;
        }
        return "$binPath -c '" . self::EVENTS_DIR . "' -n --pidfile " . self::PID_FILE;
    }

    /**
     * Starts the ACPI daemon.
     *
     * @return bool
     */
    public function start(): bool
    {
        if (System::isBooting()) {
            $result = true;
            $this->prepareBusyBoxHandler();
            Processes::mwExecBg($this->startCommand);
        } else {
            $result = $this->reStart();
        }
        return $result;
    }

    /**
     * The BusyBox applet executes the handler file directly, so it must be executable.
     *
     * @return void
     */
    private function prepareBusyBoxHandler(): void
    {
        if (!$this->isBusyBoxApplet) {
            return;
        }
        if (file_exists(self::BUSYBOX_POWER_HANDLER) && !is_executable(self::BUSYBOX_POWER_HANDLER)) {
            chmod(self::BUSYBOX_POWER_HANDLER, 0755);
        }
    }

    /**
     * Restarts the ACPI daemon through Monit.
     */
    public function reStart(): bool
    {
        if(System::isContainer()){
            return true;
        }
        $this->prepareBusyBoxHandler();
        $this->generateMonitConf();
        return $this->monitRestart();
    }

    /**
     * Generates the Monit configuration file for monitoring a specific process.
     * @return bool
     */
    public function generateMonitConf(): bool
    {
        if(System::isContainer()){
            return true;
        }
        $busyboxPath = Util::which('busybox');
        $confPath = $this->getMainMonitConfFile();

        $stopCommand = "/bin/sh -c '$busyboxPath kill -TERM `$busyboxPath cat " . self::PID_FILE . "`'";
        $conf = 'check process ' . self::PROC_NAME . ' with pidfile ' . self::PID_FILE . PHP_EOL .
                '    start program = "'.$this->startCommand.'"'.PHP_EOL.
                '        as uid root and gid root'.PHP_EOL.
                '    stop program = "'.$stopCommand.'"'.PHP_EOL.
                '        as uid root and gid root';
        $this->saveFileContent($confPath, $conf);
        return true;
    }
}
