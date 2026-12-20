<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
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

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\PBXCoreREST\Lib\System;

use PHPUnit\Framework\TestCase;

final class FirmwareUpgradeShellScriptsTest extends TestCase
{
    private const ROOTFS_SBIN = __DIR__ . '/../../../../../src/Core/System/RootFS/sbin';

    public function testFirmwareUpgradeShrinksMbrPart4BeforeAnyGdiskConversionAttempt(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($script);
        // Assertions about pbx_firmware's own code must ignore the embedded
        // initial_storage_part_four heredoc: its parted "print free" usage is
        // legitimate there.
        $withoutEmbedded = preg_replace(
            "/<<'MIKOPBX_PART4_SCRIPT_EOF'\n.*?\nMIKOPBX_PART4_SCRIPT_EOF\n/s",
            '',
            $script
        );
        $this->assertIsString($withoutEmbedded);
        $this->assertStringContainsString('shrink_msdos_part4_for_gpt_backup()', $script);
        $this->assertStringNotContainsString('print free', $withoutEmbedded);
        $this->assertStringContainsString('disk_end_sector=$((disk_sectors - 1))', $script);
        $this->assertStringContainsString('tail_free_sectors=$((disk_end_sector - part4_end_sector))', $script);
        $this->assertStringContainsString('if [ "$tail_free_sectors" -ge "$sectors_in_mib" ]; then', $script);
        $this->assertStringContainsString(
            'shrink_msdos_part4_for_gpt_backup "$DISK" "$partitionFour"',
            $script
        );
        $this->assertStringContainsString('if [ "$SINGLE_DISK_STORAGE" = "1" ]; then', $script);
        $this->assertStringContainsString('/sbin/gdisk --version >/dev/null 2>&1', $script);
        $this->assertStringNotContainsString(
            'command -v gdisk',
            $script
        );
        $this->assertStringNotContainsString('\\s*', $script);
        $this->assertStringContainsString('awk -v partition="$partition" -v new_size="$new_size"', $script);
        $this->assertStringContainsString('sub(/size=[[:space:]]*[0-9]+/, "size=" new_size)', $script);
        $this->assertStringContainsString('post_e2fsck_result=$?', $script);
        $this->assertStringContainsString('if [ "$post_e2fsck_result" -gt 1 ]; then', $script);
        $this->assertLessThan(
            strpos($script, '/sbin/gdisk --version >/dev/null 2>&1'),
            strpos($script, 'shrink_msdos_part4_for_gpt_backup "$DISK" "$partitionFour"')
        );
    }

    public function testFirmwareUpgradeStopsAfterStoragePreservationFailure(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($script);
        $this->assertStringContainsString('STORAGE PRESERVATION FAILED (code $part4Result)', $script);
        $this->assertStringContainsString('PS1=\'[recovery]# \' /bin/sh -i', $script);
        $this->assertStringContainsString('exit "$part4Result"', $script);
        $this->assertStringNotContainsString(
            'wait_for_user_input "Storage preservation failed',
            $script
        );
    }

    /**
     * GitHub #1417: sgdisk -e leaves the last usable LBA 1 MiB short of the disk end,
     * so the GPT must be grown before part4 is recreated with "100%", and a partition
     * still shorter than the ext4 superblock claims must abort before fsck/mount.
     */
    public function testPreservedPart4IsRecreatedAfterGptGrowAndCheckedAgainstExt4Size(): void
    {
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($part4);
        $this->assertIsString($firmware);

        $grow = strpos(
            $part4,
            'echo "fix" | /sbin/parted "$dev" print free ---pretend-input-tty >> "$logFile" 2>&1;'
        );
        $mkpart = strpos($part4, '"mkpart primary ext4 ${PART4_START}s 100%"');
        $restore = strpos($part4, 'if ! part4_restore_superblock "$partitionFour"; then');
        $this->assertIsInt($grow);
        $this->assertIsInt($mkpart);
        $this->assertIsInt($restore);
        $this->assertLessThan($mkpart, $grow);
        $removeImagePart4 = strpos($part4, '/sbin/parted --script "${dev}" rm 4 2>/dev/null;');
        $this->assertIsInt($removeImagePart4);
        $this->assertLessThan($removeImagePart4, $grow);
        $this->assertLessThan($restore, $mkpart);
        $this->assertSame(1, substr_count($part4, 'Preserve: grow partition table to disk size'));

        $mkpartFailed = strpos($part4, 'Preserve mode: could not recreate partition 4 at ${PART4_START}s');
        $sizeCheck = strpos($part4, 'if [ "$partBytes" -lt "$fsBytes" ]; then');
        $mount = strpos($part4, 'mount -t "$type" "${partitionFour}" "$tmp_dir"');
        $this->assertIsInt($mkpartFailed);
        $this->assertIsInt($sizeCheck);
        $this->assertIsInt($mount);
        $this->assertLessThan($sizeCheck, $restore);
        $this->assertLessThan($mkpartFailed, $mkpart);
        $this->assertLessThan($restore, $mkpartFailed);
        $this->assertStringContainsString("case \"\${fsBytes:-x}:\${partBytes:-x}\" in", $part4);
        $this->assertLessThan($mount, $sizeCheck);
        $this->assertStringContainsString('/sbin/dumpe2fs -h "$partitionFour"', $part4);
        $this->assertStringContainsString('exit 11;', $part4);
        $this->assertStringContainsString('exit 12;', $part4);
        $this->assertStringContainsString('    7|8|9|10|11|12|13|14) part4Failed=1 ;;', $firmware);
    }

    /**
     * GitHub #1491: after a failed preserve the next boot runs "update" without the
     * preserve environment on a Storage whose primary superblock was clobbered. An
     * existing partition 4 that still has a backup ext superblock must never be
     * formatted; a partition 4 created by this run (fresh image) still is.
     */
    public function testUpdateNeverFormatsExistingPart4WithBackupSuperblock(): void
    {
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');

        $this->assertIsString($part4);
        $this->assertStringContainsString('part4_has_ext_filesystem() {', $part4);
        $this->assertStringContainsString('for part4Superblock in 32768:4096 16384:2048 8193:1024; do', $part4);
        // dumpe2fs exits 1 on a backup superblock whose journal it cannot read: test the magic, not the exit code.
        $this->assertStringContainsString("grep -q '^Filesystem magic number: *0xEF53$'", $part4);
        $this->assertStringContainsString('exit 14', $part4);

        $detect = strpos($part4, "grep -w '^4' > /dev/null; then");
        $existed = strpos($part4, '[ -n "$partitionFour" ] && part4Existed=1');
        $partitioning = strpos($part4, 'if [ "$PART4_PRESERVE" = "1" ] && [ -n "$PART4_START" ]; then');
        $this->assertIsInt($detect);
        $this->assertIsInt($existed);
        $this->assertIsInt($partitioning);
        $this->assertLessThan($existed, $detect);
        $this->assertLessThan($partitioning, $existed);

        // The skip-mkfs branch must come before the legacy mkfs branch of the same if/elif chain.
        $skipMkfs = strpos($part4, 'holds an existing ext filesystem, skip mkfs.');
        $firstMkfs = strpos($part4, '/sbin/mkfs.ext4 -qF "$partitionFour"');
        $this->assertIsInt($skipMkfs);
        $this->assertIsInt($firstMkfs);
        $this->assertLessThan($firstMkfs, $skipMkfs);

        // The refusal must run before the mount-failure mkfs fallback.
        $refuse = strpos($part4, 'part4_refuse_format "$partitionFour" "$dev" "it holds an existing ext filesystem');
        $secondMkfs = strpos($part4, '/bin/busybox yes |"mkfs.${type}" "${partitionFour}"');
        $this->assertIsInt($refuse);
        $this->assertIsInt($secondMkfs);
        $this->assertLessThan($secondMkfs, $refuse);
    }

    /**
     * GitHub #1491: the superblock backup is verified before the disk is wiped, the
     * restore is verified by reading the device back, and only pbx_firmware deletes
     * the backup once Storage was re-adopted.
     */
    public function testSuperblockBackupAndRestoreAreVerified(): void
    {
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($part4);
        $this->assertIsString($firmware);
        $ownCode = preg_replace(
            "/<<'MIKOPBX_PART4_SCRIPT_EOF'\n.*?\nMIKOPBX_PART4_SCRIPT_EOF\n/s",
            '',
            $firmware
        );
        $this->assertIsString($ownCode);

        // Backup: absolute path, size, UUID and checksum, then abort before sgdisk -Z.
        $this->assertStringContainsString('export FS_BACKUP_PART4=/tmp/fs-backup-part4.img', $ownCode);
        $this->assertStringContainsString('if [ "$size" != "1048576" ]; then', $ownCode);
        $this->assertStringContainsString('/sbin/blkid -p -o value -s UUID "$FS_BACKUP_PART4"', $ownCode);
        $this->assertStringContainsString('export FS_BACKUP_PART4_MD5', $ownCode);
        $this->assertStringNotContainsString('FS_BACKUP_PART4=fs-backup-part4.img', $ownCode);
        $backup = strpos($ownCode, 'if ! backup_part4_superblock "$partitionFour" "$STORAGE_UUID"');
        $wipe = strpos($ownCode, '/sbin/sgdisk -Z "$DISK"');
        $this->assertIsInt($backup);
        $this->assertIsInt($wipe);
        $this->assertLessThan($wipe, $backup);
        $this->assertStringContainsString('    7|8|9|10|11|12|13|14) part4Failed=1 ;;', $ownCode);
        $this->assertStringContainsString('[ -n "$FS_BACKUP_PART4" ] && rm -f "$FS_BACKUP_PART4"', $ownCode);

        // Restore: checksum, flush, read back; exit 13 and never delete the backup.
        $this->assertStringContainsString('part4_restore_superblock() {', $part4);
        $this->assertStringContainsString('/sbin/blockdev --flushbufs "$1"', $part4);
        $this->assertStringContainsString(
            'if [ "$(part4_first_mib_md5 "$1")" != "$part4BackupMd5" ]; then',
            $part4
        );
        $this->assertStringContainsString('exit 13;', $part4);
        // Legacy recreate: a verified backup that could not be restored stops before mkfs.
        $this->assertStringContainsString(
            'if ! part4_wait_for_node || ! part4_restore_superblock "$partitionFour"; then',
            $part4
        );
        $this->assertStringNotContainsString('rm -rf "$FS_BACKUP_PART4"', $part4);
        $this->assertStringNotContainsString('rm -f "$FS_BACKUP_PART4"', $part4);
    }

    /**
     * GitHub #1491: on a single-disk system the image write stops at the Storage
     * start when everything past it is zeros and the backup GPT, decided before
     * the disk is wiped; the limit comes from head -c, never from dd count=.
     */
    public function testSingleDiskImageWriteStopsAtStorageStart(): void
    {
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($firmware);
        $this->assertStringContainsString('image_write_limit() {', $firmware);
        $this->assertStringContainsString('zeroBytes=$((tailBytes - 33 * 512))', $firmware);
        // Without sgdisk/gdisk the backup GPT stays broken after a short write and mkpart fails.
        $this->assertStringContainsString(
            'if ! /sbin/sgdisk --version > /dev/null 2>&1 && ! /sbin/gdisk --version > /dev/null 2>&1; then',
            $firmware
        );
        $this->assertStringContainsString(
            'image_write_limit "$img_file" "$((PART4_START * ${diskSectorSize:-512}))"',
            $firmware
        );
        // pv after head: in front of gunzip it never finished once head closed the pipe (hung upgrade).
        $this->assertStringContainsString(
            '/bin/busybox gunzip < "${img_file}" | /bin/busybox head -c "$IMAGE_WRITE_LIMIT"',
            $firmware
        );
        $this->assertStringContainsString('| LC_ALL=C /bin/pv -p -s "$IMAGE_WRITE_LIMIT" | dd of="$DISK"', $firmware);
        $this->assertStringContainsString('resultPv="${pipeStatus[3]}"', $firmware);
        $this->assertStringContainsString('[ "${pipeStatus[2]}" != "0" ] && resultPv="${pipeStatus[2]}"', $firmware);
        $this->assertStringContainsString('[ "${pipeStatus[1]}" != "0" ] && resultPv="${pipeStatus[1]}"', $firmware);
        $this->assertStringContainsString(
            'if [ -n "$writtenBytes" ] && [ "$writtenBytes" != "$IMAGE_WRITE_LIMIT" ]; then',
            $firmware
        );
        $this->assertDoesNotMatchRegularExpression('/dd of="\$DISK"[^\n]*count=/', $firmware);

        $limit = strpos($firmware, 'image_write_limit "$img_file"');
        $wipe = strpos($firmware, '/sbin/sgdisk -Z "$DISK"');
        $this->assertIsInt($limit);
        $this->assertIsInt($wipe);
        $this->assertLessThan($wipe, $limit);
    }

    /**
     * GitHub #1491: when Storage could not be re-adopted, the configuration is
     * restored before the recovery shell and partition 3 is marked, and "update"
     * then refuses to format partition 4 until Storage mounts again.
     */
    public function testFailedPreserveRestoresConfigAndBlocksFormatUntilStorageMounts(): void
    {
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($part4);
        $this->assertIsString($firmware);

        // pbx_firmware: one config-restore function, used by both paths; marker before the shell.
        $this->assertStringContainsString('restore_cf_configuration() {', $firmware);
        $this->assertSame(1, substr_count($firmware, '/bin/busybox cp -Rv /tmp/configbak/* /cf/conf/'));
        $this->assertStringContainsString('restore_cf_configuration "${partition3Name}"', $firmware);
        $this->assertStringContainsString('> /cf/storage-preserve-failed', $firmware);
        $this->assertStringNotContainsString("Type 'exit' to abort firmware upgrade", $firmware);
        $prepare = strpos($firmware, 'prepare_storage_recovery "$part4Result"');
        $shell = strpos($firmware, "PS1='[recovery]# ' /bin/sh -i");
        $this->assertIsInt($prepare);
        $this->assertIsInt($shell);
        $this->assertLessThan($shell, $prepare);

        // part4: the marker blocks both mkfs paths of "update" and is cleared once Storage mounts.
        $this->assertStringContainsString('PART4_FAILED_MARKER=/cf/storage-preserve-failed', $part4);
        $this->assertStringContainsString('mount -o ro,noload "$part4CfPartition" /tmp/part4_cf_check', $part4);
        $this->assertSame(2, substr_count($part4, '[ "$action" = "update" ] && part4_failed_marker_present'));
        $firstGuard = strpos($part4, '[ "$action" = "update" ] && part4_failed_marker_present');
        $firstMkfs = strpos($part4, '/sbin/mkfs.ext4 -qF "$partitionFour"');
        $secondGuard = strrpos($part4, '[ "$action" = "update" ] && part4_failed_marker_present');
        $secondMkfs = strpos($part4, '/bin/busybox yes |"mkfs.${type}" "${partitionFour}"');
        $this->assertIsInt($firstGuard);
        $this->assertIsInt($firstMkfs);
        $this->assertIsInt($secondGuard);
        $this->assertIsInt($secondMkfs);
        $this->assertLessThan($firstMkfs, $firstGuard);
        $this->assertLessThan($secondMkfs, $secondGuard);
        $this->assertStringContainsString('rm -f "$PART4_FAILED_MARKER";', $part4);

        // A missing partition 4 with the marker is refused before the partition table is touched.
        $earlyRefusal = strpos($part4, 'is missing after a firmware update that could not preserve Storage');
        $partitioning = strpos($part4, 'if [ "$PART4_PRESERVE" = "1" ] && [ -n "$PART4_START" ]; then');
        $this->assertIsInt($earlyRefusal);
        $this->assertIsInt($partitioning);
        $this->assertLessThan($partitioning, $earlyRefusal);

        // In preserve mode any non-zero part4 result is a failure, never a silent reboot.
        $this->assertStringContainsString(
            'if [ "$PART4_PRESERVE" = "1" ] && [ "$part4Result" != "0" ]; then',
            $firmware
        );
        // The marker is written only when /cf really got mounted.
        $this->assertStringContainsString("if ! /bin/busybox grep -q ' /cf ' /proc/mounts; then", $firmware);
        $this->assertStringContainsString('elif restore_cf_configuration "$partition3"; then', $firmware);

        // Storage.php: explains exit 14 and drops the marker once Storage on the system disk mounts.
        $storage = file_get_contents(self::ROOTFS_SBIN . '/../../Storage.php');
        $this->assertIsString($storage);
        $this->assertStringContainsString(
            "public const STORAGE_PRESERVE_FAILED_MARKER = '/cf/storage-preserve-failed';",
            $storage
        );
        $this->assertStringContainsString('if ($part4Result === 14) {', $storage);
        $this->assertStringContainsString('unlink(self::STORAGE_PRESERVE_FAILED_MARKER);', $storage);

        // The marker survives a second update or a LiveCD reinstall until Storage is verified.
        $this->assertStringContainsString(
            '[ -f /cf/storage-preserve-failed ] && /bin/busybox cp -p /cf/storage-preserve-failed '
            . '"$STORAGE_MARKER_SAVED"',
            $firmware
        );
        $this->assertStringContainsString('carry_storage_preserve_marker /conf.recover', $firmware);
        $this->assertStringContainsString(
            'restore_cf_configuration "${partition3Name}" && carry_storage_preserve_marker /cf',
            $firmware
        );
        // A second update over an unrepaired Storage: the saved marker reaches the part4 script and
        // partition 4 is never set up with "create".
        $this->assertStringContainsString('export PART4_FAILED_MARKER_COPY="$STORAGE_MARKER_SAVED"', $firmware);
        $this->assertStringContainsString(
            'if [ -n "$PART4_FAILED_MARKER_COPY" ] && [ -f "$PART4_FAILED_MARKER_COPY" ]; then',
            $part4
        );
        $copy = strpos($firmware, 'export PART4_FAILED_MARKER_COPY="$STORAGE_MARKER_SAVED"');
        $run = strpos($firmware, '/bin/sh "$part4Script" "$part4Action" "$DISK";');
        $this->assertIsInt($copy);
        $this->assertIsInt($run);
        $this->assertLessThan($run, $copy);
        // A partition 3 already mounted elsewhere (EBUSY for a second mount) is read where it is.
        $this->assertStringContainsString("'$1 == d {print $2; exit}' /proc/mounts", $part4);
        // Legacy recreate: a verified backup keeps the existing-partition mkfs guards in force.
        $legacyExisted = strpos($part4, '[ -n "$FS_BACKUP_PART4_MD5" ] && part4KnownStorage=1;');
        $this->assertStringContainsString('elif [ "$action" = "update" ] && [ "$part4KnownStorage" = "1" ]; then', $part4);
        $this->assertStringContainsString('it held Storage before the update and does not mount', $part4);
        $firstMkfs = strpos($part4, '/sbin/mkfs.ext4 -qF "$partitionFour"');
        $this->assertIsInt($legacyExisted);
        $this->assertIsInt($firstMkfs);
        $this->assertLessThan($firstMkfs, $legacyExisted);
    }

    public function testFirmwareUpgradeSkipsSystemDiskPart4SetupForSeparateStorageDisk(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($script);
        $this->assertStringContainsString('SKIP_SYSTEM_PART4_SETUP=0', $script);
        $this->assertStringContainsString('SKIP_SYSTEM_PART4_SETUP=1', $script);
        $this->assertStringContainsString('if [ "$SKIP_SYSTEM_PART4_SETUP" = "1" ]; then', $script);
        $this->assertStringContainsString('/bin/sh "$part4Script" "$part4Action" "$DISK";', $script);
        $this->assertStringContainsString('else', $script);
        $this->assertStringContainsString('part4Result=0', $script);
        $this->assertStringContainsString('Skip system disk part4 setup: Storage is on a separate disk.', $script);
        $this->assertStringNotContainsString('if [ "$SINGLE_DISK_STORAGE" = "1" ]; then' . PHP_EOL
            . '    /sbin/initial_storage_part_four "$part4Action" "$DISK";', $script);
    }

    /**
     * GitHub #1418: the upgrade payload is unpacked by the OLD system, which
     * extracts only firmware_upgrade.sh, pbx_firmware and version — so
     * /sbin/initial_storage_part_four during an update is the OLD system's
     * copy, and fixes to it would need a second upgrade to apply.
     * pbx_firmware must therefore carry the script itself and prefer that
     * embedded copy.
     */
    public function testPbxFirmwareShipsAndRunsEmbeddedPart4Script(): void
    {
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');

        $this->assertIsString($firmware);
        $this->assertIsString($part4);

        $matched = preg_match(
            "/<<'MIKOPBX_PART4_SCRIPT_EOF'\n(.*?)\nMIKOPBX_PART4_SCRIPT_EOF\n/s",
            $firmware,
            $matches
        );
        $this->assertSame(1, $matched, 'pbx_firmware must embed initial_storage_part_four in a heredoc');
        // Byte-identical to the canonical file (the regex group ends before
        // the terminator, hence the appended newline) so the two copies cannot
        // drift apart.
        $this->assertSame(
            $part4,
            $matches[1] . "\n",
            'The heredoc in pbx_firmware differs from initial_storage_part_four. '
            . 'Edit the script, then re-embed it between the MIKOPBX_PART4_SCRIPT_EOF markers.'
        );
        $this->assertStringStartsWith('#!/bin/sh', $matches[1]);

        // The embedded copy must be preferred, with the old /sbin location
        // kept only as a fallback when writing the payload fails.
        $this->assertStringContainsString('writeEmbeddedPart4Script() {', $firmware);
        $this->assertStringContainsString(
            'if writeEmbeddedPart4Script "$embeddedPart4Script" '
            . '&& [ -s "$embeddedPart4Script" ]; then',
            $firmware
        );
        $this->assertStringContainsString('part4Script=/sbin/initial_storage_part_four', $firmware);
        $this->assertStringContainsString('part4Script="$embeddedPart4Script"', $firmware);
        $fallback = strpos($firmware, 'part4Script=/sbin/initial_storage_part_four');
        $prefer = strpos($firmware, 'part4Script="$embeddedPart4Script"');
        $call = strpos($firmware, '/bin/sh "$part4Script" "$part4Action" "$DISK";');
        $this->assertIsInt($fallback);
        $this->assertIsInt($prefer);
        $this->assertIsInt($call);
        $this->assertLessThan($prefer, $fallback);
        $this->assertLessThan($call, $prefer);
    }

    public function testPbxMessageSuppressesBrokenConsoleAndSerialWriteErrors(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/pbx-message');

        $this->assertIsString($script);
        // Port detection and validation live in pbx-env-detect only (#1412).
        $this->assertStringContainsString('/sbin/pbx-env-detect --serial 2>/dev/null', $script);
        $this->assertStringNotContainsString('setserial', $script);
        $this->assertStringNotContainsString('.pbx_serial_ports', $script);
        $this->assertSame(0, preg_match('/[<>]{1,2}\s*"\$DEV"/', $script));
        $this->assertStringContainsString('echo "$msg" 2>/dev/null || true', $script);
        $this->assertStringContainsString('echo -n "$msg" 2>/dev/null || true', $script);
        // Serial writes never block the caller (#1412): bounded by a timeout, a port that
        // timed out is flagged as disabled until reboot and only the flag's creator logs.
        $this->assertStringContainsString(
            '/bin/busybox timeout -s KILL 1 /bin/sh -c \'printf "%s" "$1" >> "$2"\' _ "$text" "$port" 2>/dev/null',
            $script
        );
        $this->assertStringContainsString('[ -e "$flag" ] && return 0', $script);
        $this->assertStringContainsString('if [ "$rc" -eq 137 ]; then', $script);
        $this->assertStringContainsString('( set -C; printf \'reason=%s\\ntime=%s\\nby=%s\\n\'', $script);
        $this->assertStringContainsString('serial_write "$port" "$clean_msg"', $script);
        $this->assertStringNotContainsString('>> "$port"; }', $script);
    }

    public function testShellFunctionsLeaveSerialPortsToPbxMessage(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/shell_functions.sh');

        $this->assertIsString($script);
        // Only pbx-message writes to serial ports, with a timeout (#1412); the old
        // fallback wrote to them directly and could block forever.
        $this->assertStringContainsString('/sbin/pbx-message -t info "$1"', $script);
        $this->assertStringContainsString('echo "  - $1" 2>/dev/null || true', $script);
        $this->assertSame(0, preg_match('/[<>]{1,2}\s*"\$dev"/', $script));
        $this->assertStringNotContainsString('setserial', $script);
        $this->assertStringNotContainsString('/dev/ttyS0', $script);
    }

    public function testPbxFirmwareDoesNotProbeSerialPortsByWritingToThem(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');

        $this->assertIsString($script);
        $this->assertStringContainsString('SETSERIAL="setserial"', $script);
        $this->assertStringContainsString('busybox setserial', $script);
        $this->assertStringContainsString('serialInfo=$($SETSERIAL -g "$DEV" 2>/dev/null)', $script);
        $this->assertStringContainsString('*unknown*) continue ;;', $script);
        $this->assertStringContainsString('[ -e "/sys/class/tty/${DEV#/dev/}/device" ] || continue', $script);
        $this->assertStringContainsString('echo "$msg" 2>/dev/null || true', $script);
        $this->assertSame(0, preg_match('/[<>]{1,2}\s*"\$DEV"/', $script));
        $this->assertStringNotContainsString('echo -n "" > "$DEV" 2>/dev/null', $script);

        // The write and the drain run under a timeout and a timed-out port is dropped (#1412).
        $this->assertSame(2, substr_count($script, '$SETSERIAL "$DEV" closing_wait 100 >/dev/null 2>&1'));
        $this->assertStringContainsString('SERIAL_TIMEOUT="-s KILL 1"', $script);
        $this->assertStringContainsString('SERIAL_TIMEOUT="-t 1 -s KILL"', $script);
        $this->assertStringContainsString(
            '/bin/busybox timeout $SERIAL_TIMEOUT /bin/sh -c \'printf "%s\\n" "$1" > "$2"\' _ "$1" "$SERIAL_PORT"',
            $script
        );
        $this->assertStringContainsString('flag="/var/run/pbx-serial-disabled/${SERIAL_PORT##*/}"', $script);
        $this->assertStringContainsString('if [ "$rc" -eq 137 ]; then', $script);
        $this->assertSame(2, substr_count($script, 'serial_write_line "$msg"'));
        $this->assertStringNotContainsString('> "$SERIAL_PORT"; }', $script);
        $this->assertStringNotContainsString('stty -F "$SERIAL_PORT" drain', $script);
    }

    public function testFirmwareUpgradeConsoleOutputIsCompactAndQuiet(): void
    {
        $firmware = file_get_contents(self::ROOTFS_SBIN . '/pbx_firmware');
        $upgrade = file_get_contents(self::ROOTFS_SBIN . '/firmware_upgrade.sh');
        $part4 = file_get_contents(self::ROOTFS_SBIN . '/initial_storage_part_four');
        $message = file_get_contents(self::ROOTFS_SBIN . '/pbx-message');
        $boot = file_get_contents(self::ROOTFS_SBIN . '/pbx_boot_init');

        $this->assertIsString($firmware);
        $this->assertIsString($upgrade);
        $this->assertIsString($part4);
        $this->assertIsString($message);
        $this->assertIsString($boot);

        $this->assertStringContainsString('PREFIX="  - "', $message);
        $this->assertStringContainsString('local msg="  - $1"', $firmware);
        $this->assertStringContainsString('local _msg="  - $*"', $upgrade);
        $this->assertStringContainsString('{ echo "  - MikoPBX firmware upgrade" > /dev/console; } 2>/dev/null', $upgrade);
        $this->assertStringContainsString('_echo "Starting upgrade to version $versionNumber..."', $upgrade);
        $this->assertStringNotContainsString('_echo " - Starting upgrade', $upgrade);
        $this->assertStringNotContainsString('{ echo "MikoPBX firmware upgrade" > /dev/console; }', $upgrade);

        $this->assertStringContainsString('/sbin/e2fsck -f -y "$partition" > /dev/null 2>&1', $firmware);
        $this->assertStringNotContainsString('/sbin/e2fsck -f -y "$partition";', $firmware);
        $this->assertStringContainsString('if [ "$partedResult" -ne 0 ] && [ -n "$partedOutput" ]; then', $firmware);
        $this->assertStringNotContainsString('if [ -n "$partedOutput" ]; then echo "$partedOutput"', $firmware);
        $this->assertStringContainsString('detailVerbose=$("$mdadmPath" --detail --scan --verbose 2>/dev/null)', $boot);
        $this->assertStringContainsString('arrList=$("$mdadmPath" --detail --scan 2>/dev/null | /bin/busybox cut -d \' \' -f 2)', $boot);

        $this->assertStringContainsString('Reserve 1 MiB for GPT backup on $partition...', $firmware);
        $this->assertStringContainsString('Skipping GPT conversion: gdisk unavailable.', $firmware);
        $this->assertStringContainsString('Backup part4 superblock: $FS_BACKUP_PART4 ($partition)', $firmware);
        $this->assertStringContainsString('Part4 start saved: ${PART4_START}s (preserve ON)', $firmware);
        $this->assertStringNotContainsString('At the end of the 4th partition', $firmware);
        $this->assertStringNotContainsString('firmware image write will replace the partition table', $firmware);
        $this->assertStringNotContainsString('Single-disk storage: partition 4 start sector captured', $firmware);

        $this->assertStringContainsString('Preserve: create part4 at ${PART4_START}s...', $part4);
        $this->assertStringContainsString('Preserve: grow partition table to disk size', $part4);
        $this->assertStringContainsString('parted result ${resultParted}...', $part4);
        $this->assertStringContainsString('Preserve: Storage UUID verified.', $part4);
        $this->assertStringContainsString('Preserve: ext4 on $partitionFour, skip mkfs.', $part4);
        $this->assertStringContainsString('Check filesystem on ${partitionFour}', $part4);
        $this->assertStringNotContainsString('creating partition 4 at original start', $part4);
        $this->assertStringNotContainsString('Fix the partition table and use all the space (preserve)', $part4);
        $this->assertStringNotContainsString('Storage UUID verified ($actualUuid)', $part4);
        $this->assertStringNotContainsString('existing ext4 detected on $partitionFour', $part4);
        $this->assertStringNotContainsString('check filesystem on ${partitionFour}', $part4);
    }

    public function testRaidShutdownScansSuppressMdadmNoArraysNoise(): void
    {
        $reboot = file_get_contents(self::ROOTFS_SBIN . '/pbx_reboot');
        $shutdown = file_get_contents(self::ROOTFS_SBIN . '/shutdown');

        $this->assertIsString($reboot);
        $this->assertIsString($shutdown);
        $this->assertStringContainsString('"$mdadmPath" --detail --scan 2>/dev/null |', $reboot);
        $this->assertStringContainsString('"$mdadmPath" --detail   --scan 2>/dev/null |', $shutdown);
        $this->assertStringNotContainsString('"$mdadmPath" --detail --scan |', $reboot);
        $this->assertStringNotContainsString('"$mdadmPath" --detail   --scan |', $shutdown);
    }

    public function testFirmwareUpgradeDoesNotProbeSerialPortsByWritingToThem(): void
    {
        $script = file_get_contents(self::ROOTFS_SBIN . '/firmware_upgrade.sh');

        $this->assertIsString($script);
        $this->assertStringContainsString('_SETSERIAL="setserial"', $script);
        $this->assertStringContainsString('busybox setserial', $script);
        $this->assertStringContainsString('_serialInfo=$($_SETSERIAL -g "$_DEV" 2>/dev/null)', $script);
        $this->assertStringContainsString('*unknown*) continue ;;', $script);
        $this->assertStringContainsString('[ -e "/sys/class/tty/${_DEV#/dev/}/device" ] || continue', $script);
        $this->assertStringContainsString('{ echo "  - MikoPBX firmware upgrade" > /dev/console; } 2>/dev/null', $script);
        $this->assertStringContainsString('echo "$_msg" 2>/dev/null || true', $script);
        $this->assertSame(0, preg_match('/[<>]{1,2}\s*"\$_DEV"/', $script));
        $this->assertStringNotContainsString('echo -n "" > "$_DEV" 2>/dev/null', $script);

        // The write runs under a timeout and a timed-out port is dropped (#1412).
        $this->assertSame(2, substr_count($script, '$_SETSERIAL "$_DEV" closing_wait 100 >/dev/null 2>&1'));
        $this->assertStringContainsString('_SERIAL_TIMEOUT="-s KILL 1"', $script);
        $this->assertStringContainsString(
            '/bin/busybox timeout $_SERIAL_TIMEOUT /bin/sh -c \'printf "%s\\n" "$1" > "$2"\' _ "$_msg" "$_SERIAL"',
            $script
        );
        $this->assertStringContainsString('_flag="/var/run/pbx-serial-disabled/${_SERIAL##*/}"', $script);
        $this->assertStringContainsString('if [ "$_rc" -eq 137 ]; then', $script);
        $this->assertStringNotContainsString('> "$_SERIAL"; }', $script);
    }
}
