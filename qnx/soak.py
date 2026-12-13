#!/usr/bin/env python3
"""Long soak of the line on the QNX target: the scan under load, with the runtime terminated
every few minutes. Host side, standard library only; it drives the target over ssh and reads
the HMI backend's /api/state and OpenPLC's Modbus server.

  qnx/soak.sh start [--hours H] [--end-by EPOCH] [--kill-every MIN] [--modbus-every S] [--plms]
                              (--plms: when the line has to be started, QPLMS starts it, qnx/plms/plms.sh)
  qnx/soak.sh resume          continue the run in build/soak/current (after a crash or reboot)
  qnx/soak.sh summary [file]  totals from a run's log (also written when the run ends)

What it does, all the time:
  - cpuload keeps both of the VM's CPUs busy at SCHED_RR 9 (restarted if it ends);
  - a box is placed on the belt every 15 s; the encoder rung sorts it;
  - OpenPLC's Modbus server is read (coils and discrete inputs) every --modbus-every s
    when the line runs with MODBUS=1 (0 turns it off);
  - every 5 s the host's wall clock is compared with its monotonic clock: a jump means the
    laptop slept (the VM was frozen with it). The gap is logged and the segment it falls in
    is counted apart, never folded into the late-scan totals.
Every --kill-every minutes (default 5):
  - the runtime's own counters for the segment since the last restart are read (OpenPLC's
    STATS: scan count, period min and max, start latency; the screen's late count from
    /dev/plc: scans that started more than 1.5 times the period after the one before);
  - bin/linekill terminates the runtime with kill -9 (every fourth one waits for the gate to
    be out, -g); its times are logged: kill to safe latch, to the belt stopping, to scanning
    again;
  - the belt must be stopped, and still stopped 1 s later, waiting for Start; then Start is
    pressed and the belt must run again.
Each event is one JSON line in build/soak/<run>/soak.jsonl, written as it happens.
Target logs: plc_main.log is cut to its last 2000 lines every hour (it gains a line a second
from the missing web server's log socket); /data's free space is logged with it.
"""
import json
import os
import re
import shlex
import signal
import socket
import struct
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOAK = os.path.join(ROOT, "build", "soak")


def env():
    """QNX_TARGET_IP, SSH options and the target folder, from qnx/env.sh."""
    out = subprocess.run(["bash", "-c", f'source "{ROOT}/qnx/env.sh"; qnx_target ""; '
                          'printf "%s\\n%s\\n%s\\n" "$T" "$QNX_TARGET_DIR" "${SSH_OPTS[*]}"'],
                         capture_output=True, text=True, check=True).stdout.splitlines()
    return out[0], out[1], shlex.split(out[2])


class Target:
    def __init__(self):
        self.t, self.d, self.opts = env()
        self.ip = self.t.split("@")[1]

    def sh(self, cmd, timeout=30):
        r = subprocess.run(["ssh", "-n", *self.opts, self.t, f"cd {self.d} && {cmd}"],
                           capture_output=True, text=True, timeout=timeout)
        return r.returncode, r.stdout + r.stderr

    def state(self):
        with urllib.request.urlopen(f"http://{self.ip}:8080/api/state", timeout=2) as r:
            return json.load(r)


def modbus_read(ip, port=5020):
    with socket.create_connection((ip, port), timeout=2) as s:
        out = []
        for tid, fc in ((1, 1), (2, 2)):
            s.sendall(struct.pack(">HHHBBHH", tid, 0, 6, 1, fc, 0, 8))
            head = s.recv(7)
            body = b""
            n = struct.unpack(">HHHB", head)[2] - 1
            while len(body) < n:
                body += s.recv(n - len(body))
            if body[0] & 0x80:
                raise RuntimeError(f"exception {body[1]}")
            out.append(body[2])
        return {"motor": out[0] & 1, "gate": (out[0] >> 1) & 1, "arrival": out[1] & 1,
                "gate_beam": (out[1] >> 1) & 1, "run": (out[1] >> 2) & 1}


KILL_RE = {
    "latch_ms": r"outputs safe ([0-9.]+) ms later \(motor (\w+), gate (\w+)\) by ([^\n]+)",
    "belt_ms": r"simulated belt stopped[^0-9]*([0-9.]+) ms after the kill",
    "restart_ms": r"scanning ([0-9.]+) ms after the kill",
}


class Soak:
    def __init__(self, run_dir, cfg):
        self.dir, self.cfg = run_dir, cfg
        self.log = open(os.path.join(run_dir, "soak.jsonl"), "a", buffering=1)
        self.tg = Target()
        self.gap_in_segment = False
        self.stop = False

    def ev(self, kind, **kw):
        rec = {"t": round(time.time(), 3), "est": time.strftime("%Y-%m-%d %H:%M:%S %Z"), "kind": kind, **kw}
        self.log.write(json.dumps(rec) + "\n")
        print(f"{rec['est']}  {kind}  " + " ".join(f"{k}={v}" for k, v in kw.items()), flush=True)

    def ensure_line(self):
        rc, out = self.tg.sh("pidin -f an | grep -c -E 'bin/(lineplant|linesup|plc_main|hmi-server)'")
        if out.strip() != "4":
            self.ev("line_restarted_by_soak", found=out.strip())
            mb = "MODBUS=1 " if self.cfg["modbus_every"] else ""
            up = "qnx/plms/plms.sh" if self.cfg.get("plms") else "qnx/line-up.sh"
            subprocess.run(["bash", "-c", f"{mb}{ROOT}/{up} start gate_position"], capture_output=True, timeout=60)
            time.sleep(3)
        rc, out = self.tg.sh("pidin -f an | grep -q bin/cpuload || (bin/cpuload 9 0 86400 > cpuload.log 2>&1 &); "
                             "sleep 0.3; pidin -f an | grep -c bin/cpuload")
        if out.strip() == "0":
            self.ev("cpuload_missing")
        st = self.tg.state()
        if st["supervisor"]["state"] != "OK":
            self.tg.sh("echo start > /dev/plc")

    def segment(self):
        rc, stats = self.tg.sh("bin/plcctl STATS")
        rc2, scans = self.tg.sh("grep '^scans ' /dev/plc")
        m = re.search(r"scans\s+(\d+) since the program started, (\d+) late", scans)
        rec = {"spans_gap": self.gap_in_segment}
        try:
            t = json.loads(stats.split("STATS:", 1)[1])["tasks"][0]
            rec.update(scans=t["scan_count"], period_min_ms=t["cycle_time_min"] / 1000,
                       period_max_ms=t["cycle_time_max"] / 1000, latency_max_ms=t["cycle_latency_max"] / 1000,
                       scan_work_max_ms=t["scan_time_max"] / 1000, openplc_overruns=t["overruns"])
        except Exception as e:
            rec["stats_error"] = f"{e.__class__.__name__}: {stats.strip()[:200]}"
        if m:
            rec.update(screen_scans=int(m.group(1)), late=int(m.group(2)))
        self.ev("segment", **rec)
        self.gap_in_segment = False

    def terminate(self, n):
        gate = n % 4 == 3
        if gate:
            self.tg.sh("echo box > /dev/plc")
        rc, out = self.tg.sh("bin/linekill -w 4000" + (" -g 20000" if gate else ""), timeout=40)
        rec = {"n": n, "gate_out_wait": gate, "rc": rc}
        m = re.search(KILL_RE["latch_ms"], out)
        if m:
            rec.update(latch_ms=float(m.group(1)), motor=m.group(2), gate=m.group(3), by=m.group(4).strip())
        for k in ("belt_ms", "restart_ms"):
            m = re.search(KILL_RE[k], out)
            if m:
                rec[k] = float(m.group(1))
        if "latch_ms" not in rec:
            rec["output"] = out.strip()[:400]
        # held until Start: stopped now and 1 s later, supervisor holding
        held = []
        for _ in range(2):
            try:
                st = self.tg.state()
                held.append(not st["belt"]["running"] and st["supervisor"]["state"] == "SAFE_STATE")
            except Exception:
                held.append(False)
            time.sleep(1)
        rec["held_until_start"] = all(held)
        self.tg.sh("echo start > /dev/plc")
        ok = False
        for _ in range(30):
            try:
                st = self.tg.state()
                if st["belt"]["running"] and st["supervisor"]["state"] == "OK":
                    ok = True
                    break
            except Exception:
                pass
            time.sleep(0.1)
        rec["running_after_start"] = ok
        rec["pass"] = bool(rec.get("latch_ms") is not None and rec.get("motor") == "off" and
                           rec["held_until_start"] and ok)
        self.ev("termination", **rec)

    def housekeeping(self):
        rc, out = self.tg.sh("tail -2000 plc_main.log > plc_main.log.tail && cat plc_main.log.tail > plc_main.log; "
                             "rm -f plc_main.log.tail; df -k /data | tail -1; ls -l plc_main.log plant.log | awk '{print $5, $9}'")
        self.ev("housekeeping", target=" | ".join(out.split("\n")).strip())

    def run(self):
        c = self.cfg
        state_path = os.path.join(self.dir, "state.json")
        st = json.load(open(state_path)) if os.path.exists(state_path) else {}
        n = st.get("terminations", 0)
        self.ensure_line()
        last = {"kill": time.time(), "box": 0, "modbus": 0, "house": time.time(), "check": time.time()}
        wall0, mono0 = time.time(), time.monotonic()
        mb_ok = mb_fail = 0
        while not self.stop and time.time() < c["end_by"]:
            time.sleep(1)
            now = time.time()
            # laptop sleep: the wall clock moved further than the monotonic clock
            drift = (now - wall0) - (time.monotonic() - mono0)
            if drift > 5:
                self.ev("gap", seconds=round(drift, 1), note="host wall clock jumped: the laptop (and the VM) slept")
                self.gap_in_segment = True
                wall0, mono0 = now, time.monotonic()
                try:
                    self.ensure_line()
                except Exception as e:
                    self.ev("error", where="after gap", error=str(e)[:200])
            try:
                if now - last["check"] >= 10:
                    last["check"] = now
                    st = self.tg.state()
                    if st["supervisor"]["state"] != "OK" or not st["belt"]["running"]:
                        # not one of ours: the supervisor's watchdog, a crash, anything else
                        rc, tail = self.tg.sh("tail -3 sup.log")
                        self.ev("unplanned_stop", supervisor=st["supervisor"]["state"], plc=st["plc"]["state"],
                                last=st["supervisor"].get("last_event", ""), sup_log=" | ".join(tail.strip().splitlines()))
                        self.gap_in_segment = True   # its counters restarted; keep that segment apart
                        self.tg.sh("echo start > /dev/plc")
                if now - last["box"] >= 15:
                    self.tg.sh("echo box > /dev/plc")
                    last["box"] = now
                if c["modbus_every"] and now - last["modbus"] >= c["modbus_every"]:
                    last["modbus"] = now
                    try:
                        modbus_read(self.tg.ip)
                        mb_ok += 1
                    except Exception as e:
                        mb_fail += 1
                        self.ev("modbus_no_answer", error=str(e)[:120])
                if now - last["kill"] >= c["kill_every"] * 60:
                    self.segment()
                    n += 1
                    self.terminate(n)
                    last["kill"] = time.time()
                    json.dump({"terminations": n, "updated": time.time()}, open(state_path, "w"))
                if now - last["house"] >= 3600:
                    self.housekeeping()
                    self.ev("modbus_reads", ok=mb_ok, failed=mb_fail)
                    last["house"] = now
            except Exception as e:
                self.ev("error", error=f"{e.__class__.__name__}: {str(e)[:200]}")
                time.sleep(5)
                try:
                    self.ensure_line()
                except Exception as e2:
                    self.ev("error", where="ensure_line", error=str(e2)[:200])
        self.segment()
        self.ev("modbus_reads", ok=mb_ok, failed=mb_fail)
        self.tg.sh("slay -f cpuload 2>/dev/null; true")
        self.ev("end", reason="stopped" if self.stop else "end time reached")


def summary(path):
    recs = [json.loads(l) for l in open(path) if l.strip()]
    first = recs[0]["t"] if recs else 0
    last_t = recs[-1]["t"] if recs else 0
    kills = [r for r in recs if r["kind"] == "termination"]
    segs = [r for r in recs if r["kind"] == "segment"]
    gaps = [r for r in recs if r["kind"] == "gap"]
    clean = [s for s in segs if not s.get("spans_gap") and "scans" in s]
    # a segment flagged by an unplanned stop is also kept apart (spans_gap), named in the summary
    lat = sorted(k["latch_ms"] for k in kills if "latch_ms" in k)
    belt = sorted(k["belt_ms"] for k in kills if "belt_ms" in k)
    med = lambda v: v[len(v) // 2] if v else None
    out = []
    p = out.append
    p(f"soak log {os.path.relpath(path, ROOT)}")
    p(f"from {time.strftime('%Y-%m-%d %H:%M %Z', time.localtime(first))} to "
      f"{time.strftime('%Y-%m-%d %H:%M %Z', time.localtime(last_t))}: {(last_t - first) / 3600:.2f} h wall clock")
    p(f"gaps (laptop asleep, VM frozen): {len(gaps)}, {sum(g['seconds'] for g in gaps) / 3600:.2f} h in total")
    p(f"terminations: {len(kills)}; passed every check (outputs latched off, belt held until Start, running after Start): "
      f"{sum(1 for k in kills if k.get('pass'))}")
    if lat:
        p(f"kill -9 to safe latch: {lat[0]:.3f} to {lat[-1]:.3f} ms, median {med(lat):.3f} ms ({len(lat)} recorded)")
    if belt:
        p(f"kill -9 to simulated belt stopped: {belt[0]:.3f} to {belt[-1]:.3f} ms, median {med(belt):.3f} ms")
    by = {}
    for k in kills:
        by[k.get("by", "?")] = by.get(k.get("by", "?"), 0) + 1
    p("latched by: " + ", ".join(f"{k} {v}" for k, v in by.items()))
    if clean:
        p(f"scan segments without a gap: {len(clean)}, {sum(s['scans'] for s in clean)} scans; late (screen rule) "
          f"{sum(s.get('late', 0) for s in clean)}; period {min(s['period_min_ms'] for s in clean):.3f} to "
          f"{max(s['period_max_ms'] for s in clean):.3f} ms; start latency max "
          f"{max(s['latency_max_ms'] for s in clean):.3f} ms; OpenPLC overruns {sum(s['openplc_overruns'] for s in clean)}")
    gs = [s for s in segs if s.get("spans_gap") and "scans" in s]
    if gs:
        p(f"segments spanning a gap (counted apart): {len(gs)}, late {sum(s.get('late', 0) for s in gs)}, "
          f"period max {max(s['period_max_ms'] for s in gs):.1f} ms")
    for kind in ("unplanned_stop", "error", "line_restarted_by_soak", "modbus_no_answer", "cpuload_missing"):
        n = sum(1 for r in recs if r["kind"] == kind)
        if n:
            p(f"{kind}: {n}")
    mb = [r for r in recs if r["kind"] == "modbus_reads"]
    if mb:
        p(f"Modbus reads (last count): {mb[-1]['ok']} answered, {mb[-1]['failed']} not")
    return "\n".join(out)


def main(argv):
    os.makedirs(SOAK, exist_ok=True)
    cur = os.path.join(SOAK, "current")
    if len(argv) > 1 and argv[1] == "summary":
        path = argv[2] if len(argv) > 2 else os.path.join(cur, "soak.jsonl")
        print(summary(path))
        return 0
    if len(argv) > 1 and argv[1] == "start":
        a = argv[2:]
        opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
        hours = opt("--hours", 24)
        cfg = {"end_by": opt("--end-by", time.time() + hours * 3600), "kill_every": opt("--kill-every", 5),
               "modbus_every": opt("--modbus-every", 10), "plms": "--plms" in a, "started": time.time()}
        run_dir = os.path.join(SOAK, time.strftime("%Y%m%d-%H%M"))
        os.makedirs(run_dir, exist_ok=True)
        json.dump(cfg, open(os.path.join(run_dir, "config.json"), "w"))
        if os.path.islink(cur):
            os.unlink(cur)
        os.symlink(run_dir, cur)
    elif len(argv) > 1 and argv[1] == "resume":
        run_dir = os.path.realpath(cur)
        cfg = json.load(open(os.path.join(run_dir, "config.json")))
    else:
        print(__doc__)
        return 2
    s = Soak(run_dir, cfg)

    def on_sig(sig, frame):
        s.stop = True
    signal.signal(signal.SIGTERM, on_sig)
    signal.signal(signal.SIGINT, on_sig)
    s.ev("resume" if argv[1] == "resume" else "start", end_by=time.strftime("%Y-%m-%d %H:%M %Z", time.localtime(cfg["end_by"])),
         kill_every_min=cfg["kill_every"], modbus_every_s=cfg["modbus_every"], plms=cfg.get("plms", False),
         pid=os.getpid())
    s.run()
    text = summary(os.path.join(run_dir, "soak.jsonl"))
    open(os.path.join(run_dir, "summary.txt"), "w").write(text + "\n")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
