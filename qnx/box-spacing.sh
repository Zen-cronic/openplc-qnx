#!/bin/bash
# How closely boxes can follow each other and still all be sorted.
# Starts the line with one program, then for each spacing places N boxes that
# far apart and reports what the plant judged each one. The spacing is set in
# seconds between placements; the script also reports it as measured: the time
# between the plant's "Box N placed" events and the gap on the belt between the
# boxes' leading edges (from /api/state).
#   qnx/box-spacing.sh [target-ip]
#   PROGRAM=gate_position       the program to run (gate_time works too)
#   SLOWDOWN=1                  the belt slows under each box, as in demo-sim beat 1 (0: full speed)
#   SPACINGS="3.2 2.4 1.3 0.8"  seconds between placements, one round each
#   N=3                         boxes per round
#   NO_DEPLOY=1                 use what is on the target (default: qnx/deploy.sh first)
#   EXPECT_ALL=1                exit 1 unless every box of every round is diverted
#   KEEP=1                      leave the line running
set -euo pipefail
PORT=${HMI_PORT:-8080}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
API="http://$QNX_TARGET_IP:$PORT/api"
PROGRAM=${PROGRAM:-gate_position}
SLOWDOWN=${SLOWDOWN:-1}
SPACINGS=${SPACINGS:-3.2 2.4 2.2 2.0 1.6 1.3 0.8 0.6}
N=${N:-3}
state() { curl -s --max-time 2 "$API/state"; }
post() { curl -s --max-time 2 -X POST --data "$1" "$API/command" >/dev/null; }
wait_for() {  # wait_for <jq expression> <seconds>
    local end=$(( $(date +%s) + $2 ))
    while [ "$(date +%s)" -le "$end" ]; do [ "$(state | jq -r "$1" 2>/dev/null)" = true ] && return 0; sleep 0.1; done
    return 1
}

[ -n "${NO_DEPLOY:-}" ] || "$ROOT/qnx/deploy.sh" "$QNX_TARGET_IP" | tail -1
QNX_TARGET_IP=$QNX_TARGET_IP "$ROOT/qnx/line-up.sh" start "$PROGRAM" | tail -1
wait_for ".plc.state == \"RUNNING\" and .plc.program == \"$PROGRAM\" and .belt.running" 10 || { echo "line did not come up"; exit 1; }
post "slowdown=$SLOWDOWN"
CONF=$(curl -s --max-time 2 "$API/config")
echo "program $PROGRAM, slowdown $SLOWDOWN, $N boxes per round, $(jq -r '"gate at \(.sensor_to_gate_mm) mm, belt \(.nominal_speed_mm_s) mm/s, boxes \(.box_len_mm) mm"' <<<"$CONF")"
BAD=0
for S in $SPACINGS; do
    wait_for '[.boxes[] | select(.lane == "belt")] | length == 0' 30 || { echo "boxes still on the belt"; exit 1; }
    sleep 1   # let the last gate hold of the round before end, so the first box of this round finds the rung idle
    first=$(( $(state | jq '[.boxes[].id] | max // 0') + 1 )); last=$(( first + N - 1 ))
    gaps=""
    for i in $(seq 1 "$N"); do
        post box
        # gap on the belt from the box before to this one, leading edge to leading edge, read
        # just after this placement (only while the box before is still on the belt)
        if [ "$i" -gt 1 ]; then
            id=$(( first + i - 1 ))
            g=$(state | jq -r --argjson a $((id - 1)) --argjson b "$id" \
                '([.boxes[] | select(.id == $a and .lane == "belt") | .pos_mm][0]) as $pa | ([.boxes[] | select(.id == $b) | .pos_mm][0]) as $pb | if $pa and $pb then ($pa - $pb | floor | tostring) else "?" end')
            gaps="$gaps ${g}mm"
        fi
        if [ "$i" -lt "$N" ]; then sleep "$S"; fi
    done
    wait_for "[.boxes[] | select(.id >= $first and .id <= $last and .result != \"pending\")] | length == $N" 30 || true
    doc=$(state)
    res=$(jq -r --argjson f "$first" --argjson l "$last" '[.boxes[] | select(.id >= $f and .id <= $l) | "\(.id) \(.result)"] | join(", ")' <<<"$doc")
    placed=$(jq -r --argjson f "$first" --argjson l "$last" '[.events[] | select(.text | test("^Box [0-9]+ placed")) | select((.text | capture("^Box (?<n>[0-9]+)").n | tonumber) as $n | $n >= $f and $n <= $l) | .t_ms] | unique | [range(1; length) as $i | (.[$i] - .[$i - 1])] | map(tostring + " ms") | join(" ")' <<<"$doc")
    nd=$(jq --argjson f "$first" --argjson l "$last" '[.boxes[] | select(.id >= $f and .id <= $l and .result == "diverted")] | length' <<<"$doc")
    # the gate opened for each box itself, and where by the encoder (mm from the gate)
    G=$(jq .sensor_to_gate_mm <<<"$CONF")
    own=$(jq -r --argjson f "$first" --argjson l "$last" --argjson g "$G" '[.boxes[] | select(.id >= $f and .id <= $l) | if .fired_at_mm == null then "-" else ((.fired_at_mm - $g) | round | if . >= 0 then "+\(.)" else tostring end) + " mm" end] | join(", ")' <<<"$doc")
    printf 'spacing %4ss: placed %s apart, gaps on the belt%s; %s of %s diverted (%s); gate opened for each at %s\n' "$S" "${placed:-?}" "$gaps" "$nd" "$N" "$res" "$own"
    [ "$nd" = "$N" ] || BAD=1
done
post slowdown=0
[ -n "${KEEP:-}" ] || QNX_TARGET_IP=$QNX_TARGET_IP "$ROOT/qnx/line-up.sh" stop >/dev/null
if [ -n "${EXPECT_ALL:-}" ]; then
    [ $BAD = 0 ] && echo "ALL BOXES DIVERTED" || { echo "SOME BOXES NOT DIVERTED"; exit 1; }
fi
