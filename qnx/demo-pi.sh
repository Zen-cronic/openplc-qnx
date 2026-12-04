#!/bin/bash
# The four demo beats on the Raspberry Pi 5 and the real belt, for film day.
# The same beats and pass criteria as qnx/demo-sim.sh, but the boxes are real:
# the Pi refuses `box`, so the script asks you to put each one on the belt and
# waits for the arrival beam to see it.
#
#   QNX_BOARD=pi qnx/demo-pi.sh
#   KEEP=1       leave the line running at the end (default: stop it, pins safe)
#   BOX_WAIT=60  seconds to wait for each box you place
#   DRY=1        rehearse against the QEMU VM's simulated line (QNX_BOARD=vm): the
#                script places the boxes itself with `box`, as demo-sim does
#   HAND=1       with DRY=1, still ask for each box (place it from the operator
#                screen's box button or `curl -X POST --data box .../api/command`)
#
# Needs the line deployed: QNX_BOARD=pi qnx/deploy.sh (and qnx/calibrate.sh, so the
# rungs carry the belt's real numbers). The script starts the line with gate_time.
#
# Beats, each checked from outside through the HMI backend (/api/state, and the
# /api/events stream during the program change and the kill):
#   1. gate_time with the slowdown on: the gate opens early and the box is missed.
#   2. Program change to gate_position in the same plc_main process; the belt
#      keeps moving through the swap; the next box is diverted.
#   3. linekill: the runtime is killed with kill -9 and lineplant's close path
#      makes the outputs safe (timed; on the Pi also when the pins were written).
#   4. The supervisor restarts the runtime and holds the outputs until Start;
#      after Start the next box is diverted.
# Every beat prints PASS or FAIL with its numbers; exit status 0 only if all pass.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export QNX_BOARD=${QNX_BOARD:-pi}
source "$ROOT/qnx/env.sh"
if [ "$QNX_BOARD" = vm ] && [ "${DRY:-0}" != 1 ]; then
    echo "demo-pi.sh is for the Pi (QNX_BOARD=pi). On the VM use qnx/demo-sim.sh, or DRY=1 to rehearse this script there." >&2
    exit 2
fi
if [ "$QNX_BOARD" = pi ] && [ "${DRY:-0}" = 1 ]; then
    echo "DRY=1 rehearses on the VM's simulated line: use it with QNX_BOARD=vm." >&2
    exit 2
fi
qnx_target ""
PORT=${HMI_PORT:-8080}
API="http://$QNX_TARGET_IP:$PORT/api"
BOX_WAIT=${BOX_WAIT:-60}
T0=$(date +%s.%N)
FAIL=0
SSE=$(mktemp)
trap 'rm -f "$SSE"' EXIT

ts() { printf '[%s +%6.2fs] ' "$(date '+%H:%M:%S')" "$(echo "$(date +%s.%N) - $T0" | bc)"; }
say() { ts; echo "$*"; }
pass() { say "  PASS  $*"; }
fail() { say "  FAIL  $*"; FAIL=1; }
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }
state() { curl -s --max-time 2 "$API/state"; }
field() { state | jq -r "$1"; }
cmd() { curl -s --max-time 2 -X POST --data "$1" "$API/command" >/dev/null; }
check() {  # check <label> <jq expression on /api/state that must be true now>; a FAIL prints the state it read
    local doc; doc=$(state)
    if [ "$(jq -r "$2" <<<"$doc" 2>/dev/null)" = "true" ]; then pass "$1"
    else fail "$1  ($(jq -c . <<<"$doc" 2>/dev/null || echo "no state: $doc"))"; fi
}
# expect <label> <jq expression> <seconds>: for a state the line moves into
# (after a restart, a Start). Polls /api/state every 0.1 s until the expression
# is true; a FAIL after the time limit prints the last state read.
expect() {
    local doc end=$(( $(date +%s%N) + ${3:-5} * 1000000000 ))
    while :; do
        doc=$(state)
        [ "$(jq -r "$2" <<<"$doc" 2>/dev/null)" = "true" ] && { pass "$1"; return 0; }
        [ "$(date +%s%N)" -lt "$end" ] || break
        sleep 0.1
    done
    fail "$1  (not seen in ${3:-5} s; last state: $(jq -c . <<<"$doc" 2>/dev/null || echo "none: $doc"))"
}
wait_for() {  # wait_for <jq expression> <seconds>
    for _ in $(seq 1 $(( ${2:-5} * 10 ))); do [ "$(state | jq -r "$1")" = "true" ] && return 0; sleep 0.1; done
    return 1
}
events_since() { state | jq -r --argjson t "$1" '.events[] | select(.t_ms > $t) | "        " + .text'; }
# Record the /api/events stream for <seconds> in the background: one state
# document per line. The caller waits for $SSE_PID.
sse_record() {
    : > "$SSE"
    ( curl -sN --max-time "$1" "$API/events" 2>/dev/null | sed -un 's/^data: //p' > "$SSE" ) &
    SSE_PID=$!
}
pid_plc() { r "pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}'"; }

# Put one box on the belt (by hand on the Pi) and wait until the plant has
# judged it. Prints "<id> <result>", or "0 none" if no box came.
box() {
    local before id res=""
    before=$(field '[.boxes[].id] | max // 0')
    if [ "$PLANT_IS" = sim ] && [ "${HAND:-0}" != 1 ]; then
        cmd box
        say "  box placed with \`box\` (simulated line)" >&2
    else
        say "  >> Put a box on the belt, upstream of the arrival beam, now. Waiting up to ${BOX_WAIT} s." >&2
        if ! wait_for "([.boxes[].id] | max // 0) > $before" "$BOX_WAIT"; then echo "0 none"; return; fi
        say "  box seen by the arrival beam" >&2
    fi
    id=$((before + 1))
    for _ in $(seq 1 300); do
        res=$(field ".boxes[] | select(.id == $id) | .result")
        [ -n "$res" ] && [ "$res" != pending ] && break
        sleep 0.1
    done
    echo "$id ${res:-none}"
}
gate_mm() { curl -s --max-time 2 "$API/config" | jq -r .sensor_to_gate_mm; }
box_line() {  # the numbers for one box
    state | jq -r --argjson id "$1" --argjson g "$(gate_mm)" '.boxes[] | select(.id == $id) |
      "box \(.id): \(.result), gate opened at \(.fired_at_mm // "n/a") mm" +
      (if .fired_at_mm then ", \((.fired_at_mm - $g) * 10 | round / 10) mm from the gate at \($g) mm" else "" end) +
      " (program \(.program))"'
}

# Preflight
say "demo-pi on $T (QNX_BOARD=$QNX_BOARD${DRY:+, DRY=1 rehearsal})"
[ "$QNX_BOARD" = pi ] && qnx_root
r "test -x bin/lineplant && test -f programs/libplc_gate_time.so && test -f programs/libplc_gate_position.so" ||
    { say "the line is not deployed on $T: run QNX_BOARD=$QNX_BOARD qnx/deploy.sh"; exit 1; }
say "start the line with gate_time"
"$ROOT/qnx/line-up.sh" start gate_time | while read -r l; do say "  $l"; done
wait_for '.plc.state == "RUNNING"' 15 || { say "the line did not come up"; r "tail -20 plc_main.log"; exit 1; }
PLANT_IS=$(curl -s --max-time 2 "$API/config" | jq -r .plant)
if [ "$QNX_BOARD" = pi ] && [ "$PLANT_IS" != pi ]; then
    say "the Pi's line runs plant = $PLANT_IS, not pi: deploy with QNX_BOARD=pi qnx/deploy.sh"; exit 1
fi
if [ "$PLANT_IS" = pi ]; then say "plant: Raspberry Pi 5, real belt (HW)"; LABEL=HW
else say "plant: $PLANT_IS (simulated line, QEMU: a rehearsal of this script, not HW)"; LABEL=Sim; fi
[ "$(field .supervisor.state)" = OK ] || { cmd start; wait_for '.supervisor.state == "OK"' 3; }
wait_for '.belt.running' 5 || fail "belt not running after start ($(state | jq -c '{plc, supervisor, belt}'))"
say "line up: $(field '"PLC " + .plc.state + ", program " + .plc.program + ", belt " + (.belt.speed_mm_s|tostring) + " mm/s"')"

echo
say "BEAT 1  time-based rung (gate_time), slowdown on"
cmd slowdown=1
t=$(field .t_ms)
read -r id res < <(box)
events_since "$t"
if [ "$id" = 0 ]; then fail "box missed by the timer rung  (no box reached the arrival beam in ${BOX_WAIT} s)"
elif [ "$res" = missed ]; then pass "$(box_line "$id")"
else fail "expected missed: $(box_line "$id")"; fi

echo
say "BEAT 2  program change to the encoder rung (gate_position), same process, outputs held"
pid1=$(pid_plc)
t=$(field .t_ms)
sse_record 4
sleep 0.5
NO_BUILD=1 "$ROOT/qnx/load-program.sh" gate_position | while read -r l; do say "  $l"; done
wait "$SSE_PID" 2>/dev/null
pid2=$(pid_plc)
if [ -n "$pid1" ] && [ "$pid1" = "$pid2" ]; then pass "same plc_main process ($pid1 -> $pid2)"; else fail "same plc_main process ($pid1 -> $pid2)"; fi
expect "program gate_position running" '.plc.program == "gate_position" and .plc.state == "RUNNING"' 5
n_all=$(wc -l < "$SSE")
n_stop=$(jq -rR 'fromjson? | select(.plc.state != "RUNNING") | 1' "$SSE" | wc -l)
n_off=$(jq -rR 'fromjson? | select(.belt.running | not) | 1' "$SSE" | wc -l)
paused=$(r "sed -n 's/^program change *last: scan paused \([0-9]*\) ms.*/\1/p' /dev/plc")
if [ "$n_all" -gt 0 ] && [ "$n_stop" -gt 0 ] && [ "$n_off" = 0 ]; then
    pass "belt kept moving: $n_all /api/events frames, $n_stop with the PLC stopped for the swap, 0 with the belt off; scan paused ${paused:-?} ms"
else fail "belt kept moving  ($n_all /api/events frames, $n_stop with the PLC stopped, $n_off with the belt off)"; fi
t=$(field .t_ms)
read -r id res < <(box)
events_since "$t"
if [ "$id" = 0 ]; then fail "box diverted by the encoder rung  (no box reached the arrival beam in ${BOX_WAIT} s)"
elif [ "$res" = diverted ]; then pass "$(box_line "$id")"
else fail "expected diverted: $(box_line "$id")"; fi

echo
say "BEAT 3  kill the runtime (linekill, kill -9)"
tk=$(field .t_ms)
sse_record 2
sleep 0.5
KL=$(r "bin/linekill")
wait "$SSE_PID" 2>/dev/null
echo "$KL" | while read -r l; do say "  $l"; done
events_since "$tk"
t=$(field .t_ms)
ms=$(echo "$KL" | sed -n 's/.*outputs safe \([0-9.]*\) ms later.*/\1/p')
if echo "$KL" | grep -q 'by lineplant, /dev/plc close'; then
    pass "outputs made safe by the close path in $ms ms after kill -9, before the supervisor saw the exit"
else fail "outputs not made safe by the close path  ($KL)"; fi
if jq -R -e 'fromjson? | select((.belt.running | not) and .gate.cmd == "home" and .supervisor.state == "SAFE_STATE" and .plc.state == "FAULT")' "$SSE" >/dev/null 2>&1; then
    pass "/api/events showed motor off, gate home, supervisor SAFE_STATE, PLC FAULT"
else fail "/api/events never showed motor off, gate home, SAFE_STATE and FAULT together ($(wc -l < "$SSE") frames)"; fi
if [ "$PLANT_IS" = pi ]; then
    pins=$(echo "$KL" | sed -n 's/^pins written safe \([0-9.]*\) ms after the kill (rpi_gpio accepted every write)$/\1/p')
    if [ -n "$pins" ]; then pass "pins written safe by lineplant $pins ms after the kill, every rpi_gpio write accepted"
    else fail "pins written safe  ($(echo "$KL" | grep -i pins || echo 'no pins line'))"; fi
fi

echo
say "BEAT 4  restart, held until Start"
# The runtime reports RUNNING a few ms before the supervisor sees its first scan
# and moves from RESTARTING to SAFE_STATE (held until Start): wait for the held
# state itself rather than sampling once.
expect "runtime restarted, outputs held until Start" '.plc.state == "RUNNING" and (.belt.running | not) and .supervisor.state == "SAFE_STATE"' 10
events_since "$t"
restart_ms=$(state | jq -r --argjson t "$tk" '[.events[] | select(.t_ms > $t)] as $e |
  ([$e[] | select(.text | test("link to /dev/plc closed|Runtime stopped")) | .t_ms] | min) as $k |
  ([$e[] | select(.text | test("^Runtime restarted")) | .t_ms] | min) as $r |
  if $k and $r then $r - $k else "?" end')
say "  restarted ${restart_ms} ms after the kill (restart_delay_ms = $(r "sed -n 's/^restart_delay_ms *= *\([0-9]*\).*/\1/p' config/line.conf"))"
sleep 1
check "belt still stopped 1 s later, waiting for Start" '(.belt.running | not) and .supervisor.state == "SAFE_STATE"'
if [ "$PLANT_IS" = sim ] && [ "${HAND:-0}" != 1 ]; then
    say "  Start (sent by the script on the simulated line)"
    cmd start
else
    say "  >> Press Start on the operator screen, http://$QNX_TARGET_IP:$PORT/ (or Enter here to send it). Waiting up to ${BOX_WAIT} s."
    for _ in $(seq 1 $(( BOX_WAIT * 5 ))); do
        [ "$(field .supervisor.state)" = OK ] && break
        if [ -t 0 ]; then read -r -t 0.2 && { cmd start; say "  Start sent from here"; }; else sleep 0.2; fi
    done
fi
expect "Start: supervisor OK, belt running, restarts $(field .supervisor.restarts)" '.supervisor.state == "OK" and .belt.running' 3
t=$(field .t_ms)
read -r id res < <(box)
events_since "$t"
if [ "$id" = 0 ]; then fail "box diverted after the restart  (no box reached the arrival beam in ${BOX_WAIT} s)"
elif [ "$res" = diverted ]; then pass "after the restart: $(box_line "$id")"
else fail "expected diverted after the restart: $(box_line "$id")"; fi

echo
cmd slowdown=0
if [ -n "${KEEP:-}" ]; then say "line left running; operator screen at http://$QNX_TARGET_IP:$PORT/"
else "$ROOT/qnx/line-up.sh" stop | while read -r l; do say "$l"; done; fi
say "numbers above are $LABEL: $([ $LABEL = HW ] && echo 'Raspberry Pi 5 and the real belt' || echo 'simulated line on the QEMU VM')"
if [ $FAIL = 0 ]; then say "ALL BEATS PASS"; else say "SOME BEATS FAILED"; fi
exit $FAIL
