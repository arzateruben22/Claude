"""Composite the film at 1920x1080 30 fps: sky keyframes (render_sky.mjs, interpolated) + stars + the Sun disk and glare
drawn sharp at full res + the owner's ground plate (graded by the light) + the figure's long shadow + the figure (rim
light per world) + world swaps (a radial wipe from the figure's feet) + HUD + payoff strip. Pipes raw frames to x264.

    python3 -I scripts/composite.py seg <chapter n> [--from s --to s] [--out file.mp4]   # one chapter (segment) file
    python3 -I scripts/composite.py still <T> [<T> ...]                                 # PNG stills to scratch/stills
    python3 -I scripts/composite.py tiles                                                # payoff strip tiles
"""
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402
import hud  # noqa: E402

W, H = film.W, film.H
ART = film.FILM / "art"
CACHE = film.SCRATCH / "cache"
CACHE.mkdir(parents=True, exist_ok=True)
HORIZON_PX = (0.5 - film.HORIZON_Y) * H          # 734.4
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

# Sun look per world: disk colour, glare (core radius in disk radii or px, amplitude), halo, spikes
SUNSTYLE = {
    "earth":   dict(core=(1.0, 0.97, 0.88), glare=(1.5, 0.95), halo=(7.0, 0.35), wide=(0, 0), spikes=0),
    "mercury": dict(core=(1.0, 1.0, 1.0), glare=(1.35, 1.00), halo=(5.0, 0.40), wide=(16.0, 0.07), spikes=0),
    "mars":    dict(core=(0.97, 0.97, 1.0), glare=(1.6, 0.60), halo=(5.0, 0.12), wide=(0, 0), spikes=0),
    "europa":  dict(core=(1.0, 1.0, 1.0), glare=(9.0, 0.90), halo=(60.0, 0.12), wide=(0, 0), spikes=0, px=True),
    "titan":   dict(core=(1.0, 0.86, 0.62), glare=(5.0, 0.22), halo=(0, 0), wide=(0, 0), spikes=0, px=True, disk_a=0.55),
    "uranus":  dict(core=(1.0, 1.0, 1.0), glare=(4.5, 0.95), halo=(36.0, 0.20), wide=(0, 0), spikes=0, px=True),
    "triton":  dict(core=(1.0, 1.0, 1.0), glare=(4.0, 1.00), halo=(70.0, 0.15), wide=(0, 0), spikes=0.30, px=True),
    "pluto":   dict(core=(1.0, 1.0, 1.0), glare=(3.0, 0.90), halo=(36.0, 0.08), wide=(0, 0), spikes=0.16, px=True),
}


# ---------------- assets ----------------
def plate(world):
    """Plate RGBA float32 at 1920x1080, horizon row aligned to the shader horizon. Cached as .npy."""
    p = CACHE / f"plate-{world}.npy"
    if p.exists():
        return np.load(p)
    im = Image.open(ART / film.WORLDS[world]["plate"]).convert("RGBA")
    sw, sh = W, round(im.height * W / im.width)
    im = im.resize((sw, sh), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255.0
    first = np.argmax(a[..., 3] > 0.5, axis=0)
    hr = float(np.median(first))
    off = int(round(HORIZON_PX - 2 - hr))
    out = np.zeros((H, W, 4), np.float32)
    y0, y1 = max(0, off), min(H, off + sh)
    out[y0:y1] = a[y0 - off:y1 - off]
    if off + sh < H:                                   # never happens with these plates; keep ground solid if it did
        out[off + sh:] = out[off + sh - 1]
    out[..., :3] *= out[..., 3:4]                      # premultiply
    np.save(p, out)
    return out


def stars(world):
    p = CACHE / f"stars-{world}.npy"
    if p.exists():
        return np.load(p)
    rng = np.random.default_rng(hash(world) % 2**32 if False else sum(map(ord, world)) * 7919)
    img = np.zeros((H, W, 3), np.float32)
    n = 1100
    xs, ys = rng.uniform(0, W, n), rng.uniform(0, HORIZON_PX - 4, n)
    mag = rng.lognormal(-1.6, 0.75, n).clip(0, 1.6)
    tint = np.stack([0.85 + 0.15 * rng.random(n), 0.88 + 0.1 * rng.random(n), np.ones(n)], 1)
    for x, y, m, t in zip(xs, ys, mag, tint):
        x0, y0 = int(x) - 3, int(y) - 3
        yy, xx = np.mgrid[y0:y0 + 7, x0:x0 + 7]
        g = np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * 0.55 ** 2)) * m
        ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
        img[yy[ok], xx[ok]] += g[ok][:, None] * t
    np.save(p, img)
    return img


class Figure:
    def __init__(self):
        im = Image.open(ART / "figure.png").convert("RGBA")
        a = np.asarray(im, np.float32) / 255.0
        ys, xs = np.where(a[..., 3] > 0.5)
        bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
        s = film.FIG_H * H / (by1 - by0)
        im2 = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        b = np.asarray(im2, np.float32) / 255.0
        self.a = b[..., 3:4]
        lum = b[..., :3].mean(2, keepdims=True)
        self.rim = np.clip(lum / 0.22, 0, 1) ** 0.8          # the warm rim of the owner's figure, as a mask
        self.cx = (bx0 + bx1) / 2 * s
        self.feet = by1 * s
        self.x = film.FIG_X * W - self.cx
        self.y = film.FIG_FEET * H - self.feet
        self.h = (by1 - by0) * s
        self.feet_x, self.feet_y = film.FIG_X * W, film.FIG_FEET * H

    def draw(self, frame, rim_rgb, rim_k, fill_rgb, feet_fade=0.0):
        col = np.asarray(fill_rgb, np.float32) + self.rim * (np.asarray(rim_rgb, np.float32) * rim_k)
        a = self.a
        if feet_fade > 0:
            hh = a.shape[0]
            yy = np.arange(hh, dtype=np.float32)[:, None, None]
            fade = np.clip((self.feet - yy) / (0.16 * self.h), 0, 1)
            a = a * (1 - feet_fade + feet_fade * fade)
        hud.blit(frame, col * a, a, self.x, self.y, 1.0)


FIG = None


def figure():
    global FIG
    if FIG is None:
        FIG = Figure()
    return FIG


# ---------------- sky ----------------
class Sky:
    def __init__(self):
        self.cache = {}

    def key(self, ch, i):
        k = (ch["n"], i)
        if k not in self.cache:
            if len(self.cache) > 8:
                self.cache.pop(next(iter(self.cache)))
            p = film.sky_dir(ch) / f"{i:05d}.png"
            im = Image.open(p).convert("RGB")
            if im.size != (W, H):
                im = im.resize((W, H), Image.BICUBIC)
            self.cache[k] = np.asarray(im, np.float32) / 255.0
        return self.cache[k]

    def get(self, ch, tau):
        x = max(0.0, tau) * film.SKY_FPS
        i = int(math.floor(x))
        nmax = len(film.sky_frames(ch)) - 1
        i = min(i, nmax - 1)
        f = min(x - i, 1.0)
        a = self.key(ch, i)
        if f < 1e-4:
            return a.copy()
        b = self.key(ch, i + 1)
        return a + (b - a) * f


SKY = Sky()


# ---------------- sun ----------------
def trans_np(P, el):
    """Sky shader's trans() for the Sun direction (RGB transmittance)."""
    if not P.get("hasAtm"):
        return np.ones(3)
    Rp, Ha, HR, HM = P["Rp"], P["Ha"], P["HR"], P["HM"]
    ro = np.array([0, Rp + 0.002, 0.0])
    rd = np.array([0, math.sin(el), math.cos(el)])
    b = ro @ rd
    c = ro @ ro - (Rp + Ha) ** 2
    t1 = -b + math.sqrt(b * b - c)
    ds = t1 / 32
    oR = oM = 0.0
    for i in range(32):
        p = ro + rd * (i + 0.5) * ds
        h = np.linalg.norm(p) - Rp
        oR += math.exp(-h / HR) * ds
        oM += math.exp(-h / HM) * ds
    return np.exp(-(np.array(P["bR"]) * oR + (np.array(P["bM"]) + np.array(P["aM"])) * oM))


def ang_map(x0, y0, x1, y1, el, az):
    """Angle between each pixel's view ray (as the shader builds it) and a sky direction."""
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    f = film.F
    ux = (xx + 0.5 - W / 2) / H
    uy = (H / 2 - (yy + 0.5)) / H
    rd = np.stack([ux * f, (uy - film.HORIZON_Y) * f, np.ones_like(ux)], -1)
    rd /= np.linalg.norm(rd, axis=-1, keepdims=True)
    d = np.array([math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az)], np.float32)
    return np.arccos(np.clip(rd @ d, -1, 1))


def sun_layers(ch, tau, plate_a):
    """Returns (disk_rgb premult, disk_a, glare_rgb, box, vis) at full res; box=(x0,y0,x1,y1)."""
    world = ch["world"]
    st = SUNSTYLE.get(world)
    if st is None:
        return None
    w = film.WORLDS[world]
    el, az = film.sun_at(ch, tau)
    sx, sy = film.project(el, az)
    R = film.ang_px(w["sun_rad"])
    if st.get("px"):
        g0, h0, wide0 = st["glare"][0], st["halo"][0], st["wide"][0]
    else:
        g0, h0, wide0 = st["glare"][0] * R, st["halo"][0] * R, st["wide"][0] * R
    ext = max(R * 1.5 + 4, g0 * 14, h0 * 4.5, wide0 * 4.0, 80 if st["spikes"] else 0)
    x0, y0, x1, y1 = int(max(0, sx - ext)), int(max(0, sy - ext)), int(min(W, sx + ext + 1)), int(min(H, sy + ext + 1))
    if x1 <= x0 or y1 <= y0:
        return None
    yy, xx = YY[y0:y1, x0:x1], XX[y0:y1, x0:x1]
    dx, dy = xx + 0.5 - sx, yy + 0.5 - sy
    r = np.sqrt(dx * dx + dy * dy)
    P = dict(film.BASE); P.update(w["P"])
    tr = trans_np(P, max(el, -0.01))
    tcol = tr / max(tr.max(), 1e-6)
    core = np.array(st["core"], np.float32)
    if P.get("hasAtm"):                                # reddened near the horizon, but always brighter than the sky
        core = core * (0.72 + 0.28 * tcol) ** 0.8
    core = np.clip(core, 0, 1).astype(np.float32)
    if R >= 1.6:
        mu = np.sqrt(np.clip(1 - (r / R) ** 2, 0, 1))
        disk_a = np.clip(R + 0.5 - r, 0, 1)
        shade = (1 - 0.45 * (1 - mu))[..., None]
        disk_rgb = core * shade
    else:                                              # point-like Sun: a Gaussian core
        sig = 0.9
        disk_a = np.clip(np.exp(-r * r / (2 * sig * sig)) * 1.25, 0, 1)
        disk_rgb = np.broadcast_to(core, disk_a.shape + (3,)).copy()
    disk_a = disk_a * st.get("disk_a", 1.0)
    occl = np.ones_like(r)
    body = P["body"]
    if body[3] > 0:
        a = ang_map(x0, y0, x1, y1, body[1], body[0])
        occl = np.clip((a - body[2]) / (0.6 * film.F / H) + 0.5, 0, 1)    # ~0.6 px soft edge
    disk_a = disk_a * occl
    wsum = float((np.clip(R + 0.5 - r, 0, 1) if R >= 1.6 else np.exp(-r * r / 1.6)).sum()) + 1e-6
    vis_body = float((occl * (np.clip(R + 0.5 - r, 0, 1) if R >= 1.6 else np.exp(-r * r / 1.6))).sum()) / wsum
    pa = plate_a[y0:y1, x0:x1, 0] if plate_a is not None else 0.0
    vis = float(((1 - pa) * occl * (np.clip(R + 0.5 - r, 0, 1) if R >= 1.6 else np.exp(-r * r / 1.6))).sum()) / wsum
    gcol = np.clip(core * 0.85 + 0.15, 0, 1)
    glare = st["glare"][1] / (1 + (r / g0) ** 2) ** 1.5
    if st["halo"][1] > 0:
        glare = glare + st["halo"][1] * np.exp(-r / h0)
    if st["wide"][1] > 0:
        glare = glare + st["wide"][1] * np.exp(-r / wide0)
    if st["spikes"]:
        sp = (np.exp(-np.abs(dy) / 0.7) * np.exp(-np.abs(dx) / 26) + np.exp(-np.abs(dx) / 0.7) * np.exp(-np.abs(dy) / 26))
        glare = glare + st["spikes"] * sp
    glare_rgb = glare[..., None] * gcol
    return disk_rgb * disk_a[..., None], disk_a[..., None], glare_rgb, (x0, y0, x1, y1), vis, (sx, sy, R, el, vis_body)


# ---------------- shadow ----------------
def shadow_mask(el, sx, soft):
    """Long shadow toward the camera (down and away from the Sun), as an alpha map over the frame region below the feet."""
    fg = figure()
    fx, fyy = fg.feet_x, fg.feet_y
    L = float(np.clip(0.025 / max(el, 0.004) * 600, 200, 1100))      # screen length; leaves the frame bottom at low sun
    shear = float(np.clip((fx - sx) / 800, -1.0, 0.0))           # Sun to the right -> shadow leans left
    y0, y1 = int(fyy - 6), H
    x0, x1 = int(max(0, fx - 520)), int(min(W, fx + 200))
    yy, xx = YY[y0:y1, x0:x1], XX[y0:y1, x0:x1]
    dyy = yy - fyy
    v = dyy / L                                                          # 0 at the feet .. 1 at the head's shadow
    wscale = 1 + 0.9 * np.clip(v, 0, None)
    srcx = (xx - (fx + shear * dyy)) / wscale + fg.cx
    srcy = fg.feet - v * fg.h
    A = fg.a[..., 0]
    hh, ww = A.shape
    ix = np.clip(np.round(srcx).astype(np.int32), 0, ww - 1)
    iy = np.clip(np.round(srcy).astype(np.int32), 0, hh - 1)
    m = A[iy, ix] * ((srcx >= 0) & (srcx < ww) & (srcy >= 0) & (srcy < hh) & (dyy >= -2))
    m = m * np.clip(1 - 0.45 * v, 0.3, 1)                              # fades with distance from the feet
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(img, np.float32)[..., None] / 255.0, (x0, y0, x1, y1)


# ---------------- one world ----------------
def light_level(ch, tau, el, vis):
    w = film.WORLDS[ch["world"]]
    k = ch["world"]
    if k == "venus":
        u = tau / ch["dur"]
        return float(1.0 - 0.62 * np.clip(u, 0, 1) ** 1.3)
    if w["airless"] and k != "pluto":
        return vis
    if k == "pluto":
        return 0.75 * vis + 0.25 * float(np.clip((el + 0.04) / 0.06, 0, 1))
    if k == "uranus":
        return 1.0
    s = float(np.clip((el + 0.09) / 0.14, 0, 1))
    return s * s * (3 - 2 * s)


def world_frame(ch, tau, with_sun=True):
    """Everything of one world except the figure and the HUD. Returns (frame, info)."""
    world = ch["world"]
    w = film.WORLDS[world]
    fr = SKY.get(ch, tau)
    if world == "uranus":                              # methane: pale cyan, not teal-green
        lum = fr @ np.array([0.30, 0.55, 0.15], np.float32)
        fr = fr * 0.35 + lum[..., None] * np.array([0.86, 1.0, 1.05], np.float32) * 0.65
    if world == "earth":                               # golden toward the horizon (the blue overhead stays)
        wv = (np.clip(YY[:, :1] / HORIZON_PX, 0, 1) ** 1.6)[..., None]
        fr *= 1 - wv * np.array([0.0, 0.10, 0.28], np.float32)
    pl = plate(world) if w["plate"] else None
    pa = pl[..., 3:4] if pl is not None else None
    sun = sun_layers(ch, tau, pa) if with_sun else None
    el, az = film.sun_at(ch, tau)
    vis = sun[4] if sun else (1.0 if el > 0 else 0.0)
    L = light_level(ch, tau, el, vis)
    # stars (hidden behind a planet in the sky)
    if w["stars"] > 0:
        sa = w["stars"] * (0.30 + 0.70 * (1 - L))
        st = stars(world)
        body = w["P"].get("body")
        if body and body[3] > 0:
            if not hasattr(world_frame, "_bm"):
                world_frame._bm = {}
            if world not in world_frame._bm:
                world_frame._bm[world] = (ang_map(0, 0, W, H, body[1], body[0]) > body[2] * 1.01).astype(np.float32)[..., None]
            st = st * world_frame._bm[world]
        fr += st * sa
    # Sun disk (under the plate)
    if sun:
        drgb, da, glare, (x0, y0, x1, y1), vis, sinfo = sun
        reg = fr[y0:y1, x0:x1]
        reg[:] = 1 - (1 - np.clip(reg, 0, 1)) * (1 - drgb)        # screen: the disk never darkens the sky
    # plate, graded by the light
    if pl is not None:
        night = np.asarray(w["night"], np.float32)
        gain = w["base_gain"] * (night + (1 - night) * L)
        if world == "earth":
            warm = np.array([1.0, 0.93, 0.84], np.float32)
            k = float(np.clip(1 - (el - 0.0) / 0.06, 0, 1)) * L
            gain = gain * (1 - k + k * warm)
        prgb = pl[..., :3] * gain
        # long shadow toward the camera
        if sun and w["shadow"] > 0 and vis > 0.01:
            soft = 1.2 + (6.0 if world in ("earth", "mercury", "mars") else 1.5)
            m, (sx0, sy0, sx1, sy1) = shadow_mask(max(el, 0.0), sun[5][0], soft)
            op = w["shadow"] * vis * (0.55 + 0.45 * L)
            prgb[sy0:sy1, sx0:sx1] *= (1 - op * m)
        fr *= (1 - pa)
        fr += prgb
    # glare / bloom over everything, scaled by how much of the Sun shows
    if sun:
        drgb, da, glare, (x0, y0, x1, y1), _, _ = sun
        reg = fr[y0:y1, x0:x1]
        g = np.clip(glare * vis, 0, 1)
        reg[:] = 1 - (1 - np.clip(reg, 0, 1)) * (1 - g)
    info = dict(L=L, vis=vis, el=el)
    return fr, info


def rim_for(ch, info):
    w = film.WORLDS[ch["world"]]
    if ch["world"] == "venus":
        k = 0.35 * info["L"]
    elif ch["world"] == "uranus":
        k = 0.85
    else:
        k = 1.05 * max(info["vis"], 0.0) + (0.15 * info["L"] if not w["airless"] else 0.0)
    return np.asarray(w["rim"], np.float32), float(k)


def fill_for(frame):
    top = frame[: int(HORIZON_PX) - 40: 8, ::8].reshape(-1, 3).mean(0)
    return np.clip(0.010 + 0.06 * top, 0, 1)


# ---------------- payoff strip ----------------
TILE, TILE_GAP, TILE_Y = 150, 24, 92
TILE_CROP = 260


def tile_times():
    out = {}
    for c in film.CHAPTERS[1:9]:
        out[c["world"]] = (c, {"mercury": 12, "venus": 20, "europa": 44, "uranus": 24}.get(c["world"], 16))
    out["earth"] = (film.CHAPTERS[9], 10.0)
    return out


def make_tiles():
    for world, (c, tau) in tile_times().items():
        fr, info = world_frame(c, tau)
        el, az = film.sun_at(c, tau)
        sx, sy = film.project(min(el, 0.09), az)
        if world == "venus":
            sx, sy = film.project(0.10, az)
        x0 = int(np.clip(sx - TILE_CROP / 2, 0, W - TILE_CROP))
        y0 = int(np.clip(sy - TILE_CROP / 2, 0, HORIZON_PX - TILE_CROP + 40))
        crop = np.clip(fr[y0:y0 + TILE_CROP, x0:x0 + TILE_CROP], 0, 1)
        im = Image.fromarray((crop * 255).astype(np.uint8)).resize((TILE, TILE), Image.LANCZOS)
        im.save(CACHE / f"tile-{world}.png")
        print("tile", world, x0, y0)


def strip_layout():
    n = len(film.STRIP_ORDER)
    total = n * TILE + (n - 1) * TILE_GAP
    x = (W - total) / 2
    return [(wd, x + i * (TILE + TILE_GAP), TILE_Y) for i, wd in enumerate(film.STRIP_ORDER)]


_TILES = {}


def tile_img(world):
    if world not in _TILES:
        im = np.asarray(Image.open(CACHE / f"tile-{world}.png").convert("RGB"), np.float32) / 255.0
        yy, xx = np.mgrid[0:TILE, 0:TILE].astype(np.float32)
        rr = 16.0
        dx = np.maximum(np.maximum(rr - xx - 0.5, xx + 0.5 - (TILE - rr)), 0)
        dy = np.maximum(np.maximum(rr - yy - 0.5, yy + 0.5 - (TILE - rr)), 0)
        d = np.sqrt(dx * dx + dy * dy)
        a = np.clip(rr - d + 0.5, 0, 1)[..., None]
        ring = (np.clip(rr - d + 0.5, 0, 1) - np.clip(rr - 3.0 - d + 0.5, 0, 1))
        edge = np.clip(np.minimum.reduce([xx + 0.5, yy + 0.5, TILE - xx - 0.5, TILE - yy - 0.5]) , 0, None)
        border = ((edge < 3.0) | (ring > 0)).astype(np.float32)[..., None] * a
        col = np.array([0.31, 0.89, 0.78], np.float32) if world == "earth" else np.array([0.66, 0.69, 0.85], np.float32)
        bw = 1.0 if world == "earth" else 0.45
        im = im * (1 - border * bw) + col * border * bw
        _TILES[world] = (im * a, a)
    return _TILES[world]


def draw_strip(frame, tau, ch, cache):
    s0, s1 = ch["strip"]
    for i, (world, x, y) in enumerate(strip_layout()):
        t0 = s0 + 0.35 * i
        fi = float(np.clip((tau - t0) / 0.7, 0, 1))
        fo = 1 - float(np.clip((tau - s1) / 1.2, 0, 1))
        a = min(fi, fo)
        if a <= 0:
            continue
        e = 1 - (1 - fi) ** 3
        rgb, al = tile_img(world)
        hud.blit(frame, rgb, al, x, y + 14 * (1 - e), a)
        lab = hud.strip_label_html(world)
        lr, la = cache.get(lab)
        hud.blit(frame, lr, la, x + TILE / 2 - la.shape[1] / 2, y + TILE + 6 + 14 * (1 - e), a)


# ---------------- full frame ----------------
GRAIN = None


def grain(i):
    global GRAIN
    if GRAIN is None:
        rng = np.random.default_rng(7)
        GRAIN = [(rng.standard_normal((H, W, 1)).astype(np.float32) * (1.1 / 255)) for _ in range(6)]
    return GRAIN[i % 6]


HUDC = hud.SpriteCache()


def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * x * (x * (6 * x - 15) + 10)


def frame_at(T, idx=0, with_hud=True):
    ch = film.chapter_at(T)
    tau = T - ch["start"]
    fr, info = world_frame(ch, tau)
    rim_rgb, rim_k = rim_for(ch, info)
    fill = fill_for(fr)
    feet_fade = 0.75 if ch["world"] == "uranus" else 0.0
    if ch["n"] > 0 and tau < film.SWAP:
        pc = film.CHAPTERS[ch["n"] - 1]
        old, oinfo = world_frame(pc, pc["dur"] + tau)
        fg = figure()
        e = ease(tau / film.SWAP)
        rmax = 1700.0
        feather = 420.0
        r = -feather + e * (rmax + 2 * feather)
        d = np.sqrt((XX - fg.feet_x) ** 2 + ((YY - fg.feet_y) * 1.15) ** 2)
        m = np.clip((r - d) / feather + 0.5, 0, 1)[..., None]
        m = m * m * (3 - 2 * m)
        fr = old * (1 - m) + fr * m
        orim, ok = rim_for(pc, oinfo)
        rim_rgb = orim * (1 - e) + rim_rgb * e
        rim_k = ok * (1 - e) + rim_k * e
        fill = fill_for(fr)
        ofade = 0.75 if pc["world"] == "uranus" else 0.0
        feet_fade = ofade * (1 - e) + feet_fade * e
    if feet_fade > 0:                                   # Uranus: a little cloud mist at the figure's feet
        fg = figure()
        mist = np.exp(-(((XX - fg.feet_x) / 150) ** 2 + ((YY - fg.feet_y + 10) / 26) ** 2))[..., None] * (feet_fade / 0.75)
        fr = fr * (1 - 0.0 * mist)
    figure().draw(fr, rim_rgb, rim_k, fill, feet_fade)
    if feet_fade > 0:
        mcol = np.array([0.70, 0.86, 0.88], np.float32)
        fr = fr * (1 - 0.55 * mist) + mcol * 0.55 * mist
    if ch.get("strip"):
        draw_strip(fr, tau, ch, HUDC)
    if with_hud:
        hud.draw(fr, T, HUDC)
    if T > film.TOTAL - film.END_FADE:
        fr *= 1 - ease((T - (film.TOTAL - film.END_FADE)) / film.END_FADE)
    fr += grain(idx)
    return np.clip(fr * 255 + 0.5, 0, 255).astype(np.uint8)


def encode(frames_iter, out, n):
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(film.FPS), "-i", "-",
           "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-x264-params", "aq-mode=3:deblock=-1,-1", "-threads", "2",
           "-pix_fmt", "yuv420p", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           "-color_range", "tv", "-movflags", "+faststart", str(out) + ".part.mp4"]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    import time
    t0 = time.time()
    for k, fr in enumerate(frames_iter):
        p.stdin.write(fr.tobytes())
        if k % 150 == 0:
            print(f"{out.name}: {k}/{n} {(time.time() - t0) / max(k, 1):.2f} s/frame", flush=True)
    p.stdin.close()
    if p.wait() != 0:
        raise SystemExit("ffmpeg failed")
    Path(str(out) + ".part.mp4").rename(out)
    print("wrote", out, f"{time.time() - t0:.0f} s")


def seg(n, t_from=None, t_to=None, out=None):
    c = film.CHAPTERS[n]
    a = c["start"] if t_from is None else t_from
    b = c["start"] + c["dur"] if t_to is None else t_to
    i0, i1 = int(round(a * film.FPS)), int(round(b * film.FPS))
    out = out or film.SCRATCH / "seg" / f"seg{n:02d}.mp4"
    encode((frame_at(i / film.FPS, i) for i in range(i0, i1)), out, i1 - i0)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "seg":
        n = int(a[1])
        fr_ = float(a[a.index("--from") + 1]) if "--from" in a else None
        to_ = float(a[a.index("--to") + 1]) if "--to" in a else None
        out = a[a.index("--out") + 1] if "--out" in a else None
        seg(n, fr_, to_, out)
    elif a[0] == "still":
        d = film.SCRATCH / "stills"
        d.mkdir(parents=True, exist_ok=True)
        for x in a[1:]:
            T = float(x)
            Image.fromarray(frame_at(T, int(T * 30))).save(d / f"still-{T:07.2f}.png")
            print("still", T)
    elif a[0] == "tiles":
        make_tiles()
