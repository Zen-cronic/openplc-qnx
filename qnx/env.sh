# Settings shared by the qnx/*.sh scripts. Sourced, not run.
#
# Every value can be set in the environment. To keep your own values out of
# the repo, put them in qnx/local.env (ignored by git; see qnx/local.env.example).
#
#   QNX_BOARD          vm (the QEMU target) or pi (the Raspberry Pi 5)    default: vm
#   QNX_SDP            the QNX SDP 8.0 install, where qnxsdp-env.sh lives   default: $HOME/qnx800
#   QNX_TARGET_IP      the QEMU target's address                           required by deploy and demo scripts
#   QNX_TARGET_USER    the user the scripts log in as                       default: root
#   QNX_KNOWN_HOSTS    a separate known_hosts file for the target, if you   default: none (your usual known_hosts)
#                      keep one (QEMU images get a new host key on rebuild)
#   OPENPLC_EDITOR     the OpenPLC Editor v4.4.0 executable (the extracted  default: open-plc-editor on PATH
#                      AppImage's open-plc-editor)
#   QNX_TARGET_DIR     where the line lives on the target                   default: /data/plc
#
# With QNX_BOARD=pi these replace the target settings above (so one local.env
# keeps both the VM and the Pi):
#   QNX_PI_HOST        the Pi's address                                    default: qnxpi.local
#   QNX_PI_USER        the user the scripts log in as                      default: qnxuser (the QSTI's user)
#                      The line itself needs root (lineplant attaches /dev/plc), so set root once
#                      root's SSH key is in place (README, "On the Raspberry Pi 5").
#   QNX_PI_KNOWN_HOSTS a separate known_hosts file for the Pi              default: $HOME/.ssh/known_hosts_qnxpi
#   QNX_PI_DIR         where the line lives on the Pi                      default: /data/plc
# and CPU becomes aarch64le, PLANT becomes pi unless it is set.
#
#   PLANT              what lineplant drives: sim (the simulated conveyor), pi (a real
#                      belt: encoder, DRV8871, servo, beams) or bench (the bench rig:
#                      the belt simulated on the Pi; the LED for the motor, the gate
#                      servo and both beams real). pi and bench need QNX_BOARD=pi.
#                      default: sim on the VM, pi on the Pi
#   QNX_BOARD=pi PLANT=bench qnx/deploy.sh   writes plant = bench into the Pi's line.conf

_qnx_env_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck disable=SC1091
[ -f "$_qnx_env_dir/local.env" ] && source "$_qnx_env_dir/local.env"

QNX_BOARD=${QNX_BOARD:-vm}
QNX_SDP=${QNX_SDP:-$HOME/qnx800}
case $QNX_BOARD in
vm)
    QNX_TARGET_IP=${QNX_TARGET_IP:-}
    QNX_TARGET_USER=${QNX_TARGET_USER:-root}
    QNX_KNOWN_HOSTS=${QNX_KNOWN_HOSTS:-}
    QNX_TARGET_DIR=${QNX_TARGET_DIR:-/data/plc}
    CPU=${CPU:-x86_64}
    PLANT=${PLANT:-sim} ;;
pi)
    QNX_TARGET_IP=${QNX_PI_HOST:-qnxpi.local}
    QNX_TARGET_USER=${QNX_PI_USER:-qnxuser}
    QNX_KNOWN_HOSTS=${QNX_PI_KNOWN_HOSTS:-$HOME/.ssh/known_hosts_qnxpi}
    QNX_TARGET_DIR=${QNX_PI_DIR:-/data/plc}
    CPU=aarch64le
    PLANT=${PLANT:-pi} ;;
*)  echo "QNX_BOARD=$QNX_BOARD: vm or pi" >&2; exit 2 ;;
esac
case $PLANT in sim|pi|bench) ;; *) echo "PLANT=$PLANT: sim, pi or bench" >&2; exit 2 ;; esac
OPENPLC_EDITOR=${OPENPLC_EDITOR:-$(command -v open-plc-editor 2>/dev/null || true)}

SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10)
[ -n "$QNX_KNOWN_HOSTS" ] && SSH_OPTS+=(-o UserKnownHostsFile="$QNX_KNOWN_HOSTS")
# A freshly flashed Pi has a new host key: take it on first contact into the Pi's
# own known_hosts file (a later change of key is still refused).
[ "$QNX_BOARD" = pi ] && SSH_OPTS+=(-o StrictHostKeyChecking=accept-new)
case $CPU in x86_64) VARIANT=nto-x86_64-o ;; aarch64le) VARIANT=nto-aarch64-le ;; *) echo "CPU=$CPU: x86_64 or aarch64le" >&2; exit 2 ;; esac

# qnx_sdp: load the SDP's environment (qcc, q++, QNX_TARGET) once.
qnx_sdp() {
    [ -n "${QNX_TARGET:-}" ] && command -v qcc >/dev/null 2>&1 && return 0
    if [ ! -f "$QNX_SDP/qnxsdp-env.sh" ]; then
        echo "QNX SDP not found at $QNX_SDP: install SDP 8.0 or set QNX_SDP" >&2
        exit 1
    fi
    # shellcheck disable=SC1091
    source "$QNX_SDP/qnxsdp-env.sh" >/dev/null
}

# qnx_root: stop unless the scripts log in as root on the target. The line
# needs it: lineplant attaches /dev/plc, and linesup sets FIFO priorities.
qnx_root() {
    local id
    id=$(ssh -n "${SSH_OPTS[@]}" "$T" 'id -u' 2>/dev/null) || { echo "cannot ssh to $T" >&2; exit 1; }
    [ "$id" = 0 ] && return 0
    cat >&2 <<EOT
$T is not root (uid $id). The line needs root: lineplant attaches /dev/plc.
Put your key in root's authorized_keys on the target (README, "On the Raspberry Pi 5"),
then set QNX_PI_USER=root in qnx/local.env.
EOT
    exit 1
}

# qnx_target <ip or empty>: settle the target address, or stop with a hint.
qnx_target() {
    QNX_TARGET_IP=${1:-$QNX_TARGET_IP}
    if [ -z "$QNX_TARGET_IP" ]; then
        echo "no QNX target: pass its address or set QNX_TARGET_IP (see qnx/local.env.example)" >&2
        exit 2
    fi
    T="$QNX_TARGET_USER@$QNX_TARGET_IP"
}
