"""The menu's street pictures, small: python3 tools/menu-street.py <out dir of menu-street.mjs> src/ui/menu/art
Writes street.webp, <id>.webp (the car, transparent), <id>-paint.webp (where its paint is; none for a fitted body) and
rides.ts. Needs Pillow and numpy."""
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
W = 560
street = os.path.join(src, 'street.png')
if os.path.exists(street):
    im = Image.open(street).convert('RGB'); w, h = im.size
    box = (0, 0, w, h) if w / h <= 1.2 else (int(w / 2 - h * 0.6), 0, int(w / 2 + h * 0.6), h)
    im = im.crop(box).resize((1080, 900), Image.LANCZOS)
    im = ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.16)).enhance(1.1)
    im.save(os.path.join(out, 'street.webp'), quality=80, method=6)
rows = []
for f in sorted(glob.glob(os.path.join(src, '*-rgb.png'))):
    cid = os.path.basename(f)[:-8]
    rgb = Image.open(f).convert('RGB'); cut = Image.open(os.path.join(src, f'{cid}-cut.png')).convert('L')
    box = cut.point(lambda v: 255 if v > 24 else 0).getbbox(); pad = 4
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(rgb.width, box[2] + pad), min(rgb.height, box[3] + pad))
    a = np.asarray(cut.crop(box)).astype(np.float32) / 255
    c = np.asarray(rgb.crop(box)).astype(np.float32) / 255
    # the picture's edge is the car over black: divide the cover back out, so no dark fringe shows on the street
    c = np.where(a[..., None] > 0.05, np.clip(c / np.maximum(a[..., None], 0.05), 0, 1), 0)
    # night: the showroom's light comes down, cooler at the foot, a cyan rim from the right and a magenta one from the left
    y = np.linspace(0, 1, c.shape[0])[:, None, None]; x = np.linspace(0, 1, c.shape[1])[None, :, None]
    lamp = np.clip((c[..., :1] - np.maximum(c[..., 1:2], c[..., 2:3])) * 3, 0, 1)      # (the tail lamps keep their light)
    night = c * (0.92 - 0.42 * y) * np.array([0.9, 0.93, 1.06])
    c = np.clip(night * (1 - lamp) + c * lamp, 0, 1)
    h, w = a.shape; k = W / w; size = (W, round(h * k))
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
    for cid, w, h, has in rows: t.write(f"  '{cid}': {{ pic: {v(cid)}, {f'paint: {v(cid)}_p, ' if has else ''}w: {w}, h: {h} }},\n")
    t.write("};\n/** a car whose picture is another's (the same body) */\nexport const RIDE_AS: Record<string, string> = {};\n")
print(rows, sum(os.path.getsize(f) for f in glob.glob(os.path.join(out, '*.webp'))) // 1024, 'KB')
