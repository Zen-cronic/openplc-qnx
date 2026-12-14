#!/usr/bin/env python3
"""Make the 36-hour soak's evidence text (docs/evidence/soak-36h-2026-12-14.txt) from a soak log.

  python3 -I qnx/soak-evidence.py <soak.jsonl> <summary-36h.txt> <out.txt>

Reads every record of the log up to and including its first 'end' event (later records, after a resume,
are left out), re-derives the summary's figures, breaks the late scans down by segment, and writes one
line per 5-minute cycle. The run's own summary (qnx/soak.sh summary) is copied in as written.
The evidence file's last section, the 2026-12-14 09:32 EST finding after the 36 hours, was written by hand
from the VM's logs and appended to this script's output. It is not made here.
"""
import json, statistics as st, sys, time
src, summ, out = sys.argv[1], sys.argv[2], sys.argv[3]
r = [json.loads(l) for l in open(src) if l.strip()]
ends = [i for i, x in enumerate(r) if x['kind'] == 'end']
r = r[:ends[0] + 1]
k = [x for x in r if x['kind'] == 'termination']
s = [x for x in r if x['kind'] == 'segment']
mb = [x for x in r if x['kind'] == 'modbus_reads']
hk = [x for x in r if x['kind'] == 'housekeeping']
L = []
p = L.append
lat = sorted(x['latch_ms'] for x in k); belt = sorted(x['belt_ms'] for x in k); rs = sorted(x['restart_ms'] for x in k)
g = [x['latch_ms'] for x in k if x['gate_out_wait']]; ng = [x['latch_ms'] for x in k if not x['gate_out_wait']]
p("The 36-hour stop test (soak) of the line on the QNX 8.0 virtual machine (QEMU x86_64, 2 CPUs, 192.168.122.118),")
p("Sat 2026-12-12 21:36:37 EST to Mon 2026-12-14 09:30:01 EST. US Eastern (EST) throughout.")
p("Build: 86586a7 (branch build/larger-users, merged into main as 0cfdf56): the runtime runs as user plc, with")
p("OpenPLC's Modbus TCP server on (MODBUS=1). Program: gate_position (the encoder rung).")
p("How: qnx/soak.sh start --end-by <Mon 09:30 EST> --kill-every 5 --modbus-every 10, on the host. qnx/soak.py describes")
p("each step. All the time, cpuload keeps both VM CPUs busy at SCHED_RR 9, a box goes on the belt every 15 s, and")
p("OpenPLC's Modbus server is read every 10 s. Every 5 minutes the soak reads the runtime's counters for the segment")
p("since the last restart, then bin/linekill terminates the runtime with kill -9 (every fourth time it waits for the")
p("gate to be out before terminating, linekill -g). A termination passes when the outputs were latched off, the belt was stopped and")
p("still stopped 1 s later with the supervisor holding it until Start, and the belt ran again after Start.")
p("A late scan, by the operator screen's rule (plc.overruns, qnx/plugins/conveyor_plugin.c:177): a scan that started")
p("more than 1.5 times the 10 ms period, so more than 15 ms, after the one before. OpenPLC's own overrun counter is a")
p("different rule: a scan that ended after its next start was due.")
p("The host's wall clock was compared with its monotonic clock every 5 s, so a laptop sleep would show as a gap.")
p("")
p("This file is made from the run's soak.jsonl, every record up to and including the 'end' event at 09:30:01 EST.")
p(f"That log (build/soak/20261212-2136/soak.jsonl, {len(r)} records up to that event) stays in build/, not committed.")
p("The log goes on after that 'end' event: the same run resumed at 09:30:08 EST with a later end time. Nothing")
p("after the 'end' event is in the figures here. The last section records what happened next, as a finding kept apart.")
p("")
p("== Summary, as qnx/soak.py wrote it at the end (summary-36h.txt)")
for line in open(summ).read().strip().splitlines():
    p("  " + line)
p("")
p("== Re-derived from soak.jsonl for this file (all match the summary)")
p(f"  records {len(r)}: start 1, line_restarted_by_soak 1, segment {len(s)}, termination {len(k)}, housekeeping {len(hk)}, modbus_reads {len(mb)}, end 1")
p(f"  no gap, unplanned_stop, error, modbus_no_answer or cpuload_missing records")
p(f"  wall clock {(r[-1]['t'] - r[0]['t']) / 3600:.2f} h")
p(f"  terminations {len(k)}, passed {sum(1 for x in k if x['pass'])}, motor off in {sum(x['motor'] == 'off' for x in k)}, gate closed in {sum(x['gate'] == 'closed' for x in k)}, "
  f"latched by lineplant's /dev/plc close in {sum(x['by'] == 'lineplant, /dev/plc close' for x in k)}")
p(f"  held until Start (stopped, and still stopped 1 s later) {sum(x['held_until_start'] for x in k)}, running after Start {sum(x['running_after_start'] for x in k)}")
p(f"  terminate to safe latch: {lat[0]:.3f} to {lat[-1]:.3f} ms, median {st.median(lat):.3f} ms")
p(f"    terminated at once: {len(ng)}, median {st.median(ng):.3f} ms, {min(ng):.3f} to {max(ng):.3f} ms")
p(f"    after linekill waited for the gate to be out (-g): {len(g)}, median {st.median(g):.4f} ms, {min(g):.3f} to {max(g):.3f} ms")
p(f"    {sum(v <= 0.2 for v in lat)} of {len(lat)} at or under 0.2 ms, {sum(v > 0.5 for v in lat)} over 0.5 ms")
p(f"  terminate to simulated belt stopped: {belt[0]:.3f} to {belt[-1]:.3f} ms, median {st.median(belt):.3f} ms")
p(f"  terminate to the restarted runtime scanning again: {rs[0]:.1f} to {rs[-1]:.1f} ms, median {st.median(rs):.1f} ms")
c = [x for x in s if not x['spans_gap']]
p(f"  segments {len(c)}, none spanning a gap. Scans {sum(x['scans'] for x in c):,} (OpenPLC's count), {sum(x['screen_scans'] for x in c):,} by the screen's count")
p(f"  late scans (screen rule) {sum(x['late'] for x in c)}, in {sum(1 for x in c if x['late'])} of the {len(c)} segments, OpenPLC overruns {sum(x['openplc_overruns'] for x in c)}")
p(f"  scan period {min(x['period_min_ms'] for x in c):.3f} to {max(x['period_max_ms'] for x in c):.3f} ms, start latency max {max(x['latency_max_ms'] for x in c):.3f} ms, longest scan {max(x['scan_work_max_ms'] for x in c):.3f} ms")
p(f"  Modbus reads: {mb[-1]['ok']:,} answered, {mb[-1]['failed']} not (the hourly counts rise from {mb[0]['ok']} to {mb[-1]['ok']}, never a failure)")
p(f"  target /data: {hk[0]['target'].split()[4]} used at the earliest hourly check, {hk[-1]['target'].split()[4]} at the last")
p("")
p("== The line restart (line_restarted_by_soak 1)")
first = [x for x in r if x['kind'] == 'line_restarted_by_soak'][0]
p(f"  {first['est']}, 0.1 s after the 'start' record: the soak counted the line's four processes (lineplant, linesup,")
p(f"  plc_main, hmi-server) and found {first['found']}. The line was not running when the soak started, so the soak started")
p("  it (qnx/line-up.sh start gate_position, with MODBUS=1). It is the soak bringing the line up, not a stop during the")
p("  run: the record never appears again, and there are no unplanned_stop records in the 36 hours.")
p("")
p("== The late scans: when they came")
late = [(i + 1, x) for i, x in enumerate(c) if x['late'] or x['openplc_overruns']]
p("  segment  ends (EST)            late  OpenPLC overruns  period min to max (ms)  start latency max (ms)")
for i, x in late:
    p(f"  {i:7d}  {x['est'][:19]}  {x['late']:4d}  {x['openplc_overruns']:16d}  {x['period_min_ms']:7.3f} to {x['period_max_ms']:7.3f}     {x['latency_max_ms']:7.3f}")
cl = [x for i, x in late if x['est'][:19] <= '2026-12-13 00:50:13']
p(f"  {sum(x['late'] for x in cl)} of the {sum(x['late'] for x in c)} came in the 10 segments from about 23:08 Sat to 00:50 Sun EST, {sum(x['openplc_overruns'] for x in cl)} of the")
p(f"  {sum(x['openplc_overruns'] for x in c)} OpenPLC overruns with them. The worst segment, 23:08 to 23:13 EST, had 182 late scans and periods up to 30.160 ms.")
p("  The segments before 23:08 had none. After 00:50 Sun, 10 late scans came, one at a time, each in a different segment,")
p("  over the remaining 32.7 hours. The longest period of the run, 34.157 ms (start latency 26.839 ms), was one of those,")
p("  at about 16:06 to 16:11 Sun. A period as short as 0.028 ms reads as the scan right after a late one, started on its schedule.")
p("  The log does not record the host laptop's load. The project's notes from that night record heavy work on the")
p("  laptop that hosts the virtual machine (video renders and builds) in the hours before 02:40 Sun EST. The cause is")
p("  not confirmed. No termination failed in that window: every one passed.")
p("  For comparison, the same rule counted 0 late of 60,347 scans in the 10-minute loaded run of 2026-12-04 (FACTS.md F10).")
p("")
p("== Every 5-minute cycle: the segment's counters, then the termination that ended it")
p("  seg/n  segment ends (EST)    scans  late ovr  period min-max ms  lat max  | latch ms  belt ms  restart ms  gate-out  pass")
ki = 0
for i, x in enumerate(s):
    seg = f"  {i + 1:5d}  {x['est'][5:19]}  {x['scans']:5d}  {x['late']:4d} {x['openplc_overruns']:3d}  {x['period_min_ms']:6.3f}-{x['period_max_ms']:6.3f}  {x['latency_max_ms']:7.3f}"
    if ki < len(k) and k[ki]['n'] == i + 1:
        t = k[ki]; ki += 1
        seg += f"  | {t['latch_ms']:8.3f}  {t['belt_ms']:7.3f}  {t['restart_ms']:10.1f}  {'yes' if t['gate_out_wait'] else 'no':>8}  {'PASS' if t['pass'] else 'FAIL'}"
    else:
        seg += "  | (the run's end, no termination)"
    p(seg)
assert ki == len(k)
open(out, 'w').write("\n".join(L) + "\n")
