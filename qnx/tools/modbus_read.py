#!/usr/bin/env python3
"""Read the conveyor line's I/O from OpenPLC's Modbus TCP server, with the standard library only.

  modbus_read.py <host> [port]                   one read: coils 0-7 and discrete inputs 0-7
  modbus_read.py <host> [port] --watch <s>       poll every 20 ms (--every <ms>) for <s> seconds, print each change
                                                 (reconnects when the runtime restarts the server)
  modbus_read.py <host> [port] --api <url>       with --watch: also poll the HMI backend's /api/state
                                                 and print the line's own view next to each change

What the addresses are on this line (the conveyor plugin's I/O, OpenPLC's default Modbus map):
  coil 0  %QX0.0  motor             discrete input 0  %IX0.0  arrival beam
  coil 1  %QX0.1  gate              discrete input 1  %IX0.1  gate beam
                                    discrete input 2  %IX0.2  run switch
It sends Modbus function 1 (read coils) and 2 (read discrete inputs) and nothing else: it never writes.
"""
import functools
import json
import signal
import socket
import struct
import sys
import time
import urllib.request

COILS = ["motor", "gate"]
INPUTS = ["arrival", "gate_beam", "run"]


class Client:
    def __init__(self, host, port):
        self.sock = socket.create_connection((host, port), timeout=2)
        self.tid = 0

    def read_bits(self, fc, addr, count):
        self.tid = (self.tid + 1) & 0xFFFF
        pdu = struct.pack(">BHH", fc, addr, count)
        self.sock.sendall(struct.pack(">HHHB", self.tid, 0, len(pdu) + 1, 1) + pdu)
        head = self._recv(7)
        tid, proto, length, unit = struct.unpack(">HHHB", head)
        body = self._recv(length - 1)
        if tid != self.tid or proto != 0:
            raise RuntimeError(f"bad reply header tid={tid} proto={proto}")
        if body[0] & 0x80:
            raise RuntimeError(f"Modbus exception {body[1]} for function {fc}")
        n = body[1]
        data = body[2:2 + n]
        return [(data[i // 8] >> (i % 8)) & 1 for i in range(count)]

    def _recv(self, n):
        buf = b""
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise RuntimeError("connection closed")
            buf += chunk
        return buf


def snapshot(c):
    coils = c.read_bits(1, 0, 8)
    inputs = c.read_bits(2, 0, 8)
    return dict(zip(COILS, coils)) | dict(zip(INPUTS, inputs))


def api_view(url):
    try:
        with urllib.request.urlopen(url, timeout=1) as r:
            s = json.load(r)
        b = s.get("belt", {})
        return f"line: belt.running={b.get('running')} gate.cmd={s.get('gate', {}).get('cmd')}"
    except Exception as e:  # the screen's backend is a cross-check, not required
        return f"line: ({e.__class__.__name__})"


print = functools.partial(print, flush=True)  # each line lands at once when the output is a file


def _stop(*_):
    raise KeyboardInterrupt


def main(argv):
    # SIGTERM (a script stopping the watch) ends it like the timer does, with the summary line
    signal.signal(signal.SIGTERM, _stop)
    if len(argv) < 2:
        print(__doc__)
        return 2
    host = argv[1]
    port = int(argv[2]) if len(argv) > 2 and argv[2].isdigit() else 5020
    watch = float(argv[argv.index("--watch") + 1]) if "--watch" in argv else 0
    api = argv[argv.index("--api") + 1] if "--api" in argv else None
    every = float(argv[argv.index("--every") + 1]) / 1000 if "--every" in argv else 0.02
    c = Client(host, port)
    t0 = time.monotonic()
    s = snapshot(c)
    stamp = time.strftime("%H:%M:%S")
    print(f"{stamp} Modbus TCP {host}:{port}  " + "  ".join(f"{k}={v}" for k, v in s.items()))
    if not watch:
        return 0
    reads, changes, errors, last = 1, 0, 0, s
    try:
        for r_, ch_, er_ in _poll(c, host, port, t0, watch, every, api, last):
            reads, changes, errors = reads + r_, changes + ch_, errors + er_
    except KeyboardInterrupt:
        pass
    print(f"{reads} reads in {time.monotonic() - t0:.0f} s, {changes} changes seen, {errors} reads without an answer")
    return 0


def _poll(c, host, port, t0, watch, every, api, last):
    """One (reads, changes, errors) step per poll, so an interrupt keeps the counts so far."""
    while time.monotonic() - t0 < watch:
        time.sleep(every)
        try:
            s = snapshot(c)
        except (OSError, RuntimeError) as e:
            # the server restarts with the runtime (a program change, a termination): count it, reconnect
            print(f"{time.strftime('%H:%M:%S')} +{time.monotonic() - t0:7.3f}s  no answer ({e}); reconnecting")
            yield 0, 0, 1
            time.sleep(0.5)
            try:
                c = Client(host, port)
            except OSError:
                pass
            continue
        diff = [f"{k} {last[k]}->{s[k]}" for k in s if s[k] != last[k]]
        yield 1, 1 if diff else 0, 0
        if diff:
            extra = f"   [{api_view(api)}]" if api else ""
            print(f"{time.strftime('%H:%M:%S')} +{time.monotonic() - t0:7.3f}s  " + ", ".join(diff) + extra)
        last = s


if __name__ == "__main__":
    sys.exit(main(sys.argv))
