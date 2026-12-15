#!/bin/bash
# Check the file:line references in FACTS.md, README.md and the docs the README moved its detail to
# (docs/how-it-works.md, docs/raspberry-pi.md, docs/run.md) against the code.
#   scripts/check-facts.sh
# Every `path:N` or `path:N-M` reference must point at an existing file and at
# lines that exist. The references below must also still contain the code they
# describe. The French docs are checked too, then compared with the English ones figure by figure
# (scripts/check-fr.mjs, needs node). Exit status 1 on any miss.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
DOCS="FACTS.md README.md docs/how-it-works.md docs/raspberry-pi.md docs/run.md"
# The French versions cite the same lines
DOCS="$DOCS FACTS.fr.md README.fr.md docs/fr/how-it-works.md docs/fr/raspberry-pi.md docs/fr/run.md"

# reference -> text that must appear in those lines
declare -A WANT=(
  [plant/lineplant.c:100-109]='measured('
  [plant/lineplant.c:316-318]='safe_applied_ns'
  [plant/lineplant.c:262-285]='hold_req'
  [plant/lineplant.c:290-294]='plc_ok'
  [plant/lineplant.c:372-383]='MsgReceivePulse'
  [plant/lineplant.c:695-720]='resmgr_attach'
  [plant/lineplant.c:734]='RESMGR_PRIO'
  [plant/lineplant.c:427-455]='line_force_safe(s, SAFE_CLOSE)'
  [plant/lineplant.c:458-493]='DCMD_PLC_OUTPUTS'
  [plant/lineplant.c:53-58]='struct plc_ocb {'
  [supervisor/linekill.c:66-107]='kill(pid'
  [supervisor/linesup.c:73-83]='timer_create'
  [supervisor/linesup.c:127-143]='Start'
  [supervisor/linesup.c:246-260]='posix_spawnattr'
  [supervisor/linesup.c:255]='held_note = 0'
  [supervisor/linesup.c:277]='waitpid'
  [supervisor/linesup.c:279-286]='by_close'
  [include/line.h:229]='line_force_safe'
  [include/runas.h:42-54]='PROCMGR_AOP_ALLOW | PROCMGR_AOP_SUBRANGE'
  [include/runas.h:42-63]='POSIX_SPAWN_SETCRED'
  [supervisor/linesup.c:152-186]='runas_prepare'
  [supervisor/linesup.c:252-253]='runas_spawnattr'
  [plant/lineplant.c:705-719]='S_IFCHR | 0660'
  [hmi-server/hmi_server.c:319-328]='setuid(0)'
  [include/runas.h:70-79]='secpol_posix_spawnattr_settypeid'
  [include/runas.h:47]='procmgr_ability'
  [include/runas.h:62]='posix_spawnattr_setcred'
  [qnx/tools/privcheck.c:101]='procmgr_ability'
  [plant/lineplant.c:720]='resmgr_attach'
  [plant/lineplant.c:719]='secpol_attach'
  [include/secpol_attach.h:51]='fn(NULL, dpp'
  [qnx/line-up.sh:31]='on -T lineplant_t'
  [supervisor/linesup.c:93-100]='Start ignored'
  [plant/lineplant.c:209-251]='bench_tick'
  [plant/lineplant.c:415-422]='pi_io_safe()'
  [plant/pi_io.c:331-341]='write_pin(cfg->pin_motor_dir, 0)'
  [qnx/plugins/conveyor_plugin.c:159-215]='DCMD_PLC_OUTPUTS'
  [qnx/plugins/conveyor_plugin.c:44-59]='O_CLOEXEC'
  [qnx/plugins/conveyor_plugin.c:177]='1.5 * period_ns'
)

fail=0; n=0
refs=$(grep -ohE '[A-Za-z0-9_./-]+\.(c|h|sh|cpp|mk):[0-9]+(-[0-9]+)?' $DOCS | sort -u)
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
    grep -qF "$ref" $DOCS || { echo "UNUSED $ref is checked here but no longer cited"; }
done
[ $fail = 0 ] && echo "facts: $n file:line references checked, all current" || echo "facts: references out of date"
if command -v node > /dev/null; then node scripts/check-fr.mjs || fail=1; else echo "french: not compared, node is not installed"; fi
exit $fail
