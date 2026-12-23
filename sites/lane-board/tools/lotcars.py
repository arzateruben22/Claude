"""Puts the cars on the picture of the whole lot and saves it in three sizes.  python lotcars.py <folder with the renders> <street cars> <img folder>"""
import sys, os, numpy as np
from PIL import Image
sys.argv, F, R, O = [sys.argv[0], '/dev/null/', '/dev/null/'], sys.argv[1] + '/', sys.argv[2] + '/', sys.argv[3] + '/'
ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
X0, Y1 = -50., 34.; lot = Image.open(F + 'lot.png').convert('RGB'); M = lot.width / 160; a = np.asarray(lot).astype(np.float32) / 255
def tuned(path, dark=.72):
    p = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255; rgb, al = p[..., :3], p[..., 3]; solid = ease((al - .90) / .09); rgb = rgb * solid[..., None] + np.array((.035, .055, .12)) * (1 - solid[..., None])
    gold = ease((rgb[..., 0] - rgb[..., 2] - .22) / .25) * ease((rgb[..., 1] - rgb[..., 2] - .12) / .2); grey = rgb.mean(-1, keepdims=True); full = (grey + (rgb - grey) * 1.16) * np.array((1.045, 1.03, .90)); rgb = rgb + (full - rgb) * gold[..., None]
    return Image.fromarray((np.clip(np.dstack([rgb, al * (solid + (1 - solid) * dark)]), 0, 1) * 255).astype(np.uint8), 'RGBA')
def park(path, x, y, wide, end=None):
    """A picture `wide` metres across, its middle at x, y. Nothing of it is seen right of `end`: there it stands under the roof."""
    global a; i = tuned(path); w = round(wide * M); i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS); p = np.asarray(i).astype(np.float32) / 255; l, t = round((x - X0) * M - i.width / 2), round((Y1 - y) * M - i.height / 2)
    y0, y1, x0, x1 = max(t, 0), min(t + i.height, a.shape[0]), max(l, 0), min(l + i.width, a.shape[1]); q = p[y0 - t:y1 - t, x0 - l:x1 - l]; al = q[..., 3:].copy()
    if end is not None: edge = (end - X0) * M; xs = np.arange(x0, x1); al *= (xs < edge)[None, :, None]; dim = np.where(xs > edge - 1.55 * M, .52, 1.)[None, :, None]; q = np.dstack([q[..., :3] * dim, q[..., 3:]])
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - al) + q[..., :3] * al
UNDER = 32.86
for name, x, y in (('sedan-white', 31.2, 19.5), ('mine-car', 23.6, 19.5), ('hatch-sky', 31.6, 16.45), ('pickup-silver', 25.6, 16.5), ('sedan-blue', 19.2, 16.45), ('van-white', 30.8, 13.45), ('hatch-green', 25.0, 13.4), ('suv-silver', 19.3, 13.5)): park(F + name + '.png', x, y, 7.2, UNDER)
for i in range(4): park(F + f'sedan-{i + 1}-up.png', 16.4 + 5.6 * i + .45, 5.6, 6.6)
for name, x, y in (('hatch-red-up', -6, 5.4), ('sedan-white-up', -5.9, 30.6), ('suv-silver-down', -14.0, 22.4), ('sedan-blue-down', -10.0, 27.8)): park(R + name + '.png', x, y, 7.2)
park(F + 'hatch-red.png', 102.4, .2, 7.2); park(F + 'sedan-white.png', 48.6, 4.6, 7.2)
out = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
for name, i, q in (('lot', out, 72), ('lot-m', out.resize((1920, 444), Image.LANCZOS), 76), ('lot-s', out.crop((round((-7.4 - X0) * M), 0, round((-7.4 - X0) * M) + round(888 / 888 * 45 * M), 888)), 74)): i.save(O + name + '.webp', quality=q, method=6); print(name, i.size, os.path.getsize(O + name + '.webp') // 1024, 'KB')
