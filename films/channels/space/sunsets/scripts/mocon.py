"""Motion-control EXAMPLE: one signature camera move, identical on Earth and Mars, true 3D.

    python3 -I scripts/mocon.py sky <world>          # sky jobs for the move (then node scripts/render_sky.mjs ...)
    python3 -I scripts/mocon.py render <world>       # <scratch>/mocon/<world>.mp4  (10 s, 1920x1080 30 fps)
    python3 -I scripts/mocon.py still <world> <t>... # PNG stills
    python3 -I scripts/mocon.py log                  # camera path log: speed / acceleration per frame (smoothness check)
    python3 -I scripts/mocon.py audio                # 25 s pads + ASMR for the example
    python3 -I scripts/mocon.py assemble             # Earth move | Mars move | 5 s synced split, + 720p + contact sheet

Camera approach follows the studio's "Made with Claude" film (src/main.js): keyed camera (position, look target, fov,
focus target, aperture), sub-frame accumulation over a 180-degree shutter for motion blur (sub-frame count adapts to
on-screen motion, <= ~4 px between sub-frames, temporal max so the blur never dips), depth of field after accumulation
from the centre-time depth with CoC = k * |1 - focus/z|. Here the keys are joined by a C1 Hermite spline with time-based
(Catmull-Rom) tangents, so the camera never stops between keys.

World: the home camera of the film is reconstructed (FOV 0.35 rad, horizon 68% down, figure 1.8 m = 324 px at its
mark) => the mark is 30.2 m from a 0.72 m-high lens. The owner's plate is projected onto the ground plane from that
lens; the new camera sees the ground through it (real parallax: near ground fast, horizon still). Plate content above
the horizon (buttes, sea line) is mapped by direction. The sky is the film's shader rendered from the moving camera.
The astronaut is rig.py's 3D skeleton rendered through the same camera; its shadow is the skeleton projected onto the
ground along the Sun direction.
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402
import composite as CP  # noqa: E402
import motion  # noqa: E402
import rig  # noqa: E402

W, H, FPS = film.W, film.H, film.FPS
OUT = film.SCRATCH / "mocon"
OUT.mkdir(parents=True, exist_ok=True)
HOR = (0.5 - film.HORIZON_Y) * H
F_H = H / film.F                                   # home lens focal length in px
ZF = F_H / rig.S0                                  # the mark: 30.2 m
H0 = (rig.FEET0 - HOR) * ZF / F_H                  # home lens height: 0.72 m
DUR = 10.0
SKY_W, SKY_H = 960, 540
WORLD_CH = {"earth": (9, 13.0), "mars": (3, 26.6)}     # chapter + tau with the Sun ~2 deg up (same Sun for both)
SUN_EL, SUN_AZ = 0.035, 0.040

# ---------- the move: keys relative to the figure's feet (x right, y up, z away from the home lens) ----------
# t, position, look target, horizontal fov (deg), focus target ('far' | 'helmet' | 'figure'), aperture (CoC scale px)
KEYS = [
    (-2.0, (3.0, 0.32, -12.5), (0.8, 0.9, 40.0), 44, "far", 6),
    (0.0, (2.2, 0.34, -8.8), (0.6, 1.0, 30.0), 42, "far", 8),
    (3.3, (0.80, 1.30, -1.95), (-0.5, 2.4, 6.0), 38, "helmet", 20),
    (6.2, (-1.20, 1.05, -2.60), (0.9, 1.5, 12.0), 40, "far", 18),
    (10.0, (-2.2, 1.45, -12.4), (1.0, 1.75, 30.0), 46, "figure", 5),
    (12.0, (-2.6, 1.6, -15.5), (1.2, 1.85, 30.0), 47, "figure", 4),
]


def hermite(ts, vals, t):
    """C1 cubic Hermite through keys with Catmull-Rom tangents (non-uniform, time-based): no stops at keys."""
    ts = np.asarray(ts, float)
    V = np.asarray(vals, float)
    i = int(np.clip(np.searchsorted(ts, t, side="right") - 1, 0, len(ts) - 2))
    def tan(k):
        a, b = max(k - 1, 0), min(k + 1, len(ts) - 1)
        return (V[b] - V[a]) / (ts[b] - ts[a])
    h = ts[i + 1] - ts[i]
    s = (t - ts[i]) / h
    h00, h10, h01, h11 = 2 * s**3 - 3 * s**2 + 1, s**3 - 2 * s**2 + s, -2 * s**3 + 3 * s**2, s**3 - s**2
    return h00 * V[i] + h10 * h * tan(i) + h01 * V[i + 1] + h11 * h * tan(i + 1)


def ss(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


FIG = np.array([0.0, 0.0, ZF])
HELMET = FIG + np.array([0.0, 1.62, 0.0])


def focus_dist(kind, pos):
    if kind == "far":
        return 400.0
    if kind == "helmet":
        return float(np.linalg.norm(HELMET - pos)) - 0.15
    return float(np.linalg.norm(FIG + np.array([0, 1.0, 0]) - pos))


def cam_at(t):
    ts = [k[0] for k in KEYS]
    pos = FIG + hermite(ts, [k[1] for k in KEYS], t)
    look = FIG + hermite(ts, [k[2] for k in KEYS], t)
    fov = float(hermite(ts, [k[3] for k in KEYS], t))
    ap = float(hermite(ts, [k[5] for k in KEYS], t))
    # focus: log-distance eased between the keys' targets (a rack, not a snap)
    i = int(np.clip(np.searchsorted(ts, t, side="right") - 1, 0, len(ts) - 2))
    e = ss((t - ts[i]) / (ts[i + 1] - ts[i]))
    fa, fb = focus_dist(KEYS[i][4], pos), focus_dist(KEYS[i + 1][4], pos)
    fd = math.exp(math.log(fa) * (1 - e) + math.log(fb) * e)
    d = look - pos
    yaw = math.atan2(d[0], d[2])
    pitch = math.atan2(d[1], math.hypot(d[0], d[2]))
    return dict(pos=pos, yaw=yaw, pitch=pitch, fov=math.radians(fov), fd=fd, ap=ap)


def basis(c):
    y, p = c["yaw"], c["pitch"]
    fwd = np.array([math.cos(p) * math.sin(y), math.sin(p), math.cos(p) * math.cos(y)])
    right = np.array([math.cos(y), 0.0, -math.sin(y)])
    up = np.array([-math.sin(p) * math.sin(y), math.cos(p), -math.sin(p) * math.cos(y)])
    fpx = (W / 2) / math.tan(c["fov"] / 2)
    return fwd, right, up, fpx


def proj(c, P):
    fwd, right, up, fpx = basis(c)
    v = np.asarray(P, float) - c["pos"]
    z = v @ fwd
    return np.array([W / 2 + (v @ right) / z * fpx, H / 2 - (v @ up) / z * fpx]), z


SUN = np.array([math.cos(SUN_EL) * math.sin(SUN_AZ), math.sin(SUN_EL), math.cos(SUN_EL) * math.cos(SUN_AZ)])


# ---------- sky ----------
def sky_jobs(world):
    n, tau = WORLD_CH[world]
    ch = film.CHAPTERS[n]
    fr = []
    for i in range(int(DUR * FPS) + 2):
        t = (i - 0.5) / FPS                       # frame edges: sub-frames blend the two around them
        c = cam_at(t)
        P = film.sky_params(ch, tau)
        P.update(sunEl=SUN_EL, sunAz=SUN_AZ, camMode=1, camYaw=c["yaw"], camPitch=c["pitch"], fov=c["fov"], horizonY=0.0, tm=tau + t)
        fr.append(dict(out=str(OUT / "sky" / world / f"{i:05d}.png"), P=P))
    p = OUT / f"skyjobs-{world}.json"
    p.write_text(json.dumps(dict(W=SKY_W, H=SKY_H, frames=fr)))
    print(p, len(fr))


_SKY = {}


def sky_img(world, i):
    k = (world, i)
    if k not in _SKY:
        if len(_SKY) > 6:
            _SKY.pop(next(iter(_SKY)))
        im = Image.open(OUT / "sky" / world / f"{i:05d}.png").convert("RGB").resize((W, H), Image.BICUBIC)
        a = np.asarray(im, np.float32) / 255.0
        if world == "earth":
            a = a * (1 - (np.clip(np.arange(H, dtype=np.float32)[:, None] / H, 0, 1) ** 2)[..., None] * np.array([0, 0.06, 0.16], np.float32))
        _SKY[k] = a
    return _SKY[k]


def sky_at(world, t):
    x = t * FPS + 0.5
    i = int(math.floor(x))
    f = x - i
    a = sky_img(world, i)
    return a if f < 1e-3 else a * (1 - f) + sky_img(world, i + 1) * f


# ---------- ground plate projected onto the ground plane ----------
_PL = {}


def plate_for(world, t):
    pl = CP.plate(world)
    if world == "earth":
        prgb = motion.ground_life(world, pl[..., :3].copy(), pl[..., 3:4], 13.0 + t)
        return np.concatenate([prgb, pl[..., 3:4]], -1)
    return pl


def ground_layer(world, c, t, rays):
    pl = plate_for(world, t)
    PH, PW = pl.shape[:2]
    fwd, right, up, fpx = basis(c)
    d = rays @ np.stack([right, up, fwd]).astype(np.float32)          # (H, W, 3) world directions
    pos = c["pos"]
    dy = d[..., 1]
    ground = dy < -1e-4
    t_hit = np.where(ground, pos[1] / np.maximum(-dy, 1e-6), 1e5).astype(np.float32)
    X = pos[0] + d[..., 0] * t_hit
    Z = pos[2] + d[..., 2] * t_hit
    far = ~ground | (t_hit > 3000) | (Z < 2.0)
    with np.errstate(divide="ignore", invalid="ignore"):
        uh = np.where(far, W / 2 + d[..., 0] / np.maximum(d[..., 2], 1e-3) * F_H, W / 2 + X / Z * F_H)
        vh = np.where(far, HOR - dy / np.maximum(d[..., 2], 1e-3) * F_H, HOR + H0 * F_H / Z)
    # reflect beyond the plate's sides (the orbit sees past them), clamp below
    per = 2 * (PW - 1)
    um = np.mod(uh, per)
    uh = np.where(um > PW - 1, per - um, um)
    vh = np.clip(vh, 0, PH - 1.001)
    x0, y0 = uh.astype(np.int32), vh.astype(np.int32)
    fx, fy = (uh - x0)[..., None], (vh - y0)[..., None]
    x1, y1 = np.minimum(x0 + 1, PW - 1), np.minimum(y0 + 1, PH - 1)
    s = (pl[y0, x0] * (1 - fx) + pl[y0, x1] * fx) * (1 - fy) + (pl[y1, x0] * (1 - fx) + pl[y1, x1] * fx) * fy
    depth = np.where(ground & (s[..., 3] > 0.5), t_hit, 1e5).astype(np.float32)
    return s, depth, (X, Z, ground)


def base_rays():
    fpx = (W / 2) / 1.0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    return xx, yy


_YY, _XX = np.mgrid[0:H, 0:W].astype(np.float32)


def rays_for(c):
    fwd, right, up, fpx = basis(c)
    cx = (_XX + 0.5 - W / 2) / fpx
    cy = (H / 2 - (_YY + 0.5)) / fpx
    r = np.stack([cx, cy, np.ones_like(cx)], -1)
    return r / np.linalg.norm(r, axis=-1, keepdims=True)


# ---------- the astronaut through the camera ----------
def figure_caps(t):
    p = rig.pose_at(0, 12.0 + t, None)
    caps = []
    for a, b, r in rig.skeleton(p):
        A = rig.rot_y(a, p["yaw"]) + np.array([p["x"], 0, ZF + p["z"]])
        B = rig.rot_y(b, p["yaw"]) + np.array([p["x"], 0, ZF + p["z"]])
        caps.append((A, B, r))
    return caps


def figure_layer(c, t, sun_px):
    caps = figure_caps(t)
    fwd, right, up, fpx = basis(c)
    d = np.full((H, W), 1e9, np.float32)
    dep = np.full((H, W), 1e5, np.float32)
    k = 2.0
    for A, B, r in caps:
        pa, za = proj(c, A)
        pb, zb = proj(c, B)
        if za < 0.15 or zb < 0.15:
            continue
        ra, rb = r * fpx / za, r * fpx / zb
        x0 = int(max(0, min(pa[0] - ra, pb[0] - rb) - 4)); x1 = int(min(W, max(pa[0] + ra, pb[0] + rb) + 5))
        y0 = int(max(0, min(pa[1] - ra, pb[1] - rb) - 4)); y1 = int(min(H, max(pa[1] + ra, pb[1] + rb) + 5))
        if x1 <= x0 or y1 <= y0:
            continue
        xx, yy = _XX[y0:y1, x0:x1] + 0.5, _YY[y0:y1, x0:x1] + 0.5
        vx, vy = pb[0] - pa[0], pb[1] - pa[1]
        L2 = vx * vx + vy * vy
        tt = np.clip(((xx - pa[0]) * vx + (yy - pa[1]) * vy) / max(L2, 1e-6), 0, 1) if L2 > 1e-6 else np.zeros_like(xx)
        di = np.sqrt((xx - pa[0] - tt * vx) ** 2 + (yy - pa[1] - tt * vy) ** 2) - (ra + (rb - ra) * tt)
        reg = d[y0:y1, x0:x1]
        h = np.clip(0.5 + 0.5 * (di - reg) / k, 0, 1)
        newd = di * (1 - h) + reg * h - k * h * (1 - h)
        dr = dep[y0:y1, x0:x1]
        dr[:] = np.where(di < reg, za + (zb - za) * tt, dr)
        reg[:] = newd
    alpha = np.clip(0.5 - d, 0, 1)
    gy, gx = np.gradient(np.where(d < 50, d, 50))
    nrm = np.sqrt(gx * gx + gy * gy) + 1e-6
    lx, ly = sun_px[0] - W * 0.4, sun_px[1] - H * 0.5
    ln = math.hypot(lx, ly) + 1e-6
    facing = np.clip((gx * lx / ln + gy * ly / ln) / nrm, 0, 1) ** 0.8
    rim = np.clip(1 + d / 3.0, 0, 1) * (d < 0.5) * facing * alpha
    return alpha[..., None], rim[..., None], dep, caps


def shadow_on_ground(caps, XZ, rgb):
    X, Z, ground = XZ
    shp = []
    for A, B, r in caps:
        Ag = A - SUN * (A[1] / SUN[1])
        Bg = B - SUN * (B[1] / SUN[1])
        shp.append((Ag[[0, 2]], Bg[[0, 2]], r))
    pts = np.array([p for a, b, r in shp for p in (a, b)])
    xmin, zmin = pts.min(0) - 0.4
    xmax, zmax = pts.max(0) + 0.4
    m = ground & (X > xmin) & (X < xmax) & (Z > zmin) & (Z < zmax)
    if not m.any():
        return
    px, pz = X[m], Z[m]
    d = np.full(px.shape, 1e9, np.float32)
    for a, b, r in shp:
        v = b - a
        L2 = float(v @ v)
        tt = np.clip(((px - a[0]) * v[0] + (pz - a[1]) * v[1]) / max(L2, 1e-9), 0, 1)
        d = np.minimum(d, np.sqrt((px - a[0] - tt * v[0]) ** 2 + (pz - a[1] - tt * v[1]) ** 2) - r)
    dist = np.abs(pz - ZF)
    pen = 0.05 + 0.012 * dist
    a = np.clip(0.5 - d / pen, 0, 1) * 0.68
    rgb[m] *= (1 - a)[:, None]


def sun_disk(img, c, world):
    sp, z = proj(c, c["pos"] + SUN * 1e4)
    if z <= 0:
        return sp, 0.0
    fwd, right, up, fpx = basis(c)
    R = film.WORLDS[world]["sun_rad"] * fpx
    x0, x1 = int(max(0, sp[0] - R - 3)), int(min(W, sp[0] + R + 4))
    y0, y1 = int(max(0, sp[1] - R - 3)), int(min(H, sp[1] + R + 4))
    if x1 <= x0 or y1 <= y0:
        return sp, R
    yy, xx = _YY[y0:y1, x0:x1] + 0.5, _XX[y0:y1, x0:x1] + 0.5
    r = np.sqrt((xx - sp[0]) ** 2 + (yy - sp[1]) ** 2)
    a = np.clip(R + 0.5 - r, 0, 1)[..., None]
    col = np.array([1.0, 0.95, 0.82] if world == "earth" else [0.97, 0.97, 1.0], np.float32)
    reg = img[y0:y1, x0:x1]
    reg[:] = reg * (1 - a) + col * 1.0 * a
    return sp, R


def scene(world, t, rays_cache=None):
    """One sub-frame: colour (float) + depth + sun info."""
    c = cam_at(t)
    rays = rays_for(c)
    img = sky_at(world, t).copy()
    sp, R = sun_disk(img, c, world)
    pl, depth, XZ = ground_layer(world, c, t, rays)
    w = film.WORLDS[world]
    gain = w["base_gain"]
    prgb = pl[..., :3] * gain
    if world == "earth":
        prgb = prgb * np.array([1.0, 0.95, 0.88], np.float32)
    fa, frim, fdep, caps = figure_layer(c, t, sp)
    shadow_on_ground(caps, XZ, prgb)
    pa = pl[..., 3:4]
    img = img * (1 - pa) + prgb
    fill = np.clip(0.012 + 0.05 * img[:200:8, ::8].reshape(-1, 3).mean(0), 0, 1)
    col = fill + frim * np.asarray(w["rim"], np.float32) * 1.3
    img = img * (1 - fa) + col * fa
    depth = np.where(fa[..., 0] > 0.5, fdep, depth)
    vis = 1.0
    if R > 0 and 0 <= sp[0] < W and 0 <= sp[1] < H:
        yi, xi = int(sp[1]), int(sp[0])
        vis = float((1 - pa[yi, xi, 0]) * (1 - fa[yi, xi, 0]))
    return img, depth, dict(c=c, sun=sp, R=R, vis=vis)


# ---------- motion blur (adaptive sub-frames) + depth of field ----------
PROBES = [HELMET, FIG + np.array([0, 0.9, 0]), FIG + np.array([1.5, 0, -2.0]), FIG + np.array([-2, 0, 6])]


def motion_px(t):
    a, b = cam_at(t - 0.25 / FPS), cam_at(t + 0.25 / FPS)
    m = 0.0
    for P in PROBES:
        pa, za = proj(a, P)
        pb, zb = proj(b, P)
        if za > 0.2 and zb > 0.2 and -200 < pa[0] < W + 200 and -200 < pa[1] < H + 200:
            m = max(m, float(np.hypot(*(pa - pb))))
    # the ground right under the frame bottom (fastest parallax)
    for u in (0.2, 0.5, 0.8):
        ra = rays_for(a)[H - 2, int(u * W)]
        fwd, right, up, fpx = basis(a)
        d = ra[0] * right + ra[1] * up + ra[2] * fwd
        if d[1] < -1e-3:
            P = a["pos"] + d * (a["pos"][1] / -d[1])
            pa, _ = proj(a, P)
            pb, zb = proj(b, P)
            if zb > 0.2:
                m = max(m, float(np.hypot(*(pa - pb))))
    return m


def samples_for(t):
    px = max(motion_px(t), motion_px(t - 1 / FPS), motion_px(t + 1 / FPS))
    return int(np.clip(math.ceil(px / 4.0), 2, 12)), px


LEVELS = [0, 1.2, 2.6, 4.5, 7.5, 11.5, 17.0]


def dof(img, depth, c):
    fd, k = c["fd"], c["ap"]
    coc = np.clip(k * np.abs(1 - fd / np.maximum(depth, 0.05)), 0, LEVELS[-1] * 1.6)
    # near-field blur spreads over what is behind it: dilate the CoC of nearer-than-focus pixels
    near = np.where(depth < fd, coc, 0)
    small = Image.fromarray(np.clip(near / LEVELS[-1] / 1.6 * 255, 0, 255).astype(np.uint8)).resize((W // 4, H // 4), Image.BOX)
    dil = np.asarray(small.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2)).resize((W, H), Image.BILINEAR), np.float32) / 255 * LEVELS[-1] * 1.6
    coc = np.maximum(coc, dil)
    u8 = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    lv = [img] + [np.asarray(u8.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 for r in LEVELS[1:]]
    x = np.interp(coc / 1.6, LEVELS, np.arange(len(LEVELS)))
    i0 = np.clip(x.astype(np.int32), 0, len(LEVELS) - 2)
    f = (x - i0)[..., None]
    out = np.zeros_like(img)
    for j in range(len(LEVELS) - 1):
        m = (i0 == j)[..., None]
        if m.any():
            out += m * (lv[j] * (1 - f) + lv[j + 1] * f)
    return out


def glare(img, info, world):
    sp, R, vis = info["sun"], info["R"], info["vis"]
    if vis <= 0.01:
        return img
    r = np.sqrt((_XX + 0.5 - sp[0]) ** 2 + (_YY + 0.5 - sp[1]) ** 2)
    g0 = max(R * 1.6, 3)
    g = (0.85 / (1 + (r / g0) ** 2) ** 1.5 + 0.22 * np.exp(-r / (R * 8 + 20))) * vis
    col = np.array([1.0, 0.92, 0.75] if world == "earth" else [0.85, 0.88, 1.0], np.float32)
    return 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(g[..., None] * col, 0, 1))


GR = [np.random.default_rng(9).standard_normal((H, W, 1)).astype(np.float32) * (1.1 / 255) for _ in range(4)]


def frame(world, i):
    t = i / FPS
    K, px = samples_for(t)
    acc = np.zeros((H, W, 3), np.float32)
    for s in range(K):
        ts = t + ((s + 0.5) / K - 0.5) * (0.5 / FPS)            # 180-degree shutter
        img, dep, info = scene(world, ts)
        acc += img
        if s == K // 2:
            depth_c, info_c = dep, info
    img = acc / K
    img = dof(img, depth_c, info_c["c"])
    img = glare(img, info_c, world)
    img += GR[i % 4]
    return np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8), K, px


def render(world):
    n = int(DUR * FPS)
    out = OUT / f"{world}.mp4"
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-threads", "2", "-pix_fmt", "yuv420p", "-color_primaries", "bt709",
           "-color_trc", "bt709", "-colorspace", "bt709", str(out)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    import time
    t0 = time.time()
    log = []
    for i in range(n):
        fr, K, px = frame(world, i)
        p.stdin.write(fr.tobytes())
        log.append((i, K, round(px, 2)))
        if i % 15 == 0:
            print(f"{world} {i}/{n} K={K} motion={px:.1f}px {(time.time() - t0) / (i + 1):.1f} s/frame", flush=True)
    p.stdin.close()
    p.wait()
    (OUT / f"{world}-samples.json").write_text(json.dumps(log))
    print("wrote", out)


def camlog():
    rows = []
    prev = None
    pv = None
    for i in range(int(DUR * FPS) + 1):
        c = cam_at(i / FPS)
        v = c["pos"] if prev is None else (c["pos"] - prev) * FPS
        sp = float(np.linalg.norm(v)) if prev is not None else 0.0
        acc = float(np.linalg.norm((v - pv) * FPS)) if pv is not None and prev is not None else 0.0
        hp, _ = proj(c, HELMET)
        rows.append(dict(frame=i, speed_mps=round(sp, 3), accel_mps2=round(acc, 3), yaw_deg=round(math.degrees(c["yaw"]), 2),
                         pitch_deg=round(math.degrees(c["pitch"]), 2), fov_deg=round(math.degrees(c["fov"]), 2), focus_m=round(c["fd"], 2),
                         helmet_px=[round(float(hp[0]), 1), round(float(hp[1]), 1)]))
        pv = v if prev is not None else None
        prev = c["pos"]
    (OUT / "camera-log.json").write_text(json.dumps(rows, indent=0))
    sp = np.array([r["speed_mps"] for r in rows[1:]])
    ac = np.array([r["accel_mps2"] for r in rows[2:]])
    jerk = np.abs(np.diff(ac))
    print(f"speed min {sp.min():.2f} max {sp.max():.2f} m/s (never stops: min > 0); accel max {ac.max():.2f} m/s2; max accel step {jerk.max():.3f}")
    return rows


# ---------- sound + assembly ----------
def audio():
    import sound
    import ambience as A
    total = 25.0
    N = int(total * sound.SR)
    pad, sub, mel = sound.stems(total + 4)
    pad, sub, mel = pad[:N], sub[:N], mel[:N]
    t = np.arange(N) / sound.SR
    def tone(world):
        T = sound.TONE[world]
        x = pad * sound.db(T["pad"]) + sub * sound.db(T["sub"]) + mel * sound.db(T["mel"])
        x = sound.eq(x, T["hp"], T["lp"], T["warm"])
        return (x * (1 - T["wet"] * 0.5) + sound.reverb(x) * T["wet"]) * sound.db(T["level"])
    e, m = tone("earth"), tone("mars")
    we = np.clip((10.15 - t) / 0.3, 0, 1)                  # the match cut: a 0.3 s audio blend at 10 s
    wm = 1 - we
    sp = np.clip((t - 19.85) / 0.3, 0, 1)                 # split screen: both worlds
    we = np.maximum(we, sp * 0.72)
    wm = wm * (1 - sp) + sp * 0.72
    music = e * we[:, None] + m * wm[:, None]
    ref = float(np.sqrt(np.mean(np.square(music, dtype=np.float64))))
    amb = A.breathing(N)
    amb = amb * (ref * A.db(A.REL["breath"]) / A.rms(amb))
    be, bm = A.world_bed("earth", N, 1), A.world_bed("mars", N, 2)
    be = be * (ref * A.db(A.REL["bed"]["earth"]) / A.rms(be))
    bm = bm * (ref * A.db(A.REL["bed"]["mars"]) / A.rms(bm))
    room = A.band(A.noise(N), 40, 260)
    amb += be * we[:, None] + bm * wm[:, None] + room * (ref * A.db(A.REL["room"]) / A.rms(room))
    # the camera move itself: a soft airy whoosh that follows camera speed (no booms)
    spd = np.array([np.linalg.norm(cam_at((x % DUR) + 1 / FPS)["pos"] - cam_at(x % DUR)["pos"]) * FPS for x in np.arange(0, total, 1 / FPS)])
    env = np.interp(t, np.arange(len(spd)) / FPS, spd / spd.max()).astype(np.float32) ** 2
    wh = A.band(A.noise(N), 250, 2200) * env[:, None]
    amb += wh * (ref * A.db(-16) / A.rms(wh))
    mix = A.band(music + amb, 20, 10000)
    fade = np.clip(t / 0.6, 0, 1) * np.clip((total - t) / 1.2, 0, 1)
    mix *= fade[:, None]
    mix, lufs, tp = sound.master(mix, OUT / "mocon.f32")
    sound.write_wav(OUT / "mocon.wav", mix)
    print(f"audio {lufs:.1f} LUFS, TP {tp:.1f}")


def assemble():
    R = film.SCRATCH.parent / "review"
    R.mkdir(exist_ok=True)
    e, m, wav = OUT / "earth.mp4", OUT / "mars.mp4", OUT / "mocon.wav"
    final = OUT / "OO-motion-control-EXAMPLE-1080p.mp4"
    fc = ("[0:v]setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];"
          "[0:v]trim=start=2.5:end=7.5,setpts=PTS-STARTPTS,scale=956:538:flags=lanczos[l];"
          "[1:v]trim=start=2.5:end=7.5,setpts=PTS-STARTPTS,scale=956:538:flags=lanczos[r];"
          "[l]pad=960:540:2:1:black[l2];[r]pad=960:540:2:1:black[r2];[l2][r2]hstack,pad=1920:1080:0:270:black[s];"
          "[a][b][s]concat=n=3:v=1:a=0[v]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(e), "-i", str(m), "-i", str(wav), "-filter_complex", fc, "-map", "[v]", "-map", "2:a",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-threads", "3", "-pix_fmt", "yuv420p", "-r", str(FPS),
                    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(final)], check=True)
    small = R / "OO-motion-control-EXAMPLE-720p.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(final), "-vf", "scale=1280:720:flags=lanczos", "-c:v", "libx264", "-preset", "slow",
                    "-crf", "22", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(small)], check=True)
    # 2-up against the reference (first 12 s of ours vs ref.mov), 720p
    ref = film.SCRATCH.parent / "ref-moco" / "ref.mov"
    font = film.REPO / "films/channels/space/fonts/Lexend-VF.ttf"
    lab = lambda txt, x: f"drawtext=fontfile={font}:text='{txt}':x={x}:y=150:fontsize=26:fontcolor=0xEEF0FF"   # noqa: E731
    fc2 = (f"[0:v]trim=end=12,setpts=PTS-STARTPTS,scale=640:360[o];[1:v]trim=end=12,setpts=PTS-STARTPTS,scale=640:360,fps=30[f];"
           f"[o][f]hstack,pad=1280:720:0:180:black,{lab('OURS (motion-control example)', 20)},{lab('REFERENCE (Made with Claude)', 660)}[v]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(final), "-i", str(ref), "-filter_complex", fc2, "-map", "[v]", "-map", "0:a",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-c:a", "aac", "-b:a", "128k", "-t", "12", "-movflags", "+faststart",
                    str(R / "OO-motion-control-vs-REF-720p.mp4")], check=True)
    # 6-frame contact sheet
    import io
    sheet = Image.new("RGB", (3 * 640, 2 * 360))
    for k, tt in enumerate((0.3, 3.0, 5.0, 9.8, 15.0, 22.5)):
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{tt}", "-i", str(final), "-frames:v", "1", "-vf", "scale=640:360", "-f", "image2pipe",
                            "-vcodec", "png", "-"], capture_output=True, check=True)
        sheet.paste(Image.open(io.BytesIO(r.stdout)).convert("RGB"), ((k % 3) * 640, (k // 3) * 360))
    sheet.save(film.FILM / "out" / "mocon-example-contact.jpg", quality=86)
    sheet.save(R / "OO-motion-control-EXAMPLE-contact.jpg", quality=86)
    print("assembled", final, small)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "sky":
        sky_jobs(a[1])
    elif a[0] == "render":
        render(a[1])
    elif a[0] == "still":
        for x in a[2:]:
            i = int(round(float(x) * FPS))
            fr, K, px = frame(a[1], i)
            Image.fromarray(fr).save(OUT / f"still-{a[1]}-{float(x):05.2f}.png")
            print("still", x, "K", K, "motion", round(px, 1))
    elif a[0] == "log":
        camlog()
    elif a[0] == "audio":
        audio()
    elif a[0] == "assemble":
        assemble()
