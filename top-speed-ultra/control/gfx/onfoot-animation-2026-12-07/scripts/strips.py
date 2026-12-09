#!/usr/bin/env python3
"""Strips from the studio's frames (shoot-studio.mjs): one JPEG a motion, the frames left to right, a row a view
(side, front, three-quarter).
  strips.py <shots dir> <out dir> <label> [--fps=60,30] [--pair=<other shots dir>:<its label>]
With --pair each strip stacks the two runs (the first above), view by view, for a before/after from the same camera."""
import json, os, sys
from PIL import Image, ImageDraw

src, out, label = sys.argv[1], sys.argv[2], sys.argv[3]
opt = dict(a[2:].split('=', 1) for a in sys.argv[4:] if a.startswith('--'))
fpss = opt.get('fps', '60,30').split(',')
pair = opt.get('pair')
only = [x for x in opt.get('only', '').split(',') if x]
os.makedirs(out, exist_ok=True)
TW, TH, VW, VH = 150, 210, 300, 420
VIEWS = ['side', 'front', '3/4']

def frames(d, name, fps):
    p = os.path.join(d, f'{name}-{fps}')
    return [os.path.join(p, f) for f in sorted(os.listdir(p))] if os.path.isdir(p) else []

def rows(files, lo, hi, tag):
    """three rows (a view each) of the frames lo..hi"""
    fs = files[lo:hi]
    im = Image.new('RGB', (TW * len(fs) + 64, TH * 3), (30, 30, 34))
    dr = ImageDraw.Draw(im)
    for j, f in enumerate(fs):
        fr = Image.open(f).convert('RGB')
        for v in range(3):
            t = fr.crop((v * VW, 0, (v + 1) * VW, VH)).resize((TW, TH), Image.LANCZOS)
            im.paste(t, (64 + j * TW, v * TH))
    for v in range(3):
        dr.text((4, v * TH + 6), tag, fill=(255, 220, 120)); dr.text((4, v * TH + 20), VIEWS[v], fill=(230, 230, 230))
    return im

def stack(ims, title):
    w = max(i.width for i in ims); h = sum(i.height for i in ims) + 18
    im = Image.new('RGB', (w, h), (30, 30, 34)); ImageDraw.Draw(im).text((4, 3), title, fill=(255, 255, 255))
    y = 18
    for i in ims: im.paste(i, (0, y)); y += i.height
    return im

for fps in fpss:
    sp = os.path.join(src, f'samples-{fps}.json')
    if not os.path.exists(sp): continue
    S = json.load(open(sp))
    for name, r in S.items():
        if only and name not in only: continue
        fa = frames(src, name, fps)
        if not fa: continue
        parts = r.get('parts') or {'': [0, len(fa)]}
        for pn, (lo, hi) in parts.items():
            shots = r['shots'][lo:hi]
            title = f'{name}{" " + pn if pn else ""}  {fps} fps  t = {shots[0]:.2f} to {shots[-1]:.2f} s  ({label})'
            ims = [rows(fa, lo, hi, label)]
            if pair:
                d2, l2 = pair.rsplit(':', 1); fb = frames(d2, name, fps)
                if fb: ims.append(rows(fb, lo, hi, l2)); title = f'{name}{" " + pn if pn else ""}  {fps} fps  t = {shots[0]:.2f} to {shots[-1]:.2f} s  ({label} above, {l2} below)'
            fn = f'{name}{"-" + pn if pn else ""}-{fps}.jpg'
            stack(ims, title).save(os.path.join(out, fn), quality=78, optimize=True)
            print(fn)
