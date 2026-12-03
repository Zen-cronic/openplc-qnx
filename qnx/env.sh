# Settings shared by the qnx/*.sh scripts. Sourced, not run.
#
# Every value can be set in the environment. To keep your own values out of
# the repo, put them in qnx/local.env (ignored by git; see qnx/local.env.example).
#
#   QNX_SDP            the QNX SDP 8.0 install, where qnxsdp-env.sh lives   default: $HOME/qnx800
#   QNX_TARGET_IP      the QNX target's address (QEMU VM or Raspberry Pi)  required by deploy and demo scripts
#   QNX_TARGET_USER    the user the scripts log in as                       default: root
#   QNX_KNOWN_HOSTS    a separate known_hosts file for the target, if you   default: none (your usual known_hosts)
#                      keep one (QEMU images get a new host key on rebuild)
#   OPENPLC_EDITOR     the OpenPLC Editor v4.4.0 executable (the extracted  default: open-plc-editor on PATH
#                      AppImage's open-plc-editor)
#   QNX_TARGET_DIR     where the line lives on the target                   default: /data/plc

_qnx_env_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck disable=SC1091
[ -f "$_qnx_env_dir/local.env" ] && source "$_qnx_env_dir/local.env"

QNX_SDP=${QNX_SDP:-$HOME/qnx800}
QNX_TARGET_IP=${QNX_TARGET_IP:-}
QNX_TARGET_USER=${QNX_TARGET_USER:-root}
QNX_KNOWN_HOSTS=${QNX_KNOWN_HOSTS:-}
QNX_TARGET_DIR=${QNX_TARGET_DIR:-/data/plc}
OPENPLC_EDITOR=${OPENPLC_EDITOR:-$(command -v open-plc-editor 2>/dev/null || true)}

SSH_OPTS=(-o BatchMode=yes)
[ -n "$QNX_KNOWN_HOSTS" ] && SSH_OPTS+=(-o UserKnownHostsFile="$QNX_KNOWN_HOSTS")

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

# qnx_target <ip or empty>: settle the target address, or stop with a hint.
qnx_target() {
    QNX_TARGET_IP=${1:-$QNX_TARGET_IP}
    if [ -z "$QNX_TARGET_IP" ]; then
        echo "no QNX target: pass its address or set QNX_TARGET_IP (see qnx/local.env.example)" >&2
        exit 2
    fi
    T="$QNX_TARGET_USER@$QNX_TARGET_IP"
}
