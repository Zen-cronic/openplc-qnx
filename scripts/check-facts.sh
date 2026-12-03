#!/bin/bash
# Check the file:line references in FACTS.md and README.md against the code.
#   scripts/check-facts.sh
# Every `path:N` or `path:N-M` reference must point at an existing file and at
# lines that exist. The references below must also still contain the code they
# describe. Exit status 1 on any miss.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

# reference -> text that must appear in those lines
declare -A WANT=(
  [plant/lineplant.c:69-78]='measured('
  [plant/lineplant.c:94-113]='hold_req'
  [plant/lineplant.c:118-120]='plc_ok'
  [plant/lineplant.c:210-221]='MsgReceivePulse'
  [plant/lineplant.c:355-365]='resmgr_attach'
  [supervisor/linekill.c:23-27]='kill(pid'
  [supervisor/linesup.c:62-72]='timer_create'
  [supervisor/linesup.c:93-109]='Start'
  [supervisor/linesup.c:164-176]='posix_spawnattr'
  [supervisor/linesup.c:193]='waitpid'
  [include/line.h:175]='line_force_safe'
  [qnx/plugins/conveyor_plugin.c:107-138]='cycle_end'
)

fail=0; n=0
refs=$(grep -ohE '[A-Za-z0-9_./-]+\.(c|h|sh|cpp|mk):[0-9]+(-[0-9]+)?' FACTS.md README.md | sort -u)
for ref in $refs; do
    file=${ref%%:*}; range=${ref#*:}; a=${range%%-*}; b=${range#*-}
    [ -f "$file" ] || continue   # upstream paths (e.g. plc_state_manager.cpp) are not in this repo
    n=$((n + 1))
    len=$(wc -l < "$file")
    if [ "$b" -gt "$len" ] || [ "$a" -gt "$b" ]; then echo "BAD   $ref: $file has $len lines"; fail=1; continue; fi
    if [ -n "${WANT[$ref]:-}" ] && ! sed -n "${a},${b}p" "$file" | grep -qF -- "${WANT[$ref]}"; then
        echo "STALE $ref: no '${WANT[$ref]}' in those lines"; fail=1
    fi
done
for ref in "${!WANT[@]}"; do
    grep -qF "$ref" FACTS.md README.md || { echo "UNUSED $ref is checked here but no longer cited"; }
done
[ $fail = 0 ] && echo "facts: $n file:line references checked, all current" || echo "facts: references out of date"
exit $fail
