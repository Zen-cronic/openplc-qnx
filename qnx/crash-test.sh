#!/bin/bash
# Crash test: the runtime ends the way a crash ends it, not by kill -9, and the line
# must come to a stop and stay stopped until Start.
#   qnx/crash-test.sh [reps] [kind ...]     default: 3 reps of ABRT SEGV BUS STOP
# Kinds are linekill -s names. ABRT, SEGV and BUS are signals whose default action is a
# crash (abnormal end, a core file if the core limit allows one). STOP freezes the runtime:
# a hung runtime, caught by the supervisor's scan watchdog. KILL is the soak's terminate.
# Each run checks:
#   outputs latched off (linekill: time from the signal to the latch, by which path);
#   the simulated belt stopped (time to the plant tick that applied it);
#   held: belt stopped and supervisor SAFE_STATE now and 1 s later;
#   after Start (echo start > /dev/plc): supervisor OK and the belt running within 3 s.
# Start the line first, with no core files on the VM (its /data is smaller than a core):
#   CORE_LIMIT=0 qnx/line-up.sh start gate_position
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target ""
REPS=${1:-3}; shift || true
KINDS=("$@"); [ ${#KINDS[@]} -eq 0 ] && KINDS=(ABRT SEGV BUS STOP)
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }
st() { curl -s -m 2 "http://$QNX_TARGET_IP:${HMI_PORT:-8080}/api/state" | python3 -c '
import json,sys
try: s=json.load(sys.stdin); print(("run" if s["belt"]["running"] else "stop"), s["supervisor"]["state"], s["plc"]["state"])
except Exception: print("? ? ?")'; }
T0=$(date +%s.%N)
say() { printf '[%s +%6.2fs] %s\n' "$(date +%H:%M:%S)" "$(echo "$(date +%s.%N) - $T0" | bc)" "$*"; }
pass=0; fail=0
for k in "${KINDS[@]}"; do
  for n in $(seq 1 "$REPS"); do
    # precondition: line running
    for i in $(seq 1 30); do [ "$(st)" = "run OK RUNNING" ] && break; r "echo start > /dev/plc"; sleep 0.5; done
    if [ "$(st)" != "run OK RUNNING" ]; then say "FAIL  $k run $n: line not running before the test ($(st))"; fail=$((fail+1)); continue; fi
    say "== $k run $n"
    out=$(r "bin/linekill -s $k -t 10000 -w 10000" 2>&1)
    while IFS= read -r l; do say "  $l"; done <<< "$out"
    sl=$(r "tail -4 sup.log" 2>&1 | grep -E 'stopped|exited|stalled' | tail -1)
    say "  ${sl#*] }"
    ok=1
    echo "$out" | grep -q 'outputs safe .* (motor off, gate closed)' && say "  PASS  outputs latched off" || { say "  FAIL  outputs latched off"; ok=0; }
    echo "$out" | grep -q 'simulated belt stopped' && say "  PASS  belt stopped" || { say "  FAIL  belt stopped"; ok=0; }
    a=$(st); sleep 1; b=$(st)
    if [ "${a% *}" = "stop SAFE_STATE" ] && [ "${b% *}" = "stop SAFE_STATE" ]; then say "  PASS  held until Start (now and 1 s later: $a / $b)"
    else say "  FAIL  held until Start ($a / $b)"; ok=0; fi
    r "echo start > /dev/plc"; t1=$(date +%s%N); got=
    for i in $(seq 1 30); do [ "$(st)" = "run OK RUNNING" ] && { got=1; break; }; sleep 0.1; done
    if [ -n "$got" ]; then say "  PASS  running after Start ($(( ($(date +%s%N) - t1) / 1000000 )) ms to see it)"
    else say "  FAIL  running after Start ($(st))"; ok=0; fi
    [ $ok = 1 ] && pass=$((pass+1)) || fail=$((fail+1))
  done
done
say "crash test: $pass passed, $fail failed"
[ $fail = 0 ]
