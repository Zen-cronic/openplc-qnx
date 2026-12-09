#!/usr/bin/env python3
"""Turn kept QNX recordings into the floor view's replay files.

    third-party/export.py <folder from KEEP_REC> <program> ...     writes hmi/recordings/third-party/<program>.json

Each file holds, for one program, every output the program set as recorded on QNX (scan, value at each change), the
inputs the test set (from cases/<program>.case, the same play list run.sh gave the plugin), and where the program
comes from. Nothing is added: a value the recording does not have is not in the file.
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / 'hmi' / 'recordings' / 'third-party'
SCAN_MS = 20


def case_of(program):
    ins, outs, sets = {}, {}, {}
    for line in open(HERE / 'cases' / f'{program}.case'):
        line = line.split('#', 1)[0].strip()
        if not line:
            continue
        word = line.split()[0]
        if word in ('in', 'out'):
            _, name, addr = line.split()
            (ins if word == 'in' else outs)[name] = addr[1:]
        elif word == 'at':
            when, change, _ = (x.strip() for x in line[2:].split('|'))
            for pair in change.split():
                name, v = pair.split('=')
                sets.setdefault(name, []).append([int(when) // SCAN_MS, int(v)])
    return ins, outs, sets


def changes(column):
    out, last = [], None
    for scan, v in enumerate(column):
        if v != last:
            out.append([scan, v])
            last = v
    return out


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    kept = pathlib.Path(sys.argv[1])
    run = (kept / 'run.txt').read_text()
    when = re.search(r'^run\s+(.+?), third-party/run.sh at commit (\S+)', run, re.M)
    target = re.search(r'^target\s+(.+)$', run, re.M).group(1)
    rows = {line.split('\t')[0]: line.rstrip('\n').split('\t') for line in open(HERE / 'programs.tsv') if not line.startswith('#')}
    OUT.mkdir(parents=True, exist_ok=True)
    for program in sys.argv[2:]:
        _, repo, commit, folder, licence, author = rows[program]
        ins, outs, sets = case_of(program)
        lines = (kept / f'{program}.rec').read_text().split('\n')
        head, body = lines[0].split(), [line.split() for line in lines[1:] if line]
        addrs = head[1:]
        if addrs != list(outs.values()):
            sys.exit(f'{program}: the recording has {addrs}, the case {list(outs.values())}')
        if any(v == 'missing' for row in body for v in row):
            sys.exit(f'{program}: the recording has missing scans')
        names = list(outs)
        doc = {
            'program': program, 'author': author, 'licence': licence,
            'source': f'https://github.com/{repo}/tree/{commit}' + ('' if folder == '.' else f'/{folder}'),
            'recorded': when.group(1), 'run_commit': when.group(2), 'target': target,
            'scan_ms': SCAN_MS, 'scans': len(body),
            'outputs': {n: changes([int(r[i + 1]) for r in body]) for i, n in enumerate(names)},
            'inputs': {n: [[0, 0]] + [c for c in sets.get(n, []) if c[0] > 0] if not sets.get(n) or sets[n][0][0] > 0 else sets[n] for n in ins},
        }
        path = OUT / f'{program}.json'
        path.write_text(json.dumps(doc, separators=(',', ':')) + '\n')
        print(f'{path}: {len(body)} scans, {sum(len(v) for v in doc["outputs"].values())} output changes')


main()
