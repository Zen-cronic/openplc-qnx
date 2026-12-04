#!/bin/bash
# Fetch the pinned upstream sources into build/src/ and apply patches/.
#
#   scripts/fetch-upstream.sh           fetch if missing, then check the pins
#   scripts/fetch-upstream.sh --clean   delete build/src/ and fetch again
#
# OPENPLC_MIRROR / STRUCPP_MIRROR / RPI_SAMPLES_MIRROR may point at a local clone to fetch from
# instead of GitHub (the commit pins are still checked).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/scripts/upstream.env"
SRC="$ROOT/build/src"

if [ "${1:-}" = "--clean" ]; then rm -rf "$SRC"; fi
mkdir -p "$SRC"

# fetch <dir> <url> <commit>: a shallow clone of exactly one commit.
fetch() {
    local dir=$1 url=$2 commit=$3
    if [ -d "$dir/.git" ]; then
        local have
        have=$(git -C "$dir" rev-parse HEAD)
        if [ "$have" != "$commit" ]; then
            echo "error: $dir is at $have, pinned $commit; run with --clean" >&2
            exit 1
        fi
        return 0
    fi
    echo "== fetch $url @ $commit"
    git init -q "$dir"
    git -C "$dir" remote add origin "$url"
    git -C "$dir" fetch -q --depth 1 origin "$commit"
    git -C "$dir" -c advice.detachedHead=false checkout -q FETCH_HEAD
    test "$(git -C "$dir" rev-parse HEAD)" = "$commit"
}

# fetch_path <dir> <url> <commit> <path>: one folder of one commit (a partial,
# sparse clone: only that folder's files are downloaded).
fetch_path() {
    local dir=$1 url=$2 commit=$3 path=$4
    if [ -d "$dir/.git" ]; then
        local have
        have=$(git -C "$dir" rev-parse HEAD)
        if [ "$have" != "$commit" ]; then
            echo "error: $dir is at $have, pinned $commit; run with --clean" >&2
            exit 1
        fi
        return 0
    fi
    echo "== fetch $url @ $commit ($path only)"
    git init -q "$dir"
    git -C "$dir" remote add origin "$url"
    git -C "$dir" sparse-checkout set --no-cone "/$path/"
    git -C "$dir" fetch -q --depth 1 --filter=blob:none origin "$commit"
    git -C "$dir" -c advice.detachedHead=false checkout -q FETCH_HEAD
    test "$(git -C "$dir" rev-parse HEAD)" = "$commit"
}

# apply_patches <dir> <patch dir>: apply the numbered patches in order, once.
# The series applied is recorded in .git/patch-series. When the series has
# changed (a patch was added, revised or renamed), the tree goes back to the
# pinned commit and the whole series is applied again, so an older build/src
# never needs --clean. build/src is fetched, not edited: local edits there
# are discarded.
apply_patches() {
    local dir=$1 pdir=$2 p want have
    want=$(for p in "$pdir"/[0-9][0-9][0-9][0-9]-*.patch; do [ -e "$p" ] && basename "$p" && cat "$p"; done | git hash-object --stdin)
    have=$(cat "$dir/.git/patch-series" 2>/dev/null || true)
    if [ "$want" = "$have" ]; then
        echo "   patch series already applied"
        return 0
    fi
    git -C "$dir" checkout -q -- .
    for p in "$pdir"/[0-9][0-9][0-9][0-9]-*.patch; do
        [ -e "$p" ] || continue
        git -C "$dir" apply "$p"
        echo "   applied: $(basename "$p")"
    done
    echo "$want" > "$dir/.git/patch-series"
}

fetch "$SRC/openplc-runtime" "${OPENPLC_MIRROR:-$OPENPLC_URL}" "$OPENPLC_COMMIT"
echo "== patch openplc-runtime ($OPENPLC_TAG)"
apply_patches "$SRC/openplc-runtime" "$ROOT/patches/openplc-runtime"

fetch "$SRC/strucpp" "${STRUCPP_MIRROR:-$STRUCPP_URL}" "$STRUCPP_COMMIT"
test -f "$SRC/strucpp/src/runtime/include/iec_types.hpp"

fetch_path "$SRC/rpi-hw-samples" "${RPI_SAMPLES_MIRROR:-$RPI_SAMPLES_URL}" "$RPI_SAMPLES_COMMIT" "$RPI_SAMPLES_PATH"
test -f "$SRC/rpi-hw-samples/$RPI_SAMPLES_PATH/sys/rpi_gpio.h"

echo "== upstream ready in $SRC"
git -C "$SRC/openplc-runtime" diff --stat | tail -1
