"""3D film driver: world configs, per-frame states (camera, pose, Sun, light, living layers, flights), the render
pipe (node scripts/oo3d/render3d.mjs -> this script: HUD + strip + grain -> ffmpeg) and the test clip.

    python3 -I scripts/film3d.py textures                 # export plates/masks/planet textures for the page
    python3 -I scripts/film3d.py test                     # 15 s close-up orbit on Mars -> review/OO-upgrade-TEST-720p.mp4
    python3 -I scripts/film3d.py seg <n> [--from s --to s] [--out f.mp4]
    python3 -I scripts/film3d.py still <T> ...
    python3 -I scripts/film3d.py camlog                   # camera speed/acceleration over the film (smoothness check)
"""
import json
import math
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402
import hud  # noqa: E402
import composite as CP  # noqa: E402
import motion  # noqa: E402
import rig  # noqa: E402

W, H, FPS = film.W, film.H, film.FPS
S = film.SCRATCH
TEX = S / "tex3d"
HOR = (0.5 - film.HORIZON_Y) * H
F_H = H / film.F
ZF = F_H / rig.S0
H0 = (rig.FEET0 - HOR) * ZF / F_H
WORLD_ID = dict(earth=0, mercury=1, venus=2, mars=3, europa=4, titan=5, uranus=6, triton=7, pluto=8)
FIG_PY = np.array([0.0, 0.0, ZF])


# ---------------- textures ----------------
def export_textures():
    TEX.mkdir(parents=True, exist_ok=True)
    for w in film.WORLDS:
        if not film.WORLDS[w]["plate"]:
            continue
        pl = CP.plate(w)
        Image.fromarray((np.clip(pl, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA").save(TEX / f"plate-{w}.png")
        if w in ("earth", "titan"):
            m = motion.plate_masks(w, pl)
            Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).save(TEX / f"sea-{w}.png")
        if w == "earth":
            lum = (pl[..., :3] / np.maximum(pl[..., 3:4], 1e-3)).mean(2)
            ys = np.arange(pl.shape[0])[:, None]
            foam = np.clip((lum - 0.55) * 4, 0, 1) * (ys > HOR + 20) * (ys < HOR + 140)
            Image.fromarray((foam * 255).astype(np.uint8)).save(TEX / "foam-earth.png")
    for name in ("earth", "mercury", "venus", "mars", "europa", "titan", "uranus", "triton", "neptune", "jupiter", "pluto"):
        t = motion.planet_tex(name)
        Image.fromarray((np.clip(t, 0, 1) * 255).astype(np.uint8)).save(TEX / f"ptex-{name}.png")
    print("textures in", TEX)


def plate_colors(w):
    pl = CP.plate(w)
    a = pl[..., 3]
    rgb = pl[..., :3] / np.maximum(a[..., None], 1e-3)
    reg = rgb[int(HOR) + 120:int(HOR) + 330][a[int(HOR) + 120:int(HOR) + 330] > 0.5]
    lum = reg.mean(1)
    lo, hi = np.percentile(lum, [30, 75])
    c1 = reg[lum <= lo].mean(0)
    c2 = reg[lum >= hi].mean(0)
    return c1, c2


ROCKS = {
    "mercury": dict(n=260, radius=24, size=0.42, color=[0.48, 0.47, 0.45], jag=0.22, flat=0.7, flatShade=True),
    "venus": dict(n=120, radius=22, size=0.30, color=[0.34, 0.26, 0.18], jag=0.2, flat=0.5, flatShade=True),
    "mars": dict(n=240, radius=24, size=0.36, color=[0.58, 0.36, 0.23], jag=0.22, flat=0.65, flatShade=True),
    "europa": dict(n=70, radius=22, size=0.22, color=[0.78, 0.80, 0.83], jag=0.25, flat=0.6, flatShade=True),
    "titan": dict(n=320, radius=20, size=0.20, color=[0.56, 0.42, 0.27], jag=0.12, flat=0.55, flatShade=False),
    "triton": dict(n=90, radius=22, size=0.18, color=[0.80, 0.76, 0.75], jag=0.22, flat=0.6, flatShade=True),
    "pluto": dict(n=90, radius=22, size=0.20, color=[0.66, 0.56, 0.46], jag=0.22, flat=0.6, flatShade=True),
}
C3 = {"earth": [0.42, 0.33, 0.24], "venus": [0.18, 0.12, 0.07], "europa": [0.55, 0.26, 0.15], "triton": [0.66, 0.58, 0.60],
      "pluto": [0.52, 0.40, 0.30], "mercury": [0.2, 0.2, 0.2], "mars": [0.3, 0.18, 0.1], "titan": [0.2, 0.14, 0.08], "uranus": [0.5, 0.6, 0.6]}
SKYCOL = {"earth": ([0.55, 0.62, 0.80], [0.85, 0.65, 0.45]), "mercury": ([0.02, 0.02, 0.02], [0.03, 0.03, 0.03]),
          "venus": ([0.85, 0.66, 0.40], [0.80, 0.60, 0.38]), "mars": ([0.80, 0.66, 0.48], [0.62, 0.45, 0.30]),
          "europa": ([0.03, 0.03, 0.04], [0.06, 0.06, 0.07]), "titan": ([0.85, 0.48, 0.18], [0.55, 0.32, 0.14]),
          "uranus": ([0.70, 0.88, 0.92], [0.70, 0.86, 0.90]), "triton": ([0.03, 0.04, 0.07], [0.05, 0.05, 0.06]),
          "pluto": ([0.05, 0.07, 0.14], [0.10, 0.12, 0.20])}
SPHERES = [dict(name=n, atmo=list(motion.ATMO[n]) if n in motion.ATMO else None) for n in
           ("earth", "mercury", "venus", "mars", "europa", "titan", "uranus", "triton", "neptune", "jupiter", "pluto")]


PLATE_MEAN = {}


def page_cfg(world):
    w = film.WORLDS[world]
    sea_col = None
    if w["plate"]:
        c1, c2 = plate_colors(world)
        PLATE_MEAN[world] = list((c1 + c2) / 2)
        if world == "earth":
            pl = CP.plate(world)
            m = motion.plate_masks(world, pl) > 0.5
            rgb = pl[..., :3] / np.maximum(pl[..., 3:4], 1e-3)
            sea_col = [float(x) for x in rgb[m].mean(0)]
    else:
        c1 = c2 = np.array([0.6, 0.8, 0.85])
    life = {}
    if world == "earth":
        life["birds"] = True
    if world == "mars":
        life["devil"] = True
        life["parts"] = 900
    if world == "titan":
        life["parts"] = 700
    if world == "europa":
        life["parts"] = 160
    if world == "triton":
        life["plume"] = True
    return dict(world=world, worldId=WORLD_ID[world], plate=f"/plates/plate-{world if w['plate'] else 'earth'}.png",
                seaMask=f"/plates/sea-{world}.png" if world in ("earth", "titan") else None,
                foamMask="/plates/foam-earth.png" if world == "earth" else None,
                Fh=F_H, h0=H0, PW=W, PH=H + 90, HOR=HOR, ZF=ZF, seaZ=41.0 if world == "earth" else 1e6,
                c1=[float(min(x * 1.28, 1.0)) for x in c1], c2=[float(min(x * 1.18, 1.0)) for x in c2], c3=C3[world], shadowOpacity=0.5,
                seaCol=sea_col, fig=dict(suit=[0.10, 0.105, 0.12], shell=[0.16, 0.165, 0.18]), rocks=ROCKS.get(world), life=life, spheres=SPHERES)


# ---------------- camera ----------------
def hermite(ts, vals, t):
    ts = np.asarray(ts, float)
    V = np.asarray(vals, float)
    if t <= ts[0]:
        return V[0] + (V[1] - V[0]) / (ts[1] - ts[0]) * (t - ts[0])
    if t >= ts[-1]:
        return V[-1] + (V[-1] - V[-2]) / (ts[-1] - ts[-2]) * (t - ts[-1])
    i = int(np.clip(np.searchsorted(ts, t, side="right") - 1, 0, len(ts) - 2))
    def tan(k):
        a, b = max(k - 1, 0), min(k + 1, len(ts) - 1)
        return (V[b] - V[a]) / (ts[b] - ts[a])
    h = ts[i + 1] - ts[i]
    s = (t - ts[i]) / h
    h00, h10, h01, h11 = 2 * s**3 - 3 * s**2 + 1, s**3 - 2 * s**2 + s, -2 * s**3 + 3 * s**2, s**3 - s**2
    return h00 * V[i] + h10 * h * tan(i) + h01 * V[i + 1] + h11 * h * tan(i + 1)


def orbit(deg, r, h, around=(0.0, 0.0)):
    a = math.radians(deg)
    return (around[0] + r * math.sin(a), h, around[1] - r * math.cos(a))


class CamPath:
    walker_x = 0.0
    """Keys: (t, pos, look, hfov_deg, focus (metres, or 'fig'/'helmet'/'far'), coc) relative to the figure's mark."""
    def __init__(self, keys):
        self.k = keys
        self.ts = [k[0] for k in keys]

    def at(self, t, fig_offset=(0.0, 0.0)):
        pos = FIG_PY + hermite(self.ts, [k[1] for k in self.k], t)
        look = FIG_PY + hermite(self.ts, [k[2] for k in self.k], t)
        hf = float(hermite(self.ts, [k[3] for k in self.k], t))
        coc = float(max(0.0, hermite(self.ts, [k[5] for k in self.k], t)))
        i = int(np.clip(np.searchsorted(self.ts, t, side="right") - 1, 0, len(self.ts) - 2))
        e = (t - self.ts[i]) / (self.ts[i + 1] - self.ts[i])
        e = min(max(e, 0), 1)
        e = e * e * (3 - 2 * e)
        fa, fb = self.focus(self.k[i][4], pos), self.focus(self.k[i + 1][4], pos)
        fd = math.exp(math.log(fa) * (1 - e) + math.log(fb) * e)
        return dict(pos=pos, look=look, hfov=math.radians(hf), fd=fd, coc=coc)

    @staticmethod
    def focus(kind, pos):
        if isinstance(kind, (int, float)):
            return float(kind)
        tgt = {"fig": FIG_PY + [0, 1.0, 0], "helmet": FIG_PY + [0, 1.62, 0], "far": FIG_PY + [0, 0, 400.0], "feet": FIG_PY + [0, 0.1, 0],
               "walker": FIG_PY + [CamPath.walker_x, 1.0, 0]}[kind]
        return max(0.3, float(np.linalg.norm(tgt - pos)))


def cam_basis(c):
    d = np.asarray(c["look"], float) - c["pos"]
    yaw = math.atan2(d[0], d[2])
    pitch = math.atan2(d[1], math.hypot(d[0], d[2]))
    fwd = np.array([math.cos(pitch) * math.sin(yaw), math.sin(pitch), math.cos(pitch) * math.cos(yaw)])
    right = np.array([math.cos(yaw), 0.0, -math.sin(yaw)])
    up = np.cross(fwd, right) * -1
    up = np.array([-math.sin(pitch) * math.sin(yaw), math.cos(pitch), -math.sin(pitch) * math.cos(yaw)])
    fpx = (W / 2) / math.tan(c["hfov"] / 2)
    return fwd, right, up, fpx


def proj(c, P):
    fwd, right, up, fpx = cam_basis(c)
    v = np.asarray(P, float) - c["pos"]
    z = v @ fwd
    if z < 0.05:
        return None
    return np.array([W / 2 + (v @ right) / z * fpx, H / 2 - (v @ up) / z * fpx])


def motion_px(path_fn, t, probes):
    a, b = path_fn(t - 0.25 / FPS), path_fn(t + 0.25 / FPS)
    m = 0.0
    for P in probes:
        pa, pb = proj(a, P), proj(b, P)
        if pa is not None and pb is not None and -300 < pa[0] < W + 300 and -300 < pa[1] < H + 300:
            m = max(m, float(np.hypot(*(pa - pb))))
    return m


# ---------------- per-frame state ----------------
def sun_dir(el, az):
    return [math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az)]


def world_state(ch, tau, cam, pose=None, life_t=None, fig_visible=True):
    world = ch["world"]
    w = film.WORLDS[world]
    el, az = film.sun_at(ch, tau)
    P = film.sky_params(ch, tau)
    P.update(camMode=2, horizonY=0.0, pxAng=float(cam["hfov"] / W), sunGain=0.0,
             starAmt=float(w["stars"]) * 0.6, sunRad=w["sun_rad"] if world != "venus" else 0.0)
    if world == "venus":
        P["sheet"] = [0.35, 3.0, 0.25, 1]; P["sheetCol"] = [0.9, 0.7, 0.45]
    elif world == "titan":
        P["sheet"] = [0.11, 2.0, 0.18, 2]; P["sheetCol"] = [0.85, 0.55, 0.25]
    elif world == "uranus":
        P["sheet"] = [0.12, 6.0, 0.6, 3]; P["sheetCol"] = [0.9, 1.0, 1.0]
    if world == "pluto":
        P["bandPhase"] = tau * 0.35
    R = w["sun_rad"]
    vis = float(np.clip((el + R) / (2 * R), 0, 1)) if world != "venus" else 0.0
    L = CP.light_level(ch, tau, el, vis)
    night = np.asarray(w["night"])
    gain = w["base_gain"] * (night + (1 - night) * L)
    if world == "earth":
        k = float(np.clip(1 - el / 0.06, 0, 1)) * L
        gain = gain * (1 - k + k * np.array([1.0, 0.93, 0.84]))
    skyc, horc = SKYCOL[world]
    hc = float(cam["pos"][1])
    HAZE = dict(earth=0.45, mars=0.85, titan=0.9, venus=0.9, pluto=0.35, uranus=0.6)
    hz = HAZE.get(world, 0.0)
    fog_amt = max(float(np.clip((hc - 2.0) / 28.0, 0, 1)) * 0.55, hz * 0.8)
    if pose is None:
        pose = rig.pose_at(ch["n"], tau, film.project(el, az))
    disk = [1.0, 1.0, 1.0]
    if w["P"].get("hasAtm"):
        P0 = dict(film.BASE); P0.update(w["P"])
        tr = CP.trans_np(P0, max(el, -0.01))
        tcol = tr / max(tr.max(), 1e-6)
        disk = [float(x) for x in np.clip((0.72 + 0.28 * tcol) ** 0.8 * np.array(CP.SUNSTYLE.get(world, {"core": (1, 1, 1)})["core"]), 0, 1)]
    hzc = np.asarray(horc) * (0.35 + 0.65 * L)
    st = dict(mode="world", _world=world, sunGlare=float(CP.SUNSTYLE.get(world, {"glare": (0, 0)})["glare"][1]) * vis, t=float(tau), haze=dict(col=[float(x) for x in hzc], amt=float(hz)), sunDisk=disk if world != "venus" else [0, 0, 0], starVis=float(1 - L) * 0.7 + 0.3, cam=dict(pos=[float(x) for x in cam["pos"]], look=[float(x) for x in cam["look"]], hfov=float(cam["hfov"]),
              vfov=math.degrees(2 * math.atan(math.tan(cam["hfov"] / 2) * H / W))),
              sky={k: (list(map(float, v)) if isinstance(v, (list, tuple, np.ndarray)) else float(v)) for k, v in P.items()},
              sunDir=sun_dir(el, az),
              terr=dict(gain=[float(x) for x in gain], sunCol=list(w["rim"]), ambCol=list(skyc), fogCol=[float(x) for x in np.asarray(horc) * (0.35 + 0.65 * L)], fogAmt=fog_amt, lightK=float(0.35 + 0.65 * L), wForce=0.0),
              light=dict(sun=float(3.2 * (vis if w["airless"] else max(vis, 0.0) * 0.8 + 0.2 * L)), sunCol=list(w["rim"]),
                         sky=[float(x) * (0.25 + 0.75 * L) for x in skyc], ground=[float(x) * 0.9 * (0.15 + 0.85 * L) for x in (np.asarray(gain) * (PLATE_MEAN.get(world) or horc))],
                         hemi=0.55 if not w["airless"] else 0.6,
                         fill=float(0.9 * motion.ss((4.5 - float(np.linalg.norm(np.asarray(cam["pos"]) - (FIG_PY + [0, 1.4, 0])))) / 3.0)), shadow=float(w["shadow"] * vis * 0.9 + 0.05)),
              fig=dict(visible=fig_visible, pose={k: float(v) for k, v in pose.items()}, suit=[0.10, 0.105, 0.12]),
              life=life_state(world, tau if life_t is None else life_t, cam, L))
    return st


def life_state(world, t, cam, L):
    d = {}
    if world == "earth":
        d["birds"] = [[-120 + t * 6.5 * sc + i * 9, 32 + 3 * math.sin(t * 0.5 + i), 230 + i * 25, 1.1 * sc, math.sin(t * 6 * (1 + 0.1 * i) + i)]
                      for i, sc in enumerate((0.9, 0.75, 0.8, 0.6))]
    if world == "triton":
        d["plume"] = dict(pos=[650, 70, 1900], size=[110, 140])
    if world == "mars":
        d["devil"] = dict(pos=[520 + 8 * math.sin(t * 0.05) + t * 0.6, 50, 950], size=[60, 100])
        c = np.asarray(cam["pos"]) + (np.asarray(cam["look"]) - cam["pos"]) / max(np.linalg.norm(np.asarray(cam["look"]) - cam["pos"]), 1e-3) * 5.0
        d["parts"] = dict(kind="dust", center=[float(c[0]), 0.0, float(c[2])], box=[22, 2.2, 22], wind=2.6, col=[0.80 * (0.4 + 0.6 * L), 0.58 * (0.4 + 0.6 * L), 0.42 * (0.4 + 0.6 * L)], alpha=0.35, size=0.03)
    if world == "titan":
        c = np.asarray(cam["pos"])
        d["parts"] = dict(kind="drizzle", center=[float(c[0]), 0.0, float(c[2]) + 6], box=[24, 9, 24], wind=0, col=[0.95, 0.72, 0.45], alpha=0.22, size=0.035)
    if world == "europa":
        d["parts"] = dict(kind="sparkle", center=[0.0, 0.02, ZF], box=[26, 0.05, 26], wind=0, col=[0.85, 0.92, 1.0], alpha=0.55 * (0.3 + 0.7 * L), size=0.04)
    return d


# ---------------- the pipe: node renderer -> HUD/grain -> ffmpeg ----------------
GRAIN = [np.random.default_rng(3 + i).integers(-2, 3, (H, W, 1)).astype(np.int16) for i in range(4)]


def run_pipe(cfg_world, frames, out, post=None, crf=16):
    """frames: list of frame dicts (sub-states...). post(i, frame uint8 HxWx3) -> uint8 for HUD."""
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tag = out.stem
    cfgp = S / "jobs3d" / f"{tag}-cfg.json"
    jp = S / "jobs3d" / f"{tag}-frames.jsonl"
    cfgp.parent.mkdir(parents=True, exist_ok=True)
    cfgp.write_text(json.dumps(dict(texDir=str(TEX), page=page_cfg(cfg_world))))
    with open(jp, "w") as f:
        for fr in frames:
            f.write(json.dumps(fr["fs"], separators=(",", ":")) + "\n")
    node = subprocess.Popen(["node", str(film.HERE / "oo3d" / "render3d.mjs"), str(cfgp), str(jp)], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-x264-params", "aq-mode=3:deblock=-1,-1", "-threads", "2",
                            "-pix_fmt", "yuv420p", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                            "-color_range", "tv", "-movflags", "+faststart", str(out) + ".part.mp4"], stdin=subprocess.PIPE)
    n = W * H * 3
    t0 = time.time()
    for i, fr in enumerate(frames):
        buf = node.stdout.read(n)
        if len(buf) < n:
            raise SystemExit(f"renderer stopped at frame {i}")
        img = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        if post is not None:
            img = post(fr, img)
        else:
            img = np.clip(img.astype(np.int16) + GRAIN[i % 4], 0, 255).astype(np.uint8)
        enc.stdin.write(img.tobytes())
        if i % 60 == 0:
            print(f"{tag}: {i}/{len(frames)} {(time.time() - t0) / (i + 1):.2f} s/frame", flush=True)
    enc.stdin.close()
    if enc.wait() != 0 or node.wait() != 0:
        raise SystemExit("encode/render failed")
    Path(str(out) + ".part.mp4").rename(out)
    print("wrote", out, f"{time.time() - t0:.0f} s")


def frame_job(state_fn, t, probes, cam_fn, force_k=None):
    """Adaptive sub-frames over a 180-degree shutter (<= ~4 px between sub-frames, temporal max)."""
    px = max(motion_px(cam_fn, t, probes), motion_px(cam_fn, t - 1 / FPS, probes), motion_px(cam_fn, t + 1 / FPS, probes))
    K = force_k or int(np.clip(math.ceil(px / 4.0), 1, 12))
    subs = [state_fn(t + ((s + 0.5) / K - 0.5) * (0.5 / FPS)) if K > 1 else state_fn(t) for s in range(K)]
    center = subs[K // 2] if K > 1 else subs[0]
    c = cam_fn(t)
    return dict(fs=dict(subs=subs, center=center, dof=dict(fd=float(c["fd"]), coc=float(c["coc"])), bloom=0.35,
                        env=bool(c.get("env", False))), K=K, px=px)


# ---------------- test: close-up orbit around the astronaut on Mars ----------------
TEST_KEYS = CamPath([
    (-1.0, (3.4, 2.2, -6.5), (0.0, 1.0, 0.0), 40, "fig", 6),
    (0.0, (2.8, 1.7, -5.0), (0.0, 0.9, 0.0), 40, "fig", 7),
    (2.2, (1.2, 0.45, -1.7), (0.0, 0.8, 0.0), 44, "fig", 14),
    (4.4, (-1.5, 0.7, -1.3), (0.0, 0.9, 0.2), 42, "helmet", 16),
    (6.6, (-2.2, 1.1, 1.2), (0.0, 1.1, 0.0), 40, "helmet", 16),
    (8.8, (-0.4, 1.4, 2.4), (0.0, 1.35, 0.0), 34, "helmet", 18),
    (11.0, (1.9, 0.9, 1.5), (0.0, 1.0, 0.0), 40, "fig", 14),
    (13.0, (3.2, 2.2, -1.5), (0.0, 0.9, 1.0), 44, "fig", 10),
    (15.0, (4.5, 4.0, -7.5), (0.0, 0.8, 3.0), 48, "far", 5),
    (16.0, (5.0, 4.6, -9.0), (0.0, 0.8, 4.0), 48, "far", 4),
])


def test():
    ch = film.CHAPTERS[3]
    probes = [FIG_PY + [0, 1.6, 0], FIG_PY + [0, 0.9, 0], FIG_PY + [1.5, 0, -1.5], FIG_PY + [-1.5, 0, 1.5], FIG_PY + [0, 0, -4]]
    cam_fn = lambda t: dict(TEST_KEYS.at(t), env=True)                              # noqa: E731
    def st(t):
        tau = 9.0 + t
        return world_state(ch, tau, cam_fn(t))
    frames = []
    for i in range(int(15 * FPS)):
        frames.append(frame_job(st, i / FPS, probes, cam_fn))
    print("K mean", np.mean([f["K"] for f in frames]), "max", max(f["K"] for f in frames))
    out = S / "test3d" / "upgrade-test.mp4"
    run_pipe("mars", frames, out)
    R = S.parent / "review"
    R.mkdir(exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-vf", "scale=1280:720:flags=lanczos", "-c:v", "libx264", "-preset", "slow",
                    "-crf", "22", "-movflags", "+faststart", str(R / "OO-upgrade-TEST-720p.mp4")], check=True)


def test_stills(ts):
    ch = film.CHAPTERS[3]
    probes = [FIG_PY + [0, 1.6, 0]]
    cam_fn = lambda t: dict(TEST_KEYS.at(t), env=True)                              # noqa: E731
    frames = [frame_job(lambda t: world_state(ch, 9.0 + t, cam_fn(t)), t, probes, cam_fn, force_k=1) for t in ts]
    out = S / "test3d" / "stills.mp4"
    run_pipe("mars", frames, out, crf=12)
    for k, t in enumerate(ts):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-vf", f"select=eq(n\\,{k})", "-frames:v", "1", str(S / "test3d" / f"still-{t:05.2f}.png")], check=True)
    print("stills", ts)


# ---------------- the film: per-chapter camera choreography ----------------
HOME = ((0.0, 0.72, -30.2), (0.0, -0.36, 0.0), 20, "fig", 1.5)


def landing(theta0=150.0):
    """Descending ~120-180 degree orbit from altitude into the chapter (tau 1.5 -> ~6)."""
    return [(1.5, orbit(theta0, 48, 30), (0, 1.0, 0), 50, "fig", 2),
            (3.2, orbit(theta0 - 60, 20, 8), (0, 1.0, 0), 44, "fig", 4),
            (5.0, orbit(theta0 - 115, 10, 2.4), (0, 1.1, 1.0), 36, "fig", 5)]


def sun_look(ch, tau, dist=60.0):
    el, az = film.sun_at(ch, tau)
    return (dist * math.cos(el) * math.sin(az), dist * math.sin(el) + 0.8, dist * math.cos(el) * math.cos(az))


def chapter_keys(n):
    ch = film.CHAPTERS[n]
    L = lambda tau, d=60.0: sun_look(ch, tau, d)                 # noqa: E731
    K = {
        0: [(-2.0, (-2.4, 0.32, -7.5), (0.6, 0.8, 3.0), 42, "walker", 6),
            (0.0, (-2.0, 0.34, -7.0), (0.7, 0.9, 3.0), 40, "walker", 7),
            (3.0, (-1.4, 0.40, -6.2), (0.8, 1.0, 3.0), 40, "walker", 8),
            (6.0, (-0.9, 0.60, -4.6), (0.6, 1.1, 4.0), 40, "walker", 9),
            (8.6, (0.62, 1.26, -1.65), (-0.3, 1.9, 6.0), 38, "helmet", 18),
            (11.4, (-1.05, 1.05, -2.6), (0.8, 1.4, 12.0), 40, "far", 16),
            (14.8, (-2.3, 1.45, -11.5), (0.8, 1.7, 30.0), 46, "fig", 5),
            (17.5, (-2.6, 1.6, -14.0), (0.9, 1.8, 30.0), 46, "fig", 4)],
        1: landing(150) + [
            (7.5, (0.6, 0.8, -20.0), (0.0, 0.8, 10.0), 26, "fig", 3),
            (11.5, (1.0, 1.3, -3.0), (0.0, 1.5, 10.0), 32, "helmet", 10),
            (14.0, (-2.9, 1.3, -1.2), (0.0, 1.5, 0.0), 32, "helmet", 10),
            (16.5, (-2.4, 1.4, 2.4), (0.0, 1.55, 0.0), 30, "helmet", 12),
            (22.0, (-0.35, 1.62, 0.80), (0.0, 1.62, 0.0), 28, "helmet", 14),
            (27.0, (3.4, 1.0, -2.6), (0.0, 1.2, 0.5), 36, "fig", 6),
            (34.0, (1.5, 0.5, -14.0), (0.3, 1.0, 30.0), 34, "far", 5),
            (44.0, (0.8, 0.8, -24.0), L(47), 18, "far", 2),
            (55.0, (0.6, 0.8, -20.0), L(52), 16, "far", 2),
            (58.5, (0.6, 0.8, -19.0), L(55), 16, "far", 2)],
        2: landing(140) + [
            (7.5, (3.5, 0.3, -5.5), (0.0, 0.9, 4.0), 36, "fig", 10),
            (14.0, (1.5, 0.5, -3.0), (0.0, 1.2, 2.0), 36, "fig", 10),
            (26.0, (1.0, 9.0, -7.0), (0.0, 0.5, 6.0), 44, "fig", 4),
            (38.0, (-3.0, 18.0, -12.0), (0.0, 0.0, 10.0), 48, "far", 2),
            (48.0, (-4.5, 1.2, -1.0), (0.0, 1.5, 3.0), 34, "helmet", 10),
            (58.5, (-4.0, 1.0, -2.5), (0.0, 1.4, 4.0), 36, "helmet", 8)],
        3: landing(155) + [
            (7.5, (3.0, 0.9, -5.0), (0.0, 0.7, 0.0), 36, "fig", 6),
            (11.0, (2.6, 0.25, -2.4), (0.2, 0.6, 0.5), 40, "fig", 16),
            (17.0, (-2.6, 0.25, -2.0), (0.2, 0.7, 1.0), 40, "fig", 16),
            (23.0, (-2.2, 0.9, -2.2), (0.3, 1.2, 3.0), 38, "helmet", 12),
            (31.0, (0.6, 1.0, -1.8), (0.2, 2.2, 8.0), 36, "far", 12),
            (44.0, (0.4, 0.8, -16.0), L(47), 24, "far", 5),
            (56.0, (0.4, 0.8, -10.0), L(50), 16, "far", 3),
            (58.5, (0.4, 0.8, -9.5), L(52), 16, "far", 3)],
        4: landing(160) + [
            (7.5, (1.2, 0.5, -3.5), (0.0, 1.3, 0.0), 38, "fig", 8),
            (12.0, (0.6, 0.45, -2.2), (-1.77, 2.46, 25.63), 40, "far", 12),
            (20.0, (-2.0, 1.2, -4.5), (-0.5, 2.5, 15.0), 40, "fig", 8),
            (32.0, (2.5, 1.0, -6.0), (0.0, 1.5, 15.0), 40, "fig", 6),
            (44.0, (0.5, 0.35, -5.0), L(54, 30), 30, "fig", 8),
            (54.0, (0.4, 0.35, -4.0), L(54, 30), 28, "far", 10),
            (58.5, (0.35, 0.35, -3.6), L(54, 30), 27, "far", 10)],
        5: landing(145) + [
            (7.5, (1.5, 0.8, -6.0), (0.5, 0.9, 3.0), 38, "fig", 6),
            (12.5, (1.0, 0.3, -1.2), (0.5, 0.5, 6.0), 40, "fig", 14),
            (22.0, (0.0, 0.25, 4.0), (0.0, 0.3, 40.0), 40, "far", 10),
            (32.0, (0.0, 0.35, 12.0), (0.0, 0.2, 60.0), 40, "far", 8),
            (42.0, (3.0, 1.2, 9.0), (0.5, 0.6, 2.6), 36, "fig", 8),
            (52.0, (2.0, 2.0, -6.0), (0.5, 0.6, 6.0), 40, "fig", 5),
            (58.5, (1.8, 2.2, -8.0), (0.5, 0.6, 8.0), 40, "fig", 4)],
        6: landing(150) + [(7.0 + 51.5 * k / 12, orbit(15 - 360 * k / 12, 7.0, 1.6 + 0.3 * math.sin(k)), (0, 1.1, 0), 40, "fig", 4) for k in range(13)],
        7: landing(150) + [
            (7.5, (1.8, 1.1, -4.0), (0.0, 1.2, 0.0), 36, "fig", 6),
            (13.0, (0.6, 1.3, -1.4), (-3.48, 3.92, 23.12), 34, 1.6, 14),
            (22.0, (-0.4, 1.2, -6.0), (-2.0, 4.5, 20.0), 44, "far", 8),
            (32.0, (2.0, 1.0, -12.0), (0.0, 2.0, 30.0), 40, "fig", 5),
            (46.0, (0.3, 0.75, -24.0), (0.0, 0.2, 10.0), 22, "fig", 2),
            (58.5, (0.3, 0.75, -22.0), (0.0, 0.2, 10.0), 21, "fig", 2)],
        8: landing(150) + [
            (7.5, (2.0, 1.4, -5.0), (0.0, 1.4, 0.0), 36, "fig", 6),
            (14.0, (-2.5, 1.3, -3.0), (0.0, 1.6, 2.0), 36, "helmet", 8),
            (22.0, (0.5, 1.3, -6.0), L(30), 34, "far", 6),
            (40.0, (0.7, 0.62, -3.2), L(40), 24, "far", 8),
            (52.0, (0.5, 0.55, -2.0), L(48), 20, "far", 6),
            (58.5, (0.45, 0.55, -1.7), L(52), 19, "far", 6)],
        9: landing(150) + [
            (7.0, (3.0, 0.32, -12.0), (0.6, 0.6, 30.0), 42, "far", 8),
            (11.0, (0.9, 1.0, -2.2), (-0.3, 1.3, 6.0), 38, "helmet", 14),
            (15.0, (-1.2, 0.8, -2.4), (0.8, 1.0, 12.0), 40, "far", 16),
            (22.0, (-2.0, 1.4, -12.0), (0.8, 1.4, 30.0), 46, "fig", 4),
            (40.0, (-2.4, 1.8, -16.0), (0.9, 1.6, 30.0), 48, "fig", 3),
            (48.0, (-2.6, 2.0, -18.0), (0.9, 1.6, 30.0), 48, "fig", 3)],
    }[n]
    return CamPath(K)


_PATHS = {}


def chapter_cam(n, tau, pose=None):
    if n not in _PATHS:
        _PATHS[n] = chapter_keys(n)
    if n == 0:
        CamPath.walker_x = rig.keyed(0, tau)["x"]
    c = _PATHS[n].at(tau)
    if n == 0:                                    # the cold open tracks the walk-in, then hands off to the signature move
        wgt = 1 - motion.ss((tau - 6.0) / 2.6)
        c["pos"] = c["pos"] + np.array([CamPath.walker_x * wgt, 0, 0])
        c["look"] = c["look"] + np.array([CamPath.walker_x * wgt, 0, 0])
    return aim(n, tau, c)


AIM_OFF = {5: (17.0, 41.0)}                     # intentional moments away from the figure


def soft(u, lim=0.55, room=0.25):
    a = abs(u)
    if a <= lim:
        return u
    return math.copysign(lim + room * math.tanh((a - lim) / room), u)


def aim(n, tau, c):
    """Keep the astronaut in frame: a smooth (C1) soft clamp of its screen position, by turning the camera."""
    k = rig.keyed(n, tau)
    F = FIG_PY + np.array([k["x"], 1.0 + k["pelvis"] * 0.7, k["z"]])
    d = float(np.linalg.norm(F - c["pos"]))
    wgt = motion.ss((d - 2.4) / 1.6)
    if n in AIM_OFF:
        a0, a1 = AIM_OFF[n]
        wgt *= 1 - motion.ss((tau - a0) / 1.5) * (1 - motion.ss((tau - a1 + 1.5) / 1.5))
    if wgt <= 1e-4:
        return c
    fwd, right, up, fpx = cam_basis(c)
    v = F - c["pos"]
    z = v @ fwd
    if z <= 0.1:
        return c
    tx, ty = math.tan(c["hfov"] / 2), math.tan(c["hfov"] / 2) * H / W
    ux, uy = (v @ right) / z / tx, (v @ up) / z / ty
    ux2, uy2 = soft(ux, 0.55, 0.25), soft(uy + 0.1, 0.6, 0.22) - 0.1
    dyaw = (math.atan(ux * tx) - math.atan(ux2 * tx)) * wgt
    dpit = (math.atan(uy * ty) - math.atan(uy2 * ty)) * wgt
    dl = c["look"] - c["pos"]
    yaw = math.atan2(dl[0], dl[2]) + dyaw
    pit = math.atan2(dl[1], math.hypot(dl[0], dl[2])) + dpit
    r = float(np.linalg.norm(dl))
    c["look"] = c["pos"] + r * np.array([math.cos(pit) * math.sin(yaw), math.sin(pit), math.cos(pit) * math.cos(yaw)])
    return c


def lift_cam(n, f):
    """Lift-off from chapter n: keep moving, rise and tilt up into the sky (f = 0..1.6 s into the flight)."""
    ch = film.CHAPTERS[n]
    t0 = ch["dur"] - motion.FLIGHT_PRE
    c0 = chapter_cam(n, t0)
    c1 = chapter_cam(n, t0 - 1 / FPS)
    v = (c0["pos"] - c1["pos"]) * FPS
    u = max(f, 0.0)
    pos = c0["pos"] + v * u * (1 - 0.3 * u) + np.array([0.0, 16.0 * (u / 1.6) ** 2.2, 0.0])
    d0 = c0["look"] - c0["pos"]
    yaw = math.atan2(d0[0], d0[2])
    p0 = math.atan2(d0[1], math.hypot(d0[0], d0[2]))
    e = motion.ss(u / 1.6)
    pitch = p0 + (math.radians(70) - p0) * e
    look = pos + np.array([math.cos(pitch) * math.sin(yaw), math.sin(pitch), math.cos(pitch) * math.cos(yaw)]) * 10
    return dict(pos=pos, look=look, hfov=c0["hfov"] + (math.radians(55) - c0["hfov"]) * e, fd=400.0, coc=c0["coc"] * (1 - e))


def space_state(a_w, b_w, f):
    hf = math.radians(52)
    fpx = (W / 2) / math.tan(hf / 2)
    vf = math.degrees(2 * math.atan(math.tan(hf / 2) * H / W))
    def dirang(az_deg, el_deg):
        a, e = math.radians(az_deg), math.radians(el_deg)
        return [math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)]
    bodies = []
    pitch = math.radians(38) * (1 - motion.ss((f - 1.3) / 0.9))
    u = (f - 1.2) / 2.0
    if 0 <= u <= 1.05:
        ang = math.radians(42) * math.exp(-3.0 * min(u, 1))
        e = motion.ss(u)
        elc = -(math.degrees(ang) + 6) - 8 * e
        al = motion.ss((f - 1.25) / 0.3) * (1 - motion.ss((u - 0.8) / 0.2))
        bodies += _with_parent(a_w, dirang(-14 * e, elc), ang, al, f)
    v = (f - 2.3) / 1.7
    if 0 <= v <= 1.0:
        ang = math.radians(0.6) * math.exp(math.log(75) * v)
        e = motion.ss(v)
        elc = 8 * (1 - e) - (math.degrees(ang) + 2) * e ** 1.5
        bodies += _with_parent(b_w, dirang(12 * (1 - e), elc), ang, motion.ss(v / 0.12), f + 1.0)
    ra, rb = motion.sun_px(a_w), motion.sun_px(b_w)
    r = math.exp(math.log(ra) + (math.log(rb) - math.log(ra)) * motion.ss((f - 2.0) / 2.0))
    return dict(mode="space", t=float(f), space=dict(vfov=vf, pitch=pitch, travel=0.35 * motion.ss((f - 1.2) / 3.0), bodies=bodies,
                sunDir=dirang(26, 15), sunAng=math.atan(r / fpx), sunAlpha=motion.ss((f - 1.2) / 0.4)))


def _with_parent(world, d, ang, alpha, spin):
    out = []
    if world in motion.PARENT:
        pw, k, (ox, oy) = motion.PARENT[world]
        az = math.atan2(d[0], d[2]) + ox * ang * 3.2
        el = math.asin(d[1]) - oy * ang * 3.2
        out.append(dict(name=pw, dir=[math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az)], ang=min(ang * k, 1.4), alpha=alpha, spin=spin * 0.03))
    out.append(dict(name=motion.SPHERE[world], dir=d, ang=ang, alpha=alpha, spin=spin * 0.06))
    return out


def framing_report():
    bad = []
    for c in film.CHAPTERS:
        for k in range(int(c["dur"] * 2)):
            tau = k / 2
            T = c["start"] + tau
            st, cam = global_state(T)
            if st["mode"] != "world":
                continue
            p = st["fig"]["pose"]
            hp = proj(cam, FIG_PY + [p["x"], 1.2 + p["pelvis"], p["z"]])
            if hp is None or not (-0.05 * W < hp[0] < 1.05 * W and -0.05 * H < hp[1] < 1.05 * H):
                bad.append((c["n"], tau, None if hp is None else [int(hp[0]), int(hp[1])]))
    for b in bad:
        print("figure off-frame", b)
    print(len(bad), "samples off-frame")


def probes_for(pose):
    base = FIG_PY + np.array([pose["x"], 0, pose["z"]])
    return [base + [0, 1.6, 0], base + [0, 0.9, 0], base + [1.5, 0, -1.5], base + [-1.5, 0, 1.5], base + [0, 0, -4], base + [0, 0, 30], base + [8, 0, 8]]


def global_state(T):
    """(state dict, camera dict) at global time T: world / space / mix during flights."""
    ch = film.chapter_at(T)
    tau = T - ch["start"]
    for c in film.CHAPTERS[1:]:
        f = T - (c["start"] - motion.FLIGHT_PRE)
        if 0 <= f < 4.2:
            a = film.CHAPTERS[c["n"] - 1]
            if f < 1.2:
                cam = lift_cam(a["n"], f)
                return world_state(a, a["dur"] - motion.FLIGHT_PRE + f, cam), cam
            if f < 1.6:
                cam = lift_cam(a["n"], f)
                wa = world_state(a, a["dur"] - motion.FLIGHT_PRE + f, cam)
                return dict(mode="mix", a=wa, b=space_state(a["world"], c["world"], f), mixB=motion.ss((f - 1.2) / 0.4)), dict(cam, coc=0.0)
            if f < 3.8:
                sp = space_state(a["world"], c["world"], f)
                return sp, dict(pos=np.zeros(3), look=np.array([0, 0, 1.0]), hfov=math.radians(52), fd=400.0, coc=0.0)
            cam = chapter_cam(c["n"], f - motion.FLIGHT_PRE)
            wb = world_state(c, f - motion.FLIGHT_PRE, cam)
            return dict(mode="mix", a=wb, b=space_state(a["world"], c["world"], f), mixB=1 - motion.ss((f - 3.8) / 0.4)), dict(cam, coc=0.0)
    cam = chapter_cam(ch["n"], tau)
    return world_state(ch, tau, cam), cam


def film_frame(i):
    T = i / FPS
    st, cam = global_state(T)
    ch = film.chapter_at(T)
    if st["mode"] == "world":
        pose = st["fig"]["pose"]
        cam_fn = lambda t: global_state(t)[1]                        # noqa: E731
        probes = probes_for(pose)
        px = max(motion_px(cam_fn, T, probes), motion_px(cam_fn, T - 1 / FPS, probes), motion_px(cam_fn, T + 1 / FPS, probes))
        K = int(np.clip(math.ceil(px / 4.0), 1, 10))
    else:
        K = 2 if st["mode"] == "mix" else 1
    subs = [global_state(T + ((s + 0.5) / K - 0.5) * (0.5 / FPS))[0] for s in range(K)] if K > 1 else [st]
    near = st["mode"] == "world" and float(np.linalg.norm(np.asarray(cam["pos"]) - (FIG_PY + [0, 1.6, 0]))) < 6.0
    return dict(fs=dict(subs=subs, center=subs[K // 2], dof=dict(fd=float(cam["fd"]), coc=float(cam["coc"])), bloom=0.35, env=bool(near)), K=K, T=T, ch=ch["n"])


def hud_post(fr, img):
    T = fr["T"]
    ch = film.chapter_at(T)
    f = img.astype(np.float32) / 255.0
    if ch.get("strip"):
        CP.draw_strip(f, T - ch["start"], ch, CP.HUDC)
    hud.draw(f, T, CP.HUDC)
    if T > film.TOTAL - film.END_FADE:
        f *= 1 - CP.ease((T - (film.TOTAL - film.END_FADE)) / film.END_FADE)
    i = int(round(T * FPS))
    return np.clip(f * 255 + 0.5 + GRAIN[i % 4], 0, 255).astype(np.uint8)


def seg3d(n, t_from=None, t_to=None, out=None):
    c = film.CHAPTERS[n]
    a = c["start"] if t_from is None else t_from
    b = c["start"] + c["dur"] if t_to is None else t_to
    i0, i1 = int(round(a * FPS)), int(round(b * FPS))
    frames = [film_frame(i) for i in range(i0, i1)]
    Ks = [f["K"] for f in frames]
    print(f"seg {n}: {len(frames)} frames, K mean {np.mean(Ks):.2f} max {max(Ks)}", flush=True)
    # every world frame of a segment belongs to its own chapter's world (lift-offs and landings included); space frames need no world
    run_pipe(c["world"], frames, Path(out or (S / "seg3d" / f"seg{n:02d}.mp4")), post=hud_post)


def stills3d(ts):
    by = {}
    for T in ts:
        by.setdefault(film.chapter_at(T)["n"], []).append(T)
    (S / "stills3d").mkdir(parents=True, exist_ok=True)
    for n, tt in by.items():
        frames = []
        for T in tt:
            fr = film_frame(int(round(T * FPS)))
            fr["fs"]["subs"] = [fr["fs"]["center"]]
            frames.append(fr)
        out = S / "stills3d" / f"tmp-{n}.mp4"
        run_pipe(film.CHAPTERS[n]["world"], frames, out, post=hud_post, crf=12)
        for k, T in enumerate(tt):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-vf", f"select=eq(n\\,{k})", "-frames:v", "1", str(S / "stills3d" / f"s-{T:06.2f}.png")], check=True)
    print("stills", ts)


def camlog3d():
    rows = []
    prev = pv = None
    worst = 0
    for i in range(int(film.TOTAL * FPS)):
        st, cam = global_state(i / FPS)
        if st["mode"] != "world":
            prev = pv = None
            continue
        p = np.asarray(cam["pos"], float)
        if prev is not None:
            v = (p - prev) * FPS
            if pv is not None:
                acc = float(np.linalg.norm((v - pv) * FPS))
                rows.append((i, float(np.linalg.norm(v)), acc))
            pv = v
        prev = p
    sp = np.array([r[1] for r in rows])
    ac = np.array([r[2] for r in rows])
    jerk = np.abs(np.diff(ac))
    (S / "seg3d").mkdir(parents=True, exist_ok=True)
    (S / "seg3d" / "camera-log.json").write_text(json.dumps(rows))
    print(f"world frames {len(rows)}: speed max {sp.max():.1f} m/s, accel max {ac.max():.1f} m/s2, p99 accel step {np.percentile(jerk, 99):.2f}, max step {jerk.max():.2f}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "textures":
        export_textures()
    elif a[0] == "test":
        test()
    elif a[0] == "seg":
        fr_ = float(a[a.index("--from") + 1]) if "--from" in a else None
        to_ = float(a[a.index("--to") + 1]) if "--to" in a else None
        seg3d(int(a[1]), fr_, to_, a[a.index("--out") + 1] if "--out" in a else None)
    elif a[0] == "stills":
        stills3d([float(x) for x in a[1:]])
    elif a[0] == "framing":
        framing_report()
    elif a[0] == "camlog":
        camlog3d()
    elif a[0] == "teststills":
        test_stills([float(x) for x in a[1:]])
