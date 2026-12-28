"""The menu's street pictures, small: python3 tools/menu-street.py <out dir of menu-street.mjs> src/ui/menu/art
Writes street.webp, <id>.webp (the car, transparent), <id>-paint.webp (where its paint is; none for a fitted body) and
rides.ts. Needs Pillow and numpy."""
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
W = 560
# the street is the owner's picked picture (look B's Home, 2026-12-21) with its car painted out: the road under the car is
# filled in smoothly from the road around it, with the picture's own grain
PICK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../control/ui/menu-look-2026-12-21/assets/hero-home-lincoln-rain-wide.jpg')
BOX = (390, 4, 1580, 1072)                          # the pick's own framing, from its wide frame
CAR = [(0.335, 0.560), (0.375, 0.515), (0.440, 0.498), (0.535, 0.498), (0.600, 0.515), (0.640, 0.560), (0.655, 0.800), (0.320, 0.800)]
def street():
    from PIL import ImageDraw
    im = Image.open(PICK).convert('RGB').crop(BOX).resize((1080, 970), Image.LANCZOS); w, h = im.size
    k = 4; sm = im.resize((w // k, h // k), Image.BOX); a = np.asarray(sm).astype(np.float32)
    m = Image.new('L', sm.size, 0); ImageDraw.Draw(m).polygon([(x * sm.width, y * sm.height) for x, y in CAR], fill=255)
    hole = np.asarray(m) > 0; f = a.copy(); f[hole] = a[~hole].reshape(-1, 3).mean(0)
    ys, xs = np.where(hole); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    for y in range(y0, y1):                         # a first guess: straight across from edge to edge
        r = np.where(hole[y])[0]; l, q = r.min(), r.max(); u = np.linspace(0, 1, q - l + 3)[1:-1, None]
        f[y, l:q + 1] = a[y, l - 3:l].mean(0) * (1 - u) + a[y, q + 1:q + 4].mean(0) * u
    for _ in range(4000):                           # then let it settle (Laplace)
        n = (f[y0-1:y1-1, x0:x1] + f[y0+1:y1+1, x0:x1] + f[y0:y1, x0-1:x1-1] + f[y0:y1, x0+1:x1+1]) / 4
        c = f[y0:y1, x0:x1]; c[hole[y0:y1, x0:x1]] = n[hole[y0:y1, x0:x1]]
    fill = np.asarray(Image.fromarray(np.clip(f, 0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32)
    fill += np.random.default_rng(7).normal(0, 1.6, (h, w, 1))
    soft = np.asarray(m.resize((w, h), Image.BICUBIC).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)[..., None] / 255
    o = np.asarray(im).astype(np.float32) * (1 - soft) + fill * soft
    im = Image.fromarray(np.clip(o, 0, 255).astype(np.uint8))
    im = ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.16)).enhance(1.1)
    im.save(os.path.join(out, 'street.webp'), quality=82, method=6)
street()
PRIVATE = {'oc_halo', 'oc_monarch'}                                # (bodies in the owner's test build alone: a flag keeps them out of the others)
SILVER = {'oc_halo'}                                 # (polished silver gives back the dark showroom: its mid tones are lifted, or it reads as black)
GOLD = {'oc_monarch': 0.725}                          # (a gold badge under the tail lines is no lamp: none below this share of the picture)
SKIP = {'oc-hyper-standard'}                        # (the hypercar's own picture does for both editions)
UNIT = 0                                            # one scale for every car: the Rossini GT is W wide
def bounds(f):
    b = Image.open(f).convert('L').point(lambda v: 255 if v > 24 else 0).getbbox(); return b[2] - b[0] + 8
UNIT = W / bounds(os.path.join(src, 'rossini-gt-cut.png'))
rows = []
has_paint = lambda cid: os.path.exists(os.path.join(src, f'{cid}-paint.png'))
for f in sorted(glob.glob(os.path.join(src, '*-rgb.png'))):
    cid = os.path.basename(f)[:-8]
    if cid in SKIP: continue
    rgb = Image.open(f).convert('RGB'); cut = Image.open(os.path.join(src, f'{cid}-cut.png')).convert('L')
    box = cut.point(lambda v: 255 if v > 24 else 0).getbbox(); pad = 4
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(rgb.width, box[2] + pad), min(rgb.height, box[3] + pad))
    a = np.asarray(cut.crop(box)).astype(np.float32) / 255
    c = np.asarray(rgb.crop(box)).astype(np.float32) / 255
    # the picture's edge is the car over black: divide the cover back out, so no dark fringe shows on the street
    c = np.where(a[..., None] > 0.05, np.clip(c / np.maximum(a[..., None], 0.05), 0, 1), 0)
    if cid in SILVER: c = np.where(c.max(2, keepdims=True) > 0.02, c * np.clip(c.max(2, keepdims=True), 0.02, 1) ** -0.42, c)
    # night: the showroom's light comes down, cooler at the foot, a cyan rim from the right and a magenta one from the left
    y = np.linspace(0, 1, c.shape[0])[:, None, None]; x = np.linspace(0, 1, c.shape[1])[None, :, None]
    lamp = np.clip((c[..., :1] - np.maximum(c[..., 1:2], c[..., 2:3])) * 3, 0, 1)      # (the tail lamps keep their light)
    lamp = lamp * (c[..., :1] > 0.55) if has_paint(cid) else lamp * (c[..., :1] > 0.75) * (y > 0.3)
    if cid in GOLD: lamp = lamp * (y < GOLD[cid])
    grow = Image.fromarray((lamp[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
    lamp = np.asarray(grow).astype(np.float32)[..., None] / 255
    night = c * (0.74 - 0.42 * y ** 1.4) * np.array([0.92, 0.93, 1.06])
    # lit lamps: hot red with a light heart, and their glow on the car around them
    heat = np.clip(c.mean(2, keepdims=True) * 1.1 - 0.35, 0, 0.5)
    c = np.clip(night * (1 - lamp) + (np.array([1.0, 0.13, 0.08]) + heat * np.array([0, 0.75, 0.6])) * lamp, 0, 1)
    L = Image.fromarray((lamp[..., 0] * a * 255).astype(np.uint8))
    for r, g in ((5, 0.9), (18, 1.0)): c = np.clip(c + np.asarray(L.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255 * np.array([1.0, 0.1, 0.08]) * g, 0, 1)
    h, w = a.shape; size = (round(w * UNIT), round(h * UNIT))
    pic = Image.fromarray((np.dstack([c, a]) * 255).astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
    pic.save(os.path.join(out, f'{cid}.webp'), quality=84, method=6)
    pm = os.path.join(src, f'{cid}-paint.png'); has = os.path.exists(pm)
    if has:
        m = Image.open(pm).convert('L').crop(box).resize(size, Image.LANCZOS)
        z = Image.new('RGBA', size, (0, 0, 0, 0)); z.putalpha(m); z.save(os.path.join(out, f'{cid}-paint.webp'), quality=60, method=6)
    rows.append((cid, *size, has))
v = lambda s: s.replace('-', '_')
with open(os.path.join(out, 'rides.ts'), 'w') as t:
    t.write('// Made by tools/menu-street.py: each car from behind for the menu\'s street (white paint, and a mask of where the paint is).\n')
    for cid, w, h, has in rows:
        t.write(f"import {v(cid)} from './{cid}.webp';\n" + (f"import {v(cid)}_p from './{cid}-paint.webp';\n" if has else ''))
    t.write('export type Ride = { pic: string; paint?: string; w: number; h: number };\nexport const RIDES: Record<string, Ride> = {\n')
    for cid, w, h, has in rows:
        row = f"'{cid}': {{ pic: {v(cid)}, {f'paint: {v(cid)}_p, ' if has else ''}w: {w}, h: {h} }}"
        t.write(f"  ...(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? {{ {row} }} : {{}}),\n" if cid in PRIVATE else f"  {row},\n")
    t.write("};\n/** a car whose picture is another's (the same body) */\nexport const RIDE_AS: Record<string, string> = {};\n")
print(rows, sum(os.path.getsize(f) for f in glob.glob(os.path.join(out, '*.webp'))) // 1024, 'KB')
