#!/bin/bash
# Build for the target's CPU, stage, and copy to the target's $QNX_TARGET_DIR.
#   qnx/deploy.sh [target]            the QEMU VM: x86_64, default $QNX_TARGET_IP (qnx/env.sh)
#   QNX_BOARD=pi qnx/deploy.sh        the Raspberry Pi 5: aarch64le, $QNX_PI_HOST (default qnxpi.local),
#                                     logged in as root, and plant = pi in the Pi's copy of config/line.conf
#   QNX_BOARD=pi PLANT=bench qnx/deploy.sh   the same, with plant = bench (the bench rig)
# Target layout: $QNX_TARGET_DIR/{bin,lib,plugins,programs,run,build,config,hmi}
# Creates the runtime's user (runtime_user in config/line.conf) and the screen server's (plchmi) if missing.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
O=("${SSH_OPTS[@]}")
D=$QNX_TARGET_DIR
if [ "$PLANT" != sim ] && [ "$CPU" != aarch64le ]; then
    echo "PLANT=$PLANT needs the Pi (QNX_BOARD=pi): the $CPU build has no Pi backend" >&2; exit 2
fi
[ "$QNX_BOARD" = pi ] && qnx_root
qnx_sdp
"$ROOT/scripts/fetch-upstream.sh" >/dev/null
mkdir -p "$ROOT/build"
if ! make -s -C "$ROOT/qnx/$VARIANT" -j8 stage > "$ROOT/build/make-$CPU.log" 2>&1; then
    grep -v 'warning: \(overriding\|ignoring\)' "$ROOT/build/make-$CPU.log" | tail -20; exit 1
fi
S="$ROOT/build/stage/$CPU"
for b in plc_main lineplant linesup linekill hmi-server plcctl; do test -x "$S/bin/$b" || { echo "missing $b"; exit 1; }; done
# Stop the line first: QNX will not overwrite a binary or library that is loaded.
# The supervisor goes first, or it would restart the runtime. lineplant gets
# SIGTERM, so on the Pi it leaves the pins safe; then wait until all are gone.
ssh "${O[@]}" $T 'slay -f -s KILL linesup hmi-server 2>/dev/null; slay -f -s KILL plc_main 2>/dev/null; slay -f -s TERM lineplant 2>/dev/null
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  pidin -f an | grep -q -E "bin/(linesup|plc_main|lineplant|hmi-server)" || exit 0; sleep 0.2; done
slay -f -s KILL lineplant 2>/dev/null; sleep 0.5
pidin -f an | grep -q -E "bin/(linesup|plc_main|lineplant|hmi-server)" || exit 0
echo "line processes still running"; exit 1'
# /data on the VM is a small QNX6 (power-safe) file system. QNX6 keeps the blocks of a
# deleted or replaced file until its next snapshot, so a copy that replaces files needs
# room for both versions; sync takes the snapshot. need_space <KB> <what>: sync, then stop
# with a clear message if the target has less than that free (plus 1 MB of margin).
need_space() {
    local free
    free=$(ssh "${O[@]}" $T "sync; df -k $D | tail -1" | awk '{print $4}')
    if [ "${free:-0}" -lt $(( $1 + 1024 )) ]; then
        echo "not enough free space on $T:$D for $2: ${free:-?} KB free, $1 KB needed plus 1 MB margin" >&2
        echo "see what is using it with: ssh $T 'du -sk $D/* /data/*'" >&2
        exit 1
    fi
}
ssh "${O[@]}" $T "mkdir -p $D/bin $D/lib $D/plugins $D/programs $D/run $D/build $D/config $D/hmi; rm -rf $D/.incoming; mkdir -p $D/.incoming"
need_space "$(du -sk "$S"/bin "$S"/lib "$S"/plugins "$S"/programs | awk '{s += $1} END {print s}')" "the build"
# Copy beside the live files, then rename into place: a rename works even while
# an old process still has the previous image mapped.
scp -q -r "${O[@]}" "$S"/bin "$S"/lib "$S"/plugins "$S"/programs $T:$D/.incoming/
ssh "${O[@]}" $T "cd $D/.incoming && for d in bin lib plugins programs; do for f in \$d/*; do mv -f \$f $D/\$f; done; done; cd $D && rm -rf .incoming"
# The files just replaced still hold their blocks until the next snapshot: free them
# before the screen's files are copied over their old copies.
need_space "$(du -sk "$ROOT"/config "$ROOT"/hmi 2>/dev/null | awk '{s += $1} END {print s}')" "the config and the operator screen"
if [ -d "$ROOT/config" ]; then
    scp -q "${O[@]}" "$ROOT"/config/* $T:$D/config/
    # The target's copy says which plant it drives; the repo's copy stays sim.
    if [ "$PLANT" != sim ]; then
        sed "s/^plant = sim/plant = $PLANT/" "$ROOT/config/line.conf" > "$ROOT/build/line-$PLANT.conf"
        grep -q "^plant = $PLANT\b" "$ROOT/build/line-$PLANT.conf" || { echo "no 'plant = sim' line in config/line.conf"; exit 1; }
        scp -q "${O[@]}" "$ROOT/build/line-$PLANT.conf" $T:$D/config/line.conf
    fi
fi
if [ -d "$ROOT/hmi" ]; then scp -q -r "${O[@]}" "$ROOT"/hmi/. $T:$D/hmi/; fi
# The line's own users, created once, with no password and no shell, so nobody logs in as
# them: the runtime's (runtime_user in line.conf, default plc; uid 1100 unless taken) and
# the operator screen's server (plchmi). root in either place keeps that process root.
RU=$(awk '$1 == "runtime_user" {print $3}' "$ROOT/config/line.conf"); RU=${RU:-plc}
for u in "$RU" "${HMI_USER:-plchmi}"; do
    [ "$u" = root ] && continue
    ssh "${O[@]}" $T "grep -q '^$u:' /etc/passwd && exit 0
id=1100; while grep -q \"^[^:]*:[^:]*:\$id:\" /etc/passwd /etc/group; do id=\$((id + 1)); done
echo \"$u::\$id:\" >> /etc/group
echo \"$u:x:\$id:\$id:OpenPLC line:$D:/bin/false\" >> /etc/passwd
echo \"created user $u (uid \$id)\""
done
echo "deployed $CPU build to $T:$D (plant = $PLANT)"
