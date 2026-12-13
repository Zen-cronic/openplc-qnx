#!/bin/bash
# OpenPLC's own Modbus TCP server (upstream's modbus_slave Python plugin) on the QNX target.
#
#   qnx/modbus.sh stage            build build/python-stage/: the SDP's Python 3.13 for the target
#                                  (standard library zipped, its compiled modules, the python3.13
#                                  program), the pinned wheels from qnx/python/requirements-target.txt
#                                  (hash checked), and upstream's modbus_slave and shared plugin code
#   qnx/modbus.sh deploy [ip]      stage, then copy it into the target's $QNX_TARGET_DIR
#   qnx/modbus.sh tests [ip]       run upstream's Modbus pytest files on the target (deploy first)
#   qnx/modbus.sh read [ip]        read the line's coils and discrete inputs from this host
#                                  (qnx/tools/modbus_read.py, standard library only)
#
# The line runs the server when started with MODBUS=1 (qnx/line-up.sh, qnx/demo-sim.sh):
# plugins.conf then gets upstream's own modbus_slave line, enabled, with a copy of
# config/modbus_slave.json in run/ that listens where the operator screen does (the VM's own
# address; every interface on the Pi). Port 5020, upstream's default.
# Nothing is installed on this host or written into the SDP: the SDP's files are only read.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
ACTION=${1:-}
STAGE="$ROOT/build/python-stage"
WHEELS="$ROOT/build/wheels"
UP="$ROOT/build/src/openplc-runtime"
REQ="$ROOT/qnx/python/requirements-target.txt"
PORT=${MODBUS_PORT:-5020}

stage() {
    qnx_sdp
    "$ROOT/scripts/fetch-upstream.sh" >/dev/null
    local py="$QNX_TARGET/$CPU/usr/lib/python3.13"
    [ -f "$py/os.py" ] || { echo "no Python 3.13 for $CPU in the SDP ($py)"; exit 1; }
    rm -rf "$STAGE"; mkdir -p "$STAGE/lib/python3.13/lib-dynload" "$STAGE/bin" "$WHEELS"
    # The standard library as one zip (sys.path finds lib/python313.zip under PYTHONHOME):
    # a few thousand files would not fit the target's /data inode budget. Tests, IDLE, Tk
    # and the like are left out. Compiled modules cannot load from a zip, so they are files.
    python3 -I - "$py" "$STAGE/lib/python313.zip" <<'EOF'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
skip = {'test', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip', 'lib2to3', 'site-packages',
        'lib-dynload', 'pydoc_data', '__pycache__'}
n = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(src):
        dirs[:] = sorted(d for d in dirs if d not in skip and not d.startswith('config-'))
        for f in sorted(files):
            if f.endswith('.py'):
                p = os.path.join(root, f)
                z.write(p, os.path.relpath(p, src)); n += 1
print(f"   standard library: {n} modules zipped")
EOF
    for so in "$py"/lib-dynload/*.so; do cp -f "$so" "$STAGE/lib/python3.13/lib-dynload/"; done
    cp -f "$QNX_TARGET/$CPU/usr/bin/python3.13" "$STAGE/bin/"
    # ctypes (which upstream's shared plugin code imports) needs libffi; the stock image lacks it.
    cp -f "$QNX_TARGET/$CPU/usr/lib/libffi.so.6" "$STAGE/lib/"
    # Wheels: the URL comes from PyPI's JSON for that exact version, and the file must match
    # the sha256 pinned in requirements-target.txt.
    grep -v '^\s*#' "$REQ" | while read -r spec sha group; do
        [ -n "$spec" ] || continue
        local name=${spec%%==*} ver=${spec#*==} url file
        url=$(curl -fsS "https://pypi.org/pypi/$name/$ver/json" |
              jq -r --arg h "$sha" '.urls[] | select(.digests.sha256 == $h) | .url')
        [ -n "$url" ] || { echo "PyPI has no file for $spec with sha256 $sha"; exit 1; }
        file="$WHEELS/${url##*/}"
        [ -f "$file" ] || curl -fsS -o "$file" "$url"
        echo "$sha  $file" | sha256sum -c --quiet - || { echo "hash mismatch: $file"; rm -f "$file"; exit 1; }
        local dest="$STAGE/venvs/${group:-modbus_slave}/lib/python3.13/site-packages"
        [ "${group:-}" = test ] && dest="$STAGE/venvs/test/lib/python3.13/site-packages"
        mkdir -p "$dest"
        python3 -I -m zipfile -e "$file" "$dest"
        echo "   $spec  sha256 ok  -> ${dest#$STAGE/}"
    done
    # Upstream's plugin code, at the path upstream's plugins_default.conf names, and the
    # tests that go with it (pytest.ini and tests/pytest are upstream's too).
    local pp=core/src/drivers/plugins/python
    mkdir -p "$STAGE/$pp" "$STAGE/upstream-py/$pp" "$STAGE/upstream-py/tests/pytest"
    cp -r "$UP/$pp/shared" "$UP/$pp/modbus_slave" "$STAGE/$pp/"
    cp -r "$UP/$pp/shared" "$UP/$pp/modbus_slave" "$STAGE/upstream-py/$pp/"
    cp -r "$UP/tests/pytest/modbus_slave" "$UP/tests/pytest/test_modbus_exposure_fit.py" "$STAGE/upstream-py/tests/pytest/"
    cp "$UP/pytest.ini" "$STAGE/upstream-py/"
    find "$STAGE" -name __pycache__ -prune -exec rm -rf {} +
    echo "staged: $(du -sh "$STAGE" | cut -f1), $(find "$STAGE" -type f | wc -l) files in $STAGE"
}

r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $*"; }

case $ACTION in
stage) stage ;;
deploy)
    qnx_target "${2:-}"
    stage
    D=$QNX_TARGET_DIR
    r "rm -rf .py-incoming && mkdir .py-incoming"
    (cd "$STAGE" && tar cf - .) | ssh "${SSH_OPTS[@]}" "$T" "cd $D/.py-incoming && tar xf -"
    r "rm -rf venvs core upstream-py lib/python3.13 lib/libffi.so.6 && cd .py-incoming && mv venvs core upstream-py .. && mv lib/python313.zip lib/python3.13 lib/libffi.so.6 ../lib/ && mv -f bin/python3.13 ../bin/ && cd .. && rm -rf .py-incoming"
    scp -q "${SSH_OPTS[@]}" "$ROOT/config/modbus_slave.json" "$T:$D/config/"
    r "df -k /data | tail -1"
    echo "Python 3.13, pymodbus and upstream's modbus_slave plugin on $T:$D" ;;
tests)
    qnx_target "${2:-}"
    # Upstream's own Modbus tests, with upstream's pytest.ini, on QNX's Python 3.13:
    #   tests/pytest/test_modbus_exposure_fit.py         in upstream's CI gate
    #   tests/pytest/modbus_slave                        upstream's CI skips this folder (its
    #   core/src/drivers/plugins/python/modbus_slave     workflow says the plugin suites are red on
    #                                                    their development branch); run and counted
    # Each folder in its own pytest session: two of them hold test files with the same names,
    # which one session cannot import side by side. Exit status 1 if any session has a failure.
    rc=0
    for t in ${TESTS:-tests/pytest/test_modbus_exposure_fit.py tests/pytest/modbus_slave core/src/drivers/plugins/python/modbus_slave}; do
        echo "== $t"
        r "cd upstream-py && LD_LIBRARY_PATH=$QNX_TARGET_DIR/lib PYTHONHOME=$QNX_TARGET_DIR PYTHONDONTWRITEBYTECODE=1 \
PYTHONPATH=$QNX_TARGET_DIR/venvs/test/lib/python3.13/site-packages:$QNX_TARGET_DIR/venvs/modbus_slave/lib/python3.13/site-packages \
$QNX_TARGET_DIR/bin/python3.13 -m pytest -p no:cacheprovider -o addopts= -q -rA --no-header $t 2>&1" || rc=1
    done
    exit $rc ;;
read)
    qnx_target "${2:-}"
    python3 -I "$ROOT/qnx/tools/modbus_read.py" "$QNX_TARGET_IP" "$PORT" "${@:3}" ;;
*)
    sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
