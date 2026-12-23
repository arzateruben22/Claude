"""Halide: from the renders to the page's pictures.
   python finish.py hood <car.exr> <marks.png> <empty.exr>     img/hood*.webp and img/paint*.webp
   python finish.py tape <strip.png>                           img/tape.webp
   python finish.py shapes <shapes.png>                        img/shapes.webp
   The studio's floor is divided by the light on the empty floor and set to the page's own gray, so the page and the floor are one surface.
   Everything that stands on it keeps its own light. hood: the car in plain gray. paint: where its paint is (alpha), and how much of that is body (red)."""
import os, sys, numpy as np, cv2, OpenEXR
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); IMG = os.path.join(HERE, '..', 'img'); PAGE = '#C9CAC6'

def exr(path): f = OpenEXR.File(path); c = f.channels(); k = c['RGB'].pixels if 'RGB' in c else np.stack([c[x].pixels for x in 'RGB'], -1); return np.asarray(k, np.float32)[..., :3]
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def hexa(h): return lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255)
def soft(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def shoulder(c, at=.80): return np.where(c > at, at + (1 - at) * (1 - np.exp(-(c - at) / (1 - at))), c)
def save(a, name, q=86, **k):
    r = np.random.default_rng(4); a = np.clip(srgb(a) * 255 + (r.random(a.shape[:2] + (1,)) - .5) * .8, 0, 255).round().astype(np.uint8); p = os.path.join(IMG, name); Image.fromarray(a).save(p, quality=q, method=6, **k); print(name, a.shape[1::-1], os.path.getsize(p))
def size(a, w, how=cv2.INTER_AREA): return cv2.resize(a, (w, round(a.shape[0] * w / a.shape[1])), interpolation=how)

def hood(car, marks, empty):
    c = exr(car); H, W = c.shape[:2]; m = cv2.cvtColor(cv2.imread(marks), cv2.COLOR_BGR2RGB).astype(np.float32) / 255; m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA if m.shape[1] > W else cv2.INTER_CUBIC).clip(0, 1); body, paint, floor = m[..., 0], m[..., 1], m[..., 2]
    e = soft(cv2.resize(exr(empty), (W, H), interpolation=cv2.INTER_CUBIC), W / 60); page = hexa(PAGE).astype(np.float32); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H
    gain = float(page.mean() / e[H * 3 // 4:, W * 2 // 5:W * 3 // 5].mean()); ratio = c / np.maximum(e, 1e-3)
    pool = 1 + .13 * np.exp(-((u - .5) / .30) ** 2 - ((v - .75) / .62) ** 2)                    # a little more light round the car
    edge = step(0, .10, u) * step(1, .90, u)                                                  # and nothing at all at the picture's ends
    ground = page * (1 + (np.clip(ratio, 0, 1.6) * pool[..., None] - 1) * edge[..., None])
    things = shoulder(c * gain); f = floor[..., None]
    post = ((paint - body) > .5).astype(np.float32); s = W / 2880 * 5; calm = np.stack([soft(np.minimum(things[..., k], .62) * post, s) for k in range(3)], -1) / np.maximum(soft(post, s), 1e-3)[..., None]; things = np.where(post[..., None] > 0, calm, things)      # the tubes sparkle in the window posts: smoothed
    out = np.clip(things * (1 - f) + ground * f, 0, 1); print('gain', round(gain, 3), 'ends', srgb(out[H // 2, 2]) * 255, srgb(out[H // 2, W - 3]) * 255)
    a = np.zeros((H, W, 4), np.float32); a[..., 0] = np.where(body >= paint - .02, 1, body / np.maximum(paint, 1e-3)).clip(0, 1); a[..., 3] = paint
    for name, w in (('', min(W, 2880)), ('-s', 1500)):
        save(size(out.astype(np.float32), w), f'hood{name}.webp', 88 if not name else 84)
        b = (size(a, w) * 255).round().clip(0, 255).astype(np.uint8); b[..., 0][b[..., 0] > 245] = 255; p = os.path.join(IMG, f'paint{name}.webp'); b[..., 3][b[..., 3] > 249] = 255; b[..., 3][b[..., 3] < 6] = 0; Image.fromarray(b).save(p, quality=70, alpha_quality=70, method=6); print(p[-12:], b.shape[1::-1], os.path.getsize(p))

def rgba(path): return cv2.cvtColor(cv2.imread(path, cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32) / 255
def small(a, w): k = a.copy(); k[..., :3] *= k[..., 3:]; k = size(k, w); k[..., :3] /= np.maximum(k[..., 3:], 1e-3); return k
def keep(a, name, q): p = os.path.join(IMG, name); Image.fromarray((a.clip(0, 1) * 255).round().astype(np.uint8)).save(p, quality=q, method=6, alpha_quality=92); print(name, a.shape[1::-1], os.path.getsize(p))
def tape(png):
    """The strip with even light along its length, in the page's own tape color."""
    a = rgba(png); on = a[..., 3] > .98; H, W = on.shape; want = np.array([int('D9C48F'[i:i + 2], 16) for i in (0, 2, 4)]) / 255; row = np.array([np.average(a[..., k], axis=0, weights=on + 1e-6) for k in range(3)]).T; mid = row[W // 5:W * 4 // 5].mean(0); row = np.where(on.sum(0)[:, None] > H * .5, row, mid)
    slow = np.stack([np.convolve(np.pad(row[:, k], W // 24, mode='edge'), np.ones(W // 12 + 1) / (W // 12 + 1), 'valid')[:W] for k in range(3)], -1); f = step(.12, .30, a[..., :3].mean(-1, keepdims=True)); c = a[..., :3] / slow[None] * want; c = want + (c - want) * 1.25; a[..., :3] = a[..., :3] * (1 - f) + c * f; keep(small(a, 1760), 'tape.webp', 80)
def shapes(png): keep(small(rgba(png), 1280), 'shapes.webp', 88)

if __name__ == '__main__': {'hood': hood, 'tape': tape, 'shapes': shapes}[sys.argv[1]](*sys.argv[2:])
