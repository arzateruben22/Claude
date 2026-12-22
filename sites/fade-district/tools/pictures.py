"""Turns what guards.py renders into pictures that stand on the page itself. White in them is the bare paper: the page lays
them down with mix-blend-mode: multiply, so only the guard, its shade and its light are left.

    python pictures.py <folder with .exr> <img folder> <names...>      0-down 0-up ... shears shears-tall
"""
import os, sys
import numpy as np, OpenEXR
from PIL import Image
MORE = 60                                                   # rows a lifted guard's picture is taller: .pic.up in style.css
PAPER = np.array([0xf8, 0xfa, 0xfb], np.float32) / 255      # --paper in style.css
enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, None) ** (1 / 2.4) - .055)
dec = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)

def read(path):
    c = OpenEXR.File(path).channels()
    return np.asarray(c['RGB'].pixels if 'RGB' in c else np.stack([c[x].pixels for x in 'RGB'], -1), np.float32)

def lay(a, name):
    """The light that is left, 0 to 1: shade and plastic a little deeper and bluer than they come out of the camera."""
    edge = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    r = np.clip(a / np.median(edge, 0), 0, 1)
    if name[0] == '0': r = r ** .80                          # its shade is grey and has to carry black type
    t = enc(np.stack([r[..., 0] ** 1.34, r[..., 1] ** 1.13, r[..., 2]], -1))
    k = np.clip((1 - t.min(-1) - .012) / .02, 0, 1)[..., None]; k = k * k * (3 - 2 * k)      # the grain of the paper goes
    h, w = k.shape[:2]; y, x = np.arange(h)[:, None], np.arange(w)[None]
    m = np.clip(np.minimum(np.minimum(y, h - 1 - y) / (h * .02), np.minimum(x, w - 1 - x) / (w * .02)), 0, 1)[..., None]
    return 1 - (1 - t) * k * m

src, dst, names = sys.argv[1], sys.argv[2], sys.argv[3:]
for name in names:
    a = read(os.path.join(src, name + '.exr'))
    if name.endswith('-up'):
        # A lifted guard ends just above its picture. The guard that stands has those rows: they go on top, MORE of them.
        d = read(os.path.join(src, name[:-2] + 'down.exr')); w = a.shape[1]; mid = slice(int(w * .3), int(w * .5))
        lift = min(range(MORE // 2, 3 * MORE), key=lambda s: float(np.abs(a[4:200, mid] - d[4 + s:200 + s, mid]).mean()))
        rows = np.concatenate([np.repeat(d[:1], MORE, 0), d[:lift]])[-MORE:]; a = np.concatenate([rows, a]); print('lifted by', lift, end='  ')
    t = lay(a, name)
    im = Image.fromarray((np.clip(t, 0, 1) * 255 + .5).astype(np.uint8))
    out = name.replace('-down', ''); out = ('g' + out) if out[0].isdigit() else out
    im.save(f'{dst}/{out}.webp', quality=84, method=6)
    if out[0] == 'g':
        im.resize((560, round(560 * im.size[1] / im.size[0])), Image.LANCZOS).save(f'{dst}/{out}-560.webp', quality=84, method=6)
        # what this guard throws on the ground, for --l0 to --l4 in style.css, and how black type reads on it
        k = im.size[0] / 8.4; y, x = int(k * 9), int(k * 4.3); c = t[y - 30:y + 30, x - 60:x + 60].reshape(-1, 3).mean(0) * PAPER
        lum = float(np.dot(dec(c), [.2126, .7152, .0722])); print('light', '#%02x%02x%02x' % tuple(int(v * 255 + .5) for v in c), 'ink on it %.1f' % ((lum + .05) / (.0052 + .05)), end='  ')
    print(out, im.size, os.path.getsize(f'{dst}/{out}.webp') // 1024, 'KB')
