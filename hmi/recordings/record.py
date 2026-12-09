#!/usr/bin/env python3
"""Record the controller's event stream through one stop and Start, for the 3D view's ?replay= option.

    qnx/line-up.sh start gate_position
    hmi/recordings/record.py stop-and-start      writes hmi/recordings/stop-and-start.json
    LEAD_BOXES=4 hmi/recordings/record.py <name>   four boxes diverted before the stop (default 1)

Box 1 is placed and diverted (or the first LEAD_BOXES boxes, one after another). The next box is placed and the runtime is terminated before the box reaches the arrival beam, so
the restarted program sees it arrive. Then Start, and that box is diverted. Every state document is kept as it was sent, in
one connection without gaps, with its arrival time. The script stops with an error if the line did anything else.
"""
import datetime, json, os, pathlib, subprocess, sys, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
WAIT_BEFORE_START_S, TAIL_S = 4.0, 3.5
LEAD_BOXES = int(os.environ.get('LEAD_BOXES', '1'))


def target(command):
    """Run a command in the line's folder on the target, with the settings in qnx/env.sh."""
    return subprocess.run(['bash', '-c', 'source qnx/env.sh; qnx_target ""; ssh -n "${SSH_OPTS[@]}" "$T" "cd $QNX_TARGET_DIR && $0"', command],
                          cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip()


def shell(command):
    return subprocess.run(['bash', '-c', command], cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip()


def main():
    name = sys.argv[1]
    ip = shell('source qnx/env.sh; qnx_target ""; echo "$QNX_TARGET_IP"')
    api = f'http://{ip}:8080/api'
    config = json.load(urllib.request.urlopen(f'{api}/config', timeout=3))
    docs, arrived, done = [], [], threading.Event()

    def listen():
        with urllib.request.urlopen(f'{api}/events', timeout=5) as stream:
            for line in stream:
                if line.startswith(b'data:'):
                    docs.append(json.loads(line[5:])); arrived.append(round(time.monotonic() * 1000, 1))
                if done.is_set():
                    return

    def send(command):
        urllib.request.urlopen(f'{api}/command', data=command.encode(), timeout=3).read()

    def wait(what, true, seconds=8):
        end = time.monotonic() + seconds
        while not (docs and true(docs[-1])):
            if time.monotonic() > end or not listener.is_alive():
                sys.exit(f'not seen in {seconds} s: {what}')
            time.sleep(0.01)

    def result(doc, box):
        return next((b['result'] for b in doc['boxes'] if b['id'] == box), None)

    started = datetime.datetime.now().astimezone()
    listener = threading.Thread(target=listen, daemon=True); listener.start()
    wait('the line running with no box on it', lambda d: d['belt']['running'] and d['supervisor']['state'] == 'OK' and not any(b['lane'] == 'belt' for b in d['boxes']))
    lead = max([b['id'] for b in docs[-1]['boxes']], default=0) + 1
    time.sleep(1.0)
    for box in range(lead, lead + LEAD_BOXES):
        send('box')
        wait(f'box {box} diverted', lambda d: result(d, box) == 'diverted')
        time.sleep(1.6)
    first = lead + LEAD_BOXES - 1
    before_beam_mm = -config['box_start_mm']
    delay = max(0.03, (before_beam_mm - 14) / config['nominal_speed_mm_s'] - 0.02)   # stop about 14 mm before the beam
    terminated = target(f'echo box > /dev/plc; sleep {delay:.3f}; bin/linekill --brief')
    wait('outputs safe until Start', lambda d: d['plc']['state'] == 'RUNNING' and d['supervisor']['state'] == 'SAFE_STATE')
    stopped_at = next(b['pos_mm'] for b in docs[-1]['boxes'] if b['id'] == first + 1)
    if stopped_at >= 0:
        sys.exit(f'box {first + 1} had already reached the arrival beam ({stopped_at} mm). Run it again.')
    time.sleep(WAIT_BEFORE_START_S); send('start')
    wait(f'box {first + 1} diverted', lambda d: result(d, first + 1) == 'diverted')
    time.sleep(TAIL_S); done.set(); listener.join(3)

    # Belt speed while the motor was on, from the encoder position and the controller's clock
    runs = [(a, b) for a, b in zip(docs, docs[1:]) if a['belt']['running'] and b['belt']['running'] and b['t_ms'] > a['t_ms']]
    speed = sum(b['belt']['pos_mm'] - a['belt']['pos_mm'] for a, b in runs) / sum(b['t_ms'] - a['t_ms'] for a, b in runs) * 1000
    info = {
        'recorded_at': started.isoformat(timespec='seconds'),
        'commit': shell('git rev-parse HEAD'), 'target': 'QNX VM (QEMU, x86_64), simulated line', 'qnx': target('uname -srm'),
        'terminate': terminated.splitlines(), 'box_stopped_at_mm': stopped_at, 'belt_speed_mm_s': round(speed, 1),
        'longest_gap_ms': max(b['t_ms'] - a['t_ms'] for a, b in zip(docs, docs[1:])),
    }
    out = ROOT / 'hmi' / 'recordings' / f'{name}.json'
    line = lambda v: json.dumps(v, separators=(',', ':'))
    out.write_text('{' + ',\n'.join(f'{json.dumps(k)}:{line(v)}' for k, v in {**info, 'config': config, 'arrived_ms': [round(a - arrived[0], 1) for a in arrived]}.items())
                   + ',\n"events":[\n' + ',\n'.join(map(line, docs)) + '\n]}\n')
    print(json.dumps(info, indent=2)); print(f'{out}: {len(docs)} documents, {(docs[-1]["t_ms"] - docs[0]["t_ms"]) / 1000:.1f} s, {out.stat().st_size // 1024} KB')


main()
