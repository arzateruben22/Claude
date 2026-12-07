# A labelled contact sheet of frames (JPEG).
#   python3 control/gfx/cars-pass2/sheet.py <out.jpg> --cols=N [--crop=x0,y0,x1,y1] [--scale=0.5] [--title="..."] label=path label=path ...
# --crop is in the frame's own pixels (the phone frames are 780 x 1688); every frame takes the same crop and scale.
import sys
from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
out = args[0]
opts = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in args[1:] if a.startswith('--')}
items = [a.split('=', 1) for a in args[1:] if not a.startswith('--')]
cols = int(opts.get('cols', 4))
scale = float(opts.get('scale', 0.5))
crop = tuple(int(v) for v in opts['crop'].split(',')) if 'crop' in opts else None
title = opts.get('title', '')
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
    tfont = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except OSError:
    font = tfont = ImageFont.load_default()
tiles = []
for label, p in items:
    im = Image.open(p).convert('RGB')
    if crop:
        im = im.crop(crop)
    im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    tiles.append((label, im))
tw = max(t.width for _, t in tiles)
th = max(t.height for _, t in tiles)
lh, top = 26, (34 if title else 0)
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * (tw + 6) + 6, top + rows * (th + lh + 6) + 6), (16, 16, 18))
d = ImageDraw.Draw(sheet)
if title:
    d.text((8, 6), title, fill=(240, 240, 240), font=tfont)
for i, (label, t) in enumerate(tiles):
    x = 6 + (i % cols) * (tw + 6)
    y = top + 6 + (i // cols) * (th + lh + 6)
    d.text((x + 2, y + 3), label, fill=(235, 235, 235), font=font)
    sheet.paste(t, (x, y + lh))
sheet.save(out, quality=86)
print(out, sheet.size)
