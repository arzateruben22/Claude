#!/usr/bin/env python3
"""Draw one film's camera rolls into edit.py's own cache, in several lanes.

  python3 tools/trailer/v3-rolls.py T2 0 2      # lane 0 of 2: every second take of Heat 5
  python3 tools/trailer/v3-rolls.py T2 1 2 &    # lane 1 of 2, at the same time
  python3 tools/trailer/v3-rolls.py T1V 0 2 night-needle-v    # leave out takes that are still being changed

Leave TRAILER_ANGLE unset: Mesa draws black blocks and dashes (proven 2026-12-27 on v2-h2 frame 51 and night-exit
frame 6; the same frames are clean on SwiftShader). `edit.py final --films T2 --edit-only` then cuts the film.
"""
import importlib.util
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
if os.environ.get('TRAILER_ANGLE'):
    sys.exit('Unset TRAILER_ANGLE first')
spec = importlib.util.spec_from_file_location('edit', ROOT / 'control/trailers-v2/edit.py')
edit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(edit)
film, lane, lanes = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
skip = set(sys.argv[4:])  # takes still being changed
edl = json.loads(edit.run(['node', edit.RIG / 'v2-edl.mjs', '--json']))
names = [n for n in dict.fromkeys(n for n, _ in edl['cuts'][film]['list']) if n in edl['shots'] and n not in skip]
for k, name in enumerate(names):
    if k % lanes == lane:
        job = [(name, f) for f in range(edl['shots'][name]['frames'])]
        for _, folder in edit.expose(job, edl['shots'], ROOT / 'dist', [], False):
            print('ready', name, folder, flush=True)
