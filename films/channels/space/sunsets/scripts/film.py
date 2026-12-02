"""The Same Sunset on Every Planet: the film's single source of truth (timeline, worlds, sun paths, HUD, voice slots).

    python3 -I scripts/film.py            # writes timeline/film.json, timeline/voice_slots.json, timeline/chapters.txt
    python3 -I scripts/film.py sky [chapters...] [--test]   # writes scratch sky jobs (for render_sky.mjs)

Geometry is shared with scripts/sky.html: horizontal FOV 0.35 rad, horizon at 68% down (uv.y = -0.18).
"""
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
FILM = HERE.parent                                     # films/channels/space/sunsets
REPO = FILM.parents[3]
SCRATCH = Path(os.environ.get("OO_SCRATCH", "/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/oo-build"))
W, H, FPS = 1920, 1080, 30
FOV, HORIZON_Y = 0.35, -0.18
ASPECT = W / H
F = math.tan(FOV / 2) / (0.5 * ASPECT)                 # rd = normalize(uv.x*F, (uv.y-HORIZON_Y)*F, 1)
SKY_W, SKY_H, SKY_FPS = 1280, 720, 5
FIG_X, FIG_FEET, FIG_H = 0.333, 0.80, 0.30             # figure: left third, feet 80% down, 30% of frame height
SWAP = 2.6                                             # world swap (radial wipe from the figure's feet), seconds
EARTH_SUN_RAD = 0.00465                                # angular radius of the Sun from Earth, rad

# ---------- worlds (physics params from lookdev/worlds.json; film tweaks noted) ----------
BASE = dict(Rp=6371, Ha=100, HR=8, HM=1.2, bR=[0, 0, 0], bM=[0, 0, 0], aM=[0, 0, 0], gM=[0.76] * 3, hasAtm=0, venus=0, uranus=0,
            sunI=1, expo=1, body=[0, 0, 0, 0], bodyCol=[0, 0, 0], bodyWrap=0, bodyAmb=0, bodyBands=0.15, bodyRim=[0, 0, 0],
            grade=[0, 0, 0, 0], gradeFloor=0, gradeSig=0.09, band=[0, 0, 0, 0], deckCol=[0, 0, 0], venusDim=1, venusK=1.2, bodyRot=0, deckSpeed=1, camMode=0, camYaw=0, camPitch=0, starAmt=0, pxAng=0.0002, sunGain=0, bandPhase=0, sheet=[0, 0, 0, 0], sheetCol=[0, 0, 0], camP=[0, 0, 0], nosun=1, tm=0)

AU = dict(mercury=0.387, venus=0.723, earth=1.0, mars=1.524, europa=5.203, titan=9.537, uranus=19.19, triton=30.07, pluto=39.48)

WORLDS = {
    "earth": dict(label="EARTH", plate="Sunset beach dunes and calm sea.png",
                  P=dict(Rp=6371, Ha=100, HR=8, HM=1.2, bR=[0.0058, 0.0135, 0.0331], bM=[0.021] * 3, aM=[0.002] * 3, gM=[0.76] * 3,
                         hasAtm=1, sunI=20, expo=0.30),
                  rim=(1.0, 0.62, 0.30), shadow=0.42, airless=False, stars=0.0, base_gain=1.0, night=(0.30, 0.34, 0.48)),
    "mercury": dict(label="MERCURY", plate="Mercury's cratered plain under harsh sunlight.png", P=dict(Rp=2440, sunI=134, expo=0.6),
                    rim=(1.0, 0.98, 0.95), shadow=0.78, airless=True, stars=0.55, base_gain=1.0, night=(0.17, 0.17, 0.18)),
    "venus": dict(label="VENUS", plate="Barren Venusian Basalt Plain.png", P=dict(Rp=6052, venus=1, sunI=1, expo=0.9, venusK=45),
                  rim=(1.0, 0.62, 0.30), shadow=0.0, airless=False, stars=0.0, base_gain=0.95, night=(0.40, 0.30, 0.22)),
    "mars": dict(label="MARS", plate="Mars Regolith Plain with Low Buttes.png",
                 P=dict(Rp=3390, Ha=80, HR=11, HM=11, bR=[3e-05, 8e-05, 0.0002], bM=[0.03, 0.034, 0.048], aM=[0.002, 0.005, 0.008],
                        gM=[0.55, 0.7, 0.97], hasAtm=1, sunI=8.6, expo=1.0),
                 rim=(0.85, 0.80, 0.95), shadow=0.45, airless=False, stars=0.0, base_gain=0.95, night=(0.22, 0.24, 0.34)),
    "europa": dict(label="EUROPA", plate="Europa's Frosted Fracture Plain.png",
                   P=dict(Rp=1561, sunI=0.74, expo=2.0, body=[-0.085, 0.072, 0.106, 1], bodyCol=[0.95, 0.80, 0.62], bodyWrap=0.10,
                          bodyAmb=0.035, bodyBands=0.22),
                   rim=(0.90, 0.95, 1.0), shadow=0.70, airless=True, stars=0.5, base_gain=0.92, night=(0.20, 0.20, 0.21)),
    "titan": dict(label="TITAN", plate="Titan Plain Beside a Methane Lake.png",
                  P=dict(Rp=2575, Ha=200, HR=20, HM=40, bR=[0.004, 0.009, 0.022], bM=[0.02] * 3, aM=[0.0006, 0.004, 0.022], gM=[0.65] * 3,
                         hasAtm=1, sunI=0.22, expo=70),
                  rim=(1.0, 0.70, 0.35), shadow=0.18, airless=False, stars=0.0, base_gain=0.85, night=(0.34, 0.24, 0.14)),
    "uranus": dict(label="URANUS", plate=None,
                   P=dict(Rp=25559, Ha=300, HR=28, HM=20, bR=[0.0005, 0.0012, 0.0029], bM=[0.0004] * 3, aM=[0.0040, 0.0006, 0.0002],
                          gM=[0.7] * 3, hasAtm=1, uranus=1, sunI=0.6, expo=5.0, deckCol=[0.30, 0.46, 0.50]),
                   rim=(0.75, 0.95, 1.0), shadow=0.0, airless=False, stars=0.0, base_gain=1.0, night=(0.5, 0.6, 0.65)),
    "triton": dict(label="TRITON", plate="Triton’s Pale Frost Plain.png",
                   P=dict(Rp=1353, sunI=0.022, expo=6, body=[-0.165, 0.105, 0.0698, 1], bodyCol=[1.3, 2.4, 4.6], bodyWrap=0.5,
                          bodyAmb=0.16, bodyBands=0.14),
                   rim=(0.92, 0.96, 1.0), shadow=0.62, airless=True, stars=0.75, base_gain=0.72, night=(0.19, 0.20, 0.24)),
    "pluto": dict(label="PLUTO", plate="Pluto’s Cellular Ice Plain.png",
                  P=dict(Rp=1188, Ha=200, HR=60, HM=60, bR=[2e-05, 5e-05, 0.00013], hasAtm=1, sunI=0.0128, expo=60),
                  rim=(0.85, 0.90, 1.0), shadow=0.50, airless=True, stars=0.85, base_gain=0.58, night=(0.17, 0.18, 0.23)),
}
for k, w in WORLDS.items():
    w["sun_rad"] = EARTH_SUN_RAD / AU[k]
    w["width"] = 1 / AU[k]
    w["light"] = 1 / AU[k] ** 2


def fmt_width(x):
    return f"{x:.2f}x" if x >= 0.095 else f"{x:.3f}x"


def fmt_light(x):
    p = x * 100
    return f"{p:.0f}%" if p >= 10 else (f"{p:.1f}%" if p >= 1 else (f"{p:.2f}%" if p >= 0.1 else f"{p:.3f}%"))


# ---------- chapters ----------
# sun: keypoints (tau s, elevation rad, azimuth rad), monotone cubic between them
CHAPTERS = [
    dict(n=0, world="earth", title="Cold open: Earth", dur=20.0, sun=[(0, 0.062, 0.032), (20, 0.036, 0.040), (25, 0.030, 0.042)],
         chips=[(6.5, 5.5, "Sun: 1x")], hook="Same Sun. Same sunset. Now watch what changes when we swap the planet.",
         cliff="First stop: the closest planet to the Sun."),
    dict(n=1, world="mercury", title="Mercury", dur=61.0,
         sun=[(0, 0.086, 0.030), (42, -0.0135, 0.058), (52, 0.0035, 0.060), (59, -0.020, 0.064), (66, -0.040, 0.067)],
         chips=[(9.0, 7.5, "No air: no glow, no colour"), (44.0, 8.5, "Near perihelion, the Sun stops and backs up")],
         hook="On Mercury, the Sun is almost three times wider.", cliff="Here, the Sun can rise, set... then rise again."),
    dict(n=2, world="venus", title="Venus", dur=61.0, sun=[(0, 0.17, 0.05), (61, -0.10, 0.08), (66, -0.115, 0.08)],
         chips=[(12.0, 7.5, "Sun rises in the WEST"), (30.0, 7.5, "One day = 117 Earth days")],
         note="hidden by clouds", hook="On Venus, you never see the Sun at all.", cliff="Next: a sunset that turns blue."),
    dict(n=3, world="mars", title="Mars", dur=61.0, sun=[(0, 0.088, 0.030), (46, -0.0035, 0.052), (61, -0.017, 0.056), (66, -0.021, 0.057)],
         chips=[(11.0, 7.0, "Sun 0.66x"), (26.0, 7.5, "Less than half the light")],
         hook="Mars has a dusty orange sky by day...", cliff="...and a blue sunset."),
    dict(n=4, world="europa", title="Europa", dur=61.0, sun=[(0, 0.108, 0.135), (61, 0.050, 0.005), (66, 0.045, -0.006)],
         chips=[(11.0, 7.5, "Jupiter: 23 full Moons wide"), (28.0, 7.0, "Sun 0.19x")],
         hook="On Europa, the Sun isn't the biggest thing in the sky.", cliff="And every three and a half days, Jupiter swallows the Sun."),
    dict(n=5, world="titan", title="Titan", dur=61.0, sun=[(0, 0.080, 0.032), (46, -0.0006, 0.050), (61, -0.035, 0.056), (66, -0.045, 0.058)],
         chips=[(11.0, 7.5, "Air pressure +60% vs Earth"), (28.0, 7.5, "Lakes of liquid methane")],
         note="above the haze", hook="Titan is a moon with air thicker than ours.", cliff="Out here, sunsets stop making sense."),
    dict(n=6, world="uranus", title="Uranus", dur=61.0,
         sun=[(0, 0.034, -0.035), (20, 0.026, 0.020), (40, 0.022, 0.075), (61, 0.026, 0.130), (66, 0.028, 0.142)],
         chips=[(11.0, 7.5, "Tilt: 98°"), (29.0, 8.0, "Each pole: ~42 years of day")],
         hook="Uranus is tipped on its side.", cliff="Next, the Sun shrinks to a dot."),
    dict(n=7, world="triton", title="Triton (Neptune)", dur=61.0, sun=[(0, 0.078, 0.040), (46, -0.0004, 0.058), (61, -0.030, 0.064), (66, -0.04, 0.066)],
         chips=[(11.0, 7.5, "Sun 1/30 as wide"), (27.0, 8.0, "Still ~400x brighter than our full Moon")],
         hook="From Neptune, the Sun is a blazing dot.", cliff="One world left. The Sun is about to become just a star."),
    dict(n=8, world="pluto", title="Pluto", dur=61.0, sun=[(0, 0.072, 0.040), (46, -0.0004, 0.056), (61, -0.030, 0.062), (66, -0.04, 0.064)],
         chips=[(11.0, 8.0, "About 1,000x dimmer than on Earth"), (30.0, 7.0, "Blue haze")],
         hook="On Pluto, high noon looks like our dusk.", cliff=None),
    dict(n=9, world="earth", title="Home: Earth again", dur=48.0, sun=[(0, 0.062, 0.030), (32, -0.0050, 0.046), (48, -0.040, 0.052), (53, -0.05, 0.053)],
         chips=[(23.0, 9.0, "Only one sky does this")], strip=(7.0, 41.0),
         hook="And then... there's home.", cliff=None),
]
t = 0.0
for c in CHAPTERS:
    c["start"] = round(t, 3)
    t += c["dur"]
TOTAL = round(t, 3)
STRIP_ORDER = ["mercury", "venus", "earth", "mars", "europa", "titan", "uranus", "triton", "pluto"]
END_FADE = 2.5


def pchip(xs, ys, x):
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    x = float(np.clip(x, xs[0], xs[-1]))
    h = np.diff(xs); d = np.diff(ys) / h
    m = np.zeros_like(ys)
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]
    i = min(np.searchsorted(xs, x, side="right") - 1, len(xs) - 2)
    s = (x - xs[i]) / h[i]
    h00, h10, h01, h11 = 2 * s**3 - 3 * s**2 + 1, s**3 - 2 * s**2 + s, -2 * s**3 + 3 * s**2, s**3 - s**2
    return h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1]


def sun_at(ch, tau):
    k = ch["sun"]
    xs = [p[0] for p in k]
    return pchip(xs, [p[1] for p in k], tau), pchip(xs, [p[2] for p in k], tau)


def project(el, az, w=W, h=H):
    """Sky direction -> pixel (x, y) in a w x h frame."""
    d = (math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az))
    f = math.tan(FOV / 2) / (0.5 * w / h)
    ux, uy = d[0] / d[2] / f, d[1] / d[2] / f + HORIZON_Y
    return w / 2 + ux * h, h / 2 - uy * h


def ang_px(rad, w=W, h=H):
    f = math.tan(FOV / 2) / (0.5 * w / h)
    return rad / f * h


def chapter_at(T):
    for c in CHAPTERS:
        if T < c["start"] + c["dur"]:
            return c
    return CHAPTERS[-1]


def sky_params(ch, tau):
    """Uniforms for the sky shader for chapter ch at local time tau."""
    w = WORLDS[ch["world"]]
    el, az = sun_at(ch, tau)
    P = dict(BASE); P.update(w["P"]); P.update(sunEl=el, sunAz=az, sunRad=w["sun_rad"], fov=FOV, horizonY=HORIZON_Y, tm=tau)
    k = ch["world"]
    if k == "earth":
        a = float(np.clip((el + 0.06) / 0.10, 0, 1))      # 0 deep dusk .. 1 sun well up
        top = np.array([0.05, 0.09, 0.20]) * (1 - a) + np.array([0.30, 0.50, 0.84]) * a
        P["grade"] = [*top.tolist(), 0.62]
    elif k == "mars":
        a = float(np.clip((el + 0.06) / 0.12, 0, 1))
        P["grade"] = [*(np.array([0.80, 0.60, 0.38]) * (0.2 + 0.8 * a)).tolist(), 0.70]; P["gradeSig"] = 0.035
    elif k == "titan":
        a = float(np.clip((el + 0.08) / 0.12, 0, 1))
        P["grade"] = [*(np.array([0.80, 0.44, 0.13]) * (0.35 + 0.65 * a)).tolist(), 0.50]; P["gradeFloor"] = 0.6
    elif k == "pluto":
        a = float(np.clip((el + 0.05) / 0.10, 0, 1))
        P["band"] = [0.22, 0.42, 0.95, 0.10 + 0.22 * a]
        P["grade"] = [0.012, 0.016, 0.035, 0.7]
    elif k == "uranus":
        P["grade"] = [0.68, 0.87, 0.92, 0.80]; P["gradeFloor"] = 0.75; P["gradeSig"] = 0.004
    elif k == "venus":
        u = tau / ch["dur"]
        P["venusDim"] = float(1.0 - 0.62 * np.clip(u, 0, 1) ** 1.3)
    if k in ("europa", "triton"):
        P["bodyRot"] = tau * (0.020 if k == "europa" else 0.012)        # Jupiter's / Neptune's bands drift (rotation)
    if k == "uranus":
        P["deckSpeed"] = 6.0
    if k == "europa":
        jx, jy = WORLDS["europa"]["P"]["body"][:2]
        sep = math.hypot(az - jx, el - jy) - WORLDS["europa"]["P"]["body"][2]
        ecl = float(np.clip(1 - sep / 0.004, 0, 1))      # refraction ring as the Sun goes behind Jupiter
        P["bodyRim"] = [0.55 * ecl, 0.32 * ecl, 0.16 * ecl]
    return P


def sky_frames(ch):
    """Sky keyframe times (local tau) for a chapter: extra 3 s each side for the swap and interpolation."""
    n = int(math.ceil((ch["dur"] + SWAP + 0.5) * SKY_FPS)) + 1
    return [i / SKY_FPS for i in range(n)]


def sky_dir(ch):
    return SCRATCH / "sky" / f"{ch['n']:02d}-{ch['world']}"


def voice_slots():
    slots = []
    for c in CHAPTERS:
        nn = f"{c['n']:02d}"
        for kind in ("hook", "cliff"):
            text = c.get(kind)
            if not text:
                continue
            words = len(text.replace("...", " ").split())
            dur = round(words / 2.3 + 1.0, 2)
            start = c["start"] + 1.5 if kind == "hook" else c["start"] + c["dur"] - 1.0 - dur
            slots.append(dict(code=f"oo-{nn}-{kind}", text=text, start_s=round(start, 2), max_dur_s=dur, chapter=c["n"], world=c["world"]))
    return slots


def write_timeline():
    tl = dict(title="The Same Sunset on Every Planet", fps=FPS, size=[W, H], total_s=TOTAL, swap_s=SWAP,
              camera=dict(fov_rad=FOV, horizon_frac=0.5 - HORIZON_Y, figure=dict(x=FIG_X, feet=FIG_FEET, height=FIG_H)),
              chapters=[dict(n=c["n"], world=c["world"], title=c["title"], start_s=c["start"], dur_s=c["dur"],
                             sun_keys=c["sun"], chips=[dict(at_s=a, dur_s=d, text=tx) for a, d, tx in c["chips"]],
                             readout=f"SUN: {fmt_width(WORLDS[c['world']]['width'])} Earth's | LIGHT: {fmt_light(WORLDS[c['world']]['light'])}",
                             hook=c.get("hook"), cliff=c.get("cliff")) for c in CHAPTERS])
    (FILM / "timeline").mkdir(exist_ok=True)
    (FILM / "timeline" / "film.json").write_text(json.dumps(tl, indent=1, ensure_ascii=False) + "\n")
    (FILM / "timeline" / "voice_slots.json").write_text(json.dumps(voice_slots(), indent=1, ensure_ascii=False) + "\n")
    lines = []
    for c in CHAPTERS:
        s = int(round(c["start"]))
        lines.append(f"{s // 60}:{s % 60:02d} {c['title']}")
    (FILM / "timeline" / "chapters.txt").write_text("\n".join(lines) + "\n")
    print("timeline written; total", TOTAL, "s")


def write_sky_jobs(names, test=False, tag="all"):
    frames = []
    for c in CHAPTERS:
        if names and str(c["n"]) not in names and c["world"] not in names:
            continue
        times = sky_frames(c)
        if test:
            times = [x for x in times if x <= 4.0 or (c["n"] == 0)]
        for tau in times:
            frames.append(dict(out=str(sky_dir(c) / f"{int(round(tau * SKY_FPS)):05d}.png"), P=sky_params(c, tau)))
    J = dict(W=SKY_W, H=SKY_H, frames=frames)
    p = SCRATCH / f"skyjobs-{tag}.json"
    p.write_text(json.dumps(J))
    print(p, len(frames), "frames")
    return p


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "sky":
        names = [x for x in a[1:] if not x.startswith("--")]
        tag = next((x.split("=")[1] for x in a if x.startswith("--tag=")), "all")
        write_sky_jobs(names, test="--test" in a, tag=tag)
    else:
        write_timeline()
