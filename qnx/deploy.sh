#!/bin/bash
# Build for x86_64 (the QEMU target), stage, and copy to the target's /data/plc.
#   qnx/deploy.sh [target-ip]      default 192.168.122.118
# Target layout: /data/plc/{bin,lib,plugins,programs,run,build,config,hmi}
set -euo pipefail
IP=${1:-${QNX_TARGET_IP:-192.168.122.118}}
CPU=${CPU:-x86_64}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
O=(-o BatchMode=yes -o UserKnownHostsFile="$HOME/.ssh/known_hosts_qnxvm")
T=root@$IP
case $CPU in x86_64) VARIANT=nto-x86_64-o ;; aarch64le) VARIANT=nto-aarch64-le ;; *) echo "CPU?"; exit 2 ;; esac
source ~/qnx800/qnxsdp-env.sh >/dev/null
"$ROOT/scripts/fetch-upstream.sh" >/dev/null
if ! make -s -C "$ROOT/qnx/$VARIANT" -j8 stage > "$ROOT/build/make-$CPU.log" 2>&1; then
    grep -v 'warning: \(overriding\|ignoring\)' "$ROOT/build/make-$CPU.log" | tail -20; exit 1
fi
S="$ROOT/build/stage/$CPU"
for b in plc_main lineplant linesup linekill hmi-server plcctl; do test -x "$S/bin/$b" || { echo "missing $b"; exit 1; }; done
# Stop the line first: QNX will not overwrite a binary or library that is loaded.
# The supervisor goes first, or it would restart the runtime; then wait until all are gone.
ssh "${O[@]}" $T 'slay -f -s KILL linesup hmi-server 2>/dev/null; slay -f -s KILL plc_main lineplant 2>/dev/null
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  pidin -f an | grep -q -E "bin/(linesup|plc_main|lineplant|hmi-server)" || exit 0; sleep 0.2; done
echo "line processes still running"; exit 1'
ssh "${O[@]}" $T 'mkdir -p /data/plc/bin /data/plc/lib /data/plc/plugins /data/plc/programs /data/plc/run /data/plc/build /data/plc/config /data/plc/hmi; rm -rf /data/plc/.incoming; mkdir -p /data/plc/.incoming'
# Copy beside the live files, then rename into place: a rename works even while
# an old process still has the previous image mapped.
scp -q -r "${O[@]}" "$S"/bin "$S"/lib "$S"/plugins "$S"/programs $T:/data/plc/.incoming/
ssh "${O[@]}" $T 'cd /data/plc/.incoming && for d in bin lib plugins programs; do for f in $d/*; do mv -f $f /data/plc/$f; done; done; cd /data/plc && rm -rf .incoming'
if [ -d "$ROOT/config" ]; then scp -q "${O[@]}" "$ROOT"/config/* $T:/data/plc/config/; fi
if [ -d "$ROOT/hmi" ]; then scp -q -r "${O[@]}" "$ROOT"/hmi/. $T:/data/plc/hmi/; fi
echo "deployed $CPU build to $T:/data/plc"
