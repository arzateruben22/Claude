"""Packs the pictures of the driveway for the page.
  python yard.py <folder with dr-open.png, dr-bare.png, dr-cast.png, dr-door0..3.png> <site folder>
Writes img/yard.webp (everything, doors open) and img/yard-doors.webp (the car without its doors, the same with the shadows
of the open doors, and under them the four doors, shut),
and the places of those pieces into style.css, between "yard" and "end yard"."""
import json, os, re, sys
import numpy as np
from PIL import Image
src, site = sys.argv[1], sys.argv[2]
PPM, WIDE, HIGH = 160, 15.6, 8.8                                       # pixels per metre, and the size of the whole picture in metres
CROP = (6.2, 3.1, 11.9, 7.8)                                           # the part around the car, metres from the lower left corner
HINGES = [[0.62692, 0.25114], [0.62692, 0.44886], [0.55897, 0.25114], [0.55897, 0.44886]]        # as drive.py prints them: shares of the picture, from the upper left
W, H = round(WIDE * PPM), round(HIGH * PPM)
whole = Image.open(os.path.join(src, 'dr-open.png')).convert('RGB'); assert whole.size == (W, H), whole.size
whole.save(os.path.join(site, 'img/yard.webp'), quality=80, method=6)
bare, cast = [Image.open(os.path.join(src, f'dr-{n}.png')).convert('RGB') for n in ('bare', 'cast')]; GAP = 8; low = bare.height * 2 + GAP * 2; left, top = round(CROP[0] * PPM), round((HIGH - CROP[3]) * PPM)
doors = []
for i in range(4):
    d = Image.open(os.path.join(src, f'dr-door{i}.png')).convert('RGBA'); a = np.array(d)[..., 3]; ys, xs = np.where(a > 6)
    box = [max(0, int(xs.min()) - 2), max(0, int(ys.min()) - 2), int(xs.max()) + 3, int(ys.max()) + 3]; doors.append((d.crop(box), left + box[0], top + box[1]))
sheet = Image.new('RGBA', (bare.width, low + max(d.height for d, _, _ in doors)), (0, 0, 0, 0))
# between the two pictures their own edges go on for a few pixels, so that neither shows a line of the other
for one, y in ((bare, 0), (cast, bare.height + GAP)):
    sheet.paste(one, (0, y)); sheet.paste(one.crop((0, one.height - 1, one.width, one.height)).resize((one.width, GAP // 2)), (0, y + one.height))
    if y: sheet.paste(one.crop((0, 0, one.width, 1)).resize((one.width, GAP // 2)), (0, y - GAP // 2))
x = 0; css = []
p = lambda v: f'{v * 100:.3f}%'.replace('.000%', '%')
def piece(name, px, py, w, h, sx, sy, more=''):
    SW, SH = sheet.size
    css.append(f'{name} {{ left: {p(px / W)}; top: {p(py / H)}; width: {p(w / W)}; height: {p(h / H)}; background-size: {p(SW / w)} {p(SH / h)}; background-position: {p(sx / (SW - w)) if SW > w else 0} {p(sy / (SH - h))};{more} }}')
piece('.shut::before', left, top, bare.width, bare.height, 0, 0); piece('.shut::after', left, top, bare.width, bare.height, 0, bare.height + GAP)
for i, (d, px, py) in enumerate(doors):
    sheet.paste(d, (x, low)); hx, hy = HINGES[i][0] * W - px, HINGES[i][1] * H - py
    piece(f'.shut i:nth-child({i + 1})', px, py, d.width, d.height, x, low, f' transform-origin: {p(hx / d.width)} {p(hy / d.height)};'); x += d.width + 6
sheet.save(os.path.join(site, 'img/yard-doors.webp'), quality=82, alpha_quality=90, method=6, exact=False)
path = os.path.join(site, 'style.css'); t = open(path).read(); a, b = '/* yard: written by tools/yard.py */', '/* end yard */'
if a in t: t = t[:t.index(a) + len(a)] + '\n' + '\n'.join(css) + '\n' + t[t.index(b):]; open(path, 'w').write(t); print('style.css written')
else: print('\n'.join(css))
for f in ('yard.webp', 'yard-doors.webp'): print(f, Image.open(os.path.join(site, 'img', f)).size, os.path.getsize(os.path.join(site, 'img', f)) // 1024, 'KB')
