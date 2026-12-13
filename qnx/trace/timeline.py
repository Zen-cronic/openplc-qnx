#!/usr/bin/env python3
"""Read one termination out of a QNX kernel trace (qnx/trace/capture.sh), standard library only.

  qnx/trace/timeline.py <traceprinter output>     (qnx/trace/timeline.sh runs traceprinter first)

Prints two things:
  1. Who sends lineplant's /dev/plc messages, at what priority, and at what priority lineplant's
     resource-manager thread then runs. QNX channels inherit the sender's priority unless the channel
     was made with _NTO_CHF_FIXED_PRIORITY; this shows what the kernel actually did.
  2. The termination as the kernel recorded it, in microseconds from linekill's SignalKill():
     the signal, the runtime's threads dying, the close message lineplant receives for the
     runtime's /dev/plc connection, its event-log entry, lineplant's next tick and the supervisor's
     waitpid() wake. The latch itself is a few memory writes, invisible to the kernel: it falls
     between the close arriving and the event-ring lock (linekill prints its own stamp for it).
Times come from the trace's own clock (TRACE_CYCLES_PER_SEC in its header).
"""
import re
import sys

EV = re.compile(r"^t:0x([0-9a-f]+) CPU:(\d+) (\S+)\s*:(\S+)\s*(.*)$")
KV = re.compile(r"(\w[\w>-]*):(\S+)")


def events(path):
    """(cycles, cpu, class, event, {params}) for each event, continuation lines folded in."""
    cur = None
    msb = 0
    for line in open(path, errors="replace"):
        m = EV.match(line)
        if m:
            if cur:
                yield cur
            t = m.group(1)
            if len(t) <= 8:            # traceprinter prints only the low 32 bits until they roll over
                t = (msb << 32) | int(t, 16)
            else:
                t = int(t, 16)
                msb = t >> 32
            cur = (t, int(m.group(2)), m.group(3), m.group(4).split("/")[0], dict(KV.findall(m.group(5))))
        elif cur and line.strip():
            cur[4].update(KV.findall(line.strip()))
    if cur:
        yield cur


def main(path):
    hz = None
    for line in open(path, errors="replace"):
        if "TRACE_CYCLES_PER_SEC" in line:
            hz = int(line.split("::")[1])
            break
        if "KERNEL EVENTS" in line:
            break
    evs = list(events(path))
    names = {}
    for t, cpu, cls, ev, p in evs:
        if ev in ("PROCCREATE_NAME",) and "name" in p:
            names[p["pid"]] = p["name"].split("/")[-1]
    pid = {v: k for k, v in names.items()}
    plant, plc, sup, kill = (pid.get(n) for n in ("lineplant", "plc_main", "linesup", "linekill"))
    if not (plant and plc):
        sys.exit("no lineplant or plc_main in this trace")

    # 1. lineplant's message senders and the priority its server thread runs at
    senders, served = {}, {}
    pend = None
    for i, (t, cpu, cls, ev, p) in enumerate(evs):
        if cls == "COMM" and ev == "SND_MESSAGE" and p.get("pid") == plant:
            pend = i
        elif pend is not None and cls == "THREAD" and ev in ("THREPLY", "THSEND"):
            k = (names.get(p["pid"], p["pid"]), p["tid"], p["priority"])
            senders[k] = senders.get(k, 0) + 1
            pend = None
        if cls == "THREAD" and ev == "THRUNNING" and p.get("pid") == plant and p.get("tid") == "1":
            served[p["priority"]] = served.get(p["priority"], 0) + 1
    print("1. Messages to lineplant (its /dev/plc channel), by sending thread:")
    for (n, tid, pr), c in sorted(senders.items(), key=lambda x: -x[1]):
        print(f"   {c:5d}  from {n} thread {tid} at priority {pr}")
    print("   lineplant's resource-manager thread (thread 1) ran at:")
    for pr, c in sorted(served.items(), key=lambda x: -x[1]):
        print(f"   {c:5d}  times at priority {pr}")

    # 2. the termination
    k0 = next((e for e in evs if e[3] == "SIGNAL_KILL" and e[2] == "KER_CALL" and e[4].get("pid") == plc), None)
    if not k0:
        sys.exit("no SignalKill() of plc_main in this trace")
    t0 = k0[0]
    us = lambda t: (t - t0) * 1e6 / hz
    print(f"\n2. The termination, microseconds from linekill's SignalKill() of plc_main (pid {plc}):")
    got_close = done_close = seen_tick = seen_sup = False
    locked = unlocked = logged = False
    running = {}   # cpu -> (pid, tid) from THRUNNING, to know who made a kernel call
    for t, cpu, cls, ev, p in evs:
        if cls == "THREAD" and ev == "THRUNNING":
            running[cpu] = (p.get("pid"), p.get("tid"))
        if t < t0:
            continue
        line = None
        in_handler = got_close and not done_close and running.get(cpu) == (plant, "1")
        if (t, ev) == (t0, "SIGNAL_KILL"):
            line = "linekill: SignalKill(plc_main, SIGKILL)"
        elif cls == "THREAD" and ev == "THDEAD" and p.get("pid") == plc:
            line = f"plc_main thread {p['tid']} (priority {p['priority']}) dead"
        elif cls == "PROCESS" and ev.startswith("PROCDESTROY") and p.get("pid") == plc:
            line = "plc_main's process destroyed"
        elif not got_close and cls == "COMM" and ev == "REC_MESSAGE" and p.get("pid") == plant:
            line = "lineplant receives a message: the close for plc_main's /dev/plc connection"
            got_close = True
        elif not got_close and cls == "THREAD" and ev == "THRUNNING" and p.get("pid") == plant and p.get("tid") == "1":
            line = f"lineplant thread 1 runs at priority {p['priority']}"
        elif in_handler and not locked and cls == "KER_CALL" and ev == "SYNC_MUTEX_LOCK":
            line = ("lineplant locks the event ring for its log entry; the safe latch is already set by now "
                    "(io_close sets it in user space under its own uncontended lock, which makes no kernel call)")
            locked = True
        elif in_handler and locked and not unlocked and cls == "KER_CALL" and ev == "SYNC_MUTEX_UNLOCK":
            line = "lineplant unlocks the event ring"
            unlocked = True
        elif in_handler and unlocked and not logged and cls == "COMM" and ev == "SND_MESSAGE":
            line = f"lineplant writes its log line (a message to {names.get(p.get('pid'), 'pid ' + str(p.get('pid')))})"
            logged = True
        elif got_close and not done_close and cls == "THREAD" and ev == "THRECEIVE" \
                and p.get("pid") == plant and p.get("tid") == "1":
            line = "lineplant thread 1 has handled it and waits in MsgReceive() again"
            done_close = True
        elif done_close and not seen_sup and cls == "THREAD" and ev == "THRUNNING" \
                and p.get("pid") == sup and p.get("tid") == "1":
            line = f"linesup thread 1, blocked in waitpid(), runs again (priority {p['priority']})"
            seen_sup = True
        elif got_close and not seen_tick and cls == "THREAD" and ev == "THRUNNING" \
                and p.get("pid") == plant and p.get("tid") == "2":
            line = f"lineplant's 1 ms tick (thread 2, priority {p['priority']}) runs: the belt stops here"
            seen_tick = True
        if line:
            print(f"   {us(t):9.1f}  CPU{cpu}  {line}")
        if done_close and seen_tick and seen_sup:
            break


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    main(sys.argv[1])
