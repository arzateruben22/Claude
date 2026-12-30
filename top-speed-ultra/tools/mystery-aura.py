# The OC Hypercar as a mystery (src/ui/menu/art/mystery.webp): black, from behind, an aura of light burning off it, its rear lights lit.
#   python3 tools/mystery-aura.py rim.png
# rim.png: the car on the showroom stage from low behind, drawn as numbers: red how far a surface turns away from the eye, green the car,
# blue its lamps. (owner, 2026-12-29: "make the silhouette look more prestige and "aura", aura in the sense of how lit is and cool")
import sys
import numpy as np
from PIL import Image, ImageFilter
W, H = 1280, 720
src = Image.open(sys.argv[1]).convert('RGB'); g = np.asarray(src.getchannel('G')); ys, xs = np.where(g > 128)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); w = (x1 - x0) / 0.73; h = w * H / W; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
box = tuple(int(v) for v in (cx - w / 2, cy - h * 0.56, cx + w / 2, cy + h * 0.44)); src = src.crop(box).resize((W, H), Image.LANCZOS)
F = lambda i: np.asarray(i).astype(float) / 255; I = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
B = lambda a, r: F(I(a).filter(ImageFilter.GaussianBlur(r)))
fr, m, lamp = (F(c) for c in src.split()); lamp = np.clip(lamp * 1.4 - 0.2, 0, 1) * m
Y, X = np.mgrid[0:H, 0:W].astype(float); foot = np.where(m.max(1) > 0.5)[0].max()
def noise(sx, sy, seed):
    r = np.random.default_rng(seed); t = np.zeros((H, W)); amp = 1; tot = 0
    for o in range(5):
        n = r.random((int(sy * 2 ** o) + 2, int(sx * 2 ** o) + 2)); t += amp * F(I(n).resize((W, H), Image.BICUBIC)); tot += amp; amp *= 0.55
    return t / tot
col = lambda *c: np.array(c, float) / 255
# the aura: the car's own outline carried up and out, licking like flame, hot at the edge and cooling through violet to blue
sway = (noise(7, 3, 2) - 0.5) * 120; tongue = np.clip(noise(16, 2.2, 5) * 2.4 - 0.75, 0.08, 1.2); fire = np.zeros((H, W)); core = np.zeros((H, W)); steps = 64
soft = B(m, 3)
for i in range(1, steps + 1):
    k = i / steps; up = 250 * k ** 1.25; yy = np.clip(Y + up * (0.45 + 0.75 * tongue), 0, H - 1).astype(int); xx = np.clip(X + sway * k + (X - W / 2) * -0.10 * k, 0, W - 1).astype(int)
    s = soft[yy, xx]; fire += s * (1 - k) ** 1.5; core += s * (1 - k) ** 7
fire = B(np.clip(fire / (steps * 0.40), 0, 1), 4) * (0.35 + 0.8 * tongue); core = B(np.clip(core / (steps * 0.12), 0, 1), 3)
near = B(m, 12); wide = B(m, 60); huge = B(B(m, 100), 60)
t = np.clip((X - W * 0.12) / (W * 0.76), 0, 1)[..., None]; hot = col(255, 226, 170); a = col(70, 190, 255) * (1 - t) + col(255, 70, 190) * t; v = col(118, 60, 255)
img = np.zeros((H, W, 3)) + col(4, 4, 10)
img += v * (huge * 0.75)[..., None] + (a * 0.55 + v * 0.45) * (wide * 0.5)[..., None] + (a * 0.5 + v * 0.5) * (fire * 1.5)[..., None] + (hot * 0.65 + a * 0.35) * (core * 0.75 + np.clip(near - 0.25, 0, 1) * 0.55)[..., None]
# sparks going up
r = np.random.default_rng(12); dots = np.zeros((H, W))
for _ in range(130):
    x, y = r.uniform(0.06, 0.94) * W, foot - abs(r.normal(0, 0.42)) * H; q = r.uniform(0.7, 2.0)
    if 4 < y < H - 4: dots += np.exp(-(((X - x) / q) ** 2 + ((Y - y) / (q * 2.2)) ** 2)) * r.uniform(0.3, 1) if q > 0 else 0
img += (hot * 0.6 + a * 0.4) * ((dots + B(dots, 5) * 2) * 1.2)[..., None]
# the floor: black glass, the whole of it upside down
line = int(foot - 0.03 * H); rows = np.clip(2 * line - np.arange(line, H), 0, H - 1)
edge = np.clip(fr * 1.0, 0, 1) ** 1.6 * m; rimlit = np.clip(m - F(I(m).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.3))), 0, 1)
high = np.clip(1.25 - (Y - Y[np.argmax(m > 0.5, 0), X.astype(int)]) / (0.32 * H), 0.12, 1)
car = np.zeros((H, W, 3)) + col(3, 3, 7) + (a * 0.6 + hot * 0.4) * (edge * 1.1 * high)[..., None] + (hot * 0.5 + a * 0.5) * (rimlit * 1.5 * high)[..., None]
red = col(255, 40, 70); glow = lambda: (red * (B(lamp, 7) * 1.6 + B(lamp, 26) * 1.7 + B(F(I(lamp).resize((W // 10, H)).filter(ImageFilter.GaussianBlur(2)).resize((W, H), Image.BICUBIC)), 1) * 0.35)[..., None] + (red * 0.35 + 0.65) * (lamp * 1.6)[..., None])
img = img * (1 - m[..., None]) + car * m[..., None] + glow()
mir = np.stack([B(img[..., c][rows] if False else np.concatenate([np.zeros((line, W)), np.clip(img[..., c][rows], 0, 1)]), 5) for c in range(3)], -1)
fade = np.clip(1 - (Y - line) / (0.24 * H), 0, 1)[..., None] * (Y >= line)[..., None] * (1 - m[..., None]); img = img * (1 - 0.55 * fade * (1 - m[..., None])) + mir * fade * 0.55
n = np.clip((noise(6, 5, 21) - 0.42) * 3, 0, 1) * np.exp(-((Y - foot) / (0.07 * H)) ** 2); img += (a * 0.6 + v * 0.4) * (n * 0.5)[..., None]
img = 1 - np.exp(-img * 1.45); q = img.mean(2, keepdims=True); img = np.clip(q + (img - q) * 1.4, 0, 1)
img *= (1 - 0.35 * np.clip(np.hypot((X - W / 2) / (W * 0.62), (Y - H / 2) / (H * 0.7)) - 0.6, 0, 1))[..., None]
I(img).resize((960, 540), Image.LANCZOS).save('src/ui/menu/art/mystery.webp', quality=86, method=6)
