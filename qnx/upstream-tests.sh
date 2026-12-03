#!/bin/bash
# Hook for the summary line "upstream tests on QNX: N of M pass".
# PENDING: OpenPLC Runtime's own C tests (tests/*.c, tests/host/*.cpp in the
# fetched tree) are not yet built or run on QNX. When they are, this script
# builds them with q++, runs them on the target and writes the summary to
# build/upstream-tests.txt, which the README and the demo read.
ROOT=$(cd "$(dirname "$0")/.." && pwd)
if [ -f "$ROOT/build/upstream-tests.txt" ]; then cat "$ROOT/build/upstream-tests.txt"
else echo "upstream tests on QNX: pending (not run yet)"; fi
