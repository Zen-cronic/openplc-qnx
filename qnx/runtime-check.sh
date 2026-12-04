#!/bin/bash
# Check the bare runtime on the QEMU target, without the line: plc_main boots and loads
# program 1 (RUNNING), then STOP, START, STOP, swap to program 2, START, all
# in the same plc_main process. I/O goes through files and the qnxio plugin.
#   qnx/runtime-check.sh [target-ip]
# The first version's /dev/plc/in0 and out0 resource manager (qnx/tools/plcio_rm.c) is
# no longer built by default, so /dev/plc has one owner (lineplant). Build it
# with `make -C qnx WITH_PLCIO_RM=1`, start bin/plcio_rm on the target, and
# export QNXIO_IN=/dev/plc/in0 QNXIO_OUT=/dev/plc/out0 before plc_main.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
# Editor-generated programs by default; P1=rung_follow P2=rung_inverted for the hand-written pair.
P1=${P1:-editor_follow}
P2=${P2:-editor_inverted}
"$ROOT/qnx/deploy.sh" "$QNX_TARGET_IP"
ssh "${SSH_OPTS[@]}" "$T" "P1=$P1 P2=$P2"' && cd /data/plc
printf "qnxio,./plugins/libqnxio_plugin.so,1,1,./plugins/qnxio.json,\n" > plugins.conf; echo "{}" > plugins/qnxio.json
slay -s SIGINT plc_main 2>/dev/null; sleep 1
rm -f build/libplc_*; cp programs/libplc_$P1.so build/; echo 0 > run/in0
export LD_LIBRARY_PATH=/data/plc/lib
(bin/plc_main --print-logs > runtime-check.log 2>&1 &); sleep 2
step() { echo $1 > run/in0; sleep 0.5; echo "in0=$1 -> out0=$(cat run/out0)"; }
echo "== boot: $P1 loaded  --| %IX0.0 |--( %QX0.0 )--"; bin/plcctl STATUS
step 1; step 0
echo "== STOP, START (same program, same process)"
bin/plcctl STOP; sleep 1; bin/plcctl STATUS; bin/plcctl START; sleep 1; bin/plcctl STATUS
step 1; step 0
echo "== STOP, swap build/ to $P2, START (same plc_main process)"
bin/plcctl STOP; sleep 1; bin/plcctl STATUS
rm build/libplc_$P1.so; cp programs/libplc_$P2.so build/
bin/plcctl START; sleep 1; bin/plcctl STATUS
echo "== program 2: $P2  --|/ %IX0.0 |--( %QX0.0 )--"
step 0; step 1; step 0
echo "== plc_main pid: $(pidin -f an | grep plc_main | head -1)"
slay -s SIGINT plc_main; sleep 1
grep -v "Log socket" runtime-check.log | grep -E "QNXIO\] scan|PLC State|ERROR|transition" | head -40'
