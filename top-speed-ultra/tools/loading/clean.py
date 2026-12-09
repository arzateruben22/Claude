# The owner's loading-screen image without its baked text and route: the text block (logo, "Loading Orange County",
# the percent) and the orange route with its dot are filled from their surroundings, so the page can draw the live
# percent and a route that lights up as the game loads. Also writes the route's centreline (image pixels) as JSON.
import json, sys
from collections import deque
from PIL import Image, ImageFilter
import numpy as np
SRC, OUT_IMG, OUT_JSON = sys.argv[1:4]
img = Image.open(SRC).convert('RGB'); im = np.asarray(img).astype(np.float32)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]; L = (r + g + b) / 3

def dilate(m, n):
    out = m.copy()
    for _ in range(n):
        o = out.copy(); o[1:] |= out[:-1]; o[:-1] |= out[1:]; o[:, 1:] |= out[:, :-1]; o[:, :-1] |= out[:, 1:]; out = o
    return out

def inpaint(arr, mask, iters):
    a = arr.copy()
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = max(0, ys.min() - 2), min(H, ys.max() + 3), max(0, xs.min() - 2), min(W, xs.max() + 3)
    sub = a[y0:y1, x0:x1]; m = mask[y0:y1, x0:x1]
    # start the hole from a heavy blur of the surroundings, then relax it
    known = ~m
    for c in range(3):
        ch = sub[..., c]; ch[m] = ch[known].mean()
    for _ in range(iters):
        p = np.pad(sub, ((1, 1), (1, 1), (0, 0)), mode='edge')
        avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
        sub[m] = avg[m]
    a[y0:y1, x0:x1] = sub
    return a

# 1. the text block over the ocean: the ocean there is a smooth gradient, so the whole block is replaced by a
#    quadratic surface fitted to the ocean round it, feathered into the image at the block's edge
Y0, Y1, X0, X1 = 230, 620, 92, 548
ring = np.zeros((H, W), bool); ring[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40] = True; ring[Y0:Y1, X0:X1] = False
ring &= L < 45
ys, xs = np.nonzero(ring)
A = np.stack([np.ones_like(xs), xs, ys, xs * xs, xs * ys, ys * ys], 1).astype(np.float64) / np.array([1, W, H, W * W, W * H, H * H])
yy, xx = np.mgrid[0:H, 0:W]
fit = np.zeros((Y1 - Y0 + 80, X1 - X0 + 80, 3), np.float32)
by, bx = np.mgrid[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40]
B = np.stack([np.ones_like(bx), bx, by, bx * bx, bx * by, by * by], -1).astype(np.float64) / np.array([1, W, H, W * W, W * H, H * H])
for c in range(3):
    coef, *_ = np.linalg.lstsq(A, im[ys, xs, c].astype(np.float64), rcond=None)
    fit[..., c] = (B @ coef).astype(np.float32)
# feather: 1 inside the block, falling to 0 over 40 px outside it
dy = np.maximum(0, np.maximum(Y0 - by, by - (Y1 - 1))); dx = np.maximum(0, np.maximum(X0 - bx, bx - (X1 - 1)))
wgt = np.clip(1 - np.hypot(dx, dy) / 40, 0, 1)
sea = (L[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40] < 42).astype(np.float32)
# (soften the sea mask so the coast's edge is not cut hard)
sea = np.asarray(Image.fromarray((sea * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) / 255
wgt = np.where((by >= Y0) & (by < Y1) & (bx >= X0) & (bx < X1), 1.0, wgt * sea)
wgt = np.clip(wgt, 0, 1)[..., None]
im2 = im.copy()
blk = im2[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40]
im2[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40] = blk * (1 - wgt) + fit * wgt
txt = np.zeros((H, W), bool); txt[Y0 - 40:Y1 + 40, X0 - 40:X1 + 40] = wgt[..., 0] > 0
# 2. the route's line and the dot's halo only (the warm wash round it stays: it reads as the city's light)
orange = (r > 150) & (r - b > 70) & (r > g)
dot = (1003, 469)
halo = ((xx - dot[0]) ** 2 + (yy - dot[1]) ** 2 < 26 ** 2) & (L > 110)
route_mask = dilate(orange | halo, 3)
route_mask[:, :900] = False
im3 = im2
route_mask = np.zeros((H, W), bool)
# a whisper of grain over the filled pixels, like the image's own noise
rng = np.random.default_rng(7)
fill = txt | route_mask
noise = rng.normal(0, 1.6, (H, W, 1)).astype(np.float32)
im3[fill] = im3[fill] + noise[fill]
Image.fromarray(np.clip(im3, 0, 255).astype(np.uint8)).save(OUT_IMG, quality=82, method=6)

# 3. the route's centreline: the line's bright core, a breadth-first walk over its pixels from the dot (8-connected), then
#    the pixels binned by that walking distance, each bin's centroid a point of the line
near = (xx - 1003) ** 2 + (yy - 469) ** 2 < 330 ** 2
# (near the dot the glow washes wide: there only the line's hot centre counts; further on, where the line is thin and
# dimmer, the looser test follows it to its end)
strict = (r > 235) & (g > 165) & (r - b > 35)
loose = (r > 140) & (r - b > 50) & (r > g)
core = np.where(near, strict, loose) & (np.arange(W)[None, :] > 990)
core = dilate(core, 1)
dot = (1003, 469)
cy, cx = np.nonzero(core)
start = min(zip(cy, cx), key=lambda p: (p[1] - dot[0]) ** 2 + (p[0] - dot[1]) ** 2)
dist = {start: 0}; q = deque([start])
while q:
    y, x = q.popleft(); d0 = dist[(y, x)]
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            n = (y + dy, x + dx)
            if (dy or dx) and 0 <= n[0] < H and 0 <= n[1] < W and core[n] and n not in dist: dist[n] = d0 + 1; q.append(n)
STEP = 6
bins = {}
for (y, x), d0 in dist.items(): bins.setdefault(d0 // STEP, []).append((x, y))
out = [np.array(dot, float)]
for k in sorted(bins):
    pts = np.array(bins[k], float); c = pts.mean(0)
    if np.hypot(*(c - out[-1])) >= 5: out.append(c)
# a light smoothing (three points), the ends kept
O = np.array(out); Sm = O.copy(); Sm[1:-1] = (O[:-2] + 2 * O[1:-1] + O[2:]) / 4
out = list(Sm)
if np.hypot(out[-1][0] - 1708, out[-1][1] - 77) > 6: out.append(np.array([1708.0, 77.0]))
length = float(sum(np.hypot(*(out[i + 1] - out[i])) for i in range(len(out) - 1)))
json.dump({'w': W, 'h': H, 'dot': dot, 'points': [[round(float(x), 1), round(float(y), 1)] for x, y in out], 'length': round(length, 1)}, open(OUT_JSON, 'w'))
print('route points', len(out), 'length', round(length), 'end', out[-1], 'masked px', int(fill.sum()))
