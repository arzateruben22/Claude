"""Damson: the last step for the pictures of still.py. python finish.py <folder with bar, long, cloth, gift, wall .png>  writes img/*.webp"""
import sys, os
import numpy as np, cv2
from PIL import Image
D, IMG = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img'); WALL, LINEN = np.array([0x6b, 0x1d, 0x2e], np.float32) / 255, np.array([0xf5, 0xef, 0xe4], np.float32) / 255
load = lambda n: np.asarray(Image.open(os.path.join(D, n + '.png')).convert('RGBA'), np.float32) / 255
def save(a, n, wide, q): p = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); p = p.resize((wide, round(wide * p.height / p.width)), Image.LANCZOS) if wide != p.width else p; f = os.path.join(IMG, n + '.webp'); p.save(f, quality=q, method=6); print(n, p.size, round(os.path.getsize(f) / 1024), 'KB')
smooth = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))
only = sys.argv[2:] or ['bar', 'long', 'cloth', 'gift', 'wall']
if 'wall' in only:                                               # the relief of the plaster on the colour of the page, a little light at the top left
    a = load('wall')[..., :3]; h, w = a.shape[:2]; low = cv2.GaussianBlur(a, (0, 0), w / 14); rel = (a / np.maximum(low, .02)).mean(-1); y, x = np.mgrid[0:h, 0:w] / w; pool = np.exp(-(((x - .22) / .34) ** 2 + ((y - .10) / .30) ** 2)); shade = smooth((y - .30) / .45); r = np.random.default_rng(1).normal(0, .0075, (h, w, 1)); save(WALL * (1 + .17 * pool - .035 * smooth((x - .5) / .5) * (1 - shade))[..., None] * (1 + (np.clip(rel, .7, 1.4) - 1) * 1.8 * (1 - .9 * shade))[..., None] + r * (1 - shade[..., None]), 'wall', 1400, 88)
if 'cloth' in only:                                              # as white as the page it lies on
    a = load('cloth')[..., :3]; h, w = a.shape[:2]; base = np.median(a[int(h * .55):, :int(w * .4)].reshape(-1, 3), 0); lin = (a ** 2.2) * (LINEN ** 2.2 / base ** 2.2); over = lin.max(-1, keepdims=True); lin = np.where(over > .92, lin * (.92 + .08 * np.tanh((over - .92) / .08)) / np.maximum(over, 1e-6), lin); save(np.clip(lin, 0, 1) ** (1 / 2.2), 'cloth', 1720, 80)
if 'bar' in only:                                                # without the outside of the wall, and a little lighter: it stands alone on the page
    a = load('bar')[..., :3]; h, w = a.shape[:2]; a = a[round(h * .088):, :round(w * .968)]; save(1 - (1 - a ** .86) ** 1.12, 'bar', 1700, 80)
for n, wide, q in (('long', 1500, 80), ('gift', 1000, 82)):
    if n in only: a = load(n); save(a if a[..., 3].min() < .99 else a[..., :3], n, wide, q)
