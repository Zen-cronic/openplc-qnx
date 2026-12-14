#!/bin/bash
# First-boot smoke test of the Raspberry Pi 5 and its wiring, from this machine.
# Wire the Pi as in the README's "Bench wiring" table first. Each step says PASS,
# FAIL or SKIP; anything that moves asks first.
#
# PLANT=bench (the bench rig: the belt simulated, the LED, servo and beams real):
#   1  target     as below
#   2  gpio       as below
#   3  output     the LED on GPIO 19 (the motor's stand-in) blinks 3 times
#   4  inputs     both break-beams read clear, then blocked by your hand
#   5  encoder    SKIP: the bench has no encoder (the belt is simulated)
#   6  servo      as below
#   7  kill       the line runs with the LED lit; you break the gate beam once (logged
#                 only) and the arrival beam once (it starts a simulated box); the
#                 runtime is terminated while the gate is out (linekill -g -m); the
#                 close path writes the LED off and the servo closed
#   8  (KILL_PLANT=1) lineplant itself SIGKILLed while the LED is lit: is it still lit?
#
# Without PLANT (or PLANT=pi), the physical belt:
#   1  target     the Pi answers on SSH, runs QNX on aarch64, and as which user
#   2  gpio       QNX's GPIO resource manager is there (/dev/gpio/msg) and answers
#   3  output     one output toggles: DRV8871 IN1 high for 0.3 s, the belt twitches
#   4  inputs     both break-beams read clear, then blocked (and which level is "blocked")
#   5  encoder    channel A edges while you turn the roller by hand for 10 s
#   6  servo      the gate servo sweeps home, divert, home
#   7  kill       the line runs; the runtime is killed; lineplant's close path writes
#                 motor off and gate closed, and the encoder stops counting
#
#   qnx/pi-check.sh              steps 1 to 7 (PLANT=bench qnx/pi-check.sh for the bench rig)
#   qnx/pi-check.sh 4 5          only those steps (1 and 2 always run)
#   KILL_PLANT=1                 also step 8: SIGKILL lineplant itself while the belt
#                                jogs, to see what QNX's rpi_gpio does with the pins of
#                                a process that died (then the script stops the motor)
# Steps 2 to 6 copy gpiotool to /tmp/pi-check on the Pi and work as the QSTI's
# qnxuser if rpi_gpio lets that user in. Step 7 needs root and the deployed line.
# The output is also saved in build/pi-check-<time>.log.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export QNX_BOARD=pi
source "$ROOT/qnx/env.sh"
qnx_target ""
CONF=$ROOT/config/line.conf
D=$QNX_TARGET_DIR
G=/tmp/pi-check/gpiotool
mkdir -p "$ROOT/build"
LOG="$ROOT/build/pi-check-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee "$LOG") 2>&1

get() { sed -n "s/^$1 *= *\([^ #]*\).*/\1/p" "$CONF" | head -1; }
r() { ssh -n "${SSH_OPTS[@]}" "$T" "$*"; }
ask() { local a; read -r -p "$1 " a </dev/tty || true; echo "$a"; }
confirm() { case $(ask "$1 [y/N]") in y|Y|yes) return 0 ;; *) return 1 ;; esac; }
RESULTS=()
pass() { echo "  PASS  $1"; RESULTS+=("PASS  $1"); }
fail() { echo "  FAIL  $1"; RESULTS+=("FAIL  $1"); }
skip() { echo "  SKIP  $1"; RESULTS+=("SKIP  $1"); }
BENCH=0; [ "$PLANT" = bench ] && BENCH=1
note() { echo "        $1"; }
SUGGEST=()

ENC=$(get pin_encoder_a); ARR=$(get pin_arrival); GB=$(get pin_gate_beam)
IN1=$(get pin_motor_pwm); IN2=$(get pin_motor_dir); SERVO=$(get pin_servo)
HOME_US=$(get servo_home_us); DIV_US=$(get servo_divert_us); BLOCKED=$(get beam_blocked_level)
LINE_UP=0
GT_READY=0

# Whatever happens, leave the motor off: the line's own stop if it was started,
# otherwise both DRV8871 inputs low (on the bench, the LED off) through gpiotool.
cleanup() {
    if [ $LINE_UP = 1 ]; then "$ROOT/qnx/line-up.sh" stop </dev/null >/dev/null 2>&1 || true
    elif [ $GT_READY = 1 ] && [ $BENCH = 1 ]; then r "$G out $IN1 0" >/dev/null 2>&1 || true
    elif [ $GT_READY = 1 ]; then r "$G out $IN1 0; $G out $IN2 0" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
trap 'echo; echo "interrupted"; exit 130' INT

step1() {
    echo "== 1  target: $T"
    local out
    if ! out=$(r 'echo "$(uname -s) $(uname -p)"; id -u; pidin -f an | grep -c -E "bin/(lineplant|plc_main|linesup)"; true' 2>&1); then
        fail "no SSH to $T: $out"
        note "Is the Pi on the network (ping $QNX_TARGET_IP)? Is your key in ~$QNX_TARGET_USER/.ssh/authorized_keys on it?"
        note "(QNX_PI_HOST / QNX_PI_USER in qnx/local.env; README, \"On the Raspberry Pi 5\")"
        exit 1
    fi
    UNAME=$(echo "$out" | sed -n 1p); UID_T=$(echo "$out" | sed -n 2p); RUNNING=$(echo "$out" | sed -n 3p)
    case $UNAME in "QNX aarch64"*) pass "QNX on aarch64 ($UNAME), logged in as $QNX_TARGET_USER (uid $UID_T)" ;;
        *) fail "expected QNX aarch64, got: $UNAME"; exit 1 ;; esac
    [ "$UID_T" = 0 ] || note "not root: steps 2 to 6 may still work; step 7 needs root (README, \"On the Raspberry Pi 5\")"
    if [ "${RUNNING:-0}" != 0 ]; then
        note "the line is running; steps 2 to 6 need the pins to themselves"
        if confirm "Stop the line now?"; then "$ROOT/qnx/line-up.sh" stop </dev/null; else exit 1; fi
    fi
}

step2() {
    echo "== 2  gpio: QNX's GPIO resource manager"
    local out
    out=$(r 'ls -l /dev/gpio/msg 2>&1; pidin -f an | grep -i gpio | head -3')
    echo "$out" | sed 's/^/        /'
    if echo "$out" | grep -q 'No such' || ! echo "$out" | grep -q '/dev/gpio/msg'; then
        fail "no /dev/gpio/msg: the image does not run rpi_gpio (check the QSTI image's startup, or start it as root)"; return
    fi
    qnx_sdp
    "$ROOT/scripts/fetch-upstream.sh" >/dev/null
    if ! make -s -C "$ROOT/qnx/nto-aarch64-le" -j8 build/bin/gpiotool > "$ROOT/build/make-gpiotool.log" 2>&1; then
        fail "gpiotool did not build: $ROOT/build/make-gpiotool.log"; return; fi
    r 'mkdir -p /tmp/pi-check' && scp -q "${SSH_OPTS[@]}" "$ROOT/qnx/nto-aarch64-le/build/bin/gpiotool" "$T:$G" || {
        fail "could not copy gpiotool to $T:$G"; return; }
    GT_READY=1
    if out=$(r "$G fn $ENC" 2>&1); then pass "rpi_gpio answers: $out"
    else fail "rpi_gpio refused: $out"; note "Permission denied = run as root (step 7 needs it anyway)"; GT_READY=0; fi
}

need_gt() { [ $GT_READY = 1 ] || { fail "$1: needs step 2 (gpiotool on the Pi)"; return 1; }; }

step3() {
    [ $BENCH = 1 ] && { step3_bench; return; }
    echo "== 3  output: GPIO $IN1 (DRV8871 IN1) high for 0.3 s, IN2 (GPIO $IN2) held low"
    need_gt output || return
    note "With the 12 V supply on, the belt twitches forward. Hands clear."
    note "With it off, a meter or LED on header pin 35 shows the pulse."
    confirm "Pulse it now?" || { fail "output: skipped"; return; }
    local out
    if out=$(r "$G out $IN2 0 && $G bump $IN1 300 && $G fn $IN1" 2>&1); then
        echo "$out" | sed 's/^/        /'
        if confirm "Did the belt twitch (or the meter/LED show the pulse)?"; then pass "output: GPIO $IN1 toggles and drives the DRV8871"
        else fail "output: rpi_gpio took the writes but nothing moved: check IN1 -> header pin 35, DRV8871 power, common ground"; fi
    else fail "output: rpi_gpio refused: $out"; fi
}

step3_bench() {
    echo "== 3  output: the motor light (the LED on GPIO $IN1, header pin 35) blinks 3 times"
    need_gt output || return
    confirm "Blink it now?" || { fail "output: skipped"; return; }
    local out
    if out=$(r "$G out $IN1 0 && $G bump $IN1 400 && sleep 0.3 && $G bump $IN1 400 && sleep 0.3 && $G bump $IN1 400 && $G fn $IN1" 2>&1); then
        echo "$out" | sed 's/^/        /'
        if confirm "Did the LED blink 3 times?"; then pass "output: GPIO $IN1 toggles the LED"
        else fail "output: rpi_gpio took the writes but the LED stayed dark: check GPIO $IN1 -> header pin 35 -> 220 ohm (or 330) -> LED long leg, short leg -> GND (pin 39)"; fi
    else fail "output: rpi_gpio refused: $out"; fi
}

read_beam() { r "$G in $1 up" 2>/dev/null | tail -1; }

step4() {
    echo "== 4  inputs: the arrival beam (GPIO $ARR) and the gate beam (GPIO $GB)"
    need_gt inputs || return
    local name pin c b seen=""
    for name in arrival gate; do
        [ $name = arrival ] && pin=$ARR || pin=$GB
        ask "Clear the $name beam (nothing in it) and press Enter." >/dev/null
        c=$(read_beam "$pin")
        if [ $BENCH = 1 ]; then ask "Block the $name beam with your hand (or a card) and press Enter." >/dev/null
        else ask "Block the $name beam with a box and press Enter." >/dev/null; fi
        b=$(read_beam "$pin")
        note "$name beam: clear reads ${c:-?}, blocked reads ${b:-?}"
        if [ -z "$c" ] || [ -z "$b" ]; then fail "inputs: rpi_gpio refused a read on GPIO $pin"
        elif [ "$c" = "$b" ]; then fail "inputs: the $name beam reads $c either way: check its receiver wire (GPIO $pin), 5 V/GND, alignment"
        else pass "inputs: the $name beam reads $c clear, $b blocked"; seen="$seen $b"; fi
    done
    for b in $seen; do
        if [ "$b" != "$BLOCKED" ]; then
            SUGGEST+=("beam_blocked_level=$b"); note "line.conf says beam_blocked_level = $BLOCKED; these beams read $b when blocked"; break
        fi
    done
}

step5() {
    if [ $BENCH = 1 ]; then echo "== 5  encoder"; skip "encoder: none on the bench rig (the belt is simulated)"; return; fi
    echo "== 5  encoder: channel A (GPIO $ENC), rising edges"
    need_gt encoder || return
    note "The motor is off. Turn the drive roller by hand, forward, steadily, for the 10 s count."
    ask "Press Enter and start turning." >/dev/null
    local out total
    out=$(r "$G count $ENC 10" 2>&1)
    echo "$out" | sed 's/^/        /'
    total=$(echo "$out" | sed -n 's/^total \([0-9]*\) .*/\1/p')
    if [ -z "$total" ]; then fail "encoder: rpi_gpio refused the edge event: $(echo "$out" | tail -1)"
    elif [ "$total" -gt 0 ]; then pass "encoder: $total edges by hand (edge pulses from rpi_gpio arrive)"
    else fail "encoder: no edges: check channel A -> header pin 11, encoder on 3.3 V (not 5 V), common ground"; fi
}

step6() {
    echo "== 6  servo: GPIO $SERVO, 50 Hz, home $HOME_US us -> divert $DIV_US us -> home"
    need_gt servo || return
    note "Servo on its own 5 V 2 A supply (barrel jack), ground shared with the Pi; never the Pi's 5 V pins."
    note "Fingers out of the arm's path."
    confirm "Sweep it now?" || { fail "servo: skipped"; return; }
    local out
    if out=$(r "$G servo $SERVO $HOME_US $DIV_US $HOME_US" 2>&1) && confirm "Did the paddle swing out and back?"; then
        pass "servo: sweeps with rpi_gpio's PWM"; return
    fi
    echo "$out" | sed 's/^/        /'
    note "trying pulses timed by the program instead of rpi_gpio's PWM"
    if out=$(r "$G servopulse $SERVO $HOME_US $DIV_US $HOME_US" 2>&1) && confirm "Did it swing this time?"; then
        pass "servo: sweeps with program-timed pulses"; SUGGEST+=("servo_drive=pulse")
    else
        echo "$out" | sed 's/^/        /'
        fail "servo: no sweep: check the signal wire -> header pin 12, the servo's 5 V and the shared ground"
    fi
}

dev() { r "cat /dev/plc" 2>/dev/null; }
encoder_now() { dev | sed -n 's/^encoder *\([0-9]*\).*/\1/p'; }

step7() {
    [ $BENCH = 1 ] && { step7_bench; return; }
    echo "== 7  kill: the runtime dies; lineplant's close path writes the pins safe"
    if [ "${UID_T:-}" != 0 ]; then fail "kill: needs root on the Pi (QNX_PI_USER=root; README, \"On the Raspberry Pi 5\")"; return; fi
    if ! r "test -x $D/bin/lineplant && grep -q '^plant = pi' $D/config/line.conf"; then
        note "the line is not deployed for the Pi yet"
        confirm "Build and deploy it now (QNX_BOARD=pi qnx/deploy.sh)?" || { fail "kill: not deployed"; return; }
        "$ROOT/qnx/deploy.sh" </dev/null || { fail "kill: deploy failed"; return; }
    fi
    note "The belt will run under the PLC (gate_time) until the kill. Hands clear."
    confirm "Start the line now?" || { fail "kill: skipped"; return; }
    LINE_UP=1
    "$ROOT/qnx/line-up.sh" start gate_time </dev/null | sed 's/^/        /'
    local i e1 e2 e3 e4 kl run stop
    for i in $(seq 1 30); do dev | grep -q '^belt motor *on' && dev | grep -q '^plc *RUNNING' && break; sleep 0.5; done
    dev | grep -E '^(plant|plc|belt motor|motor duty|outputs owner)' | sed 's/^/        /'
    e1=$(encoder_now); sleep 1; e2=$(encoder_now)
    run=$(( (e2 - e1) & 0xffffffff ))
    note "running: $run encoder edges in 1 s"
    [ "$run" -gt 0 ] || { fail "kill: the belt is meant to run but the encoder does not count (steps 3 and 5)"; "$ROOT/qnx/line-up.sh" stop </dev/null >/dev/null; LINE_UP=0; return; }
    kl=$(r "cd $D && bin/linekill" 2>&1)
    echo "$kl" | sed 's/^/        /'
    sleep 1.5
    e3=$(encoder_now); sleep 1; e4=$(encoder_now)
    stop=$(( (e4 - e3) & 0xffffffff ))
    note "after the kill: $stop encoder edges in 1 s (was $run)"
    dev | grep -E '^(belt motor|gate |pins made safe|supervisor)' | sed 's/^/        /'
    echo "$kl" | grep -q 'by lineplant, /dev/plc close' && pass "kill: outputs latched safe by lineplant's close path" \
        || fail "kill: not made safe by the close path"
    echo "$kl" | grep -q 'pins written safe .* accepted' && pass "kill: motor off and gate closed written to the pins ($(echo "$kl" | sed -n 's/^pins written safe \([0-9.]*\) ms.*/\1/p') ms after the kill)" \
        || fail "kill: the pins were not written, or rpi_gpio refused a write"
    if [ "$stop" -le $(( run / 50 + 2 )) ]; then pass "kill: the belt stopped (encoder $run -> $stop edges/s)"
    else fail "kill: the encoder still counts $stop edges/s 2.5 s after the kill"; fi
    confirm "Is the belt stopped and the paddle closed?" && pass "kill: seen stopped and closed" || fail "kill: not seen stopped and closed"
    "$ROOT/qnx/line-up.sh" stop </dev/null | sed 's/^/        /'
    LINE_UP=0
}

# kill_ok <linekill output>: the checks steps 7 and 7-bench share
kill_ok() {
    echo "$1" | grep -q 'by lineplant, /dev/plc close' && pass "kill: outputs latched safe by lineplant's close path ($(echo "$1" | sed -n 's/.*outputs safe \([0-9.]*\) ms later.*/\1/p') ms after the kill)" \
        || fail "kill: not made safe by the close path"
    echo "$1" | grep -q 'pins written safe .* accepted' && pass "kill: motor off and gate closed written to the pins ($(echo "$1" | sed -n 's/^pins written safe \([0-9.]*\) ms.*/\1/p') ms after the kill)" \
        || fail "kill: the pins were not written, or rpi_gpio refused a write"
}

step7_bench() {
    echo "== 7  kill (bench): the runtime dies while the gate is out; the close path writes the LED off and the servo closed"
    if [ "${UID_T:-}" != 0 ]; then fail "kill: needs root on the Pi (QNX_PI_USER=root; README, \"On the Raspberry Pi 5\")"; return; fi
    if ! r "test -x $D/bin/lineplant && grep -q '^plant = bench' $D/config/line.conf"; then
        note "the line is not deployed for the bench rig yet"
        confirm "Build and deploy it now (QNX_BOARD=pi PLANT=bench qnx/deploy.sh)?" || { fail "kill: not deployed"; return; }
        "$ROOT/qnx/deploy.sh" </dev/null || { fail "kill: deploy failed"; return; }
    fi
    note "The line runs under the PLC (gate_time): the LED lights, the servo swings for each box. Fingers clear."
    confirm "Start the line now?" || { fail "kill: skipped"; return; }
    LINE_UP=1
    "$ROOT/qnx/line-up.sh" start gate_time </dev/null | sed 's/^/        /'
    local kl a0 a1 g0 g1
    for _ in $(seq 1 30); do dev | grep -q '^belt motor *on' && dev | grep -q '^plc *RUNNING' && break; sleep 0.5; done
    dev | grep -E '^(plant|real beams|plc|belt motor|outputs owner)' | sed 's/^/        /'
    confirm "Is the motor light (LED) lit?" && pass "kill: LED lit while the belt runs" || fail "kill: LED not lit with the belt motor on (step 3)"
    g0=$(dev | sed -n 's/^real beams.* \([0-9]*\) gate breaks logged.*/\1/p')
    ask "Break the GATE beam once with your hand (it is only logged), then press Enter." >/dev/null
    g1=$(dev | sed -n 's/^real beams.* \([0-9]*\) gate breaks logged.*/\1/p')
    if [ -n "$g1" ] && [ "${g1:-0}" -gt "${g0:-0}" ]; then pass "kill: real gate beam break logged ($g0 -> $g1), no box started"
    else fail "kill: the gate beam break was not logged ($g0 -> $g1): step 4, beam_blocked_level"; fi
    a0=$(dev | sed -n 's/^real beams.*; \([0-9]*\) arrival breaks.*/\1/p')
    note "Next: break the ARRIVAL beam once by hand. It starts a simulated box; the gate swings out"
    note "about 1.5 s later, and the runtime is terminated once it has been out 120 ms (linekill -g, waits up to 20 s)."
    note "If the logic analyzer is recording with its trigger on the marker (GPIO $(get pin_marker)), this is the capture."
    ask "Press Enter, then break the arrival beam." >/dev/null
    kl=$(r "cd $D && bin/linekill -m -g 20000" 2>&1)
    if echo "$kl" | grep -q 'did not go out'; then
        note "no gate in 20 s; starting the box with \`echo box\` instead"
        kl=$(r "cd $D && echo box > /dev/plc && bin/linekill -m -g 5000" 2>&1)
    fi
    echo "$kl" | sed 's/^/        /'
    a1=$(dev | sed -n 's/^real beams.*; \([0-9]*\) arrival breaks.*/\1/p')
    if [ "${a1:-0}" -gt "${a0:-0}" ]; then pass "kill: real arrival beam break started a simulated box ($a0 -> $a1)"
    else fail "kill: the arrival beam break did not start a box ($a0 -> $a1; echo box was used)"; fi
    kill_ok "$kl"
    echo "$kl" | grep -qE '\(motor off, gate (home|closed)\)' || note "linekill saw the outputs as: $(echo "$kl" | sed -n 's/.*(\(motor [^)]*\)).*/\1/p')"
    sleep 0.5
    dev | grep -E '^(belt motor|gate |pins made safe|supervisor)' | sed 's/^/        /'
    dev | grep -q '^belt motor *off' && dev | grep -q '^gate *home' && pass "kill: /dev/plc shows motor off, gate home" \
        || fail "kill: /dev/plc does not show motor off and gate home"
    confirm "Did the motor light go off and the servo arm swing back to closed?" && pass "kill: seen LED off and servo closed" \
        || fail "kill: not seen LED off and servo closed"
    "$ROOT/qnx/line-up.sh" stop </dev/null | sed 's/^/        /'
    LINE_UP=0
}

step8() {
    [ $BENCH = 1 ] && { step8_bench; return; }
    echo "== 8  lineplant itself SIGKILLed while the belt jogs (what rpi_gpio does with a dead client's pins)"
    [ "${UID_T:-}" = 0 ] && [ $GT_READY = 1 ] || { fail "plant kill: needs root and step 2"; return; }
    confirm "Jog the belt and SIGKILL lineplant? (the script then stops the motor itself)" || { fail "plant kill: skipped"; return; }
    LINE_UP=1
    PLANT_ONLY=1 "$ROOT/qnx/line-up.sh" start </dev/null >/dev/null
    r "echo jog=8000 > /dev/plc; sleep 1; slay -f -s KILL lineplant; sleep 1" >/dev/null 2>&1
    local out n
    out=$(r "$G count $ENC 2" 2>&1); n=$(echo "$out" | sed -n 's/^total \([0-9]*\) .*/\1/p')
    r "$G out $IN1 0; $G out $IN2 0; $G servo $SERVO $HOME_US" >/dev/null 2>&1
    "$ROOT/qnx/line-up.sh" stop </dev/null >/dev/null; LINE_UP=0
    if [ "${n:-1}" = 0 ]; then pass "plant kill: rpi_gpio stopped the motor PWM when lineplant died"
    else fail "plant kill: the belt kept running ($n edges in 2 s) after lineplant died; the script stopped it. Record this in FACTS.md"; fi
}

step8_bench() {
    echo "== 8  lineplant itself SIGKILLed while the LED is lit (what rpi_gpio does with a dead client's pins)"
    [ "${UID_T:-}" = 0 ] && [ $GT_READY = 1 ] || { fail "plant kill: needs root and step 2"; return; }
    confirm "Light the LED (a maintenance jog) and SIGKILL lineplant? (the script then turns it off itself)" || { fail "plant kill: skipped"; return; }
    LINE_UP=1
    PLANT_ONLY=1 "$ROOT/qnx/line-up.sh" start </dev/null >/dev/null
    r "echo jog=8000 > /dev/plc; sleep 1; slay -f -s KILL lineplant; sleep 1" >/dev/null 2>&1
    local lit=no
    confirm "Is the LED still lit?" && lit=yes
    r "$G out $IN1 0; $G servo $SERVO $HOME_US" >/dev/null 2>&1
    "$ROOT/qnx/line-up.sh" stop </dev/null >/dev/null; LINE_UP=0
    if [ $lit = no ]; then pass "plant kill: the LED went off when lineplant died (rpi_gpio reset the pin; record in FACTS.md P11)"
    else pass "plant kill: recorded: the LED stayed lit after lineplant died, so rpi_gpio leaves a dead client's pins as they were (record in FACTS.md P11)"; fi
}

STEPS=${*:-2 3 4 5 6 7}
[ -n "${KILL_PLANT:-}" ] && STEPS="$STEPS 8"
echo "pi-check $(date '+%F %T %Z') against $T, plant $PLANT; pins from $CONF"
for s in $STEPS; do declare -F "step$s" >/dev/null || { echo "no step $s (1 to 8)"; exit 2; }; done
step1
echo; step2
for s in $STEPS; do
    case $s in 1|2) continue ;; esac
    echo; "step$s"
done
echo
echo "Summary"
printf '  %s\n' "${RESULTS[@]}"
if [ ${#SUGGEST[@]} -gt 0 ]; then
    echo "Suggested line.conf changes (then QNX_BOARD=pi qnx/deploy.sh):"
    echo "  qnx/calibrate.sh set ${SUGGEST[*]}"
fi
printf '%s\n' "${RESULTS[@]}" | grep -q '^FAIL' && { echo "SOME CHECKS FAILED (log: $LOG)"; exit 1; }
echo "ALL CHECKS PASS (log: $LOG)"
