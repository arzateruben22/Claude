"""Animation of the 3D Mono (scripts/mono/page.html): one job per frame at 30 fps for the four sequences where Mono is
seen whole. comp.py looks frames up with frame_path(seq, t).

  python3 -I mono_anim.py <out_dir> <jobs.json> [--only seq] [--test t ...]

Sequences (times are film seconds):
  cold  3.4-13.6   at the open hatch over Earth (62 mi): leans out, looks down, looks back at the camera, blinks
                   (the cold-open freeze 5.2-7.0 s holds his pose)
  fall  262-274.2  the twist: steps out, hangs a beat (eyes wide), then tumbles away downward, arms flailing, shrinking
  float 503-533.4  the payoff: arms out, slow drift and gentle spin, happy blinks
  drift 548-564    the bonus: waves bye while drifting away
Expressions are eyes only (robot.js): neutral, happy, wide, blink, squint, awe.
"""
import json
import math
import sys
from pathlib import Path

FPS = 30
SEQ = {"cold": (3.4, 13.6, 1920, 1080), "fall": (262.0, 274.2, 1920, 1080), "float": (503.0, 533.4, 720, 720),
       "drift": (548.0, 564.0, 720, 720)}
FREEZE = (5.2, 7.0)


def sm(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)


def lerp(a, b, k):
    return a + (b - a) * k


def blink(t, period, phase=0.0, dur=0.16):
    """True for ~5 frames every `period` s (deterministic)."""
    u = (t + phase) % period
    return u < dur


def cold(t):
    if FREEZE[0] <= t <= FREEZE[1]:
        t = FREEZE[0]
    lean = 0.42 * sm(3.6, 5.0, t)                       # leans out of the doorway
    down = 0.55 * sm(7.2, 8.4, t) * (1 - sm(9.4, 10.4, t))  # looks down at Earth, then back up
    turn = 0.75 * sm(9.6, 10.6, t)                      # turns his head to the camera
    expr = "neutral"
    if 7.4 < t < 9.6:
        expr = "wide"
    if 11.0 < t < 11.17 or 12.4 < t < 12.57:
        expr = "blink"
    hand = 0.9 + 0.15 * sm(3.6, 5.0, t)
    pose = dict(armL=dict(z=hand, x=-0.2, e=0.5), armR=dict(z=0.25, x=0.25, e=0.4), lean=lean, yaw=0.35 - 0.2 * sm(3.6, 5, t),
                head=dict(x=down - 0.08 * turn, y=turn * 0.9 - 0.1, z=0.05), legL=dict(x=-0.15 * lean / 0.42), legR=dict(x=0.25 * lean / 0.42, k=0.2),
                expr=expr)
    # breathing bob
    pose["rise"] = 0.006 * math.sin(t * 2.1)
    return dict(hatch=True, pose=pose, at=[0.05, -0.66, 0.1 + 0.3 * sm(3.6, 5.0, t)], cam=[2.2, 0.35, 4.3], look=[1.35, 0.05, 0], fov=36)


def fall(t):
    # 262-264.4 stands in the doorway; 264.4-265.6 steps out; 265.6-266.6 hangs (eyes wide); then falls and tumbles
    step = sm(264.4, 265.6, t)
    ft = max(0.0, t - 266.6)
    y = -0.66 + 0.15 * step - 0.5 * 1.3 * ft * ft * 0.9   # drops away
    z = 0.08 + 0.75 * step + 0.18 * ft
    spin = ft * 1.6
    flail = math.sin(t * 9.0) * min(1.0, ft * 2)
    expr = "wide" if t > 265.4 else ("neutral" if not (263.0 < t < 263.17) else "blink")
    pose = dict(armL=dict(z=lerp(0.3, 2.3, sm(265.4, 266.0, t)) + 0.5 * flail, e=0.3), armR=dict(z=lerp(0.3, 2.1, sm(265.4, 266.0, t)) - 0.5 * flail, e=0.4),
                legL=dict(x=-0.4 * step + 0.4 * flail, k=0.3), legR=dict(x=0.3 * step - 0.4 * flail, k=0.2), head=dict(x=0.35 * step - 0.2 * min(1, ft)),
                lean=0.2 * step + spin * 0.7, tilt=spin * 0.45, yaw=0.2 + spin * 0.3, expr=expr)
    return dict(hatch=True, pose=pose, at=[0.05, y, z], cam=[0.6, 1.6, 3.2], look=[0.1, lerp(-1.2, -14.0, sm(266.4, 270.5, t)), lerp(0.2, 1.8, sm(266.4, 270.5, t))], fov=40)


def floaty(t):
    u = t - 503.0
    expr = "happy" if (u % 5.0) < 1.3 and u > 3 else ("blink" if blink(t, 4.3, 1.1) else "neutral")
    if 9.0 < u < 13.0:
        expr = "happy"
    arms = sm(503.5, 506.0, t)
    pose = dict(armL=dict(z=lerp(0.4, 1.35, arms) + 0.08 * math.sin(t * 0.9), e=0.25), armR=dict(z=lerp(0.4, 1.3, arms) + 0.08 * math.sin(t * 0.9 + 1), e=0.25),
                legL=dict(x=0.25 + 0.06 * math.sin(t * 0.7), k=0.45), legR=dict(x=-0.15 + 0.06 * math.sin(t * 0.7 + 2), k=0.3),
                head=dict(x=-0.08, y=0.15 * math.sin(t * 0.3), z=0.06), yaw=0.5 * math.sin(u * 0.16) + 0.1, tilt=0.12 * math.sin(t * 0.37), lean=-0.1, expr=expr)
    return dict(hatch=False, pose=pose, at=[0, 0, 0], cam=[0, 0.55, 3.3], look=[0, 0.5, 0], fov=30)


def drift(t):
    u = t - 548.0
    wave = sm(549.5, 550.3, t) * (1 - sm(558.5, 559.5, t))
    expr = "happy" if 550 < t < 556 else ("blink" if blink(t, 3.7, 0.4) else "neutral")
    pose = dict(armR=dict(z=lerp(1.2, 2.5, wave), e=wave * (0.7 + 0.45 * math.sin(t * 7.0)), x=-0.1),
                armL=dict(z=1.1 + 0.08 * math.sin(t * 0.9), e=0.3), legL=dict(x=0.25, k=0.45), legR=dict(x=-0.15, k=0.3),
                head=dict(x=-0.05, y=0.2, z=0.08 * math.sin(t * 0.5)), yaw=0.1 + 0.015 * u, tilt=0.1 * math.sin(t * 0.4) + 0.02 * u, expr=expr)
    return dict(hatch=False, pose=pose, at=[0, 0, 0], cam=[0, 0.55, 3.3], look=[0, 0.5, 0], fov=30)


FN = {"cold": cold, "fall": fall, "float": floaty, "drift": drift}


def frame_index(seq, t):
    a, b, _, _ = SEQ[seq]
    return min(max(0, round((t - a) * FPS)), round((b - a) * FPS) - 1)


def frame_path(out, seq, t):
    return Path(out) / seq / f"{frame_index(seq, t):05d}.png"


def jobs(out, only=None, test=None):
    js = []
    for seq, (a, b, w, h) in SEQ.items():
        if only and seq != only:
            continue
        n = round((b - a) * FPS)
        for i in range(n):
            t = a + i / FPS
            if test and not any(abs(t - x) < 0.5 / FPS for x in test):
                continue
            j = FN[seq](t); j.update(out=str(Path(out) / seq / f"{i:05d}.png"), w=w, h=h); js.append(j)
    return js


if __name__ == "__main__":
    out = sys.argv[1]; jf = sys.argv[2]
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    test = [float(x) for x in sys.argv[sys.argv.index("--test") + 1:]] if "--test" in sys.argv else None
    js = jobs(out, only, test)
    json.dump(js, open(jf, "w")); print(len(js), "jobs")
