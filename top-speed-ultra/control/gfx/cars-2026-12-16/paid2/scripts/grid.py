"""Cars round 2 (2026-12-16): a labelled grid of frames, one row per line of arguments split by '//'.
usage: python3 -I grid.py <out.jpg> <x0,y0,x1,y1|-> <scale> [title=...] <label=png> ... // <label=png> ...
Each cell is the same crop of its frame at the same scale (nearest), with its label over it."""
import sys
from PIL import Image, ImageDraw
out, box, k = sys.argv[1], sys.argv[2], float(sys.argv[3])
box = None if box == '-' else tuple(int(v) for v in box.split(','))
args = sys.argv[4:]
title = None
if args and args[0].startswith('title='): title = args[0][6:]; args = args[1:]
rows, cur = [], []
for a in args:
    if a == '//': rows.append(cur); cur = []
    else: cur.append(a)
if cur: rows.append(cur)
def load(p):
    im = Image.open(p).convert('RGB')
    if box: im = im.crop(box)
    if k != 1.0: im = im.resize((int(im.width * k), int(im.height * k)), Image.NEAREST)
    return im
grid = [[(a.split('=', 1)[0], load(a.split('=', 1)[1])) for a in r] for r in rows]
cw = max(im.width for r in grid for _, im in r); ch = max(im.height for r in grid for _, im in r)
ncol = max(len(r) for r in grid); top = 22 if title else 0
W = ncol * cw + 10 * (ncol - 1); H = top + len(grid) * (ch + 20) + 8 * (len(grid) - 1)
C = Image.new('RGB', (W, H), (16, 16, 18)); d = ImageDraw.Draw(C)
if title: d.text((4, 5), title, fill=(240, 240, 240))
for i, r in enumerate(grid):
    y = top + i * (ch + 28)
    for j, (lab, im) in enumerate(r):
        x = j * (cw + 10); C.paste(im, (x, y + 20)); d.text((x + 4, y + 5), lab, fill=(230, 200, 120))
C.save(out, quality=88)
print(out, C.size)
