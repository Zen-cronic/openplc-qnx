#!/bin/bash
# The four demo beats, end to end, on the QEMU target with the simulated conveyor.
#   qnx/demo-sim.sh [target-ip]
#   NO_DEPLOY=1      skip the build and copy (use what is on the target)
#   BUILD_RUNG=1     rebuild gate_position through the Editor CLI in beat 2
#   SUPERVISOR=0     run plc_main without linesup (beats 3 and 4 are skipped)
#   MODBUS=1         also run OpenPLC's Modbus TCP server in the runtime (qnx/modbus.sh deploy first)
#   KEEP=1           leave the line running at the end (for the HMI)
#   QNX_SECPOL=1     on an image with a QNX security policy: start each process as its own security type
#                    and lineplant attaches /dev/plc with secpol_resmgr_attach (owner and mode from the policy)
#   QNX_IO_DEVCTL=0      the runtime swaps I/O through the shared block, not devctl on /dev/plc
#   QNX_SAFE_ON_CLOSE=0  lineplant leaves the outputs alone when the runtime's /dev/plc link closes
#                        (then only the supervisor makes them safe, after waitpid)
# Beats:
#   1. The Editor-drawn time-based rung (gate_time): the belt slows under load
#      and the gate fires early; the box is missed. The miss is measured by the encoder.
#   2. Program change in the same plc_main process to the encoder-position rung
#      (gate_position), with the outputs held so the belt keeps moving (checked
#      from outside by sampling the HMI backend through the swap); the next box
#      is diverted. Then three boxes placed 1.3 s apart, so two are between the
#      arrival beam and the gate at once: each is diverted on its own gate opening.
#   3. Kill the runtime: lineplant's /dev/plc close handler forces motor off and
#      gate closed (the supervisor is the second line, after waitpid).
#   4. The supervisor restarts the runtime; outputs stay safe until Start (still
#      stopped 1 s later); Start; the next box is diverted.
# Every check reads the HMI backend (/api/state); exit status 0 only if all beats pass.
set -euo pipefail
PORT=${HMI_PORT:-8080}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
IP=$QNX_TARGET_IP
O=("${SSH_OPTS[@]}")
API="http://$IP:$PORT/api"
T0=$(date +%s.%N)
FAIL=0

ts() { printf '[%s +%6.2fs] ' "$(date '+%H:%M:%S')" "$(echo "$(date +%s.%N) - $T0" | bc)"; }
say() { ts; echo "$*"; }
r() { ssh "${O[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }
state() { curl -s --max-time 2 "$API/state"; }
field() { state | jq -r "$1"; }
check() {  # check <label> <jq expression that must be true now>; a FAIL prints the state it read
    local doc; doc=$(state || true)
    if [ "$(jq -r "$2" <<<"$doc" 2>/dev/null)" = "true" ]; then say "  PASS  $1"
    else say "  FAIL  $1  ($(jq -c . <<<"$doc" 2>/dev/null || echo "no state: $doc"))"; FAIL=1; fi
}
# expect <label> <jq expression> <seconds>: for a state the line moves into
# (after a kill, a restart, a Start). Polls /api/state every 0.1 s until the
# expression is true; a FAIL after the time limit prints the last state read.
expect() {
    local doc end=$(( $(date +%s%N) + ${3:-5} * 1000000000 ))
    while :; do
        doc=$(state || true)
        [ "$(jq -r "$2" <<<"$doc" 2>/dev/null)" = "true" ] && { say "  PASS  $1"; return 0; }
        [ "$(date +%s%N)" -lt "$end" ] || break
        sleep 0.1
    done
    say "  FAIL  $1  (not seen in ${3:-5} s; last state: $(jq -c . <<<"$doc" 2>/dev/null || echo "none: $doc"))"; FAIL=1
}
# Place a box and wait until the plant has judged it; prints its result.
run_box() {
    local before id
    before=$(field '[.boxes[].id] | max // 0')
    curl -s --max-time 2 -X POST --data box "$API/command" >/dev/null
    id=$((before + 1))
    for _ in $(seq 1 100); do
        res=$(field ".boxes[] | select(.id == $id) | .result")
        [ -n "$res" ] && [ "$res" != pending ] && break
        sleep 0.1
    done
    echo "$id $res"
}
# Wait until a jq expression on /api/state is true (up to $2 seconds).
wait_for() {
    for _ in $(seq 1 $(( ${2:-5} * 10 ))); do [ "$(state | jq -r "$1")" = "true" ] && return 0; sleep 0.1; done
    return 1
}
# Place n boxes, $2 seconds apart, and wait until the plant has judged them all; prints the first and last id.
run_boxes() {
    local n=$1 gap=$2 first last
    first=$(( $(field '[.boxes[].id] | max // 0') + 1 )); last=$(( first + n - 1 ))
    for i in $(seq 1 "$n"); do
        curl -s --max-time 2 -X POST --data box "$API/command" >/dev/null
        if [ "$i" -lt "$n" ]; then sleep "$gap"; fi
    done
    wait_for "[.boxes[] | select(.id >= $first and .id <= $last and .result != \"pending\")] | length == $n" 20 || true
    echo "$first $last"
}
events_since() { state | jq -r --argjson t "$1" '.events[] | select(.t_ms > $t) | "        " + .text'; }

[ -n "${NO_DEPLOY:-}" ] || { say "build and deploy to $IP"; "$ROOT/qnx/deploy.sh" "$IP" | tail -1; }

say "start the line: lineplant, linesup (SUPERVISOR=${SUPERVISOR:-1}), plc_main with gate_time, hmi-server on $IP:$PORT"
SUP=${SUPERVISOR:-1}
TP=; TS=; TH=; RT=; HK=
# under the policy root's SIGTERM to hmi-server is refused (docs/evidence/secpol-2026-12-12.txt): SIGKILL it
if [ "${QNX_SECPOL:-0}" = 1 ]; then TP='QNX_SECPOL=1 on -T lineplant_t '; TS='on -T linesup_t '; TH='on -T hmi_server_t '; RT=plc_main_t; HK='slay -f -s KILL hmi-server 2>/dev/null; '; say "security types: lineplant_t, linesup_t, plc_main_t, hmi_server_t"; fi
DEVCTL=${QNX_IO_DEVCTL:-1}; SAFE_ON_CLOSE=${QNX_SAFE_ON_CLOSE:-1}
say "I/O through devctl on /dev/plc: QNX_IO_DEVCTL=$DEVCTL; outputs safe when the runtime's link closes: QNX_SAFE_ON_CLOSE=$SAFE_ON_CLOSE"
r "${HK}slay -f hmi-server linesup plc_main lineplant 2>/dev/null; sleep 0.5; rm -f /dev/shmem/openplc_line
printf 'conveyor,./plugins/libconveyor_plugin.so,1,1,./plugins/conveyor.json,\n' > plugins.conf; echo '{}' > plugins/conveyor.json
if [ '${MODBUS:-0}' = 1 ]; then sed 's/\"host\": \"[^\"]*\"/\"host\": \"$IP\"/' config/modbus_slave.json > run/modbus_slave.json
  printf 'modbus_slave,./core/src/drivers/plugins/python/modbus_slave/simple_modbus.py,1,0,./run/modbus_slave.json,./venvs/modbus_slave\n' >> plugins.conf; fi
export PYTHONHOME=/data/plc PYTHONDONTWRITEBYTECODE=1
rm -f build/libplc_*.so; cp programs/libplc_gate_time.so build/; rm -f plc_main.log plant.log sup.log hmi.log
export LD_LIBRARY_PATH=/data/plc/lib
export QNX_IO_DEVCTL=$DEVCTL QNX_SAFE_ON_CLOSE=$SAFE_ON_CLOSE QNX_RUNTIME_TYPE=$RT
($TP bin/lineplant -c config/line.conf > plant.log 2>&1 &); sleep 0.3
if [ $SUP = 1 ]; then ($TS bin/linesup -l plc_main.log -- bin/plc_main --print-logs > sup.log 2>&1 &)
else (bin/plc_main --print-logs > plc_main.log 2>&1 &); fi
($TH bin/hmi-server -b $IP -p $PORT -r hmi -u ${HMI_USER:-plchmi} > hmi.log 2>&1 &)"
wait_for '.plc.state == "RUNNING" and .belt.running' 10 || { say "line did not come up"; r "tail -20 plc_main.log"; exit 1; }
[ "$SUP" = 1 ] && check "the screen sees the supervisor (as plchmi): $(field .supervisor.last_event)" '.supervisor.last_event != "not supervised"'
say "line up: $(field '"PLC " + .plc.state + ", program " + .plc.program + ", belt " + (.belt.speed_mm_s|tostring) + " mm/s"')"
if [ "${QNX_SECPOL:-0}" = 1 ]; then
    AT=$(r "grep -m1 'with secpol_resmgr_attach' plant.log" 2>/dev/null || true)
    if echo "$AT" | grep -q 'from the security policy'; then say "  PASS  /dev/plc's owner and mode set by the policy: ${AT#lineplant: }"
    else say "  FAIL  /dev/plc's owner and mode not set by the policy: ${AT:-no secpol_resmgr_attach line in plant.log}"; FAIL=1; fi
fi
if [ "$DEVCTL" != 0 ]; then
    maps=$(r "p=\$(pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}'); pidin -p \$p mem | grep -c openplc_line" || true)
    owner=$(r "grep 'outputs owner' /dev/plc")
    if [ "$maps" = 0 ] && echo "$owner" | grep -q devctl; then say "  PASS  runtime does not map the line's shared block; $owner"
    else say "  FAIL  runtime maps the shared block ($maps) or owns no outputs ($owner)"; FAIL=1; fi
    # The runtime runs as runtime_user (line.conf), not root; /dev/plc is 0660 for its group.
    ids=$(r "p=\$(pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}'); pidin -p \$p -F '%U %W' | awk 'NR == 2 {print \$1, \$2}'; ls -l /dev/plc | awk '{print \$1, \$4}'" | tr '\n' ' ')
    read -r ruid reuid dmode dgrp <<< "$ids"
    if [ "$SUP" = 1 ] && [ "${ruid:-0}" != 0 ] && [ "${reuid:-0}" != 0 ] && [ "${dmode:-}" = crw-rw---- ]; then say "  PASS  runtime runs as uid $ruid (euid $reuid), not root; /dev/plc $dmode group $dgrp"
    elif [ "$SUP" = 1 ]; then say "  FAIL  runtime uid/euid ${ruid:-?}/${reuid:-?} or /dev/plc ${dmode:-?} ${dgrp:-?}"; FAIL=1; fi
fi

echo
say "BEAT 1  time-based rung (gate_time), belt slows to $(r "grep -E '^slow_speed' config/line.conf" | awk '{print $3}') mm/s under load"
curl -s --max-time 2 -X POST --data slowdown=1 "$API/command" >/dev/null
t=$(field .t_ms)
read -r id res < <(run_box)
events_since "$t"
check "box $id missed" "[.boxes[] | select(.id == $id) | .result] == [\"missed\"]"
say "  gate fired at $(field .gate.fired_at_mm) mm by the encoder; the gate is at $(curl -s "$API/config" | jq .sensor_to_gate_mm) mm"

echo
say "BEAT 2  program change to the encoder-position rung (gate_position), same process, outputs held"
pid1=$(r "pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}'")
t=$(field .t_ms)
# Sample the belt from outside every 50 ms through the swap.
SAMPLES=$(mktemp)
( end=$(( $(date +%s) + 6 )); while [ "$(date +%s)" -lt "$end" ]; do
    state | jq -r '"\(.plc.state) \(.belt.running)"' >> "$SAMPLES" 2>/dev/null; sleep 0.05; done ) &
SAMPLER=$!
sleep 0.3
if [ -n "${BUILD_RUNG:-}" ]; then "$ROOT/qnx/load-program.sh" gate_position "$IP" | while read -r l; do say "  $l"; done
else NO_BUILD=1 "$ROOT/qnx/load-program.sh" gate_position "$IP" | while read -r l; do say "  $l"; done; fi
wait $SAMPLER || true
pid2=$(r "pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}'")
check "same plc_main process ($pid1 -> $pid2)" "\"$pid1\" == \"$pid2\""
expect "program gate_position running" '.plc.program == "gate_position" and .plc.state == "RUNNING"' 5
n_all=$(wc -l < "$SAMPLES"); n_off=$(grep -c ' false$' "$SAMPLES" || true); n_stopped=$(grep -c -v '^RUNNING' "$SAMPLES" || true)
if [ "${HOLD:-1}" = 1 ]; then
    if [ "$n_off" = 0 ] && [ "$n_stopped" -gt 0 ]; then say "  PASS  belt kept moving: $n_all samples, $n_stopped with the PLC stopped for the swap, 0 with the belt off"
    else say "  FAIL  belt kept moving ($n_all samples, $n_stopped with the PLC stopped, $n_off with the belt off)"; FAIL=1; fi
else say "  (HOLD=0: $n_off of $n_all samples had the belt off during the swap)"; fi
rm -f "$SAMPLES"
read -r id res < <(run_box)
events_since "$t"
check "box $id diverted" "[.boxes[] | select(.id == $id) | .result] == [\"diverted\"]"
say "  three boxes 1.3 s apart: the second breaks the arrival beam before the first reaches the gate"
t=$(field .t_ms)
read -r b1 b3 < <(run_boxes 3 1.3)
events_since "$t"
check "boxes $b1 to $b3 diverted, each on its own gate opening" "[.boxes[] | select(.id >= $b1 and .id <= $b3) | select(.result == \"diverted\" and .fired_at_mm != null)] | length == 3"

if [ "$SUP" = 1 ]; then
    echo
    say "BEAT 3  kill the runtime"
    t=$(field .t_ms)
    KL=$(r "bin/linekill")
    echo "$KL" | while read -r l; do say "  $l"; done
    expect "outputs safe: motor off, gate closed" '(.belt.running | not) and .gate.cmd == "home"' 2
    if [ "$DEVCTL" != 0 ] && [ "$SAFE_ON_CLOSE" != 0 ]; then
        if echo "$KL" | grep -q 'by lineplant, /dev/plc close'; then
            say "  PASS  outputs made safe by the close path in $(echo "$KL" | sed -n 's/.*outputs safe \([0-9.]*\) ms later.*/\1/p') ms, before the supervisor saw the exit"
        else say "  FAIL  outputs not made safe by the close path"; FAIL=1; fi
    fi
    expect "supervisor SAFE_STATE, PLC FAULT" '.supervisor.state == "SAFE_STATE" and .plc.state == "FAULT"' 2
    events_since "$t"

    echo
    say "BEAT 4  restart"
    t=$(field .t_ms)
    # The supervisor restarts the runtime after restart_delay_ms (1.5 s). The
    # runtime reports RUNNING a few ms before the supervisor sees its first scan
    # and moves from RESTARTING to SAFE_STATE (held until Start), so wait for
    # the held state itself rather than sampling once.
    expect "runtime restarted, outputs held until Start" '.plc.state == "RUNNING" and (.belt.running | not) and .supervisor.state == "SAFE_STATE" and (.supervisor.last_event | test("until Start"))' 10
    events_since "$t"
    sleep 1
    check "belt still stopped 1 s later, waiting for Start" '(.belt.running | not) and .supervisor.state == "SAFE_STATE"'
    say "  Start"
    t=$(field .t_ms)
    curl -s --max-time 2 -X POST --data start "$API/command" >/dev/null
    expect "supervisor OK, belt running, restarts $(field .supervisor.restarts)" '.supervisor.state == "OK" and .belt.running' 3
    read -r id res < <(run_box)
    events_since "$t"
    check "box $id diverted after the restart" "[.boxes[] | select(.id == $id) | .result] == [\"diverted\"]"
fi

echo
[ -n "${KEEP:-}" ] || r "${HK:-}slay -f hmi-server linesup plc_main lineplant 2>/dev/null" || true
say "$("$ROOT/qnx/upstream-tests.sh")"
if [ $FAIL = 0 ]; then say "ALL BEATS PASS"; else say "SOME BEATS FAILED"; fi
[ -n "${KEEP:-}" ] && say "line left running; HMI at http://$IP:$PORT/"
exit $FAIL
