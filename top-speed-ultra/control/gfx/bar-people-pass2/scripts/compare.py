"""(bar-people graphics pass 2) The labelled side-by-side sheet of the pass's before-and-after pairs.
  python3 compare.py <out.jpg> <label>=<before.png>,<after.png> ...
Each pair is a cell, the before frame beside the after one at one height, labelled; three cells to a row."""
import sys
from PIL import Image, ImageDraw

out = sys.argv[1]
pairs = []
for a in sys.argv[2:]:
    label, _, files = a.partition('=')
    b, f = files.split(',')
    pairs.append((label, Image.open(b).convert('RGB'), Image.open(f).convert('RGB')))
H, GAP, HEAD = 640, 10, 30
fit = lambda im: im.resize((max(1, round(im.width * H / im.height)), H), Image.LANCZOS)
cells = []
for label, b, f in pairs:
    b, f = fit(b), fit(f)
    w = b.width + f.width + GAP
    c = Image.new('RGB', (w, H + HEAD * 2), (28, 30, 34))
    d = ImageDraw.Draw(c)
    d.text((6, 6), label, fill=(150, 196, 255))
    c.paste(b, (0, HEAD * 2)); c.paste(f, (b.width + GAP, HEAD * 2))
    d.text((6, HEAD + 6), 'before', fill=(232, 234, 238)); d.text((b.width + GAP + 6, HEAD + 6), 'after', fill=(232, 234, 238))
    cells.append(c)
per = 3
rows = [cells[i:i + per] for i in range(0, len(cells), per)]
W = max(sum(c.width for c in r) + GAP * (len(r) - 1) for r in rows)
sheet = Image.new('RGB', (W, sum(max(c.height for c in r) for r in rows) + GAP * (len(rows) - 1)), (16, 17, 20))
y = 0
for r in rows:
    x = 0
    for c in r:
        sheet.paste(c, (x, y)); x += c.width + GAP
    y += max(c.height for c in r) + GAP
sheet.save(out, quality=84)
print('wrote', out, sheet.size)
