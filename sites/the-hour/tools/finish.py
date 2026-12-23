"""Turns the renders of this folder into img/.
   python finish.py dish <dish.exr>                    img/dish.webp      the clock face and its shadow, to lay on any color
   python finish.py tiles <folder of products.py>      img/products.webp  the seven products, color
                                                       img/lean.webp      and which way they face: left half sideways, right half up
                                                       both also as -s, for phones. Prints the table that stands in dial.js
   python finish.py chairs <folder of chairs.py>       img/chairs.webp    the four chairs made up, and a bare one. Also as -s"""
import sys, os, math, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); IMG = os.environ.get('OUT') or os.path.join(HERE, '..', 'img'); PAGE = '#FFAE73'
def lin(x): x = np.asarray(x, float); return np.where(x <= .04045, x / 12.92, ((np.clip(x, 0, None) + .055) / 1.055) ** 2.4)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def hexa(h): return lin([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def exr(p):
    import OpenEXR
    c = OpenEXR.File(p).channels(); return np.asarray(c['RGB'].pixels if 'RGB' in c else np.stack([c[k].pixels for k in 'RGB'], -1), np.float32)[..., :3]
def save(a, name, q, dither=True):
    if dither: a = a + (np.random.default_rng(1).random(a.shape) - .5) / 255
    im = Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)); f = os.path.join(IMG, name); im.save(f, 'WEBP', quality=q, method=6); print(name, im.size, os.path.getsize(f)); return im
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def exra(p):
    import OpenEXR
    c = OpenEXR.File(p).channels(); return np.asarray(c['RGBA'].pixels if 'RGBA' in c else np.stack([c[k].pixels for k in 'RGBA'], -1), np.float32)
SHADE = np.array([.30, .075, .03])
def dish(path):
    """The dish, the middle of its floor as bright as the page, and round it only its shadow."""
    a = exra(path); h, w = a.shape[:2]; m = a[h // 2 - 40:h // 2 + 40, w // 2 - 40:w // 2 + 40, :3].reshape(-1, 3); y, x = np.mgrid[0:h, 0:w]; r = np.hypot(x - w / 2 + .5, y - h / 2 + .5) / (w / 2) * 1.32; A = np.clip(a[..., 3], 0, 1); rgb = a[..., :3] / np.maximum(A, 1e-4)[..., None] * (hexa('#FFB077') / np.median(m, 0)); out = step(1.150, 1.158, r)[..., None]; rgb = rgb * (1 - out) + SHADE * out; A = A * step(1.32, 1.24, r); q = np.concatenate([srgb(rgb), A[..., None]], -1); q = q + (np.random.default_rng(1).random(q.shape) - .5) / 255
    im = Image.fromarray(np.clip(q * 255 + .5, 0, 255).astype(np.uint8), 'RGBA')
    for name, size, k in (('dish.webp', w, 86), ('dish-s.webp', 900, 82)): s = im if size == w else im.resize((size, size), Image.LANCZOS); f = os.path.join(IMG, name); s.save(f, 'WEBP', quality=k, alpha_quality=86, method=6); print(name, s.size, os.path.getsize(f))
    print('floor', np.asarray(im)[h // 2, w // 2])

ROWS = (('extract', 'mask'), ('massage', 'peel'), ('steam', 'wash', 'spf')); GAP = .04
def tiles(folder):
    """Rows of tiles. Every tile keeps a margin of its own surface, so that nothing of its neighbor shows at the edge."""
    get = lambda n, k: np.load(os.path.join(folder, n + '-' + k + '.npy')); ppu = get('wash', 'flat').shape[0]; g = round(GAP * ppu); wide = max(sum(get(n, 'flat').shape[1] + 2 * g for n in row) for row in ROWS); high = len(ROWS) * (ppu + 2 * g); C, N, table = np.ones((high, wide, 3)) * hexa(PAGE), np.zeros((high, wide, 2)), {}
    for j, row in enumerate(ROWS):
        x = 0
        for n in row:
            c, m = get(n, 'flat')[::-1], get(n, 'lean')[::-1]; w = c.shape[1]; pad = ((g, g), (g, g), (0, 0)); y = j * (ppu + 2 * g); C[y:y + ppu + 2 * g, x:x + w + 2 * g] = np.pad(c, pad, 'reflect'); N[y:y + ppu + 2 * g, x:x + w + 2 * g] = np.pad(m, pad, 'edge'); table[n] = ((x + g + w / 2) / ppu, (y + g + ppu) / ppu, w / ppu / 2); x += w + 2 * g
    big = Image.fromarray(np.clip(srgb(C) * 255 + .5, 0, 255).astype(np.uint8)); two = Image.fromarray(np.clip(np.concatenate([N[..., 0], N[..., 1]], 1) * 127 + 128, 0, 255).astype(np.uint8)); W, H = big.size
    for name, k, l, q in (('', 1., .60, 84), ('-s', .60, .36, 80)):
        for im, f, s in ((big, 'products', k), (two, 'lean', l)): f = f + name + '.webp'; o = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); o.save(os.path.join(IMG, f), 'WEBP', quality=68 if im is two else q, method=6); print(f, o.size, os.path.getsize(os.path.join(IMG, f)))
    print('sheet', round(W / ppu, 4), round(H / ppu, 4)); [print(n, [round(v, 4) for v in t]) for n, t in table.items()]
NAMES = ('noor', 'beatriz', 'cass', 'tomas', 'bare')
def chairs(folder):
    """Five cells side by side: the four chairs made up, with their lamps on, and a bare one. Where nothing stands and no shadow falls the picture is clear, and every cell fades out before it ends."""
    from scipy.ndimage import gaussian_filter
    get = lambda n: exr(os.path.join(folder, n + '.exr')); floor = np.stack([gaussian_filter(get('floor')[..., i], 12) for i in range(3)], -1); k = hexa(PAGE) / floor; h, w = floor.shape[:2]; cells = []; y, x = np.mgrid[0:h, 0:w]; soft = lambda a, b, d: step(a, b, d); fade = soft(0, .07, x / w) * soft(0, .07, 1 - x / w) * soft(0, .07, y / h) * soft(0, .09, 1 - y / h)
    differs = lambda c: step(.003, .022, gaussian_filter(np.abs(c - srgb(hexa(PAGE))).max(-1), w / 400)); under = differs(srgb(get('bare-day') * k))                # the bare chair lies under the others on the page
    for n in NAMES:
        a = get(n + '-day') * k
        if n != 'bare': l = np.minimum(get(n + '-lamp'), 1.6) * k.mean() * (soft(0, .36, 1 - x / w) * soft(0, .20, x / w))[..., None]; a = a + l + .20 * np.stack([gaussian_filter(np.clip(l[..., i] - .8, 0, None), w / 45) for i in range(3)], -1)      # and a little haze round the ring
        b = (a @ [.2126, .7152, .0722])[..., None]; a = np.minimum(a, 1.) * .35 + .65 * a * np.where(b < .66, b, .66 + .34 * np.tanh((b - .66) / .34)) / np.maximum(b, 1e-4); c = srgb(a); cells.append(np.concatenate([c, (fade * np.maximum(under, differs(c)))[..., None]], -1))
    s = np.concatenate(cells, 1); s = s + (np.random.default_rng(1).random(s.shape) - .5) / 255 * (s[..., 3:] > 0); im = Image.fromarray(np.clip(s * 255 + .5, 0, 255).astype(np.uint8), 'RGBA')
    for f, high, q in (('chairs.webp', 760, 80), ('chairs-s.webp', 440, 76)): o = im.resize((round(high * w / h) * 5, high), Image.LANCZOS); g = os.path.join(IMG, f); o.save(g, 'WEBP', quality=q, alpha_quality=74, method=6); print(f, o.size, os.path.getsize(g))
if __name__ == '__main__': dict(dish=dish, tiles=tiles, chairs=chairs)[sys.argv[1]](*sys.argv[2:])
