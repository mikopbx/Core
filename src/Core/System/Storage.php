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

use Error;
use JsonException;
use MikoPBX\Common\Config\ClassLoader;
use MikoPBX\Common\Models\PbxExtensionModules;
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Common\Models\SoundFiles;
use MikoPBX\Common\Models\Storage as StorageModel;
use MikoPBX\Common\Providers\ConfigProvider;
use MikoPBX\Common\Providers\MainDatabaseProvider;
use MikoPBX\Core\Asterisk\CdrDb;
use MikoPBX\Core\Config\RegisterDIServices;
use MikoPBX\Core\System\Configs\NginxConf;
use MikoPBX\Core\System\Configs\PbxConf;
use MikoPBX\Core\System\Configs\SyslogConf;
use MikoPBX\Core\System\ConsoleMenu\Utilities\MenuStyleConfig;
use MikoPBX\Core\System\Upgrade\UpdateDatabase;
use MikoPBX\Modules\PbxExtensionUtils;
use MikoPBX\PBXCoreREST\Lib\SoundFiles\ConvertAudioFileAction;

use MikoPBX\Common\Models\StorageSettings;
use MikoPBX\PBXCoreREST\Workers\WorkerApiCommands;
use Phalcon\Di\Injectable;
use function MikoPBX\Common\Config\appPath;

/**
 * Class Storage
 *
 * Manages storage-related operations.
 *
 * @package MikoPBX\Core\System
 * @property \Phalcon\Config\Config config
 */
class Storage extends Injectable
{
    /**
     * Written by pbx_firmware when a single-disk update could not re-adopt Storage (#1491).
     * While it exists, initial_storage_part_four "update" refuses to format partition 4.
     */
    public const STORAGE_PRESERVE_FAILED_MARKER = '/cf/storage-preserve-failed';

    /**
     * Move read-only sounds to the storage.
     * This function assumes a storage disk is mounted.
     *
     * @return void
     */
    public function moveReadOnlySoundsToStorage(): void
    {
        // Check if a storage disk is mounted
        if (!self::isStorageDiskMounted()) {
            return;
        }

        // Create the current media directory if it doesn't exist
        $currentMediaDir =  $this->config->path('asterisk.customSoundDir') . '/';
        if (!file_exists($currentMediaDir)) {
            Util::mwMkdir($currentMediaDir);
        }

        $soundFiles = SoundFiles::find();

        // Iterate through each sound file
        foreach ($soundFiles as $soundFile) {
            if (stripos($soundFile->path, '/offload/asterisk/sounds/other/') === 0) {
                $newPath = $currentMediaDir . pathinfo($soundFile->path)['basename'];

                // Copy the sound file to the new path
                if (copy($soundFile->path, $newPath)) {
                    // ConvertAudioFileAction returns the canonical preview-format path
                    // (currently webm) as $result->data[0]. Use that instead of guessing
                    // an extension — the previous hardcoded ".mp3" silently broke when
                    // the converter switched to webm.
                    $convertResult = ConvertAudioFileAction::convertAudioFile($newPath);
                    if ($convertResult->success && !empty($convertResult->data[0])) {
                        $soundFile->path = $convertResult->data[0];

                        if (file_exists($soundFile->path)) {
                            $soundFile->update();
                        }
                    }
                }
            }
        }
        unset($soundFiles);
    }

    /**
     * Check if a storage disk is mounted.
     *
     * @param string $filter Optional filter for the storage disk.
     * @param string $mount_dir If the disk is mounted, the mount directory will be stored in this variable.
     * @return bool Returns true if the storage disk is mounted, false otherwise.
     */
    public static function isStorageDiskMounted(string $filter = '', string &$mount_dir = ''): bool
    {
        // Container-aware check: in Docker/LXC the host mounts a volume
        // directly at /storage (no usbdisk1 subdirectory in the mount
        // table). The df-based fallback below searches for "usbdisk1" in
        // the mount table and will never find it, causing a false
        // "storage disk not connected" alarm. See GitHub #956.
        if (System::isContainer() && is_dir('/storage') && is_writable('/storage')) {
            $mount_dir = '/storage';
            return true;
        }

        // Check if it's a non-T2SDE Linux and /storage/usbdisk1/ exists
        // (created by Storage::configure() during boot).
        if (
            !Util::isT2SdeLinux()
            && file_exists('/storage/usbdisk1/')
        ) {
            $mount_dir = '/storage/usbdisk1/';
            return true;
        }
        if ('' === $filter) {
            $varEtcDir = Directories::getDir(Directories::CORE_VAR_ETC_DIR);
            $filename = "$varEtcDir/storage_device";

            // If the storage_device file exists, read its contents as the filter,
            // otherwise use 'usbdisk1' as the filter
            if (file_exists($filename)) {
                $filter = file_get_contents($filename);
            } else {
                $filter = 'usbdisk1';
            }
        }
        $grep = Util::which('grep');
        $mount = Util::which('mount');
        $awk = Util::which('awk');
        $head = Util::which('head');

        $filter = escapeshellarg($filter);

        // Execute the command to filter the mount points based on the filter
        $out = shell_exec("$mount | $grep $filter | $awk '{print $3}' | $head -n 1");
        $mount_dir = trim($out ?? '');
        return ($mount_dir !== '');
    }

    /**
     * Copy MOH (Music on Hold) files to the storage.
     * This function assumes a storage disk is mounted.
     *
     * @return void
     */
    public function copyMohFilesToStorage(): void
    {
        // Check if a storage disk is mounted
        if (!self::isStorageDiskMounted()) {
            return;
        }

        $oldMohDir =  $this->config->path('asterisk.astvarlibdir') . '/sounds/moh';
        $currentMohDir = $this->config->path('asterisk.mohdir');

        // If the old MOH directory doesn't exist or unable to create the current MOH directory, return
        if (!file_exists($oldMohDir) || Util::mwMkdir($currentMohDir)) {
            return;
        }

        $files = scandir($oldMohDir);

        // Iterate through each file in the old MOH directory
        foreach ($files as $file) {
            if (in_array($file, ['.', '..'])) {
                continue;
            }

            // Copy the file from the old MOH directory to the current MOH directory
            if (copy($oldMohDir . '/' . $file, $currentMohDir . '/' . $file)) {
                $sound_file = new SoundFiles();
                $sound_file->path = $currentMohDir . '/' . $file;
                $sound_file->category = SoundFiles::CATEGORY_MOH;
                $sound_file->name = $file;
                $sound_file->save();
            }
        }
    }

    /**
     * Create a file system on a disk.
     *
     * @param string $dev The device path of the disk.
     * @return bool Returns true if the file system creation process is initiated, false otherwise.
     */
    public static function mkfsDisk(string $dev): bool
    {
        if (!file_exists($dev)) {
            $dev = "/dev/$dev";
        }
        if (!file_exists($dev)) {
            return false;
        }
        $dir = '';
        self::isStorageDiskMounted($dev, $dir);

        // If the disk is not mounted or successfully unmounted, proceed with the file system creation
        if (empty($dir) || self::umountDisk($dir)) {
            $st = new self();
            // Initiate the file system creation process
            $st->formatEntireDisk($dev, true);
            sleep(1);

            return (self::statusMkfs($dev) === 'inprogress');
        }

        // Error occurred during disk unmounting
        return false;
    }

    /**
     * Unmount a disk.
     *
     * @param string $dir The mount directory of the disk.
     * @return bool Returns true if the disk is successfully unmounted, false otherwise.
     */
    public static function umountDisk(string $dir): bool
    {
        $umount = Util::which('umount');
        $rm = Util::which('rm');

        // If the disk is mounted, terminate processes using the disk and unmount it
        if (self::isStorageDiskMounted($dir)) {
            $escapedDir = escapeshellarg($dir);
            Processes::mwExec("/sbin/shell_functions.sh 'killprocesses' $escapedDir -TERM 0");
            Processes::mwExec("$umount $escapedDir");
        }
        $result = !self::isStorageDiskMounted($dir);

        // If the disk is successfully unmounted and the directory exists, remove the directory
        if ($result && file_exists($dir)) {
            Processes::mwExec("$rm -rf " . escapeshellarg($dir));
        }

        return $result;
    }

    /**
     * Format a disk locally using parted command and create one partition
     *
     * @param string $device The device path of the disk.
     * @param bool $bg Whether to run the command in the background.
     * @return bool Returns true if the disk formatting process is initiated, false otherwise.
     */
    public function formatEntireDisk(string $device, bool $bg = false): bool
    {
        $parted = Util::which('parted');

        // First, remove existing partitions and then create a new msdos partition table and ext4 partition
        // This command deletes all existing partitions and creates a new primary partition using the full disk
        $escapedDevice = escapeshellarg($device);
        $command = "$parted --script --align optimal $escapedDevice 'mklabel gpt'";
        Processes::mwExec($command);  // Apply the command to clear the partition table

        // Now create a new partition that spans the entire disk
        $createPartCommand = "$parted --script --align optimal $escapedDevice 'mkpart primary ext4 0% 100%'";
        $retVal = Processes::mwExec($createPartCommand);

        // Log the result of the create partition command
        SystemMessages::sysLogMsg(__CLASS__, "$createPartCommand returned $retVal", LOG_INFO);

        // Force kernel to re-read partition table after parted changes
        self::syncAndRereadPartitions($device);

        // Get the newly created partition name with retry (kernel may need time to create device node)
        $retryDelays = [1, 2, 5, 5, 7];
        $partition = '';
        foreach ($retryDelays as $attempt => $delay) {
            $partition = self::getDevPartName($device, '1', true);
            if (!empty($partition)) {
                break;
            }
            $attemptNum = $attempt + 1;
            SystemMessages::sysLogMsg(__CLASS__, "Partition not found after parted, retry {$attemptNum}/" . count($retryDelays) . " (wait {$delay}s)", LOG_WARNING);
            sleep($delay);
            self::syncAndRereadPartitions($device);
        }

        if (empty($partition)) {
            SystemMessages::sysLogMsg(__CLASS__, "Failed to find partition on $device after formatting", LOG_ERR);
            return false;
        }

        return $this->formatPartition($partition, $bg);
    }

    /**
     * Format a disk locally (part 2) using mkfs command.
     *
     * @param string $partition The partition for format, "/dev/sdb1" or "/dev/nvme0n1p1".
     * @param bool $bg Whether to run the command in the background.
     * @return bool Returns true if the disk formatting process is successfully completed, false otherwise.
     */
    public function formatPartition(string $partition, bool $bg = false): bool
    {
        $mkfs = Util::which("mkfs.ext4");
        $cmd = "$mkfs " . escapeshellarg($partition);
        if ($bg === false) {
            // Execute the mkfs command and check the return value
            $retVal = Processes::mwExec("$cmd 2>&1");
            SystemMessages::sysLogMsg(__CLASS__, "$cmd returned $retVal");
            $result = ($retVal === 0);
            if ($result) {
                // Flush filesystem metadata to disk so UUID is immediately visible to lsblk
                Processes::mwExec('sync');
            }
        } else {
            usleep(200000);
            // Execute the mkfs command in the background
            Processes::mwExecBg($cmd);
            $result = true;
        }

        return $result;
    }

    /**
     * Get the status of mkfs process on a disk.
     *
     * @param string $dev The device path of the disk.
     * @return string Returns the status of mkfs process ('inprogress' or 'ended').
     */
    public static function statusMkfs(string $dev): string
    {
        if (!file_exists($dev)) {
            $dev = "/dev/$dev";
        }
        $out = [];
        $psPath = Util::which('ps');
        $grepPath = Util::which('grep');

        // Execute the command to check the status of mkfs process
        $escapedDev = escapeshellarg($dev);
        Processes::mwExec("$psPath -A -f | $grepPath -F -- $escapedDev | $grepPath mkfs | $grepPath -v grep", $out);
        $mount_dir = trim(implode('', $out));

        return empty($mount_dir) ? 'ended' : 'inprogress';
    }

    /**
     * Selects the storage disk and performs the necessary configuration.
     *
     * @param bool $automatic Flag to determine if the disk should be selected automatically
     * @param bool $forceFormatStorage Flag to determine if the disk should be formatted
     * @return bool Returns true on success, false otherwise
     */
    public static function selectAndConfigureStorageDisk(
        bool $automatic = false,
        bool $forceFormatStorage = false
    ): bool {
        $storage = new self();

        // Check if the storage disk is already mounted
        if (self::isStorageDiskMounted()) {
            // Only show message and pause in interactive (console) mode
            if (!$automatic) {
                SystemMessages::echoWithSyslog(PHP_EOL . " " . Util::translate('Storage disk is already mounted...') . " ");
                sleep(2);
            }
            return true;
        }

        $validDisks = [];
        // Get all available hard drives
        $all_hdd = $storage->getAllHdd();
        $system_disk = '';
        $selected_disk = ['size' => 0, 'id' => ''];
        // Iterate through all available hard drives
        foreach ($all_hdd as $disk) {
            $additional = '';
            $fourthPartitionName = self::getDevPartName($disk['id'], '4');
            $isLiveCd = ($disk['sys_disk'] && file_exists('/offload/livecd'));
            $isMountedSysDisk = (!empty($disk['mounted']) && $disk['sys_disk'] && file_exists($fourthPartitionName));

            // Check if the disk is a system disk and is mounted
            if ($isMountedSysDisk || $isLiveCd) {
                $system_disk = $disk['id'];
                $additional .= "\033[31;1m [SYSTEM]\033[0m";
            } elseif ($disk['mounted']) {
                // If disk is mounted but not a system disk, continue to the next iteration
                continue;
            }

            // Check if the current disk is larger than the previously selected disk
            if ($selected_disk['size'] === 0 || $disk['size'] > $selected_disk['size']) {
                $selected_disk = $disk;
            }

            $part = $disk['sys_disk'] ? '4' : '1';
            $partitionName = self::getDevPartName($disk['id'], $part);
            if (self::isStorageDisk($partitionName)) {
                $additional .= "\033[33;1m [STORAGE] \033[0m";
            }

            // Check if the disk is a system disk and has a valid partition
            if ($disk['size'] < 2 * 1024) {
                // If the disk size is less than 2 gb, continue to the next iteration
                continue;
            }

            // Add the valid disk to the validDisks array
            $validDisks[$disk['id']] = "      |- {$disk['id']}, {$disk['size_text']}, {$disk['vendor']}$additional\n";
        }

        if (empty($validDisks)) {
            // If no valid disks were found, log a message and return 0
            $message = ' - ' . Util::translate('Valid disks not found...');
            SystemMessages::echoWithSyslog($message);
            SystemMessages::echoToTeletype(PHP_EOL . $message);
            sleep(3);
            return false;
        }

        // Check if the disk selection should be automatic
        if ($automatic) {
            $target_disk_storage = $selected_disk['id'];
            SystemMessages::echoToTeletype(
                PHP_EOL . '   - ' . "Automatically selected storage disk is $target_disk_storage"
            );
        } else {
            echo PHP_EOL . " " . Util::translate('Select the drive to store the data.');
            echo PHP_EOL . " " . Util::translate('Selected disk:') . "\033[33;1m [{$selected_disk['id']}] \033[0m " . PHP_EOL . PHP_EOL;
            echo(PHP_EOL . " " . Util::translate('Valid disks are:') . " " . PHP_EOL . PHP_EOL);
            foreach ($validDisks as $disk) {
                echo($disk);
            }
            echo PHP_EOL;
            // Open standard input in binary mode for interactive reading
            $fp = fopen('php://stdin', 'rb');
            if ($forceFormatStorage) {
                echo '*******************************************************************************
* ' . Util::translate('WARNING') . '
* - ' . Util::translate('everything on this device will be erased!') . '
* - ' . Util::translate('this cannot be undone!') . '
*******************************************************************************';
            }
            // Otherwise, prompt the user to enter a disk
            do {
                $prompt = PHP_EOL . Util::translate('Enter the device name:') . Util::translate('(default value = ') . $selected_disk['id'] . ') :';
                $target_disk_storage = trim(MenuStyleConfig::readLine($prompt, $fp));
                if ($target_disk_storage === '') {
                    $target_disk_storage = $selected_disk['id'];
                }
            } while (!array_key_exists($target_disk_storage, $validDisks));
        }

        // Determine the disk partition and format if necessary
        $dev_disk = "/dev/$target_disk_storage";
        if (!empty($system_disk) && $system_disk === $target_disk_storage) {
            $part = "4";
        } else {
            $part = "1";
        }
        $partitionName = self::getDevPartName($target_disk_storage, $part);
        if ($part === '1' && (!self::isStorageDisk($partitionName) || $forceFormatStorage)) {
            echo PHP_EOL . Util::translate('Partitioning and formatting storage disk') . ': ' . $dev_disk . '...' . PHP_EOL;
            if (!$storage->formatEntireDisk($dev_disk)) {
                echo PHP_EOL . " - ERROR: Failed to format disk $dev_disk." . PHP_EOL;
                SystemMessages::sysLogMsg(__CLASS__, "formatEntireDisk failed for $dev_disk", LOG_ERR);
                sleep(5);
                return false;
            }
        } elseif ($part === '4' && $forceFormatStorage) {
            echo PHP_EOL . Util::translate('Formatting storage partition 4 on disk') . ': ' . $dev_disk . '...' . PHP_EOL;
            passthru(
                'exec </dev/console >/dev/console 2>/dev/console; /sbin/initial_storage_part_four create '
                . escapeshellarg($dev_disk)
            );
        } elseif ($part === '4') {
            echo PHP_EOL . Util::translate('Update storage partition 4 on disk') . ': ' . $dev_disk . '...' . PHP_EOL;
            passthru(
                'exec </dev/console >/dev/console 2>/dev/console; /sbin/initial_storage_part_four update '
                . escapeshellarg($dev_disk),
                $part4Result
            );
            if ($part4Result === 14) {
                // #1491: partition 4 holds an existing Storage that does not mount, or the last firmware
                // update could not preserve it. It is not formatted automatically.
                echo PHP_EOL . " - ERROR: Partition 4 on $dev_disk keeps existing Storage data and was NOT formatted."
                    . PHP_EOL . " - Repair it from the backup superblock (see the messages above), or format it"
                    . " on purpose with: /sbin/initial_storage_part_four create $dev_disk" . PHP_EOL;
                SystemMessages::sysLogMsg(
                    __CLASS__,
                    "initial_storage_part_four update refused to format $dev_disk",
                    LOG_ERR
                );
                sleep(5);
                return false;
            }
        }

        // Retry partition detection — kernel may need time to update device nodes after formatting
        $retryDelays = [1, 2, 5, 5, 7];
        $partitionName = '';
        foreach ($retryDelays as $attempt => $delay) {
            $partitionName = self::getDevPartName($target_disk_storage, $part, true);
            if (!empty($partitionName)) {
                break;
            }
            $attemptNum = $attempt + 1;
            echo " - Partition not found, retry {$attemptNum}/" . count($retryDelays) . " (wait {$delay}s)..." . PHP_EOL;
            sleep($delay);
            self::syncAndRereadPartitions($dev_disk);
        }

        // Use retry to ensure UUID is available after formatting
        // (kernel may need time to update partition metadata)
        echo PHP_EOL . ' - Waiting for partition UUID...' . PHP_EOL;
        $uuid = self::getUuidWithRetry($partitionName);
        if (empty($uuid)) {
            echo PHP_EOL . " - ERROR: Failed to obtain UUID for $partitionName." . PHP_EOL;
            echo " - Storage disk cannot be configured." . PHP_EOL;
            SystemMessages::sysLogMsg(__CLASS__, "Failed to obtain UUID for $partitionName", LOG_ERR);
            sleep(5);
            return false;
        }

        echo " - UUID obtained: $uuid" . PHP_EOL;

        // Create an array of disk data
        $data = [
            'device' => $dev_disk,
            'uniqid' => $uuid,
            'filesystemtype' => 'ext4',
            'name' => 'Storage №1'
        ];

        // Save the disk settings
        echo ' - Saving disk settings...' . PHP_EOL;
        $storage->saveDiskSettings($data);

        if (file_exists('/offload/livecd')) {
            // Do not need to start the PBX, it's the station installation in LiveCD mode.
            echo ' - LiveCD mode: disk settings saved, skipping PBX configuration.' . PHP_EOL;
            return true;
        }
        MainDatabaseProvider::recreateDBConnections();

        // Configure the storage
        echo ' - Mounting storage disk...' . PHP_EOL;
        $storage->configure();
        MainDatabaseProvider::recreateDBConnections();
        $success = self::isStorageDiskMounted();

        if ($success === true && $automatic) {
            SystemMessages::echoStartMsg(' - Storage disk mounted successfully, rebooting...');
            sleep(3);
            System::reboot();
            return true;
        }

        if ($automatic && !$success) {
            SystemMessages::echoStartMsg(' - Storage disk was not mounted automatically...');
        }

        fclose(STDERR);
        echo ' - Updating database...' . PHP_EOL;

        // Update the database
        $dbUpdater = new UpdateDatabase();
        $dbUpdater->updateDatabaseStructure();

        $STDERR = fopen('php://stderr', 'wb');
        CdrDb::checkDb();

        // Restart syslog
        echo ' - Restarting services...' . PHP_EOL;
        $sysLog = new SyslogConf();
        $sysLog->reStart();

        // Configure PBX
        $pbx = new PbxConf();
        $pbx->configure();

        // Restart processes related to storage
        Processes::processPHPWorker(WorkerApiCommands::class);

        // Check if the disk was mounted successfully
        if ($success === true) {
            echo PHP_EOL . ' - ' . Util::translate('Storage disk was mounted successfully...') . PHP_EOL;
            SystemMessages::sysLogMsg(__CLASS__, 'Storage disk mounted successfully', LOG_INFO);
        } else {
            echo PHP_EOL . ' - ' . Util::translate('Failed to mount the disc...') . PHP_EOL;
            SystemMessages::sysLogMsg(__CLASS__, 'Failed to mount storage disk', LOG_ERR);
        }

        if ($STDERR !== false) {
            fclose($STDERR);
        }

        return $success;
    }

    /**
     * Retrieves the partition name of a device.
     *
     * @param string $dev The device name
     * @param string $part The partition number
     * @param bool $verbose print verbose messages
     * @return string The partition name
     */
    public static function getDevPartName(string $dev, string $part, bool $verbose = false): string
    {
        $diskName = basename(trim($dev));
        $blockDevices = self::getBlockDevices();

        // Exact match by kernel name: a substring match turned 'sda' into 'sdaa' and '' into every disk.
        $pathToDisk = '';
        foreach ($blockDevices as $device) {
            if ($device['type'] === 'disk' && basename($device['name']) === $diskName) {
                $pathToDisk = $device['name'];
                break;
            }
        }
        if ($verbose) {
            echo "Get dev full path..." . PHP_EOL;
            echo "Source dev: $dev, result full path: $pathToDisk" . PHP_EOL;
        }

        // The partition number comes from the kernel, so partition 1 does not match partitions 11 or 21.
        $devName = '';
        if ($pathToDisk !== '') {
            foreach ($blockDevices as $device) {
                if ($device['type'] !== 'part' || $device['pkname'] !== $pathToDisk) {
                    continue;
                }
                $partitionFile = '/sys/class/block/' . basename($device['name']) . '/partition';
                if (file_exists($partitionFile) && trim((string)file_get_contents($partitionFile)) === $part) {
                    $devName = $device['name'];
                    break;
                }
            }
        }
        if ($devName === '' && $verbose) {
            echo "---   partition $part of '$pathToDisk' not found, 'lsblk -r -p -o NAME,TYPE,PKNAME'   ---" . PHP_EOL;
            foreach ($blockDevices as $device) {
                echo "{$device['name']} {$device['type']} {$device['pkname']}" . PHP_EOL;
            }
            echo "---   ---   ---" . PHP_EOL;
        }
        return $devName;
    }

    /**
     * Lists block devices with their full paths, types, parent devices and filesystem UUIDs.
     *
     * The partition table is not re-read here: callers that changed it run syncAndRereadPartitions().
     *
     * @return array<int, array{name: string, type: string, pkname: string, uuid: string}>
     */
    private static function getBlockDevices(): array
    {
        $lsBlkPath = Util::which('lsblk');
        $out = [];
        if (Processes::mwExec("$lsBlkPath -n -p -a -r -o NAME,TYPE,PKNAME,UUID", $out) !== 0) {
            return [];
        }
        $devices = [];
        foreach ($out as $line) {
            // Raw mode escapes spaces inside values, so the columns are separated by single spaces.
            // exec() strips trailing whitespace, so empty trailing columns (no parent, no UUID) are missing.
            // mwExec() merges stderr into the output: a warning line has no '/dev/' path in the first column.
            $columns = explode(' ', trim($line, "\r\n"));
            if (count($columns) < 2 || count($columns) > 4 || !str_starts_with($columns[0], '/dev/')) {
                continue;
            }
            $columns = array_pad($columns, 4, '');
            $devices[] = [
                'name' => $columns[0],
                'type' => $columns[1],
                'pkname' => $columns[2],
                'uuid' => $columns[3],
            ];
        }
        return $devices;
    }

    /**
     * Check if a storage disk is valid.
     *
     * @param string $device The device path of the storage disk.
     * @return bool Returns true if the storage disk is valid, false otherwise.
     */
    public static function isStorageDisk(string $device): bool
    {
        // Check if the device path exists
        if (empty($device) || !file_exists($device)) {
            return false;
        }
        $result = false;
        $out = [];

        $uid_part = 'UUID=' . self::getUuid($device);
        $storage = new self();
        $format = $storage->getFsType($device);
        // If the file system type is not available, return false
        if (empty($format)) {
            echo("For Disk $device ($uid_part), FS_TYPE empty...") . PHP_EOL;
            return false;
        }
        $tmp_dir = '/tmp/mnt_' . time();
        Util::mwMkdir($tmp_dir);
        echo("For Disk $device get $uid_part, FS_TYPE=$format...") . PHP_EOL;
        $mount  = Util::which('mount');
        $umount = Util::which('umount');
        $rm     = Util::which('rm');

        $mountArgs = '-t ' . escapeshellarg($format) . ' ' . escapeshellarg($uid_part) . ' ' . escapeshellarg($tmp_dir);
        Processes::mwExec("$mount $mountArgs", $out);
        if (is_dir("$tmp_dir/mikopbx") && trim(implode('', $out)) === '') {
            $result = true;
            echo("Disk $device is storage...") . PHP_EOL;
        }

        // Check if the storage disk is mounted, and unmount if necessary
        if (self::isStorageDiskMounted($device)) {
            Processes::mwExec("$umount " . escapeshellarg($device));
        }

        // Check if the storage disk is unmounted, and remove the temporary directory
        if (!self::isStorageDiskMounted($device)) {
            Processes::mwExec("$rm -rf " . escapeshellarg($tmp_dir));
        }

        return $result;
    }

    /**
     * Saves the disk settings to the database.
     *
     * @param array $data The disk settings data to be saved.
     * @param string $id The ID of the disk settings to be updated (default: '1').
     * @return void
     */
    public function saveDiskSettings(array $data, string $id = '1'): void
    {
        $disk_data = $this->getDiskSettings($id);
        if (count($disk_data) === 0) {
            $storage_settings = new StorageModel();
        } else {
            $storage_settings = StorageModel::findFirst([
                'conditions' => 'id = :id:',
                'bind' => ['id' => $id],
            ]);
        }
        foreach ($data as $key => $value) {
            $storage_settings->writeAttribute($key, $value);
        }
        if (!$storage_settings->save()) {
            echo PHP_EOL . "Fail save new storage ID in database..." . PHP_EOL;
        }
    }

    /**
     * Retrieves the disk settings from the database.
     *
     * @param string $id The ID of the disk (optional).
     * @return array The disk settings.
     */
    public function getDiskSettings(string $id = ''): array
    {
        $data = [];
        if ('' === $id) {
            // Return all disk settings.
            $data = StorageModel::find()->toArray();
        } else {
            // Return disk settings for the specified ID.
            $pbxSettings = StorageModel::findFirst([
                'conditions' => 'id = :id:',
                'bind' => ['id' => $id],
            ]);
            if ($pbxSettings !== null) {
                $data = $pbxSettings->toArray();
            }
        }

        return $data;
    }

    /**
     * Configures the storage settings.
     */
    public function configure(): void
    {
        $varEtcDir = Directories::getDir(Directories::CORE_VAR_ETC_DIR);
        $storage_dev_file = "$varEtcDir/storage_device";
        if (!Util::isT2SdeLinux()) {
            // Configure for non-T2Sde Linux
            file_put_contents($storage_dev_file, "/storage/usbdisk1");
            $this->updateConfigWithNewMountPoint("/storage/usbdisk1");
            $this->createWorkDirs();
            NginxConf::setupLog();
            return;
        }

        $cf_disk = '';

        // Remove the storage_dev_file if it exists
        if (file_exists($storage_dev_file)) {
            unlink($storage_dev_file);
        }

        // Check if cfdevice file exists and get its content
        if (file_exists($varEtcDir . '/cfdevice')) {
            $cf_disk = trim(file_get_contents($varEtcDir . '/cfdevice'));
        }

        $disks = $this->getDiskSettings();
        $conf = '';

        // Loop through each disk
        foreach ($disks as $disk) {
            clearstatcache();
            $dev = $this->getStorageDev($disk, $cf_disk);
            // Check if the disk exists
            if (!$this->hddExists($dev)) {
                SystemMessages::sysLogMsg(__METHOD__, "HDD - $dev doesn't exist");
                continue;
            }

            // Check if the disk is marked as media or storage_dev_file doesn't exist
            if ($disk['media'] === '1' || !file_exists($storage_dev_file)) {
                SystemMessages::sysLogMsg(__METHOD__, "Update the storage_dev_file and the mount point configuration");
                file_put_contents($storage_dev_file, "/storage/usbdisk{$disk['id']}");
                $this->updateConfigWithNewMountPoint("/storage/usbdisk{$disk['id']}");
            }

            $formatFs = $this->getFsType($dev);

            // Check if the file system type matches the expected type
            if ($formatFs !== $disk['filesystemtype'] && !($formatFs === 'ext4' && $disk['filesystemtype'] === 'ext2')) {
                SystemMessages::sysLogMsg(__METHOD__, "The file system type has changed {$disk['filesystemtype']} -> $formatFs. The disk will not be connected.");
                continue;
            }
            $uuid = self::getUuid($dev);
            $str_uid = "UUID=$uuid";
            $conf .= "$str_uid /storage/usbdisk{$disk['id']} $formatFs async,rw 0 0\n";
            $mount_point = "/storage/usbdisk{$disk['id']}";
            Util::mwMkdir($mount_point);
            SystemMessages::sysLogMsg(__METHOD__, "Create mount point: $conf");

            $mountPath = Util::which('mount');
            $mountCmd = "$mountPath -t " . escapeshellarg($formatFs) . ' ' . escapeshellarg($str_uid)
                . ' ' . escapeshellarg($mount_point);
            $resultMountCode = Processes::mwExec($mountCmd, $out);
            if($resultMountCode !== 0){
                echo("Fail mount $dev whith $str_uid, FS_TYPE - $formatFs...") . PHP_EOL;
                echo("Trying check device $dev ...") . PHP_EOL;
                passthru(escapeshellarg("/sbin/fsck.$formatFs") . ' -y ' . escapeshellarg($dev));
                echo("Trying mount device $dev ...") . PHP_EOL;
                $resultMountCode = Processes::mwExec($mountCmd, $out);
                echo("Result mount code $resultMountCode ...") . PHP_EOL;
            }

            // Pin a legacy 'STORAGE-DISK-*' row to the mounted partition, so the next boot finds it by UUID
            // and does not depend on disk names (#1131). Only a partition that already holds MikoPBX data
            // is pinned (createWorkDirs() has not run yet), so a wrong name-based guess stays temporary.
            if ($resultMountCode === 0 && $uuid !== ''
                && self::isLegacyUniqid($disk['uniqid']) && is_dir("$mount_point/mikopbx")) {
                SystemMessages::sysLogMsg(__METHOD__, "Storage {$disk['id']}: uniqid {$disk['uniqid']} -> $uuid ($dev)", LOG_WARNING);
                $this->saveDiskSettings(['uniqid' => $uuid], $disk['id']);
            }

            // Storage on the system disk mounts again after a firmware update failed to preserve it
            // (#1491): drop the marker that keeps initial_storage_part_four from formatting partition 4.
            if (
                $resultMountCode === 0
                && $cf_disk !== ''
                && file_exists(self::STORAGE_PRESERVE_FAILED_MARKER)
                && $dev === self::getDevPartName("/dev/$cf_disk", '4')
            ) {
                SystemMessages::sysLogMsg(
                    __METHOD__,
                    "Storage $dev mounts again, removing " . self::STORAGE_PRESERVE_FAILED_MARKER,
                    LOG_WARNING
                );
                unlink(self::STORAGE_PRESERVE_FAILED_MARKER);
            }
        }

        // Save the configuration to the fstab file
        $this->saveFstab($conf);

        // Create necessary working directories
        $this->createWorkDirs();
    }

    /**
     * Updates the configuration file with the new mount point.
     *
     * After mount storage we will change /mountpoint/ to new $mount_point value
     *
     * @param string $mount_point The new mount point.
     * @throws Error If the original configuration file has a broken format.
     */
    private function updateConfigWithNewMountPoint(string $mount_point): void
    {
        $settingsFile = '/etc/inc/mikopbx-settings.json';
        $staticSettingsFileOrig = '/etc/inc/mikopbx-settings-orig.json';
        if (!file_exists($staticSettingsFileOrig)) {
            copy($settingsFile, $staticSettingsFileOrig);
        }

        $jsonString = file_get_contents($staticSettingsFileOrig);
        try {
            $data = json_decode($jsonString, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new Error("$staticSettingsFileOrig has broken format");
        }
        foreach ($data as $rootKey => $rootEntry) {
            foreach ($rootEntry as $nestedKey => $entry) {
                if (stripos($entry, '/mountpoint') !== false) {
                    $data[$rootKey][$nestedKey] = str_ireplace('/mountpoint', $mount_point, $entry);
                }
            }
        }

        $newJsonString = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        file_put_contents($settingsFile, $newJsonString);
        $this->updateEnvironmentAfterChangeMountPoint();
    }

    /**
     * Updates the environment after changing the mount point.
     * - Recreates the config provider and updates the config variable.
     * - Reloads classes from system and storage disks.
     * - Reloads all providers.
     */
    private function updateEnvironmentAfterChangeMountPoint(): void
    {
        // Update config variable
        ConfigProvider::recreateConfigProvider();
        $this->config = $this->di->getShared(ConfigProvider::SERVICE_NAME);

        // Reload cached values
        Directories::reset();

        // Reload classes from system and storage disks
        ClassLoader::init();

        // Reload all providers
        RegisterDIServices::init();
    }

    /**
     * Creates the necessary working directories and symlinks.
     *
     * @return void
     */
    private function createWorkDirs(): void
    {
        $path = '';
        $busyBoxPath = Util::which('busybox');
        Processes::mwExec("$busyBoxPath mount -o remount,rw /offload 2> /dev/null");

        $isLiveCd = file_exists('/offload/livecd');

        // Create directories
        $arrConfig = $this->config->toArray();
        foreach ($arrConfig as $rootEntry) {
            foreach ($rootEntry as $key => $entry) {
                if (stripos($key, 'path') === false && stripos($key, 'dir') === false) {
                    continue;
                }
                if (file_exists($entry)) {
                    continue;
                }
                if ($isLiveCd && str_starts_with($entry, '/offload/')) {
                    continue;
                }
                $path .= " $entry";
            }
        }

        if (!empty($path)) {
            Util::mwMkdir($path);
        }

        $downloadCacheDir = appPath('sites/pbxcore/files/cache');
        if (!$isLiveCd) {
            Util::mwMkdir($downloadCacheDir);
            Util::createUpdateSymlink(Directories::getDir(Directories::WWW_DOWNLOAD_CACHE_DIR), $downloadCacheDir);
        }
        
        // Ensure Volt cache directory exists
        $voltCacheDir = Directories::getDir(Directories::APP_VOLT_CACHE_DIR);
        if (!file_exists($voltCacheDir)) {
            Util::mwMkdir($voltCacheDir);
        }

        // Asterisk sounds: expose writable sounds directory at the path Asterisk
        // actually reads from (${astdatadir}/sounds = /offload/asterisk/sounds).
        // Stock Asterisk has no astsoundsdir directive, so we use a symlink —
        // same pattern as createAssetsSymlinks/createViewSymlinks below.
        // Base languages live at /offload/asterisk/sounds-base/ (rootfs), which
        // SoundFilesConf::start() copies into the writable target on first boot.
        // Without this symlink, custom Language Pack modules and pre-converted
        // codec formats are invisible to Asterisk (issue #1038).
        Util::createUpdateSymlink(
            Directories::getDir(Directories::AST_SOUNDS_DIR),
            '/offload/asterisk/sounds'
        );

        $this->createAssetsSymlinks();
        $this->createViewSymlinks();
        $this->createAGIBINSymlinks($isLiveCd);

        Util::createUpdateSymlink(Directories::getDir(Directories::WWW_UPLOAD_DIR), '/ultmp');

        $filePath = appPath('src/Core/Asterisk/Configs/lua/extensions.lua');
        Util::createUpdateSymlink($filePath, '/etc/asterisk/extensions.lua');

        $this->clearCacheFiles();
        $this->clearTmpFiles();
        $this->applyFolderRights();
        Processes::mwExec("$busyBoxPath mount -o remount,ro /offload 2> /dev/null");
    }

    /**
     * Clears the cache files for various directories.
     *
     * @return void
     */
    public function clearCacheFiles(): void
    {
        $assetsCacheDir = Directories::getDir(Directories::APP_ASSETS_CACHE_DIR);
        
        $cacheDirs = [];
        $cacheDirs[] = Directories::getDir(Directories::WWW_UPLOAD_DIR);
        $cacheDirs[] = Directories::getDir(Directories::WWW_DOWNLOAD_CACHE_DIR);
        $cacheDirs[] = $assetsCacheDir . '/js';
        $cacheDirs[] = $assetsCacheDir . '/css';
        $cacheDirs[] = $assetsCacheDir . '/img';
        $cacheDirs[] = Directories::getDir(Directories::APP_VIEW_CACHE_DIR);
        $cacheDirs[] = Directories::getDir(Directories::APP_VOLT_CACHE_DIR);
        $rmPath = Util::which('rm');

        // Clear cache files for each directory
        foreach ($cacheDirs as $cacheDir) {
            if (!empty($cacheDir)) {
                Processes::mwExec("$rmPath -rf $cacheDir/*");
            }
        }

        // Delete boot cache folders if storage disk is mounted
        if (is_dir('/mountpoint') && self::isStorageDiskMounted()) {
            Processes::mwExec("$rmPath -rf /mountpoint");
        }
    }

    /**
     * Clear files in temp directories
     * @return void
     */
    private function clearTmpFiles(): void
    {
        $timeout = Util::which('timeout');
        $find = Util::which('find');
        $mv = Util::which('mv');
        $rm = Util::which('rm');
        $nice = Util::which('nice');
        $tmpDir = Directories::getDir(Directories::CORE_TEMP_DIR);
        if (!file_exists($tmpDir)) {
            return;
        }
        // Trying to get a list of files
        Processes::mwExec("$timeout 10 $find $tmpDir -type f", $out, $ret);
        if ($ret !== 0) {
            // there are too many files in the temporary directory, we will clear them
            // it may cause a failure when setting access rights (chown)
            $resDirForRm = "$tmpDir-" . time();
            shell_exec("$mv '$tmpDir' '$resDirForRm'");
            if (file_exists("$resDirForRm/swapfile")) {
                // Saving only the swap file
                shell_exec("$mv '$resDirForRm/swapfile' '$tmpDir/swapfile'");
            }
            // Let's start deleting temporary files
            Processes::mwExecBg("$nice -n 19 $rm -rf $resDirForRm");
        }
        Util::mwMkdir($tmpDir, true);
    }

    /**
     * Retrieves the storage device for the given disk.
     *
     * @param array $disk The disk information.
     * @param string $cf_disk The cf_disk information.
     * @return string The storage device path.
     */
    private function getStorageDev(array $disk, string $cf_disk): string
    {
        $legacyUniqid = self::isLegacyUniqid($disk['uniqid']);
        if (!$legacyUniqid) {
            // Find the partition name by UID.
            $dev = self::findPartitionByUuid((string)$disk['uniqid']);
            if ($dev !== '' && $this->hddExists($dev)) {
                // Disk exists.
                return $dev;
            }
        }
        // Determine the disk by its name.
        if ($disk['device'] !== "/dev/$cf_disk") {
            // If it's a regular disk, use partition 1.
            return self::getDevPartName($disk['device'], '1');
        }

        // The configured device is the system disk now. Kernel disk names are not stable between boots,
        // so it may be a separate storage disk that swapped names with the system disk (#1131).
        $otherStorage = $legacyUniqid ? $this->findUnmountedStorageDisk() : '';
        $dev = self::pickSystemDiskFallback($otherStorage, self::getDevPartName($disk['device'], '4'), $legacyUniqid);
        if ($otherStorage !== '') {
            SystemMessages::sysLogMsg(__METHOD__, "{$disk['device']} is the system disk now, using storage partition $otherStorage found on another disk", LOG_WARNING);
        } elseif ($dev === '') {
            SystemMessages::sysLogMsg(__METHOD__, "Storage partition UUID={$disk['uniqid']} not found, refusing to mount system partition 4 in its place", LOG_ERR);
        }
        return $dev;
    }

    /**
     * Chooses the storage partition when the configured device turned out to be the system disk.
     *
     * Only legacy rows fall back by name: they cannot tell a single-disk install from a separate disk,
     * so a MikoPBX storage partition on another disk wins, then system partition 4. A row with a real
     * UUID that was not found must not be replaced by a name-based guess.
     *
     * @param string $otherStorage Unmounted storage partition found on a non-system disk, or ''.
     * @param string $systemPart4 Partition 4 of the system disk.
     * @param bool $legacyUniqid Whether the row stores a 'STORAGE-DISK-*' placeholder instead of the UUID.
     * @return string The partition to mount, or '' to mount nothing.
     */
    public static function pickSystemDiskFallback(string $otherStorage, string $systemPart4, bool $legacyUniqid): string
    {
        if (!$legacyUniqid) {
            return '';
        }
        return $otherStorage !== '' ? $otherStorage : $systemPart4;
    }

    /**
     * Installations made before #374 store a 'STORAGE-DISK-*' placeholder instead of the partition UUID.
     *
     * @param string|null $uniqid The m_Storage.uniqid value.
     * @return bool
     */
    public static function isLegacyUniqid(?string $uniqid): bool
    {
        return empty($uniqid) || str_contains($uniqid, 'STORAGE-DISK');
    }

    /**
     * Finds the device that holds a filesystem with the given UUID.
     *
     * @param string $uuid The filesystem UUID.
     * @return string The device path, e.g. "/dev/sdb1" or "/dev/mapper/vg-data", or '' if there is none.
     */
    private static function findPartitionByUuid(string $uuid): string
    {
        if ($uuid === '') {
            return '';
        }
        foreach (self::getBlockDevices() as $device) {
            if ($device['uuid'] === $uuid) {
                return $device['name'];
            }
        }
        return '';
    }

    /**
     * Finds partition 1 with MikoPBX storage layout on an unmounted non-system disk.
     *
     * @return string The partition path, or '' if there is none.
     */
    private function findUnmountedStorageDisk(): string
    {
        foreach ($this->getAllHdd() as $hdd) {
            if ($hdd['sys_disk'] || !empty($hdd['mounted'])) {
                continue;
            }
            $partition = self::getDevPartName($hdd['id'], '1');
            if ($partition !== '' && self::isStorageDisk($partition)) {
                return $partition;
            }
        }
        return '';
    }

    /**
     * Checks if a hard drive exists based on the provided disk identifier.
     *
     * @param string $disk The disk identifier, such as a device path.
     * @return bool Returns true if the disk exists and has a non-empty UUID, false otherwise.
     */
    private function hddExists(string $disk): bool
    {
        // Check if the given disk identifier points to a directory.
        if (is_dir($disk)) {
            SystemMessages::sysLogMsg(__METHOD__, $disk . ' is a dir, not disk', LOG_DEBUG);
            return false;
        }

        // Check if the file corresponding to the disk exists.
        if (!file_exists($disk)) {
            SystemMessages::sysLogMsg(__METHOD__, "Check if the file with name $disk exists failed", LOG_DEBUG);
            return false;
        }

        // Record the start time for timeout purposes.
        $startTime = time();
        
        // For Docker environments, reduce timeout
        $maxWaitTime = System::isDocker() ? 3 : 10;

        // Loop for up to maxWaitTime seconds or until a non-empty UUID is found.
        while (true) {
            // Retrieve the UUID for the disk.
            $uid = self::getUuid($disk);
            SystemMessages::sysLogMsg(__METHOD__, "Disk with name $disk has GUID: $uid", LOG_DEBUG);

            // If the UUID is not empty, the disk exists.
            if (!empty($uid)) {
                return true;
            }

            // Exit the loop if maxWaitTime seconds have passed.
            if ((time() - $startTime) >= $maxWaitTime) {
                break;
            }

            // Wait for 1 second before the next iteration to avoid high CPU usage.
            sleep(1);
        }

        // If the UUID remains empty after 10 seconds, the disk does not exist.
        return false;
    }

    /**
     * Saves the fstab configuration.
     *
     * @param string $conf Additional configuration to append to fstab
     * @return void
     */
    public function saveFstab(string $conf = ''): void
    {
        $varEtcDir = Directories::getDir(Directories::CORE_VAR_ETC_DIR);

        // Create the mount point directory for additional disks
        Util::mwMkdir('/storage');
        $chmodPath = Util::which('chmod');
        Processes::mwExec("$chmodPath 755 /storage");

        // Check if cf device file exists
        if (!file_exists($varEtcDir . '/cfdevice')) {
            return;
        }
        $fstab = '';

        // Read cf device file
        $file_data = file_get_contents($varEtcDir . '/cfdevice');
        $cf_disk = trim($file_data);
        if ('' === $cf_disk) {
            return;
        }
        $part2 = self::getDevPartName($cf_disk, '2');
        $part3 = self::getDevPartName($cf_disk, '3');

        $uid_part2 = 'UUID=' . self::getUuid($part2);
        $format_p2 = $this->getFsType($part2);
        $uid_part3 = 'UUID=' . self::getUuid($part3);
        $format_p3 = $this->getFsType($part3);

        $fstab .= "$uid_part2 /offload $format_p2 ro 0 0\n";
        $fstab .= "$uid_part3 /cf $format_p3 rw 1 1\n";
        $fstab .= $conf;

        // Write fstab file
        file_put_contents("/etc/fstab", $fstab);

        // Duplicate for vm tools d
        file_put_contents("/etc/mtab", $fstab);

        // Mount the file systems
        $mountPath     = Util::which('mount');
        $resultOfMount = Processes::mwExec("$mountPath -a", $out);
        if ($resultOfMount !== 0) {
            SystemMessages::echoToTeletype(" - Error mount " . implode(' ', $out));
        }
        // php-fpm (www) writes the database in /cf/conf. /cf itself stays root's, so www can not rename
        // /cf/private, where root keeps its own files (#1367).
        $cfDir = Directories::getDir(Directories::CORE_CF_DIR);
        if (!is_link($cfDir) && (!lchown($cfDir, 'root') || !lchgrp($cfDir, 'root') || !chmod($cfDir, 0755))) {
            SystemMessages::sysLogMsg(__METHOD__, "Cannot give $cfDir to root", LOG_WARNING);
        }
        // A license-v2 left behind by preparePrivateDir() keeps root and its 0600 key
        Util::addRegularWWWRights("$cfDir/conf", "$cfDir/conf/license-v2");
    }

    /**
     * Prepares the root-only directory next to /cf/conf, before www starts (#1367).
     *
     * /cf/conf belongs to www, because php-fpm writes the database there. What root reads at boot
     * (user.id, group.id in containers) and the LicenseV2 keys live in /cf/private instead: root-owned
     * and not writable by others; 0755, because php-fpm reads the public key and the token.
     * Anything at that name that is not such a directory is moved aside and a fresh one is created.
     * Older builds kept these files in /cf/conf: they move here once, and only if root owns them,
     * so an entry planted by www is never adopted.
     */
    public static function preparePrivateDir(): void
    {
        if (posix_getuid() !== 0) {
            return;
        }
        $dir = Directories::getDir(Directories::CORE_PRIVATE_DIR);
        clearstatcache();
        $exists = file_exists($dir) || is_link($dir);
        if ($exists && (is_link($dir) || !is_dir($dir) || fileowner($dir) !== 0 || (fileperms($dir) & 0022) !== 0)) {
            // Unique: www could pre-create a name made of the time alone and make the rename fail
            $aside = "$dir.untrusted-" . uniqid('', true);
            if (!rename($dir, $aside)) {
                SystemMessages::sysLogMsg(__METHOD__, "Cannot move aside untrusted $dir", LOG_ERR);
                return;
            }
            SystemMessages::sysLogMsg(__METHOD__, "Moved untrusted $dir to $aside", LOG_WARNING);
            $exists = false;
        }
        if (!$exists && !mkdir($dir, 0755) && !is_dir($dir)) {
            SystemMessages::sysLogMsg(__METHOD__, "Cannot create $dir", LOG_ERR);
            return;
        }
        // Exactly 0755: a trusted 0700 would keep php-fpm from the public key and the token
        chmod($dir, 0755);
        $confDir = Directories::getDir(Directories::CORE_CF_DIR) . '/conf';
        foreach (['license-v2', 'user.id', 'group.id'] as $name) {
            $old = "$confDir/$name";
            $new = "$dir/$name";
            if (is_link($old) || !file_exists($old) || file_exists($new) || is_link($new)) {
                continue;
            }
            if (fileowner($old) !== 0) {
                SystemMessages::sysLogMsg(__METHOD__, "Left $old in place: not owned by root", LOG_WARNING);
                continue;
            }
            if (!rename($old, $new)) {
                SystemMessages::sysLogMsg(__METHOD__, "Cannot move $old to $new", LOG_ERR);
            }
        }
    }

    /**
     * Returns candidates to storage
     * @return array
     */
    public function getStorageCandidate(): array
    {
        $disks = $this->getLsBlkDiskInfo();
        $storages = [];
        foreach ($disks as $disk) {
            if ($disk['type'] !== 'disk') {
                continue;
            }
            $children = $disk['children'] ?? [];
            if (count($children) === 0) {
                continue;
            }
            if (count($children) === 1) {
                $part = '1';
            } else {
                $part = '4';
            }

            $dev = '';
            $fs = '';
            foreach ($children as $child) {
                if ($child['fstype'] !== 'ext4' && $child['fstype'] !== 'ext2') {
                    continue;
                }
                if ($disk['name'] . $part === $child['name']) {
                    $dev = '/dev/' . $child['name'];
                    $fs = $child['fstype'];
                    break;
                }
            }
            if (!empty($dev) && !empty($fs)) {
                $storages[$dev] = $fs;
            }
        }

        return $storages;
    }

    /**
     * Get disk information using lsblk command.
     *
     * @return array An array containing disk information.
     */
    private function getLsBlkDiskInfo(): array
    {
        $lsBlkPath = Util::which('lsblk');

        // Execute lsblk command to get disk information in JSON format
        Processes::mwExec(
            "$lsBlkPath -J -b -o VENDOR,MODEL,SERIAL,LABEL,TYPE,FSTYPE,MOUNTPOINT,SUBSYSTEMS,NAME,UUID",
            $out
        );
        try {
            $data = json_decode(implode(PHP_EOL, $out), true, 512, JSON_THROW_ON_ERROR);
            $data = $data['blockdevices'] ?? [];
        } catch (JsonException $e) {
            $data = [];
        }
        return $data;
    }

    /**
     * Create system folders and links after upgrade and connect config DB
     *
     * @return void
     */
    public function createWorkDirsAfterDBUpgrade(): void
    {
        // Remount /offload directory as read-write
        $busyBoxPath = Util::which('busybox');
        Processes::mwExec("$busyBoxPath mount -o remount,rw /offload 2> /dev/null");

        // Create symlinks for module caches
        $this->createModulesCacheSymlinks();

        // Apply folder rights
        $this->applyFolderRights();

        // Remount /offload directory as read-only
        Processes::mwExec("$busyBoxPath mount -o remount,ro /offload 2> /dev/null");
    }

    /**
     * Creates symlinks for module caches.
     *
     * @return void
     */
    public function createModulesCacheSymlinks(): void
    {
        $modules = PbxExtensionModules::getModulesArray();
        foreach ($modules as $module) {
            // Create cache links for JS, CSS, IMG folders
            PbxExtensionUtils::createAssetsSymlinks($module['uniqid']);

            // Create links for the module view templates
            PbxExtensionUtils::createViewSymlinks($module['uniqid']);

            // Create AGI bin symlinks for the module
            PbxExtensionUtils::createAgiBinSymlinks($module['uniqid']);
        }
    }

    /**
     * Creates symlinks for asset cache directories.
     *
     * @return void
     */
    public function createAssetsSymlinks(): void
    {
        $assetsCacheDir = Directories::getDir(Directories::APP_ASSETS_CACHE_DIR);
        
        // Create symlink for JS cache directory
        $jsCacheDir = appPath('sites/admin-cabinet/assets/js/cache');
        Util::createUpdateSymlink($assetsCacheDir . '/js', $jsCacheDir);

        // Create symlink for CSS cache directory
        $cssCacheDir = appPath('sites/admin-cabinet/assets/css/cache');
        Util::createUpdateSymlink($assetsCacheDir . '/css', $cssCacheDir);

        // Create symlink for image cache directory
        $imgCacheDir = appPath('sites/admin-cabinet/assets/img/cache');
        Util::createUpdateSymlink($assetsCacheDir . '/img', $imgCacheDir);
    }

    /**
     * Creates symlinks for modules view.
     *
     * @return void
     */
    public function createViewSymlinks(): void
    {
        $viewCacheDir = appPath('src/AdminCabinet/Views/Modules');
        Util::createUpdateSymlink(Directories::getDir(Directories::APP_VIEW_CACHE_DIR), $viewCacheDir);
    }

    /**
     * Creates AGI bin symlinks for extension modules.
     *
     * @param bool $isLiveCd Whether the system loaded on LiveCD mode.
     * @return void
     */
    public function createAGIBINSymlinks(bool $isLiveCd): void
    {
        $agiBinDir = Directories::getDir(Directories::AST_AGI_BIN_DIR);
        if ($isLiveCd && !str_starts_with($agiBinDir, '/offload/')) {
            Util::mwMkdir($agiBinDir);
        }

        $roAgiBinFolder = appPath('src/Core/Asterisk/agi-bin');
        $files = glob("$roAgiBinFolder/*.{php}", GLOB_BRACE);
        foreach ($files as $file) {
            $fileInfo = pathinfo($file);
            $newFilename = "$agiBinDir/{$fileInfo['filename']}.{$fileInfo['extension']}";
            Util::createUpdateSymlink($file, $newFilename);
        }
    }

    /**
     * Applies folder rights to the appropriate directories.
     *
     * @return void
     */
    private function applyFolderRights(): void
    {

        $www_dirs = []; // Directories with WWW rights
        $exec_dirs = []; // Directories with executable rights

        $arrConfig = $this->config->toArray();

        // Get the directories for WWW rights from the configuration
        foreach ($arrConfig as $key => $entry) {
            if (in_array($key, ['www', 'adminApplication'])) {
                foreach ($entry as $subKey => $subEntry) {
                    if (stripos($subKey, 'path') === false && stripos($subKey, 'dir') === false) {
                        continue;
                    }
                    $www_dirs[] = $subEntry;
                }
            }
        }

        // Add additional directories with WWW rights
        $www_dirs[] = Directories::getDir(Directories::CORE_TEMP_DIR);
        $www_dirs[] = Directories::getDir(Directories::CORE_LOGS_DIR);

        // Create empty log files with WWW rights
        $logFiles = [
            $this->config->path('database.debugLogFile'),
            $this->config->path('cdrDatabase.debugLogFile'),
        ];

        foreach ($logFiles as $logFile) {
            $filename = (string)$logFile;
            if (!file_exists($filename)) {
                file_put_contents($filename, '');
            }
            $www_dirs[] = $filename;
        }

        $www_dirs[] = '/etc/version';
        $www_dirs[] = appPath('/');

        // Add read rights to the directories; the seat ledger of the licensing stays root-only (SeatLedger)
        // Pass the list as an array: each path is escaped separately (#1318)
        Util::addRegularWWWRights(
            $www_dirs,
            Directories::getDir(Directories::CORE_TEMP_DIR) . '/license-v2'
        );

        // Add executable rights to the directories
        $exec_dirs[] = appPath('src/Core/Asterisk/agi-bin');
        $exec_dirs[] = appPath('src/Core/Rc');
        Util::addExecutableRights($exec_dirs);
        $busyBoxPath = Util::which('busybox');
        Processes::mwExec("$busyBoxPath mount -o remount,ro /offload 2> /dev/null");
    }

    /**
     * Mounts the swap file.
     */
    public function mountSwap(): void
    {
        $tempDir = Directories::getDir(Directories::CORE_TEMP_DIR);
        $swapFile = "$tempDir/swapfile";

        $swapOffCmd = Util::which('swapoff');
        Processes::mwExec("$swapOffCmd $swapFile");

        $this->makeSwapFile($swapFile);
        if (!file_exists($swapFile)) {
            return;
        }
        $swapOnCmd = Util::which('swapon');
        $result = Processes::mwExec("$swapOnCmd $swapFile");
        SystemMessages::sysLogMsg('Swap', 'connect swap result: ' . $result, LOG_INFO);
    }

    /**
     * Creates a swap file.
     *
     * @param string $swapFile The path to the swap file.
     */
    private function makeSwapFile(string $swapFile): void
    {
        $swapLabel = Util::which('swaplabel');

        // Check if swap file already exists
        if (Processes::mwExec("$swapLabel $swapFile") === 0) {
            return;
        }
        if (file_exists($swapFile)) {
            unlink($swapFile);
        }

        $size = $this->getStorageFreeSpaceMb();
        if ($size > 2000) {
            $swapSize = 1024;
        } elseif ($size > 1000) {
            $swapSize = 512;
        } else {
            // Not enough free space.
            return;
        }
        $bs = 1024;
        $countBlock = $swapSize * (1024 * 1024) / $bs;
        $ddCmd = Util::which('dd');

        SystemMessages::sysLogMsg('Swap', 'make swap ' . $swapFile, LOG_INFO);

        // Create swap file using dd command
        Processes::mwExec("$ddCmd if=/dev/zero of=$swapFile bs=$bs count=$countBlock");

        $mkSwapCmd = Util::which('mkswap');

        // Set up swap space on the file
        Processes::mwExec("$mkSwapCmd $swapFile");
    }

    /**
     * Retrieves the amount of free storage space in megabytes.
     *
     * @return int The amount of free storage space in megabytes.
     */
    public function getStorageFreeSpaceMb(): int
    {
        $mntDir = '';
        $mounted = self::isStorageDiskMounted('', $mntDir);
        if (!$mounted) {
            return 0;
        }
        $hd = $this->getAllHdd(true);
        foreach ($hd as $disk) {
            // For sys_disk, 'mounted' points to /offload (partition 2), not storage (partition 4).
            // Use getFreeSpace on partition 4 directly.
            if ($disk['sys_disk'] === true) {
                $storagePartition = $disk['id'] . '4';
                if (self::isStorageDiskMounted($storagePartition)) {
                    return (int)self::getFreeSpace($storagePartition);
                }
            }
            if ($disk['mounted'] === $mntDir) {
                return (int)$disk['free_space'];
            }
        }
        return 0;
    }

    /**
     * Get information about all HDD devices.
     *
     * @param bool $mounted_only Whether to include only mounted devices.
     * @return array An array of HDD device information.
     */
    public function getAllHdd(bool $mounted_only = false): array
    {
        $res_disks = [];

        if (System::isContainer()) {
            // Get disk information for /storage directory (Docker and LXC)
            $out = [];
            $grepPath = Util::which('grep');
            $dfPath = Util::which('df');
            $awkPath = Util::which('awk');

            // Execute the command to get disk information for /storage directory
            // Use -P for POSIX format (single line output even with long device names)
            Processes::mwExec(
                "$dfPath -Pk /storage | $awkPath  '{ print \$1 \"|\" \$3 \"|\" \$4} ' | $grepPath -v 'Available'",
                $out
            );
            $disk_data = explode('|', implode(" ", $out));
            if (count($disk_data) === 3) {
                $m_size = round((intval($disk_data[1]) + intval($disk_data[2])) / 1024, 1);

                $used_space = round($disk_data[1] / 1024, 1);
                $free_space = round($disk_data[2] / 1024, 1);
                $usage_percentage = ($m_size > 0) ? round(($used_space / $m_size) * 100, 1) : 0;

                // Determine vendor based on container type
                $vendor = System::isDocker() ? 'Docker' : 'LXC';

                // Add container disk information to the result.
                // Use '/storage' — the actual volume mount point — instead of
                // the bare-metal convention '/storage/usbdisk1'. The old
                // hardcoded value caused CheckStorage to miss the disk when
                // the df parse path failed. See GitHub #956.
                $res_disks[] = [
                    'id' => $disk_data[0],
                    'size' => "" . $m_size,
                    'size_text' => "" . $m_size . " Mb",
                    'vendor' => $vendor,
                    'mounted' => '/storage',
                    'free_space' => $free_space,
                    'used_space' => $used_space,
                    'usage_percentage' => $usage_percentage,
                    'partitions' => [],
                    // No MikoPBX partition layout here: sys_disk=true would make callers read
                    // free space of a non-existent partition 4 and get 0 (GitHub #1441).
                    'sys_disk' => false,
                ];
            }

            return $res_disks;
        }

        // Get CD-ROM and HDD devices
        $cd_disks = $this->cdromGetDevices();
        $disks    = $this->diskGetDevices();

        $cf_disk = '';
        $varEtcDir = Directories::getDir(Directories::CORE_VAR_ETC_DIR);

        if (file_exists($varEtcDir . '/cfdevice')) {
            $cf_disk = trim(file_get_contents($varEtcDir . '/cfdevice'));
        }

        foreach ($disks as $disk => $diskInfo) {
            $type = $diskInfo['fstype'] ?? '';

            // Skip Linux RAID member disks
            if ($type === 'linux_raid_member') {
                continue;
            }

            // Skip CD-ROM disks
            if (in_array($disk, $cd_disks, true)) {
                continue;
            }
            unset($temp_vendor, $temp_size, $original_size);
            $mounted = self::diskIsMounted($disk);
            if ($mounted_only === true && $mounted === false) {
                continue;
            }
            $sys_disk = ($cf_disk === $disk);

            $mb_size = 0;
            if (is_file("/sys/block/" . $disk . "/size")) {
                $original_size = trim(file_get_contents("/sys/block/" . $disk . "/size"));
                $original_size = ($original_size * 512 / 1024 / 1024);
                $mb_size = round($original_size, 1);
            }
            if ($mb_size > 100) {
                $temp_size = sprintf("%.0f MB", $mb_size);
                $temp_vendor = $this->getVendorDisk($diskInfo);
                $free_space = self::getFreeSpace($disk);

                $arr_disk_info = $this->determineFormatFs($diskInfo);

                // Get used_space from partitions or directly from df
                $used_space = 0;
                if (count($arr_disk_info) > 0) {
                    foreach ($arr_disk_info as $disk_info) {
                        $used_space += $disk_info['used_space'];
                    }
                }

                // Calculate usage percentage based on used + free (accounts for reserved blocks)
                $total_usable = $used_space + $free_space;
                $usage_percentage = ($total_usable > 0) ? round(($used_space / $total_usable) * 100, 1) : 0;
                
                // Add HDD device information to the result
                $res_disks[] = [
                    'id' => $disk,
                    'size' => $mb_size,
                    'size_text' => $temp_size,
                    'vendor' => $temp_vendor,
                    'mounted' => $mounted,
                    'free_space' => round($free_space, 1),
                    'used_space' => round($used_space, 1),
                    'usage_percentage' => $usage_percentage,
                    'partitions' => $arr_disk_info,
                    'sys_disk' => $sys_disk,
                ];
            }
        }
        return $res_disks;
    }

    /**
     * Get storage usage breakdown by categories.
     *
     * @param callable(): void|null $progressCallback Invoked while slow disk scans are running.
     * @return array An array with storage usage information by category.
     */
    public function getStorageUsageByCategory(?callable $progressCallback = null): array
    {
        $result = [
            'total_size' => 0,
            'used_space' => 0,
            'free_space' => 0,
            'usage_percentage' => 0,
            'categories' => [
                'call_recordings' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'cdr_database' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'system_logs' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'modules' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'backups' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'system_caches' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                's3_cache' => ['size' => 0, 'percentage' => 0, 'paths' => []],
                'other' => ['size' => 0, 'percentage' => 0, 'paths' => []],
            ],
            'remote_storage' => $this->getRemoteStorageInfo(),
        ];

        // Get storage disk info using media mount point from Directories
        $storageDir = Directories::getDir(Directories::CORE_MEDIA_MOUNT_POINT_DIR);
        if (!is_dir($storageDir)) {
            return $result;
        }

        // Get total disk info.
        // Match either:
        //   - mount point contains storageDir (bare-metal: mounted=/storage/usbdisk1, storageDir=/storage/usbdisk1)
        //   - storageDir starts with mount point (container: mounted=/storage, storageDir=/storage/usbdisk1)
        $disks = $this->getAllHdd(true);
        foreach ($disks as $disk) {
            // For sys_disk, 'mounted' points to /offload (partition 2), not /storage/usbdisk1 (partition 4).
            // Check storage partition directly: it's always partition 4 of the system disk.
            if ($disk['sys_disk'] === true) {
                $storagePartition = $disk['id'] . '4';
                if (self::isStorageDiskMounted($storagePartition)) {
                    $storageFreeSpace = self::getFreeSpace($storagePartition);
                    $result['free_space'] = round($storageFreeSpace, 1);
                    // Find partition 4 size from partitions array
                    foreach ($disk['partitions'] as $part) {
                        if ($part['dev'] === $storagePartition) {
                            $result['total_size'] = floatval($part['size']);
                            break;
                        }
                    }
                    break;
                }
            } elseif (strpos($disk['mounted'], $storageDir) === 0
                || strpos($storageDir, $disk['mounted']) === 0) {
                $result['total_size'] = floatval($disk['size']);
                $result['used_space'] = floatval($disk['used_space']);
                $result['free_space'] = floatval($disk['free_space']);
                $result['usage_percentage'] = floatval($disk['usage_percentage']);
                break;
            }
        }

        // Fallback: calculate used_space from total and free when partition analysis fails
        if ($result['used_space'] == 0 && $result['total_size'] > 0 && $result['free_space'] > 0) {
            $result['used_space'] = round($result['total_size'] - $result['free_space'], 1);
            $result['usage_percentage'] = round(($result['used_space'] / $result['total_size']) * 100, 1);
        }
        
        if ($result['total_size'] == 0) {
            return $result;
        }
        
        // Define paths for each category using Directories class
        $categoryPaths = $this->getStorageCategoryPaths();
        
        // Collect all existing paths and compute sizes in parallel
        $pathToCategory = [];
        $existingPathsByCategory = [];
        $tempDir = Directories::getDir(Directories::CORE_TEMP_DIR);

        foreach ($categoryPaths as $category => $paths) {
            $existingPathsByCategory[$category] = [];
            foreach ($paths as $path) {
                if (is_dir($path)) {
                    $pathToCategory[$path] = $category;
                    $existingPathsByCategory[$category][] = $path;
                }
            }
        }

        // Run all du commands in parallel via a single shell invocation
        $pathSizes = $this->getDirectorySizesBatchMb($pathToCategory, $tempDir, $progressCallback);

        // Aggregate sizes by category
        foreach ($categoryPaths as $category => $paths) {
            $categorySize = 0;
            foreach ($existingPathsByCategory[$category] as $path) {
                $categorySize += $pathSizes[$path] ?? 0.0;
            }
            $result['categories'][$category]['size'] = round($categorySize, 1);
            $result['categories'][$category]['paths'] = $existingPathsByCategory[$category];
        }
        
        // Calculate "other" category (everything else)
        $categorizedSize = 0;
        foreach (['call_recordings', 'cdr_database', 'system_logs', 'modules', 'backups', 'system_caches', 's3_cache'] as $category) {
            $categorizedSize += $result['categories'][$category]['size'];
        }
        $result['categories']['other']['size'] = round($result['used_space'] - $categorizedSize, 1);
        
        // Calculate percentages
        foreach ($result['categories'] as $category => &$data) {
            if ($result['total_size'] > 0) {
                $data['percentage'] = round(($data['size'] / $result['total_size']) * 100, 1);
            }
        }
        
        // Sort categories by size (largest first)
        uasort($result['categories'], function($a, $b) {
            return $b['size'] <=> $a['size'];
        });
        
        return $result;
    }
    
    /**
     * Get storage category paths using Directories class.
     *
     * @return array Array of category paths
     */
    private function getStorageCategoryPaths(): array
    {
        // Call recordings (записи разговоров)
        $recordingPaths = [
            Directories::getDir(Directories::AST_MONITOR_DIR),
        ];
        
        // Check if voicemail archive exists and add it
        $voicemailArchive = dirname(Directories::getDir(Directories::AST_MONITOR_DIR)) . '/voicemailarchive';
        if (is_dir($voicemailArchive)) {
            $recordingPaths[] = $voicemailArchive;
        }
        
        // CDR database directory (история разговоров - журнал)
        // Contains cdr.db, cdr.db-shm, cdr.db-wal, old-cdr.db and other CDR-related files
        $cdrPaths = [
            Directories::getDir(Directories::AST_LOG_DIR),
        ];
        
        // System logs paths (системные логи)
        // Note: AST_LOG_DIR is now in cdr_database category (contains only CDR files)
        $systemLogPaths = [
            Directories::getDir(Directories::CORE_LOGS_DIR),
            Directories::getDir(Directories::CORE_FAIL2AN_DB_DIR),
        ];
        
        // Modules (дополнительные модули)
        $modulesPaths = [
            Directories::getDir(Directories::CORE_MODULES_DIR),
        ];
        
        // Check if python-src exists and add it
        $pythonSrc = dirname(Directories::getDir(Directories::CORE_MODULES_DIR)) . '/python-src';
        if (is_dir($pythonSrc)) {
            $modulesPaths[] = $pythonSrc;
        }
        
        // Backups (резервные копии)
        $backupPaths = [
            Directories::getDir(Directories::CORE_CONF_BACKUP_DIR),
        ];
        
        // Check if general backup directory exists
        $generalBackup = dirname(Directories::getDir(Directories::CORE_CONF_BACKUP_DIR));
        if (is_dir($generalBackup) && $generalBackup !== Directories::getDir(Directories::CORE_CONF_BACKUP_DIR)) {
            $backupPaths[] = $generalBackup;
        }
        
        // System caches (системные кеши)
        $cachePaths = [
            Directories::getDir(Directories::CORE_TEMP_DIR),
            Directories::getDir(Directories::WWW_UPLOAD_DIR),
            Directories::getDir(Directories::WWW_DOWNLOAD_CACHE_DIR),
            Directories::getDir(Directories::APP_ASSETS_CACHE_DIR),
            Directories::getDir(Directories::APP_VOLT_CACHE_DIR),
            Directories::getDir(Directories::APP_VIEW_CACHE_DIR),
        ];

        // S3 recordings cache (кеш записей из S3)
        $s3CachePaths = [
            Directories::getDir(Directories::CORE_RECORDINGS_CACHE_DIR),
        ];

        return [
            'call_recordings' => $recordingPaths,
            'cdr_database' => $cdrPaths,
            'system_logs' => $systemLogPaths,
            'modules' => $modulesPaths,
            'backups' => $backupPaths,
            'system_caches' => $cachePaths,
            's3_cache' => $s3CachePaths,
        ];
    }

    /**
     * Get remote storage (S3) information from database.
     *
     * Returns S3 storage stats: enabled status, total size, file count,
     * bucket and endpoint. Data comes from DB queries, not filesystem.
     *
     * @return array Remote storage info with 's3' key
     */
    private function getRemoteStorageInfo(): array
    {
        $s3Info = [
            's3' => [
                'enabled' => false,
                'size' => 0,
                'files_count' => 0,
                'bucket' => '',
                'endpoint' => '',
            ],
        ];

        try {
            $s3Settings = StorageSettings::getSettings();
            if ($s3Settings->s3_enabled !== 1) {
                return $s3Info;
            }

            $s3Info['s3']['enabled'] = true;
            $s3Info['s3']['bucket'] = $s3Settings->s3_bucket ?? '';
            $s3Info['s3']['endpoint'] = $s3Settings->s3_endpoint ?? '';

            $di = $this->getDI();
            if ($di->has('dbRecordingStorage')) {
                $db = $di->get('dbRecordingStorage');
                $stats = $db->fetchOne(
                    "SELECT COUNT(*) as count, COALESCE(SUM(file_size), 0) as total_size
                     FROM m_RecordingStorage
                     WHERE storage_location = 's3'"
                );
                $s3Info['s3']['files_count'] = (int)($stats['count'] ?? 0);
                $s3Info['s3']['size'] = round((int)($stats['total_size'] ?? 0) / (1024 * 1024), 1);
            }
        } catch (\Throwable $e) {
            SystemMessages::sysLogMsg(
                __CLASS__,
                "Failed to get S3 storage info: " . $e->getMessage(),
                LOG_WARNING
            );
        }

        return $s3Info;
    }

    /**
     * Get directory size in MB.
     *
     * @param string $path Directory path
     * @return float Size in MB
     */
    private function getDirectorySizeMb(string $path): float
    {
        $duCmd = Util::which('du');
        $out = [];
        
        // Use du command to get directory size in KB
        Processes::mwExec("$duCmd -sk \"$path\" 2>/dev/null | awk '{print $1}'", $out);
        
        if (!empty($out[0]) && is_numeric($out[0])) {
            // Convert KB to MB
            return floatval($out[0]) / 1024;
        }
        
        return 0.0;
    }

    /**
     * Get directory size in MB excluding specific files.
     *
     * @param string $path Directory path
     * @param array $excludeFiles Array of file paths to exclude (relative to $path)
     * @return float Size in MB
     */
    private function getDirectorySizeExcludingFiles(string $path, array $excludeFiles): float
    {
        $duCmd = Util::which('du');
        $out = [];
        
        // Build exclude options for du command
        $excludeOptions = '';
        foreach ($excludeFiles as $excludeFile) {
            $excludeOptions .= " --exclude=\"$excludeFile\"";
        }
        
        // Use du command to get directory size in KB excluding specified files
        Processes::mwExec("$duCmd -sk $excludeOptions \"$path\" 2>/dev/null | awk '{print $1}'", $out);
        
        if (!empty($out[0]) && is_numeric($out[0])) {
            // Convert KB to MB
            return floatval($out[0]) / 1024;
        }
        
        return 0.0;
    }

    /**
     * Get sizes for multiple directories in parallel using background du processes.
     *
     * @param array<string, string> $pathToCategory Map of path => category name
     * @param string $tempDir Path to temp directory (swapfile excluded here)
     * @param callable(): void|null $progressCallback Invoked while du processes are running.
     * @return array<string, float> Map of path => size in MB
     */
    private function getDirectorySizesBatchMb(
        array $pathToCategory,
        string $tempDir,
        ?callable $progressCallback = null
    ): array
    {
        if (empty($pathToCategory)) {
            return [];
        }

        $duCmd = Util::which('du');
        $results = [];

        // Build a shell script that runs all du commands in parallel
        // Each writes to a temp file, then we collect results
        $tmpPrefix = '/tmp/du_batch_' . getmypid() . '_';
        $commands = [];
        $index = 0;

        foreach ($pathToCategory as $path => $category) {
            $escapedPath = escapeshellarg($path);
            $tmpFile = $tmpPrefix . $index;
            if ($path === $tempDir) {
                $commands[] = "($duCmd -sk --exclude=swapfile $escapedPath 2>/dev/null | awk '{print \$1}' > $tmpFile) &";
            } else {
                $commands[] = "($duCmd -sk $escapedPath 2>/dev/null | awk '{print \$1}' > $tmpFile) &";
            }
            $index++;
        }

        $commands[] = 'wait';

        // Execute all du commands in parallel
        $shellScript = implode("\n", $commands);
        if ($progressCallback === null) {
            Processes::mwExec($shellScript);
        } else {
            (new HeartbeatProcessRunner())->run($shellScript, $progressCallback);
        }

        // Collect results
        $index = 0;
        foreach ($pathToCategory as $path => $category) {
            $tmpFile = $tmpPrefix . $index;
            $sizeKb = trim(@file_get_contents($tmpFile) ?: '0');
            @unlink($tmpFile);
            $results[$path] = is_numeric($sizeKb) ? floatval($sizeKb) / 1024 : 0.0;
            $index++;
        }

        return $results;
    }

    /**
     * Get CD-ROM devices.
     *
     * @return array An array of CD-ROM device names.
     */
    private function cdromGetDevices(): array
    {
        $disks = [];
        $blockDevices = $this->getLsBlkDiskInfo();
        foreach ($blockDevices as $diskData) {
            $type = $diskData['type'] ?? '';
            $name = $diskData['name'] ?? '';

            // Skip devices that are not CD-ROM
            if ($type !== 'rom' || $name === '') {
                continue;
            }
            $disks[] = $name;
        }
        return $disks;
    }

    /**
     * Get disk devices.
     *
     * @param bool $diskOnly Whether to include only disk devices.
     * @return array An array of disk device information.
     */
    public function diskGetDevices(bool $diskOnly = false): array
    {
        $disks = [];
        $blockDevices = $this->getLsBlkDiskInfo();

        foreach ($blockDevices as $diskData) {
            $type = $diskData['type'] ?? '';
            $name = $diskData['name'] ?? '';
            if ($type !== 'disk' || $name === '') {
                continue;
            }
            $disks[$name] = $diskData;
            if ($diskOnly === true) {
                continue;
            }
            $children = $diskData['children'] ?? [];

            foreach ($children as $child) {
                $childName = $child['name'] ?? '';
                if ($childName === '') {
                    continue;
                }
                $disks[$childName] = $child;
            }
        }
        return $disks;
    }

    /**
     * Check if a disk is mounted.
     *
     * @param string $disk The name of the disk.
     * @param string $filter The filter to match the disk name.
     * @return string|bool The mount point if the disk is mounted, or false if not mounted.
     */
    public static function diskIsMounted(string $disk, string $filter = '/dev/'): bool|string
    {
        $out = [];
        $mount = Util::which('mount');
        Processes::mwExec($mount, $out);

        // The device itself or one of its partitions: 'sda' matches 'sda1' but not 'sdaa1',
        // 'nvme0n1' matches 'nvme0n1p1' but not 'nvme0n10'.
        $device = $filter . $disk;
        $partitionSuffix = preg_match('/\d$/', $device) === 1 ? '(p\d+)?' : '(\d+)?';
        $pattern = '#^' . preg_quote($device, '#') . $partitionSuffix . ' #';
        foreach ($out as $line) {
            if (preg_match($pattern, $line) === 1) {
                $data = explode(' ', trim($line));
                return (count($data) > 2) ? $data[2] : false;
            }
        }

        return false;
    }

    /**
     * Get the vendor name for a disk.
     *
     * @param array $diskInfo The disk information.
     * @return string The vendor name.
     */
    private function getVendorDisk(array $diskInfo): string
    {
        $temp_vendor = [];
        $keys = ['vendor', 'model', 'type'];

        // Iterate through the keys to retrieve vendor-related data
        foreach ($keys as $key) {
            $data = $diskInfo[$key] ?? '';
            if ($data !== '') {
                $temp_vendor[] = trim(str_replace(',', '', $data));
            }
        }

        // If no vendor-related data is found, use the disk name
        if (empty($temp_vendor)) {
            $temp_vendor[] = $diskInfo['name'] ?? 'ERROR: NoName';
        }
        return implode(', ', $temp_vendor);
    }

    /**
     * Get the free space in megabytes for a given HDD.
     *
     * @param string $hdd The name of the HDD.
     * @return float|int The free space in megabytes.
     */
    public static function getFreeSpace(string $hdd): float|int
    {
        $out = [];
        $df = Util::which('df');
        $awk = Util::which('awk');

        if (str_starts_with($hdd, '/')) {
            $escaped = escapeshellarg($hdd);
            Processes::mwExec("$df -Pm $escaped 2>/dev/null | $awk 'NR==2 {print \$4}'", $out);
        } else {
            $escaped = escapeshellarg($hdd);
            $grep = Util::which('grep');
            $head = Util::which('head');
            Processes::mwExec("$df -m | $grep $escaped | $grep -v custom_modules | $head -n 1 | $awk '{print \$4}'", $out);
        }

        $result = 0;
        foreach ($out as $res) {
            if (!is_numeric($res)) {
                continue;
            }
            $result += (1 * $res);
        }

        return $result;
    }

    /**
     * Get used disk space from df command.
     *
     * Uses df output directly to get accurate used space, accounting for
     * filesystem reserved blocks (e.g., ext4 reserves ~5% for root).
     *
     * @param string $hdd The name of the HDD (e.g., "/dev/sdb1").
     * @return float|int The used space in megabytes.
     */
    public static function getUsedSpace(string $hdd): float|int
    {
        $out = [];
        $df = Util::which('df');
        $awk = Util::which('awk');

        if (str_starts_with($hdd, '/')) {
            $escaped = escapeshellarg($hdd);
            Processes::mwExec("$df -Pm $escaped 2>/dev/null | $awk 'NR==2 {print \$3}'", $out);
        } else {
            $escaped = escapeshellarg($hdd);
            $grep = Util::which('grep');
            $head = Util::which('head');
            Processes::mwExec("$df -m | $grep $escaped | $grep -v custom_modules | $head -n 1 | $awk '{print \$3}'", $out);
        }

        $result = 0;
        foreach ($out as $res) {
            if (!is_numeric($res)) {
                continue;
            }
            $result += (1 * $res);
        }

        return $result;
    }

    /**
     * Determine the format and file system information for a device.
     *
     * @param array $deviceInfo The device information.
     * @return array An array containing format and file system information for each device partition.
     */
    public function determineFormatFs(array $deviceInfo): array
    {
        $allow_formats = ['ext2', 'ext4', 'fat', 'ntfs', 'msdos'];
        $device = basename($deviceInfo['name'] ?? '');

        $devices = $this->getDiskParted('/dev/' . $deviceInfo['name'] ?? '');
        $result_data = [];

        // Iterate through each device partition
        foreach ($devices as $dev) {
            if (empty($dev) || (count($devices) > 1 && $device === $dev) || is_dir("/sys/block/$dev")) {
                continue;
            }
            $mb_size = 0;
            $path_size_info = '';
            $tmp_path = "/sys/block/$device/$dev/size";
            if (file_exists($tmp_path)) {
                $path_size_info = $tmp_path;
            }

            // If the size path is not found, try an alternate path
            if (empty($path_size_info)) {
                $tmp_path = "/sys/block/" . substr($dev, 0, 3) . "/$dev/size";
                if (file_exists($tmp_path)) {
                    $path_size_info = $tmp_path;
                }
            }

            // Calculate the size in megabytes
            if (!empty($path_size_info)) {
                $original_size = trim(file_get_contents($path_size_info));
                $original_size = ($original_size * 512 / 1024 / 1024);
                $mb_size = $original_size;
            }

            $tmp_dir = "/tmp/{$dev}_" . time();
            $out = [];

            $fs = null;
            $need_unmount = false;
            $mount_dir = '';

            // Check if the device is currently mounted
            if (self::isStorageDiskMounted("/dev/$dev ", $mount_dir)) {
                $grepPath = Util::which('grep');
                $awkPath = Util::which('awk');
                $mountPath = Util::which('mount');

                // Get the file system type and used space of the mounted device
                $escapedDev = escapeshellarg("/dev/$dev ");
                Processes::mwExec("$mountPath | $grepPath -F -- $escapedDev | $awkPath '{print $5}'", $out);
                $fs = trim(implode("", $out));
                $fs = ($fs === 'fuseblk') ? 'ntfs' : $fs;
                // Use getUsedSpace to get accurate used space from df (accounts for reserved blocks)
                $used_space = self::getUsedSpace("/dev/$dev ");
            } else {
                $format = $this->getFsType($device);

                // Check if the detected format is allowed
                if (in_array($format, $allow_formats)) {
                    $fs = $format;
                }

                // Mount the device and determine the used space
                self::mountDisk($dev, $format, $tmp_dir);

                $need_unmount = true;
                $used_space = Util::getSizeOfFile($tmp_dir);
            }

            // Store the partition information in the result array
            $result_data[] = [
                "dev" => $dev,
                'size' => round($mb_size, 2),
                "used_space" => round($used_space, 2),
                "free_space" => round($mb_size - $used_space, 2),
                "uuid" => self::getUuid("/dev/$dev "),
                "fs" => $fs,
            ];

            // Unmount the temporary mount point if needed
            if ($need_unmount) {
                self::umountDisk($tmp_dir);
            }
        }

        return $result_data;
    }

    /**
     * Get the disk partitions using the lsblk command.
     *
     * @param string $diskName The name of the disk.
     * @return array An array of disk partition names.
     */
    private function getDiskParted(string $diskName): array
    {
        $result = [];
        $lsBlkPath = Util::which('lsblk');

        // Execute lsblk command to get disk partition information in JSON format
        Processes::mwExec("$lsBlkPath -J -b -o NAME,TYPE -- " . escapeshellarg($diskName), $out);

        try {
            $data = json_decode(implode(PHP_EOL, $out), true, 512, JSON_THROW_ON_ERROR);
            $data = $data['blockdevices'][0] ?? [];
        } catch (\JsonException $e) {
            $data = [];
        }

        $type = $data['children'][0]['type'] ?? '';

        // Check if the disk is not a RAID type
        if (!str_contains($type, 'raid')) {
            $children = $data['children'] ?? [];
            foreach ($children as $child) {
                $result[] = $child['name'];
            }
        }

        return $result;
    }

    /**
     * Get the file system type of a device.
     *
     * @param string $device The device path.
     * @return string The file system type of the device.
     */
    public function getFsType(string $device): string
    {
        $blkid = Util::which('blkid');
        $sed = Util::which('sed');
        $grep = Util::which('grep');
        $awk = Util::which('awk');

        // Remove '/dev/' from the device path
        $device = str_replace('/dev/', '', trim($device));
        if ($device === '') {
            return '';
        }
        $escapedDevice = escapeshellarg("/dev/$device");
        $out = [];

        // Execute the command to retrieve the file system type of the device
        Processes::mwExec(
            "$blkid -ofull $escapedDevice | $sed -r 's/[[:alnum:]]+=/\\n&/g'"
            . " | $grep \"^TYPE=\" | $awk -F \"\\\"\" '{print $2}'",
            $out
        );
        $format = implode('', $out);

        // Check if the format is 'msdosvfat' and replace it with 'msdos'
        if ($format === 'msdosvfat') {
            $format = 'msdos';
        }

        return $format;
    }

    /**
     * Mount a disk to a directory.
     *
     * @param string $dev The device name.
     * @param string $format The file system format.
     * @param string $dir The directory to mount the disk.
     * @return bool True if the disk was successfully mounted, false otherwise.
     */
    public static function mountDisk(string $dev, string $format, string $dir): bool
    {
        // Check if the disk is already mounted
        if (self::isStorageDiskMounted("/dev/$dev ")) {
            return true;
        }
        // No filesystem detected: there is nothing to mount.
        if ($format === '') {
            return false;
        }

        // Create the directory if it doesn't exist
        Util::mwMkdir($dir);

        // Check if the directory was created successfully
        if (!file_exists($dir)) {
            SystemMessages::sysLogMsg(__Method__, "Unable mount $dev $format to $dir. Unable create dir.");

            return false;
        }

        // Remove the '/dev/' prefix from the device name
        $dev = str_replace('/dev/', '', $dev);

        if ('ntfs' === $format) {
            // Mount NTFS disk using 'mount.ntfs-3g' command
            $mountNtfs3gPath = Util::which('mount.ntfs-3g');
            Processes::mwExec("$mountNtfs3gPath " . escapeshellarg("/dev/$dev") . ' ' . escapeshellarg($dir), $out);
        } else {
            // Mount disk using specified file system format and UUID
            $uid_part = 'UUID=' . self::getUuid("/dev/$dev");
            $mountPath = Util::which('mount');
            $mountArgs = '-t ' . escapeshellarg($format) . ' ' . escapeshellarg($uid_part) . ' ' . escapeshellarg($dir);
            Processes::mwExec("$mountPath $mountArgs", $out);
        }

        // Check if the disk is now mounted
        return self::isStorageDiskMounted("/dev/$dev ");
    }

    /**
     * Force kernel to re-read partition table on a device.
     *
     * After parted creates or modifies partitions, the kernel may still cache the old
     * partition table. Without this, subsequent lsblk/blkid calls may not see
     * the new partitions or their UUIDs.
     *
     * @param string $device The device path (e.g., "/dev/sdb")
     */
    private static function syncAndRereadPartitions(string $device): void
    {
        Processes::mwExec('sync');

        $blockdev = Util::which('blockdev');
        if (!empty($blockdev)) {
            Processes::mwExec("$blockdev --rereadpt " . escapeshellarg($device) . ' 2>/dev/null');
        }

        $partprobe = Util::which('partprobe');
        if (!empty($partprobe)) {
            Processes::mwExec("$partprobe " . escapeshellarg($device) . ' 2>/dev/null');
        }

        // Give the kernel time to update device nodes
        sleep(1);
    }

    /**
     * Get the UUID of a device, retrying if the kernel hasn't updated yet.
     *
     * After formatting a partition, the UUID may not be immediately visible to lsblk.
     * This method retries up to 5 times with 1-second intervals.
     *
     * @param string $device The device path (e.g., "/dev/sdb1")
     * @param int $maxRetries Maximum number of retry attempts
     * @return string The UUID, or empty string if not found after all retries
     */
    public static function getUuidWithRetry(string $device, int $maxRetries = 5): string
    {
        for ($attempt = 1; $attempt <= $maxRetries; $attempt++) {
            $uuid = self::getUuid($device);
            if (!empty($uuid)) {
                return $uuid;
            }
            SystemMessages::sysLogMsg(
                __CLASS__,
                "UUID not yet available for $device, retry $attempt/$maxRetries...",
                LOG_WARNING
            );
            sleep(1);
        }
        SystemMessages::sysLogMsg(
            __CLASS__,
            "Failed to get UUID for $device after $maxRetries retries",
            LOG_ERR
        );
        return '';
    }

    /**
     * Get the UUID (Universally Unique Identifier) of a device.
     *
     * @param string $device The device path.
     * @return string The UUID of the device.
     */
    public static function getUuid(string $device): string
    {
        $device = trim($device);
        if ($device === '') {
            return '';
        }
        if (!str_starts_with($device, '/')) {
            $device = "/dev/$device";
        }
        $lsblk = Util::which('lsblk');

        // Ask for this one device: grepping the full list matched 'sda1' against 'sda10' too.
        $output = [];
        $res = Processes::mwExec("$lsblk -d -n -r -o UUID -- " . escapeshellarg($device), $output);
        if ($res === 0 && !empty($output)) {
            // mwExec() merges stderr into the output, so a warning line must not be taken for a UUID.
            $result = trim($output[0]);
            if (preg_match('/^[\w-]+$/', $result) !== 1) {
                $result = '';
            }
        } else {
            $result = '';
        }
        return $result;
    }

    /**
     * Retrieves the name of the disk used for recovery. (conf.recover.)
     *
     * @return string The name of the recovery disk (e.g., '/dev/sda').
     */
    public function getRecoverDiskName(): string
    {
        $disks = $this->diskGetDevices(true);
        foreach ($disks as $disk => $diskInfo) {
            // Check if the disk is a RAID or virtual device
            if (isset($diskInfo['children'][0]['children'])) {
                $diskInfo = $diskInfo['children'][0];
                // Adjust the disk name for RAID or other virtual devices
                $disk = $diskInfo['name'];
            }
            foreach ($diskInfo['children'] as $child) {
                $mountpoint = $child['mountpoint'] ?? '';
                $diskPath = "/dev/$disk";
                if ($mountpoint === '/conf.recover' && file_exists($diskPath)) {
                    return "/dev/$disk";
                }
            }
        }
        return '';
    }

    /**
     * Returns the monitor directory path.
     * @deprecated Use Directories class instead
     *
     * @return string The monitor directory path.
     */
    public static function getMonitorDir(): string
    {
        return Directories::getDir(Directories::AST_MONITOR_DIR);
    }

    /**
     * Connect storage in a cloud if it was provisioned but not connected.
     *
     * @return string connection result
     */
    public static function connectStorageInCloud(): string
    {
        if (PbxSettings::findFirst('key="' . PbxSettings::CLOUD_PROVISIONING . '"') === null) {
            return SystemMessages::RESULT_SKIPPED;
        }

        // In some Clouds the virtual machine starts immediately before the storage disk was attached
        if (!self::selectAndConfigureStorageDisk(true)) {
            return SystemMessages::RESULT_FAILED;
        }

        return SystemMessages::RESULT_DONE;
    }
}
