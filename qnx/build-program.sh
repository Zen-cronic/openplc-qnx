#!/bin/bash
# Compile an OpenPLC Editor project for QNX: the Editor CLI turns the drawn LD
# into C++ (LD -> ST -> STruC++), and q++ builds the program module.
#   qnx/build-program.sh <name>     editor-projects/<name>/<name> -> programs/<name>/
#                                    -> qnx/nto-<cpu>/build/programs/libplc_<name>.so
# Needs the OpenPLC Editor v4.4.0: open-plc-editor on PATH, or OPENPLC_EDITOR (qnx/env.sh).
set -euo pipefail
NAME=${1:?usage: build-program.sh <editor project name>}
CPU=${CPU:-x86_64}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
[ -x "$OPENPLC_EDITOR" ] || { echo "OpenPLC Editor not found: put open-plc-editor on PATH or set OPENPLC_EDITOR (qnx/local.env.example)"; exit 1; }
PROJ="$ROOT/editor-projects/$NAME/$NAME"
UD=${EDITOR_USER_DATA:-$ROOT/build/editor-user-data}
case $CPU in x86_64) VARIANT=nto-x86_64-o ;; aarch64le) VARIANT=nto-aarch64-le ;; *) echo "CPU?"; exit 2 ;; esac
test -f "$PROJ/project.json" || { echo "no Editor project at $PROJ"; exit 1; }
mkdir -p "$UD"
# The Editor's headless CLI re-executes itself; give it a pipe, not a file, for its output.
"$OPENPLC_EDITOR" --cli compile "$PROJ" --target "OpenPLC Runtime v4" --user-data "$UD" --json 2>&1 | cat > "$ROOT/build/editor-$NAME.log"
grep -q '"ok":true' "$ROOT/build/editor-$NAME.log" || { echo "Editor compile failed: $ROOT/build/editor-$NAME.log"; tail -20 "$ROOT/build/editor-$NAME.log"; exit 1; }
SRC="$PROJ/build/OpenPLC Runtime v4/src"
test -f "$SRC/generated.hpp" || { echo "Editor wrote no bundle in $SRC"; exit 1; }
mkdir -p "$ROOT/programs/$NAME"
rm -f "$ROOT/programs/$NAME"/*.cpp
cp "$SRC"/{generated.hpp,generated_debug.cpp,defines.h,c_blocks.h,program.st} "$SRC"/configuration.cpp "$SRC"/pou_*.cpp "$ROOT/programs/$NAME/"
qnx_sdp
"$ROOT/scripts/fetch-upstream.sh" >/dev/null
make -s -C "$ROOT/qnx/$VARIANT" "build/programs/libplc_$NAME.so" PROGRAMS="$NAME" 2>&1 | grep -v 'warning: \(overriding\|ignoring\)' || true
test -f "$ROOT/qnx/$VARIANT/build/programs/libplc_$NAME.so"
echo "built $NAME for $CPU: Editor LD -> ST -> C++ (STruC++) -> q++ -> libplc_$NAME.so"
