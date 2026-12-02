"""The astronaut: a jointed 3D skeleton (helmet + visor, neck ring, torso, backpack, hips, capsule arms/legs, boots,
gloves) with proportions taken from the owner's figure.png, posed per frame and drawn as the same near-black
silhouette with a rim light from the Sun side (signed-distance capsules, anti-aliased, numpy).

Performances: one or two readable actions per world (PERF below), procedural walk cycle, idle breathing and weight
shifts on top (never still for more than a few seconds).

    python3 -I scripts/rig.py test      # pose sheet -> scratch/rig-test.jpg
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

W, H = film.W, film.H
HOR = (0.5 - film.HORIZON_Y) * H
S0 = film.FIG_H * H / 1.80                 # px per metre at the home mark
Z0 = 10.0                                  # home mark depth (m), for perspective when walking in depth
FEET0 = film.FIG_FEET * H
X0 = film.FIG_X * W

DEF = dict(x=0.0, z=0.0, yaw=8.0, pelvis=0.0, lean=3.0, twist=0.0, hpitch=4.0, hyaw=0.0, hroll=0.0,
           lhip=0.0, rhip=0.0, lknee=4.0, rknee=4.0, lhipo=3.0, rhipo=3.0,
           lsh=6.0, rsh=6.0, lsho=9.0, rsho=9.0, lelb=14.0, relb=14.0, walk=0.0, idle=1.0, float=0.0)


def ss(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


# ---------- performances: (tau, {params}) keyframes; unspecified params hold; smoothstep between keys ----------
SHIELD = dict(rsh=118, rsho=28, relb=105, hpitch=-6, lean=-2)
KNEEL = dict(pelvis=-0.40, lean=14, lhip=78, lknee=88, rhip=-8, rknee=112, lsh=18, lelb=40)
CROUCH = dict(pelvis=-0.42, lean=22, lhip=72, lknee=110, rhip=66, rknee=112, lhipo=12, rhipo=12, lsh=24, rsh=34, lelb=30, relb=24)
SIT = dict(pelvis=-0.64, lean=-8, lhip=122, rhip=116, lknee=104, rknee=96, lhipo=10, rhipo=12,
           lsh=-34, rsh=-30, lsho=20, rsho=20, lelb=6, relb=6)
NEUTRAL = dict(rsh=6, rsho=9, relb=14, lsh=6, lsho=9, lelb=14, lean=3, hpitch=4, pelvis=0.0, lhip=0, rhip=0, lknee=4, rknee=4,
               lhipo=3, rhipo=3)

PERF = {
    0: [(0.0, dict(x=-6.2, yaw=88, walk=1.0, idle=0.0)), (0.4, dict(x=-6.2)), (7.6, dict(x=0.0, walk=1.0, yaw=88)),
        (8.4, dict(walk=0.0, idle=1.0)), (9.6, dict(yaw=10, hyaw=6)), (12.5, dict(hpitch=10, hyaw=10)), (16.0, dict(hpitch=6, hyaw=4))],
    1: [(4.0, dict(**NEUTRAL)), (8.0, dict(**NEUTRAL)), (10.0, dict(**SHIELD)), (11.0, dict(z=0.0, walk=0.0)),
        (12.6, dict(z=-0.55, walk=1.0)), (13.4, dict(walk=0.0)), (24.0, dict(**SHIELD)), (26.5, dict(**NEUTRAL)),
        (45.0, dict(**NEUTRAL)), (47.5, dict(**SHIELD)), (55.0, dict(**SHIELD)), (57.5, dict(**NEUTRAL))],
    2: [(5.0, dict(yaw=8, hyaw=0)), (14.0, dict(yaw=-62, hyaw=-15, lsho=22, rsho=22, lelb=30, relb=30)),
        (18.0, dict(yaw=-62, hyaw=-15)), (28.0, dict(yaw=70, hyaw=18)), (32.0, dict(yaw=70, hyaw=18, lsho=9, rsho=9, lelb=14, relb=14)),
        (40.0, dict(yaw=8, hyaw=0)), (44.0, dict(hpitch=24, lean=-6)), (52.0, dict(hpitch=24, lean=-6)), (55.0, dict(hpitch=6, lean=3))],
    3: [(6.0, dict(**NEUTRAL)), (9.5, dict(**KNEEL, rsh=10, relb=20)), (12.0, dict(rsh=62, rsho=14, relb=58, hpitch=-10, yaw=20)),
        (22.0, dict(rsh=62, rsho=14, relb=58, hpitch=-10)), (25.0, dict(rsh=12, relb=20, hpitch=4)),
        (31.0, dict(hpitch=22, yaw=14)), (39.0, dict(hpitch=22)), (42.5, dict(**NEUTRAL, yaw=12, hyaw=6)), (48.0, dict(hpitch=12))],
    4: [(4.0, dict(**NEUTRAL)), (7.0, dict(hpitch=48, lean=-12, lsh=10, rsh=10)), (18.0, dict(hpitch=48, lean=-12)),
        (21.0, dict(hpitch=14, lean=0)), (40.0, dict(yaw=8, hyaw=0)), (48.0, dict(yaw=34, hyaw=14, hpitch=30, lean=-6)),
        (54.0, dict(yaw=40, hyaw=16, hpitch=40, lean=-9)), (59.0, dict(yaw=40, hpitch=40))],
    5: [(4.5, dict(x=0.0, z=0.0, walk=0.0, yaw=8)), (5.2, dict(walk=1.0, yaw=20)), (11.5, dict(x=0.5, z=2.6, walk=1.0, yaw=20)),
        (12.2, dict(walk=0.0, yaw=10)), (15.0, dict(**CROUCH)), (24.0, dict(**CROUCH, hpitch=-12)), (27.0, dict(hpitch=10, rsh=20)),
        (40.0, dict(hpitch=16))],
    6: [(4.0, dict(float=1.0))],                     # Uranus: yaw follows the Sun (added in pose_at)
    7: [(5.0, dict(**NEUTRAL)), (8.5, dict(hpitch=34, hyaw=-14, yaw=-18, lean=-6)), (11.0, dict(hpitch=34, hyaw=-14, yaw=-18)),
        (13.5, dict(lsh=148, lsho=26, lelb=4, hpitch=36)), (21.0, dict(lsh=148, lsho=26, lelb=4)), (24.0, dict(lsh=6, lsho=9, lelb=14, hpitch=20)),
        (36.0, dict(yaw=-18, hyaw=-10)), (41.0, dict(yaw=12, hyaw=6, hpitch=8, lean=3))],
    8: [(4.5, dict(**NEUTRAL)), (8.0, dict(hpitch=26, hyaw=-26, yaw=-14)), (13.0, dict(hpitch=30, hyaw=22, yaw=16)),
        (17.5, dict(hpitch=24, hyaw=-8, yaw=0)), (21.0, dict(hpitch=20, hyaw=10, yaw=14)), (23.5, dict(rsh=96, rsho=10, relb=6)),
        (25.5, dict(rsh=10, relb=14)), (26.5, dict(pelvis=0.0)), (30.5, dict(**SIT, yaw=14, hpitch=16, hyaw=6))],
    9: [(5.5, dict(**NEUTRAL, yaw=8)), (7.0, dict(hpitch=10)), (11.0, dict(**SIT, yaw=10, hpitch=10)), (30.0, dict(hpitch=6))],
}


def keyed(n, tau):
    p = dict(DEF)
    keys = PERF.get(n, [])
    names = set(DEF)
    for name in names:
        ks = [(t, d[name]) for t, d in keys if name in d]
        if not ks:
            continue
        if tau <= ks[0][0]:
            p[name] = ks[0][1]
            continue
        if tau >= ks[-1][0]:
            p[name] = ks[-1][1]
            continue
        for (t0, v0), (t1, v1) in zip(ks[:-1], ks[1:]):
            if t0 <= tau <= t1:
                p[name] = v0 + (v1 - v0) * ss((tau - t0) / max(t1 - t0, 1e-6))
                break
    return p


_DIST = {}


def walk_phase(n, tau):
    """Gait phase from the distance travelled (so feet don't skate)."""
    if n not in _DIST:
        ts = np.arange(0, 80, 1 / 60)
        pts = np.array([[keyed(n, t)["x"], keyed(n, t)["z"]] for t in ts])
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        _DIST[n] = (ts, d)
    ts, d = _DIST[n]
    return 2 * math.pi * float(np.interp(tau, ts, d)) / 1.25


def pose_at(n, tau, sun_xy=None):
    p = keyed(n, tau)
    w = p["walk"]
    if w > 0:
        ph = walk_phase(n, tau)
        s, c = math.sin(ph), math.cos(ph)
        p["lhip"] += w * 21 * s
        p["rhip"] -= w * 21 * s
        p["lknee"] += w * (5 + 34 * max(0.0, c) ** 1.6)
        p["rknee"] += w * (5 + 34 * max(0.0, -c) ** 1.6)
        p["lsh"] -= w * 20 * s
        p["rsh"] += w * 20 * s
        p["lelb"] += w * 10
        p["relb"] += w * 10
        p["pelvis"] -= w * 0.035 * abs(s)
        p["lean"] += w * 4
    ida = p["idle"] * (1 - w)
    if ida > 0:
        b = math.sin(2 * math.pi * tau / 4.3)
        p["lean"] += ida * 1.6 * b
        p["lsho"] += ida * 1.8 * b
        p["rsho"] += ida * 1.8 * b
        p["x"] += ida * 0.03 * math.sin(2 * math.pi * tau / 7.7 + 0.6)
        p["hyaw"] += ida * 5 * math.sin(2 * math.pi * tau / 9.3 + 1.1)
        p["hpitch"] += ida * 2.5 * math.sin(2 * math.pi * tau / 6.1 + 2.0)
        sway = math.sin(2 * math.pi * tau / 7.7 + 0.6)
        p["lhipo"] += ida * 2.0 * sway
        p["rhipo"] -= ida * 2.0 * sway
        p["lelb"] += ida * 3 * math.sin(2 * math.pi * tau / 5.3)
    if p["float"] > 0:
        p["pelvis"] += p["float"] * 0.05 * math.sin(2 * math.pi * tau / 5.5)
        p["lsho"] += p["float"] * 6
        p["rsho"] += p["float"] * 6
        if sun_xy is not None:                      # Uranus: turn slowly to follow the Sun round the horizon
            target = (sun_xy[0] - X0) / 18.0
            p["yaw"] = float(np.clip(target, -40, 70))
            p["hyaw"] += float(np.clip(target * 0.25, -12, 18))
    return p


# ---------- skeleton ----------
def _rad(d):
    return d * math.pi / 180


def limb_dir(pitch, out, side):
    a, o = _rad(pitch), _rad(out)
    return np.array([math.sin(o) * side, -math.cos(a) * math.cos(o), math.sin(a) * math.cos(o)])


def rot_y(v, deg):
    a = _rad(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array([c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]])


def rot_x(v, deg):                                  # positive = top of the vector tips forward (+z)
    a = _rad(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array([v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]])


def skeleton(p):
    """Capsules in body space (metres): list of (a, b, r). Body faces +z (away from the camera) before yaw."""
    caps = []
    pel = np.array([0.0, 0.92 + p["pelvis"], 0.0])
    up = rot_x(np.array([0, 1.0, 0]), p["lean"])

    def tw(v):
        return rot_y(v, p["twist"])
    chest = pel + up * 0.44
    for sx in (-0.075, 0.075):
        caps.append((pel + tw(np.array([sx, 0, 0])) + up * 0.12, pel + tw(np.array([sx * 1.15, 0, 0])) + up * 0.34, 0.175))   # torso
    caps.append((chest + tw(np.array([-0.17, -0.06, 0])), chest + tw(np.array([0.17, -0.06, 0])), 0.12))                   # shoulder yoke
    caps.append((pel + np.array([-0.08, 0, 0]), pel + np.array([0.08, 0, 0]), 0.17))   # hips
    bp = tw(rot_x(np.array([0, 0, -0.17]), p["lean"]))
    caps.append((pel + up * 0.18 + bp, pel + up * 0.42 + bp, 0.15))             # backpack (behind the back)
    neck = chest + up * 0.04
    caps.append((neck, neck + up * 0.05, 0.095))                                 # neck ring
    hup = rot_x(up, -p["hpitch"] * 0.8)                                          # looking up tips the head back
    hc = neck + rot_y(hup * 0.19, p["hyaw"])
    caps.append((hc, hc, 0.147))                                                 # helmet
    vf = rot_y(rot_x(np.array([0, -0.02, 0.06]), -p["hpitch"]), p["hyaw"])
    caps.append((hc + vf, hc + vf, 0.128))                                       # visor bulge (front)
    for side, pre in ((1, "r"), (-1, "l")):
        sh = chest + tw(np.array([0.245 * side, -0.06, 0.0]))
        d1 = tw(rot_x(limb_dir(p[pre + "sh"], p[pre + "sho"], side), 0))
        el = sh + d1 * 0.29
        d2 = tw(limb_dir(p[pre + "sh"] + p[pre + "elb"], p[pre + "sho"] * 0.7, side))
        wr = el + d2 * 0.27
        caps.append((sh, el, 0.098))
        caps.append((el, wr, 0.088))
        caps.append((wr + d2 * 0.05, wr + d2 * 0.05, 0.082))                    # glove
        hip = pel + np.array([0.105 * side, -0.02, 0])
        d3 = limb_dir(p[pre + "hip"], p[pre + "hipo"], side)
        kn = hip + d3 * 0.42
        d4 = limb_dir(p[pre + "hip"] - p[pre + "knee"], p[pre + "hipo"] * 0.5, side)
        an = kn + d4 * 0.40
        caps.append((hip, kn, 0.122))
        caps.append((kn, an, 0.108))
        toe = an + rot_x(np.array([0, 0, 0.13]), 0)
        caps.append((an + np.array([0, -0.01, -0.03]), toe + np.array([0, -0.02, 0]), 0.088))   # boot
    return caps


def project(p, caps, shift_x=0.0, ground_ratio=1.0):
    """Body-space capsules -> screen capsules (px). Weak perspective from the root depth."""
    zf = Z0 / (Z0 + p["z"])
    s = S0 * zf
    feet_y = HOR + (FEET0 - HOR) * zf * ground_ratio
    fx = X0 + p["x"] * S0 * zf + shift_x
    out = []
    for a, b, r in caps:
        a2, b2 = rot_y(a, p["yaw"]), rot_y(b, p["yaw"])
        out.append(((fx + a2[0] * s, feet_y - a2[1] * s), (fx + b2[0] * s, feet_y - b2[1] * s), r * s,
                    (a2[2] + b2[2]) / 2))
    return out, (fx, feet_y), s


def render(n, tau, sun_xy, shift_x=0.0, ground_ratio=1.0):
    """Returns dict(alpha, rim, box=(x0, y0), feet=(fx, fy), scale) for the figure at chapter n, time tau."""
    p = pose_at(n, tau, sun_xy)
    caps, feet, s = project(p, skeleton(p), shift_x, ground_ratio)
    xs = [c[i][0] for c in caps for i in (0, 1)]
    ys = [c[i][1] for c in caps for i in (0, 1)]
    rmax = max(c[2] for c in caps)
    x0, x1 = int(min(xs) - rmax - 4), int(max(xs) + rmax + 5)
    y0, y1 = int(min(ys) - rmax - 4), int(max(ys) + rmax + 5)
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    xx += 0.5
    yy += 0.5
    d = np.full(xx.shape, 1e9, np.float32)
    k = 2.5
    for (ax, ay), (bx, by), r, _ in caps:
        vx, vy = bx - ax, by - ay
        L2 = vx * vx + vy * vy
        if L2 < 1e-6:
            di = np.sqrt((xx - ax) ** 2 + (yy - ay) ** 2) - r
        else:
            t = np.clip(((xx - ax) * vx + (yy - ay) * vy) / L2, 0, 1)
            di = np.sqrt((xx - ax - t * vx) ** 2 + (yy - ay - t * vy) ** 2) - r
        h = np.clip(0.5 + 0.5 * (di - d) / k, 0, 1)                            # smooth union
        d = di * (1 - h) + d * h - k * h * (1 - h)
    alpha = np.clip(0.5 - d, 0, 1)
    gy, gx = np.gradient(d)
    nrm = np.sqrt(gx * gx + gy * gy) + 1e-6
    cx, cy = feet[0], feet[1] - 0.55 * 1.8 * s
    lx, ly = sun_xy[0] - cx, sun_xy[1] - cy
    ln = math.hypot(lx, ly) + 1e-6
    lx, ly = lx / ln, ly / ln
    facing = np.clip((gx * lx + gy * ly) / nrm, 0, 1) ** 0.8
    band = np.clip(1 + d / (2.2 + 0.006 * s), 0, 1) * (d < 0.5)
    rim = band * facing * alpha
    return dict(alpha=alpha[..., None], rim=rim[..., None], box=(x0, y0), feet=feet, scale=s, pose=p, caps=caps)


if __name__ == "__main__" and sys.argv[1:] == ["test"]:
    from PIL import Image
    sheet = np.zeros((H // 2 * 2, W, 3), np.float32) + np.array([0.55, 0.5, 0.45], np.float32)
    tests = [(0, 3.0), (0, 12.0), (1, 15.0), (2, 14.0), (3, 15.0), (4, 12.0), (5, 18.0), (7, 16.0), (8, 35.0), (2, 28.0)]
    for i, (n, tau) in enumerate(tests):
        r = render(n, tau, (1300, 400), shift_x=0)
        a, rim = r["alpha"], r["rim"]
        col = 0.02 + rim * np.array([1.0, 0.7, 0.4])
        x0, y0 = r["box"]
        ox = (i % 5) * 380 - int(r["feet"][0]) + 190
        oy = (i // 5) * 540 - int(r["feet"][1]) + 480
        X0b, Y0b = x0 + ox, y0 + oy
        hh, ww = a.shape[:2]
        reg = sheet[max(Y0b, 0):Y0b + hh, max(X0b, 0):X0b + ww]
        aa = a[:reg.shape[0], :reg.shape[1]]
        reg[:] = reg * (1 - aa) + (col * a)[:reg.shape[0], :reg.shape[1]]
    Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(film.SCRATCH / "rig-test.jpg", quality=88)
    print("ok")
