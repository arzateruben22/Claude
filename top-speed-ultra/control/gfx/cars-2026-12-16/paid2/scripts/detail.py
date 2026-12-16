# A labelled side-by-side of crops: python3 -I detail.py <out.jpg> <title> <height> <img>::<x0,y0,x1,y1|full>::<label> ...
import sys
from PIL import Image, ImageDraw, ImageFont
out, title, H = sys.argv[1], sys.argv[2], int(sys.argv[3])
FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
cells = []
for a in sys.argv[4:]:
    p, box, lab = a.split('::')
    im = Image.open(p).convert('RGB')
    if box != 'full': im = im.crop(tuple(int(v) for v in box.split(',')))
    w = int(im.width * H / im.height)
    cells.append((im.resize((w, H), Image.LANCZOS if H <= im.height else Image.NEAREST), lab))
W = sum(c[0].width for c in cells) + 6 * (len(cells) + 1)
S = Image.new('RGB', (max(W, 600), H + 64), (16, 18, 22)); d = ImageDraw.Draw(S)
d.text((6, 6), title, font=FB, fill=(255, 255, 255))
x = 6
for im, lab in cells:
    d.text((x + 2, 34), lab, font=F, fill=(235, 205, 110)); S.paste(im, (x, 58)); x += im.width + 6
S.save(out, quality=85); print(out, S.size)
