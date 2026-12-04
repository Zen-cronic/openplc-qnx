#!/bin/bash
# OpenPLC's own scan timing on the target: one run with every CPU busy, then
# the same run with no load as the control.
#
#   qnx/scan-under-load.sh [target-ip]
#   RUN_S=600        length of each run in seconds (default 10 minutes)
#   RUNS="load idle" which runs, in order
#   LOAD_PRIO=9      cpuload's SCHED_RR priority (below the shell, far below the scan task)
#
# Needs the line running under linesup (KEEP=1 qnx/demo-sim.sh). Each run
# restarts the program with no load (outputs held, as for a program change) so
# the runtime's counters start from zero, starts the load, and reads the
# runtime's own STATS at the end.
#   late scans    the count the operator screen shows (plc.overruns): scans that
#                 started more than 1.5 times the scan period after the one
#                 before. The conveyor plugin counts them inside plc_main; read
#                 from /dev/plc, with lineplant's count of scans it received.
#   from STATS    the runtime's own numbers: scan_count, cycle_time (start to
#                 start, the scan period), cycle_latency (how late each scan
#                 started against its schedule) and OpenPLC's own overrun
#                 counter (scans that ended after their next start was due),
#                 which is a different rule and is not called "late" here.
# Output: build/scan-under-load.txt and a one-line summary per run.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
RUN_S=${RUN_S:-600}
RUNS=${RUNS:-load idle}
LOAD_PRIO=${LOAD_PRIO:-9}
OUT="$ROOT/build/scan-under-load.txt"
mkdir -p "$ROOT/build"
r() { ssh "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }

{
echo "== scan timing on $QNX_TARGET_IP, $(date '+%Y-%m-%d %H:%M:%S %Z'), runs of $RUN_S s: $RUNS"
r 'uname -a; pidin info | head -4'
r 'test -x bin/cpuload && pidin -f an | grep -q bin/plc_main' || { echo "line not running or bin/cpuload missing: run KEEP=1 qnx/demo-sim.sh"; exit 1; }
echo "-- runtime threads (pidin: prio f = SCHED_FIFO)"
r 'pidin -p plc_main'
r 'grep -E "SCHED_FIFO|base tick" plc_main.log | tail -4'
} | tee "$OUT"

for run in $RUNS; do
    {
    echo
    echo "== run: $run ($RUN_S s)"
    # Restart the program with no load running, so the runtime's counters
    # start at zero.
    r 'grep -q "^supervisor      OK" /dev/plc || { echo start > /dev/plc; sleep 1; }
       echo hold=3000 > /dev/plc; bin/plcctl STOP >/dev/null; i=0; while [ "$(bin/plcctl STATUS)" != STATUS:STOPPED ] && [ $i -lt 250 ]; do sleep 0.02; i=$((i+1)); done
       bin/plcctl START >/dev/null; i=0; while [ "$(bin/plcctl STATUS)" != STATUS:RUNNING ] && [ $i -lt 250 ]; do sleep 0.02; i=$((i+1)); done
       sleep 1; bin/plcctl STATUS; grep -E "^(plc|supervisor)" /dev/plc'
    if [ "$run" = load ]; then
        r "(bin/cpuload $LOAD_PRIO 0 $((RUN_S + 10)) > cpuload.log 2>&1 &); sleep 1; cat cpuload.log; pidin -f an | grep -q bin/cpuload" ||
            { echo "cpuload did not start"; exit 1; }
    fi
    echo "started $(date '+%H:%M:%S')"
    sleep $((RUN_S / 2))
    echo "-- CPU use at the midpoint (top)"
    r 'top -b -i 1 -d 2 2>/dev/null | head -12' || true
    sleep $((RUN_S - RUN_S / 2))
    stats=$(r 'bin/plcctl STATS' | sed 's/^STATS://')
    scans=$(r 'grep "^scans " /dev/plc' || true)
    late=$(echo "$scans" | sed -n 's/^scans *\([0-9]*\) since the program started, \([0-9]*\) late.*/\2 of \1/p')
    echo "ended $(date '+%H:%M:%S')"
    [ "$run" = load ] && r 'slay -f cpuload 2>/dev/null; true'
    echo "-- STATS (the runtime's own counters, microseconds)"
    echo "$stats"
    echo "-- /dev/plc (the conveyor plugin's late count, as on the operator screen)"
    echo "$scans"
    echo "$stats" | jq -r --arg run "$run" --arg s "$RUN_S" --arg late "${late:-?}" '.tasks[0] as $t | .dispatcher as $d |
      "SUMMARY \($run): \($t.scan_count) scans in \($s) s at a 10 ms period; late scans (more than 1.5x the period after the one before) \($late); " +
      "scan period min \($t.cycle_time_min / 1000) ms, max \($t.cycle_time_max / 1000) ms, avg \($t.cycle_time_avg / 1000) ms; " +
      "start latency vs schedule min \($t.cycle_latency_min / 1000) ms, max \($t.cycle_latency_max / 1000) ms, avg \($t.cycle_latency_avg / 1000) ms; " +
      "scan work max \($t.scan_time_max / 1000) ms; OpenPLC overrun counter (ended after the next start was due) \($t.overruns)"'
    } 2>&1 | tee -a "$OUT"
done
echo
grep '^SUMMARY' "$OUT"
