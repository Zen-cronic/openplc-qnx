#!/bin/bash
# One termination of the runtime, as QNX's instrumented kernel records it.
#   qnx/trace/capture.sh [target-ip]      needs the line running (qnx/line-up.sh start gate_position)
#   QNX_TRACE=0                           do nothing (prints so and exits 0)
#   TRACE_S=2                             how long tracelogger logs, in seconds
# On the target: tracelogger (wide events, interrupts left out) logs into /dev/shmem for
# TRACE_S seconds; 0.8 s in, bin/linekill --brief terminates the runtime with kill -9.
# The .kev comes back to build/trace/termination-<time>.kev (open it in the QNX Toolkit
# for VS Code's System Profiler, or qnx/trace/timeline.sh <file>), with linekill's own
# line beside it, and is removed from the target. The SDP's tracelogger is copied to
# $QNX_TARGET_DIR/bin if the image has none; it is never committed.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/qnx/env.sh"
if [ "${QNX_TRACE:-1}" = 0 ]; then echo "trace capture off (QNX_TRACE=0)"; exit 0; fi
qnx_target "${1:-}"
qnx_sdp
S=${TRACE_S:-2}
D=$QNX_TARGET_DIR
OUT="$ROOT/build/trace"; mkdir -p "$OUT"
NAME=termination-$(date +%Y%m%d-%H%M%S)
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $D && $*"; }
r "pidin -f an | grep -q bin/plc_main" || { echo "the line is not running: qnx/line-up.sh start gate_position"; exit 1; }
if ! r "command -v tracelogger >/dev/null || test -x bin/tracelogger"; then
    scp -q "${SSH_OPTS[@]}" "$QNX_TARGET/$CPU/usr/sbin/tracelogger" "$T:$D/bin/"
fi
TL=$(r "command -v tracelogger || echo $D/bin/tracelogger")
r "rm -f /dev/shmem/$NAME.kev
($TL -w -F2 -s $S -f /dev/shmem/$NAME.kev > /dev/shmem/$NAME.tl 2>&1 &)
sleep 0.8; bin/linekill --brief > /dev/shmem/$NAME.kill 2>&1; sleep $S
i=0; while pidin -f an | grep -q tracelogger && [ \$i -lt 50 ]; do sleep 0.2; i=\$((i + 1)); done
cat /dev/shmem/$NAME.kill; cat /dev/shmem/$NAME.tl; ls -l /dev/shmem/$NAME.kev" | tee "$OUT/$NAME.txt"
scp -q "${SSH_OPTS[@]}" "$T:/dev/shmem/$NAME.kev" "$OUT/"
r "rm -f /dev/shmem/$NAME.kev /dev/shmem/$NAME.kill /dev/shmem/$NAME.tl"
echo "trace: $OUT/$NAME.kev ($(du -h "$OUT/$NAME.kev" | cut -f1)); linekill's line in $OUT/$NAME.txt"
