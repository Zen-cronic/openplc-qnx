#!/bin/bash
# The four demo beats on the Raspberry Pi 5 and the real belt, for film day.
# The same beats and pass criteria as qnx/demo-sim.sh, but the boxes are real:
# the Pi refuses `box`, so the script asks you to put each one on the belt and
# waits for the arrival beam to see it.
#
#   QNX_BOARD=pi qnx/demo-pi.sh               the physical belt (plant = pi)
#   QNX_BOARD=pi PLANT=bench qnx/demo-pi.sh   the bench rig (plant = bench): the belt is
#                simulated on the Pi; for each box you pass a hand through the real
#                arrival beam (or press Enter to send `box`). On the termination beat it
#                reports the latch time and when the motor light and servo pins were written
#   GATE_KILL=1  (bench) terminate the runtime while the gate is out, so the servo has to
#                swing home: beat 3 asks for one more hand pass and kills during that box's
#                gate, once it has been out 120 ms (linekill -g; GATE_DWELL_MS=<ms> sets
#                linekill -G). The box is then cleared from the belt
#   BOX=cmd      (bench) always place boxes with `box`, never wait for a hand
#   KEEP=1       leave the line running at the end (default: stop it, pins safe)
#   BOX_WAIT=60  seconds to wait for each box you place
#   DRY=1        rehearse against the QEMU VM's simulated line (QNX_BOARD=vm): the
#                script places the boxes itself with `box`, as demo-sim does
#   HAND=1       with DRY=1, still ask for each box (place it from the operator
#                screen's box button or `curl -X POST --data box .../api/command`)
#   DRY=1 PLANT=bench   rehearse the bench rig on the VM: the script builds lineplant and
#                linekill with the Pi backend for x86_64 and starts fake_rpi_gpio, a
#                stand-in for QNX's rpi_gpio (qnx/tools/fake_rpi_gpio.c), then breaks the
#                stand-in's arrival beam for each box and checks a gate-beam break is only
#                logged. Not hardware and not QNX's rpi_gpio: it runs our side of the
#                messages and the bench logic. QNX_BOARD=vm is implied by DRY=1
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
if [ "${DRY:-0}" = 1 ]; then export QNX_BOARD=${QNX_BOARD:-vm}; else export QNX_BOARD=${QNX_BOARD:-pi}; fi
# PLANT=bench on the VM is only for this script's rehearsal; keep env.sh's VM default
# (sim, for deploy and line-up) and remember the plant asked for here.
WANT_PLANT=${PLANT:-}
[ "$QNX_BOARD" = vm ] && unset PLANT
source "$ROOT/qnx/env.sh"
if [ "$QNX_BOARD" = vm ] && [ "${DRY:-0}" != 1 ]; then
    echo "demo-pi.sh is for the Pi (QNX_BOARD=pi). On the VM use qnx/demo-sim.sh, or DRY=1 to rehearse this script there." >&2
    exit 2
fi
if [ "$QNX_BOARD" = pi ] && [ "${DRY:-0}" = 1 ]; then
    echo "DRY=1 rehearses on the VM's simulated line: use it with QNX_BOARD=vm." >&2
    exit 2
fi
[ "$QNX_BOARD" = pi ] && WANT_PLANT=$PLANT
case ${WANT_PLANT:-sim} in sim|pi|bench) ;; *) echo "PLANT=$WANT_PLANT: pi or bench (or DRY=1 PLANT=bench)" >&2; exit 2 ;; esac
FAKE=0; [ "$QNX_BOARD" = vm ] && [ "$WANT_PLANT" = bench ] && FAKE=1
qnx_target ""
PORT=${HMI_PORT:-8080}
CONF=$ROOT/config/line.conf
get() { sed -n "s/^$1 *= *\([^ #]*\).*/\1/p" "$CONF" | head -1; }
ARR=$(get pin_arrival); GB=$(get pin_gate_beam); BLK=$(get beam_blocked_level); CLR=$((1 - BLK))
LK=bin/linekill
API="http://$QNX_TARGET_IP:$PORT/api"
BOX_WAIT=${BOX_WAIT:-60}
T0=$(date +%s.%N)
FAIL=0
SSE=$(mktemp)
trap 'rm -f "$SSE" "$SSE.onebox"; [ $FAKE = 1 ] && r "slay -f fake_rpi_gpio" >/dev/null 2>&1' EXIT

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

# DRY=1 PLANT=bench: a hand pass through the stand-in GPIO's beam: blocked for 150 ms
fake_pass() { r "echo $1=$BLK > /dev/gpio/fake; sleep 0.15; echo $1=$CLR > /dev/gpio/fake"; }
spawned() { field .real_beams.arrival_breaks; }

# Put one box on the belt (by hand on the Pi) and wait until the plant has
# judged it. Prints "<id> <result>", or "0 none" if no box came.
box() {
    local before id res="" s0
    before=$(field '[.boxes[].id] | max // 0')
    if [ "$PLANT_IS" = sim ] && [ "${HAND:-0}" != 1 ]; then
        cmd box
        say "  box placed with \`box\` (simulated line)" >&2
    elif [ "$PLANT_IS" = bench ] && { [ "${BOX:-}" = cmd ] || { [ $FAKE = 1 ] && [ "${HAND:-0}" = 1 ]; }; }; then
        cmd box
        say "  box placed with \`box\` (bench rig, simulated belt)" >&2
    elif [ "$PLANT_IS" = bench ] && [ $FAKE = 1 ]; then
        s0=$(spawned)
        fake_pass "$ARR"
        wait_for "([.boxes[].id] | max // 0) > $before" 3 || { echo "0 none"; return; }
        sleep 0.4
        if [ "$(spawned)" = $((s0 + 1)) ] && [ "$(field '[.boxes[].id] | max // 0')" = $((before + 1)) ]; then
            say "  stand-in arrival beam broken once: exactly one box started ($s0 -> $(spawned) hand passes)" >&2
        else say "  FAIL  one pass, one box: $s0 -> $(spawned) passes, boxes $before -> $(field '[.boxes[].id] | max // 0')" >&2; : > "$SSE.onebox"; fi
    elif [ "$PLANT_IS" = bench ]; then
        say "  >> Pass a hand through the arrival beam once now (or press Enter to send \`box\`). Waiting up to ${BOX_WAIT} s." >&2
        local found=0
        for _ in $(seq 1 $(( BOX_WAIT * 5 ))); do
            [ "$(field '([.boxes[].id] | max // 0)')" -gt "$before" ] && { found=1; break; }
            if [ -t 0 ]; then read -r -t 0.2 && { cmd box; say "  box sent with \`box\`" >&2; }; else sleep 0.2; fi
        done
        [ $found = 1 ] || { echo "0 none"; return; }
        say "  box started ($(spawned) by the real arrival beam so far)" >&2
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
say "demo-pi on $T (QNX_BOARD=$QNX_BOARD${WANT_PLANT:+, PLANT=$WANT_PLANT}${DRY:+, DRY=1 rehearsal})"
[ "$QNX_BOARD" = pi ] && qnx_root
r "test -x bin/lineplant && test -f programs/libplc_gate_time.so && test -f programs/libplc_gate_position.so" ||
    { say "the line is not deployed on $T: run QNX_BOARD=$QNX_BOARD${WANT_PLANT:+ PLANT=$WANT_PLANT} qnx/deploy.sh"; exit 1; }
if [ $FAKE = 1 ]; then
    say "bench rehearsal: build lineplant and linekill with the Pi backend for x86_64, and the stand-in GPIO"
    qnx_sdp
    make -s -C "$ROOT/qnx/nto-x86_64-o" benchtest > "$ROOT/build/make-benchtest.log" 2>&1 || { tail -20 "$ROOT/build/make-benchtest.log"; exit 1; }
    # Stop what runs from benchtest/ first, then copy beside the files and rename into
    # place: QNX will not overwrite a binary that is still loaded (as in qnx/deploy.sh).
    "$ROOT/qnx/line-up.sh" stop >/dev/null
    r "slay -f fake_rpi_gpio 2>/dev/null; rm -rf benchtest/.incoming; mkdir -p benchtest/.incoming" &&
        scp -q "${SSH_OPTS[@]}" "$ROOT"/qnx/nto-x86_64-o/build/benchtest/* "$T:$QNX_TARGET_DIR/benchtest/.incoming/" &&
        r "cd benchtest/.incoming && for f in *; do mv -f \$f ../\$f; done; cd .. && rm -rf .incoming" || exit 1
    r "(benchtest/fake_rpi_gpio > fakegpio.log 2>&1 &); sleep 0.3; test -e /dev/gpio/msg" ||
        { say "fake_rpi_gpio did not start"; r "cat fakegpio.log"; exit 1; }
    say "  $(r "cat fakegpio.log")"
    export LINEPLANT=benchtest/lineplant PLANT_OVERRIDE=bench
    LK=benchtest/linekill
fi
say "start the line with gate_time"
"$ROOT/qnx/line-up.sh" start gate_time | while read -r l; do say "  $l"; done
wait_for '.plc.state == "RUNNING"' 15 || { say "the line did not come up"; r "tail -20 plc_main.log"; exit 1; }
PLANT_IS=$(curl -s --max-time 2 "$API/config" | jq -r .plant)
if [ "$QNX_BOARD" = pi ] && [ "$PLANT_IS" != "$WANT_PLANT" ]; then
    say "the Pi's line runs plant = $PLANT_IS, not $WANT_PLANT: deploy with QNX_BOARD=pi PLANT=$WANT_PLANT qnx/deploy.sh"; exit 1
fi
if [ $FAKE = 1 ] && [ "$PLANT_IS" != bench ]; then say "lineplant runs plant = $PLANT_IS, not bench"; exit 1; fi
if [ "$PLANT_IS" = pi ]; then say "plant: Raspberry Pi 5, real belt (HW)"; LABEL=HW; WHAT='Raspberry Pi 5 and the real belt'
elif [ "$PLANT_IS" = bench ] && [ $FAKE = 0 ]; then
    say "plant: Raspberry Pi 5 bench rig (HW): belt simulated on the Pi; motor light, servo and beams real"
    LABEL=HW; WHAT='Raspberry Pi 5 bench rig: the motor light, servo and beams real, the belt simulated on the Pi'
elif [ "$PLANT_IS" = bench ]; then
    say "plant: bench, against the stand-in GPIO on the QEMU VM (a rehearsal of this script, not HW)"
    LABEL=Sim; WHAT='bench logic on the QEMU VM against a stand-in for rpi_gpio, not hardware'
else say "plant: $PLANT_IS (simulated line, QEMU: a rehearsal of this script, not HW)"; LABEL=Sim; WHAT='simulated line on the QEMU VM'; fi
if [ $FAKE = 1 ]; then
    g0=$(field .real_beams.gate_breaks); b0=$(field '[.boxes[].id] | max // 0')
    fake_pass "$GB"; sleep 0.5
    if [ "$(field .real_beams.gate_breaks)" = $((g0 + 1)) ] && [ "$(field '[.boxes[].id] | max // 0')" = "$b0" ] &&
       state | jq -e '[.events[].text] | any(test("Real gate beam broken"))' >/dev/null; then
        pass "stand-in gate beam broken once: logged as an event, no box started"
    else fail "gate beam break: $g0 -> $(field .real_beams.gate_breaks) logged, boxes $b0 -> $(field '[.boxes[].id] | max // 0')"; fi
fi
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
LKARGS=""
[ "$PLANT_IS" = bench ] && LKARGS="-m"
if [ "$PLANT_IS" = bench ] && [ "${GATE_KILL:-0}" = 1 ]; then
    LKARGS="-m -g $(( BOX_WAIT * 1000 )) -G ${GATE_DWELL_MS:-120}"
    if [ $FAKE = 1 ]; then ( sleep 0.5; fake_pass "$ARR" ) & say "  stand-in arrival beam broken; terminating while that box's gate is out"
    elif [ "${BOX:-}" = cmd ]; then ( sleep 0.5; cmd box ) & say "  box sent; terminating while its gate is out"
    else say "  >> Pass a hand through the arrival beam once now: the runtime is terminated while that box's gate is out"; fi
fi
SSE_S=2; [ "$PLANT_IS" = bench ] && [ "${GATE_KILL:-0}" = 1 ] && SSE_S=6
sse_record "$SSE_S"
sleep 0.5
KL=$(r "$LK $LKARGS")
wait "$SSE_PID" 2>/dev/null
wait 2>/dev/null
echo "$KL" | while read -r l; do say "  $l"; done
events_since "$tk"
t=$(field .t_ms)
ms=$(echo "$KL" | sed -n 's/.*outputs safe \([0-9.]*\) ms later.*/\1/p')
if echo "$KL" | grep -q 'by lineplant, /dev/plc close'; then
    pass "outputs made safe by the close path in $ms ms after kill -9, before the supervisor saw the exit"
else fail "outputs not made safe by the close path  ($KL)"; fi
if jq -R -e 'fromjson? | select((.belt.running | not) and .gate.cmd == "home" and .supervisor.state == "SAFE_STATE" and .plc.state == "FAULT")' "$SSE" >/dev/null 2>&1; then
    pass "/api/events showed motor off, gate closed, supervisor SAFE_STATE, PLC FAULT"
else fail "/api/events never showed motor off, gate closed, SAFE_STATE and FAULT together ($(wc -l < "$SSE") frames)"; fi
if [ "$PLANT_IS" = pi ] || [ "$PLANT_IS" = bench ]; then
    pins=$(echo "$KL" | sed -n 's/^pins written safe \([0-9.]*\) ms after the kill (rpi_gpio accepted every write)$/\1/p')
    if [ -n "$pins" ]; then pass "pins written safe by lineplant $pins ms after the kill, every rpi_gpio write accepted"
    else fail "pins written safe  ($(echo "$KL" | grep -i pins || echo 'no pins line'))"; fi
fi
if [ "$PLANT_IS" = bench ]; then
    say "  termination: outputs latched safe ${ms:-?} ms, pins written safe ${pins:-?} ms after the runtime was terminated ($LABEL)"
    if [ "${GATE_KILL:-0}" = 1 ]; then
        echo "$KL" | grep -q 'the gate did not go out' && fail "GATE_KILL: no gate out in time, nothing terminated"
        cmd clear   # the box whose gate was cut short stays on the belt otherwise
    fi
fi
if [ $FAKE = 1 ]; then
    # The stand-in's write log on the same clock: the marker, then the motor light and the
    # servo. The analyzer rehearsal: marker edge to pin edge, as on the Pi's trace.
    MK=$(get pin_marker); LED=$(get pin_motor_pwm); SV=$(get pin_servo)
    r "cat /dev/gpio/fake" | awk -v mk="$MK" -v led="$LED" -v sv="$SV" '
        !m && $2 == "gpio" && $3 == sv && $4 == "duty" { pre = $5 }
        $2 == "gpio" && $3 == mk && $4 == "write" && $5 == 1 && !m { m = $1 }
        m && $2 == "gpio" && $3 == led && $4 == "write" && $5 == 0 && !l { l = $1 }
        m && $2 == "gpio" && $3 == sv && $4 == "duty" && !d { d = $1; dv = $5 }
        END { if (m && l) printf "  stand-in GPIO log: marker up, then motor light written off %.3f ms later", (l - m) / 1e6;
              else printf "  stand-in GPIO log: no marker or no motor-light write after it";
              if (d) printf ", servo duty %s (home) %.3f ms later", dv, (d - m) / 1e6; else printf ", no servo write after it";
              if (pre != "") printf "; servo duty before the marker %s\n", pre; else printf "\n" }' |
        while read -r l; do say "$l"; done
    r "cat /dev/gpio/fake" | grep -q "gpio $(get pin_motor_pwm) write 0" && pass "stand-in GPIO saw the motor light written off" ||
        fail "stand-in GPIO saw no motor-light write"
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
if { [ "$PLANT_IS" = sim ] || [ $FAKE = 1 ]; } && [ "${HAND:-0}" != 1 ]; then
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
[ -e "$SSE.onebox" ] && { say "FAIL  a hand pass did not start exactly one box (see above)"; FAIL=1; }
say "numbers above are $LABEL: $WHAT"
if [ $FAIL = 0 ]; then say "ALL BEATS PASS"; else say "SOME BEATS FAILED"; fi
exit $FAIL
