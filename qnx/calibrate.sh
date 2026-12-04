#!/bin/bash
# Measure the real conveyor and write the numbers into config/line.conf.
# Run from this machine with the Pi up, qnx/pi-check.sh passed and the line
# deployed (QNX_BOARD=pi qnx/deploy.sh). It asks before anything moves.
#
#   qnx/calibrate.sh                 every step, in this order:
#     turns    encoder counts per roller turn: you turn the roller N times by hand
#     travel   mm per count and belt speed: the belt runs 3 s, you measure how far a mark moved
#     servo    the gate servo's home and divert pulse widths: try values until they look right
#     swing    gate swing time: you enter it from a phone's slow-motion video of a swing
#              (the gate arm sits above both beams, so the gate beam cannot time it)
#     gate     arrival beam to gate: a box runs through both beams, measured by the encoder
#     infeed   belt length before the arrival beam, and belt length: tape measure
#   qnx/calibrate.sh travel gate     only those steps
#   qnx/calibrate.sh set key=value…  write keys without measuring (e.g. what pi-check suggests)
#   PLANT=bench qnx/calibrate.sh     the bench rig: only the servo step (its home and divert
#                                    pulse widths). The belt is simulated there, so turns,
#                                    travel, swing, gate and infeed do not apply
#
# Each step writes its keys into config/line.conf as it goes ("[measure]" becomes
# "[measured <date>]") and lineplant restarts with the new file, so later steps
# use the new numbers. A blank answer keeps the current value. At the end the
# Pi gets the file and the script offers to regenerate the two rung programs
# from it (editor-projects/ldgen.py, qnx/build-program.sh) and redeploy.
#
#   CONF=<file>          write another file instead of config/line.conf
#   TURNS=<n>            roller turns for the turns step (default 10)
#   SWING_BEAM=1         time the swing with the gate beam instead, if the paddle crosses it
#   QNX_BOARD=vm         against the QEMU VM in simulation (a smoke test of this script)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export QNX_BOARD=${QNX_BOARD:-pi}
source "$ROOT/qnx/env.sh"
qnx_target ""
CONF=${CONF:-$ROOT/config/line.conf}
D=$QNX_TARGET_DIR
TODAY=$(date +%F)
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $D && $*"; }

get() { sed -n "s/^$1 *= *\([^ #]*\).*/\1/p" "$CONF" | head -1; }
calc() { awk "BEGIN { printf \"%.4g\", $1 }"; }
ask() { local a; read -r -p "$1 " a || true; echo "$a"; }
confirm() { case $(ask "$1 [y/N]") in y|Y|yes) return 0 ;; *) return 1 ;; esac; }
num() { [[ $1 =~ ^[0-9]+([.][0-9]+)?$ ]]; }

# set <key> <value>: rewrite the key's line, keeping its comment and alignment
set_key() {
    python3 - "$CONF" "$1" "$2" "$TODAY" <<'EOF'
import re, sys
path, key, val, day = sys.argv[1:]
lines = open(path).read().split("\n")
hits = 0
for i, l in enumerate(lines):
    m = re.match(r"^(" + re.escape(key) + r"\s*=\s*)(\S+)(\s*)(#.*)?$", l)
    if not m:
        continue
    hits += 1
    com = m.group(4) or ""
    com = re.sub(r"\[measure(d \d{4}-\d\d-\d\d)?\]", f"[measured {day}]", com)
    pad = " " * max(1, len(m.group(3)) + len(m.group(2)) - len(val)) if com else ""
    lines[i] = m.group(1) + val + pad + com
if hits != 1:
    sys.exit(f"calibrate: {key}: {hits} lines in {path}, expected 1")
open(path, "w").write("\n".join(lines))
EOF
    printf '  line.conf: %s = %s\n' "$1" "$2"
}

# Copy the file to the target (plant = pi or bench on the Pi) and restart lineplant alone
# with it: no runtime, so jog= and swing= work. $1 = a file other than $CONF.
plant() {
    local f=${1:-$CONF} tmp="$ROOT/build/calibrate.conf"
    mkdir -p "$ROOT/build"
    if [ "$PLANT" != sim ]; then sed "s/^plant = sim/plant = $PLANT/" "$f" > "$tmp"; else cp "$f" "$tmp"; fi
    scp -q "${SSH_OPTS[@]}" "$tmp" "$T:$D/run/calibrate.conf"
    r "slay -f -s KILL linesup hmi-server 2>/dev/null; slay -f -s KILL plc_main 2>/dev/null; slay -f -s TERM lineplant 2>/dev/null; sleep 0.5
rm -f /dev/shmem/openplc_line; export LD_LIBRARY_PATH=$D/lib
(PLANT=$PLANT bin/lineplant -c run/calibrate.conf > run/calibrate-plant.log 2>&1 &); sleep 0.5
pidin -f an | grep -q bin/lineplant || { cat run/calibrate-plant.log; exit 1; }"
}
enc() { r "sed -n 's/^encoder *\([0-9]*\).*/\1/p' /dev/plc"; }
plc() { r "echo $1 > /dev/plc"; }

step_turns() {
    local n=${TURNS:-10} e0 e1 c
    echo "== turns: encoder counts per roller turn"
    echo "Mark the drive roller. The motor is off. You will turn the roller by hand exactly $n turns,"
    echo "forward (the way the belt runs), slowly. The count is channel A's rising edges."
    ask "Press Enter, then turn it $n turns; press Enter again when done." >/dev/null
    e0=$(enc); ask "Turning... press Enter after $n turns." >/dev/null; e1=$(enc)
    c=$(( (e1 - e0) & 0xffffffff ))
    echo "  $c counts in $n turns"
    if [ "$c" -lt "$n" ]; then echo "  too few counts: check the encoder's A wire (GPIO $(get pin_encoder_a)) with qnx/pi-check.sh"; return 0; fi
    CPT=$(calc "$c / $n")
    set_key encoder_counts_per_rev "$CPT"
    local dia; dia=$(ask "Optional cross-check: the roller's diameter with the belt on it, in mm (blank to skip):")
    if num "$dia"; then echo "  that predicts $(calc "3.14159265 * $dia / $CPT") mm per count; the travel step measures it"; fi
}

run_jog() { # prints: e0 e(1 s) e(2 s) e(end, after coasting)
    r "e() { sed -n 's/^encoder *\([0-9]*\).*/\1/p' /dev/plc; }; a=\$(e); echo jog=3000 > /dev/plc; sleep 1; b=\$(e); sleep 1; c=\$(e); sleep 1.6; d=\$(e); echo \$a \$b \$c \$d"
}

step_travel() {
    local e0 e1 e2 e3 cnt d mpc v
    echo "== travel: mm per count and belt speed"
    echo "Put a mark on the belt beside a fixed point (tape on the frame). The belt will run 3 s"
    echo "at motor_duty_pct = $(get motor_duty_pct) %. Keep hands and loose things clear."
    confirm "Run the belt for 3 s now?" || { echo "  skipped"; return 0; }
    read -r e0 e1 e2 e3 < <(run_jog)
    cnt=$(( (e3 - e0) & 0xffffffff ))
    echo "  $cnt counts"
    [ "$cnt" -gt 0 ] || { echo "  no counts: the belt did not move or the encoder is not counting (qnx/pi-check.sh)"; return 0; }
    if [ "$PLANT" = sim ]; then d=$(calc "$cnt * $(get mm_per_count)"); echo "  (simulation: the mark moved $d mm)"
    else d=$(ask "How far did the mark move, in mm?"); fi
    num "$d" || { echo "  no distance: kept mm_per_count = $(get mm_per_count)"; return 0; }
    mpc=$(calc "$d / $cnt")
    v=$(calc "(($e2 - $e1) % 4294967296) * $mpc")
    set_key mm_per_count "$mpc"
    set_key belt_speed_mm_s "$v"
    plant
    if confirm "Also measure the slow speed (slow_duty_pct = $(get slow_duty_pct) %, the slowdown beat), 3 s run?"; then
        sed "s/^motor_duty_pct *= *[0-9.]*/motor_duty_pct = $(get slow_duty_pct)/" "$CONF" > "$ROOT/build/calibrate-slow.conf"
        plant "$ROOT/build/calibrate-slow.conf"
        read -r e0 e1 e2 e3 < <(run_jog)
        if [ "$PLANT" = pi ]; then set_key slow_speed_mm_s "$(calc "(($e2 - $e1) % 4294967296) * $mpc")"
        else echo "  (simulation: the speed does not follow the duty, kept slow_speed_mm_s)"; fi
        plant
    fi
}

step_servo() {
    local pin home div w
    echo "== servo: the gate's home and divert pulse widths"
    pin=$(get pin_servo); home=$(get servo_home_us); div=$(get servo_divert_us)
    if [ "$PLANT" = sim ]; then echo "  (simulation: no servo, skipped)"; return 0; fi
    echo "Home = paddle clear of the belt; divert = paddle across the belt. Now: home $home us, divert $div us."
    echo "MG90S range is about 500..2500 us. Keep fingers out of the paddle's path."
    confirm "Try pulse widths on the servo now? (lineplant stops while you do)" || { echo "  skipped"; return 0; }
    r "slay -f -s TERM lineplant 2>/dev/null; sleep 0.5"
    local cmd=servo; [ "$(get servo_drive)" = pulse ] && cmd=servopulse
    for which in home divert; do
        while :; do
            w=$(ask "  $which pulse width to try, in us (blank = keep $([ $which = home ] && echo "$home" || echo "$div")):")
            [ -z "$w" ] && break
            num "$w" || continue
            r "bin/gpiotool $cmd $pin $w" || true
            [ $which = home ] && home=$w || div=$w
        done
    done
    r "bin/gpiotool $cmd $pin $home" >/dev/null || true
    set_key servo_home_us "$home"
    set_key servo_divert_us "$div"
    plant
}

step_swing() {
    local out ms
    echo "== swing: time from the divert command until the paddle is across the belt"
    # The gate arm is mounted above both beams, so a normal run never breaks the
    # gate beam with the paddle. That also means the beam cannot time a swing:
    # by default the time is entered by hand. SWING_BEAM=1 keeps the beam path
    # for a gate whose paddle does cross the beam.
    if [ "$PLANT" = pi ] && [ "${SWING_BEAM:-0}" = 1 ] && confirm "Does the paddle break the gate beam when it swings out (no box on the belt)?"; then
        plc clear
        plc swing=600
        sleep 1.5
        out=$(r "grep '^gate swing' /dev/plc" || true)
        if [ -n "$out" ]; then
            echo "  $out"
            ms=$(echo "$out" | sed -n 's/^gate swing *\([0-9.]*\) ms.*/\1/p')
        else echo "  the gate beam did not see the paddle within 1 s"; fi
    fi
    if [ -z "${ms:-}" ]; then
        echo "  Manual entry. Film the paddle side on with the phone's slow motion (240 fps if it has it)."
        if [ "$PLANT" = pi ]; then
            while confirm "Swing the paddle out for 600 ms now?"; do plc swing=600; sleep 1.5; done
        fi
        echo "  Count the frames from the paddle's first movement until it is across the belt."
        echo "  ms = frames x 1000 / fps (at 240 fps, frames x 4.17)."
        ms=$(ask "Swing time in ms, manual entry from the phone slow-motion count (blank = keep $(get gate_swing_ms)):")
        num "$ms" || { echo "  kept gate_swing_ms = $(get gate_swing_ms)"; return 0; }
    fi
    set_key gate_swing_ms "$ms"
    plant
}

step_gate() {
    local out mm
    echo "== gate: arrival beam to gate (sensor_to_gate_mm), measured by the encoder"
    echo "The gate beam must sit at the gate's divert point. Put one box on the belt upstream of the"
    echo "arrival beam. The belt will run until the box has passed the gate beam (at most 10 s)."
    if confirm "Run the belt now?"; then
        plc clear
        [ "$PLANT" = sim ] && plc box
        plc jog=10000
        for _ in $(seq 1 24); do
            sleep 0.5
            out=$(r "grep '^beam to beam' /dev/plc" || true)
            [ -n "$out" ] && break
        done
        plc jog=0
        if [ -n "$out" ]; then echo "  $out"; mm=$(echo "$out" | sed -n 's/^beam to beam *\([0-9.]*\) mm.*/\1/p'); fi
        [ -n "${mm:-}" ] || echo "  no box went through both beams (pi-check.sh shows whether each beam reads)"
    fi
    if [ -z "${mm:-}" ]; then
        mm=$(ask "Arrival beam to gate by tape measure, in mm (blank = keep $(get sensor_to_gate_mm)):")
        num "$mm" || { echo "  kept sensor_to_gate_mm"; return 0; }
    fi
    set_key sensor_to_gate_mm "$mm"
    plant
}

step_infeed() {
    local v
    echo "== infeed: tape measure"
    v=$(ask "Belt length before the arrival beam, from where a box is set down, in mm (blank = keep $(get infeed_mm)):")
    num "$v" && set_key infeed_mm "$v"
    v=$(ask "Arrival beam to the belt's end, in mm (blank = keep belt_len_mm = $(get belt_len_mm)):")
    if num "$v"; then set_key belt_len_mm "$(calc "$v + 0")"; fi
}

if [ "${1:-}" = set ]; then
    shift
    for kv in "$@"; do set_key "${kv%%=*}" "${kv#*=}"; done
    exit 0
fi
if [ "$PLANT" = bench ]; then
    STEPS=${*:-servo}
    for s in $STEPS; do
        [ "$s" = servo ] || { echo "PLANT=bench: the belt is simulated on the bench rig, so only the servo step applies (not $s)"; exit 2; }
    done
else STEPS=${*:-turns travel servo swing gate infeed}; fi
for s in $STEPS; do declare -F "step_$s" >/dev/null || { echo "unknown step $s (turns travel servo swing gate infeed, or set)"; exit 2; }; done
[ "$QNX_BOARD" = pi ] && qnx_root
r "test -x bin/lineplant" || { echo "the line is not deployed on $T: run QNX_BOARD=$QNX_BOARD qnx/deploy.sh"; exit 1; }
cp "$CONF" "$ROOT/build/line.conf.before-calibrate" 2>/dev/null || { mkdir -p "$ROOT/build"; cp "$CONF" "$ROOT/build/line.conf.before-calibrate"; }
trap 'r "echo jog=0 > /dev/plc; echo swing=0 > /dev/plc; slay -f -s TERM lineplant" >/dev/null 2>&1 || true' EXIT
plant
for s in $STEPS; do echo; "step_$s"; done
echo
echo "Changes to $CONF (the old file is $ROOT/build/line.conf.before-calibrate):"
diff "$ROOT/build/line.conf.before-calibrate" "$CONF" || true
[ "$CONF" = "$ROOT/config/line.conf" ] || exit 0
if [ "$PLANT" = bench ]; then
    # The rungs carry no servo numbers: only the Pi's line.conf needs the new end points.
    echo
    NEXT="QNX_BOARD=$QNX_BOARD PLANT=bench qnx/deploy.sh"
    echo "To put the servo's end points on the Pi:  $NEXT"
    if confirm "Run that now?"; then (cd "$ROOT" && eval "$NEXT" </dev/null); fi
    exit 0
fi
echo
echo "The rung programs carry sensor_to_gate_mm, belt_speed_mm_s, mm_per_count and gate_swing_ms"
echo "as constants. To rebuild them and put everything on the target:"
NEXT="python3 editor-projects/ldgen.py && CPU=$CPU qnx/build-program.sh gate_time && CPU=$CPU qnx/build-program.sh gate_position && QNX_BOARD=$QNX_BOARD qnx/deploy.sh"
echo "  $NEXT"
if confirm "Run that now?"; then (cd "$ROOT" && eval "$NEXT" </dev/null); fi
