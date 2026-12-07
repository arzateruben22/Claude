# The pair sheets in this folder, from the frames shoot.mjs took on the frozen builds (scratch, not committed):
#   python3 sheets.py <scratch frames dir (f/)> <out dir>
# Each pair: the start build (b0, left) and the final build (b3, right), the same camera, captioned with that frame's
# draw calls and triangles (the game's stats, renderer.info).
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

F_DIR, OUT = sys.argv[1], sys.argv[2]
FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
CARS = [('rossini-gt', 'Rossini GT'), ('rossini-brio', 'Folata'), ('rossini-corsa', 'Tempesta'), ('vela-e', 'Vela E'),
        ('oc-hyper', 'OC Hypercar'), ('rossini-scarlatta', 'Rovente')]
_js = {}
def stats(d, tag, key):
    p = os.path.join(F_DIR, d, f'frames-{tag}.json')
    if p not in _js: _js[p] = json.load(open(p)) if os.path.exists(p) else {}
    s = _js[p].get(key)
    return f"{s['calls']:,} calls, {s['tris']:,} tris" if s else 'no stats'
def frame(d, tag, key, crop=None):
    im = Image.open(os.path.join(F_DIR, d, f'{key}-{tag}.png')).convert('RGB')
    return im.crop(crop) if crop else im
def sheet(name, title, cells, per_row, cw, crop=None):
    # cells: [(label, d, tag, key)] in pairs (before, after)
    ims = [(lab, frame(d, t, k, crop), stats(d, t, k)) for lab, d, t, k in cells]
    ch = int(ims[0][1].height * cw / ims[0][1].width)
    rows = (len(ims) + per_row - 1) // per_row
    W = cw * per_row + 4 * (per_row + 1); H = 36 + rows * (ch + 44)
    s = Image.new('RGB', (W, H), (18, 20, 24)); dr = ImageDraw.Draw(s)
    dr.text((6, 6), title, font=FB, fill=(255, 255, 255))
    for i, (lab, im, st) in enumerate(ims):
        x = 4 + (i % per_row) * (cw + 4); y = 36 + (i // per_row) * (ch + 44)
        s.paste(im.resize((cw, ch), Image.LANCZOS), (x, y + 20))
        dr.text((x + 2, y + 2), lab, font=F, fill=(230, 210, 120))
        dr.text((x + 2, y + 22 + ch), st, font=F, fill=(200, 200, 200))
    out = os.path.join(OUT, name); s.save(out, quality=72); print(out, s.size, os.path.getsize(out))

def pairs(d0, t0, d1, t1, view, look, steer=True):
    cells = []
    for cid, cname in CARS:
        k = f'{cid}-{view}-{look}{"-straight" if steer and view == "seat" else ""}'
        cells += [(f'{cname}: before (start)', d0, t0, k), (f'{cname}: after (final)', d1, t1, k)]
    return cells

P = (0, 480, 780, 1500)          # portrait: the windscreen's foot to the controls
CP = (250, 860, 530, 1060)       # portrait chase: the car
CL = (624, 300, 944, 580)        # landscape chase: the car
B = 'b3'
sheet('0-retro-low-night-seat-before-after.jpg', 'Retro Low, night, from the seat, 390 x 844 @2x: before | after (unchanged: Retro compiles without the cabin light)',
      pairs('b0-night-p', 'b0', 'b3-night-pr', B, 'seat', 'retro'), 4, 380, P)
sheet('0-retro-low-night-chase-before-after.jpg', 'Retro Low, night, chase camera, 390 x 844 @2x, the car enlarged: before | after (unchanged)',
      pairs('b0-night-p', 'b0', 'b3-night-pr', B, 'chase', 'retro'), 4, 380, CP)
sheet('0-retro-low-night-landscape-before-after.jpg', 'Retro Low, night, from the seat, 844 x 390 @2x: before | after (unchanged)',
      pairs('b0-night-l', 'b0', 'b3-night-lc', B, 'seat', 'retro'), 2, 760)
sheet('1-cabins-night-ultra-portrait-before-after.jpg', 'Ultra, night, from the seat, 390 x 844 @2x: before | after (the cabin\'s own faint light)',
      pairs('b0-night-p', 'b0', 'b3-night-p', B, 'seat', 'ultra'), 4, 380, P)
sheet('1-cabins-night-ultra-landscape-before-after.jpg', 'Ultra, night, from the seat, 844 x 390 @2x: before | after',
      pairs('b0-night-l', 'b0', 'b3-night-l', B, 'seat', 'ultra'), 2, 760)
sheet('2-chase-night-ultra-before-after.jpg', 'Ultra, night, chase camera, 390 x 844 @2x, the car enlarged: before | after (the Rovente\'s chevrons light its lower)',
      pairs('b0-night-p', 'b0', 'b3-night-pc', B, 'chase', 'ultra'), 4, 380, CP)
sheet('2-chase-night-ultra-landscape-before-after.jpg', 'Ultra, night, chase camera, 844 x 390 @2x, the car enlarged: before | after',
      pairs('b0-night-l', 'b0', 'b3-night-lc', 'b3u', 'chase', 'ultra'), 4, 380, CL)
spot = []
for T in ('sunset', 'day'):
    for look, t0, t1, cars in (('ultra', 'b0u', 'b3u', ['rossini-gt', 'oc-hyper', 'rossini-scarlatta']), ('retro', 'b0r', 'b3r', ['rossini-gt', 'rossini-scarlatta'])):
        for cid in cars:
            for v in ('seat', 'chase'):
                k = f'{cid}-{v}-{look}{"-straight" if v == "seat" else ""}'
                if not os.path.exists(os.path.join(F_DIR, f'b3-{T}', f'{k}-{t1}.png')) or not os.path.exists(os.path.join(F_DIR, f'b0-{T}', f'{k}-{t0}.png')): continue
                nm = dict(CARS)[cid]
                spot += [(f'{T} {look} {nm} {v}', f'b0-{T}', t0, k), ('| after', f'b3-{T}', t1, k)]
sheet('5-sunset-day-spot-checks-before-after.jpg', 'Sunset and day spot checks, 390 x 844 @2x: before | after (no change: the cabin light is 0 at sunset, daylight 0.91, and by day)',
      spot, 8, 220)
