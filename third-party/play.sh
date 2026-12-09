#!/bin/sh
# Load each program into one running plc_main, play its inputs and record its
# outputs. Runs on the QNX target and on the host (POSIX sh only).
#   play.sh <folder> <control socket> <program> ...
# The folder holds bin/, programs/, plans/ and plugins.conf (third-party/run.sh).
cd "$1" || exit 2
SOCK=$2
shift 2
ctl() { bin/plcctl "$1" "$SOCK" 2>&1; }
wait_status() {
    i=0
    while [ $i -lt 100 ]; do
        [ "$(ctl STATUS)" = "STATUS:$1" ] && return 0
        sleep 0.1; i=$((i + 1))
    done
    return 1
}
rm -rf rec build
mkdir -p rec build run
cp "plans/$1.plan" plan.txt
cp "programs/libplc_$1.so" build/
bin/plc_main --print-logs > plc_main.log 2>&1 &
pid=$!
wait_status RUNNING || { echo "plc_main did not start: $(ctl STATUS)"; kill "$pid" 2>/dev/null; exit 1; }
ctl STOP > /dev/null
wait_status STOPPED || { echo "plc_main did not stop"; kill "$pid" 2>/dev/null; exit 1; }
rm -f rec/*
for p in "$@"; do
    rm -f build/libplc_*.so
    cp "programs/libplc_$p.so" build/
    cp "plans/$p.plan" plan.txt
    limit=$(($(sed -n 's/^scans //p' plan.txt) / 50 + 30))   # its scans at 20 ms, and 30 s
    r=$(ctl START)
    if [ "$r" != START:OK ] || ! wait_status RUNNING; then
        echo "$p not-running $r $(ctl STATUS)"
        ctl STOP > /dev/null; wait_status STOPPED
        continue
    fi
    i=0
    while [ ! -f "rec/$p.rec" ] && [ $i -lt $limit ]; do sleep 1; i=$((i + 1)); done
    ctl STATS > "rec/$p.stats"
    if [ -f "rec/$p.rec" ]; then echo "$p recorded $(ctl STATUS)"; else echo "$p no-recording $(ctl STATUS)"; fi
    ctl STOP > /dev/null
    wait_status STOPPED || echo "$p did-not-stop"
done
if kill -0 "$pid" 2>/dev/null; then echo "process same"; else echo "process gone"; fi
kill -INT "$pid" 2>/dev/null
i=0; while kill -0 "$pid" 2>/dev/null && [ $i -lt 50 ]; do sleep 0.1; i=$((i + 1)); done
exit 0
