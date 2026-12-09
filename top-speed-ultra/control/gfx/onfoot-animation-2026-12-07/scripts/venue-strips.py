#!/usr/bin/env python3
"""Strips from shoot-venue.mjs's frames: one JPEG a folder, its frames in rows of eight.
  venue-strips.py <shots dir> <out dir> <label> [--pair=<other shots dir>:<its label>]"""
import os, sys
from PIL import Image, ImageDraw
src, out, label = sys.argv[1], sys.argv[2], sys.argv[3]
opt = dict(a[2:].split('=', 1) for a in sys.argv[4:] if a.startswith('--'))
os.makedirs(out, exist_ok=True)
TW, TH, COLS = 228, 222, 8

def sheet(d, tag):
    fs = sorted(f for f in os.listdir(d) if f.startswith('f') and f.endswith('.png'))
    if os.path.exists(os.path.join(d, 'chase.png')): fs.append('chase.png')
    rows = (len(fs) + COLS - 1) // COLS
    im = Image.new('RGB', (TW * COLS, TH * rows + 16), (30, 30, 34))
    ImageDraw.Draw(im).text((4, 2), tag, fill=(255, 220, 120))
    for i, f in enumerate(fs):
        im.paste(Image.open(os.path.join(d, f)).convert('RGB').resize((TW, TH), Image.LANCZOS), ((i % COLS) * TW, 16 + (i // COLS) * TH))
    return im

for name in sorted(os.listdir(src)):
    d = os.path.join(src, name)
    if not os.path.isdir(d): continue
    step = 'a frame every 0.1 s' if name.startswith('you') else 'frames of the running page'
    ims = [sheet(d, f'{name}  ({label}; {step}{"; last: the chase camera" if name.endswith("third") else ""})')]
    if 'pair' in opt:
        d2, l2 = opt['pair'].rsplit(':', 1)
        if os.path.isdir(os.path.join(d2, name)): ims.append(sheet(os.path.join(d2, name), f'{name}  ({l2})'))
    im = Image.new('RGB', (max(i.width for i in ims), sum(i.height for i in ims)), (30, 30, 34)); y = 0
    for i in ims: im.paste(i, (0, y)); y += i.height
    im.save(os.path.join(out, f'venue-{name}.jpg'), quality=76, optimize=True); print(name)
