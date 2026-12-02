"""Composite the film: owner's art + the live view (view.html frames) + HUD, piped to ffmpeg (no sound).

  python3 -I comp.py <film_dir> <live_dir> <art_scratch_dir> <out.mp4> <t0> <t1> [--still t ... --stills-dir D]

Picture only; sound.py makes the bed and mux.py joins them. All numbers on screen are computed here from plan.physics
(calc.py's formulas) at the car's height plan.height(t).
"""
import bisect
import math
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import plan  # noqa: E402

W, H = 1920, 1080
FILM = Path(sys.argv[1]); LIVE = [Path(x) for x in sys.argv[2].split(",")]; ART = Path(sys.argv[3])
FONTS = FILM / "../fonts"
C = dict(graphite=(23, 26, 30), surface=(37, 40, 46), chalk=(244, 242, 236), chalk2=(167, 170, 178),
         marker=(235, 99, 255), assume=(61, 220, 132), anchor=(77, 163, 255))


def font(name, size, weight):
    f = ImageFont.truetype(str(FONTS / name), size)
    axes = f.get_variation_axes()
    vals = []
    for a in axes:
        n = a["name"] if isinstance(a["name"], str) else a["name"].decode()
        vals.append({"Weight": weight, "Width": 80, "Optical size": min(96, max(12, size))}.get(n, a["default"]))
    f.set_variation_by_axes(vals)
    return f


MONO = lambda s, w=700: font("JetBrainsMono-VF.ttf", s, w)
TEXT = lambda s, w=600: font("Figtree-VF.ttf", s, w)
DISP = lambda s, w=700: font("BricolageGrotesque-VF.ttf", s, w)
F = dict(lab=MONO(21, 600), val=MONO(34, 700), hval=MONO(50, 800), badge=MONO(22, 600), chip=TEXT(40, 650), chipg=MONO(38, 700),
         chipbig=DISP(84, 750), small=MONO(18, 600), box=MONO(46, 800), boxlab=MONO(22, 600), rw=DISP(120, 800),
         end=DISP(64, 750), endsub=TEXT(34, 600))


def ease(x):
    x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)


# ---------------- art
def cover(img, w=W, h=H):
    s = max(w / img.width, h / img.height)
    return img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)


ART_SRC = {k: Image.open(FILM / "art" / v) for k, v in
           {"door": "door.png", "plat": "Mono Beneath the Sky Ribbon.png", "cabin": "Mono at the Capsule Porthole.png",
            "thumb": "Mono Clings to the Space Ribbon.png"}.items()}
DOOR = cover(ART_SRC["door"].convert("RGB"), 2304, 1296)  # 1.2x headroom for the push-ins
PLAT = cover(ART_SRC["plat"].convert("RGB"), 2304, 1296)
CABIN = cover(ART_SRC["cabin"].convert("RGBA"))
CAB_S = CABIN.width / ART_SRC["cabin"].width
WIN_C = (1061.5 * CAB_S - (CABIN.width - W) / 2, 460.5 * CAB_S - (CABIN.height - H) / 2); WIN_R = 397.5 * CAB_S
CABIN = CABIN.crop(((CABIN.width - W) // 2, (CABIN.height - H) // 2, (CABIN.width - W) // 2 + W, (CABIN.height - H) // 2 + H))
CLIMB = Image.open(ART / "climber_clean.png").convert("RGBA")
CLIMB_EMPTY = Image.open(ART / "climber_empty.png").convert("RGBA")
MONO_CUT = Image.open(ART / "mono_cut.png").convert("RGBA")


def kb(img, z, cx, cy):
    """Ken Burns: show 1/z of the (cover-scaled) image centred at fractional (cx, cy)."""
    bw = min(img.width, img.width / z); bh = min(img.height, img.height / z)
    x0 = min(max(cx * img.width - bw / 2, 0), img.width - bw); y0 = min(max(cy * img.height - bh / 2, 0), img.height - bh)
    return img.transform((W, H), Image.EXTENT, (x0, y0, x0 + bw, y0 + bh), Image.BICUBIC)


def climber_tall(scale, empty=False):
    """climber.png scaled, with its ribbon continued past the art's top and bottom edges (to the frame edges)."""
    src = CLIMB_EMPTY if empty else CLIMB
    c = src.resize((round(CLIMB.width * scale), round(CLIMB.height * scale)), Image.LANCZOS)
    ext = H + 200
    tall = Image.new("RGBA", (c.width, c.height + 2 * ext), (0, 0, 0, 0))
    top = c.crop((0, 0, c.width, 6)); bot = c.crop((0, c.height - 6, c.width, c.height))
    for y in range(0, ext, 6):
        tall.paste(top, (0, y)); tall.paste(bot, (0, ext + c.height + y))
    tall.paste(c, (0, ext))
    return tall, ext + c.height / 2


CLIMB_CACHE = {}


def get_climber(sc, empty=False):
    if (sc, empty) not in CLIMB_CACHE:
        CLIMB_CACHE[(sc, empty)] = climber_tall(sc * H / 640.0, empty)
    return CLIMB_CACHE[(sc, empty)]


# ---------------- the live view (6-15 fps samples, cross-blended)
LIVE_T = plan.live_times()


@lru_cache(maxsize=8)
def live_frame(name):
    p = next((d / f"{name}.png" for d in LIVE if (d / f"{name}.png").exists()), None)
    if p is None:
        return None
    return np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)


def live_at(t):
    i = bisect.bisect_right(LIVE_T, t) - 1
    i = min(max(i, 0), len(LIVE_T) - 1)
    a = LIVE_T[i]; b = LIVE_T[min(i + 1, len(LIVE_T) - 1)]
    fa = live_frame(plan.frame_name(a)); fb = live_frame(plan.frame_name(b))
    if fa is None and fb is None:
        return Image.new("RGB", (1600, 900), (40, 60, 90))
    if fa is None or fb is None or b <= a or b - a > 0.5:
        f = fa if fa is not None else fb
        return Image.fromarray(f.astype(np.uint8))
    u = min(1.0, max(0.0, (t - a) / (b - a)))
    return Image.fromarray((fa * (1 - u) + fb * u + 0.5).astype(np.uint8))


def live_full(t, z=1.0, cx=0.5, cy=0.5):
    im = live_at(t)
    if z == 1.0:
        return im.resize((W, H), Image.BICUBIC)
    bw, bh = im.width / z, im.height / z
    x0 = min(max(cx * im.width - bw / 2, 0), im.width - bw); y0 = min(max(cy * im.height - bh / 2, 0), im.height - bh)
    return im.transform((W, H), Image.EXTENT, (x0, y0, x0 + bw, y0 + bh), Image.BICUBIC)


# ---------------- small world overlays
def plane_sprite(L):
    s = Image.new("RGBA", (L * 4, L * 4), (0, 0, 0, 0)); d = ImageDraw.Draw(s); k = 4; c = (226, 228, 232, 255)
    cx = L * 2; cy = L * 2
    d.polygon([(cx - L * k * .48, cy), (cx + L * k * .5, cy - L * .06 * k), (cx + L * k * .5, cy + L * .06 * k)], fill=c)
    d.rounded_rectangle([cx - L * k * .5, cy - L * .055 * k, cx + L * k * .5, cy + L * .055 * k], radius=L * .05 * k, fill=c)
    d.polygon([(cx + L * k * .05, cy), (cx - L * k * .2, cy - L * k * .48), (cx - L * k * .3, cy - L * k * .48), (cx - L * k * .1, cy)], fill=c)
    d.polygon([(cx + L * k * .05, cy), (cx - L * k * .2, cy + L * k * .48), (cx - L * k * .3, cy + L * k * .48), (cx - L * k * .1, cy)], fill=c)
    d.polygon([(cx - L * k * .38, cy), (cx - L * k * .5, cy - L * k * .18), (cx - L * k * .55, cy - L * k * .18), (cx - L * k * .48, cy)], fill=c)
    d.polygon([(cx - L * k * .38, cy), (cx - L * k * .5, cy + L * k * .18), (cx - L * k * .55, cy + L * k * .18), (cx - L * k * .48, cy)], fill=c)
    return s.resize((L, L), Image.LANCZOS)


PLANE = plane_sprite(72)


def draw_planes(img, t, planes):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for t0, t1, y, dr in planes:
        if not (t0 <= t <= t1):
            continue
        u = (t - t0) / (t1 - t0); x = (-0.08 + 1.16 * u) * W if dr > 0 else (1.08 - 1.16 * u) * W
        yy = y * H + (u - 0.5) * 40 * dr
        tail = 420
        for i in range(24):  # contrail: two faint lines fading behind
            a0 = i / 24; a1 = (i + 1) / 24
            xa = x - dr * (14 + tail * a0); xb = x - dr * (14 + tail * a1)
            al = int(150 * (1 - a0) ** 1.5)
            for off in (-5, 5):
                d.line([(xa, yy + off - dr * 40 / (t1 - t0) * 0), (xb, yy + off)], fill=(250, 250, 250, al), width=3)
        sp = PLANE if dr > 0 else PLANE.transpose(Image.FLIP_LEFT_RIGHT)
        ov.alpha_composite(sp, (int(x - sp.width / 2), int(yy - sp.height / 2)))
    img.paste(ov, (0, 0), ov)


def draw_iss(img, t, passes, hud):
    for t0, dur in passes:
        if not (t0 <= t <= t0 + dur):
            continue
        u = (t - t0) / dur; x = (-0.1 + 1.2 * u) * W; y = 0.36 * H + 30 * u
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        for i in range(40):  # motion streak
            a = i / 40; d.line([(x - 900 * a, y), (x - 900 * (a + 1 / 40), y)], fill=(255, 246, 220, int(200 * (1 - a) ** 2)), width=6)
        d.rectangle([x - 60, y - 5, x + 60, y + 5], fill=(255, 240, 200, 255))  # truss
        for sx in (-52, -30, 30, 52):
            d.rectangle([x + sx - 8, y - 32, x + sx + 8, y + 32], fill=(214, 170, 90, 255))  # panels
        d.rounded_rectangle([x - 16, y - 10, x + 16, y + 10], radius=6, fill=(255, 255, 245, 255))
        ov = ov.filter(ImageFilter.GaussianBlur(1.2))
        img.paste(ov, (0, 0), ov)
        hud.append(("pill", x, y - 72, "ISS", "part"))


FROST = None


def frost_ring():
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:H, 0:W]
    r = np.hypot(xx - WIN_C[0], (yy - WIN_C[1]) * (WIN_R / (380.5 * CAB_S)))
    n = rng.random((H // 8, W // 8)).astype(np.float32)
    n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
    edge = np.clip((r - WIN_R * 0.72) / (WIN_R * 0.28), 0, 1) ** 1.6
    a = np.clip(edge * (0.35 + 0.65 * n) * 210, 0, 255).astype(np.uint8)
    rgba = np.dstack([np.full((H, W), 236, np.uint8), np.full((H, W), 244, np.uint8), np.full((H, W), 252, np.uint8), a])
    return Image.fromarray(rgba).filter(ImageFilter.GaussianBlur(1.5))


# ---------------- shots
def shot_door(s, t):
    (z0, x0, y0), (z1, x1, y1) = s["kb"]
    tt = t
    if "freeze" in s:
        a, b = s["freeze"]
        tt = min(t, a) + max(0.0, t - b)
        span = s["t1"] - s["t0"] - (b - a)
    else:
        span = s["t1"] - s["t0"]
    u = ease((tt - s["t0"]) / span)
    z = z0 + (z1 - z0) * u; cx = x0 + (x1 - x0) * u; cy = y0 + (y1 - y0) * u
    if "rewind" in s and t >= s["rewind"][0]:
        r = ease((t - s["rewind"][0]) / (s["rewind"][1] - s["rewind"][0]))
        z = max(1.0, z * (1 - 0.3 * r))
        im = kb(DOOR, z, cx, cy)
        im = im.filter(ImageFilter.GaussianBlur(10 * r))
        im = Image.fromarray((np.asarray(im, np.float32) * (1 - 0.55 * r)).astype(np.uint8))
        d = ImageDraw.Draw(im)
        a = int(200 * min(1, r * 4) * (1 - ease((r - 0.8) / 0.2)))
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dd = ImageDraw.Draw(ov)
        for ox in (-70, 10):  # rewind mark: two left-pointing triangles
            dd.polygon([(W / 2 + ox, H / 2), (W / 2 + ox + 70, H / 2 - 50), (W / 2 + ox + 70, H / 2 + 50)], fill=C["chalk"] + (a,))
        im.paste(ov, (0, 0), ov)
        return im
    return kb(DOOR, z, cx, cy)


def shot_plat(s, t):
    (z0, x0, y0), (z1, x1, y1) = s["kb"]
    a, b = s["away"]
    u = ease((min(t, a) - s["t0"]) / (a - s["t0"]))
    z = z0 + (z1 - z0) * u; cx = x0 + (x1 - x0) * u; cy = y0 + (y1 - y0) * u
    if t > a:  # the car leaves: pull away and the platform sinks out of frame
        v = ease((t - a) / (b - a))
        z = z + (1.0 - z) * v; cy = cy + (0.95 - cy) * v
    return kb(PLAT, z, cx, cy)


def shot_live(s, t, hud):
    u = (t - s["t0"]) / max(1e-3, s["t1"] - s["t0"])  # slow push-in and drift, so held heights never look frozen
    im = live_full(t, 1.0 + 0.09 * u, 0.5 + 0.03 * math.sin(t * 0.11), 0.5 + 0.02 * math.sin(t * 0.07))
    if "planes" in s:
        draw_planes(im, t, s["planes"])
    if "iss" in s:
        draw_iss(im, t, s["iss"], hud)
    return im


def shot_cabin(s, t):
    lv = live_at(t)
    hh = int(WIN_R * 2.3); ww = int(hh * lv.width / lv.height)
    lv = lv.resize((ww, hh), Image.BICUBIC)
    bg = Image.new("RGB", (W, H), (0, 0, 0))
    sway = math.sin(t * 0.7) * 6
    bg.paste(lv, (int(WIN_C[0] - ww / 2 + sway), int(WIN_C[1] - hh / 2 + math.sin(t * 0.53) * 4)))
    fr = s.get("frost")
    if fr and fr[0] <= t <= fr[1]:
        global FROST
        if FROST is None:
            FROST = frost_ring()
        a = ease((t - fr[0]) / 4) * (1 - ease((t - fr[1] + 4) / 4))
        f2 = FROST.copy(); f2.putalpha(Image.fromarray((np.asarray(FROST.getchannel("A"), np.float32) * a).astype(np.uint8)))
        bg.paste(f2, (0, 0), f2)
    bg.paste(CABIN, (0, 0), CABIN)
    u = (t - s["t0"]) / max(1e-3, s["t1"] - s["t0"])
    z = 1.0 + 0.035 * u
    return kb(bg, z, 0.5 + 0.01 * math.sin(t * 0.2), 0.5)


def shot_ext(s, t):
    im = live_full(t, 1.04)
    tall, cy = get_climber(s["sc"])
    x = s["x"] * W + math.sin(t * 0.9) * 5 - tall.width / 2
    y = H / 2 + math.sin(t * 1.3) * 7 - cy
    im.paste(tall, (int(x), int(y)), tall)
    return im


def mono_at(im, x, y, h, rot):
    m = MONO_CUT.resize((round(MONO_CUT.width * h / MONO_CUT.height), round(h)), Image.LANCZOS)
    m = m.rotate(rot, resample=Image.BICUBIC, expand=True)
    im.paste(m, (int(x - m.width / 2), int(y - m.height / 2)), m)


def geo_backdrop(t):
    """Payoff/bonus: the whole Earth large in the background (about 44% of frame height), low-left, car and Mono in front."""
    lv = live_at(t); k = 1.26 * W / lv.width
    lv = lv.resize((round(lv.width * k), round(lv.height * k)), Image.BICUBIC)
    im = Image.new("RGB", (W, H), (0, 0, 0))
    im.paste(lv, (int(0.34 * W - lv.width / 2), int(0.6 * H - lv.height / 2)))
    return im


def shot_float(s, t):
    im = geo_backdrop(t)
    tall, cy = get_climber(0.5, True)
    im.paste(tall, (int(0.8 * W - tall.width / 2), int(H / 2 + math.sin(t * 1.1) * 5 - cy)), tall)
    u = ease((t - s["t0"]) / 3.5)  # he pushes off from the hatch, then floats a little way from the car
    x = 0.8 * W - 170 - 160 * u; y = H * 0.47 + math.sin(t * 0.8) * 12
    mono_at(im, x, y, 170, 10 * math.sin(t * 0.45) + 8)
    return im


def shot_drift(s, t):
    im = geo_backdrop(t)
    tall, cy = get_climber(0.5, True)
    im.paste(tall, (int(0.8 * W - tall.width / 2), int(H / 2 - cy)), tall)
    u = ease((t - s["t0"] - 0.5) / 9.5)  # he lets go: drifts slowly up and away from the car (outward)
    x = 0.8 * W - 330 - 170 * u; y = H * 0.47 + math.sin(t * 0.8) * 12 * (1 - u) - 300 * u
    mono_at(im, x, y, 170 * (1 - 0.45 * u), 8 + 50 * u)
    return im


def shot_image(s, t, hud):
    k = s["k"]
    if k == "door":
        return shot_door(s, t)
    if k == "plat":
        return shot_plat(s, t)
    if k in ("live", "fall"):
        return shot_live(s, t, hud)
    if k == "cabin":
        return shot_cabin(s, t)
    if k == "ext":
        return shot_ext(s, t)
    if k == "float":
        return shot_float(s, t)
    if k == "drift":
        return shot_drift(s, t)
    raise ValueError(k)


def weights(t):
    out = []
    for i, s in enumerate(plan.SHOTS):
        a = s["t0"]; b = s["t1"]; x = plan.XF / 2
        up = 1.0 if i == 0 else ease((t - (a - x)) / (2 * x))
        dn = 1.0 if i == len(plan.SHOTS) - 1 else 1 - ease((t - (b - x)) / (2 * x))
        w = min(up, dn)
        if w > 0:
            out.append((w, s))
    tot = sum(w for w, _ in out)
    return [(w / tot, s) for w, s in out]


# ---------------- HUD
def rrect(d, box, r, fill, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def fmt_h(h):
    return f"{h:.1f}" if h < 20 else f"{h:,.0f}"


def hud_on(t):
    for s in plan.SHOTS:
        if s.get("hud_off"):
            a, b = s["t0"], s["t1"]
            return 1 - ease((t - a) / 0.8) * (1 - ease((t - b + 0.8) / 0.8))
    return 1.0


def draw_hud(ov, t, extra):
    d = ImageDraw.Draw(ov)
    vis = hud_on(t)
    h = plan.height(t); p = plan.physics(h)
    if vis > 0.01:
        A = lambda c, a=1.0: c + (int(255 * a * vis),)
        x0, y0 = 48, 44
        rrect(d, (x0, y0, x0 + 600, y0 + 250), 14, A(C["graphite"], 0.72))
        rows = [("HEIGHT", f"{fmt_h(h)} mi", F["hval"]), ("WEIGHT", f"{p['weight']:.1f}%", F["val"]),
                ("SIDEWAYS", f"{p['car']:,.0f} mph", F["val"]), ("NEEDED TO STAY UP", f"{p['need']:,.0f} mph", F["val"])]
        ys = [y0 + 22, y0 + 98, y0 + 148, y0 + 198]
        for (lab, val, fnt), yy in zip(rows, ys):
            d.text((x0 + 24, yy + (18 if fnt is F["hval"] else 8)), lab, font=F["lab"], fill=A(C["chalk2"]))
            d.text((x0 + 576, yy + (34 if fnt is F["hval"] else 20)), val, font=fnt, fill=A(C["marker"]), anchor="rm")
        # badges (assumption green)
        bx, by = 48, H - 62
        badges = ["∵ assume: climbs at 200 mph", "Thought experiment"]
        tf = plan.time_factor(t)
        if tf and tf[2] >= 1.5:
            n = tf[2]; mag = 10 ** max(0, int(math.log10(n)) - 1); badges.append(f"time ×{round(n / mag) * mag:,.0f}")
        for b in badges:
            w = d.textlength(b, font=F["badge"]) + 30
            rrect(d, (bx, by - 22, bx + w, by + 22), 7, A(C["graphite"], 0.82), outline=A(C["assume"]), width=2)
            if b.startswith("∵"):
                for ddx, ddy in ((1, -5), (13, -5), (7, 6)):
                    d.ellipse((bx + 15 + ddx - 2.6, by + ddy - 2.6, bx + 15 + ddx + 2.6, by + ddy + 2.6), fill=A(C["assume"]))
                d.text((bx + 15 + d.textlength("∵", font=F["badge"]), by), b[1:], font=F["badge"], fill=A(C["assume"]), anchor="lm")
            else:
                d.text((bx + 15, by), b, font=F["badge"], fill=A(C["assume"]), anchor="lm")
            bx += w + 14
    return p


def draw_gap(ov, t, a, b):
    if not (a <= t <= b):
        return
    al = ease((t - a) / 0.8) * (1 - ease((t - b + 0.8) / 0.8))
    d = ImageDraw.Draw(ov); p = plan.physics(plan.height(t))
    x0, y0, w = 1180, 48, 690
    rrect(d, (x0, y0, x0 + w, y0 + 196), 14, C["graphite"] + (int(184 * al),))
    vmax = 18000.0; bx = x0 + 24; bw = w - 48
    need = p["need"]; car = p["car"]
    pulse = 0.5 + 0.5 * math.sin((t - a) * 2 * math.pi / 1.6)
    d.text((bx, y0 + 30), "NEEDED TO STAY UP", font=F["lab"], fill=C["chalk2"] + (int(255 * al),), anchor="lm")
    d.text((x0 + w - 24, y0 + 30), f"{need:,.0f} mph", font=F["val"], fill=C["marker"] + (int(255 * al),), anchor="rm")
    d.rectangle((bx, y0 + 52, bx + bw * need / vmax, y0 + 76), fill=C["marker"] + (int(255 * al),))
    d.text((bx, y0 + 112), "SIDEWAYS (the car)", font=F["lab"], fill=C["chalk2"] + (int(255 * al),), anchor="lm")
    d.text((x0 + w - 24, y0 + 112), f"{car:,.0f} mph", font=F["val"], fill=C["chalk"] + (int(255 * al),), anchor="rm")
    d.rectangle((bx, y0 + 134, bx + bw * car / vmax, y0 + 158), fill=C["chalk"] + (int(255 * al),))
    gx0 = bx + bw * car / vmax; gx1 = bx + bw * need / vmax
    d.rectangle((gx0 + 2, y0 + 134, gx1, y0 + 158), outline=C["marker"] + (int((90 + 120 * pulse) * al),), width=3)
    d.text(((gx0 + gx1) / 2, y0 + 146), "the gap", font=F["small"], fill=C["marker"] + (int((110 + 120 * pulse) * al),), anchor="mm")


GRAPH_BG = None


def draw_graph(ov, t, a, b):
    if not (a <= t <= b):
        return
    al = ease((t - a) / 0.8) * (1 - ease((t - b + 0.8) / 0.8))
    d = ImageDraw.Draw(ov)
    x0, y0, w, hh = 1232, 620, 640, 360
    rrect(d, (x0, y0, x0 + w, y0 + hh), 14, C["graphite"] + (int(190 * al),))
    px0, px1, py0, py1 = x0 + 70, x0 + w - 24, y0 + hh - 56, y0 + 54
    lx = lambda h: px0 + (px1 - px0) * (math.log10(h) - math.log10(50)) / (math.log10(40000) - math.log10(50))
    ly = lambda v: py0 + (py1 - py0) * v / 18000.0
    A = lambda c, f=1.0: c + (int(255 * al * f),)
    d.line([(px0, py0), (px1, py0)], fill=A(C["chalk2"], .7), width=2); d.line([(px0, py0), (px0, py1)], fill=A(C["chalk2"], .7), width=2)
    for v in (0, 6000, 12000, 18000):
        d.text((px0 - 10, ly(v)), f"{v // 1000}k", font=F["small"], fill=A(C["chalk2"]), anchor="rm")
    for hv, lab in ((62, "62"), (250, "250"), (1000, "1,000"), (22236, "22,236")):
        d.text((lx(hv), py0 + 18), lab, font=F["small"], fill=A(C["chalk2"]), anchor="mm")
    d.text(((px0 + px1) / 2, py0 + 40), "height (mi)", font=F["small"], fill=A(C["chalk2"]), anchor="mm")
    d.text((x0 + 20, y0 + 24), "mph", font=F["small"], fill=A(C["chalk2"]), anchor="lm")
    hc = max(50.0, plan.height(t))
    hs = [50 * (40000 / 50) ** (i / 200) for i in range(201)]
    for key, col in (("need", C["marker"]), ("car", C["chalk"])):
        pts = [(lx(h), ly(plan.physics(h)[key])) for h in hs]
        d.line(pts, fill=A(col, .3), width=3)
        pts2 = [(lx(h), ly(plan.physics(h)[key])) for h in hs if h <= hc] + [(lx(hc), ly(plan.physics(hc)[key]))]
        if len(pts2) > 1:
            d.line(pts2, fill=A(col), width=4)
        x, y = lx(hc), ly(plan.physics(hc)[key])
        d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=A(col))
    d.text((px1, ly(16500)), "NEEDED", font=F["small"], fill=A(C["marker"]), anchor="rm")
    d.text((px1, ly(2600)), "SIDEWAYS", font=F["small"], fill=A(C["chalk"]), anchor="rm")
    gx = lx(22236)
    for yy in range(int(py1), int(py0), 14):
        d.line([(gx, yy), (gx, yy + 7)], fill=A(C["chalk2"], .6), width=2)


def draw_box(ov, t, a, b):
    if not (a <= t <= b + 1):
        return
    al = ease((t - a) / 0.5) * (1 - ease((t - b) / 0.6))
    d = ImageDraw.Draw(ov); p = plan.physics(plan.height(t))
    line = f"SIDEWAYS {p['car']:,.0f}  =  NEEDED {p['need']:,.0f} mph"
    tw = d.textlength(line, font=F["box"]); cx, cy = W / 2, 900
    rrect(d, (cx - tw / 2 - 40, cy - 56, cx + tw / 2 + 40, cy + 56), 12, C["graphite"] + (int(200 * al),))
    d.text((cx, cy), line, font=F["box"], fill=C["marker"] + (int(255 * al),), anchor="mm")
    # hand-drawn marker box, drawn on over 0.6 s
    u = ease((t - a - 0.3) / 0.6)
    x0, y0, x1, y1 = cx - tw / 2 - 26, cy - 44, cx + tw / 2 + 26, cy + 44
    path = [(x0 - 3, y0 + 2), (x1 + 4, y0 - 3), (x1 - 2, y1 + 3), (x0 + 3, y1 - 2), (x0 - 2, y0 + 6)]
    seg = [math.dist(path[i], path[i + 1]) for i in range(4)]; L = sum(seg) * u; pts = [path[0]]
    for i in range(4):
        if L <= 0:
            break
        f = min(1.0, L / seg[i]); pts.append((path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f)); L -= seg[i]
    if len(pts) > 1:
        d.line(pts, fill=C["marker"] + (int(255 * al),), width=6, joint="curve")


_HAS = {}


def has_glyph(fnt, ch):
    key = (fnt.path, ch)
    if key not in _HAS:
        _HAS[key] = list(fnt.getmask(ch)) != list(fnt.getmask("\uffff")) or ch == " "
    return _HAS[key]


def runs(txt, fnt, fb):
    """Split text into runs; characters the font lacks (tofu) are drawn from the fallback font (JetBrains Mono)."""
    out = []
    for ch in txt:
        f = fnt if has_glyph(fnt, ch) else fb
        if not has_glyph(f, ch):
            raise ValueError(f"no font has glyph {ch!r} in {txt!r}")
        if out and out[-1][1] is f:
            out[-1][0] += ch
        else:
            out.append([ch, f])
    return out


def runs_width(d, rr):
    return sum(d.textlength(t, font=f) for t, f in rr)


def draw_runs(d, x, y, rr, fill):
    for t, f in rr:
        d.text((x, y), t, font=f, fill=fill, anchor="lm"); x += d.textlength(t, font=f)


def draw_chip(ov, t, c):
    if not (c["t0"] - 0.05 <= t <= c["t1"] + 0.4):
        return
    al = ease((t - c["t0"]) / 0.3) * (1 - ease((t - c["t1"]) / 0.35)); rise = (1 - ease((t - c["t0"]) / 0.35)) * 16
    d = ImageDraw.Draw(ov)
    glyph = {"calc": "≈ ", "anchor": "◆ ", "part": ""}[c["kind"]]
    col = {"calc": C["marker"], "anchor": C["anchor"], "part": C["chalk"]}[c["kind"]]
    if c.get("big"):
        fnt = F["chipbig"]; txt = c["text"]; tw = d.textlength(txt, font=fnt); cx, cy = W / 2, 760 + rise
        rrect(d, (cx - tw / 2 - 48, cy - 70, cx + tw / 2 + 48, cy + 70), 20, C["surface"] + (int(240 * al),))
        d.text((cx, cy), txt, font=fnt, fill=C["marker"] + (int(255 * al),), anchor="mm")
        return
    fnt = F["chip"]; txt = c["text"]; gw = d.textlength(glyph, font=F["chipg"]) if glyph else 0
    rr = runs(txt, fnt, F["chipg"]); tw = runs_width(d, rr) + gw; cx, cy = W / 2, 930 + rise
    rrect(d, (cx - tw / 2 - 36, cy - 40, cx + tw / 2 + 36, cy + 40), 14, C["surface"] + (int(240 * al),))
    d.rectangle((cx - tw / 2 - 36 + 8, cy - 22, cx - tw / 2 - 36 + 14, cy + 22), fill=col + (int(255 * al),))
    if glyph:
        d.text((cx - tw / 2, cy), glyph, font=F["chipg"], fill=col + (int(255 * al),), anchor="lm")
    draw_runs(d, cx - tw / 2 + gw, cy, rr, C["chalk"] + (int(255 * al),))


def draw_pill(ov, x, y, text, kind):
    d = ImageDraw.Draw(ov); tw = d.textlength(text, font=F["badge"])
    rrect(d, (x - tw / 2 - 14, y - 20, x + tw / 2 + 14, y + 20), 8, C["surface"] + (235,))
    d.text((x, y), text, font=F["badge"], fill=C["chalk"] + (255,), anchor="mm")


def draw_end(ov, t):
    a = 558.0
    if t < a:
        return
    al = ease((t - a) / 1.0)
    d = ImageDraw.Draw(ov)
    d.rectangle((0, 0, W, H), fill=C["graphite"] + (int(225 * al),))
    p = plan.physics(22236.0)
    l1 = "Reaching space: 62 mi up."
    l2 = f"Staying up: {p['need']:,.0f} mph sideways at 22,236 mi."
    d.text((W / 2, 430), "What if you took an elevator into space?", font=F["end"], fill=C["chalk"] + (int(255 * al),), anchor="mm")
    d.text((W / 2, 560), l1, font=F["box"], fill=C["chalk"] + (int(255 * al),), anchor="mm")
    tw = d.textlength(l2, font=F["box"])
    d.text((W / 2, 650), l2, font=F["box"], fill=C["marker"] + (int(255 * al),), anchor="mm")
    d.rectangle((W / 2 - tw / 2 - 24, 650 - 44, W / 2 + tw / 2 + 24, 650 + 44), outline=C["marker"] + (int(255 * al),), width=5)
    d.text((W / 2, 790), "Possibility Lab · a thought experiment · art: AI illustrations", font=F["endsub"], fill=C["chalk2"] + (int(255 * al),), anchor="mm")


def frame(t):
    hud = []
    ws = weights(t)
    acc = None
    for w, s in ws:
        im = shot_image(s, t, hud)
        a = np.asarray(im, np.float32) * w
        acc = a if acc is None else acc + a
    img = Image.fromarray(np.clip(acc + 0.5, 0, 255).astype(np.uint8)) if len(ws) > 1 else Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_hud(ov, t, hud)
    draw_gap(ov, t, 276.0, 326.0)
    draw_graph(ov, t, 400.0, 489.0)
    draw_box(ov, t, 490.5, 503.0)
    for _, x, y, text, kind in hud:
        draw_pill(ov, x, y, text, kind)
    for c in plan.CHIPS:
        draw_chip(ov, t, dict(c, text=plan.chip_text(c)))
    draw_end(ov, t)
    img.paste(ov, (0, 0), ov)
    return img


def main():
    out = sys.argv[4]; t0 = float(sys.argv[5]); t1 = float(sys.argv[6])
    if "--still" in sys.argv:
        i = sys.argv.index("--still"); d = Path(sys.argv[sys.argv.index("--stills-dir") + 1]); d.mkdir(parents=True, exist_ok=True)
        for x in sys.argv[i + 1:]:
            if x.startswith("--"):
                break
            frame(float(x)).save(d / f"still_{float(x):07.2f}.jpg", quality=90)
        return
    n0 = round(t0 * plan.FPS); n1 = round(t1 * plan.FPS)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(plan.FPS),
                           "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
                           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", out],
                          stdin=subprocess.PIPE)
    import time
    st = time.time()
    for n in range(n0, n1):
        ff.stdin.write(frame(n / plan.FPS).tobytes())
        if (n - n0) % 300 == 0:
            print(f"{out}: frame {n - n0}/{n1 - n0}  {(time.time() - st) / max(1, n - n0):.3f} s/frame", flush=True)
    ff.stdin.close(); ff.wait()
    print("done", out, n1 - n0, "frames", f"{time.time() - st:.0f} s")


if __name__ == "__main__":
    main()
