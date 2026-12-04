#!/bin/bash
# OpenPLC Runtime's own tests, built for QNX with the SDP and run on the target.
#
#   qnx/upstream-tests.sh               print the last summary (build/upstream-tests.txt)
#   qnx/upstream-tests.sh run [ip]      build, copy to the target, run, write the summary
#   qnx/upstream-tests.sh brief         the last result in one line, without the date
#
# What runs, from the pinned upstream tree (scripts/upstream.env):
#   tests/host/run.sh's TESTS list      the core host tests: plain C++17 programs, no framework.
#                                       Read from upstream's own run.sh, so the list stays in step.
#   tests/host/hmi/test_hmi_plugin.cpp  the HMI plugin's socket test (plain variant)
#   tests/host/hmi/test_hmi_bad_manifest.cpp, HMI_BAD=0..14
#                                       the 15 manifest variants, as tests/host/hmi/run.sh builds them
# Built the way upstream's scripts build them, with three QNX changes:
#   q++/qcc for the target instead of the host's c++/cc; -D_QNX_SOURCE (the
#   POSIX and BSD declarations glibc gives by default, the same define the port
#   builds plc_main with); -lsocket for the HMI tests (QNX keeps sockets in
#   libsocket). The HMI tests need the Editor's hmi_access.h (HMI_UNIT_DIR,
#   default: the Editor next to $OPENPLC_EDITOR).
#
# Not run, and why:
#   tests/*.c          Unity/CMock unit tests driven by Ceedling (project.yml). Ceedling,
#                      Unity and CMock are not in upstream's tree and not on this machine.
#   compile-hmi.sh checks in tests/host/hmi/run.sh
#                      they test the host-side HMI build script; a QNX target has no compiler.
#   ASan/UBSan variant of test_hmi_plugin; tests/pytest, integration, lifecycle, security, hmi_e2e
#                      Python or sanitizer runs of the web stack, which this port does not include.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SUMMARY="$ROOT/build/upstream-tests.txt"
if [ "${1:-}" = brief ]; then
    [ -f "$SUMMARY" ] || { echo "OpenPLC host tests: not run yet (qnx/upstream-tests.sh run)"; exit 1; }
    head -1 "$SUMMARY" | sed -n 's/^upstream tests on QNX: \([0-9]* of [0-9]*\) pass .*run on \([A-Za-z0-9 ]*\), .*/OpenPLC host tests: \1 pass on QNX 8.0 (\2)/p' | grep . ||
        { echo "OpenPLC host tests: summary not recognised: $(head -1 "$SUMMARY")"; exit 1; }
    exit 0
fi
if [ "${1:-}" != run ]; then
    if [ -f "$SUMMARY" ]; then head -1 "$SUMMARY"; else echo "upstream tests on QNX: not run yet (qnx/upstream-tests.sh run)"; fi
    exit 0
fi
source "$ROOT/qnx/env.sh"
qnx_target "${2:-}"
qnx_sdp
"$ROOT/scripts/fetch-upstream.sh" >/dev/null
source "$ROOT/scripts/upstream.env"
SRC="$ROOT/build/src/openplc-runtime"
OUT="$ROOT/build/upstream-tests/x86_64"
TDIR=${UPSTREAM_TESTS_DIR:-/data/upstream-tests}
HMI_UNIT_DIR=${HMI_UNIT_DIR:-$(dirname "${OPENPLC_EDITOR:-/nonexistent}")/resources/sources/hmi/unit}
CC_Q="qcc -Vgcc_ntox86_64"
CXX_Q="q++ -Vgcc_ntox86_64_cxx"
rm -rf "$OUT"; mkdir -p "$OUT/bin"
LOG="$OUT/build.log"; : > "$LOG"
built=(); notbuilt=()

cd "$SRC"
# Core host tests: upstream's flags (tests/host/run.sh), QNX compiler and define.
INCLUDES="-D_QNX_SOURCE -Icore/src/plc_app -Icore/src -I$QNX_TARGET/usr/include/python3.13"
while IFS= read -r entry; do
    test_src="${entry%%:*}"; deps="${entry#*:}"; name=$(basename "$test_src" .cpp)
    objs=(); ok=1
    for dep in ${deps//:/ }; do
        if [[ "$dep" == *.c ]]; then
            obj="$OUT/$name-$(basename "$dep" .c).o"
            # shellcheck disable=SC2086
            $CC_Q -std=gnu11 -Wall -Wextra -g $INCLUDES -c "$dep" -o "$obj" >> "$LOG" 2>&1 || ok=0
            objs+=("$obj")
        else objs+=("$dep"); fi
    done
    # shellcheck disable=SC2086
    if [ $ok = 1 ] && $CXX_Q -std=c++17 -Wall -Wextra -Wno-unused-parameter -g $INCLUDES "$test_src" "${objs[@]}" -o "$OUT/bin/$name" >> "$LOG" 2>&1
    then built+=("$name"); else notbuilt+=("$name"); fi
done < <(sed -n '/^TESTS=(/,/^)/p' tests/host/run.sh | grep '"' | tr -d ' "')

# HMI tests: tests/host/hmi/run.sh's flags, minus -pthread (implicit on QNX).
if [ -f "$HMI_UNIT_DIR/hmi_access.h" ]; then
    flags=(-D_QNX_SOURCE -g -O1 -Wall -Wextra -Werror -ffp-contract=off -I core/src/drivers/plugins/native/hmi
           -I core/src/drivers -I "$HMI_UNIT_DIR" "-DHMI_SOCKET_DIR=\"$TDIR/hmi-sock\"" "-DHMI_SOCKET_PATH=\"$TDIR/hmi-sock/hmi.socket\"")
    objs=(); hostobjs=(); ok=1
    for src in core/src/drivers/plugins/native/hmi/*.c tests/host/hmi/fake_access/hmi_access.c; do
        obj="$OUT/hmi-$(basename "$(dirname "$src")")-$(basename "${src%.c}").o"
        $CC_Q -std=c11 "${flags[@]}" -c "$src" -o "$obj" >> "$LOG" 2>&1 || ok=0
        objs+=("$obj"); case $src in *fake_access*) ;; *) hostobjs+=("$obj") ;; esac
    done
    if [ $ok = 1 ] && $CXX_Q -std=c++17 "${flags[@]}" tests/host/hmi/test_hmi_plugin.cpp "${objs[@]}" -o "$OUT/bin/test_hmi_plugin" -lsocket >> "$LOG" 2>&1
    then built+=(test_hmi_plugin); else notbuilt+=(test_hmi_plugin); fi
    for bad in $(seq 0 14); do
        n=test_hmi_bad_manifest-$bad
        if [ $ok = 1 ] && $CC_Q -std=c11 "${flags[@]}" -DHMI_BAD=$bad -c tests/host/hmi/fake_access/hmi_access_bad.c -o "$OUT/manifest-$bad.o" >> "$LOG" 2>&1 &&
            $CXX_Q -std=c++17 "${flags[@]}" -DHMI_BAD=$bad tests/host/hmi/test_hmi_bad_manifest.cpp "${hostobjs[@]}" "$OUT/manifest-$bad.o" -o "$OUT/bin/$n" -lsocket >> "$LOG" 2>&1
        then built+=("$n"); else notbuilt+=("$n"); fi
    done
else
    echo "HMI tests skipped: hmi_access.h not found in $HMI_UNIT_DIR (set HMI_UNIT_DIR or OPENPLC_EDITOR)" | tee -a "$LOG"
    notbuilt+=(test_hmi_plugin); for bad in $(seq 0 14); do notbuilt+=("test_hmi_bad_manifest-$bad"); done
fi
cd "$ROOT"
echo "built ${#built[@]}, not built ${#notbuilt[@]}${notbuilt[*]:+: ${notbuilt[*]}}"

# Run on the target, each in its own working directory, with a time limit.
ssh "${SSH_OPTS[@]}" "$T" "rm -rf $TDIR; mkdir -p $TDIR/bin $TDIR/hmi-sock"
scp -q "${SSH_OPTS[@]}" "$OUT"/bin/* "$T:$TDIR/bin/"
ssh "${SSH_OPTS[@]}" "$T" "cd $TDIR && uname -a > uname.txt
for t in bin/*; do n=\$(basename \$t); mkdir -p work/\$n; (cd work/\$n && \$OLDPWD/\$t > \$OLDPWD/\$n.log 2>&1 & p=\$!; i=0
  while kill -0 \$p 2>/dev/null && [ \$i -lt 600 ]; do sleep 0.1; i=\$((i+1)); done
  if kill -0 \$p 2>/dev/null; then kill -9 \$p; echo \"\$n TIMEOUT\"; else wait \$p; echo \"\$n exit \$?\"; fi); done > results.txt"
scp -q "${SSH_OPTS[@]}" "$T:$TDIR/results.txt" "$T:$TDIR/uname.txt" "$OUT/"
mkdir -p "$OUT/logs"; scp -q "${SSH_OPTS[@]}" "$T:$TDIR/*.log" "$OUT/logs/"

pass=$(grep -c ' exit 0$' "$OUT/results.txt" || true)
ran=$(wc -l < "$OUT/results.txt")
total=$(( ${#built[@]} + ${#notbuilt[@]} ))
{
echo "upstream tests on QNX: $pass of $total pass (OpenPLC Runtime $OPENPLC_TAG tests/host, built with q++ for x86_64, run on QEMU, $(date '+%Y-%m-%d'))"
echo
echo "target: $(cat "$OUT/uname.txt")"
echo "upstream: $OPENPLC_URL @ $OPENPLC_COMMIT ($OPENPLC_TAG) + patches/openplc-runtime"
echo "built $(( ${#built[@]} )) of $total; ran $ran; passed $pass"
echo
sed 's/ exit 0$/  PASS/; s/ exit \([1-9][0-9]*\)$/  FAIL (exit \1)/; s/ TIMEOUT$/  FAIL (timeout 60 s)/' "$OUT/results.txt"
for n in "${notbuilt[@]}"; do echo "$n  NOT BUILT (see build/upstream-tests/x86_64/build.log)"; done
echo
echo "Not run: tests/*.c (Unity/CMock under Ceedling, which is not in upstream's tree or on this machine);"
echo "the compile-hmi.sh checks in tests/host/hmi/run.sh (host build script); the ASan/UBSan variant;"
echo "the Python test suites (the port does not include the web stack)."
} > "$SUMMARY"
cat "$SUMMARY"
for f in "$OUT"/logs/*.log; do
    n=$(basename "$f" .log)
    grep -q "^$n exit 0$" "$OUT/results.txt" || { echo; echo "== $n"; tail -20 "$f"; }
done
