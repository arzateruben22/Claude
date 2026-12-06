# compare.jpg: each after-frame of this pass beside the owner's picture it answers, labelled.
#   python3 control/gfx/sunday-hyper/compare.py <frames dir (final)> <garage dir (final)> <diag dir with cluster-c3>
import sys, os
from PIL import Image, ImageDraw, ImageFont

here = os.path.dirname(os.path.abspath(__file__))
refs = os.path.join(here, '..', '..', '..', 'owner-refs', 'images')
F, G, D = sys.argv[1:4]
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
    bold = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except OSError:
    font = bold = ImageFont.load_default()
H = 360   # every tile this tall


def tile(path, crop=None):
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop(crop)
    return im.resize((max(1, round(im.width * H / im.height)), H), Image.LANCZOS)


rows = [
    ('1. The wheel: the owner\'s render | Retro Low | Ultra (straight)', [
        ('owner: 01-wheel-reference', tile(os.path.join(refs, 'hypercar-hood-2026-12-03/01-wheel-reference.webp'))),
        ('after: Retro Low', tile(os.path.join(F, 'seat-retro-straight.png'), (110, 830, 670, 1430))),
        ('after: Ultra', tile(os.path.join(F, 'seat-ultra-straight.png'), (110, 830, 670, 1430))),
    ]),
    ('2. The white line turning left: the owner\'s Retro screenshot | after, Retro Low and Ultra, turned left', [
        ('owner: seat-retro-steering-left', tile(os.path.join(refs, 'hypercar-seat-2026-12-03/seat-retro-steering-left.webp'), (100, 1450, 1000, 2300))),
        ('after: Retro Low, left', tile(os.path.join(F, 'seat-retro-left.png'), (40, 900, 720, 1500))),
        ('after: Ultra, left', tile(os.path.join(F, 'seat-ultra-left.png'), (40, 900, 720, 1500))),
    ]),
    ('3. The cluster at about 190 mph: the owner\'s screenshot | after, 190 mph, its cached canvas blank (the fault simulated)', [
        ('owner: "19" and a block', tile(os.path.join(refs, 'hypercar-seat-2026-12-03/seat-retro-steering-left.webp'), (330, 1500, 1000, 1760))),
        ('after (this pass\'s display code)', tile(os.path.join(D, 'cluster-c3', 'b-190.png'), (150, 860, 640, 1080))),
    ]),
    ('4. The hood from the seat: the owner\'s sightline guide | after, Retro Low and Ultra (straight)', [
        ('owner: 02-seat-freeway-sightline', tile(os.path.join(refs, 'hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp'), (0, 600, 852, 1000))),
        ('after: Retro Low', tile(os.path.join(F, 'seat-retro-straight.png'), (0, 560, 780, 920))),
        ('after: Ultra', tile(os.path.join(F, 'seat-ultra-straight.png'), (0, 560, 780, 920))),
    ]),
    ('4. The hood from outside: the owner\'s wide garage | after, the wide garage (Ultra)', [
        ('owner: 01-oc-hypercar-wide', tile(os.path.join(refs, 'garage-wide-2026-12-03/01-oc-hypercar-wide.webp'), (130, 180, 1060, 560))),
        ('after', tile([os.path.join(G, f) for f in sorted(os.listdir(G)) if f.endswith('ultra-wide-oc-hyper-stage.png')][0])),
    ]),
]
W = max(sum(t.width + 8 for _, t in r) + 8 for _, r in rows)
TH = sum(30 + 24 + H + 12 for _ in rows) + 10
sheet = Image.new('RGB', (W, TH), (16, 16, 18))
d = ImageDraw.Draw(sheet)
y = 6
for title, items in rows:
    d.text((8, y), title, fill=(245, 245, 245), font=bold)
    y += 30
    x = 8
    for label, t in items:
        d.text((x + 2, y), label, fill=(220, 220, 220), font=font)
        sheet.paste(t, (x, y + 24))
        x += t.width + 8
    y += 24 + H + 12
out = os.path.join(here, 'compare.jpg')
sheet.save(out, quality=84)
print(out, sheet.size)
