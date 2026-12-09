#!/bin/bash
# Other people's OpenPLC programs on the QNX target: fetch at pinned commits,
# compile with the OpenPLC Editor, build with q++, load into plc_main, play
# inputs and compare every output at every scan with cases/.
#
#   third-party/run.sh [program ...]       default: all of programs.tsv and the two controls
#   HOST=0            skip the same run on this machine's build of the runtime
#   OUT=<file>        where the result goes    default: build/third-party/result.txt
#   TP_TARGET_DIR     working folder on the target    default: /data/third-party
#   KEEP_REC=<folder> also copy the QNX recordings there (<program>.rec, every output at every scan),
#                     with run.txt, the result's first lines. The next run deletes build/third-party.
#
# Takes about 15 minutes: one program has a 10-minute timer. Stop the line
# first: both use the runtime's control socket.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
source "$ROOT/qnx/env.sh"
[ "$CPU" = x86_64 ] || { echo "only the x86_64 target has been tried" >&2; exit 2; }
[ -x "$OPENPLC_EDITOR" ] || { echo "OpenPLC Editor not found: set OPENPLC_EDITOR (qnx/local.env.example)" >&2; exit 1; }
qnx_target ""
qnx_sdp
HOST=${HOST:-1}
COMMIT=$(git -C "$ROOT" rev-parse --short HEAD)
[ -z "$(git -C "$ROOT" status --porcelain -- third-party qnx patches scripts)" ] || COMMIT+=" + uncommitted changes"
W="$ROOT/build/third-party"
OUT=${OUT:-$W/result.txt}
SRC=${THIRD_PARTY_DIR:-$HOME/.cache/openplc-qnx/third-party}
D=${TP_TARGET_DIR:-/data/third-party}
UD=${EDITOR_USER_DATA:-$ROOT/build/editor-user-data}
py() { python3 -I "$HERE/$1" "${@:2}"; }
field() { awk -F'\t' -v i="$1" -v n="$2" '$1 == i {print $n}' "$HERE/programs.tsv"; }

mapfile -t ALL < <(grep -v '^#' "$HERE/programs.tsv" | cut -f1)
CONTROLS=()
if [ $# -gt 0 ]; then ALL=("$@"); else CONTROLS=(control-conveyor control-garage); fi

ssh "${SSH_OPTS[@]}" "$T" 'pidin -f an | grep -E "bin/(linesup|plc_main|lineplant)" && exit 1; exit 0' ||
    { echo "a line is running on $T: stop it first (qnx/line-up.sh stop)" >&2; exit 1; }

"$ROOT/scripts/fetch-upstream.sh" > /dev/null
"$HERE/fetch.sh" "${ALL[@]}"
rm -rf "$W"
mkdir -p "$W"/{work,log,qnx/{bin,lib,programs,plans},host/{bin,programs,plans}} "$UD"
RT="$ROOT/build/src/openplc-runtime/core"
STRT="$ROOT/build/src/strucpp/src/runtime/include"

# The runtime, its control tool and the test plugin, for QNX and for this machine.
make -s -C "$ROOT/qnx/$VARIANT" -j8 stage > "$W/log/make.log" 2>&1 || { tail -20 "$W/log/make.log"; exit 1; }
cp "$ROOT/build/stage/x86_64/bin/"{plc_main,plcctl} "$W/qnx/bin/"
cp "$ROOT/build/stage/x86_64/lib/"* "$W/qnx/lib/"
PLUG=(-O2 -Wall -Wextra -std=gnu11 -fPIC -shared "-I$RT/src/drivers" "-I$RT/src/plc_app" "-I$RT/src/lib" "$HERE/trace_plugin.c")
qcc -Vgcc_ntox86_64 -D_QNX_SOURCE "${PLUG[@]}" -o "$W/qnx/trace_plugin.so"
echo "trace,./trace_plugin.so,1,1,./plan.txt," | tee "$W/qnx/plugins.conf" > "$W/host/plugins.conf"
if [ "$HOST" = 1 ]; then
    cmake -S "$ROOT/build/src/openplc-runtime" -B "$W/host/cmake" "-DCMAKE_C_FLAGS=-DOPENPLC_RUN_DIR='\"run\"'" "-DCMAKE_CXX_FLAGS=-DOPENPLC_RUN_DIR='\"run\"'" > "$W/log/host-cmake.log" 2>&1 &&
        cmake --build "$W/host/cmake" --target plc_main -j8 >> "$W/log/host-cmake.log" 2>&1 || { tail -20 "$W/log/host-cmake.log"; exit 1; }
    cp "$W/host/cmake/plc_main" "$W/host/bin/"
    gcc -O2 -o "$W/host/bin/plcctl" "$ROOT/qnx/tools/plcctl.c"
    gcc "${PLUG[@]}" -o "$W/host/trace_plugin.so"
fi

editor() { # <project> <log>: the Editor's own compiler. Give it a pipe, not a file (qnx/build-program.sh).
    "$OPENPLC_EDITOR" --cli compile "$1" --target "OpenPLC Runtime v4" --user-data "$UD" --json < /dev/null 2>&1 | cat > "$2" || true
    grep -q '"ok":true' "$2"
}
module() { # <c++ compiler> <c compiler> <generated folder> <objects> <output>: as qnx/common.mk and upstream's Makefile.strucpp do
    local f objs=() cxx=(-std=gnu++17 -O1 -fPIC -Wall -DSTRUCPP_THREADED -Wno-unknown-pragmas -Wno-deprecated-declarations "-I$STRT" "-I$RT/src/plc_app/include" "-I$3")
    mkdir -p "$4"
    for f in "$3"/*.cpp; do $1 "${cxx[@]}" -include iec_python.h -c "$f" -o "$4/$(basename "$f").o"; objs+=("$4/$(basename "$f").o"); done
    $1 "${cxx[@]}" -DSTRUCPP_SHIM_HAS_RETAIN -c "$RT/strucpp_runtime/runtime_v4_entry.cpp" -o "$4/entry.o"
    $2 -O2 -fPIC "-I$RT/src/plc_app" -c "$RT/src/plc_app/python_loader.c" -o "$4/python_loader.o"
    $1 -shared -fPIC -o "$5" "${objs[@]}" "$4/entry.o" "$4/python_loader.o"
}

declare -A HOW CASES BUILT
READY=()
for id in "${ALL[@]}" "${CONTROLS[@]}"; do
    base=${id#control-}
    CASES[$id]="$HERE/cases/$base.case"
    from="$SRC/$base/$(field "$base" 4)"
    p="$W/work/$id"
    mkdir -p "$p"
    cp -r "$from/project.json" "$from/pous" "$from/devices" "$p/"
    [ "$id" = "$base" ] || py control.py "$base" "$p"
    if editor "$p" "$W/log/$id-editor.log"; then HOW[$id]="as published"
    elif HOW[$id]=$(py adapt.py "$p" "$W/log/$id-editor.log") && editor "$p" "$W/log/$id-editor2.log"; then :
    else HOW[$id]="the Editor refused it: $(grep -m1 '^error' "$W/log/$id-editor.log" || echo "see $W/log")"; BUILT[$id]=no; continue; fi
    # The program itself must still be the published one.
    [ "$id" != "$base" ] || diff -r "$from/pous" "$p/pous" > /dev/null || { echo "$id: pous/ changed during the build" >&2; exit 1; }
    py check.py declared "${CASES[$id]}" "$p" > "$W/log/$id-declared.log" || { cat "$W/log/$id-declared.log"; exit 1; }
    g="$p/build/OpenPLC Runtime v4/src"
    rm -rf "$W/work/$id-gen"; mkdir -p "$W/work/$id-gen"
    cp "$g"/*.cpp "$g"/*.hpp "$g"/*.h "$W/work/$id-gen/"
    if ! module "q++ -Vgcc_ntox86_64_cxx" "qcc -Vgcc_ntox86_64" "$W/work/$id-gen" "$W/work/$id-qnx" "$W/qnx/programs/libplc_$id.so" > "$W/log/$id-qnx.log" 2>&1; then
        BUILT[$id]=no; HOW[$id]+="; q++ failed"; continue; fi
    [ "$HOST" = 0 ] || module g++ gcc "$W/work/$id-gen" "$W/work/$id-host" "$W/host/programs/libplc_$id.so" > "$W/log/$id-host.log" 2>&1
    py check.py plan "${CASES[$id]}" "rec/$id.rec" | tee "$W/qnx/plans/$id.plan" > "$W/host/plans/$id.plan"
    BUILT[$id]=yes
    READY+=("$id")
    echo "built $id (${HOW[$id]})"
done

# Play them on the target, and at the same time on this machine.
cp "$HERE/play.sh" "$W/qnx/"
ssh "${SSH_OPTS[@]}" "$T" "rm -rf $D; mkdir -p $D /data/plc/run"
scp -q -r "${SSH_OPTS[@]}" "$W"/qnx/* "$T:$D/"
echo "playing ${#READY[@]} programs"
STARTED=$(date '+%Y-%m-%d %H:%M %Z')
if [ "$HOST" = 1 ]; then sh "$HERE/play.sh" "$W/host" run/plc_runtime.socket "${READY[@]}" > "$W/host/play.txt" 2>&1 & fi
ssh "${SSH_OPTS[@]}" "$T" "LD_LIBRARY_PATH=$D/lib sh $D/play.sh $D /data/plc/run/plc_runtime.socket ${READY[*]}" > "$W/qnx/play.txt" 2>&1 || true
wait
scp -q -r "${SSH_OPTS[@]}" "$T:$D/rec" "$T:$D/plc_main.log" "$W/qnx/"

# Compare.
tried=0 published=0 ran=0 right=0 same=0 caught=0
{
for id in "${ALL[@]}" "${CONTROLS[@]}"; do
    echo
    if [ "$id" != "${id#control-}" ]; then echo "$id: ${id#control-} with one fault put in (third-party/control.py); the check must FAIL"
    else
        tried=$((tried + 1))
        echo "$id: https://github.com/$(field "$id" 2)/tree/$(field "$id" 3)/$(field "$id" 4 | sed 's/^\.$//')  ($(field "$id" 5), $(field "$id" 6))"
    fi
    echo "  project  ${HOW[$id]}"
    [ "${BUILT[$id]}" = yes ] || { echo "  QNX      not run"; continue; }
    [ "${HOW[$id]}" != "as published" ] || [ "$id" != "${id#control-}" ] || published=$((published + 1))
    r="$W/qnx/rec/$id.rec"
    if [ ! -f "$r" ]; then echo "  QNX      $(grep "^$id " "$W/qnx/play.txt" || echo "did not play")"; continue; fi
    [ "$id" != "${id#control-}" ] || ran=$((ran + 1))
    if v=$(py check.py compare "${CASES[$id]}" "$r"); then
        [ "$id" != "${id#control-}" ] || right=$((right + 1))
    else [ "$id" = "${id#control-}" ] || caught=$((caught + 1)); fi
    echo "$v" | sed '1s/^/  QNX      /; 2,$s/^/     /'
    echo "           scan overruns counted by OpenPLC: $(grep -o '"overruns":[0-9]*' "$W/qnx/rec/$id.stats" | cut -d: -f2 | paste -sd+)"
    if [ "$HOST" = 1 ]; then
        h="$W/host/rec/$id.rec"
        if [ ! -f "$h" ]; then echo "  host     $(grep "^$id " "$W/host/play.txt" || echo "did not play")"; continue; fi
        s=$(py check.py same "$r" "$h") && { [ "$id" != "${id#control-}" ] || same=$((same + 1)); }
        echo "  host     $(py check.py compare "${CASES[$id]}" "$h" | head -1 | cut -c1-4)  QNX and host recordings: $s"
    fi
done
} > "$W/body.txt"
{
echo "third-party programs on QNX: $tried tried, $published compiled exactly as published, $ran ran, $right with every output right at every scan"
[ "$HOST" = 0 ] || echo "same recording on this machine's build of the runtime: $same of $ran (behaviour only, no timing)"
[ ${#CONTROLS[@]} = 0 ] || echo "controls caught: $caught of ${#CONTROLS[@]}"
echo
echo "run        $STARTED, third-party/run.sh at commit $COMMIT"
echo "target     $(ssh "${SSH_OPTS[@]}" "$T" uname -a) (QEMU)"
echo "runtime    OpenPLC Runtime $(sed -n 's/^OPENPLC_TAG=//p' "$ROOT/scripts/upstream.env") + patches/openplc-runtime, one plc_main process for all programs: $(grep '^process' "$W/qnx/play.txt" || echo unknown)"
echo "compiler   OpenPLC Editor v4.4.0 command line, then q++"
cat "$W/body.txt"
} > "$OUT"
cat "$OUT"
if [ -n "${KEEP_REC:-}" ]; then
    mkdir -p "$KEEP_REC"
    cp "$W"/qnx/rec/*.rec "$KEEP_REC/"
    sed -n '1,/^compiler/p' "$OUT" > "$KEEP_REC/run.txt"
    echo "recordings kept in $KEEP_REC"
fi
[ "$right" = "$tried" ] && [ "$caught" = "${#CONTROLS[@]}" ]
