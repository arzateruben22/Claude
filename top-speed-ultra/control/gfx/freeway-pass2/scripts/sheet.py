# Freeway pass 2's compare sheet: labelled before/after pairs side by side (pass 1's finish.py layout).
#   python3 sheet.py <frames dir> <out.jpg> <spec.json>
# spec: {"rows": [{"per_row": 4, "h": 760, "tiles": [{"label": "...", "items": [["caption", "file.png"], ...]}]}]}
import os, sys, json
from PIL import Image, ImageDraw, ImageFont

FR, OUT, SPEC = sys.argv[1], sys.argv[2], sys.argv[3]

def font(n):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

def fit(path, h):
    im = Image.open(path).convert('RGB')
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)

def tile(label, items, h):
    ims = [fit(os.path.join(FR, p), h) for _, p in items]
    pad, top = 8, 44
    w = sum(i.width for i in ims) + pad * (len(ims) + 1)
    t = Image.new('RGB', (max(w, 420), h + top + 26 + pad), (14, 14, 18)); d = ImageDraw.Draw(t)
    d.text((pad, 8), label, fill=(240, 236, 226), font=font(24))
    x = pad
    for (cap, _), im in zip(items, ims):
        t.paste(im, (x, top)); d.text((x + 2, top + h + 3), cap, fill=(170, 170, 180), font=font(17)); x += im.width + pad
    return t

def grid(tiles, per_row, bg=(6, 6, 9)):
    rows = [tiles[i:i + per_row] for i in range(0, len(tiles), per_row)]
    W = max(sum(t.width for t in r) + 12 * (len(r) + 1) for r in rows)
    H = sum(max(t.height for t in r) + 12 for r in rows) + 12
    s = Image.new('RGB', (W, H), bg); y = 12
    for r in rows:
        x = 12
        for t in r: s.paste(t, (x, y)); x += t.width + 12
        y += max(t.height for t in r) + 12
    return s

spec = json.load(open(SPEC))
sheets = []
for row in spec['rows']:
    tiles = [tile(t['label'], t['items'], row['h']) for t in row['tiles'] if all(os.path.exists(os.path.join(FR, p)) for _, p in t['items'])]
    if tiles: sheets.append(grid(tiles, row['per_row']))
W = max(s.width for s in sheets); H = sum(s.height for s in sheets)
o = Image.new('RGB', (W, H), (6, 6, 9)); y = 0
for s in sheets: o.paste(s, (0, y)); y += s.height
o.save(OUT, quality=86)
print(OUT, o.size)
