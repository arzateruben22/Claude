"""Motion pass: camera moves, living-world layers, planet spheres and the flights between worlds.

Camera: per chapter keyframes of zoom (about a focus point), lateral truck (ground parallax: the shift grows with
nearness, sky fixed) and camera height (ground rows compress toward the horizon when low). Slow, eased, no shake.
Living worlds: small procedural layers per world (waves and birds, clouds, haze, dust, plumes, ripples...), all slow
and low-contrast (no flashing). Flights: lift off (tilt up into space), the world shrinks to a sphere, travel with the
Sun changing size, the next sphere grows, descend to the home shot.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import film

W, H = film.W, film.H
HOR = (0.5 - film.HORIZON_Y) * H
CACHE = film.SCRATCH / "cache"
FLIGHT_PRE, FLIGHT_POST = 2.5, 3.5            # a flight spans [boundary - 2.5, boundary + 3.5]
FLIGHT = FLIGHT_PRE + FLIGHT_POST
BASE_Z = 1.04
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def ss(u):
    u = min(max(float(u), 0.0), 1.0)
    return u * u * (3 - 2 * u)


def lerp(a, b, u):
    return a + (b - a) * u


# ---------------- camera ----------------
def cam_keys(ch):
    n, d = ch["n"], ch["dur"]
    sun = lambda tau: film.project(*film.sun_at(ch, tau))           # noqa: E731
    k = {  # tau: (zoom, focus x, focus y); truck and height separately
        0: [(0, 1.08, 760, 640), (9, BASE_Z, 760, 640), (20, 1.06, 900, 560)],
        1: [(3.5, BASE_Z, *sun(17)), (6, BASE_Z, *sun(17)), (28, 1.17, *sun(17)), (44, 1.06, *sun(47)), (58.5, 1.08, *sun(52))],
        2: [(3.5, BASE_Z, 960, 600), (58.5, 1.08, 900, 640)],
        3: [(3.5, BASE_Z, *sun(47)), (36, 1.06, *sun(47)), (56, 1.17, *sun(47)), (58.5, 1.17, *sun(47))],
        4: [(3.5, BASE_Z, 760, 420), (20, 1.07, 760, 420), (38, 1.06, *sun(54)), (57, 1.18, *sun(54))],
        5: [(3.5, BASE_Z, 760, 760), (40, 1.11, 760, 760), (58.5, 1.08, 900, 700)],
        6: [(3.5, BASE_Z, 960, 650), (58.5, 1.09, 1100, 650)],
        7: [(3.5, BASE_Z, 560, 420), (20, 1.11, 560, 420), (40, 1.05, *sun(40)), (58.5, 1.08, *sun(44))],
        8: [(3.5, BASE_Z, 960, 600), (20, 1.05, *sun(30)), (40, 1.13, *sun(30)), (58.5, 1.10, *sun(30))],
        9: [(3.5, 1.10, 900, 600), (14, BASE_Z, 960, 600), (48, 1.06, 960, 640)],
    }[n]
    return k


def camera(ch, tau):
    """dict(z, fx, fy, truck (px at the frame bottom), ratio (ground height ratio))."""
    keys = cam_keys(ch)
    if tau <= keys[0][0]:
        z, fx, fy = keys[0][1:]
    elif tau >= keys[-1][0]:
        z, fx, fy = keys[-1][1:]
    else:
        for a, b in zip(keys[:-1], keys[1:]):
            if a[0] <= tau <= b[0]:
                u = ss((tau - a[0]) / (b[0] - a[0]))
                z, fx, fy = (lerp(a[i], b[i], u) for i in (1, 2, 3))
                break
    n, d = ch["n"], ch["dur"]
    truck = {0: lerp(-34, 0, ss(tau / 9)) + 10 * ss((tau - 9) / 11), 2: lerp(-34, 34, ss(tau / d)), 3: lerp(-20, 20, ss(tau / d)),
             5: lerp(-14, 26, ss(tau / d)), 7: lerp(20, -20, ss(tau / d)), 8: lerp(-30, 30, ss(tau / d)), 9: lerp(-20, 16, ss(tau / d)),
             1: lerp(-14, 14, ss(tau / d)), 4: lerp(-18, 18, ss(tau / d))}.get(n, 0.0)
    ratio = {0: lerp(0.88, 1.0, ss(tau / 9.0)), 5: lerp(0.90, 1.0, ss((tau - 3.0) / 9.0)), 3: lerp(0.93, 1.0, ss((tau - 3.0) / 8.0))}.get(n, 1.0)
    return dict(z=max(z, 1.0), fx=fx, fy=fy, truck=truck, ratio=ratio)


def ground_warp(img, truck, ratio, out_rows=H):
    """Ground parallax: rows below the horizon shift by truck*(nearness) and compress by the camera height ratio.
    img has extra rows below the frame. Rows above the horizon are untouched (far)."""
    out = img[:out_rows].copy()
    if abs(truck) < 0.05 and abs(ratio - 1) < 1e-4:
        return out
    y0 = int(HOR) - 6
    ys = np.arange(y0, out_rows, dtype=np.float32)
    v = np.clip((ys - HOR) / (H - HOR), 0, None)
    ysrc = np.where(ys > HOR, HOR + (ys - HOR) / ratio, ys)
    ysrc = np.clip(ysrc, 0, img.shape[0] - 1.001)
    yi = ysrc.astype(np.int32)
    fy = (ysrc - yi)[:, None, None]
    sh = truck * v
    xs = np.arange(W, dtype=np.float32)[None, :] - sh[:, None]
    xs = np.clip(xs, 0, W - 1.001)
    xi = xs.astype(np.int32)
    fx = (xs - xi)[..., None]
    rows0 = img[yi]
    rows1 = img[np.minimum(yi + 1, img.shape[0] - 1)]
    ridx = np.arange(len(ys))[:, None]
    a = rows0[ridx, xi] * (1 - fx) + rows0[ridx, xi + 1] * fx
    b = rows1[ridx, xi] * (1 - fx) + rows1[ridx, xi + 1] * fx
    out[y0:out_rows] = a * (1 - fy) + b * fy
    return out


def truck_at_y(truck, y):
    return truck * max(0.0, (y - HOR) / (H - HOR))


def apply_zoom(fr, cam):
    """Zoom about the focus point (PIL bilinear on 8-bit; grain is added after)."""
    z = cam["z"]
    if abs(z - 1) < 1e-4:
        return fr
    fx, fy = cam["fx"], cam["fy"]
    im = Image.fromarray((np.clip(fr, 0, 1) * 255 + 0.5).astype(np.uint8))
    a, c = 1 / z, fx - fx / z
    e, f = 1 / z, fy - fy / z
    im = im.transform((W, H), Image.AFFINE, (a, 0, c, 0, e, f), resample=Image.BILINEAR)
    return np.asarray(im, np.float32) / 255.0


# ---------------- noise ----------------
def value_noise(shape, cells, rng):
    gy, gx = cells
    g = rng.random((gy + 1, gx + 1)).astype(np.float32)
    g[:, -1] = g[:, 0]
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((shape[1], shape[0]), Image.BICUBIC)
    return np.asarray(im, np.float32) / 255.0


def fbm(shape, base, octaves, seed):
    rng = np.random.default_rng(seed)
    s = np.zeros(shape, np.float32)
    a, tot = 1.0, 0.0
    for o in range(octaves):
        c = (max(2, int(base[0] * 2 ** o)), max(2, int(base[1] * 2 ** o)))
        s += a * value_noise(shape, c, rng)
        tot += a
        a *= 0.5
    return s / tot


def cached(name, fn):
    p = CACHE / f"{name}.npy"
    if p.exists():
        return np.load(p)
    x = fn()
    np.save(p, x)
    return x


# ---------------- living worlds ----------------
def plate_masks(world, pl):
    """Sea (Earth) / lake (Titan) masks in plate space (rows of pl)."""
    def mk():
        rgb = pl[..., :3] / np.maximum(pl[..., 3:4], 1e-3)
        a = pl[..., 3]
        rows = np.arange(pl.shape[0])[:, None]
        if world == "earth":
            m = ((rgb[..., 2] > rgb[..., 0] * 0.92) & (a > 0.5) & (rows < HOR + 140)).astype(np.float32)
        else:                                          # titan: the smooth dark lake
            lum = rgb.mean(2)
            im = Image.fromarray((lum * 255).astype(np.uint8))
            from PIL import ImageFilter
            mean = np.asarray(im.filter(ImageFilter.BoxBlur(5)), np.float32) / 255
            sq = np.asarray(Image.fromarray((lum ** 2 * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(5)), np.float32) / 255
            var = np.clip(sq - mean ** 2, 0, None)
            m = ((var < 0.0016) & (a > 0.5) & (rows > HOR + 4) & (rows < HOR + 120)).astype(np.float32)
        m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(3)), np.float32) / 255
        return m
    return cached(f"mask-{world}", mk)


def ground_life(world, prgb, pa, tau):
    """Animate the ground plate before parallax: Earth waves + foam, Titan lake ripples, Europa glints."""
    if world == "earth":
        m = plate_masks(world, np.concatenate([prgb, pa], -1))
        ys = np.arange(prgb.shape[0], dtype=np.float32)[:, None]
        depth = 1.0 / np.maximum(ys - HOR + 4, 1)
        rho = depth * 900.0
        wave = np.sin(2 * np.pi * (rho * 0.16 + tau / 5.0) + 0.6 * np.sin(XX[:1] * 0.004 + tau * 0.3))
        prgb *= 1 + (0.07 * wave * m)[..., None]
        # breaking foam: the plate's own bright foam pixels brighten and dim in waves running along the shore
        lum = (prgb / np.maximum(pa, 1e-3)).mean(2)
        foam = cached("earth-foam", lambda: (np.clip((lum - 0.55) * 4, 0, 1) * (ys > HOR + 20) * (ys < HOR + 140)).astype(np.float32))
        run = 0.5 + 0.5 * np.sin(XX[:1] * 0.006 - tau * 0.9 + 1.5 * np.sin(XX[:1] * 0.0013 + tau * 0.2))
        prgb *= 1 + (0.30 * foam * (run - 0.45))[..., None]
    elif world == "titan":
        m = plate_masks(world, np.concatenate([prgb, pa], -1))
        ys = np.arange(prgb.shape[0], dtype=np.float32)[:, None]
        rho = 600.0 / np.maximum(ys - HOR + 3, 1)
        rip = np.sin(rho * 0.5 + tau * 1.1 + 0.8 * np.sin(XX[:1] * 0.01 + tau * 0.4))
        prgb *= 1 + (0.10 * rip * m)[..., None]
    elif world == "europa":
        g = cached("glints", lambda: _glints())
        ker = np.array([[0, .35, 0], [.35, 1, .35], [0, .35, 0]], np.float32)[..., None] * np.array([0.9, 0.95, 1.0], np.float32)
        for (x, y, ph, per) in g:
            a = (0.5 - 0.5 * math.cos(2 * math.pi * tau / per + ph)) ** 3 * 0.6
            if a < 0.02:
                continue
            xi, yi = int(x), int(y)
            prgb[yi - 1:yi + 2, xi - 1:xi + 2] += a * ker
    return prgb


def _glints():
    rng = np.random.default_rng(41)
    n = 70
    ys = HOR + 20 + (H - HOR - 20) * rng.random(n) ** 1.6
    return np.stack([rng.uniform(4, W - 4, n), ys, rng.uniform(0, 6.28, n), rng.uniform(3.5, 7.0, n)], 1)


def _shore_rows(m):
    rows = np.arange(m.shape[0])
    out = np.zeros(W, np.float32)
    for x in range(W):
        c = np.where(m[:, x] > 0.5)[0]
        out[x] = c.max() if len(c) else HOR + 60
    k = np.ones(31) / 31
    return np.convolve(np.pad(out, 15, mode="edge"), k, "valid").astype(np.float32)


_TILES = {}


def fbm_tile(name, shape, base=(4, 16), oct=4, seed=7):
    if name not in _TILES:
        _TILES[name] = cached(f"tile-{name}", lambda: fbm(shape, base, oct, seed))
    return _TILES[name]


def sky_life(world, fr, tau):
    """Sky-plane layers (before the Sun disk and plate)."""
    if world == "venus":
        n = fbm_tile("venus-clouds", (360, 2400), (3, 10), 5, 11)
        off = int(tau * 7) % 2400
        top = int(HOR)
        sl = np.roll(n, -off, axis=1)[:, :W]
        cl = np.asarray(Image.fromarray((sl * 255).astype(np.uint8)).resize((W, top), Image.BILINEAR), np.float32) / 255
        w = (1 - np.arange(top, dtype=np.float32) / top)[:, None] ** 1.4
        fr[:top] *= (1 - 0.30 * w * (cl - 0.35))[..., None]
    elif world == "titan":
        n = fbm_tile("titan-haze", (200, 2400), (2, 12), 4, 12)
        off = int(tau * 5) % 2400
        top = int(HOR)
        sl = np.roll(n, -off, axis=1)[:, :W]
        cl = np.asarray(Image.fromarray((sl * 255).astype(np.uint8)).resize((W, top), Image.BILINEAR), np.float32) / 255
        w = np.exp(-((np.arange(top, dtype=np.float32) - (HOR - 120)) / 160) ** 2)[:, None]
        fr[:top] = fr[:top] * (1 - 0.22 * w[..., None] * cl[..., None]) + np.array([0.85, 0.50, 0.20], np.float32) * (0.16 * w * cl)[..., None]
    elif world == "uranus":
        n = fbm_tile("uranus-streaks", (120, 2400), (2, 6), 4, 13)
        off = int(tau * 10) % 2400
        top = int(HOR) - 40
        sl = np.roll(n, -off, axis=1)[:, :W]
        cl = np.asarray(Image.fromarray((sl * 255).astype(np.uint8)).resize((W, top), Image.BILINEAR), np.float32) / 255
        fr[:top] += (np.clip(cl - 0.5, 0, 1) * 0.10)[..., None] * np.array([0.9, 1.0, 1.0], np.float32)
    elif world == "earth":
        draw_birds(fr, tau)
    elif world == "triton":
        draw_plume(fr, tau)
    elif world == "pluto":
        band = np.exp(-((np.arange(int(HOR) + 4, dtype=np.float32) - (HOR - 6)) / 9) ** 2)[:, None]
        mod = 1 + 0.10 * band * np.sin(XX[0] * 0.0035 + tau * 0.35)[None, :]
        fr[:int(HOR) + 4] *= mod[..., None]
    elif world == "mars":
        draw_devil(fr, tau)
    return fr


BIRDS = [(-120, 250, 0.9, 1.0), (-260, 290, 0.75, 1.3), (-200, 225, 0.8, 0.8), (-900, 330, 0.6, 1.1)]


def draw_birds(fr, tau):
    for i, (x0, y0, sc, ph) in enumerate(BIRDS):
        x = x0 + tau * 55 * sc + i * 40
        if x < -40 or x > W + 40:
            continue
        y = y0 + 8 * math.sin(tau * 0.5 + i)
        flap = math.sin(tau * 6.0 * (1 + 0.1 * i) + ph)
        s = 9 * sc
        pts = [(x - 2 * s, y - flap * s * 0.8), (x - s, y - abs(flap) * s * 0.2 - 2), (x, y), (x + s, y - abs(flap) * s * 0.2 - 2), (x + 2 * s, y - flap * s * 0.8)]
        bx0, by0 = int(x - 3 * s), int(y - 2 * s)
        im = Image.new("L", (int(6 * s) + 2, int(4 * s) + 2), 0)
        ImageDraw.Draw(im).line([(px - bx0, py - by0) for px, py in pts], fill=255, width=max(2, int(1.6 * sc + 0.5)), joint="curve")
        a = np.asarray(im, np.float32)[..., None] / 255 * 0.75
        _over(fr, a, np.array([0.08, 0.06, 0.06], np.float32), bx0, by0)


def _over(fr, a, col, x0, y0):
    h, w = a.shape[:2]
    X0, Y0 = max(x0, 0), max(y0, 0)
    X1, Y1 = min(x0 + w, W), min(y0 + h, H)
    if X1 <= X0 or Y1 <= Y0:
        return
    aa = a[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
    fr[Y0:Y1, X0:X1] = fr[Y0:Y1, X0:X1] * (1 - aa) + col * aa


def draw_plume(fr, tau):
    """Triton: a thin dark nitrogen plume rising from the horizon, its top trailing off in the thin wind."""
    x0, y0, top = 1560.0, HOR - 2, HOR - 190
    hh = int(y0 - top) + 30
    n = fbm_tile("plume", (256, 256), (6, 6), 4, 21)
    ys = np.arange(hh, dtype=np.float32)[:, None]
    u = ys / hh                                         # 0 top .. 1 bottom
    xs = np.arange(-260, 60, dtype=np.float32)[None, :]
    trail = np.clip((0.25 - u) / 0.25, 0, 1)           # top quarter drifts left
    cx = -trail ** 1.5 * 200
    width = 5 + 10 * (1 - u) + 30 * trail
    nn = n[((ys * 0.8 + tau * 6) % 256).astype(int), ((xs + 300) % 256).astype(int)]
    a = np.exp(-((xs - cx) / width) ** 2) * (0.55 + 0.45 * nn) * np.clip(u * 6, 0, 1) * (1 - 0.5 * trail) * 0.42
    _over(fr, a[..., None], np.array([0.05, 0.05, 0.06], np.float32), int(x0 - 260), int(top - 30))


def draw_devil(fr, tau):
    """Mars: a dust devil far off near the horizon, slowly wandering."""
    x0 = 1540 + 60 * math.sin(tau * 0.05) + tau * 1.5
    base = HOR + 6
    hgt = 170
    hh = hgt + 10
    ys = np.arange(hh, dtype=np.float32)[:, None]
    u = np.clip(1 - ys / hgt, 0, 1)                     # 0 ground .. 1 top
    xs = np.arange(-70, 70, dtype=np.float32)[None, :]
    cx = 8 * np.sin(u * 7 + tau * 1.3) * u
    width = 5 + 24 * u ** 1.3
    n = fbm_tile("devil", (256, 256), (8, 8), 3, 23)
    nn = n[((ys * 2 + tau * 40) % 256).astype(int), ((xs + 128 + tau * 25) % 256).astype(int)]
    a = np.exp(-((xs - cx) / width) ** 2) * (0.5 + 0.5 * nn) * np.clip(u * 5, 0, 1) * np.clip((1 - u) * 3, 0, 1) * 0.30
    a = a * (u > 0)
    _over(fr, a[..., None], np.array([0.62, 0.42, 0.28], np.float32), int(x0 - 70), int(base - hgt))


class Particles:
    def __init__(self, n, seed):
        rng = np.random.default_rng(seed)
        self.x, self.y, self.z = rng.random(n), rng.random(n), rng.random(n)
        self.ph = rng.random(n) * 6.28


PARTS = {"mars": Particles(260, 5), "titan": Particles(160, 6), "europa": Particles(60, 7)}


def particles(world, fr, tau, light, hand=None):
    if world == "mars":
        p = PARTS["mars"]
        near = 0.3 + 0.7 * p.z
        x = (p.x * (W + 200) + tau * 90 * near) % (W + 200) - 100
        y = HOR - 80 + p.y * (H - HOR + 80) + 6 * np.sin(tau * 1.5 + p.ph)
        _splats(fr, x, y, 0.6 + 1.4 * near, 0.10 + 0.22 * near, np.array([0.80, 0.58, 0.42], np.float32) * (0.4 + 0.6 * light), streak=(10 * near, 0))
        if hand is not None:                         # dust falling from the glove
            hx, hy, k = hand
            if k > 0.01:
                rng = np.random.default_rng(int(tau * 30))
                m = 18
                t = rng.random(m)
                xs = hx + rng.normal(0, 3, m) + t * 22
                ys = hy + t * 90 + rng.normal(0, 2, m)
                _splats(fr, xs, ys, np.full(m, 1.0), np.full(m, 0.5 * k) * (1 - t), np.array([0.75, 0.55, 0.40], np.float32) * (0.5 + 0.5 * light))
    elif world == "titan":
        p = PARTS["titan"]
        near = 0.3 + 0.7 * p.z
        y = (p.y * (H + 100) + tau * 60 * near) % (H + 100) - 50
        x = p.x * W + 0.25 * y
        _splats(fr, x, y, 0.7 * near + 0.4, 0.06 + 0.10 * near, np.array([0.95, 0.72, 0.45], np.float32), streak=(3 * near, 18 * near))
    elif world == "europa":
        p = PARTS["europa"]
        x = (p.x * W + tau * 6 * (p.z - 0.5)) % W
        y = 160 + p.y * (H - 300) + 10 * np.sin(tau * 0.2 + p.ph)
        tw = (0.5 - 0.5 * np.cos(tau * (0.8 + p.z) + p.ph)) ** 4
        _splats(fr, x, y, np.full(len(x), 0.9), 0.35 * tw * (0.3 + 0.7 * light), np.array([0.85, 0.92, 1.0], np.float32))


def _splats(fr, xs, ys, sizes, alphas, col, streak=(0, 0)):
    xs = np.asarray(xs, np.float32)
    sizes = np.broadcast_to(np.asarray(sizes, np.float32), xs.shape)
    alphas = np.broadcast_to(np.asarray(alphas, np.float32), xs.shape)
    svx = np.broadcast_to(np.asarray(streak[0], np.float32), xs.shape)
    svy = np.broadcast_to(np.asarray(streak[1], np.float32), xs.shape)
    for x, y, s, a, vx, vy in zip(xs, ys, sizes, alphas, svx, svy):
        if a < 0.01 or x < -20 or x > W + 20 or y < -20 or y > H + 20:
            continue
        L = int(max(abs(vx), abs(vy))) + int(3 * s) + 2
        x0, y0 = int(x) - L, int(y) - L
        yy, xx = np.mgrid[y0:y0 + 2 * L + 1, x0:x0 + 2 * L + 1].astype(np.float32)
        dx, dy = xx - x, yy - y
        l2 = vx * vx + vy * vy
        if l2 > 0.01:
            t = np.clip((dx * -vx + dy * -vy) / l2, 0, 1)
            dx, dy = dx + t * vx, dy + t * vy
        g = np.exp(-(dx * dx + dy * dy) / (2 * s * s)) * a
        _add(fr, g[..., None] * col, x0, y0)


def _add(fr, v, x0, y0):
    h, w = v.shape[:2]
    X0, Y0, X1, Y1 = max(x0, 0), max(y0, 0), min(x0 + w, W), min(y0 + h, H)
    if X1 > X0 and Y1 > Y0:
        fr[Y0:Y1, X0:X1] += v[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]


def heat_haze(fr, tau, amp=1.2):
    """Venus: shimmering rows near the horizon (thick, hot air)."""
    y0, y1 = int(HOR) - 30, int(HOR) + 70
    rows = np.arange(y0, y1)
    env = np.exp(-((rows - HOR - 10) / 35.0) ** 2)
    sh = amp * env * np.sin(rows * 0.45 + tau * 2.6) * np.sin(rows * 0.13 - tau * 1.1)
    xs = np.arange(W, dtype=np.float32)[None, :] - sh[:, None]
    xs = np.clip(xs, 0, W - 1.001)
    xi = xs.astype(np.int32)
    f = (xs - xi)[..., None]
    reg = fr[y0:y1]
    ri = np.arange(len(rows))[:, None]
    fr[y0:y1] = reg[ri, xi] * (1 - f) + reg[ri, xi + 1] * f


# ---------------- planets for the flights ----------------
TEX_W, TEX_H = 1024, 512


def planet_tex(world):
    def mk():
        rng = np.random.default_rng(sum(map(ord, world)))
        lat = (np.arange(TEX_H, dtype=np.float32)[:, None] / TEX_H - 0.5) * np.pi
        lon = (np.arange(TEX_W, dtype=np.float32)[None, :] / TEX_W) * 2 * np.pi
        n1 = fbm((TEX_H, TEX_W), (4, 8), 6, rng.integers(1e6))
        n2 = fbm((TEX_H, TEX_W), (8, 16), 5, rng.integers(1e6))
        c = lambda *v: np.array(v, np.float32)                       # noqa: E731
        if world == "earth":
            land = np.clip((n1 - 0.52) * 12, 0, 1)
            t = c(0.05, 0.16, 0.38) * (1 - land[..., None]) + (c(0.25, 0.34, 0.16) * (1 - n2[..., None]) + c(0.55, 0.45, 0.30) * n2[..., None]) * land[..., None]
            ice = np.clip((np.abs(lat) - 1.25) * 6, 0, 1)
            t = t * (1 - ice[..., None]) + c(0.92, 0.94, 0.97) * ice[..., None]
            cl = np.clip((fbm((TEX_H, TEX_W), (6, 14), 5, 99) - 0.5) * 3, 0, 1)
            t = t * (1 - 0.85 * cl[..., None]) + c(0.95, 0.96, 0.98) * 0.85 * cl[..., None]
        elif world == "mercury":
            t = (c(0.42, 0.41, 0.40) + 0.18 * (n2[..., None] - 0.5)) * np.ones((TEX_H, TEX_W, 1), np.float32)
            for _ in range(260):
                cy, cx, r = rng.uniform(0.1, 0.9) * TEX_H, rng.uniform(0, TEX_W), rng.lognormal(1.6, 0.6)
                yy, xx = np.ogrid[int(cy - 2 * r):int(cy + 2 * r) + 1, int(cx - 2 * r):int(cx + 2 * r) + 1]
                d = np.sqrt((yy - cy) ** 2 + ((xx - cx) * np.cos(lat[np.clip(int(cy), 0, TEX_H - 1), 0])) ** 2) / r
                shade = np.where(d < 1, -0.10 * (1 - d ** 2), 0.07 * np.exp(-((d - 1.05) / 0.12) ** 2))
                ys = np.clip(yy, 0, TEX_H - 1)
                t[ys, xx % TEX_W] += shade[..., None]
        elif world == "venus":
            sw = fbm((TEX_H, TEX_W), (3, 4), 4, 5)
            b = np.sin(lat * 9 + sw * 6 + lon * 0.5)
            t = c(0.90, 0.80, 0.58) + (0.06 * b + 0.08 * (n1 - 0.5))[..., None] * c(1, 0.9, 0.6)
        elif world == "mars":
            t = c(0.70, 0.36, 0.20) * (0.8 + 0.4 * n1[..., None]) - c(0.25, 0.14, 0.08) * np.clip((n2[..., None] - 0.55) * 3, 0, 1)
            ice = np.clip((np.abs(lat) - 1.30) * 8, 0, 1)
            t = t * (1 - ice[..., None]) + c(0.95, 0.93, 0.92) * ice[..., None]
        elif world == "europa":
            t = c(0.88, 0.85, 0.80) * (0.9 + 0.2 * n1[..., None])
            for _ in range(70):
                a, ph, fq = rng.uniform(0.2, 0.9), rng.uniform(0, 6.28), rng.integers(1, 4)
                yl = lat[:, 0][:, None]
                curve = a * np.sin(lon * fq + ph) * 0.5 + rng.uniform(-0.6, 0.6)
                dd = np.abs(yl - curve)
                t -= (np.exp(-(dd / 0.008) ** 2) * rng.uniform(0.15, 0.35))[..., None] * c(0.2, 0.55, 0.7)
        elif world == "titan":
            t = c(0.80, 0.52, 0.20) * (0.92 + 0.08 * np.sin(lat * 5)[..., None] + 0.06 * (n1[..., None] - 0.5))
        elif world == "uranus":
            t = c(0.62, 0.86, 0.90) * (0.95 + 0.04 * np.sin(lat * 14)[..., None] + 0.03 * (n1[..., None] - 0.5))
        elif world == "triton":
            t = c(0.86, 0.80, 0.78) * (0.85 + 0.25 * n1[..., None]) - c(0.15, 0.2, 0.2) * np.clip((n2[..., None] - 0.6) * 3, 0, 1)
        elif world == "neptune":
            t = c(0.20, 0.38, 0.85) * (0.9 + 0.08 * np.sin(lat * 11 + n1 * 3)[..., None]) + c(0.1, 0.1, 0.1) * (n2[..., None] - 0.5)
            yy, xx = np.ogrid[0:TEX_H, 0:TEX_W]
            spot = np.exp(-(((yy - TEX_H * 0.62) / 14) ** 2 + ((xx - 300) / 36) ** 2))
            t -= spot[..., None] * c(0.12, 0.2, 0.4)
        elif world == "jupiter":
            b = np.sin(lat * 22 + 1.5 * np.sin(lon * 3 + n1 * 6) * 0.3 + n1 * 2)
            t = c(0.85, 0.74, 0.58) + (0.12 * b)[..., None] * c(1, 0.8, 0.6) + 0.05 * (n2[..., None] - 0.5)
            yy, xx = np.ogrid[0:TEX_H, 0:TEX_W]
            spot = np.exp(-(((yy - TEX_H * 0.62) / 16) ** 2 + ((xx - 600) / 34) ** 2))
            t = t * (1 - spot[..., None] * 0.6) + c(0.75, 0.38, 0.25) * spot[..., None] * 0.6
        elif world == "pluto":
            t = c(0.72, 0.58, 0.45) * (0.8 + 0.3 * n1[..., None]) - c(0.3, 0.25, 0.2) * np.clip((n2[..., None] - 0.6) * 2, 0, 1)
            # the heart (Tombaugh Regio): two lobes and a point, facing lon ~ pi
            yy = (np.arange(TEX_H)[:, None] / TEX_H - 0.5) * 2
            xx = (np.arange(TEX_W)[None, :] / TEX_W - 0.5) * 4
            X, Y = xx / 0.55, -(yy - 0.02) / 0.55
            heart = ((X ** 2 + Y ** 2 - 1) ** 3 - X ** 2 * Y ** 3) < 0
            t = t * (1 - heart[..., None] * 0.85) + c(0.95, 0.92, 0.86) * heart[..., None] * 0.85
        return np.clip(t, 0, 1).astype(np.float32)
    return cached(f"ptex-{world}", mk)


ATMO = {"earth": ((0.35, 0.6, 1.0), 0.05, 0.8), "venus": ((1.0, 0.92, 0.7), 0.04, 0.6), "mars": ((0.95, 0.6, 0.45), 0.025, 0.35),
        "titan": ((0.95, 0.6, 0.25), 0.09, 1.0), "uranus": ((0.7, 0.92, 0.95), 0.05, 0.6), "neptune": ((0.4, 0.6, 1.0), 0.05, 0.6),
        "pluto": ((0.4, 0.6, 1.0), 0.03, 0.35), "jupiter": ((0.9, 0.85, 0.75), 0.02, 0.3)}
LIGHT = np.array([0.55, 0.42, 0.72], np.float32)
LIGHT /= np.linalg.norm(LIGHT)


def draw_sphere(fr, world, cx, cy, D, spin=0.0, alpha=1.0, light=LIGHT):
    if D < 1 or alpha <= 0.003:
        return
    R = D / 2
    atm = ATMO.get(world)
    ext = R * (1 + (atm[1] * 6.0 if atm else 0.01)) + 2
    x0, x1 = int(max(0, cx - ext)), int(min(W, cx + ext + 1))
    y0, y1 = int(max(0, cy - ext)), int(min(H, cy + ext + 1))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    nx, ny = (xx + 0.5 - cx) / R, -(yy + 0.5 - cy) / R
    r2 = nx * nx + ny * ny
    inside = r2 < 1
    nz = np.sqrt(np.clip(1 - r2, 0, 1))
    tex = planet_tex(world)
    lon = (np.arctan2(nx, nz) + spin) % (2 * np.pi)
    lat = np.arcsin(np.clip(ny, -1, 1))
    ti = np.clip(((0.5 - lat / np.pi) * TEX_H).astype(np.int32), 0, TEX_H - 1)
    tj = (lon / (2 * np.pi) * TEX_W).astype(np.int32) % TEX_W
    col = tex[ti, tj]
    ndl = nx * light[0] + ny * light[1] + nz * light[2]
    lam = np.clip(ndl * 1.1 + 0.05, 0, 1) ** 0.9
    shade = (0.025 + lam)[..., None]
    out = col * shade
    edge = np.clip((1 - np.sqrt(r2)) * R + 0.5, 0, 1)
    a = edge * inside
    if atm:
        ac, th, k = atm
        ac = np.array(ac, np.float32)
        lit = np.clip(ndl + 0.35, 0, 1)
        limb = (1 - nz) ** 2.5 * k
        out = out + (limb * lit)[..., None] * ac
        rr = np.sqrt(r2)
        halo = np.exp(-np.clip(rr - 1, 0, None) / th) * (rr >= 1) * k * 0.9
        nlx, nly = nx / np.maximum(rr, 1e-3), ny / np.maximum(rr, 1e-3)
        hl = np.clip(nlx * light[0] + nly * light[1] + 0.35, 0, 1)
        hal = (halo * hl)[..., None] * ac
        reg = fr[y0:y1, x0:x1]
        reg[:] = 1 - (1 - np.clip(reg, 0, 1)) * (1 - np.clip(hal * alpha, 0, 1))
    reg = fr[y0:y1, x0:x1]
    aa = (a * alpha)[..., None]
    reg[:] = reg * (1 - aa) + np.clip(out, 0, 1.2) * aa


SPHERE = {"earth": "earth", "mercury": "mercury", "venus": "venus", "mars": "mars", "europa": "europa", "titan": "titan",
          "uranus": "uranus", "triton": "triton", "pluto": "pluto"}
PARENT = {"europa": ("jupiter", 2.4, (-1.0, -0.55)), "triton": ("neptune", 3.0, (-0.6, -0.3))}   # parent world, size x, offset (in D)


def draw_world_sphere(fr, world, cx, cy, D, spin, alpha):
    if world in PARENT:
        pw, k, (ox, oy) = PARENT[world]
        draw_sphere(fr, pw, cx + ox * D * 1.6, cy + oy * D * 1.6, D * k, spin * 0.5, alpha)
    draw_sphere(fr, SPHERE[world], cx, cy, D, spin, alpha)


def space_bg(tau_travel):
    st = cached("stars-space", _space_stars)
    off = int(tau_travel) % W
    return np.roll(st, -off, axis=1).copy()


def _space_stars():
    rng = np.random.default_rng(77)
    img = np.zeros((H, W, 3), np.float32)
    n = 1600
    xs, ys = rng.uniform(0, W, n), rng.uniform(0, H, n)
    mag = rng.lognormal(-1.4, 0.8, n).clip(0, 1.4)
    for x, y, m in zip(xs, ys, mag):
        x0, y0 = int(x) - 3, int(y) - 3
        yy, xx = np.mgrid[y0:y0 + 7, x0:x0 + 7]
        g = np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * 0.6 ** 2)) * m
        img[yy % H, xx % W] += g[..., None] * np.array([0.9, 0.93, 1.0])
    return img


def sun_flight(fr, x, y, r, alpha=1.0):
    """The Sun in space: a white disk with glare (size in px)."""
    ext = int(max(260, r * 30))
    x0, y0 = int(x) - ext, int(y) - ext
    yy, xx = np.mgrid[y0:y0 + 2 * ext, x0:x0 + 2 * ext].astype(np.float32)
    d = np.sqrt((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2)
    disk = np.clip(r + 0.5 - d, 0, 1) if r >= 1.5 else np.clip(np.exp(-d * d / 1.6) * 1.3, 0, 1)
    g = 0.9 / (1 + (d / max(r * 1.4, 3.5)) ** 2) ** 1.5 + 0.18 * np.exp(-d / max(r * 5, 25))
    g = g * np.clip(1 - (d / ext) ** 2, 0, 1) ** 2
    v = np.clip(np.maximum(disk, g), 0, 1)[..., None] * np.array([1.0, 0.98, 0.94], np.float32) * alpha
    X0, Y0, X1, Y1 = max(x0, 0), max(y0, 0), min(x0 + 2 * ext, W), min(y0 + 2 * ext, H)
    if X1 > X0 and Y1 > Y0:
        reg = fr[Y0:Y1, X0:X1]
        vv = v[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
        reg[:] = 1 - (1 - np.clip(reg, 0, 1)) * (1 - vv)


def sun_px(world):
    return max(1.4, 22.0 * film.WORLDS[world]["width"] ** 0.85)


def place_world(dst, img, dy, scale):
    """Draw a home-shot image moved down by dy and scaled about the bottom centre, with its sky fading into space above."""
    if dy >= H - 2:
        return
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    cx, cy = W / 2, H
    # out = c + (in - c) * scale + (0, dy)  ->  in = c + (out - c - (0,dy)) / scale
    a = 1 / scale
    tr = (a, 0, cx - cx * a, 0, a, cy - (cy + dy) * a)
    imw = np.asarray(im.transform((W, H), Image.AFFINE, tr, resample=Image.BILINEAR), np.float32) / 255
    top = cy + (0 - cy) * scale + dy                    # where the image's top edge lands
    yy = np.arange(H, dtype=np.float32)[:, None]
    fl = 260.0 * min(1.0, dy / 300.0)                    # no fade once the image is home (no pop at the cut)
    m = np.clip((yy - top) / max(fl, 1.0), 0, 1) ** 1.5 if fl > 1 else (yy >= top).astype(np.float32)
    out = dst
    return out * (1 - m[..., None]) + imw * m[..., None]
