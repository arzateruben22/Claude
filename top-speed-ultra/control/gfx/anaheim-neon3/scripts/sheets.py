# python3 control/gfx/anaheim-neon3/scripts/sheets.py
# Pass 3: START against final, side by side, for the six spots in Ultra and Retro. compare/pass3-desktop.jpg (1280x720
# frames at half size, two columns) and compare/pass3-phone.jpg (393x852 x3 frames at a third, START|FINAL pairs, four
# pairs a row); and compare/crop-<spot>.jpg, the wall band at 100 % (the left half, rows 200 to 520) for the night and
# day street spots.
import os, glob
from PIL import Image, ImageDraw
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
start, final, out = (os.path.join(HERE, d) for d in ('start', 'final', 'compare'))
os.makedirs(out, exist_ok=True)
def pairs(prefix):
    r = []
    for f in sorted(glob.glob(os.path.join(final, prefix + '*.jpg'))):
        name = os.path.basename(f)[len('final-'):]
        if not prefix.endswith('phone-') and name.startswith('phone-'): continue
        s = os.path.join(start, 'start-' + name)
        if os.path.exists(s): r.append((s, f, name[:-4]))
    return r
def grid(rows, name, W, H, per):
    cols = per * 2
    n = (len(rows) + per - 1) // per
    im = Image.new('RGB', (cols * (W + 8), n * (H + 24)), (12, 12, 16))
    d = ImageDraw.Draw(im)
    for i, (s, f, label) in enumerate(rows):
        r, c = divmod(i, per)
        for k, p in enumerate((s, f)):
            a = Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)
            x, y = (c * 2 + k) * (W + 8), r * (H + 24) + 22
            im.paste(a, (x, y))
            d.text((x + 4, y - 18), ('START ' if k == 0 else 'FINAL ') + label, fill=(230, 230, 230))
    im.save(os.path.join(out, name), quality=88)
    print(name, len(rows))
grid(pairs('final-'), 'pass3-desktop.jpg', 640, 360, 1)
grid(pairs('final-phone-'), 'pass3-phone.jpg', 262, 568, 2)
for spot in ('side-night-ultra', 'side-night-retro', 'lincoln-day-ultra', 'lincoln-night-ultra', 'plaza-night-rain-ultra'):
    s, f = os.path.join(start, f'start-{spot}.jpg'), os.path.join(final, f'final-{spot}.jpg')
    if not (os.path.exists(s) and os.path.exists(f)): continue
    im = Image.new('RGB', (1280, 2 * 320 + 48), (12, 12, 16)); d = ImageDraw.Draw(im)
    for k, p in enumerate((s, f)):
        a = Image.open(p).convert('RGB')
        im.paste(a.crop((0, 200, 640, 520)), (0, k * 344 + 24)); im.paste(a.crop((640, 200, 1280, 520)), (640, k * 344 + 24))
        d.text((6, k * 344 + 6), ('START ' if k == 0 else 'FINAL ') + spot + ' (100 %, rows 200-520)', fill=(230, 230, 230))
    im.save(os.path.join(out, f'crop-{spot}.jpg'), quality=90); print(f'crop-{spot}.jpg')
