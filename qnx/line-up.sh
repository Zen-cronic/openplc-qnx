#!/bin/bash
# Start, stop or show the line on the target, from what qnx/deploy.sh put there.
#   qnx/line-up.sh start [program]     lineplant, linesup + plc_main with the program (default gate_time), hmi-server
#   qnx/line-up.sh stop                stop all four (lineplant last, with SIGTERM, so the Pi's pins end safe)
#   qnx/line-up.sh status              the processes and cat /dev/plc
#   QNX_BOARD=pi qnx/line-up.sh ...    on the Raspberry Pi 5 (plant = pi or bench comes from the Pi's line.conf)
#   PLANT_ONLY=1                       start lineplant alone: no runtime, so jog= and swing= work (calibration)
#   SUPERVISOR=0                       run plc_main without linesup
#   QNX_SAFE_ON_CLOSE=0, QNX_IO_DEVCTL=0   passed to the line, as in qnx/demo-sim.sh (default 1 each)
#   MODBUS=1                           also run OpenPLC's Modbus TCP server (port 5020; qnx/modbus.sh deploy first)
#   QNX_SECPOL=1                       on an image with a QNX security policy: start each process as its own
#                                      security type (lineplant_t, linesup_t, hmi_server_t; plc_main_t via linesup); /dev/plc via secpol_resmgr_attach
#   CORE_LIMIT=<n>                     ulimit -c for the runtime (0: no core file when it crashes; the VM's /data
#                                      has less free space than a plc_main core)
#   LINEPLANT=<path>                   start this lineplant (in the line's folder) instead of bin/lineplant
#   PLANT_OVERRIDE=sim|pi|bench        give lineplant PLANT=..., over the target's line.conf
#                                      (qnx/demo-pi.sh DRY=1 PLANT=bench uses both on the VM)
# The operator screen is then at http://<target>:8080/ (HMI_PORT). On the VM the
# server listens on the VM's address; on the Pi on every interface (HMI_BIND).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/qnx/env.sh"
qnx_target ""
ACTION=${1:-status}
PROG=${2:-gate_time}
D=$QNX_TARGET_DIR
PORT=${HMI_PORT:-8080}
LP=${LINEPLANT:-bin/lineplant}
PENV=${PLANT_OVERRIDE:+PLANT=$PLANT_OVERRIDE }
TP=; TS=; TH=; RT=
if [ "${QNX_SECPOL:-0}" = 1 ]; then TP='QNX_SECPOL=1 on -T lineplant_t '; TS='on -T linesup_t '; TH='on -T hmi_server_t '; RT=plc_main_t; fi
if [ "$QNX_BOARD" = pi ]; then BIND=${HMI_BIND:-0.0.0.0}; else BIND=${HMI_BIND:-$QNX_TARGET_IP}; fi
r() { ssh -n "${SSH_OPTS[@]}" "$T" "cd $D && $*"; }
STOP='slay -f -s KILL linesup hmi-server 2>/dev/null; slay -f -s KILL plc_main 2>/dev/null; slay -f -s TERM lineplant 2>/dev/null; sleep 0.5'

case $ACTION in
stop)
    r "$STOP; true"
    echo "line stopped on $T" ;;
status)
    r "pidin -f an | grep -E '(bin|benchtest)/(lineplant|linesup|plc_main|hmi-server)' || echo 'no line processes'; cat /dev/plc 2>/dev/null || true" ;;
start)
    [ "$QNX_BOARD" = pi ] && qnx_root
    r "test -f programs/libplc_$PROG.so" || { echo "no programs/libplc_$PROG.so on $T: run qnx/deploy.sh first"; exit 1; }
    r "$STOP; rm -f /dev/shmem/openplc_line
printf 'conveyor,./plugins/libconveyor_plugin.so,1,1,./plugins/conveyor.json,\n' > plugins.conf; echo '{}' > plugins/conveyor.json
if [ '${MODBUS:-0}' = 1 ]; then sed 's/\"host\": \"[^\"]*\"/\"host\": \"$BIND\"/' config/modbus_slave.json > run/modbus_slave.json
  printf 'modbus_slave,./core/src/drivers/plugins/python/modbus_slave/simple_modbus.py,1,0,./run/modbus_slave.json,./venvs/modbus_slave\n' >> plugins.conf; fi
export PYTHONHOME=$D PYTHONDONTWRITEBYTECODE=1
rm -f build/libplc_*.so; cp programs/libplc_$PROG.so build/
export LD_LIBRARY_PATH=$D/lib
export QNX_SAFE_ON_CLOSE=${QNX_SAFE_ON_CLOSE:-1} QNX_IO_DEVCTL=${QNX_IO_DEVCTL:-1} QNX_RUNTIME_TYPE=$RT
($PENV$TP$LP -c config/line.conf > plant.log 2>&1 &); sleep 0.5
pidin -f an | grep -q -E '(bin|benchtest)/lineplant' || { echo 'lineplant did not start:'; cat plant.log; exit 1; }
if [ -z '${PLANT_ONLY:-}' ]; then
  ${CORE_LIMIT:+ulimit -c $CORE_LIMIT;}
  if [ '${SUPERVISOR:-1}' = 1 ]; then ($TS bin/linesup -l plc_main.log -- bin/plc_main --print-logs > sup.log 2>&1 &)
  else (bin/plc_main --print-logs > plc_main.log 2>&1 &); fi
fi
($TH bin/hmi-server -b $BIND -p $PORT -r hmi -u ${HMI_USER:-plchmi} > hmi.log 2>&1 &); sleep 0.3
grep '^plant' /dev/plc"
    if [ -n "${PLANT_ONLY:-}" ]; then echo "lineplant alone on $T (no runtime: jog= and swing= work)"
    else echo "line up on $T with $PROG; operator screen at http://$QNX_TARGET_IP:$PORT/"; fi ;;
*)
    echo "usage: qnx/line-up.sh start [program] | stop | status" >&2; exit 2 ;;
esac
