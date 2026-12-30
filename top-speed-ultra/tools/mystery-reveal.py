# The OC Hypercar as a mystery (src/ui/menu/art/mystery.webp): a private showing. A black hall with mirrors stood round it, one long light over a black car on a turntable,
# the floor polished like glass, its rear lights lit; what the light finds is the outline and no more.
#   python3 tools/mystery-reveal.py rim.png [out.webp]
# rim.png: the car on the showroom stage from low behind, drawn as numbers: red how far a surface turns away from the eye, green the car,
# blue its lamps. (owner, 2026-12-29: "Remove the galaxy background and have an exotic premium luxury exotic car showcasing type of mystery reveal")
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
W, H = 1280, 720
src = Image.open(sys.argv[1]).convert('RGB'); g = np.asarray(src.getchannel('G')); ys, xs = np.where(g > 128)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); w = (x1 - x0) / 0.70; h = w * H / W; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
box = tuple(int(v) for v in (cx - w / 2, cy - h * 0.60, cx + w / 2, cy + h * 0.40)); src = src.crop(box).resize((W, H), Image.LANCZOS)
F = lambda i: np.asarray(i).astype(float) / 255; I = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
B = lambda a, r: F(I(a).filter(ImageFilter.GaussianBlur(r)))
fr, m, lamp = (F(c) for c in src.split()); lamp = np.clip(lamp * 1.4 - 0.2, 0, 1) * m
Y, X = np.mgrid[0:H, 0:W].astype(float); foot = np.where(m.max(1) > 0.5)[0].max(); mx = (np.where(m.max(0) > 0.5)[0].min() + np.where(m.max(0) > 0.5)[0].max()) / 2
def draw(f, k=2):
    i = Image.new('L', (W * k, H * k)); f(ImageDraw.Draw(i), k); return F(i.resize((W, H), Image.LANCZOS))
rng = np.random.default_rng(4)
def noise(sx, sy):
    t = np.zeros((H, W)); amp = 1; tot = 0
    for o in range(4): t += amp * F(I(rng.random((int(sy * 2 ** o) + 2, int(sx * 2 ** o) + 2))).resize((W, H), Image.BICUBIC)); tot += amp; amp *= 0.5
    return t / tot
col = lambda *c: np.array(c, float) / 255
WHITE, GOLD, RED = col(236, 242, 255), col(255, 206, 140), col(255, 36, 62); img = np.zeros((H, W, 3)) + col(4, 4, 6)
hall = foot - 0.17 * H                                     # where the back wall meets the floor
# the mirrors (owner: "a different background than lines. Let's do mirrors surrounding it"): tall black mirrors stood round the car in a curve,
# each turned a little more toward it, each with its own reflection of the car
def warp(a, sx, sy, x, y, flip):       # the picture a, its (mx, foot) laid at (x, y), sx by sy its size
    k = -1 if flip else 1; return F(I(a).transform((W, H), Image.AFFINE, (k / sx, 0, mx - k * x / sx, 0, 1 / sy, foot - y / sy), Image.BICUBIC))
thin = np.clip(m - F(I(m).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))), 0, 1); crown = Y[np.argmax(m > 0.5, 0), X.astype(int)]
line0 = B(thin * np.clip(1.25 - (Y - crown) / (0.34 * H), 0.1, 1), 0.8)
N = 7; ang = np.linspace(-1.22, 1.22, N + 1); ex = mx + 610 * np.sin(ang) / np.sin(1.22); up = 92 - 70 * (1 - np.cos(ang)); dn = hall + 44 * (1 - np.cos(ang)) / (1 - np.cos(1.22))
for i in range(N):
    xa, xb = ex[i] + 3, ex[i + 1] - 3; pts = [(xa, up[i]), (xb, up[i + 1]), (xb, dn[i + 1]), (xa, dn[i])]; mid = (xa + xb) / 2; t = (mid - mx) / 610
    pane = draw(lambda d, k: d.polygon([(x * k, y * k) for x, y in pts], fill=255)); rimg = draw(lambda d, k: d.line([(x * k, y * k) for x, y in pts + pts[:1]], fill=255, width=2 * k, joint='curve'))
    squash = 1 - 0.35 * abs(t); base = (dn[i] + dn[i + 1]) / 2; q = np.zeros((H, W, 3))
    for size, dim, lift, blur in ((0.50, 1.0, 86, 1.0),):
        flip = i % 2 == 0; x = mid + (mx - mid) * 0.12 + (40 if flip else -40); body, rim2, red2 = (B(warp(v, size * squash, size, x, base - lift, flip), blur) for v in (m, line0, lamp))
        keep = 1 - body[..., None]
        q += (WHITE * (rim2 * 1.5)[..., None] + RED * (red2 * 1.5 + B(red2, 7) * 1.5)[..., None]) * dim
        ring2 = draw(lambda d, k: d.ellipse([(x - 0.455 * W * size * squash) * k, (base - lift - 26 * size - 0.112 * H * size) * k, (x + 0.455 * W * size * squash) * k, (base - lift - 26 * size + 0.112 * H * size) * k], outline=255, width=max(2, int(4 * k * size)))); q += GOLD * ((ring2 * 0.7 + B(ring2, 5) * 0.8) * keep[..., 0] * dim)[..., None]
    # the glass itself: a breath of light falling across it, brighter up the bevel on the side toward the car
    v = np.clip((Y - up[i]) / (hall - up[i]), 0, 1); h2 = np.clip((X - xa) / (xb - xa), 0, 1); band = lambda c, r: np.clip(1 - np.abs(h2 - c + 0.55 * v) / r, 0, 1) ** 0.8
    glass = (0.07 + 0.17 * np.exp(-(v / 0.34) ** 2) + 0.055 * band(0.62, 0.13) + 0.035 * band(0.92, 0.05)) * (0.75 + 0.5 * (h2 if t < 0 else 1 - h2)); tint = col(168, 188, 226)
    img += ((q * 0.6 + tint * (glass * (1 - body))[..., None]) * pane[..., None]) * (1 - 0.25 * abs(t)) + WHITE * ((rimg * 0.62 + B(rimg, 5) * 0.25) * (0.35 + 0.65 * (1 - v)))[..., None]
# the light over the car: a long frame of white hung in the dark, seen from under it
top = [(mx - 395, 34), (mx + 395, 34), (mx + 270, 92), (mx - 270, 92)]
bar = draw(lambda d, k: d.line([(x * k, y * k) for x, y in top + [top[0]]], fill=255, width=7 * k, joint='curve')); pane = draw(lambda d, k: d.polygon([(x * k, y * k) for x, y in top], fill=255))
img += WHITE * (bar * 1.7 + B(bar, 9) * 1.1 + B(bar, 40) * 0.9 + pane * 0.05)[..., None]
# the light coming down through the haze, in a soft wide wedge and two tighter beams
def cone(x, half0, half1, y0): s = np.clip((Y - y0) / (foot - y0), 0, 1); q = half0 + (half1 - half0) * s; return np.exp(-((X - x) / q) ** 4) * (Y > y0) * (1 - 0.72 * s)
haze = 0.55 + 0.9 * noise(5, 3); img += WHITE * ((cone(mx, 300, 520, 60) * 0.11 + cone(mx - 250, 14, 130, 60) * 0.10 + cone(mx + 250, 14, 130, 60) * 0.10) * haze)[..., None]
# the turntable: a black disc, one thin line of champagne light round it
rx, ry, ty = 0.455 * W, 0.112 * H, foot - 0.045 * H
disc = draw(lambda d, k: d.ellipse([(mx - rx) * k, (ty - ry) * k, (mx + rx) * k, (ty + ry) * k], fill=255)); ring = draw(lambda d, k: d.ellipse([(mx - rx) * k, (ty - ry) * k, (mx + rx) * k, (ty + ry) * k], outline=255, width=4 * k))
front = np.clip((Y - ty) / ry * 0.75 + 0.45, 0.12, 1); lip = np.roll(disc, 13, 0) * (1 - disc)
img = img * (1 - 0.35 * disc[..., None]) * (1 - 0.8 * lip[..., None]) + WHITE * (disc * np.exp(-((X - mx) / (0.3 * W)) ** 2 - ((Y - ty) / (0.09 * H)) ** 2) * 0.13)[..., None]
img += GOLD * ((ring * 1.5 + B(ring, 6) * 1.3 + B(ring, 26) * 1.1) * front)[..., None]
# the car: black, the long light laid along every edge that faces up, a colder thread down the sides
thin = np.clip(m - F(I(m).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))), 0, 1); edge = np.clip(fr, 0, 1) ** 1.7 * m
crown = Y[np.argmax(m > 0.5, 0), X.astype(int)]; high = np.clip(1.2 - (Y - crown) / (0.30 * H), 0.07, 1); centre = 0.45 + 0.55 * np.exp(-((X - mx) / (0.3 * W)) ** 2)
car = np.zeros((H, W, 3)) + col(2, 2, 3) + WHITE * ((edge * 0.62 + thin * 1.35) * high * centre)[..., None]
img = img * (1 - m[..., None]) + car * m[..., None]
streak = B(F(I(lamp).resize((W // 12, H)).filter(ImageFilter.GaussianBlur(2)).resize((W, H), Image.BICUBIC)), 1)
img += (RED * (B(lamp, 6) * 1.5 + B(lamp, 24) * 1.3 + streak * 0.3)[..., None] + (RED * 0.4 + 0.6) * (lamp * 1.6)[..., None])
# the floor: polished black, all of it upside down
line = int(foot - 0.028 * H); rows = np.clip(2 * line - np.arange(line, H), 0, H - 1); off = 1 - m[..., None]
mir = np.stack([B(np.concatenate([np.zeros((line, W)), np.clip(img[..., c][rows], 0, 1)]), 3.5) for c in range(3)], -1)
fade = np.clip(1 - (Y - line) / (0.30 * H), 0, 1)[..., None] * (Y >= line)[..., None] * off; img += mir * fade * 0.5
img += RED * (B(np.clip(np.roll(lamp, int(0.13 * H), 0), 0, 1), 34) * 0.9 * (Y > line))[..., None] * off
# a low drift of smoke round the wheels
low = np.clip((noise(6, 6) - 0.4) * 3, 0, 1) * np.exp(-((Y - foot + 6) / (0.055 * H)) ** 2) * np.exp(-((X - mx) / (0.46 * W)) ** 4); img += (WHITE * 0.75 + RED * 0.25) * (low * 0.20)[..., None]
img = 1 - np.exp(-img * 1.5); img *= (1 - 0.6 * np.clip(np.hypot((X - W / 2) / (W * 0.6), (Y - H * 0.52) / (H * 0.75)) - 0.55, 0, 1))[..., None]
img += (rng.random((H, W, 1)) - 0.5) * 0.008
I(img).resize((960, 540), Image.LANCZOS).save(sys.argv[2] if len(sys.argv) > 2 else 'src/ui/menu/art/mystery.webp', quality=88, method=6)
