#!/usr/bin/env python3
"""Put one fault into a copy of a program, to show that the check can fail.

    control.py <conveyor|garage> <project copy>

conveyor: the 3 s start warning becomes 3.02 s, one scan longer.
garage:   the top limit contact in the "up" rung is no longer negated.
"""
import json
import os
import sys

which, proj = sys.argv[1:]
if which == "conveyor":
    path = os.path.join(proj, "pous/programs/main.st")
    text = open(path, encoding="utf-8").read()
    assert text.count("PT := T#3s") == 1
    text = text.replace("PT := T#3s", "PT := T#3020ms")
elif which == "garage":
    path = os.path.join(proj, "pous/programs/main.ld")
    text = open(path, encoding="utf-8").read()
    a, b = text.index("{", text.rindex("END_VAR")), text.rindex("}") + 1
    ld = json.loads(text[a:b])
    hits = [n for n in ld["rungs"][0]["nodes"] if n["type"] == "contact" and n["data"]["variable"]["name"] == "top_limit"]
    assert len(hits) == 1 and hits[0]["data"]["variant"] == "negated"
    hits[0]["data"]["variant"] = "default"
    text = text[:a] + json.dumps(ld, indent=2) + text[b:]
else:
    sys.exit(__doc__)
open(path, "w", encoding="utf-8").write(text)
