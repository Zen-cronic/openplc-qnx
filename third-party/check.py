#!/usr/bin/env python3
"""Expected outputs against recorded ones, for third-party/run.sh.

    check.py plan <case> <recording path on the target>    write the plugin's play list to stdout
    check.py declared <case> <project folder>              the case covers every output the source sets
    check.py compare <case> <recording>                    every output, every scan, no tolerance
    check.py same <recording> <recording>                  two recordings hold the same values

The case format is in cases/README.md. Exit status 1 when something differs.
"""
import json
import os
import re
import sys

SCAN_MS = 20
SIZE = {"X": 1 << 1, "B": 1 << 8, "W": 1 << 16, "D": 1 << 32, "L": 1 << 64}


class Case:
    def __init__(self, path):
        self.ins, self.outs, self.steps, self.end = {}, {}, [], None
        for ln, line in enumerate(open(path), 1):
            line = line.split("#", 1)[0].strip()
            if not line:
                continue
            word = line.split()[0]
            try:
                if word in ("in", "out"):
                    _, name, addr = line.split()
                    assert re.fullmatch(r"%[IQM]([XBWDL]\d+|X\d+\.[0-7])", addr)
                    (self.ins if word == "in" else self.outs)[name] = addr[1:]
                elif word == "at":
                    when, sets, exp = (x.strip() for x in line[2:].split("|"))
                    self.steps.append((self.scan(when), self.pairs(sets, self.ins), self.pairs(exp, self.outs)))
                elif word == "end":
                    self.end = self.scan(line.split()[1])
                else:
                    raise ValueError("unknown line")
            except (ValueError, AssertionError, KeyError) as e:
                sys.exit(f"{path}:{ln}: {line!r}: {e}")
        scans = [s[0] for s in self.steps]
        if not scans or scans[0] != 0 or scans != sorted(set(scans)) or not self.end or self.end <= scans[-1]:
            sys.exit(f"{path}: times must start at 0 and rise to 'end'")
        if set(self.steps[0][2]) != set(self.outs):
            sys.exit(f"{path}: the first line must give every output")

    @staticmethod
    def scan(ms):
        n, rest = divmod(int(ms), SCAN_MS)
        if rest:
            raise ValueError(f"not a multiple of {SCAN_MS} ms")
        return n

    @staticmethod
    def pairs(text, names):
        """NAME=VALUE pairs; a value is a whole number, or 20k: 20 per scan since the line."""
        out = {}
        for p in text.split():
            name, v = p.split("=")
            names[name]
            slope = v.endswith("k")
            out[name] = (0, int(v[:-1])) if slope else (int(v), 0)
        return out

    def wrap(self, name, v):
        addr = self.ins.get(name) or self.outs[name]
        return v % SIZE[addr[1]]

    def expected(self):
        """Yield (scan, {output: value}) for every scan."""
        now, i = {}, 0
        for n in range(self.end):
            if i < len(self.steps) and self.steps[i][0] == n:
                now.update({k: (n, v) for k, v in self.steps[i][2].items()})
                i += 1
            yield n, {k: self.wrap(k, base + slope * (n - at)) for k, (at, (base, slope)) in now.items()}


def plan(case, path):
    print(f"out {path}\nscans {case.end}")
    for a in case.outs.values():
        print("rec", a)
    for n, sets, _ in case.steps:
        for name, (v, _) in sets.items():
            print("set", n, case.ins[name], case.wrap(name, v))


def written_names(path):
    """Names a program assigns: ST assignments, or an LD drawing's coils and block output pins."""
    text = open(path, encoding="utf-8").read()
    head, _, body = text.rpartition("END_VAR")
    if path.endswith(".st"):
        body = re.sub(r"\(\*.*?\*\)|//[^\n]*", " ", body, flags=re.S)
        # inside a call's parentheses, NAME := is a parameter, not an assignment
        while True:
            flat = re.sub(r"\([^()]*\)", " ", body)
            if flat == body:
                break
            body = flat
        return head, set(re.findall(r"(\w+)\s*:=", body))
    names = set()
    for rung in json.loads(body[body.index("{"):body.rindex("}") + 1])["rungs"]:
        for node in rung["nodes"]:
            var = node["data"].get("variable") or {}
            if node["type"] == "coil" or (node["type"] == "variable" and node["data"].get("variant") == "output"):
                names.add(var.get("name"))
    return head, names - {None, ""}


def declared(case, project):
    """Every %I/%Q/%M the source declares is in the case or never used; inputs are never written, outputs are."""
    bad = []
    decl, written = {}, set()
    for folder, _, files in os.walk(os.path.join(project, "pous")):
        for f in files:
            if f.endswith((".st", ".ld")):
                head, w = written_names(os.path.join(folder, f))
                written |= w
                head = re.sub(r"\(\*.*?\*\)", " ", head, flags=re.S)
                decl.update({n: a for n, a in re.findall(r"(\w+)\s*:\s*\w+\s+AT\s+%([\w.]+)", head)})
                decl.update({n: a for n, a in re.findall(r"^\s*(\w+)\s+AT\s+%([\w.]+)\s*:", head, re.M)})
    for n, a in decl.items():
        if n in written and a[0] != "I" and n not in case.outs:
            bad.append(f"{n} (%{a}) is set by the program but is not an 'out'")
        if n not in written and n not in case.ins:
            bad.append(f"{n} (%{a}) is read by the program but is not an 'in'")
    for n, a in {**case.ins, **case.outs}.items():
        if decl.get(n) != a:
            bad.append(f"{n}: the case says %{a}, the source says %{decl.get(n)}")
    bad += [f"{n} is an 'in' but the program sets it" for n in case.ins if n in written]
    bad += [f"{n} is an 'out' but the program never sets it" for n in case.outs if n not in written]
    if bad:
        print("\n".join(bad))
        return 1
    print(f"{len(case.ins)} inputs, {len(case.outs)} outputs: all the source declares")
    return 0


def read_recording(path):
    rows = [line.split() for line in open(path)]
    return rows[0][1:], rows[1:]


def compare(case, path):
    addrs, rows = read_recording(path)
    if addrs != list(case.outs.values()) or len(rows) != case.end:
        print(f"FAIL  the recording has {len(rows)} scans of {addrs}, not {case.end} of {list(case.outs.values())}")
        return 1
    wrong, first, seen, changes = 0, [], {n: set() for n in case.outs}, 0
    last = None
    for (n, want), row in zip(case.expected(), rows):
        for name, got in zip(case.outs, row[1:]):
            seen[name].add(got)
            if int(row[0]) != n or got != str(want[name]):
                wrong += 1
                if len(first) < 3:
                    first.append(f"{name} at {n * SCAN_MS} ms (scan {n}): expected {want[name]}, got {got}")
        changes += last is not None and row[1:] != last
        last = row[1:]
    still = [n for n, v in seen.items() if len(v) < 2]
    total = case.end * len(case.outs)
    print(f"{'FAIL' if wrong else 'PASS'}  {len(case.outs)} outputs x {case.end} scans = {total} values, {wrong} wrong; "
          f"outputs changed at {changes} scans" + (f"; never changed: {', '.join(still)}" if still else ""))
    for f in first:
        print("      " + f)
    return 1 if wrong else 0


def same(a, b):
    ra, rb = read_recording(a), read_recording(b)
    if ra == rb:
        print("same")
        return 0
    diff = [x[0] for x, y in zip(ra[1], rb[1]) if x != y]
    print(f"differ ({len(diff)} scans, first {diff[0] if diff else 'length'})")
    return 1


def main():
    a = sys.argv[1:]
    if len(a) != 3 or a[0] not in ("plan", "declared", "compare", "same"):
        sys.exit(__doc__)
    if a[0] == "same":
        return same(a[1], a[2])
    case = Case(a[1])
    return {"plan": plan, "declared": declared, "compare": compare}[a[0]](case, a[2]) or 0


sys.exit(main())
