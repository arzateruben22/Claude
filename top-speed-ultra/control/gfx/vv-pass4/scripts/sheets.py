# VV pass 4: before/after jpg sheets from the shoot.mjs frame sets, each frame labelled with its cost
#   python3 sheets.py <before dir> <after dir> <out dir>
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

B, A, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
cb = json.load(open(os.path.join(B, 'costs.json')))
ca = json.load(open(os.path.join(A, 'costs.json')))
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
PLACES = ['entrance', 'bar', 'tv', 'pool', 'patio']
TIMES = ['noon', 'golden', 'night']


def cost(c, name):
    r = c.get(name)
    if not r: return 'n/a'
    return f"{r['frame']['calls']}/{r['frame']['tris'] / 1000:.1f}k"


def thumb(d, c, name, w, h, tag):
    p = os.path.join(d, name + '.png')
    im = Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS) if os.path.exists(p) else Image.new('RGB', (w, h), (40, 40, 40))
    g = ImageDraw.Draw(im)
    label = f"{tag} {cost(c, name)}"
    g.rectangle([0, h - 19, w, h], fill=(0, 0, 0))
    g.text((4, h - 17), label, font=F, fill=(255, 255, 255) if tag == 'before' else (255, 214, 120))
    return im


def grid(q, size):
    pw, ph = (150, 325) if size == '390x844' else (300, 139)
    head = 24
    if size == '390x844':   # rows: times; columns: places x (before, after)
        cols, rows = len(PLACES) * 2, len(TIMES)
        s = Image.new('RGB', (cols * pw + 8 * len(PLACES), head + rows * (ph + head)), (16, 16, 18))
        g = ImageDraw.Draw(s)
        g.text((6, 4), f"VV pass 4 - {q.upper()} {size} - before (start ac6a6620+) | after (final) - frame calls/tris", font=FB, fill=(255, 255, 255))
        for r, t in enumerate(TIMES):
            y = head + r * (ph + head)
            g.text((6, y + 4), t, font=FB, fill=(200, 200, 200))
            for k, pl in enumerate(PLACES):
                x = k * (2 * pw + 8)
                g.text((x + 60, y + 4), pl, font=FB, fill=(200, 200, 200))
                name = f"{q}-{size}-{t}-{pl}"
                s.paste(thumb(B, cb, name, pw, ph, 'before'), (x, y + head))
                s.paste(thumb(A, ca, name, pw, ph, 'after'), (x + pw, y + head))
    else:                   # rows: places; columns: times x (before, after)
        cols, rows = len(TIMES) * 2, len(PLACES)
        s = Image.new('RGB', (cols * pw + 8 * len(TIMES), head + rows * (ph + head)), (16, 16, 18))
        g = ImageDraw.Draw(s)
        g.text((6, 4), f"VV pass 4 - {q.upper()} {size} - before | after - frame calls/tris", font=FB, fill=(255, 255, 255))
        for r, pl in enumerate(PLACES):
            y = head + r * (ph + head)
            for k, t in enumerate(TIMES):
                x = k * (2 * pw + 8)
                g.text((x + 6, y + 4), f"{pl} - {t}", font=FB, fill=(200, 200, 200))
                name = f"{q}-{size}-{t}-{pl}"
                s.paste(thumb(B, cb, name, pw, ph, 'before'), (x, y + head))
                s.paste(thumb(A, ca, name, pw, ph, 'after'), (x + pw, y + head))
    s.save(os.path.join(OUT, f"pairs-{q}-{size}.jpg"), quality=72, optimize=True)


for q in ['low', 'hd']:
    for size in ['390x844', '844x390']:
        grid(q, size)


def focus(fname, title, items, w, h):
    """items: (label, name) pairs from the frame sets, shown larger, before above after"""
    head = 26
    s = Image.new('RGB', (len(items) * (w + 8), head + 2 * h + 2 * 20), (16, 16, 18))
    g = ImageDraw.Draw(s)
    g.text((6, 5), title, font=FB, fill=(255, 255, 255))
    for k, (label, name) in enumerate(items):
        x = k * (w + 8)
        g.text((x + 4, head - 2), label, font=F, fill=(200, 200, 200))
        s.paste(thumb(B, cb, name, w, h, 'before'), (x, head + 16))
        s.paste(thumb(A, ca, name, w, h, 'after'), (x, head + 16 + h + 4))
    s.save(os.path.join(OUT, fname), quality=75, optimize=True)


focus('fix1-roof-shadow.jpg', 'Fix 1: the roof and patio cover cast (HD noon); the interior day level', [
    ('HD noon bar', 'hd-390x844-noon-bar'), ('HD noon pool', 'hd-390x844-noon-pool'), ('HD noon tv', 'hd-390x844-noon-tv'), ('HD golden pool', 'hd-390x844-golden-pool')], 260, 563)
focus('fix2-pergola-tagline.jpg', 'Fix 2: the pergola no longer hides the tagline (lot camera, landscape)', [
    ('HD noon', 'hd-844x390-noon-entrance'), ('HD night', 'hd-844x390-night-entrance'), ('Low golden', 'low-844x390-golden-entrance')], 520, 240)
focus('fix3-6-patio.jpg', 'Fixes 3 and 6: the patio slab, the ceiling (Low black band) and its glow', [
    ('Low noon', 'low-390x844-noon-patio'), ('Low night', 'low-390x844-night-patio'), ('HD golden', 'hd-390x844-golden-patio'), ('HD night', 'hd-390x844-night-patio')], 260, 563)
focus('fix4-ground.jpg', 'Fix 4: the Low ground tint (mustard to sage)', [
    ('Low noon portrait', 'low-390x844-noon-entrance'), ('Low golden portrait', 'low-390x844-golden-entrance')], 260, 563)
