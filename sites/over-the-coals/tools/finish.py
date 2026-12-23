"""Turns the renders of this folder into img/.
   python finish.py pit <folder of shoot.py>       img/pit.webp      by day: the coals, the grate, eight roasts
                                                   img/fire.webp     the same places by firelight: red how hot or how lit, green the shade a roast throws
   python finish.py front <front.exr>              img/front.webp    the red front, which repeats from side to side
   python finish.py numbers <folder of front.py>   img/numbers.webp  0 to 9 in steel
   python finish.py night <folder of night.py>     img/night.webp, img/night-fire.webp    the pit after dark, by daylight's end and by its fire
   python finish.py board <board.png>              img/board.webp    the carved tri-tip for the counter
   Not the pit after dark, but the others also as -s, for phones. Prints the measures that stand in pit.js and style.css."""
import sys, os, math, numpy as np
from PIL import Image
IMG = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img')
def lin(x): x = np.asarray(x, float); return np.where(x <= .04045, x / 12.92, ((np.clip(x, 0, None) + .055) / 1.055) ** 2.4)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def exr(p, k='RGB'):
    import OpenEXR
    c = OpenEXR.File(p).channels(); return np.asarray(c[k].pixels if k in c else c['RGBA'].pixels[..., :len(k)] if 'RGBA' in c else np.stack([c[q].pixels for q in k], -1), np.float32)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def png(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def save(a, name, q, small=None, qs=None, alpha=80):
    im = Image.fromarray(np.clip(a * 255 + .5 + (np.random.default_rng(1).random(a.shape) - .5) * .6, 0, 255).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB')
    for n, s, k in ((name, 1., q), (name + '-s', small, qs)):
        if not s: continue
        if s != 1. and im.mode == 'RGBA':                         # shrink with the color weighted by how much of it there is
            p = np.asarray(im).astype(np.float32); al = p[..., 3:] / 255; size = (round(im.width * s), round(im.height * s)); parts = [Image.fromarray(ch).resize(size, Image.LANCZOS) for ch in np.moveaxis(np.concatenate([p[..., :3] * al, al], -1).astype(np.float32), -1, 0)]; q_ = np.stack([np.asarray(x) for x in parts], -1); A = np.clip(q_[..., 3:], 0, 1); o = Image.fromarray(np.clip(np.concatenate([q_[..., :3] / np.maximum(A, 1e-3), A * 255], -1) + .5, 0, 255).astype(np.uint8), 'RGBA')
        else: o = im if s == 1. else im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        f = os.path.join(IMG, n + '.webp'); o.save(f, 'WEBP', quality=k, alpha_quality=alpha, method=6); print(n, o.size, os.path.getsize(f))
    return im

PAD, TILE, CELL, HOT = 8, (1280, 336), (370, 242), 1.5
def pit(folder):
    """Two sheets with the same places. Tiles keep a margin of what comes in from the other side."""
    f = lambda n: os.path.join(folder, n); W = max(4 * CELL[0], TILE[0] + 2 * PAD); y1 = TILE[1] + 2 * PAD; y2 = 2 * y1; H = y2 + 2 * CELL[1]; day, fire = np.zeros((H, W, 4), np.float32), np.zeros((H, W, 3), np.float32); wrap = lambda a: np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), 'wrap'); heat = lambda e, top: np.clip(e / top, 0, 1) ** (1 / 2.2)
    for name, y in (('coals', 0), ('grate', y1)):
        a = png(f(name + '-day.png')); e = exr(f(name + '-fire.exr')).mean(-1, keepdims=True); print(name, 'fire', np.percentile(e, [5, 50, 95, 99.5]).round(3)); day[y:y + y1, :TILE[0] + 2 * PAD] = wrap(a); fire[y:y + y1, :TILE[0] + 2 * PAD, :1] = wrap(heat(e, HOT if name == 'coals' else np.percentile(e, 99.7)))
    for i in range(8):
        x, y = (i % 4) * CELL[0], y2 + (i // 4) * CELL[1]; a = png(f('roast%d-day.png' % i)); e = exr(f('roast%d-fire.exr' % i))[..., :1]; s = exr(f('roast%d-shade.exr' % i), 'RGBA')[..., 3:]; edge = np.ones(CELL[::-1]); u, v = np.arange(CELL[0]), np.arange(CELL[1]); edge = (step(0, 12, np.minimum(u, CELL[0] - 1 - u))[None] * step(0, 12, np.minimum(v, CELL[1] - 1 - v))[:, None])[..., None]
        day[y:y + CELL[1], x:x + CELL[0]] = a; A = a[..., 3:]; top = max(np.percentile(e[A[..., 0] > .5], 99.7), 1e-4); fire[y:y + CELL[1], x:x + CELL[0]] = np.concatenate([heat(e, top) * step(.3, .9, A), np.clip(s, 0, 1) * (1 - A) * edge, np.zeros_like(A)], -1); print('roast', i, 'fire', round(float(top), 3), 'shade', round(float(s.max()), 2))
    rgb, A = day[..., :3], day[..., 3:]; blur = Image.fromarray(np.uint8(rgb * 255)); day[..., :3] = np.where(A > 0, rgb, .1); save(day, 'pit', 82, .56, 80, 84); save(fire, 'fire', 80, .56, 78); print('sheet', W, H, 'rows', 0, y1, y2)

def front(path):
    """The front, as red as the page's red. Under its foot only the shade it throws on the ground."""
    a = exr(path, 'RGBA'); A = np.clip(a[..., 3:], 0, 1); c = a[..., :3] / np.maximum(A, 1e-4); h, w = A.shape[:2]; row = c.mean(1); face = np.where((row[:, 0] > .25) & (row[:, 0] > 6 * row[:, 2]) & (A.mean((1, 2)) > .98))[0]; y0, y1 = face[0], face[-1]; foot = np.where(A.mean((1, 2)) > .98)[0][-1] + 1; print('face from', y0, 'to', y1, 'foot', foot, 'of', h, w)
    mid = np.median(c[(y0 * 2 + y1) // 3:(y0 + 2 * y1) // 3], (0, 1)); want = lin([163 / 255, 22 / 255, 15 / 255]); y = np.arange(h)[:, None, None]; on = step(y0 - 1, y0 + 1, y) * step(y1 + 2, y1, y); gain = (want / mid) ** np.array([1., .8, .8]); c = c * (on * gain + (1 - on) * np.where(y < y0, 1.15, .95)); L = c.max(-1, keepdims=True); c = c * np.where(L < .5, L, .5 + .5 * (1 - np.exp(-(L - .5) / .5))) / np.maximum(L, 1e-6)
    d = np.clip(y - foot + .5, 0, None); shade = (.66 * np.exp(-d / 7.) + .22 * step(h - foot - 2, 0, d)); under = (y >= foot).astype(float); out = np.concatenate([srgb(c) * (1 - under) + np.array([.17, .06, .02]) * under, np.broadcast_to(1 - under + under * shade, A.shape)], -1); save(out, 'front', 86, .6, 84, 90)

ROWS = ('01234', '56789')
def numbers(folder):
    ims = {k: png(os.path.join(folder, k + '.png')) for k in '0123456789'}; h = ims['0'].shape[0]; W = max(sum(ims[k].shape[1] for k in r) for r in ROWS); sheet = np.zeros((2 * h, W, 4), np.float32); table = {}
    for j, r in enumerate(ROWS):
        x = 0
        for k in r:
            a = ims[k]; s = np.clip(exr(os.path.join(folder, k + '-shade.exr'), 'RGBA')[..., 3:], 0, 1) * .8 * step(524, 534, np.arange(a.shape[0]))[:, None, None]; A = a[..., 3:]; O = A + s * (1 - A); c = a[..., :3] * A / np.maximum(O, 1e-4); w = a.shape[1]; u = np.arange(w); O = O * np.where(A > .02, 1, step(0, 14, np.minimum(u, w - 1 - u))[None, :, None]); sheet[j * h:(j + 1) * h, x:x + w] = np.concatenate([c, O], -1); table[k] = (x, j * h, w); x += w
    save(sheet, 'numbers', 82, .58, 80, 88); print('sheet', W, 2 * h, 'cell', h); print(table)
def night(folder):
    """The scene, and 20 mm under it the grate with everything on it. The same for the fire, stored as (light / 3) ^ (1 / 2.2)."""
    f = lambda n: os.path.join(folder, n); a, b = png(f('scene.png')), png(f('lift.png')); s = a.shape[1] / 2780.; W, H = a.shape[1], round(2450 * s); y = round(1910 * s); day, fire = np.zeros((H, W, 4), np.float32), np.zeros((H, W, 3), np.float32)
    al = a[..., 3:]; a = np.concatenate([a[..., :3], np.where(al < .985, step(.04, 1., al) ** 1.5, al)], -1); day[:a.shape[0]] = a; day[y:y + b.shape[0], :b.shape[1]] = b[:H - y]; e = lambda q: np.clip(q / 3., 0, 1) ** (1 / 2.2)
    fire[:a.shape[0]] = e(exr(f('scene-fire.exr'), 'RGBA')[..., :3]); fire[y:y + b.shape[0], :b.shape[1]] = e(exr(f('lift-fire.exr')))[:H - y]
    fire[round(1155 * s):round(1500 * s), round(1984 * s):round(2016 * s)] = 0                                # an ember that came through the side wall
    print('scale', s, a.shape, b.shape, W, H); save(day, 'night', 80, alpha=90); save(fire, 'night-fire', 76)

def board(path):
    """The carved tri-tip. Its shadow gets the warm brown a shadow has on cream, and is gone before the picture ends."""
    a = png(path); H, W = a.shape[:2]; c, al = a[..., :3], a[..., 3:]; dark = step(.16, .05, c.max(-1, keepdims=True)) * step(.97, .80, al); y, x = np.mgrid[0:H, 0:W]; rim = np.minimum(np.minimum(x, W - 1 - x) / (.07 * W), np.minimum(y, H - 1 - y) / (.09 * H))[..., None]
    grey = c.mean(-1, keepdims=True); warm = np.clip((grey + (c - grey) * 1.16) * np.array([1.035, 1.0, .95]), 0, 1); shade = np.clip((al - .035) / .965, 0, 1) * .62 * step(0, 1, np.clip(rim, 0, 1))
    save(np.concatenate([warm * (1 - dark) + np.array([.24, .13, .05]) * dark, al * (1 - dark) + shade * dark], -1).astype(np.float32), 'board', 84, .64, 80, alpha=86)

if __name__ == '__main__': os.makedirs(IMG, exist_ok=True); globals()[sys.argv[1]](sys.argv[2])
