"""(bar-people graphics pass 2) A character's reference beside the renders: the owner's sheet crop first, then each
render (castshoot.mjs or the bar's frames), labelled, on one strip.
  python3 refpair.py <out.png> <height> <label> <ref image>:<x0,y0,x1,y1 or 'all'> <render.png>[:<label>] ...
The first image is the reference crop; every following one is a render (an optional ':label' after its path).
Renders are trimmed of the studio's empty margins with --trim=<fraction of width, of height> (default none)."""
import sys
from PIL import Image, ImageDraw

args = [a for a in sys.argv[1:] if not a.startswith('--')]
trim = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--trim=')), None)
out, H, label = args[0], int(args[1]), args[2]
ref, box = args[3].rsplit(':', 1)
im = Image.open(ref).convert('RGB')
if box != 'all':
    im = im.crop(tuple(int(v) for v in box.split(',')))
tiles = [(im, 'reference')]
for a in args[4:]:
    p, _, lab = a.partition(':')
    r = Image.open(p).convert('RGB')
    if trim:
        fx, fy = (float(v) for v in trim.split(','))
        w, h = r.size
        r = r.crop((int(w * fx), int(h * fy), int(w * (1 - fx)), int(h * (1 - fy))))
    tiles.append((r, lab or 'render'))
fit = lambda i: i.resize((max(1, round(i.width * H / i.height)), H), Image.LANCZOS)
tiles = [(fit(i), l) for i, l in tiles]
W = sum(t.width for t, _ in tiles) + 8 * (len(tiles) - 1)
sheet = Image.new('RGB', (W, H + 28), (34, 36, 40))
x = 0
d = ImageDraw.Draw(sheet)
for t, l in tiles:
    sheet.paste(t, (x, 28))
    d.text((x + 6, 8), l, fill=(232, 234, 238))
    x += t.width + 8
d.text((max(6, W - 8 * len(label) - 6), 8), label, fill=(150, 196, 255))
sheet.save(out)
print('wrote', out, sheet.size)
