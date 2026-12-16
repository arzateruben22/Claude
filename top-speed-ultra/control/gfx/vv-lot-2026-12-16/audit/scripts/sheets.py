#!/usr/bin/env python3
"""V&V lot audit (2026-12-16): labelled contact sheets from frames/ (JPEG in, JPEG out).
   python3 sheets.py <audit dir>
 - sheet-foot-<view>.jpg: one per on-foot view; phone (393x852 DPR 2) on the left, rows day / sunset / night, columns
   Low / HD / Ultra; 1440-wide frames on the right in the same grid. Each tile: quality, time, size, frame draw calls /
   triangles (stats().pass) and the parked cars' share.
 - sheet-car-drive.jpg: from the car (driving game): rolling up Claudina (cockpit, chase), at the Park prompt (cockpit,
   chase), the parked screen and the first on-foot frame; rows Retro Low / Ultra x day / night (+ wide).
 - sheet-agree-<view>.jpg: the same fixed camera in the driving world (m-<view>) beside the bar page's frame of it,
   Retro Low vs Low and Ultra vs Ultra, day and night.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

A = sys.argv[1]
F = os.path.join(A, 'frames')
try:
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
    BIG = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except OSError:
    FONT = BIG = ImageFont.load_default()
BG, FG, MUTE = (18, 20, 24), (240, 236, 226), (150, 150, 150)

def load_costs():
    rows = {}
    for n in ('costs-phone.json', 'costs-wide.json', 'drive-phone.json', 'drive-wide.json'):
        p = os.path.join(F, n)
        if os.path.exists(p):
            for r in json.load(open(p))['rows']:
                rows[r['file']] = r
    return rows
COSTS = load_costs()

def tile(name, w, h, label):
    p = os.path.join(F, name)
    t = Image.new('RGB', (w, h + 40), BG)
    if os.path.exists(p):
        im = Image.open(p).convert('RGB'); im.thumbnail((w, h)); t.paste(im, ((w - im.width) // 2, 40 + (h - im.height) // 2))
    else:
        ImageDraw.Draw(t).text((10, 40 + h // 2), 'not shot', fill=MUTE, font=FONT)
    d = ImageDraw.Draw(t)
    d.text((6, 2), label[0], fill=FG, font=FONT)
    d.text((6, 20), label[1], fill=MUTE, font=FONT)
    return t

def cost_line(name):
    r = COSTS.get(name)
    if not r: return ''
    if 'frame' in r:
        return f"{r['frame']['calls']} calls {r['frame']['tris'] / 1000:.0f}k tris | parked {r['parked']['calls']}/{r['parked']['tris'] / 1000:.0f}k ({r['parkedCount']})"
    if 'calls' in r and r.get('calls') is not None:
        return f"{r['calls']} calls {r['tris'] / 1000:.0f}k tris"
    return ''

def grid(cells, cols, w, h):
    rows = (len(cells) + cols - 1) // cols
    g = Image.new('RGB', (cols * (w + 6), rows * (h + 46)), BG)
    for i, (name, lab) in enumerate(cells):
        g.paste(tile(name, w, h, lab), ((i % cols) * (w + 6), (i // cols) * (h + 46)))
    return g

def save(img, title, out):
    s = Image.new('RGB', (img.width + 20, img.height + 50), BG)
    ImageDraw.Draw(s).text((10, 10), title, fill=FG, font=BIG)
    s.paste(img, (10, 45))
    s.save(os.path.join(A, out), quality=84)
    print(out, s.size)

QN = {'low': 'Low', 'hd': 'HD', 'ultra': 'Ultra'}
TN = {'day': 'Sun 12:30', 'sunset': 'Sun 16:22', 'night': 'Sat 21:00'}
views = sorted({r['view'] for r in COSTS.values() if 'view' in r})
for v in views:
    times = [t for t in ('day', 'sunset', 'night') if any(r.get('view') == v and r.get('time') == t for r in COSTS.values())]
    blocks = []
    for size, (w, h) in (('phone', (262, 568)), ('wide', (420, 236))):
        cells = []
        for t in times:
            for q in ('low', 'hd', 'ultra'):
                n = f'{v}-{q}-{t}-{size}.jpg'
                cells.append((n, (f'{QN[q]} {TN[t]} {size}', cost_line(n))))
        if any(os.path.exists(os.path.join(F, c[0])) for c in cells):
            blocks.append(grid(cells, 3, w, h))
    if not blocks: continue
    W = sum(b.width for b in blocks) + 20 * (len(blocks) - 1); H = max(b.height for b in blocks)
    img = Image.new('RGB', (W, H), BG); x = 0
    for b in blocks: img.paste(b, (x, 0)); x += b.width + 20
    save(img, f'V&V lot on foot: {v} (START 973395b; phone 393x852 DPR2 left, 1440x810 right; columns Low / HD / Ultra)', f'sheet-foot-{v}.jpg')

# from the car: the drive in
LN = {'retro': 'Retro Low', 'ultra': 'Ultra'}
cells = []
for size in ('phone', 'wide'):
    for look in ('retro', 'ultra'):
        for t in ('day', 'night'):
            row = [f'{s}-{look}-{t}-{size}.jpg' for s in ('roll-cockpit', 'roll-chase', 'approach-cockpit', 'approach-chase', 'parked', 'foot')]
            if not any(os.path.exists(os.path.join(F, n)) for n in row): continue
            for n, s in zip(row, ('rolling up Claudina, cockpit', 'rolling up, chase', 'at the Park prompt, cockpit', 'at the prompt, chase', 'parked screen', 'first frame on foot')):
                cells.append((n, (f'{LN[look]} {t} {size}: {s}', cost_line(n))))
if cells:
    save(grid(cells, 6, 262, 568), 'V&V lot from the car (driving game v73 = START; Free Drive, S Claudina Way, link 745)', 'sheet-car-drive.jpg')

# on foot vs from the car, same fixed camera
for v in ('lot', 'overhead', 'street', 'edge', 'strip', 'door', 'end'):
    cells = []
    for t in ('day', 'night'):
        for look, q in (('retro', 'low'), ('ultra', 'ultra')):
            cells.append((f'm-{v}-{look}-{t}-phone.jpg', (f'from the car: {LN[look]} {t}', cost_line(f'm-{v}-{look}-{t}-phone.jpg'))))
            cells.append((f'{v}-{q}-{t}-phone.jpg', (f'on foot: {QN[q]} {TN[t]}', cost_line(f'{v}-{q}-{t}-phone.jpg'))))
    if any(os.path.exists(os.path.join(F, c[0])) for c in cells):
        save(grid(cells, 4, 262, 568), f'V&V lot, same camera ({v}): driving world vs bar page (phone 393x852)', f'sheet-agree-{v}.jpg')
