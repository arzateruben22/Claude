"""Review and repair (2026-12-16): frames side by side with a label over each, optional crop box and scale.
usage: python3 -I panels.py <out.jpg> <x0,y0,x1,y1|-> <scale> <label=png> [<label=png> ...]"""
import sys
from PIL import Image, ImageDraw
out, box, k = sys.argv[1], sys.argv[2], float(sys.argv[3])
box = None if box == '-' else tuple(int(v) for v in box.split(','))
ims = []
for a in sys.argv[4:]:
    lab, p = a.split('=', 1)
    im = Image.open(p).convert('RGB')
    if box: im = im.crop(box)
    if k != 1.0: im = im.resize((int(im.width * k), int(im.height * k)), Image.NEAREST)
    ims.append((lab, im))
W = sum(im.width for _, im in ims) + 12 * (len(ims) - 1)
C = Image.new('RGB', (W, ims[0][1].height + 24), (16, 16, 18))
d = ImageDraw.Draw(C); x = 0
for lab, im in ims:
    C.paste(im, (x, 24)); d.text((x + 4, 6), lab, fill=(230, 200, 120)); x += im.width + 12
C.save(out, quality=88)
