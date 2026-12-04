#!/bin/bash
# The close path against the supervisor's path, one kill each, in two lines:
#   close path on:  ...   lineplant's /dev/plc close handler (QNX_SAFE_ON_CLOSE=1)
#   close path off: ...   the supervisor, after waitpid (QNX_SAFE_ON_CLOSE=0)
#   qnx/close-path-ab.sh                 on the QEMU VM's simulated line
#   QNX_BOARD=pi qnx/close-path-ab.sh    on the Raspberry Pi 5 (plant = pi or bench, from the Pi's line.conf)
# On the simulated line each number is kill -9 to the safe latch (motor and gate
# values cleared; the simulated belt stops at the next 1 ms tick). On the Pi it is
# kill -9 to the pins being written: by the close handler itself when the close
# path is on, by the plant's next 1 ms tick when it is off (on the bench rig that
# tick also stops the simulated belt).
# Each run restarts the line with gate_time, presses Start if needed, then kills
# the runtime with bin/linekill. Afterwards the line is started again with the
# close path on (STOP=1: stopped instead). Everything else goes to stderr.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target ""
PORT=${HMI_PORT:-8080}
API="http://$QNX_TARGET_IP:$PORT/api"
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }
state() { curl -s --max-time 2 "$API/state"; }
wait_for() { for _ in $(seq 1 $(( $2 * 10 ))); do [ "$(state | jq -r "$1" 2>/dev/null)" = true ] && return 0; sleep 0.1; done; return 1; }

one() {  # one <0|1>: restart the line with QNX_SAFE_ON_CLOSE=<n>, kill the runtime, print linekill --brief
    QNX_SAFE_ON_CLOSE=$1 "$ROOT/qnx/line-up.sh" start gate_time >&2 || return 1
    wait_for '.plc.state == "RUNNING"' 15 || { echo "line did not come up" >&2; return 1; }
    [ "$(state | jq -r .supervisor.state)" = OK ] || curl -s --max-time 2 -X POST --data start "$API/command" >/dev/null
    wait_for '.supervisor.state == "OK" and .belt.running' 5 || { echo "line not running after Start" >&2; return 1; }
    sleep 1
    r 'bin/linekill --brief'
}
num() { sed -n "s/^$1 \([0-9.]*\) ms after the runtime was terminated.*/\1/p"; }

on=$(one 1) || exit 1
off=$(one 0) || exit 1
echo "$on" >&2; echo "$off" >&2
if [ "$QNX_BOARD" = pi ]; then
    a=$(echo "$on" | num 'pins written safe'); b=$(echo "$off" | num 'plant tick ran with motor off')
    what="pins written safe"; how_on=""; how_off=" (supervisor; pins at the next 1 ms tick)"
else
    a=$(echo "$on" | num 'outputs latched safe'); b=$(echo "$off" | num 'outputs latched safe')
    what="outputs latched safe"; how_on=""; how_off=" (supervisor)"
fi
echo "$off" | grep -q 'by the supervisor' || { echo "close path off, but not made safe by the supervisor: $off" >&2; exit 1; }
echo "$on" | grep -q "lineplant's /dev/plc close handler" || { echo "close path on, but not made safe by the close handler: $on" >&2; exit 1; }
[ -n "$a" ] && [ -n "$b" ] || { echo "no time in linekill's output" >&2; exit 1; }
printf 'close path on:  %s %.2f ms after the runtime was terminated%s\n' "$what" "$a" "$how_on"
printf 'close path off: %s %.2f ms after the runtime was terminated%s\n' "$what" "$b" "$how_off"
if [ -n "${STOP:-}" ]; then "$ROOT/qnx/line-up.sh" stop >&2; else QNX_SAFE_ON_CLOSE=1 "$ROOT/qnx/line-up.sh" start gate_time >&2; fi
