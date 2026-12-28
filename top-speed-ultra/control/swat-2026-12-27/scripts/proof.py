# One proof sheet in rows (the first row v116, the second this build), each picture with its caption, kept under 295 KB.
#   python3 proof.py <out.jpg> "<title>" <pictures in a row> <height> <top..bottom of each picture to show, 0..1> <picture.jpg>="<caption>" ...
import os, sys
from PIL import Image, ImageDraw, ImageFont
out, title, cols, h, cut, *f = sys.argv[1:]; cols, h = int(cols), int(h); a, b = map(float, cut.split('..')); items = [x.split('=') for x in f]
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; big, small = ImageFont.truetype(F, 22), ImageFont.truetype(F, 15)
def load(p):
    i = Image.open(p).convert('RGB'); i = i.crop((0, int(i.height * a), i.width, int(i.height * b))); return i.resize((round(i.width * h / i.height), h), Image.LANCZOS)
ims = [(load(p), c) for p, c in items]; rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
W = max(sum(i.width for i, _ in r) + 8 * (len(r) - 1) for r in rows); s = Image.new('RGB', (W, 44 + (h + 34) * len(rows)), (14, 16, 24)); d = ImageDraw.Draw(s); d.text((8, 8), title, font=big, fill='white'); y = 44
for r in rows:
    x = 0
    for i, c in r: d.text((x + 6, y + 6), c, font=small, fill=(200, 210, 230)); s.paste(i, (x, y + 28)); x += i.width + 8
    y += h + 34
q = 88
while True:
    s.save(out, quality=q, optimize=True)
    if os.path.getsize(out) < 295000 or q < 50: break
    q -= 4
print(out, os.path.getsize(out) // 1000, 'KB q', q, s.size)
