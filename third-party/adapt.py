#!/usr/bin/env python3
"""Give a project copy what the Editor needs to compile it for OpenPLC Runtime v4.

    adapt.py <project copy> <the Editor's log of the refused compile>

Changes project settings only, never pous/ (the program). It prints what it did.

- "Nothing produces %IX on this target": the project was made for another board,
  whose pins stood behind its addresses. Adds devices/remote/qnx_io.json, a
  placeholder Modbus device that lists those addresses. It is never started here.
- "Duplicate address": the project declares the same addresses twice, as global
  variables and again in the program. Removes the global copies, if no program
  uses them (VAR_EXTERNAL).
"""
import json
import os
import re
import sys

# Modbus function code and point type for each area
AREA = {"%IX": "2", "%QX": "15", "%IW": "4", "%QW": "16"}

proj, log = sys.argv[1], open(sys.argv[2], encoding="utf-8", errors="replace").read()
text = ""
for folder, _, files in os.walk(os.path.join(proj, "pous")):
    for f in sorted(files):
        if f.endswith((".st", ".ld")):
            text += open(os.path.join(folder, f), encoding="utf-8").read().rpartition("END_VAR")[0]
did = []

if "Duplicate address" in log:
    path = os.path.join(proj, "project.json")
    data = json.load(open(path, encoding="utf-8"))
    res = data["data"]["configuration"]["resource"]
    if "VAR_EXTERNAL" in text:
        sys.exit("a program uses the global variables: not removing them")
    did.append(f"removed {len(res['globalVariables'])} global variables that repeat the program's own")
    res["globalVariables"] = []
    json.dump(data, open(path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)

missing = re.findall(r"Nothing produces (%[IQ][XW]) on this target", log)
if missing:
    groups = []
    for area in missing:
        addrs = sorted(set(re.findall(re.escape(area) + r"[\d.]+", text)),
                       key=lambda a: [int(x) for x in a[3:].split(".")])
        # one group per address: the addresses need not be next to each other
        for i, a in enumerate(addrs):
            tag = area[1:].lower() + str(i)
            groups.append({"id": "grp-" + tag, "name": tag, "functionCode": AREA[area], "offset": str(i), "length": 1,
                           "cycleTime": 100, "errorHandling": "keep-last-value",
                           "ioPoints": [{"id": "pt-" + tag, "name": tag, "type": area, "iecLocation": a, "alias": ""}]})
    dev = {"name": "qnx_io", "protocol": "modbus-tcp",
           "modbusTcpConfig": {"transport": "tcp", "host": "127.0.0.1", "port": 502, "slaveId": 1, "timeout": 1000, "ioGroups": groups}}
    os.makedirs(os.path.join(proj, "devices", "remote"), exist_ok=True)
    json.dump(dev, open(os.path.join(proj, "devices", "remote", "qnx_io.json"), "w"), indent=2)
    did.append(f"declared I/O for {len(groups)} addresses ({', '.join(missing)})")

if not did:
    sys.exit("nothing here to adapt")
print("; ".join(did))
