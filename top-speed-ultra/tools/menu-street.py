"""The menu's street pictures, small: python3 tools/menu-street.py <out dir of menu-street.mjs> src/ui/menu/art
Writes <id>.webp (the car, transparent), <id>-paint.webp (where its paint is; none for a fitted body) and
rides.ts.
       python3 tools/menu-street.py loop <out dir of its loop> src/ui/menu/art --still=<one frame, larger> [--q=22]
Writes street-loop.webp (the street driving by, 4 s) and street.webp (the still under it: its first frame). Needs Pillow and numpy."""
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
src, out = sys.argv[1:3]
if src != 'loop': os.makedirs(out, exist_ok=True)
W = 560
# The street: the frames of `menu-street.mjs loop`, driven down in the game. Four pictures make one frame (the blur a camera
# would have), 15 a second. The end melts into the start, and the lane lines meet there because the way driven is a whole
# number of their dashes (5 x 14.63 m). The melt is short, so the signs either side of the join are both there for only a
# moment; the file opens at frame OPEN, on the place the still (street.webp) shows.
SUB, OUT, MIX, OPEN, LOOP = 4, 60, 4, 9, (540, 485)
def loop(still, q):
    cap = []; foot = np.clip((np.linspace(0, 1, LOOP[1])[:, None, None] - 0.62) / 0.14, 0, 1)      # (the road at the foot lies under the page's fade: softer there, and a tenth lighter a file)
    for k in range(OUT + MIX):
        f = [np.asarray(Image.open(os.path.join(src, f'f{k * SUB + j:03d}.jpg')).convert('RGB')).astype(np.float32) for j in range(SUB)]
        cap.append(np.asarray(Image.fromarray((sum(f) / SUB + 0.5).astype(np.uint8)).resize(LOOP, Image.LANCZOS)).astype(np.float32))
        soft = np.asarray(Image.fromarray(cap[-1].astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))).astype(np.float32)
        cap[-1] = cap[-1] * (1 - foot) + soft * foot
    seq = []
    for k in range(OUT):
        k = (k + OPEN) % OUT; f = cap[k]
        if k < MIX: u = (k + 0.5) / MIX; u = u * u * (3 - 2 * u); f = cap[k] * u + cap[OUT + k] * (1 - u)
        seq.append(Image.fromarray((f + 0.5).astype(np.uint8)))
    seq[0].save(os.path.join(out, 'street-loop.webp'), save_all=True, append_images=seq[1:], duration=[67, 67, 66] * (OUT // 3), loop=0, quality=q, method=6, allow_mixed=False, minimize_size=False, kmin=0, kmax=1)
    if still: Image.open(still).convert('RGB').resize((1080, 970), Image.LANCZOS).save(os.path.join(out, 'street.webp'), quality=72, method=6)
    print({f: os.path.getsize(os.path.join(out, f)) // 1024 for f in ('street-loop.webp', 'street.webp')}, 'KB')
if src == 'loop':
    src, out = sys.argv[2:4]; loop(next((a[8:] for a in sys.argv if a.startswith('--still=')), ''), int(next((a[4:] for a in sys.argv if a.startswith('--q=')), 22))); sys.exit()
FLAG = {'oc_halo': '__HALO__', 'oc_monarch': '__PRIVATE_GARAGE__'}                                # (bodies not in every build, and the flag that says where each is)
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
        t.write(f"  ...(typeof {FLAG[cid]} !== 'undefined' && {FLAG[cid]} ? {{ {row} }} : {{}}),\n" if cid in FLAG else f"  {row},\n")
    t.write("};\n/** a car whose picture is another's (the same body) */\nexport const RIDE_AS: Record<string, string> = {};\n")
print(rows, sum(os.path.getsize(f) for f in glob.glob(os.path.join(out, '*.webp'))) // 1024, 'KB')
