#!/bin/bash
#
# MikoPBX - free phone system for small business
# Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation; either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License along with this program.
# If not, see <https://www.gnu.org/licenses/>.
#

#
# Regression test for single-disk Storage preservation (GitHub #1077, #1417, #1418).
#
# Replays the pbx_firmware preserve sequence on a sparse loop disk with the
# geometry from #1417 (500118192 sectors of 512 B, Storage at 1228800s) and runs
# the working-tree initial_storage_part_four against it:
#   - Storage ending at 500117503 (old installers, the #1417 report)
#   - Storage ending at 500115455 (current fresh install)
#   - Storage ending at the last usable sector
#   - ext4 larger than the partition -> must stop with exit 11
#   - empty, short, missing or corrupt superblock backup -> exit 13, data recoverable (#1491)
#   - image write stopped at the Storage start -> Storage header untouched, no backup needed (#1491)
#   - legacy recreate: corrupt backup -> exit 13; primary superblock damaged before the update -> exit 14, no mkfs
#   - next boot after a failed preserve -> no mkfs on the existing Storage (#1491)
#   - first boot of a fresh image -> partition 4 is still created and formatted
#   - same, but partition 3 carries the failed-preserve marker -> exit 14, no mkfs (#1491)
#   - same during a second update, marker only in pbx_firmware's saved copy -> exit 14 (#1491)
#
# #1418 delivery check: the same scenarios must also pass through the copy of
# the script embedded in pbx_firmware, because during a real update that
# embedded copy — not /sbin/initial_storage_part_four from the OLD initramfs —
# is what runs.
#
# Host usage (needs Docker; the disk stays sparse, a few hundred MB are written):
#   tests/Core/System/RootFS/part4-preserve-geometry.sh <mikopbx-*-x86_64.img> [docker-image]
# The IMG is the gzip-compressed firmware image from a GitHub release. The
# docker image only supplies parted/sgdisk/e2fsprogs/busybox and defaults to the
# latest mikopbx/mikopbx-arm64 or -x86-64 tag matching the host architecture.
#

set -u

REPO_ROOT=$(cd "$(dirname "$0")/../../../.." && pwd)
PART4_SCRIPT=src/Core/System/RootFS/sbin/initial_storage_part_four
PBX_FIRMWARE=src/Core/System/RootFS/sbin/pbx_firmware

if [ "${1:-}" != "--inside" ]; then
    IMG=${1:-}
    if [ -z "$IMG" ] || [ ! -f "$IMG" ]; then
        echo "Usage: $0 <mikopbx-*-x86_64.img> [docker-image]" >&2
        exit 2
    fi
    IMG=$(cd "$(dirname "$IMG")" && pwd)/$(basename "$IMG")
    case "$(uname -m)" in
        arm64|aarch64) DEFAULT_IMAGE=mikopbx/mikopbx-arm64:latest ;;
        *) DEFAULT_IMAGE=ghcr.io/mikopbx/mikopbx-x86-64:latest ;;
    esac
    exec docker run --rm --privileged \
        -v "$IMG:/test/firmware.img:ro" \
        -v "$REPO_ROOT/$PART4_SCRIPT:/sbin/initial_storage_part_four:ro" \
        -v "$REPO_ROOT/$PBX_FIRMWARE:/test/pbx_firmware:ro" \
        -v "$REPO_ROOT/tests/Core/System/RootFS/part4-preserve-geometry.sh:/test/run.sh:ro" \
        --entrypoint /bin/bash "${2:-$DEFAULT_IMAGE}" /test/run.sh --inside
fi

IMG=/test/firmware.img
DISK=/tmp/part4-disk.raw
DISK_SECTORS=500118192
START=1228800
MNT=/tmp/part4-mnt
FAILED=0

# The container has no udev: re-create /dev/<loop>pN from sysfs after every
# blockdev call, the way udev would after a partition table reread.
install_udev_standin() {
    local name=$1
    cp /sbin/blockdev /tmp/blockdev.real
    cat > /tmp/blockdev.wrap <<EOF
#!/bin/sh
/tmp/blockdev.real "\$@"; rc=\$?
rm -f /dev/${name}p*
for s in /sys/block/${name}/${name}p*; do
    [ -e "\$s/dev" ] || continue
    mm=\$(cat "\$s/dev")
    mknod "/dev/\${s##*/}" b "\${mm%:*}" "\${mm#*:}"
done
exit \$rc
EOF
    chmod +x /tmp/blockdev.wrap
    mount --bind /tmp/blockdev.wrap /sbin/blockdev
}

write_image() {
    /bin/busybox gunzip -c "$IMG" | dd of="$1" bs=4M 2>/dev/null
}

reread() {
    /sbin/blockdev --rereadpt "$1" >/dev/null 2>&1
    sleep 1
}

# run_case <name> <original end sector> <extra ext4 blocks> <expected exit code> [script] [backup mode] [write mode]
# backup mode: ok (default), empty, short, missing or corrupt; preclobbered damages
# the primary superblock BEFORE the backup (pbx_firmware then has no UUID to check).
# write mode: full (default) writes the whole image like before #1491; limited
# lets pbx_firmware's image_write_limit stop the write at the Storage start, so
# the restore must find the first MiB already intact and need no backup; legacy
# writes the whole image without PART4_START (pbx_firmware could not capture it),
# so partition 4 takes the legacy recreate path at 600 MiB.
run_case() {
    local name=$1 origEnd=$2 extraBlocks=$3 expectRc=$4 script=${5:-/sbin/initial_storage_part_four}
    local backupMode=${6:-ok} writeMode=${7:-full}
    local loop blocks rc newEnd marker

    rm -f "$DISK"
    truncate -s $((DISK_SECTORS * 512)) "$DISK"
    loop=$(losetup -fP --show "$DISK")
    if [ -z "$loop" ] || [ ! -b "$loop" ]; then
        echo "FAIL $name: could not attach $DISK to a loop device"
        FAILED=1
        [ -n "$loop" ] && losetup -d "$loop" 2>/dev/null
        rm -f "$DISK"
        return
    fi
    install_udev_standin "${loop#/dev/}"

    # Existing installation: firmware image + Storage ending at origEnd.
    write_image "$loop"
    /sbin/sgdisk -e "$loop" >/dev/null 2>&1
    echo fix | /sbin/parted "$loop" print ---pretend-input-tty >/dev/null 2>&1
    # Without udev parted may print a "bug" banner while syncing the kernel view.
    /sbin/parted -s --align none "$loop" "mkpart primary ext4 ${START}s ${origEnd}s" 2>/dev/null
    reread "$loop"
    if [ "$extraBlocks" -gt 0 ]; then
        blocks=$(( $(/sbin/blockdev --getsize64 "${loop}p4") / 4096 + extraBlocks ))
        # mke2fs complains about zeroing past the device end but still writes the
        # oversized superblock; confirm it did, so the exit-11 case is meaningful.
        /sbin/mke2fs -q -F -F -t ext4 -b 4096 "${loop}p4" "$blocks" 2>/dev/null
        if ! /sbin/dumpe2fs -h "${loop}p4" 2>/dev/null | grep -q "^Block count: *${blocks}$"; then
            echo "FAIL $name: could not build an ext4 of $blocks blocks on ${loop}p4"
            FAILED=1
            umount /sbin/blockdev
            losetup -d "$loop"
            rm -f "$DISK"
            return
        fi
    else
        /sbin/mke2fs -q -F -t ext4 "${loop}p4"
    fi
    mkdir -p "$MNT"
    if mount "${loop}p4" "$MNT" 2>/dev/null; then
        echo "storage-1417" > "$MNT/marker"
        umount "$MNT"
    fi
    export STORAGE_UUID
    STORAGE_UUID=$(/sbin/blkid -o value -s UUID "${loop}p4")

    # pbx_firmware: back up the superblock (its own function), capture the start,
    # wipe, write, sgdisk -e. A damaged backup must stop part4 with exit 13 (#1491).
    cd /tmp || exit 1
    local backupUuid="$STORAGE_UUID"
    if [ "$backupMode" = "preclobbered" ]; then
        dd if=/dev/zero of="${loop}p4" bs=1024 seek=1 count=1 conv=fsync 2>/dev/null
        /sbin/blockdev --flushbufs "${loop}p4"
        backupUuid=''
    fi
    if ! backup_part4_superblock "${loop}p4" "$backupUuid" > /tmp/backup.log 2>&1; then
        echo "FAIL $name: backup_part4_superblock rejected a healthy Storage"
        sed 's/^/    | /' /tmp/backup.log
        FAILED=1
    fi
    case "$backupMode" in
        empty) : > "$FS_BACKUP_PART4" ;;
        short) truncate -s 4096 "$FS_BACKUP_PART4" ;;
        missing) rm -f "$FS_BACKUP_PART4" ;;
        corrupt) printf 'X' | dd of="$FS_BACKUP_PART4" bs=1 seek=1100 conv=notrunc 2>/dev/null ;;
    esac
    export PART4_PRESERVE=1
    export PART4_START
    PART4_START=$(/sbin/parted -s "$loop" unit s print | awk '$1=="4"{gsub(/s/,"",$2); print $2}')
    if [ "$writeMode" = "legacy" ]; then
        PART4_PRESERVE=0
        PART4_START=''
    fi
    IMAGE_WRITE_LIMIT=''
    if [ "$writeMode" = "limited" ]; then
        image_write_limit "$IMG" $((PART4_START * 512)) >> /tmp/backup.log 2>&1
        if [ -z "$IMAGE_WRITE_LIMIT" ]; then
            echo "FAIL $name: image_write_limit refused to stop the write at ${PART4_START}s"
            sed 's/^/    | /' /tmp/backup.log
            FAILED=1
        fi
    fi
    /sbin/sgdisk -Z "$loop" >/dev/null 2>&1
    if [ -n "$IMAGE_WRITE_LIMIT" ]; then
        /bin/busybox gunzip -c "$IMG" | /bin/busybox head -c "$IMAGE_WRITE_LIMIT" | dd of="$loop" bs=4M 2>/dev/null
    else
        write_image "$loop"
    fi
    reread "$loop"
    /sbin/sgdisk -e "$loop" >/dev/null 2>&1
    # sgdisk re-registers the partitions with new minor numbers: refresh the nodes.
    reread "$loop"

    # The repository keeps rootfs scripts without the exec bit; the build sets it.
    /bin/sh "$script" update "$loop" > /tmp/part4.log 2>&1
    rc=$?

    reread "$loop"
    newEnd=$(/sbin/parted -s "$loop" unit s print 2>/dev/null | awk '$1=="4"{gsub(/s/,"",$3); print $3}')
    # Exit 13 leaves the data in place: it must come back from the backup superblock.
    if [ "$rc" = "13" ] || [ "$rc" = "14" ]; then
        /sbin/e2fsck -fy -b 32768 -B 4096 "${loop}p4" >/dev/null 2>&1
    fi
    marker=''
    if mount "${loop}p4" "$MNT" 2>/dev/null; then
        marker=$(cat "$MNT/marker" 2>/dev/null)
        umount "$MNT"
    fi

    # A limited write must leave the Storage header alone: no restore write at all.
    if [ "$writeMode" = "limited" ] && ! grep -q 'already matches the superblock backup' /tmp/part4.log; then
        echo "FAIL $name: the first MiB of Storage changed although the write stopped at the Storage start"
        sed 's/^/    | /' /tmp/part4.log
        FAILED=1
    fi
    if [ "$rc" = "$expectRc" ] && { [ "$expectRc" = "11" ] || [ "$marker" = "storage-1417" ]; }; then
        echo "PASS $name: end ${origEnd} -> ${newEnd}, exit $rc"
    else
        echo "FAIL $name: end ${origEnd} -> ${newEnd}, exit $rc (expected $expectRc), marker '${marker}'"
        sed 's/^/    | /' /tmp/part4.log
        FAILED=1
    fi

    umount /sbin/blockdev
    losetup -d "$loop"
    rm -f "$DISK" "$FS_BACKUP_PART4"
}

# attach_disk: fresh sparse disk with the firmware image written on it; prints the loop.
attach_disk() {
    local loop
    rm -f "$DISK"
    truncate -s $((DISK_SECTORS * 512)) "$DISK"
    loop=$(losetup -fP --show "$DISK")
    if [ -z "$loop" ] || [ ! -b "$loop" ]; then
        [ -n "$loop" ] && losetup -d "$loop" 2>/dev/null
        rm -f "$DISK"
        return 1
    fi
    install_udev_standin "${loop#/dev/}"
    write_image "$loop"
    /sbin/sgdisk -e "$loop" >/dev/null 2>&1
    echo fix | /sbin/parted "$loop" print ---pretend-input-tty >/dev/null 2>&1
    echo "$loop"
}

detach_disk() {
    umount /sbin/blockdev
    losetup -d "$1"
    rm -f "$DISK"
}

# GitHub #1491: after a failed preserve, the next boot runs "update" WITHOUT the
# preserve environment on a Storage whose first MiB is the image's last MiB.
# It must never mkfs: fsck -p does not fall back to a backup superblock, so the
# script refuses (exit 14) and the data is still recoverable from that backup.
run_clobbered_superblock_boot_case() {
    local name=$1 script=${2:-/sbin/initial_storage_part_four}
    local loop rc marker
    if ! loop=$(attach_disk); then
        echo "FAIL $name: could not attach $DISK to a loop device"
        FAILED=1
        return
    fi
    /sbin/parted -s --align none "$loop" "mkpart primary ext4 ${START}s 100%" 2>/dev/null
    reread "$loop"
    /sbin/mke2fs -q -F -t ext4 -b 4096 "${loop}p4"
    mkdir -p "$MNT"
    mount "${loop}p4" "$MNT" && echo "storage-1491" > "$MNT/marker" && umount "$MNT"
    /bin/busybox gunzip -c "$IMG" | tail -c 1048576 | dd of="${loop}p4" bs=1M count=1 conv=fsync 2>/dev/null
    /sbin/blockdev --flushbufs "${loop}p4"

    (unset PART4_PRESERVE PART4_START FS_BACKUP_PART4 FS_BACKUP_PART4_MD5 STORAGE_UUID
     /bin/sh "$script" update "$loop") > /tmp/part4.log 2>&1
    rc=$?
    reread "$loop"
    /sbin/e2fsck -fy -b 32768 -B 4096 "${loop}p4" >/dev/null 2>&1
    marker=''
    if mount "${loop}p4" "$MNT" 2>/dev/null; then
        marker=$(cat "$MNT/marker" 2>/dev/null)
        umount "$MNT"
    fi
    if [ "$rc" = "14" ] && [ "$marker" = "storage-1491" ]; then
        echo "PASS $name: exit $rc, Storage data kept"
    else
        echo "FAIL $name: exit $rc (expected 14), marker '${marker}' (Storage reformatted?)"
        sed 's/^/    | /' /tmp/part4.log
        FAILED=1
    fi
    detach_disk "$loop"
}

# First boot of a freshly written image: partition 4 does not exist yet and is
# created by "update" (check-update-pbx). It must still be formatted, even when an
# old ext4 from a previous installation is left at the same offset.
# With "marked", pbx_firmware left /cf/storage-preserve-failed on partition 3
# after a failed preserve (exit 12: partition 4 could not be recreated): then
# "update" must refuse to format (exit 14) and the old data must stay recoverable.
run_fresh_image_boot_case() {
    local name=$1 script=${2:-/sbin/initial_storage_part_four} mode=${3:-plain}
    local loop rc marker expectRc=0
    if ! loop=$(attach_disk); then
        echo "FAIL $name: could not attach $DISK to a loop device"
        FAILED=1
        return
    fi
    /sbin/parted -s --align none "$loop" "mkpart primary ext4 ${START}s 100%" 2>/dev/null
    reread "$loop"
    /sbin/mke2fs -q -F -t ext4 -b 4096 "${loop}p4"
    mkdir -p "$MNT"
    mount "${loop}p4" "$MNT" && echo "old-install" > "$MNT/marker" && umount "$MNT"
    /sbin/parted -s "$loop" rm 4 2>/dev/null
    /bin/busybox gunzip -c "$IMG" | tail -c 1048576 | dd of="$loop" bs=1M seek=600 count=1 conv=fsync 2>/dev/null
    reread "$loop"
    if [ "$mode" = "saved-marker" ]; then
        # pbx_firmware saved the marker from the old partition 3; the new one has none.
        expectRc=14
        printf 'code=12\n' > /tmp/storage-preserve-failed.saved
    fi
    if [ "$mode" = "marked" ]; then
        expectRc=14
        if mount "${loop}p3" "$MNT" 2>/dev/null; then
            printf 'code=12\n' > "$MNT/storage-preserve-failed"
            umount "$MNT"
        else
            echo "FAIL $name: could not mount ${loop}p3 to place the marker"
            FAILED=1
        fi
    fi

    (unset PART4_PRESERVE PART4_START FS_BACKUP_PART4 FS_BACKUP_PART4_MD5 STORAGE_UUID
     [ "$mode" = "saved-marker" ] && export PART4_FAILED_MARKER_COPY=/tmp/storage-preserve-failed.saved
     /bin/sh "$script" update "$loop") > /tmp/part4.log 2>&1
    rc=$?
    rm -f /tmp/storage-preserve-failed.saved
    reread "$loop"
    marker='unmounted'
    if [ "$expectRc" = "14" ]; then
        # The legacy recreate may end partition 4 short of the old filesystem, so
        # check the data through the original Storage offset, not the new table.
        local dataLoop
        dataLoop=$(losetup -f --show -o $((START * 512)) "$DISK")
        /sbin/e2fsck -fy -b 32768 -B 4096 "$dataLoop" >> /tmp/part4.log 2>&1
        if mount "$dataLoop" "$MNT" 2>/dev/null; then
            marker=$(cat "$MNT/marker" 2>/dev/null)
            umount "$MNT"
        fi
        losetup -d "$dataLoop"
    elif mount "${loop}p4" "$MNT" 2>/dev/null; then
        marker=$(cat "$MNT/marker" 2>/dev/null)
        umount "$MNT"
    fi
    # The refusal must come before any partition table change.
    if [ "$expectRc" = "14" ] && /sbin/parted -s "$loop" print 2>/dev/null | awk '$1=="4"' | grep -q .; then
        echo "FAIL $name: partition 4 was created although the marker refused the update"
        FAILED=1
    fi
    if [ "$expectRc" = "14" ] && [ "$rc" = "14" ] && [ "$marker" = "old-install" ]; then
        echo "PASS $name: exit 14, Storage data kept"
    elif [ "$expectRc" = "0" ] && [ "$rc" = "0" ] && [ -z "$marker" ]; then
        echo "PASS $name: exit 0, new Storage formatted"
    else
        echo "FAIL $name: exit $rc (expected $expectRc), marker '${marker}'"
        sed 's/^/    | /' /tmp/part4.log
        FAILED=1
    fi
    detach_disk "$loop"
}

# The container /dev only has the loop nodes Docker copied at start; loop devices
# left attached by other containers in the same VM make losetup -f pick a number
# without a node here. Create the missing nodes (block major 7).
for i in $(seq 0 63); do
    [ -e "/dev/loop$i" ] || mknod "/dev/loop$i" b 7 "$i"
done

# #1418: extract the script embedded in pbx_firmware the way a consumer of the
# heredoc would, and prove it is the very copy that will run during a real
# update — not the (old) /sbin one from the system being upgraded.
EMBEDDED=/tmp/initial_storage_part_four.embedded
sed -n "/<<'MIKOPBX_PART4_SCRIPT_EOF'/,/^MIKOPBX_PART4_SCRIPT_EOF$/p" /test/pbx_firmware \
    | sed '1d;$d' > "$EMBEDDED"
if cmp -s "$EMBEDDED" /sbin/initial_storage_part_four; then
    echo "PASS embedded-copy-matches-rootfs-script"
else
    echo "FAIL embedded-copy-matches-rootfs-script: heredoc in pbx_firmware differs from initial_storage_part_four"
    FAILED=1
fi

# Take the superblock backup with pbx_firmware's own function, not a copy of it.
echo_info() { echo "  - $*"; }
echo_error() { echo "ERROR: $*" >&2; }
eval "$(sed -n '/^backup_part4_superblock() {$/,/^}$/p;/^image_write_limit() {$/,/^}$/p' /test/pbx_firmware)"
if ! declare -F backup_part4_superblock >/dev/null || ! declare -F image_write_limit >/dev/null; then
    echo "FAIL backup_part4_superblock or image_write_limit not found in pbx_firmware"
    exit 1
fi

run_case "old-installer-layout" 500117503 0 0
run_case "fresh-install-layout" 500115455 0 0
run_case "end-at-last-usable" 500118158 0 0
run_case "ext4-larger-than-partition" 500118158 300 11
run_case "embedded-old-installer-layout" 500117503 0 0 "$EMBEDDED"
run_case "embedded-ext4-larger-than-partition" 500118158 300 11 "$EMBEDDED"
run_case "empty-superblock-backup" 500118158 0 13 "$EMBEDDED" empty
run_case "short-superblock-backup" 500118158 0 13 "$EMBEDDED" short
run_case "missing-superblock-backup" 500118158 0 13 "$EMBEDDED" missing
run_case "corrupt-superblock-backup" 500118158 0 13 "$EMBEDDED" corrupt
run_case "limited-write-old-installer-layout" 500117503 0 0 "$EMBEDDED" ok limited
run_case "limited-write-without-backup" 500118158 0 0 "$EMBEDDED" missing limited
run_case "legacy-recreate-corrupt-backup" 500117503 0 13 "$EMBEDDED" corrupt legacy
run_case "legacy-recreate-damaged-superblock" 500117503 0 14 "$EMBEDDED" preclobbered legacy
run_clobbered_superblock_boot_case "boot-after-failed-preserve-keeps-storage"
run_fresh_image_boot_case "fresh-image-boot-formats-part4"
run_fresh_image_boot_case "boot-after-missing-part4-with-marker-keeps-storage" /sbin/initial_storage_part_four marked
run_fresh_image_boot_case "second-update-with-saved-marker-keeps-storage" "$EMBEDDED" saved-marker

exit "$FAILED"
