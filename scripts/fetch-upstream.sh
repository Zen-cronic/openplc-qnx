#!/bin/bash
# Fetch the pinned upstream sources into build/src/ and apply patches/.
#
#   scripts/fetch-upstream.sh           fetch if missing, then check the pins
#   scripts/fetch-upstream.sh --clean   delete build/src/ and fetch again
#
# OPENPLC_MIRROR / STRUCPP_MIRROR may point at a local clone to fetch from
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

# apply_patches <dir> <patch dir>: apply each numbered patch once, in order.
apply_patches() {
    local dir=$1 pdir=$2 p
    for p in "$pdir"/[0-9][0-9][0-9][0-9]-*.patch; do
        [ -e "$p" ] || continue
        if git -C "$dir" apply --reverse --check "$p" 2>/dev/null; then
            echo "   already applied: $(basename "$p")"
        else
            git -C "$dir" apply "$p"
            echo "   applied: $(basename "$p")"
        fi
    done
}

fetch "$SRC/openplc-runtime" "${OPENPLC_MIRROR:-$OPENPLC_URL}" "$OPENPLC_COMMIT"
echo "== patch openplc-runtime ($OPENPLC_TAG)"
apply_patches "$SRC/openplc-runtime" "$ROOT/patches/openplc-runtime"

fetch "$SRC/strucpp" "${STRUCPP_MIRROR:-$STRUCPP_URL}" "$STRUCPP_COMMIT"
test -f "$SRC/strucpp/src/runtime/include/iec_types.hpp"

echo "== upstream ready in $SRC"
git -C "$SRC/openplc-runtime" diff --stat | tail -1
