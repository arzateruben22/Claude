"""The rendered pictures as the pages load them.  python towebp.py <folder with the renders> <img folder>"""
import os, sys
import numpy as np
from PIL import Image
F, O = sys.argv[1] + '/', sys.argv[2] + '/'
ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
def tuned(path, dark=.72, edge=10):
    """Shadows a little lighter and bluer, gone before the picture ends. The yellow of the visitor's car a little fuller."""
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255; h, w = a.shape[:2]; rgb, al = a[..., :3], a[..., 3]; solid = ease((al - .90) / .09)
    y, x = np.mgrid[0:h, 0:w]; near = ease(np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / edge); navy = np.array((.035, .055, .12)); rgb = rgb * solid[..., None] + (rgb * .6 + navy * .4) * (1 - solid[..., None])
    gold = ease((rgb[..., 0] - rgb[..., 2] - .22) / .25) * ease((rgb[..., 1] - rgb[..., 2] - .12) / .2) * ease((rgb[..., 0] + .06 - rgb[..., 1]) / .06); grey = rgb.mean(-1, keepdims=True); full = grey + (rgb - grey) * 1.16; full = full * np.array((1.045, 1.03, .90)); rgb = rgb + (full - rgb) * gold[..., None]
    al = al * (solid + (1 - solid) * dark) * near; return Image.fromarray((np.clip(np.dstack([rgb, al]), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
def save(i, name, wide=None, q=82):
    if wide and wide != i.size[0]: i = i.resize((wide, round(i.size[1] * wide / i.size[0])), Image.LANCZOS)
    i.save(O + name + '.webp', quality=q, method=6, alpha_quality=88); total.append(os.path.getsize(O + name + '.webp')); return i.size
def sheet(pictures, name, wide=None):
    """Pictures of one size under each other in one file. style.css knows how many there are and shows one of them."""
    if wide: pictures = [i.resize((wide, round(i.height * wide / i.width)), Image.LANCZOS) for i in pictures]
    s = Image.new('RGBA', (pictures[0].width, pictures[0].height * len(pictures))); [s.paste(i, (0, k * i.height)) for k, i in enumerate(pictures)]; save(s, name); print(name, s.size)
total = []; size = {'sedan': 'car', 'suv': 'suv', 'van': 'oversize'}
CARS = 'sedan-white hatch-red suv-black hatch-sky pickup-silver sedan-blue van-white hatch-green suv-silver'.split()      # the order of CARS in common.js
ONLY = sys.argv[3] if len(sys.argv) > 3 else None                                                                         # python towebp.py full ../img glass
if not ONLY: cars = [tuned(F + n + '.png') for n in CARS]; sheet(cars, 'cars'); sheet(cars, 'cars-s', 302)
for body, word in ({} if ONLY else size).items():
    for way, to in (('up', 'bays'), ('side', 'rows')): sheet([tuned(F + f'{body}-{k}-{way}.png') for k in (1, 2, 3, 4)], to + '-' + word)
for f in sorted(os.listdir(F)):
    if not f.endswith('.png') or (ONLY and f != ONLY + '.png'): continue
    n = f[:-4]
    if n == 'mine-large': save(tuned(F + f, .72, 24), n)
    elif n.startswith('mine-'): save(tuned(F + f), n)
    elif n in ('gift', 'ac', 'pipe', 'disc'): save(tuned(F + f), n if n == 'gift' else 'roof-' + n)
    elif n == 'palm': save(tuned(F + f, .62, 24), n)
    elif n == 'glass':
        a = np.asarray(Image.open(F + f).convert('RGB')).astype(np.float32) / 255; gold = ease((a[..., 0] - a[..., 2] - .22) / .25) * ease((a[..., 1] - a[..., 2] - .12) / .2); a[..., 1] *= 1 - .075 * gold; a[..., 2] *= 1 - .16 * gold; a = a * 1.13; a = np.where(a > .86, .86 + .14 * np.tanh((a - .86) / .14), a)  # the yellow and the brightness of the cars on the lot, whites rolled off
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(O + 'glass.webp', quality=82, method=6)
    elif n == 'wet': Image.open(F + f).convert('RGB').save(O + 'wet.webp', quality=78, method=6)
if not ONLY and all(os.path.exists(F + f'turbine-{k}.png') for k in range(8)):
    t = [tuned(F + f'turbine-{k}.png') for k in range(8)]; s = Image.new('RGBA', (t[0].width * 8, t[0].height)); [s.paste(i, (k * i.width, 0)) for k, i in enumerate(t)]; save(s, 'roof-turbine'); print('turbine', s.size)
print(len(total), 'pictures', sum(total) // 1024, 'KB')
