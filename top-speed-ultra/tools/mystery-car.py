# The "???" car's picture (src/ui/menu/art/mystery.webp): the side-on shape of the car on the showroom stage, black, with aurora smoke behind it.
#   python3 tools/mystery-car.py mask.png          mask.png: the stage's picture with the car drawn in flat magenta
# (owner, 2026-12-29: "make the car display Icon look more goated; maybe turned sideways like the rest and it has like smoke coming out or like an aurora ?")
import sys
import numpy as np
from PIL import Image, ImageFilter
m = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
h, w = m.shape[:2]
k = np.clip((np.minimum(m[..., 0], m[..., 2]) - m[..., 1] - 60) / 90, 0, 1)
mask = Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
a = np.asarray(mask.filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
ys, xs = np.where(a > 0.5); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); print('car', x0, x1, y0, y1, 'of', w, h)
rng = np.random.default_rng(7)
def noise(sx, sy, seed):
    r = np.random.default_rng(seed); t = np.zeros((h, w)); amp = 1; tot = 0
    for o in range(5):
        n = r.random((max(2, int(sy * 2 ** o)), max(2, int(sx * 2 ** o))))
        t += amp * np.asarray(Image.fromarray((n * 255).astype('uint8')).resize((w, h), Image.BICUBIC)).astype(float) / 255; tot += amp; amp *= 0.55
    return t / tot
Y, X = np.mgrid[0:h, 0:w].astype(float); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; CW, CH = x1 - x0, y1 - y0
warp = (noise(3, 2, 1) - 0.5) * 260
col = lambda c: np.array(c, float) / 255
img = np.zeros((h, w, 3)) + col((5, 6, 14))
# the aurora: three hanging curtains, folded, brightest at their foot, each its own colour
for i, (c1, c2, base, amp, seed, g) in enumerate([((60, 255, 200), (70, 130, 255), 0.50, 90, 3, 0.95), ((190, 80, 255), (255, 60, 190), 0.40, 120, 5, 0.85), ((60, 200, 255), (150, 90, 255), 0.60, 70, 8, 0.7)]):
    foot = base * h + amp * np.sin(X / w * (5 + i * 1.7) + i * 2) + warp * 0.35
    up = foot - Y; fall = np.where(up > 0, np.exp(-up / (h * 0.24)), np.exp(up / (h * 0.05)))
    rays = 0.35 + 0.95 * np.clip(noise(26, 1, seed) * 1.9 - 0.5, 0, 1)
    f = np.clip(up / (h * 0.45), 0, 1)[..., None]
    img += (col(c1) * (1 - f) + col(c2) * f) * (fall * rays * g * np.exp(-((X - cx) / (w * 0.46)) ** 4))[..., None]
# smoke: low round the wheels and rolling off the tail, lit by the same colours
n = np.clip((noise(5, 4, 11) * 0.6 + noise(9, 7, 12) * 0.4 - 0.4) * 3.2, 0, 1)
low = np.exp(-((Y - (y1 - CH * 0.02)) / (h * 0.13)) ** 2) * np.exp(-((X - cx) / (w * 0.5)) ** 4)
tail = np.exp(-(((X - x1) / (w * 0.13)) ** 2 + ((Y - (cy + CH * 0.05)) / (h * 0.2)) ** 2))
t = np.clip((X - x0) / CW, 0, 1)[..., None]; tint = col((90, 235, 255)) * (1 - t) + col((255, 95, 215)) * t
img += tint * (n * (low * 0.85 + tail * 0.75))[..., None]
# the light behind it, then the car: black, with a thin edge of that light
big = np.asarray(mask.filter(ImageFilter.GaussianBlur(26))).astype(float) / 255; mid = np.asarray(mask.filter(ImageFilter.GaussianBlur(7))).astype(float) / 255
img += tint * (big * 0.6 + mid * 0.55)[..., None]
img = 1 - np.exp(-img * 1.5); g = img.mean(2, keepdims=True); img = np.clip(g + (img - g) * 1.55, 0, 1)
inner = np.clip(a - np.asarray(mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255, 0, 1) * np.clip(1.15 - (Y - y0) / CH, 0.15, 1)
car = col((3, 3, 8)) + (tint * 0.75 + 0.25) * inner[..., None]
img = img * (1 - a[..., None]) + np.clip(car, 0, 1) * a[..., None]
# smoke in front of the wheels, thin
front = n * np.exp(-((Y - y1) / (h * 0.055)) ** 2) * 0.6
img = img * (1 - front[..., None]) + np.clip(tint * 0.8 + 0.12, 0, 1) * front[..., None]
out = Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8'))
out.resize((960, 540), Image.LANCZOS).save('src/ui/menu/art/mystery.webp', quality=84, method=6)
