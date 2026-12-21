# python3 control/gfx/anaheim-neon2/scripts/sheets.py
# START against final, side by side at half size (two 960x540 frames a row), four rows a sheet, for every frame both
# folders hold; and a 100 % crop sheet (the middle 960x540 of each) for the same pairs.
import os, glob
from PIL import Image, ImageDraw
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
start, final, out = (os.path.join(HERE, d) for d in ('start', 'final', 'compare'))
os.makedirs(out, exist_ok=True)
pairs = []
for f in sorted(glob.glob(os.path.join(final, 'final-*.jpg'))):
    s = os.path.join(start, 'start-' + os.path.basename(f)[6:])
    if os.path.exists(s): pairs.append((s, f))
def sheet(rows, name, crop):
    W, H = 960, 540
    im = Image.new('RGB', (W * 2 + 12, (H + 28) * len(rows)), (12, 12, 16))
    d = ImageDraw.Draw(im)
    for i, (s, f) in enumerate(rows):
        for k, p in enumerate((s, f)):
            a = Image.open(p).convert('RGB')
            if crop:
                w, h = a.size; a = a.crop(((w - W) // 2, (h - H) // 2 + 40, (w + W) // 2, (h + H) // 2 + 40))
            else: a = a.resize((W, H), Image.LANCZOS)
            im.paste(a, (k * (W + 12), i * (H + 28) + 28))
            d.text((k * (W + 12) + 6, i * (H + 28) + 8), ('START  ' if k == 0 else 'FINAL  ') + os.path.basename(p)[6:-4] + ('  (100% crop)' if crop else ''), fill=(230, 230, 230))
    im.save(os.path.join(out, name), quality=90)
    print(name, len(rows))
for crop in (False, True):
    for n in range(0, len(pairs), 4):
        sheet(pairs[n:n + 4], f"{'crop' if crop else 'compare'}-{n // 4 + 1:02d}.jpg", crop)
