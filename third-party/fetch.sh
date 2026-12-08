#!/bin/bash
# Fetch the third-party programs in programs.tsv at their pinned commits.
#   third-party/fetch.sh [id ...]
# Only each project's own files (project.json, pous/, devices/) and the
# repository's licence are checked out, outside this repo, in $THIRD_PARTY_DIR
# (default: ~/.cache/openplc-qnx/third-party). They are data: nothing in them is run.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
DIR=${THIRD_PARTY_DIR:-$HOME/.cache/openplc-qnx/third-party}
mkdir -p "$DIR"
while IFS=$'\t' read -r id repo commit path _; do
    case $id in ''|\#*) continue ;; esac
    [ $# = 0 ] || [[ " $* " == *" $id "* ]] || continue
    d="$DIR/$id"
    if [ "$(git -C "$d" rev-parse HEAD 2>/dev/null)" != "$commit" ]; then
        rm -rf "${d:?}"
        git init -q "$d"
        # No hooks, no filters, no symlinks from the fetched tree.
        git -C "$d" config core.hooksPath /dev/null
        git -C "$d" config core.symlinks false
        git -C "$d" remote add origin "https://github.com/$repo.git"
        p="/$path"; [ "$path" = . ] && p=""
        git -C "$d" sparse-checkout set --no-cone "$p/project.json" "$p/pous/" "$p/devices/" "/LICENSE*"
        git -C "$d" fetch -q --depth 1 --filter=blob:none origin "$commit"
        git -C "$d" -c advice.detachedHead=false checkout -q FETCH_HEAD
    fi
    test "$(git -C "$d" rev-parse HEAD)" = "$commit"
    test -z "$(git -C "$d" status --porcelain)" || { echo "$id: $d has been edited; delete it and fetch again" >&2; exit 1; }
    test -f "$d/$path/project.json"
    echo "fetched $id: $repo @ ${commit:0:12}"
done < "$HERE/programs.tsv"
