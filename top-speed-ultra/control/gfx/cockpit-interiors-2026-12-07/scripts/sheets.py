# Before/after pair sheets for the cockpit interiors pass: sheets.py <a0 dir> <a3 dir> <out dir>
# Each pair: the same seat camera on the start build (b0) and the final build; the caption carries the frame's draw
# calls and triangles (the game's stats, from the shoot logs beside the frame folders: <dir>-<tag>.log).
import sys, json, os
from PIL import Image, ImageDraw

A0, A3, OUT = sys.argv[1:4]
CARS = [('rossini-gt', 'Rossini GT'), ('rossini-brio', 'Folata'), ('rossini-corsa', 'Tempesta'), ('vela-e', 'Vela E'), ('rossini-scarlatta', 'Rovente'), ('oc-hyper', 'OC Hypercar')]


def log(d, tag):
    try:
        txt = open(f'{d}-{tag}.log').read().strip().splitlines()[-1]
        return json.loads(txt)
    except Exception:
        return {}


def stat(j, car, look, steer):
    for k in (f'{car}-seat-{look}-{steer}', f'tempesta-seat-{look}-{steer}' if car == 'rossini-gt' else '-'):
        if k in j and j[k].get('calls', 0) > 10:
            return f"{j[k]['calls']} calls / {j[k]['tris']:,} tris"
    return 'calls n/a'


def tile(path, crop, scale, label):
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop(crop)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, im.width, 14), fill=(0, 0, 0))
    d.text((4, 2), label, fill=(255, 255, 255))
    return im


def sheet(name, look, steer, tag0, tag3, crop, scale, pairs_per_row, cars=CARS, suffix0=None):
    j0, j3 = log(A0, tag0), log(A3, tag3)
    j4 = log(A3[:-1] + '4', tag3)   # (the Folata's Retro frames are from the last build, shot alone: its own log)
    j3 = {**j3, **j4}
    tiles = []
    for cid, cname in cars:
        f0 = f'{A0}/{cid}-seat-{look}-{steer}-{suffix0 or tag0}.png'
        f3 = f'{A3}/{cid}-seat-{look}-{steer}-{tag3}.png'
        if not (os.path.exists(f0) and os.path.exists(f3)):
            print('missing', f0, f3)
            continue
        tiles.append(tile(f0, crop, scale, f'{cname}  BEFORE  {stat(j0, cid, look, steer)}'))
        tiles.append(tile(f3, crop, scale, f'{cname}  AFTER  {stat(j3, cid, look, steer)}'))
    if not tiles:
        return
    w, h = tiles[0].size
    cols = pairs_per_row * 2
    rows = (len(tiles) + cols - 1) // cols
    sh = Image.new('RGB', (cols * w + (cols - 1) * 4, rows * h + (rows - 1) * 4), (40, 40, 40))
    for i, t in enumerate(tiles):
        sh.paste(t, ((i % cols) * (w + 4), (i // cols) * (h + 4)))
    sh.save(f'{OUT}/{name}', quality=86)
    print(name, sh.size)


P = (0, 680, 780, 1480)
sheet('1-cabins-day-ultra-before-after.jpg', 'ultra', 'straight', 'day', 'day', P, 0.5, 2)
sheet('2-cabins-day-ultra-wheel-left-before-after.jpg', 'ultra', 'left', 'day', 'day', P, 0.5, 2)
sheet('3-cabins-sunset-ultra-before-after.jpg', 'ultra', 'straight', 'sunset', 'sunset', (0, 560, 780, 1480), 0.5, 2)
sheet('4-cabins-night-ultra-before-after.jpg', 'ultra', 'straight', 'night', 'night', P, 0.5, 2)
sheet('5-cabins-day-ultra-landscape-before-after.jpg', 'ultra', 'straight', 'dayL', 'dayL', None, 0.45, 1)
sheet('6-retro-low-day-before-after.jpg', 'retro', 'straight', 'rday', 'rday', P, 0.5, 2, suffix0='day')
sheet('7-retro-low-night-before-after.jpg', 'retro', 'straight', 'rnight', 'rnight', P, 0.5, 2, suffix0='night')
