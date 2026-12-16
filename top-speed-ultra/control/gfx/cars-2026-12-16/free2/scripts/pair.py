#!/usr/bin/env python3
"""Free cars round 2: a labelled before/after sheet.
  pair.py out.jpg --title "..." --sub "..." [--crop x0,y0,x1,y1] [--scale 0.5] [--cols N] \
      "Row label|START|a.png" "Row label|after|b.png" ...
Each argument is "panel title|tag|path" (tag 'START' grey, anything else amber). Panels fill rows of --cols."""
import sys, argparse
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('panels', nargs='+')
ap.add_argument('--title', default=''); ap.add_argument('--sub', default='')
ap.add_argument('--crop', default=''); ap.add_argument('--scale', type=float, default=0.5)
ap.add_argument('--cols', type=int, default=2)
a = ap.parse_args()
def font(sz, bold=False):
    for p in (['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] if bold else []) + ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(p, sz)
        except OSError: pass
    return ImageFont.load_default()
F1, F2, F3 = font(22, True), font(14), font(15, True)
ims = []
for spec in a.panels:
    t, tag, p = spec.split('|')
    im = Image.open(p).convert('RGB')
    crop = a.crop
    if '@' in p: pass
    if crop:
        x0, y0, x1, y1 = map(int, crop.split(',')); im = im.crop((x0, y0, x1, y1))
    im = im.resize((max(1, int(im.width * a.scale)), max(1, int(im.height * a.scale))), Image.LANCZOS)
    ims.append((t, tag, im))
pw = max(i.width for _, _, i in ims); ph = max(i.height for _, _, i in ims)
cols = a.cols; rows = (len(ims) + cols - 1) // cols
pad, head, lab = 8, (70 if a.sub else 44), 40
W = cols * (pw + pad) + pad; H = head + rows * (ph + lab + pad) + pad
sheet = Image.new('RGB', (W, H), (17, 17, 19)); d = ImageDraw.Draw(sheet)
d.text((pad, 8), a.title, fill=(240, 240, 240), font=F1)
if a.sub: d.text((pad, 40), a.sub, fill=(190, 190, 190), font=F2)
for k, (t, tag, im) in enumerate(ims):
    r, c = divmod(k, cols); x = pad + c * (pw + pad); y = head + r * (ph + lab + pad)
    d.text((x, y + 2), t, fill=(235, 235, 235), font=F3)
    d.text((x, y + 21), tag, fill=(190, 190, 190) if tag.startswith('START') else (240, 170, 80), font=F2)
    sheet.paste(im, (x, y + lab))
sheet.save(a.out, quality=88)
print(a.out, sheet.size)
