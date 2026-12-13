#!/bin/bash
# The termination in a kernel trace from qnx/trace/capture.sh, as text.
#   qnx/trace/timeline.sh build/trace/termination-<time>.kev
# Runs the SDP's traceprinter on the host (writes <file>.trace.txt beside the .kev), then
# qnx/trace/timeline.py on that: who sends lineplant's messages at what priority, and the
# termination in microseconds from linekill's SignalKill().
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_sdp
K=${1:?usage: qnx/trace/timeline.sh <file.kev>}
traceprinter -f "$K" -o "${K%.kev}.trace.txt"
python3 -I "$ROOT/qnx/trace/timeline.py" "${K%.kev}.trace.txt"
