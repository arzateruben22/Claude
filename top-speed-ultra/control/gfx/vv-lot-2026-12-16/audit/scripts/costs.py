#!/usr/bin/env python3
"""V&V lot audit (2026-12-16): the cost tables for the README, from frames/costs-*.json and frames/drive-*.json.
   python3 costs.py <audit dir>   (prints Markdown)"""
import json, os, sys

F = os.path.join(sys.argv[1], 'frames')
def load(n):
    p = os.path.join(F, n)
    return json.load(open(p))['rows'] if os.path.exists(p) else []

TN = {'day': 'Sun 12:30', 'sunset': 'Sun 16:22', 'night': 'Sat 21:00'}
for size in ('phone', 'wide'):
    rows = load(f'costs-{size}.json')
    if not rows: continue
    print(f'\n**On foot, {size}** (frame = whole frame, `stats().pass`; parked = the parked-car rows; cars = parked count)\n')
    print('| view | time | Low calls / tris | HD calls / tris | Ultra calls / tris | parked Low / HD / Ultra | cars |')
    print('|---|---|---|---|---|---|---|')
    keys = sorted({(r['view'], r['time']) for r in rows}, key=lambda k: (k[0], ['day', 'sunset', 'night'].index(k[1])))
    for v, t in keys:
        cell, park, cars = [], [], ''
        for q in ('low', 'hd', 'ultra'):
            r = next((r for r in rows if r['view'] == v and r['time'] == t and r['q'] == q), None)
            if r:
                cell.append(f"{r['frame']['calls']} / {r['frame']['tris']:,}")
                park.append(f"{r['parked']['calls']}/{r['parked']['tris'] // 1000}k")
                cars = str(r.get('parkedCount', ''))
            else:
                cell.append('-'); park.append('-')
        print(f"| {v} | {TN[t]} | {' | '.join(cell)} | {' · '.join(park)} | {cars} |")
for size in ('phone', 'wide'):
    rows = load(f'drive-{size}.json')
    if not rows: continue
    cols = [(l, t) for l in ('retro', 'ultra') for t in ('day', 'night') if any(r.get('look') == l and r.get('time') == t for r in rows)]
    print(f'\n**From the car, {size}** (driving game, `perfCalls` / `perfTris`; m-* = the photo-mode match frames at the on-foot cameras; foot = the bar page after Get out)\n')
    print('| shot | ' + ' | '.join(f"{'Retro Low' if l == 'retro' else 'Ultra'} {t}" for l, t in cols) + ' |')
    print('|---|' + '---|' * len(cols))
    shots = []
    for r in rows:
        if r.get('shot') and r['shot'] not in shots: shots.append(r['shot'])
    for sh in shots:
        cells = []
        for l, t in cols:
            r = next((r for r in rows if r.get('shot') == sh and r.get('look') == l and r.get('time') == t and r.get('calls') is not None), None)
            cells.append(f"{r['calls']} / {r['tris']:,}" if r else '-')
        print(f"| {sh} | " + ' | '.join(cells) + ' |')
