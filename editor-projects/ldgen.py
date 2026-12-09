#!/usr/bin/env python3
"""Write the two conveyor ladder programs as OpenPLC Editor v4.4.0 LD projects.

This writes the Editor's own project files (project.json, devices/, and the
LD diagram in pous/programs/main.ld). It is a stand-in for drawing the same
rungs in the Editor GUI; the Editor CLI then compiles them
(`open-plc-editor --cli compile`, LD -> ST -> STruC++ C++), and nothing here
writes ST or C++.

    python3 editor-projects/ldgen.py      # writes editor-projects/gate_time and gate_position
    LINE_CONF=other.conf python3 editor-projects/ldgen.py   # from another line.conf

I/O map (the conveyor plugin, qnx/plugins/conveyor_plugin.c):
    %IX0.0 Arrival   arrival break-beam      %QX0.0 Motor  belt motor run
    %IX0.1 GateBeam  gate break-beam         %QX0.1 Gate   gate servo to divert
    %IX0.2 Run       run switch
    %ID0   Encoder   belt encoder counts (UDINT)

Constants, read from config/line.conf each run (qnx/calibrate.sh changes it;
then run this, and qnx/build-program.sh for each program):
    lead           = gate_swing_ms * belt_speed_mm_s: the gate is told this early so
                     the paddle is across the belt when the box arrives
    gate_time      DelayT.PT  = (sensor_to_gate_mm - lead) / belt_speed_mm_s = 300 / 200 = T#1500ms
    gate_position  GateCounts = (sensor_to_gate_mm - lead) / mm_per_count    = 300 / 0.1 = 3000
    both           HoldT.PT   = gate_hold_ms = T#200ms
(the values after "=" are today's, with gate_swing_ms = 0)
"""
import itertools
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCAN = "T#10ms"


def line_conf(path):
    """key = value pairs from config/line.conf ('#' starts a comment)."""
    conf = {}
    with open(path) as f:
        for line in f:
            line = line.split("#", 1)[0].strip()
            if "=" in line:
                k, v = (x.strip() for x in line.split("=", 1))
                conf[k] = v
    return conf


CONF = line_conf(os.environ.get("LINE_CONF", os.path.join(HERE, "..", "config", "line.conf")))
G_MM = float(CONF["sensor_to_gate_mm"])
V_MM_S = float(CONF["belt_speed_mm_s"])
MM_PER_COUNT = float(CONF["mm_per_count"])
SWING_MS = float(CONF.get("gate_swing_ms", "0"))
HOLD_MS = round(float(CONF["gate_hold_ms"]))
LEAD_MM = SWING_MS / 1000 * V_MM_S
DELAY_MS = round((G_MM - LEAD_MM) / V_MM_S * 1000)
GATE_COUNTS = round((G_MM - LEAD_MM) / MM_PER_COUNT)
LEAD_NOTE = f", {SWING_MS:g} ms early for the gate's swing" if LEAD_MM > 0 else ""
_ids = itertools.count(7100001)


def nid():
    return str(next(_ids))


def handle(hid, side, kind, x, y, rx, ry):
    return {"glbPosition": {"x": x, "y": y}, "relPosition": {"x": rx, "y": ry}, "id": hid,
            "position": side, "isConnectable": False, "type": kind,
            "style": {"left": -3} if side == "left" else {"right": -3}}


class Rung:
    def __init__(self, rid, comment):
        self.id, self.comment, self.nodes, self.edges = rid, comment, [], []
        self.left = self._rail("left")

    def _rail(self, side):
        x = 0 if side == "left" else 900
        hid = f"{side}-rail"
        h = handle(hid, "right" if side == "left" else "left", "source" if side == "left" else "target", x + 3, 50, 3, 20)
        n = {"id": f"{side}-rail-{self.id}", "type": "powerRail", "position": {"x": x, "y": 30},
             "data": {"handles": [h], "inputHandles": [] if side == "left" else [h],
                      "outputHandles": [h] if side == "left" else [],
                      ("outputConnector" if side == "left" else "inputConnector"): h,
                      "numericId": nid(), "variant": side, "variable": {"name": ""}, "executionOrder": 0,
                      "draggable": False, "selectable": False, "deletable": False},
             "width": 3, "height": 40, "measured": {"width": 3, "height": 40},
             "draggable": False, "selectable": False, "selected": False}
        self.nodes.append(n)
        return n

    def edge(self, src, sh, dst, th):
        self.edges.append({"id": f"e_{src['id']}_{dst['id']}__{sh}_{th}", "source": src["id"],
                           "target": dst["id"], "sourceHandle": sh, "targetHandle": th})

    def _io(self, kind, var, variant, x, y=38):
        w = 24 if kind == "contact" else 28
        hi = handle("input", "left", "target", x, y + 12, 0, 12)
        ho = handle("output", "right", "source", x + w, y + 12, w, 12)
        n = {"id": f"{kind.upper()}_{self.id}_{var}_{x}", "type": kind, "position": {"x": x, "y": y},
             "data": {"handles": [hi, ho], "variant": variant, "inputHandles": [hi], "outputHandles": [ho],
                      "inputConnector": hi, "outputConnector": ho, "numericId": nid(),
                      "variable": {"name": var, "location": "", "documentation": ""},
                      "executionOrder": 0, "draggable": True, "selectable": True, "deletable": True},
             "width": w, "height": 24, "measured": {"width": w, "height": 24},
             "draggable": True, "selectable": True, "selected": False}
        self.nodes.append(n)
        return n

    def contact(self, var, variant="default", x=80):
        return self._io("contact", var, variant, x)

    def coil(self, var, variant="default", x=760):
        return self._io("coil", var, variant, x)

    def block(self, type_name, kind, instance, pins, x=300, y=20):
        """pins: [(name, class, type)] in declaration order."""
        ins = [p for p in pins if p[1] == "input"]
        outs = [p for p in pins if p[1] == "output"]
        hs_in = [handle(p[0], "left", "target", x, y + 30 + 24 * i, 0, 30 + 24 * i) for i, p in enumerate(ins)]
        hs_out = [handle(p[0], "right", "source", x + 216, y + 30 + 24 * i, 216, 30 + 24 * i) for i, p in enumerate(outs)]
        variant = {"name": type_name, "type": kind, "documentation": "", "extensible": False,
                   "variables": [{"name": n, "class": c, "type": {"definition": "base-type" if t in ("BOOL", "TIME", "UDINT", "UINT") else "generic-type", "value": t}}
                                 for n, c, t in pins]}
        n = {"id": f"BLOCK_{self.id}_{type_name}_{x}", "type": "block", "position": {"x": x, "y": y},
             "data": {"handles": hs_in + hs_out, "inputHandles": hs_in, "outputHandles": hs_out,
                      "inputConnector": hs_in[0], "outputConnector": hs_out[0], "numericId": nid(),
                      "variant": variant, "variable": {"name": instance}, "executionOrder": 0,
                      "executionControl": False, "lockExecutionControl": False, "connectedVariables": [],
                      "draggable": True, "selectable": True, "deletable": True},
             "width": 216, "height": 128, "measured": {"width": 216, "height": 128},
             "draggable": True, "selectable": True, "selected": False}
        self.nodes.append(n)
        return n

    def var(self, block, pin, name, typ, variant, y):
        """A variable box hanging on a block pin (Editor LD 'variable' node)."""
        x = block["position"]["x"] + (-140 if variant == "input" else 240)
        h = (handle("output", "right", "source", x + 110, y + 12, 110, 12) if variant == "input"
             else handle("input", "left", "target", x, y + 12, 0, 12))
        n = {"id": f"VAR_{block['id']}_{pin}", "type": "variable", "position": {"x": x, "y": y},
             "data": {"handles": [h], "inputHandles": [] if variant == "input" else [h],
                      "outputHandles": [h] if variant == "input" else [],
                      "inputConnector": None if variant == "input" else h,
                      "outputConnector": h if variant == "input" else None,
                      "numericId": nid(), "variable": {"name": name}, "executionOrder": 0, "variant": variant,
                      "block": {"id": block["id"], "handleId": pin, "variableType": {"definition": "base-type", "value": typ}},
                      "draggable": False, "selectable": True, "deletable": False},
             "width": 110, "height": 24, "measured": {"width": 110, "height": 24}}
        self.nodes.append(n)
        if variant == "input":
            self.edge(n, "output", block, pin)
        else:
            self.edge(block, pin, n, "input")
        return n

    def chain(self, *items):
        """Wire left rail -> items (node or (node, in_handle, out_handle)) -> right rail."""
        right = self._rail("right")
        prev, ph = self.left, "left-rail"
        for it in items:
            node, ih, oh = it if isinstance(it, tuple) else (it, "input", "output")
            self.edge(prev, ph, node, ih)
            prev, ph = node, oh
        self.edge(prev, ph, right, "right-rail")

    def json(self):
        return {"id": self.id, "comment": self.comment, "defaultBounds": [900, 160], "reactFlowViewport": [900, 160],
                "selectedNodes": [], "nodes": self.nodes, "edges": self.edges}


TON = [("IN", "input", "BOOL"), ("PT", "input", "TIME"), ("Q", "output", "BOOL"), ("ET", "output", "TIME")]


def common_rungs(rungs, start):
    r = Rung(f"rung_{start}", "Belt runs while the run switch is on")
    r.chain(r.contact("Run"), r.coil("Motor"))
    rungs.append(r)


def hold_rung(rungs, n):
    r = Rung(f"rung_{n}", f"Hold the gate out for {HOLD_MS} ms, then finish with this box")
    b = r.block("TON", "function-block", "HoldT", TON, x=300)
    r.var(b, "PT", f"T#{HOLD_MS}ms", "TIME", "input", 74)
    r.chain(r.contact("Gate", x=80), (b, "IN", "Q"), r.coil("Tracking", "reset"))
    rungs.append(r)


def gate_time():
    rungs = []
    common_rungs(rungs, 1)
    r = Rung("rung_2", "A box breaks the arrival beam: start tracking it")
    r.chain(r.contact("Arrival", "risingEdge"), r.coil("Tracking", "set"))
    rungs.append(r)
    r = Rung("rung_3", f"Calibrated timer: open the gate {DELAY_MS / 1000:g} s after arrival "
                       f"({G_MM:g} mm at {V_MM_S:g} mm/s{LEAD_NOTE})")
    b = r.block("TON", "function-block", "DelayT", TON, x=300)
    r.var(b, "PT", f"T#{DELAY_MS}ms", "TIME", "input", 74)
    r.chain(r.contact("Tracking"), (b, "IN", "Q"), r.coil("Gate"))
    rungs.append(r)
    hold_rung(rungs, 4)
    variables = """    Arrival AT %IX0.0 : BOOL;
    GateBeam AT %IX0.1 : BOOL;
    Run AT %IX0.2 : BOOL;
    Encoder AT %ID0 : UDINT;
    Motor AT %QX0.0 : BOOL;
    Gate AT %QX0.1 : BOOL;
    Tracking : BOOL;
    DelayT : TON;
    HoldT : TON;"""
    return rungs, variables


QLEN = 16   # gate positions the queue holds: 15, far more boxes than fit between the beam and the gate
ADD = [("IN1", "input", "UDINT"), ("IN2", "input", "UDINT"), ("OUT", "output", "UDINT")]
ADD_UINT = [("IN1", "input", "UINT"), ("IN2", "input", "UINT"), ("OUT", "output", "UINT")]
SEL_UDINT = [("G", "input", "BOOL"), ("IN0", "input", "UDINT"), ("IN1", "input", "UDINT"), ("OUT", "output", "UDINT")]
SEL_UINT = [("G", "input", "BOOL"), ("IN0", "input", "UINT"), ("IN1", "input", "UINT"), ("OUT", "output", "UINT")]


def step_on(r, index, x=160):
    """Blocks for (index + 1) MOD QLEN, wired into a SEL that writes it back to index; returns the SEL."""
    add = r.block("ADD", "function", "", ADD_UINT, x=x, y=110)
    r.var(add, "IN1", index, "UINT", "input", 140)
    r.var(add, "IN2", "1", "UINT", "input", 164)
    mod = r.block("MOD", "function", "", ADD_UINT, x=x + 360, y=110)
    r.edge(add, "OUT", mod, "IN1")
    r.var(mod, "IN2", str(QLEN), "UINT", "input", 188)
    sel = r.block("SEL", "function", "", SEL_UINT, x=x + 720)
    r.var(sel, "IN0", index, "UINT", "input", 74)
    r.edge(mod, "OUT", sel, "IN1")
    r.var(sel, "OUT", index, "UINT", "output", 50)
    return sel


def gate_position():
    """Each box that breaks the arrival beam gets its own gate position, queued in arrival order;
    the gate opens for the box at the front of the queue. A box arriving while another is still on
    its way to the gate no longer replaces that box's position."""
    rungs = []
    common_rungs(rungs, 1)
    r = Rung("rung_2", f"A box breaks the arrival beam: queue its gate position, encoder count + {GATE_COUNTS} "
                       f"({G_MM - LEAD_MM:g} mm{LEAD_NOTE})")
    add = r.block("ADD", "function", "", ADD, x=200, y=110)
    r.var(add, "IN1", "Encoder", "UDINT", "input", 140)
    r.var(add, "IN2", "GateCounts", "UDINT", "input", 164)
    sel = r.block("SEL", "function", "", SEL_UDINT, x=520)
    r.var(sel, "IN0", "Queue[Head]", "UDINT", "input", 74)
    r.edge(add, "OUT", sel, "IN1")
    r.var(sel, "OUT", "Queue[Head]", "UDINT", "output", 50)
    edge = r.contact("Arrival", "risingEdge")
    r.edge(r.left, "left-rail", edge, "input")
    r.edge(edge, "output", sel, "G")
    rungs.append(r)
    r = Rung("rung_3", f"...and move the back of the queue on by one (it holds {QLEN - 1} boxes)")
    sel = step_on(r, "Head")
    edge = r.contact("Arrival", "risingEdge")
    r.edge(r.left, "left-rail", edge, "input")
    r.edge(edge, "output", sel, "G")
    rungs.append(r)
    r = Rung("rung_4", "A box is tracked while the queue is not empty")
    ne = r.block("NE", "function", "", [("IN1", "input", "UINT"), ("IN2", "input", "UINT"), ("OUT", "output", "BOOL")], x=300)
    r.var(ne, "IN1", "Head", "UINT", "input", 50)
    r.var(ne, "IN2", "Tail", "UINT", "input", 74)
    r.var(ne, "OUT", "Tracking", "BOOL", "output", 50)
    rungs.append(r)
    r = Rung("rung_5", "Encoder at or past the gate position of the box at the front of the queue?")
    ge = r.block("GE", "function", "", [("IN1", "input", "UDINT"), ("IN2", "input", "UDINT"), ("OUT", "output", "BOOL")], x=300)
    r.var(ge, "IN1", "Encoder", "UDINT", "input", 50)
    r.var(ge, "IN2", "Queue[Tail]", "UDINT", "input", 74)
    r.var(ge, "OUT", "AtGate", "BOOL", "output", 50)
    rungs.append(r)
    r = Rung("rung_6", "Position trigger: open the gate when the tracked box reaches the gate")
    r.chain(r.contact("Tracking"), r.contact("AtGate", x=200), r.coil("Gate"))
    rungs.append(r)
    r = Rung("rung_7", f"Hold the gate out for {HOLD_MS} ms, then finish with this box: the next one in the queue is tracked")
    ton = r.block("TON", "function-block", "HoldT", TON, x=200, y=200)
    r.var(ton, "PT", f"T#{HOLD_MS}ms", "TIME", "input", 254)
    sel = step_on(r, "Tail", x=520)
    gate = r.contact("Gate", x=80)
    r.edge(r.left, "left-rail", gate, "input")
    r.edge(gate, "output", ton, "IN")
    r.edge(ton, "Q", sel, "G")
    rungs.append(r)
    variables = """    Arrival AT %IX0.0 : BOOL;
    GateBeam AT %IX0.1 : BOOL;
    Run AT %IX0.2 : BOOL;
    Encoder AT %ID0 : UDINT;
    Motor AT %QX0.0 : BOOL;
    Gate AT %QX0.1 : BOOL;
    Tracking : BOOL;
    AtGate : BOOL;
    Queue : ARRAY[0..""" + str(QLEN - 1) + """] OF UDINT;
    Head : UINT;
    Tail : UINT;
    GateCounts : UDINT := """ + str(GATE_COUNTS) + """;
    HoldT : TON;"""
    return rungs, variables


IO_SIM = {
    "name": "io_sim", "protocol": "modbus-tcp",
    "modbusTcpConfig": {
        "transport": "tcp", "host": "127.0.0.1", "port": 502, "slaveId": 1, "timeout": 1000,
        "ioGroups": [
            {"id": "grp-di", "name": "beams", "functionCode": "2", "offset": "0", "length": 3, "cycleTime": 100,
             "errorHandling": "keep-last-value",
             "ioPoints": [{"id": f"pt-di{i}", "name": f"di_{i}", "type": "%IX", "iecLocation": f"%IX0.{i}", "alias": ""} for i in range(3)]},
            {"id": "grp-enc", "name": "encoder", "functionCode": "4", "offset": "0", "length": 2, "cycleTime": 100,
             "errorHandling": "keep-last-value",
             "ioPoints": [{"id": "pt-enc", "name": "encoder", "type": "%ID", "iecLocation": "%ID0", "alias": ""}]},
            {"id": "grp-do", "name": "actuators", "functionCode": "15", "offset": "0", "length": 2, "cycleTime": 100,
             "errorHandling": "keep-last-value",
             "ioPoints": [{"id": f"pt-do{i}", "name": f"do_{i}", "type": "%QX", "iecLocation": f"%QX0.{i}", "alias": ""} for i in range(2)]},
        ],
    },
}


def write_project(name, rungs, variables):
    root = os.path.join(HERE, name, name)
    os.makedirs(os.path.join(root, "pous", "programs"), exist_ok=True)
    os.makedirs(os.path.join(root, "devices", "remote"), exist_ok=True)
    project = {"meta": {"name": name, "type": "plc-project"},
               "data": {"pous": [], "dataTypes": [], "libraries": [],
                        "configuration": {"resource": {
                            "tasks": [{"name": "task0", "triggering": "Cyclic", "interval": SCAN, "priority": 1}],
                            "instances": [{"name": "instance0", "program": "main", "task": "task0"}],
                            "globalVariables": []}}}}
    with open(os.path.join(root, "project.json"), "w") as f:
        json.dump(project, f, indent=2)
    body = {"name": "main", "rungs": [r.json() for r in rungs]}
    with open(os.path.join(root, "pous", "programs", "main.ld"), "w") as f:
        f.write(f"PROGRAM main\n  VAR\n{variables}\n  END_VAR\n\n")
        json.dump(body, f, indent=2)
        f.write("\nEND_PROGRAM\n")
    conf = {"deviceBoard": "OpenPLC Runtime v4", "communicationPort": "", "runtimeIpAddress": "",
            "vendorScreenData": {}, "vendorScreenDataByBoard": {},
            "persistentStorage": {"enabled": False, "path": "", "flushSeconds": 5}, "persistentStorageByBoard": {},
            "selectedPlatformOptions": {}, "vppPackagePinsByBoard": {},
            "targetDevice": {"orchestratorId": "", "deviceId": "", "deviceName": ""}}
    with open(os.path.join(root, "devices", "configuration.json"), "w") as f:
        json.dump(conf, f, indent=2)
    with open(os.path.join(root, "devices", "pin-mapping.json"), "w") as f:
        f.write("{}\n")
    with open(os.path.join(root, "devices", "remote", "io_sim.json"), "w") as f:
        json.dump(IO_SIM, f, indent=2)
    print(root)


if __name__ == "__main__":
    which = sys.argv[1:] or ["gate_time", "gate_position"]
    for w in which:
        write_project(w, *{"gate_time": gate_time, "gate_position": gate_position}[w]())
