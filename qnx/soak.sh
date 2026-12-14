#!/bin/bash
# The long soak (qnx/soak.py has the details), detached from this terminal.
#   qnx/soak.sh start --end-by <epoch> [--kill-every 5] [--modbus-every 10]
#   qnx/soak.sh resume       continue build/soak/current after a crash or a reboot
#   qnx/soak.sh status       is it running, its last lines, the summary so far
#   qnx/soak.sh stop         ask it to end now (it writes its summary first)
# Runs under systemd-inhibit when allowed, so the laptop does not go to sleep on its own,
# nor when its lid is closed (handle-lid-switch: logind's lid switch ignores a plain sleep
# inhibitor, and a lid close suspended the 2026-12-14 run). A sleep anyway is logged as a gap, not counted.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
S="$ROOT/build/soak"; mkdir -p "$S"
case ${1:-} in
start|resume)
    if [ -f "$S/pid" ] && kill -0 "$(cat "$S/pid")" 2>/dev/null; then echo "already running: pid $(cat "$S/pid")"; exit 1; fi
    INH=()
    for what in sleep:idle:handle-lid-switch sleep:idle; do
        if command -v systemd-inhibit >/dev/null && systemd-inhibit --what=$what --who=soak --why=test true 2>/dev/null; then
            INH=(systemd-inhibit --what=$what --who=openplc-soak --why="QNX line soak"); break
        fi
    done
    setsid nohup "${INH[@]}" python3 -I "$ROOT/qnx/soak.py" "$@" >> "$S/console.log" 2>&1 < /dev/null &
    echo $! > "$S/pid"
    sleep 2
    echo "soak pid $(cat "$S/pid") ${INH:+(sleep inhibited)}; log $S/current/soak.jsonl, console $S/console.log"
    tail -3 "$S/console.log" ;;
status)
    if [ -f "$S/pid" ] && kill -0 "$(cat "$S/pid")" 2>/dev/null; then echo "running: pid $(cat "$S/pid")"; else echo "not running"; fi
    tail -5 "$S/console.log"; echo; python3 -I "$ROOT/qnx/soak.py" summary ;;
stop)
    p=$(pgrep -f "qnx/soak.py (start|resume)" | head -1)
    [ -n "$p" ] && kill -TERM "$p" && echo "asked pid $p to stop; summary in $S/current/summary.txt" || echo "not running" ;;
*) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
