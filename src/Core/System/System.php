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

namespace MikoPBX\Core\System;

use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Core\System\Configs\PHPConf;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadCrondAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadManagerAction;
use MikoPBX\Core\Workers\WorkerModelsEvents;
use Phalcon\Di\Injectable;

/**
 * Class System
 *
 * This class provides various system-level functionalities.
 *
 * @package MikoPBX\Core\System
 * @property \Phalcon\Config\Config config
 */
class System extends Injectable
{
    const string BOOTING_FILE_PATH = '/var/run/mikopbx-booting';

    /**
     * LXC container environment variable value
     * Set by LXC runtime in the 'container' environment variable
     */
    private const string LXC_CONTAINER_ENV_VALUE = 'lxc';

    /**
     * Marker written by root at container boot, readable by php-fpm workers (www)
     */
    private const string LXC_MARKER_FILE = '/etc/.pbx_lxc';

    /**
     * Container env var that opts a Docker container into managing its own iptables (#1110)
     */
    public const string DOCKER_FIREWALL_ENV = 'MIKOPBX_CONTAINER_FIREWALL';

    /**
     * Marker written by root at boot when the Docker firewall opt-in is effective
     */
    private const string DOCKER_FIREWALL_MARKER_FILE = '/etc/.pbx_docker_firewall';

    /**
     * Returns the directory where logs are stored.
     * @deprecated use Directories::getDir(Directories::CORE_LOGS_DIR);
     *
     * @return string - Directory path where logs are stored.
     */
    public static function getLogDir(): string
    {
        return Directories::getDir(Directories::CORE_LOGS_DIR);
    }

    /**
     * Restart modules or services based on the provided actions.
     * @deprecated use WorkerModelsEvents::invokeAction($actionClassNames);
     *
     * @param array $actions - The actions to be performed.
     *
     * @return void
     */
    public static function invokeActions(array $actions): void
    {
        // Process each action
        foreach ($actions as $action => $value) {
            // Restart modules or services based on action
            switch ($action) {
                case 'manager':
                    WorkerModelsEvents::invokeAction(ReloadManagerAction::class);
                    break;
                case 'cron':
                    WorkerModelsEvents::invokeAction(ReloadCrondAction::class);
                    break;
                default:
            }
        }
    }

    /**
     * Sets the system clock to a unix timestamp and stores it in the hardware clock.
     *
     * The timestamp is absolute, so neither the PBX nor the browser timezone takes part.
     *
     * @param int $timeStamp Unix timestamp.
     *
     * @return bool True when the system clock was set.
     */
    public static function setDate(int $timeStamp): bool
    {
        $date = Util::which('date');
        $hwclock = Util::which('hwclock');
        if (Processes::mwExec("$date -s @$timeStamp") !== 0) {
            return false;
        }
        Processes::mwExec("$hwclock -w");
        return true;
    }

    /**
     * Reboots the system after calling system_reboot_cleanup()
     * Works for both Docker containers and VM/Hardware installations
     *
     * @return void
     */
    public static function reboot(): void
    {
        if (self::isDocker()) {
            // For Docker: Create flag file that docker-entrypoint monitors
            touch('/tmp/rebooting');
            SystemMessages::sysLogMsg(__METHOD__, 'Docker container restart initiated', LOG_INFO);

            // Give some time for logs to be written
            sleep(1);
        } else {
            // For VM/Hardware: Use standard pbx_reboot
            $pbx_reboot = Util::which('pbx_reboot');
            SystemMessages::sysLogMsg(__METHOD__, "System reboot initiated via $pbx_reboot", LOG_INFO);
            Processes::mwExecBg("$pbx_reboot", "/dev/null", 1);
        }
    }

    /**
     * Reboots the system after calling system_reboot_cleanup()
     * @deprecated Use System::reboot() instead.
     * @return void
     */
    public static function rebootSync(): void
    {
        System::reboot();
    }

    /**
     * Shutdown the system.
     * Works for both Docker containers and VM/Hardware installations.
     */
    public static function shutdown(): void
    {
        if (self::isDocker()) {
            // For Docker: Create shutdown flag that docker-entrypoint monitors
            touch('/tmp/shutdown');
            SystemMessages::sysLogMsg(__METHOD__, 'Docker container shutdown initiated', LOG_INFO);

            // Give some time for logs to be written
            sleep(1);
        } else {
            // For VM/Hardware: Use standard shutdown in background
            $shutdown = Util::which('shutdown');
            Processes::mwExecBg($shutdown, '/dev/null', 1);
        }
    }

    /**
     * Configures the system timezone according to the PBXTimezone setting.
     *
     * @return void
     */
    public static function timezoneConfigure(): void
    {
        // Get the timezone setting from the database
        $timezone = PbxSettings::getValueByKey(PbxSettings::PBX_TIMEZONE);

        // If /etc/TZ or /etc/localtime exist, delete them
        if (file_exists('/etc/TZ')) {
            unlink("/etc/TZ");
        }
        if (file_exists('/etc/localtime')) {
            unlink("/etc/localtime");
        }

        // If a timezone is set, configure it
        if ($timezone) {
            // The path to the zone file
            $zone_file = "/usr/share/zoneinfo/$timezone";

            // If the zone file exists, copy it to /etc/localtime
            if (! file_exists($zone_file)) {
                return;
            }
            $cp = Util::which('cp');
            Processes::mwExec("$cp $zone_file /etc/localtime");

            // Write the timezone to /etc/TZ and set the TZ environment variable
            file_put_contents('/etc/TZ', $timezone);
            putenv("TZ=$timezone");

            // Execute the export TZ command and configure PHP's timezone
            Processes::mwExec("export TZ;");
            PHPConf::phpTimeZoneConfigure();
        }
    }

    /**
     * Setup locales
     * @return void
     */
    public static function setupLocales(): void
    {
        $pid = pcntl_fork();
        if($pid === 0){
            $busyBoxPath = Util::which('busybox');
            Processes::mwExec("$busyBoxPath mount -o remount,rw /offload 2> /dev/null");
            $locales = ['en_US', 'en_GB', 'ru_RU'];
            $localeDefPath = Util::which('localedef');
            $localePath = Util::which('locale');
            foreach ($locales as $locale) {
                if (Processes::mwExec("$localePath -a | grep $locale") === 0) {
                    continue;
                }
                shell_exec("$localeDefPath -i $locale -f UTF-8 $locale.UTF-8");
            }
            Processes::mwExec("$busyBoxPath mount -o remount,ro /offload 2> /dev/null");
            exit(0);
        }
    }

    /**
     * Calculate the hash of SSL certificates and extract them from ca-certificates.crt.
     *
     * @return void
     */
    public static function sslRehash(): void
    {
        // Paths to system commands
        $openSslPath = Util::which('openssl');
        $cutPath     = Util::which('cut');

        // Get OpenSSL directory and cert file
        $openSslDir  = trim(shell_exec("$openSslPath version -d | $cutPath -d '\"' -f 2")??'');
        $certFile    = "$openSslDir/certs/ca-certificates.crt";
        $tmpFile     = tempnam('/tmp', 'cert-');
        $rawData     = file_get_contents($certFile);
        $certs       = explode(PHP_EOL . PHP_EOL, $rawData);
        foreach ($certs as $cert) {
            if (!str_contains($cert, '-----BEGIN CERTIFICATE-----')) {
                continue;
            }
            file_put_contents($tmpFile, $cert);
            $hash = trim(shell_exec("$openSslPath x509 -subject_hash -noout -in '$tmpFile'")??'');
            rename($tmpFile, "$openSslDir/certs/$hash.0");
        }
        if (file_exists($tmpFile)) {
            unlink($tmpFile);
        }
    }

/**
     * Check if the system is booting
     *
     * @return boolean
     */
    public static function isBooting(): bool
    {
        return file_exists(self::BOOTING_FILE_PATH);
    }

    /**
     * Set the system as booting
     *
     * @param boolean $booting
     * @return void
     */
    public static function setBooting(bool $booting): void
    {
        if ($booting) {
            file_put_contents(self::BOOTING_FILE_PATH, 'true');
        } elseif (file_exists(self::BOOTING_FILE_PATH)) {
            unlink(self::BOOTING_FILE_PATH);
        }
    }

    /**
     * Check if the system is running in Docker container
     *
     * @return bool True if running in Docker, false otherwise
     */
    public static function isDocker(): bool
    {
        return file_exists('/.dockerenv');
    }

    /**
     * Check if the system is running in any container (Docker or LXC)
     *
     * Use this for UI/informational purposes where we need to know
     * if we're in any container environment.
     *
     * @return bool True if running in any container, false otherwise
     */
    public static function isContainer(): bool
    {
        return self::isDocker() || self::isLxc();
    }

    /**
     * Check if the system can manage its own network configuration
     *
     * Docker: false - Docker runtime manages networking
     * LXC: true - LXC containers manage their own network like VMs
     * Bare-metal: true - Full network control
     *
     * @return bool True if system can configure network, false otherwise
     */
    public static function canManageNetwork(): bool
    {
        return !self::isDocker();
    }

    /**
     * Check if the system can manage firewall (iptables)
     *
     * Docker: false - Host manages iptables for port forwarding, unless the container
     *         opted in with MIKOPBX_CONTAINER_FIREWALL=1 (see refreshDockerFirewallMarker())
     * LXC: depends on CAP_NET_ADMIN capability
     * Bare-metal: true - Full firewall control
     *
     * @return bool True if system can manage iptables, false otherwise
     */
    public static function canManageFirewall(): bool
    {
        if (self::isDocker()) {
            // Decided as root at boot: php-fpm workers see neither the env nor a working iptables
            return file_exists(self::DOCKER_FIREWALL_MARKER_FILE);
        }

        if (self::isLxc()) {
            return self::hasIptablesCapability();
        }

        return true;
    }

    /**
     * Check if iptables is available and functional
     *
     * Tests if iptables commands can be executed successfully.
     * Used to detect CAP_NET_ADMIN capability in LXC containers.
     *
     * @return bool True if iptables works, false otherwise
     */
    private static function hasIptablesCapability(): bool
    {
        static $hasCapability = null;

        if ($hasCapability === null) {
            $iptables = Util::which('iptables');
            if (empty($iptables)) {
                $hasCapability = false;
            } else {
                Processes::mwExec("$iptables -L -n 2>/dev/null", $output, $returnCode);
                $hasCapability = ($returnCode === 0);
            }

            // Log detection result for LXC debugging
            if (self::isLxc()) {
                SystemMessages::sysLogMsg(
                    __METHOD__,
                    'LXC iptables capability: ' . ($hasCapability ? 'available' : 'unavailable (CAP_NET_ADMIN missing?)'),
                    LOG_INFO
                );
            }
        }

        return $hasCapability;
    }

    /**
     * Detect Docker container networking mode
     *
     * Distinguishes between Docker `--network=host` and Docker bridge networking
     * by comparing `/sys/class/net/eth0/iflink` and `/sys/class/net/eth0/ifindex`:
     * with a veth pair (bridge), the two values differ; without it (host or
     * bare-metal), they are equal.
     *
     * Possible return values:
     *  - 'native'  - not running in Docker at all (LXC or bare-metal)
     *  - 'host'    - Docker with --network=host (or eth0 has no veth pair)
     *  - 'bridge'  - Docker with default bridge networking (client IP hidden)
     *  - 'unknown' - cannot determine (eth0 missing or sysfs unreadable)
     *
     * @return string One of 'native'|'host'|'bridge'|'unknown'
     */
    public static function getDockerNetworkMode(): string
    {
        if (!self::isDocker()) {
            return 'native';
        }

        $iflinkPath  = '/sys/class/net/eth0/iflink';
        $ifindexPath = '/sys/class/net/eth0/ifindex';
        $iflink      = file_exists($iflinkPath) ? trim(@file_get_contents($iflinkPath) ?: '') : '';
        $ifindex     = file_exists($ifindexPath) ? trim(@file_get_contents($ifindexPath) ?: '') : '';

        return self::detectDockerNetworkMode(true, $iflink !== '' ? $iflink : null, $ifindex !== '' ? $ifindex : null);
    }

    /**
     * Pure helper for {@see getDockerNetworkMode()} — testable without filesystem.
     *
     * @param bool        $isDocker Whether the host is detected as Docker.
     * @param string|null $iflink   Contents of /sys/class/net/eth0/iflink, or null if unreadable.
     * @param string|null $ifindex  Contents of /sys/class/net/eth0/ifindex, or null if unreadable.
     *
     * @return string One of 'native'|'host'|'bridge'|'unknown'
     */
    public static function detectDockerNetworkMode(bool $isDocker, ?string $iflink, ?string $ifindex): string
    {
        if (!$isDocker) {
            return 'native';
        }

        if ($iflink === null || $ifindex === null || $iflink === '' || $ifindex === '') {
            return 'unknown';
        }

        return $iflink !== $ifindex ? 'bridge' : 'host';
    }

    /**
     * Check if the system is running on ARM64 architecture
     *
     * @return bool True if running on ARM64/aarch64, false otherwise
     */
    public static function isARM64(): bool
    {
        $pbxEnvDetect = '/sbin/pbx-env-detect';

        if (file_exists($pbxEnvDetect) && is_executable($pbxEnvDetect)) {
            $archOutput = [];
            Processes::mwExec("$pbxEnvDetect --arch 2>/dev/null", $archOutput);
            $arch = trim(implode('', $archOutput));

            return $arch === 'aarch64';
        }

        // Fallback: check uname
        $uname = Util::which('uname');
        $unameOutput = [];
        Processes::mwExec("$uname -m", $unameOutput);
        $arch = trim(implode('', $unameOutput));

        return in_array($arch, ['aarch64', 'arm64'], true);
    }

    /**
     * Check if the system is running on AMD64/x86_64 architecture
     *
     * @return bool True if running on AMD64/x86_64, false otherwise
     */
    public static function isAMD64(): bool
    {
        $pbxEnvDetect = '/sbin/pbx-env-detect';

        if (file_exists($pbxEnvDetect) && is_executable($pbxEnvDetect)) {
            $archOutput = [];
            Processes::mwExec("$pbxEnvDetect --arch 2>/dev/null", $archOutput);
            $arch = trim(implode('', $archOutput));

            return $arch === 'x86_64';
        }

        // Fallback: check uname
        $uname = Util::which('uname');
        $unameOutput = [];
        Processes::mwExec("$uname -m", $unameOutput);
        $arch = trim(implode('', $unameOutput));

        return in_array($arch, ['x86_64', 'amd64'], true);
    }

    /**
     * Check if the system is running in LXC container
     *
     * LXC (Linux Containers) are system containers that behave like lightweight VMs.
     * Unlike Docker, LXC containers can manage their own networking and firewall.
     *
     * Detection methods:
     * 1. Marker file written at boot by {@see refreshLxcMarker()}. php-fpm workers run as www
     *    with clear_env, so they see neither of the other two sources (#1295)
     * 2. 'container' environment variable (set by LXC runtime)
     * 3. Fallback: Read /proc/1/environ for container=lxc (root only, mode 0400)
     *
     * @return bool True if running in LXC, false otherwise
     */
    public static function isLxc(): bool
    {
        return file_exists(self::LXC_MARKER_FILE) || self::isLxcByEnvironment();
    }

    /**
     * Write or remove the LXC marker file so that unprivileged processes can detect LXC.
     *
     * Called by ContainerEntrypoint as root on every container boot, before php-fpm starts.
     */
    public static function refreshLxcMarker(): void
    {
        if (self::isLxcByEnvironment()) {
            file_put_contents(self::LXC_MARKER_FILE, self::LXC_CONTAINER_ENV_VALUE . PHP_EOL);
        } elseif (file_exists(self::LXC_MARKER_FILE)) {
            unlink(self::LXC_MARKER_FILE);
        }
    }

    /**
     * Write or remove the Docker firewall marker that {@see canManageFirewall()} reads (#1110).
     *
     * Called by ContainerEntrypoint as root on every container boot, before php-fpm starts.
     * The decision is made here because php-fpm workers (www, clear_env) cannot see the
     * container env or run iptables.
     */
    public static function refreshDockerFirewallMarker(): void
    {
        // docker0 visible = host netns even if eth0 is a veth (Docker inside LXC with --network=host)
        $networkMode = is_dir('/sys/class/net/docker0') ? 'host' : self::getDockerNetworkMode();
        $allowed = self::isDocker() && self::isDockerFirewallAllowed(
            getenv(self::DOCKER_FIREWALL_ENV),
            $networkMode,
            self::hasIptablesCapability()
        );
        if ($allowed) {
            $allowed = file_put_contents(self::DOCKER_FIREWALL_MARKER_FILE, '1' . PHP_EOL) !== false;
        } elseif (file_exists(self::DOCKER_FIREWALL_MARKER_FILE)) {
            unlink(self::DOCKER_FIREWALL_MARKER_FILE);
        }
        if (getenv(self::DOCKER_FIREWALL_ENV) === '1') {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'Container firewall ' . ($allowed ? 'enabled' : 'refused: needs own network (not host) and NET_ADMIN'),
                $allowed ? LOG_INFO : LOG_WARNING
            );
        }
    }

    /**
     * Pure helper for {@see refreshDockerFirewallMarker()}.
     *
     * Host networking is refused: flushing INPUT there would wipe the host's own firewall.
     * shortcut: assumes the client IP is visible (Linux bridge, macvlan/ipvlan); behind NAT that hides it
     * (Docker Desktop, userland-proxy) fail2ban may ban the gateway and lock everyone out. Upgrade: add the
     * gateway to ignoreip if such reports appear.
     *
     * @param string|false $env          Value of MIKOPBX_CONTAINER_FIREWALL, false if unset.
     * @param string       $networkMode  Result of {@see getDockerNetworkMode()}.
     * @param bool         $iptablesWorks Whether iptables runs (NET_ADMIN granted).
     */
    public static function isDockerFirewallAllowed(string|false $env, string $networkMode, bool $iptablesWorks): bool
    {
        return $env === '1' && $networkMode === 'bridge' && $iptablesWorks;
    }


    /**
     * Detect LXC from the process environment: works for root, not for php-fpm workers.
     */
    private static function isLxcByEnvironment(): bool
    {
        // Check container environment variable (set by LXC runtime)
        if (getenv('container') === self::LXC_CONTAINER_ENV_VALUE) {
            return true;
        }

        // Fallback: check init process environment
        // Needed when PHP process doesn't inherit the container env var
        $environ = @file_get_contents('/proc/1/environ');
        if ($environ !== false && strpos($environ, 'container=' . self::LXC_CONTAINER_ENV_VALUE) !== false) {
            return true;
        }

        return false;
    }

    /**
     * Get the board type from /etc/miko-board file
     *
     * Returns the hardware board identifier (e.g., 'opi', 'rpi', 'generic').
     * The file is created during system build and contains a single line with the board type.
     *
     * @return string Board type string, or 'unknown' if the file does not exist
     */
    public static function getBoardType(): string
    {
        $boardFile = '/etc/miko-board';
        if (file_exists($boardFile)) {
            $board = trim(file_get_contents($boardFile));
            $board = substr($board, 0, 64);
            if ($board !== '' && preg_match('/^[a-zA-Z0-9._-]+$/', $board)) {
                return $board;
            }
        }

        return 'unknown';
    }

    /**
     * Get the CPU architecture identifier
     *
     * @return string 'arm64' or 'amd64'
     */
    public static function getArchitecture(): string
    {
        return self::isARM64() ? 'arm64' : 'amd64';
    }

    /**
     * Get the environment type identifier
     *
     * @return string 'docker', 'lxc', or 'bare'
     */
    public static function getEnvironmentType(): string
    {
        if (self::isDocker()) {
            return 'docker';
        }
        if (self::isLxc()) {
            return 'lxc';
        }

        return 'bare';
    }

    /**
     * Get platform identification parameters for release server requests
     *
     * Returns an array with ARCH, TYPE, BOARD and DOCKER_NETWORK_MODE keys
     * suitable for merging into HTTP request payloads to releases.mikopbx.com.
     *
     * @return array{ARCH: string, TYPE: string, BOARD: string, DOCKER_NETWORK_MODE: string}
     */
    private static ?array $platformInfoCache = null;

    public static function getPlatformInfo(): array
    {
        if (self::$platformInfoCache === null) {
            self::$platformInfoCache = [
                'ARCH' => self::getArchitecture(),
                'TYPE' => self::getEnvironmentType(),
                'BOARD' => self::getBoardType(),
                'DOCKER_NETWORK_MODE' => self::getDockerNetworkMode(),
            ];
        }

        return self::$platformInfoCache;
    }
}
