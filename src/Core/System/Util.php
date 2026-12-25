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

use DateTime;
use Exception;
use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\{CustomFiles};
use MikoPBX\Common\Providers\AmiConnectionCommand;
use MikoPBX\Common\Providers\AmiConnectionListener;
use MikoPBX\Common\Providers\LanguageProvider;
use MikoPBX\Common\Providers\TranslationProvider;
use MikoPBX\Core\Asterisk\AsteriskManager;
use MikoPBX\Core\Asterisk\Configs\AsteriskConfigClass;
use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;
use Phalcon\Di\Di;
use ReflectionClass;
use ReflectionException;
use Throwable;

/**
 * Class Util
 *
 * Universal commands and procedures
 *
 * @package MikoPBX\Core\System
 */
class Util
{
    /**
     * Overrides configuration array with manual attributes for a specific section.
     *
     * @param array $options The original configuration options.
     * @param array|null $manual_attributes The manual attributes to override the options.
     * @param string $section The section to override.
     *
     * @return string The resulting configuration string.
     */
    public static function overrideConfigurationArray(array &$options, ?array $manual_attributes, string $section): string
    {
        $result_config = '';
        if ($manual_attributes !== null && isset($manual_attributes[$section])) {
            foreach ($manual_attributes[$section] as $key => $value) {
                if ($key === 'type') {
                    continue;
                }
                $options[$key] = $value;
            }
        }
        foreach ($options as $key => $value) {
            if (empty($value) || empty($key)) {
                continue;
            }
            if (is_array($value)) {
                // For codec-related keys (allow/disallow), use comma-separated format
                // For other array values, use multiple lines
                if (in_array($key, ['allow', 'disallow'], true)) {
                    $result_config .= "$key = " . implode(',', $value) . "\n";
                } else {
                    array_unshift($value, ' ');
                    $result_config .= trim(implode("\n$key = ", $value)) . "\n";
                }
            } else {
                $result_config .= "$key = $value\n";
            }
        }

        return "$result_config\n";
    }

    /**
     * Initiates a call using the Asterisk Manager Interface (AMI).
     *
     * @param string $peer_number The peer number.
     * @param string $peer_mobile The peer mobile number.
     * @param string $dest_number The destination number.
     *
     * @return array The result of the Originate command.
     * @throws Exception
     */
    public static function amiOriginate(string $peer_number, string $peer_mobile, string $dest_number): array
    {
        $am = self::getAstManager('off');
        $channel = 'Local/' . $peer_number . '@internal-originate';
        $context = ExtensionsConf::ALL_PEERS_CONTEXT;
        $variable = "pt1c_cid=$dest_number,__peer_mobile=$peer_mobile";

        return $am->Originate(
            $channel,
            $dest_number,
            $context,
            '1',
            null,
            null,
            null,
            null,
            $variable,
            null,
            true
        );
    }

    /**
     * Retrieves the Asterisk Manager object.
     *
     * @param string $events Whether to enable events or commands.
     *
     * @return AsteriskManager The Asterisk Manager object.
     *
     * @throws Exception
     */
    public static function getAstManager(string $events = 'on'): AsteriskManager
    {
        if ($events === 'on') {
            $nameService = AmiConnectionListener::SERVICE_NAME;
        } else {
            $nameService = AmiConnectionCommand::SERVICE_NAME;
        }
        $di = Di::getDefault();
        if ($di === null) {
            throw new \Exception("di not found");
        }

        // Try to connect to Asterisk Manager
        $am = $di->getShared($nameService);
        if ($am->isConnected()) {
            return $am;
        }

        return $di->get($nameService);
    }

    /**
     * Generates a random string of a given length.
     *
     * @param int $length The length of the random string (default: 10).
     *
     * @return string The generated random string.
     */
    public static function generateRandomString(int $length = 10): string
    {
        $characters = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        $charactersLength = strlen($characters);
        $randomString = '';
        for ($i = 0; $i < $length; $i++) {
            try {
                $randomString .= $characters[random_int(0, $charactersLength - 1)];
            } catch (Throwable $e) {
                CriticalErrorsHandler::handleExceptionWithSyslog($e);
                $randomString = '';
            }
        }

        return $randomString;
    }

    /**
     * Validates if a string is a valid JSON.
     *
     * @param mixed $jsonString The string to validate.
     *
     * @return bool True if the string is a valid JSON, false otherwise.
     */
    public static function isJson(mixed $jsonString): bool
    {
        return json_validate($jsonString);
    }

    /**
     * Returns the size of a file in megabytes.
     *
     * @param string $filename The filename.
     *
     * @return float|int The size of the file in megabytes.
     */
    public static function mFileSize(string $filename): float|int
    {
        $size = 0;
        if (file_exists($filename)) {
            $tmp_size = filesize($filename);
            if ($tmp_size !== false) {
                // Convert size to megabytes
                $size = $tmp_size;
            }
        }

        return $size;
    }

    /**
     * Returns a string with the specified number of 'X' characters.
     *
     * @param int $length The length of the string.
     *
     * @return string The string with 'X' characters.
     */
    public static function getExtensionX(int $length): string
    {
        $extension = '';
        for ($i = 0; $i < $length; $i++) {
            $extension .= 'X';
        }

        return $extension;
    }

    /**
     * Checks if a file exists and has a non-zero size.
     *
     * @param string $filename The filename.
     *
     * @return ?bool True if the file exists and has a non-zero size, false otherwise.
     */
    public static function recFileExists(string $filename): ?bool
    {
        return (file_exists($filename) && filesize($filename) > 0);
    }

    /**
     * Converts a number to a date if the input is numeric.
     *
     * @param mixed $data The input data.
     *
     * @return string The converted date string or the original input data.
     */
    public static function numberToDate(mixed $data): string
    {
        $re_number = '/^\d+.\d+$/';
        preg_match_all($re_number, $data, $matches, PREG_SET_ORDER, 0);
        if (count($matches) > 0) {
            $data = date('Y.m.d-H:i:s', $data);
        }

        return $data;
    }

    /**
     * Writes content to a file.
     *
     * @param string $filename The path of the file.
     * @param string $data The data to write to the file.
     *
     * @return void
     */
    public static function fileWriteContent(string $filename, string $data): void
    {
        /** @var CustomFiles $res */
        $res = CustomFiles::findFirst([
            'conditions' => 'filepath = :path:',
            'bind' => ['path' => $filename],
        ]);
        if ($res === null) {
            // File is not yet registered in the database, create a new CustomFiles entry
            $res = new CustomFiles();
            $res->writeAttribute('filepath', $filename);
            $res->writeAttribute('mode', CustomFiles::MODE_NONE);
            $res->save();
        }

        $filename_orgn = "$filename.orgn";

        switch ($res->mode) {
            case CustomFiles::MODE_NONE:
                if (file_exists($filename_orgn)) {
                    unlink($filename_orgn);
                }
                file_put_contents($filename, $data);
                break;
            case CustomFiles::MODE_APPEND:
                file_put_contents($filename_orgn, $data);
                // Append to the file
                $data .= "\n\n";
                $data .= base64_decode((string)$res->content);
                file_put_contents($filename, $data);
                break;
            case CustomFiles::MODE_OVERRIDE:
            case CustomFiles::MODE_CUSTOM:
                file_put_contents($filename_orgn, $data);
                // Override the file
                $data = base64_decode((string)$res->content);
                file_put_contents($filename, $data);
                break;
            case CustomFiles::MODE_SCRIPT:
                // Save the original copy.
                file_put_contents($filename_orgn, $data);

                // Save the config file.
                file_put_contents($filename, $data);

                // Apply custom script to the file
                $scriptText = base64_decode((string)$res->content);
                $tempScriptFile = tempnam(sys_get_temp_dir(), 'temp_script.sh');
                file_put_contents($tempScriptFile, $scriptText);
                $command = "/bin/sh $tempScriptFile $filename";
                Processes::mwExec($command);
                unlink($tempScriptFile);

                break;
            default:
        }
    }

    /**
     * Returns the current date as a string with millisecond precision.
     *
     * @return string|null The current date string, or null on error.
     */
    public static function getNowDate(): ?string
    {
        $result = null;
        try {
            $d = new DateTime();
            $result = $d->format("Y-m-d H:i:s.v");
        } catch (Exception $e) {
            unset($e);
        }

        return $result;
    }

    /**
     * Retrieves the extension of a file.
     *
     * @param string $filename The filename.
     *
     * @return string The extension of the file.
     */
    public static function getExtensionOfFile(string $filename): string
    {
        $path_parts = pathinfo($filename);

        return $path_parts['extension'] ?? '';
    }

    /**
     * Removes the extension from a filename.
     *
     * @param string $filename The filename.
     * @param string $delimiter The delimiter character (default: '.').
     *
     * @return string The filename without the extension.
     */
    public static function trimExtensionForFile(string $filename, string $delimiter = '.'): string
    {
        $tmp_arr = explode($delimiter, $filename);
        if (count($tmp_arr) > 1) {
            unset($tmp_arr[count($tmp_arr) - 1]);
            $filename = implode($delimiter, $tmp_arr);
        }

        return $filename;
    }

    /**
     * Get the size of a file in kilobytes.
     *
     * @param string $filename The path to the file.
     * @return float The size of the file in kilobytes.
     */
    public static function getSizeOfFile(string $filename): float
    {
        $result = 0;
        if (file_exists($filename)) {
            $du = self::which('du');
            $awk = self::which('awk');
            Processes::mwExec("$du -d 0 -k '$filename' | $awk  '{ print $1}'", $out);
            $time_str = implode($out);
            preg_match_all('/^\d+$/', $time_str, $matches, PREG_SET_ORDER, 0);
            if (count($matches) > 0) {
                $result = round(1 * $time_str / 1024, 2);
            }
        }

        return $result;
    }

    /**
     * Searches for the executable path of a command.
     *
     * @param string $cmd The command to search for.
     *
     * @return string The path of the executable command, or the command itself if not found.
     */
    public static function which(string $cmd): string
    {
        global $_ENV;

        // Default binary folders to search if PATH is not set or command is not found
        $binaryFolders = $_ENV['PATH'] ?? '/sbin:/bin:/usr/sbin:/usr/bin:/usr/local/bin:/usr/local/sbin';

        // Search for the command in each binary folder
        foreach (explode(':', $binaryFolders) as $path) {
            if (is_executable("$path/$cmd")) {
                return "$path/$cmd";
            }
        }

        // Get BusyBox applets list from cache or generate it
        $busyBoxApplets = self::getBusyBoxCommands();

        // Check if the command is a BusyBox applet
        if (in_array($cmd, $busyBoxApplets)) {
            return "/bin/busybox $cmd"; // Prefix with 'busybox' if it is a BusyBox command
        }

        // Return the command as it is if not found and not a BusyBox applet
        return $cmd;
    }

    /**
     * Fetches or generates the list of BusyBox commands.
     *
     * @return array List of BusyBox commands.
     */
    public static function getBusyBoxCommands(): array
    {
        $filename = '/etc/busybox-commands';
        $commands = file_exists($filename) ? file($filename, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : false;
        if (is_array($commands) && $commands !== []) {
            return $commands;
        }

        // Get the list of BusyBox commands by executing busybox --list
        $output = [];
        if (Processes::mwExec('busybox --list', $output) !== 0 || $output === []) {
            // Do not cache an error message as a list of commands
            return [];
        }

        // Write to a per-process temporary file and rename it, so a concurrent reader never sees a partial list
        $tmpFile = $filename . '.' . getmypid();
        if (file_put_contents($tmpFile, implode("\n", $output)) !== false && !rename($tmpFile, $filename)) {
            unlink($tmpFile);
        }
        return $output;
    }

    /**
     * Sets the Cyrillic font for the console.
     *
     * @return void
     */
    public static function setCyrillicFont(): void
    {
        $setfont = self::which('setfont');
        Processes::mwExec("$setfont /usr/share/consolefonts/Cyr_a8x16.psfu.gz 2>/dev/null");
    }

    /**
     * Translates a text string.
     *
     * @param string $text The text to translate.
     * @param bool $cliLang Whether to use CLI language or web language (default: true).
     * @param array $parameters The parameters to replace in the text.
     *
     * @return string The translated text.
     */
    public static function translate(string $text, bool $cliLang = true, array $parameters=[]): string
    {
        $di = Di::getDefault();
        if ($di !== null) {
            if (!$cliLang) {
                $di->setShared(LanguageProvider::PREFERRED_LANG_WEB, true);
            }
            $text = $di->getShared(TranslationProvider::SERVICE_NAME)->_($text, $parameters);
            if (!$cliLang) {
                $di->remove(LanguageProvider::PREFERRED_LANG_WEB);
            }
        }
        return $text;
    }

    /**
     * Recursively deletes a directory.
     *
     * @param string $dir The directory path to delete.
     *
     * @return void
     *
     * @link http://php.net/manual/en/function.rmdir.php
     */
    public static function rRmDir(string $dir): void
    {
        if (is_dir($dir)) {
            $objects = scandir($dir);
            if ($objects === false) {
                return;
            }

            // Recursively delete files and subdirectories
            foreach ($objects as $object) {
                if ($object != "." && $object != "..") {
                    if (filetype($dir . "/" . $object) == "dir") {
                        self::rRmDir($dir . "/" . $object);
                    } else {
                        unlink($dir . "/" . $object);
                    }
                }
            }

            rmdir($dir);
        }
    }

    /**
     * Generates an SSL certificate.
     *
     * @deprecated Since 2025.1.0, use SslCertificateService::generateSelfSignedCertificate() instead
     * 
     * @param array|null $options The options for the certificate (default: null).
     * @param array|null $config_args_pkey The configuration arguments for the private key (default: null).
     * @param array|null $config_args_csr The configuration arguments for the CSR (default: null).
     *
     * @return array The generated SSL certificate (public and private keys).
     */
    public static function generateSslCert(?array $options = null, ?array $config_args_pkey = null, ?array $config_args_csr = null): array
    {
        // Delegate to the new SslCertificateService
        return SslCertificateService::generateSelfSignedCertificate($options, $config_args_pkey, $config_args_csr);
    }

    /**
     * Checks whether the current system is t2 SDE build.
     *
     * @return bool True if the system is t2 SDE build, false otherwise.
     */
    public static function isT2SdeLinux(): bool
    {
        return file_exists('/etc/t2-sde-build');
    }

    /**
     * Checks whether the current system has systemctl installed and executable.
     *
     * @return bool True if systemctl is available, false otherwise.
     */
    public static function isSystemctl(): bool
    {
        $pathSystemCtl = self::which('systemctl');
        return !empty($pathSystemCtl) && is_executable($pathSystemCtl);
    }

    /**
     * Checks whether the current process is running inside a Docker container.
     *
     * @deprecated Use System::isDocker() for Docker-only check,
     *             System::isContainer() for any container (Docker or LXC),
     *             System::canManageNetwork() for capability-based checks.
     *
     * @return bool True if the process is inside a Docker container, false otherwise.
     */
    public static function isDocker(): bool
    {
        return System::isDocker();
    }

    /**
     * Creates or updates a symlink to a target path.
     *
     * @param string $target The target path.
     * @param string $link The symlink path.
     * @param bool $isFile Whether the symlink should point to a file (false by default).
     *
     * @return bool True if the symlink was created or updated, false otherwise.
     */
    public static function createUpdateSymlink(string $target, string $link, bool $isFile = false): bool
    {
        $need_create_link = true;
        if (is_link($link)) {
            $old_target = readlink($link);
            $need_create_link = ($old_target !== $target);

            // If needed, remove the old symlink.
            if ($need_create_link) {
                $cpPath = self::which('cp');
                // GHSA-wpmh-4cxv-hwc5: escape paths; keep the glob outside the quotes.
                Processes::mwExec("$cpPath " . escapeshellarg($old_target) . '/* ' . escapeshellarg($target));
                unlink($link);
            }
        } elseif (is_dir($link)) {
            // It should be a symlink. Remove the directory.
            rmdir($link);
        } elseif (file_exists($link)) {
            // It should be a symlink. Remove the file.
            unlink($link);
        }

        // Create the target directory if $isFile is false
        if ($isFile === false) {
            self::mwMkdir($target);
        }

        if ($need_create_link) {
            $lnPath = self::which('ln');
            // GHSA-wpmh-4cxv-hwc5: escape attacker-influenceable path args.
            Processes::mwExec("$lnPath -s " . escapeshellarg($target) . ' ' . escapeshellarg($link));
        }

        return $need_create_link;
    }

    /**
     * Creates directories with optional WWW rights.
     *
     * @param string $parameters The space-separated list of directory paths.
     * @param bool $addWWWRights Whether to add WWW rights to the directories.
     *
     * @return bool True if the directories were created successfully, false otherwise.
     */
    public static function mwMkdir(string $parameters, bool $addWWWRights = false): bool
    {
        $result = true;

        // Check if the script is running with root privileges
        if (posix_getuid() === 0) {
            $arrPaths = explode(' ', $parameters);
            if (count($arrPaths) > 0) {
                foreach ($arrPaths as $path) {
                    if (!empty($path) && !file_exists($path)) {
                        $error = null;
                        if (!self::mkdirRaceSafe($path, $error)) {
                            $result = false;
                            SystemMessages::sysLogMsg(
                                __METHOD__,
                                'Error on create folder ' . $path . ': ' . ($error ?? 'unknown error'),
                                LOG_ERR
                            );
                        }
                    }
                    if ($addWWWRights) {
                        self::addRegularWWWRights($path);
                    }
                }
            }
        }

        return $result;
    }

    /**
     * Creates a directory, accepting one another process created in the meantime.
     *
     * mkdir() reports the lost race with an E_WARNING that Whoops turns into an exception
     * before the caller can re-check is_dir() (issue #1348). A scoped handler captures the
     * warning instead: a path that is a directory afterwards counts as created, any other
     * failure goes back to the caller together with the captured cause.
     *
     * @param string $path The directory to create, parent directories included.
     * @param string|null $error The captured warning text when creation failed.
     *
     * @return bool True if the path is a directory after the call.
     */
    private static function mkdirRaceSafe(string $path, ?string &$error): bool
    {
        $error = null;
        set_error_handler(static function (int $errno, string $errstr) use (&$error): bool {
            $error = $errstr;
            return true;
        }, E_WARNING);

        try {
            $created = mkdir($path, 0755, true);
        } finally {
            restore_error_handler();
        }

        return $created || is_dir($path);
    }

    /**
     * Apply regular rights for folders and files
     *
     * @param string|array<string> $folder One path or a list of paths.
     * @param string $skip A path under $folder left as it is (keeps its own owner and rights).
     */
    public static function addRegularWWWRights(mixed $folder, string $skip = ''): void
    {
        if (posix_getuid() === 0) {
            self::warnAboutInvalidPaths($folder, __METHOD__);
            $commands = self::buildRegularWWWRightsCommands(
                $folder,
                $skip,
                self::which('find'),
                self::which('chown'),
                self::which('chmod'),
                self::which('xargs')
            );
            foreach ($commands as $command) {
                Processes::mwExec($command);
            }
        }
    }

    /**
     * Builds the shell commands that apply regular WWW rights.
     *
     * Every path is escaped on its own and passed to find as a separate starting point
     * (GHSA-wpmh-4cxv-hwc5). A space-joined list must not be passed as one string: it
     * becomes a single non-existent path and no rights are applied (#1318).
     *
     * @param string|array<string> $folder One path or a list of paths.
     * @param string $skip A path under $folder left as it is.
     * @return array<string> Commands to run; empty when there is no path.
     */
    private static function buildRegularWWWRightsCommands(
        mixed $folder,
        string $skip,
        string $find,
        string $chown,
        string $chmod,
        string $xargs
    ): array {
        $escapedPaths = self::escapePathList($folder);
        if ($escapedPaths === '') {
            return [];
        }
        $prune = $skip === '' ? '' : '-path ' . escapeshellarg($skip) . ' -prune -o ';
        $findBase = "$find $escapedPaths $prune";
        $xargsChmod = "$xargs -0 -r -P 4 -n 50 $chmod";

        // Optimized: only chmod/chown files that need it (avoids redundant syscalls on thousands of files)
        return [
            "$findBase-type d -not -perm 755 -print0 2>/dev/null | $xargsChmod 755",
            "$findBase-type f -not -perm 644 -print0 2>/dev/null | $xargsChmod 644",
            // -h: a symlink planted by www must not hand its target to www
            "$findBase-not -user www -exec $chown -h www:www {} +",
        ];
    }

    /**
     * Logs path values that are neither a string nor an integer: they are skipped, so a
     * wrong argument would otherwise end in a silent no-op.
     *
     * @param mixed $folder One path or a list of paths.
     * @param string $caller Method name for the log record.
     */
    private static function warnAboutInvalidPaths(mixed $folder, string $caller): void
    {
        foreach (is_array($folder) ? $folder : [$folder] as $path) {
            if ($path !== null && !is_string($path) && !is_int($path)) {
                SystemMessages::sysLogMsg(
                    $caller,
                    'Skipped a non-string path: ' . get_debug_type($path),
                    LOG_WARNING
                );
            }
        }
    }

    /**
     * Escapes one path or a list of paths as separate shell arguments for find.
     *
     * Empty values and anything that is not a string or an integer are skipped
     * (the public callers log the latter, see warnAboutInvalidPaths()).
     *
     * @param mixed $folder One path or a list of paths.
     * @return string Space-separated escaped paths; empty when there is no path.
     */
    private static function escapePathList(mixed $folder): string
    {
        $escaped = [];
        foreach (is_array($folder) ? $folder : [$folder] as $path) {
            if ((is_string($path) || is_int($path)) && (string)$path !== '') {
                $escaped[] = escapeshellarg((string)$path);
            }
        }
        return implode(' ', $escaped);
    }

    /**
     * Adds executable rights to files in a folder.
     *
     * @param string|array<string> $folder One path or a list of paths.
     *
     * @return void
     */
    public static function addExecutableRights(string|array $folder): void
    {
        // Check if the script is running with root privileges
        if (posix_getuid() === 0) {
            self::warnAboutInvalidPaths($folder, __METHOD__);
            $command = self::buildExecutableRightsCommand(
                $folder,
                self::which('find'),
                self::which('chmod'),
                self::which('xargs')
            );
            if ($command !== '') {
                Processes::mwExec($command);
            }
        }
    }

    /**
     * Builds the shell command that adds executable rights; every path is escaped separately.
     *
     * @param string|array<string> $folder One path or a list of paths.
     * @return string Command to run; empty when there is no path.
     */
    private static function buildExecutableRightsCommand(
        string|array $folder,
        string $find,
        string $chmod,
        string $xargs
    ): string {
        $escapedPaths = self::escapePathList($folder);
        if ($escapedPaths === '') {
            return '';
        }
        // Optimized version using xargs for parallel execution
        return "$find $escapedPaths -type f -print0 2>/dev/null | $xargs -0 -P 4 -n 50 $chmod 755";
    }

    /**
     * Parses ini settings from a string.
     *
     * @param string $manual_attributes The ini settings string.
     *
     * @return array An array representing the parsed ini settings.
     */
    public static function parseIniSettings(string $manual_attributes): array
    {
        // Decode the base64-encoded string if it is valid
        $tmp_data = base64_decode($manual_attributes);
        if (base64_encode($tmp_data) === $manual_attributes) {
            $manual_attributes = $tmp_data;
        }
        unset($tmp_data);

        // TRIMMING: Remove leading/trailing spaces and section markers
        $tmp_arr = explode("\n", $manual_attributes);
        foreach ($tmp_arr as &$row) {
            // A comment is dropped here: written into the config, ";--" would swallow the lines below
            $row = trim(AsteriskConfigClass::firstLine(trim($row)));
            $pos = strpos($row, ']');
            if ($pos !== false && str_starts_with($row, '[')) {
                $row = "\n" . substr($row, 0, $pos + 1);
            }
        }
        unset($row);
        $manual_attributes = implode("\n", $tmp_arr);
        // TRIMMING END

        $haveSection = strpos($manual_attributes, '[') !== false;

        $manual_data = [];
        $sections = explode("\n[", str_replace(']', '', $manual_attributes));
        foreach ($sections as $section) {
            $data_rows = explode("\n", trim($section));
            $section_name = trim($data_rows[0] ?? '');
            if (!$haveSection && str_contains($section_name, '=')) {
                // Noname section
                $section_name = ' ';
            } else {
                unset($data_rows[0]);
            }
            $manual_data[$section_name] = [];
            foreach ($data_rows as $row) {
                $value = '';

                // Skip rows without an equal sign
                if (!str_contains($row, '=')) {
                    continue;
                }
                $key = '';
                $arr_value = explode('=', $row);
                if (count($arr_value) > 1) {
                    $key = trim($arr_value[0]);
                    unset($arr_value[0]);
                    $value = trim(implode('=', $arr_value));
                }

                // Skip rows with empty key or value not equal to '0'
                if (($value !== '0' && empty($value)) || empty($key)) {
                    continue;
                }
                if ($section_name === 'endpoint' && in_array($key, ['set_var', 'setvar'], true)) {
                    // PJSIP endpoints only recognize 'set_var'; normalize the legacy
                    // chan_sip 'setvar' spelling so both forms become repeatable lines.
                    $manual_data[$section_name]['set_var'][] = $value;
                } elseif ('setvar' === $key && $section_name === ' ') {
                    $manual_data[$section_name][$key][] = $value;
                } else {
                    $manual_data[$section_name][$key] = $value;
                }
            }
        }

        return $manual_data;
    }

    /**
     * Converts multidimensional array into single array
     *
     * @param array $array
     *
     * @return array
     */
    public static function flattenArray(array $array): array
    {
        $result = [];
        foreach ($array as $value) {
            if (is_array($value)) {
                $result = array_merge($result, self::flattenArray($value));
            } else {
                $result[] = $value;
            }
        }

        return $result;
    }

    /**
     * Try to find full path to php file by class name
     *
     * @param $className
     *
     * @return string|null
     */
    public static function getFilePathByClassName($className): ?string
    {
        $filename = null;
        try {
            $reflection = new ReflectionClass($className);
            $filename = $reflection->getFileName();
        } catch (ReflectionException $exception) {
            SystemMessages::sysLogMsg(__METHOD__, 'ReflectionException ' . $exception->getMessage(), LOG_ERR);
        }

        return $filename;
    }

    /**
     * Adds messages to Syslog.
     * @deprecated Use SystemMessages::sysLogMsg instead
     *
     * @param string $ident The category, class, or method identification.
     * @param string $message The log message.
     * @param int $level The log level (default: LOG_WARNING).
     *
     * @return void
     */
    public static function sysLogMsg(string $ident, string $message, int $level = LOG_WARNING): void
    {
        SystemMessages::sysLogMsg($ident, $message, $level);
    }


    /**
     * Echoes a message and logs it to the system log.
     * @deprecated Use SystemMessages::echoWithSyslog instead
     *
     * @param string $message The message to echo and log.
     *
     * @return void
     */
    public static function echoWithSyslog(string $message): void
    {
        SystemMessages::echoWithSyslog($message);
    }

    /**
     * Is recovery mode
     *
     * @return bool
     */
    public static function isRecoveryMode(): bool
    {
        return file_exists('/offload/livecd');
    }

    /**
     * Resolves an existing path and returns it only when it lies strictly inside $root.
     *
     * Both sides go through realpath(), so "..", duplicate slashes and symlinks that
     * point outside $root are rejected. $root itself is not "inside".
     *
     * @param string $root Directory the path must stay in
     * @param string $path Path to check
     * @return string|null Canonical path, or null when it is missing or outside $root
     */
    public static function resolvePathInside(string $root, string $path): ?string
    {
        // realpath() throws ValueError on a NUL byte; client input must get a plain rejection.
        if (str_contains($root . $path, "\0")) {
            return null;
        }
        $realRoot = realpath($root);
        $realPath = realpath($path);
        if ($realRoot === false || $realPath === false) {
            return null;
        }
        $prefix = rtrim($realRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;

        return str_starts_with($realPath, $prefix) ? $realPath : null;
    }
}
