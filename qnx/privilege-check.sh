#!/bin/bash
# What the runtime's user can and can't do, on the target (qnx/deploy.sh first).
#   qnx/privilege-check.sh [target-ip]
# 1. bin/privcheck: starts itself the way linesup starts plc_main (include/runas.h:
#    runtime_user from config/line.conf, PRIORITY 1-99 and MEM_LOCK) and tries what a
#    runtime needs and what it must not get; one PASS or FAIL per check.
# 2. If the line is running: plc_main's uid and thread priorities from pidin, its abilities
#    allowed to non-root (pidin abilities, column N), and /dev/plc's mode.
# With runtime_user = root, privcheck says so and skips its checks.
# QNX_SECPOL=1: on the image with a QNX security policy, the child starts as plc_main_t, the
#    runtime's security type, so the policy's limits are the ones checked.
#    Then, as root, privcheck --open /dev/plc started as hmi_server_t (allowed) and as
#    linesup_t (refused with EPERM): the policy, not the file mode, decides who opens it.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target "${1:-}"
RU=$(awk '$1 == "runtime_user" {print $3}' "$ROOT/config/line.conf"); RU=${RU:-plc}
echo "== privilege check on $T, $(date '+%Y-%m-%d %H:%M %Z'), runtime_user = $RU"
rc=0; ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && QNX_RUNTIME_TYPE=$( [ "${QNX_SECPOL:-0}" = 1 ] && echo plc_main_t ) bin/privcheck -u $RU" || rc=$?
if [ "${QNX_SECPOL:-0}" = 1 ]; then
    # Who may open /dev/plc is the policy's call (channel_connect:lineplant_t), not only its
    # file mode: started as root, which the mode lets in, hmi_server_t may and linesup_t may not.
    echo; echo '== /dev/plc by security type, as root (needs the line running)'
    ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && f=/tmp/privcheck-type.\$\$; c=0
on -T hmi_server_t bin/privcheck --open /dev/plc allowed > \$f 2>&1 || c=1; sed 's/^/hmi_server_t/' \$f
on -T linesup_t bin/privcheck --open /dev/plc refused > \$f 2>&1 || c=1; sed 's/^/linesup_t   /' \$f
rm -f \$f; exit \$c" || rc=$?
fi
ssh -n "${SSH_OPTS[@]}" "$T" "p=\$(pidin -f an | awk '/bin\/plc_main/ {print \$1; exit}')
if [ -z \"\$p\" ]; then echo 'line not running: no plc_main to show'; exit 0; fi
echo; echo '== the running runtime (pid '\$p')'
pidin -p \$p -F '%a %b %N %p %U %W %Y'
echo '   abilities allowed to non-root (N):'; pidin -p \$p abilities | awk 'NR > 2 && \$2 ~ /N/ {print \"     \" \$1}'
ls -l /dev/plc /dev/shmem/openplc_line"
exit $rc
