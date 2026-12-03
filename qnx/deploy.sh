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
ssh "${O[@]}" $T 'slay -f hmi-server linesup plc_main lineplant 2>/dev/null; sleep 0.5' || true
ssh "${O[@]}" $T 'mkdir -p /data/plc/bin /data/plc/lib /data/plc/plugins /data/plc/programs /data/plc/run /data/plc/build /data/plc/config /data/plc/hmi'
scp -q "${O[@]}" "$S"/bin/* $T:/data/plc/bin/
scp -q "${O[@]}" "$S"/lib/* $T:/data/plc/lib/
scp -q "${O[@]}" "$S"/plugins/* $T:/data/plc/plugins/
scp -q "${O[@]}" "$S"/programs/* $T:/data/plc/programs/
if [ -d "$ROOT/config" ]; then scp -q "${O[@]}" "$ROOT"/config/* $T:/data/plc/config/; fi
if [ -d "$ROOT/hmi" ]; then scp -q -r "${O[@]}" "$ROOT"/hmi/. $T:/data/plc/hmi/; fi
echo "deployed $CPU build to $T:/data/plc"
