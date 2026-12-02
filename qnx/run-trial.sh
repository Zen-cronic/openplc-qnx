#!/bin/bash
# Build the QNX port, copy it to the QEMU target and run the rung trial:
# rung_follow (lamp follows button), then STOP, swap in rung_inverted, START,
# all in the same plc_main process. Usage: qnx/run-trial.sh [target-ip]
# For I/O through the resource manager instead of files: start ./plcio_rm on the
# target, export QNXIO_IN=/dev/plc/in0 QNXIO_OUT=/dev/plc/out0 before plc_main,
# and write/read /dev/plc/in0 and /dev/plc/out0.
set -euo pipefail
IP=${1:-192.168.122.109}
O=(-o BatchMode=yes -o UserKnownHostsFile="$HOME/.ssh/known_hosts_qnxvm")
T=root@$IP
cd "$(dirname "$0")"
source ~/qnx800/qnxsdp-env.sh >/dev/null
make -j8 all tools plugin
make program PROGRAM=rung_follow
make program PROGRAM=rung_inverted
B=build-qnx
ssh "${O[@]}" $T 'mkdir -p /data/plc/lib /data/plc/build /data/plc/run /data/plc/plugins /data/plc/programs'
scp -q "${O[@]}" "$QNX_TARGET/x86_64/usr/lib/libc++.so.2" "$QNX_TARGET/x86_64/usr/lib/libpython3.13.so.1.0" $T:/data/plc/lib/
scp -q "${O[@]}" $B/plc_main $B/plcctl $B/plcio_rm $T:/data/plc/
scp -q "${O[@]}" $B/libplc_rung_follow.so $B/libplc_rung_inverted.so $T:/data/plc/programs/
scp -q "${O[@]}" $B/libqnxio_plugin.so $T:/data/plc/plugins/
ssh "${O[@]}" $T 'cd /data/plc
printf "qnxio,./plugins/libqnxio_plugin.so,1,1,./plugins/qnxio.json,\n" > plugins.conf; echo "{}" > plugins/qnxio.json
slay -s SIGINT plc_main 2>/dev/null; sleep 1
rm -f build/libplc_*; cp programs/libplc_rung_follow.so build/; echo 0 > run/in0
export LD_LIBRARY_PATH=/data/plc/lib
(./plc_main --print-logs > trial.log 2>&1 &); sleep 2
step() { echo $1 > run/in0; sleep 0.5; echo "in0=$1 -> out0=$(cat run/out0)"; }
echo "== program 1: rung_follow  --| %IX0.0 |--( %QX0.0 )--"; ./plcctl STATUS
step 1; step 0; step 1; step 0
echo "== STOP, swap build/ to rung_inverted, START (same plc_main process)"
./plcctl STOP; sleep 1; ./plcctl STATUS
rm build/libplc_rung_follow.so; cp programs/libplc_rung_inverted.so build/
./plcctl START; sleep 1; ./plcctl STATUS
echo "== program 2: rung_inverted  --|/ %IX0.0 |--( %QX0.0 )--"
step 0; step 1; step 0
slay -s SIGINT plc_main; sleep 1
grep -v "Log socket" trial.log | grep -E "QNXIO\] scan|PLC State|ERROR"'
