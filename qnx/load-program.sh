#!/bin/bash
# One command: build a drawn rung for QNX and load it into the running plc_main
# with an online change (STOP, swap the program module, START), same process.
#   qnx/load-program.sh <name> [target-ip]
#   NO_BUILD=1 qnx/load-program.sh <name>   use the already built module
set -euo pipefail
NAME=${1:?usage: load-program.sh <program> [target-ip]}
IP=${2:-${QNX_TARGET_IP:-192.168.122.118}}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
O=(-o BatchMode=yes -o UserKnownHostsFile="$HOME/.ssh/known_hosts_qnxvm")
[ -n "${NO_BUILD:-}" ] || "$ROOT/qnx/build-program.sh" "$NAME" >/dev/null
SO="$ROOT/qnx/nto-x86_64-o/build/programs/libplc_$NAME.so"
test -f "$SO"
scp -q "${O[@]}" "$SO" root@$IP:/data/plc/programs/
ssh "${O[@]}" root@$IP "N=$NAME"' && cd /data/plc
pid=$(pidin -f an | awk "/bin\/plc_main/ {print \$1; exit}")
[ -n "$pid" ] || { echo "plc_main is not running"; exit 1; }
wait_status() { for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25; do
  [ "$(bin/plcctl STATUS 2>/dev/null)" = "STATUS:$1" ] && return 0; sleep 0.2; done; return 1; }
r=$(bin/plcctl STOP 2>&1); case "$r" in STOP:OK*) ;; *) echo "STOP refused: $r"; exit 1;; esac
wait_status STOPPED || { echo "runtime did not stop"; exit 1; }
rm -f build/libplc_*.so; cp programs/libplc_$N.so build/
r=$(bin/plcctl START 2>&1); case "$r" in START:OK*) ;; *) echo "START refused: $r"; exit 1;; esac
wait_status RUNNING || { echo "runtime did not reach RUNNING: $(bin/plcctl STATUS 2>&1)"; exit 1; }
pid2=$(pidin -f an | awk "/bin\/plc_main/ {print \$1; exit}")
same=$([ "$pid" = "$pid2" ] && echo "same process" || echo "NEW PROCESS")
echo "Program $N is running ($same, plc_main pid $pid2)."'
