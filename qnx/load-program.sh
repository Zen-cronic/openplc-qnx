#!/bin/bash
# One command: build a drawn rung for QNX and load it into the running plc_main
# (STOP, swap the program module, START), same process.
#
# While the runtime is stopped for the swap, lineplant holds the outputs at
# their last values (echo hold=<ms> > /dev/plc), so the belt keeps moving. The
# new program's first scan takes the outputs over. If the swap fails or takes
# longer than HOLD_MS, the outputs go safe (motor off, gate closed).
#
#   qnx/load-program.sh <name> [target-ip]
#   NO_BUILD=1   use the already built module
#   HOLD=0       don't hold the outputs (OpenPLC's own STOP: every output to 0)
#   HOLD_MS=3000 the longest the outputs may be held
set -euo pipefail
NAME=${1:?usage: load-program.sh <program> [target-ip]}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${2:-}"
HOLD=${HOLD:-1}
HOLD_MS=${HOLD_MS:-3000}
[ -n "${NO_BUILD:-}" ] || "$ROOT/qnx/build-program.sh" "$NAME" >/dev/null
CPU=${CPU:-x86_64}
case $CPU in x86_64) VARIANT=nto-x86_64-o ;; aarch64le) VARIANT=nto-aarch64-le ;; *) echo "CPU?"; exit 2 ;; esac
SO="$ROOT/qnx/$VARIANT/build/programs/libplc_$NAME.so"
test -f "$SO" || { echo "no built module $SO: run qnx/build-program.sh $NAME"; exit 1; }
scp -q "${SSH_OPTS[@]}" "$SO" "$T:$QNX_TARGET_DIR/programs/"
ssh "${SSH_OPTS[@]}" "$T" "N=$NAME HOLD=$HOLD HOLD_MS=$HOLD_MS; cd $QNX_TARGET_DIR"'
pid=$(pidin -f an | awk "/bin\/plc_main/ {print \$1; exit}")
[ -n "$pid" ] || { echo "plc_main is not running"; exit 1; }
wait_status() { i=0; while [ $i -lt 250 ]; do
  [ "$(bin/plcctl STATUS 2>/dev/null)" = "STATUS:$1" ] && return 0; sleep 0.02; i=$((i + 1)); done; return 1; }
if [ "$HOLD" = 1 ]; then echo "hold=$HOLD_MS" > /dev/plc || { echo "the line would not hold the outputs"; exit 1; }; fi
r=$(bin/plcctl STOP 2>&1); case "$r" in STOP:OK*) ;; *) echo "STOP refused: $r"; echo hold=0 > /dev/plc; exit 1;; esac
wait_status STOPPED || { echo "runtime did not stop"; exit 1; }
rm -f build/libplc_*.so; cp programs/libplc_$N.so build/
r=$(bin/plcctl START 2>&1); case "$r" in START:OK*) ;; *) echo "START refused: $r"; exit 1;; esac
wait_status RUNNING || { echo "runtime did not reach RUNNING: $(bin/plcctl STATUS 2>&1)"; exit 1; }
pid2=$(pidin -f an | awk "/bin\/plc_main/ {print \$1; exit}")
same=$([ "$pid" = "$pid2" ] && echo "same process" || echo "NEW PROCESS")
echo "Program $N is running ($same, plc_main pid $pid2)."
if [ "$HOLD" = 1 ]; then
  i=0; while grep -q "^program change  in progress" /dev/plc && [ $i -lt 150 ]; do sleep 0.02; i=$((i + 1)); done
  grep "^program change" /dev/plc | sed "s/^program change  last: /Program change: /"
fi'
