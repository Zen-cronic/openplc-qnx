#!/bin/bash
# The close-path evidence set on the QEMU target, in one command:
#   1. qnx/demo-sim.sh RUNS times with the defaults (I/O through devctl, outputs
#      made safe by lineplant when the runtime's /dev/plc link closes);
#   2. KILLS kills with every CPU busy (cpuload on both CPUs at SCHED_RR 9,
#      started 1.5 s before each kill; Start pressed between kills);
#   3. demo-sim.sh once with the close path off (QNX_SAFE_ON_CLOSE=0: only the
#      supervisor makes the outputs safe, after waitpid) and once on the old
#      shared-block path (QNX_IO_DEVCTL=0: no /dev/plc owner).
#   qnx/close-path-set.sh [target-ip]
#   RUNS=5 KILLS=10   NO_DEPLOY=1 (skip the build and copy before the first run)
# Output: build/close-path-set.txt (each run's PASS and FAIL lines, the linekill
# lines and its verdict, then the kill-time summary). The line is left stopped.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
RUNS=${RUNS:-5}
KILLS=${KILLS:-10}
OUT="$ROOT/build/close-path-set.txt"
LOGS="$ROOT/build/close-path-set"
mkdir -p "$LOGS"
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }
keep() { grep -E 'PASS|FAIL|BEATS|killed|simulated belt|plant tick|I/O through devctl|restarted as|NOT'; }
demo() {  # demo <name> [VAR=value ...]: one demo-sim run, its full log kept in build/close-path-set/
    local name=$1 log; shift
    log="$LOGS/${name//\//_}.log"
    echo; echo "== $name"
    env "$@" NO_DEPLOY=${DEPLOYED:-${NO_DEPLOY:-}} "$ROOT/qnx/demo-sim.sh" "$QNX_TARGET_IP" > "$log" 2>&1
    echo "   (exit $?)" >> "$log"
    keep < "$log"
    DEPLOYED=1
}

{
echo "== Close-path set: $(date '+%Y-%m-%d %H:%M %Z'), QEMU target $QNX_TARGET_IP ($(r 'uname -a' | cut -d' ' -f1-4)), openplc-qnx $(git -C "$ROOT" log -1 --format='"%s"')$(git -C "$ROOT" diff --quiet HEAD -- . ':!build' || echo ' plus uncommitted changes')"
for i in $(seq 1 "$RUNS"); do
    if [ "$i" = "$RUNS" ]; then demo "default run $i (QNX_IO_DEVCTL=1 QNX_SAFE_ON_CLOSE=1)" KEEP=1
    else demo "default run $i (QNX_IO_DEVCTL=1 QNX_SAFE_ON_CLOSE=1)"; fi
done

echo
echo "== $KILLS kills under CPU load ($(date '+%H:%M %Z')): cpuload on both CPUs at SCHED_RR 9 started 1.5 s before each kill; Start pressed between kills"
for i in $(seq 1 "$KILLS"); do
    if [ "$i" = 1 ]; then
        r '(bin/cpuload 9 0 8 > /dev/null 2>&1 &); sleep 0.3; echo "-- CPU use with the load running (top)"; top -b -i 1 -d 1 2>/dev/null | sed -n "2p;7,10p"; sleep 0.2
           pidin -f an | grep -q bin/cpuload && echo "  cpuload running"; bin/linekill -w 4000; slay -f cpuload 2>/dev/null; true'
    else
        r '(bin/cpuload 9 0 8 > /dev/null 2>&1 &); sleep 1.5; pidin -f an | grep -q bin/cpuload && echo "  cpuload running"; bin/linekill -w 4000; slay -f cpuload 2>/dev/null; true'
    fi
    r 'echo start > /dev/plc; i=0; while ! grep -q "^supervisor      OK" /dev/plc && [ $i -lt 50 ]; do sleep 0.1; i=$((i+1)); done; grep "^supervisor" /dev/plc' | sed 's/^/  after Start: /'
done

demo "QNX_SAFE_ON_CLOSE=0 (close path off: the supervisor makes the outputs safe after waitpid)" QNX_SAFE_ON_CLOSE=0
demo "QNX_IO_DEVCTL=0 (old path: the runtime maps the shared block; no /dev/plc owner)" QNX_IO_DEVCTL=0

echo
echo "== Summary"
stats() {  # stats <label> <file> <regex with one number in it>
    grep -oE "$3" "$2" | grep -oE '[0-9]+\.[0-9]+' | sort -n | awk -v l="$1" '
      { v[NR] = $1 } END { if (!NR) { print l ": none"; exit }
        m = NR % 2 ? v[(NR + 1) / 2] : (v[NR / 2] + v[NR / 2 + 1]) / 2
        printf "%s: %d kill%s, %.3f to %.3f ms, median %.3f ms\n", l, NR, NR == 1 ? "" : "s", v[1], v[NR], m }'
}
} > "$OUT.tmp" 2>&1
sed '/^== QNX_SAFE_ON_CLOSE=0/,$d' "$OUT.tmp" > "$OUT.close"
sed -n '/^== QNX_SAFE_ON_CLOSE=0/,$p' "$OUT.tmp" > "$OUT.sup"
cp "$OUT.tmp" "$OUT"
{
stats "close path on, kill -9 to the safe latch (lineplant's close handler)" "$OUT.close" 'outputs safe [0-9.]+ ms later \(motor off, gate (home|closed)\) by lineplant'
stats "close path on, kill -9 to the simulated belt stopping (the first plant tick after the latch)" "$OUT.close" 'simulated belt stopped \(motor off applied\) [0-9.]+ ms'
stats "close path off or no owner, kill -9 to the safe latch (the supervisor, after waitpid)" "$OUT.sup" 'outputs safe [0-9.]+ ms later \(motor off, gate (home|closed)\) by supervisor'
stats "close path off or no owner, kill -9 to the simulated belt stopping" "$OUT.sup" 'simulated belt stopped \(motor off applied\) [0-9.]+ ms'
echo "demo runs: $(grep -c 'ALL BEATS PASS' "$OUT.tmp") ALL BEATS PASS, $(grep -c 'SOME BEATS FAILED' "$OUT.tmp") SOME BEATS FAILED"
} >> "$OUT"
rm -f "$OUT.close" "$OUT.sup"
rm -f "$OUT.tmp"
r 'slay -f hmi-server linesup plc_main lineplant 2>/dev/null; true'
cat "$OUT"
