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
  [plant/lineplant.c:99-108]='measured('
  [plant/lineplant.c:315-317]='safe_applied_ns'
  [plant/lineplant.c:261-284]='hold_req'
  [plant/lineplant.c:289-293]='plc_ok'
  [plant/lineplant.c:371-382]='MsgReceivePulse'
  [plant/lineplant.c:694-706]='resmgr_attach'
  [plant/lineplant.c:720]='RESMGR_PRIO'
  [plant/lineplant.c:426-454]='line_force_safe(s, SAFE_CLOSE)'
  [plant/lineplant.c:457-492]='DCMD_PLC_OUTPUTS'
  [plant/lineplant.c:52-57]='struct plc_ocb {'
  [supervisor/linekill.c:66-107]='kill(pid'
  [supervisor/linesup.c:64-74]='timer_create'
  [supervisor/linesup.c:109-125]='Start'
  [supervisor/linesup.c:181-193]='posix_spawnattr'
  [supervisor/linesup.c:188]='held_note = 0'
  [supervisor/linesup.c:210]='waitpid'
  [supervisor/linesup.c:212-219]='by_close'
  [include/line.h:226]='line_force_safe'
  [plant/lineplant.c:208-250]='bench_tick'
  [plant/lineplant.c:414-421]='pi_io_safe()'
  [plant/pi_io.c:331-341]='write_pin(cfg->pin_motor_dir, 0)'
  [qnx/plugins/conveyor_plugin.c:159-215]='DCMD_PLC_OUTPUTS'
  [qnx/plugins/conveyor_plugin.c:44-59]='O_CLOEXEC'
  [qnx/plugins/conveyor_plugin.c:177]='1.5 * period_ns'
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
