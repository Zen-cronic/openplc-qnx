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
# SAFEMODE and FREEZE end in OpenPLC's safe mode (a watchdog fault: the runtime restarts with
# no program, PLC state ERROR). SAFEMODE writes OpenPLC's fault marker (run/watchdog_fault) and
# terminates the runtime. FREEZE stops the whole VM for 3 s on the host (kill -STOP and -CONT
# of the QEMU process, QEMU_PID=<pid>), the way a laptop suspend does, so OpenPLC's own
# watchdog exits 42. Then, for both:
#   Start pressed while no program runs must leave the line held (supervisor: "Start ignored");
#   a program upload (copy the module into build/, plcctl START) must leave it held, now and 1 s later;
#   a new Start must run it.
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
    if [ "$k" = SAFEMODE ] || [ "$k" = FREEZE ]; then
      ok=1
      prog=$(r "grep '^plc ' /dev/plc" | sed -n 's/.*program //p')
      if [ "$k" = SAFEMODE ]; then
        r "echo 'crash-test: watchdog fault marker' > run/watchdog_fault"
        r "bin/linekill -s KILL" | while IFS= read -r l; do say "  $l"; done
      else
        [ -n "${QEMU_PID:-}" ] || { say "  FAIL  FREEZE needs QEMU_PID"; fail=$((fail+1)); continue; }
        say "  host: kill -STOP $QEMU_PID for 3.0 s"; kill -STOP "$QEMU_PID"; sleep 3; kill -CONT "$QEMU_PID"
      fi
      got=; for i in $(seq 1 100); do [ "$(r 'bin/plcctl STATUS' 2>/dev/null)" = STATUS:ERROR ] && { got=1; break; }; sleep 0.1; done
      fat=$(r "grep -o 'Watchdog: dispatcher stalled, no tick for [0-9]* ms' plc_main.log | tail -1")
      [ "$k" = FREEZE ] && say "  ${fat:-no watchdog line}"
      say "  $(r "tail -3 sup.log" | grep -E 'exited|stopped' | tail -1 | sed 's/^\[[0-9.]*\] //')"
      [ -n "$got" ] && say "  PASS  runtime back in safe mode (plcctl STATUS:ERROR), no program" || { say "  FAIL  safe mode not reached"; ok=0; }
      r "echo start > /dev/plc"; sleep 2; a=$(st)
      ig=$(r "tail -3 sup.log" | grep -c 'Start ignored')
      if [ "${a% *}" = "stop SAFE_STATE" ] && [ "$ig" -ge 1 ]; then say "  PASS  Start with no program: ignored, still held ($a)"
      else say "  FAIL  Start with no program ($a, 'Start ignored' lines: $ig)"; ok=0; fi
      up=$(r "rm -f build/libplc_*.so; cp programs/libplc_$prog.so build/; bin/plcctl START" 2>&1)
      say "  upload $prog: $up"
      sleep 2; a=$(st); sleep 1; b=$(st)
      if [ "$a" = "stop SAFE_STATE RUNNING" ] && [ "$b" = "stop SAFE_STATE RUNNING" ]; then say "  PASS  program running after the upload, outputs still held ($a / $b)"
      else say "  FAIL  after the upload ($a / $b)"; ok=0; fi
      r "echo start > /dev/plc"; got=
      for i in $(seq 1 30); do [ "$(st)" = "run OK RUNNING" ] && { got=1; break; }; sleep 0.1; done
      [ -n "$got" ] && say "  PASS  running after a new Start" || { say "  FAIL  running after a new Start ($(st))"; ok=0; }
      [ $ok = 1 ] && pass=$((pass+1)) || fail=$((fail+1))
      continue
    fi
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
