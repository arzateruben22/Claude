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


# ---------------- the live view (6-15 fps samples per camera variant, cross-blended)
LIVE_T = {}
for _t, _v in plan.live_times():
    LIVE_T.setdefault(_v, []).append(_t)
for _v in LIVE_T:
    LIVE_T[_v].sort()


@lru_cache(maxsize=12)
def live_frame(name):
    p = next((d / f"{name}.png" for d in LIVE if (d / f"{name}.png").exists()), None)
    if p is None:
        return None
    return np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)


def moon_disc(r=7):
    """The Moon at its true-ish size beside Earth from 22,236 mi (about half a degree; drawn r=7 px in the 1600 px view)."""
    S = 8; R = r * S; im = Image.new("RGBA", (2 * R + 4 * S, 2 * R + 4 * S), (0, 0, 0, 0))
    yy, xx = np.mgrid[-R - 2 * S:R + 2 * S, -R - 2 * S:R + 2 * S].astype(np.float32)
    d = np.hypot(xx, yy) / R; z = np.sqrt(np.clip(1 - d * d, 0, 1))
    lam = np.clip(-0.55 * xx / R + 0.25 * yy / R * 0 + 0.82 * z, 0, 1)  # lit from the left (the Sun's side late in the film)
    rng = np.random.default_rng(3); mare = 0.82 + 0.18 * np.asarray(Image.fromarray((rng.random((12, 12)) * 255).astype(np.uint8)).resize(xx.shape[::-1], Image.BICUBIC), np.float32) / 255
    a = np.clip((1 - d) * R / S * 1.5, 0, 1)
    c = (np.stack([lam * mare * 220, lam * mare * 214, lam * mare * 204, a * 255], -1)).astype(np.uint8)
    return Image.fromarray(c).resize((im.width // S, im.height // S), Image.LANCZOS)


MOON = moon_disc()


def live_at(t, var=None):
    ts = LIVE_T.get(var) or LIVE_T[None]
    i = bisect.bisect_right(ts, t) - 1
    i = min(max(i, 0), len(ts) - 1)
    a = ts[i]; b = ts[min(i + 1, len(ts) - 1)]
    fa = live_frame(plan.frame_name(a, var)); fb = live_frame(plan.frame_name(b, var))
    if fa is None and fb is None:
        im = Image.new("RGB", (1600, 900), (40, 60, 90))
    elif fa is None or fb is None or b <= a or b - a > 0.5:
        f = fa if fa is not None else fb
        im = Image.fromarray(f.astype(np.uint8))
    else:
        u = min(1.0, max(0.0, (t - a) / (b - a)))
        im = Image.fromarray((fa * (1 - u) + fb * u + 0.5).astype(np.uint8))
    if var is None and t > 452.0:  # the Moon beside Earth near 22,236 mi
        al = ease((t - 452.0) / 4.0); m = MOON.copy()
        if al < 1:
            m.putalpha(Image.fromarray((np.asarray(m.getchannel("A"), np.float32) * al).astype(np.uint8)))
        im.paste(m, (int(0.735 * im.width), int(0.26 * im.height)), m)
    return im


def live_full(t, z=1.0, cx=0.5, cy=0.5, var=None):
    im = live_at(t, var)
    if z == 1.0:
        return im.resize((W, H), Image.BICUBIC)
    bw, bh = im.width / z, im.height / z
    x0 = min(max(cx * im.width - bw / 2, 0), im.width - bw); y0 = min(max(cy * im.height - bh / 2, 0), im.height - bh)
    return im.transform((W, H), Image.EXTENT, (x0, y0, x0 + bw, y0 + bh), Image.BICUBIC)


def climb_speed(t):
    """Climb speed in a 0..1 'feel' unit (for streaming clouds, roller spin, clicks)."""
    h0, h1 = plan.height(t - 0.25), plan.height(t + 0.25)
    v = abs(h1 - h0) / 0.5  # mi per screen second
    return min(1.0, math.log10(1 + v * 4) / 1.2)


# ---------------- the climber, alive: sway, spinning rollers, ribbon vibration, Mono blinking at the window
CA = np.asarray(CLIMB, np.float32)
_lum = CA[..., :3].mean(2); _yy, _xx = np.mgrid[0:CA.shape[0], 0:CA.shape[1]]
ROLLER = (_lum < 95) & (CA[..., 3] > 200) & (_xx > 765) & (_xx < 915) & ((_yy < 190) | (_yy > 745))
EYES = [(915.0, 412.0, 10.5, 17.5), (976.0, 401.0, 9.5, 16.5)]  # art px: centre x, y, half-width, half-height


def eye_state(t):
    """Mono at the window: blinks every 3-6 s, small look shifts, awe at the big moments."""
    rng = np.random.default_rng(int(t // 4.7) + 11)
    ph = rng.random() * 3.0
    u = (t % 4.7) - ph
    open_ = 1.0
    if 0 <= u < 0.18:
        open_ = abs(u - 0.09) / 0.09 * 0.9 + 0.1
    lx = 4.0 * math.sin(t * 0.37) + 2.0 * math.sin(t * 1.3 + 1); ly = 2.5 * math.sin(t * 0.29 + 2)
    awe = max(ease((t - a) / 0.6) * (1 - ease((t - b) / 0.6)) for a, b in ((80.5, 86.0), (200.5, 206.0), (335.5, 341.0), (459.0, 466.0), (490.5, 497.0)))
    return open_, lx, ly - 3.0 * awe, awe


def climber_frame(sc, t, empty=False, speed=0.0):
    base, cy = get_climber(sc, empty)
    k = sc * H / 640.0; ext = H + 200
    im = base.copy()
    # ribbon vibration: the ribbon above and below the car shivers in small travelling waves (1-2 px)
    rx0 = int(812 * k); rx1 = int(862 * k) + 1
    for (y0, y1) in ((0, ext), (ext + int(941 * k), base.height)):
        strip = base.crop((rx0 - 6, y0, rx1 + 6, y1))
        im.paste((0, 0, 0, 0), (rx0 - 6, y0, rx1 + 6, y1))
        n = 16; hseg = max(1, (y1 - y0) // n)
        for j in range(n + 1):
            ys = j * hseg
            if ys >= strip.height:
                break
            dx = round((0.7 + 1.6 * speed) * math.sin(ys / 140.0 - t * 9.0) + 0.6 * math.sin(t * 2.3 + j))
            seg = strip.crop((0, ys, strip.width, min(strip.height, ys + hseg)))
            im.alpha_composite(seg, (rx0 - 6 + dx, y0 + ys))
    # rollers: knurl highlights roll with the climb
    ph = t * (0.6 + 9.0 * speed)
    ys, xs = np.nonzero(ROLLER)
    sy = (ys * k + ext).astype(int); sx = (xs * k).astype(int)
    arr = np.asarray(im).copy()
    mod = 1.0 + 0.22 * np.sin((ys / 9.0 - ph) * 2 * math.pi / 3.0)
    arr[sy, sx, :3] = np.clip(arr[sy, sx, :3].astype(np.float32) * mod[:, None], 0, 255).astype(np.uint8)
    im = Image.fromarray(arr)
    if not empty:  # Mono's eyes behind the window glass
        op, lx, ly, awe = eye_state(t)
        d = ImageDraw.Draw(im)
        for (ex, ey, rw, rh) in EYES:
            cx = ex * k; cyy = ey * k + ext
            d.ellipse((cx - (rw + 5) * k, cyy - (rh + 5) * k, cx + (rw + 5) * k, cyy + (rh + 5) * k), fill=(30, 30, 33, 255))
        S = 4
        for (ex, ey, rw, rh) in EYES:
            hw = rw * k * (1 + 0.15 * awe); hh = max(0.6, rh * k * op * (1 + 0.3 * awe))
            pw = int((hw + 4) * 2 * S); ph2 = int((rh * k * 1.4 + 4) * 2 * S)
            patch = Image.new("RGBA", (pw, ph2), (0, 0, 0, 0)); pd = ImageDraw.Draw(patch)
            pd.ellipse((pw / 2 - hw * S, ph2 / 2 - hh * S, pw / 2 + hw * S, ph2 / 2 + hh * S), fill=(246, 248, 250, 255))
            patch = patch.resize((pw // S, ph2 // S), Image.LANCZOS)
            im.alpha_composite(patch, (int(ex * k + lx * k - patch.width / 2), int(ey * k + ext + ly * k - patch.height / 2)))
    return im, cy


# ---------------- small world overlays
def wisp_tile(seed, w=1024, h=2048, n=70):
    rng = np.random.default_rng(seed)
    small = np.zeros((h // 8, w // 8), np.float32)
    yy, xx = np.mgrid[0:h // 8, 0:w // 8].astype(np.float32)
    for _ in range(n):
        cx, cy = rng.random() * w / 8, rng.random() * h / 8; sx, sy = 3 + rng.random() * 14, 8 + rng.random() * 30
        for dy in (-h / 8, 0, h / 8):  # wrap vertically
            small += rng.random() * 0.8 * np.exp(-(((xx - cx) / sx) ** 2 + ((yy - cy - dy) / sy) ** 2))
    a = np.clip(small, 0, 1) ** 1.3
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    return a


WISP = [None, None]


def draw_wisps(img, t, strength):
    """Cloud wisps streaming down past the car (two parallax layers), speed from the climb."""
    if strength <= 0.01:
        return img
    if WISP[0] is None:
        WISP[0] = wisp_tile(1); WISP[1] = wisp_tile(2, n=40)
    sp = climb_speed(t)
    out = np.asarray(img, np.float32)
    for li, (scale, speed, amax) in enumerate(((1.0, 380.0, 0.55), (1.8, 900.0, 0.35))):
        tile = WISP[li]
        off = int((t * (30 + speed * sp)) % tile.shape[0])
        rows = (np.arange(H) / scale - off).astype(int) % tile.shape[0]
        cols = ((np.arange(W) / scale + li * 300 + t * 6) % tile.shape[1]).astype(int)
        a = tile[rows][:, cols] * amax * strength
        out = out * (1 - a[..., None]) + np.array([238, 241, 246], np.float32) * a[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def wisp_strength(t):
    h = plan.height(t)
    near = math.exp(-((h - 1.6) / 0.55) ** 2)            # the cumulus deck
    high = 0.25 * math.exp(-((h - 5.5) / 1.6) ** 2)      # wisps of cirrus
    return min(1.0, near + high) * (0.35 + 0.65 * climb_speed(t))


def draw_birds(img, t, a, b):
    if not (a <= t <= b):
        return
    d = ImageDraw.Draw(img); u = (t - a) / (b - a)
    rng = np.random.default_rng(5)
    for i in range(11):
        ox, oy = rng.random() * 260, rng.random() * 120
        x = -200 + (W + 400) * u + ox; y = H * 0.68 + oy - 60 * u + 8 * math.sin(t * 1.3 + i)
        f = math.sin(t * 9.0 + i * 1.7); s = 9 + rng.random() * 4
        d.line([(x - s, y - f * s * 0.6), (x, y), (x + s, y - f * s * 0.6)], fill=(40, 44, 52), width=2, joint="curve")


def draw_satellites(img, t):
    """A couple of satellites gliding across the higher chapters: small steady dots (no flashing)."""
    passes = [(352.0, 20.0, (0.05, 0.12), (0.95, 0.2)), (398.0, 16.0, (0.9, 0.08), (0.2, 0.3)), (430.0, 18.0, (0.1, 0.85), (0.8, 0.15)),
              (462.0, 22.0, (0.85, 0.9), (0.15, 0.1))]
    d = ImageDraw.Draw(img, "RGBA")
    for t0, dur, p0, p1 in passes:
        if t0 <= t <= t0 + dur:
            u = (t - t0) / dur; x = (p0[0] + (p1[0] - p0[0]) * u) * W; y = (p0[1] + (p1[1] - p0[1]) * u) * H
            al = min(1, u * 5, (1 - u) * 5)
            for r, k in ((4.5, 50), (2.2, 220)):
                d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 250, 235, int(k * al)))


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
        tail = 520
        for i in range(30):  # contrail: two lines spreading and fading behind
            a0 = i / 30; a1 = (i + 1) / 30
            xa = x - dr * (14 + tail * a0); xb = x - dr * (14 + tail * a1)
            al = int(150 * (1 - a0) ** 1.5); spread = 5 + 9 * a0
            for off in (-spread, spread):
                d.line([(xa, yy + off), (xb, yy + off)], fill=(250, 250, 250, al), width=int(3 + 4 * a0))
        sp = PLANE if dr > 0 else PLANE.transpose(Image.FLIP_LEFT_RIGHT)
        ov.alpha_composite(sp, (int(x - sp.width / 2), int(yy - sp.height / 2)))
    ov = ov.filter(ImageFilter.GaussianBlur(0.8))
    img.paste(ov, (0, 0), ov)


def draw_iss(img, t, passes, hud):
    for t0, dur in passes:
        if not (t0 <= t <= t0 + dur):
            continue
        u = (t - t0) / dur; x = (-0.1 + 1.2 * u) * W; y = 0.36 * H + 30 * u
        glint = 0.5 + 0.5 * math.exp(-((u - 0.5) / 0.25) ** 2)  # the arrays catch the Sun mid-pass (smooth, no flash)
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        for i in range(40):  # motion streak
            a = i / 40; d.line([(x - 900 * a, y), (x - 900 * (a + 1 / 40), y)], fill=(255, 246, 220, int(170 * (1 - a) ** 2)), width=6)
        d.rectangle([x - 60, y - 5, x + 60, y + 5], fill=(255, 240, 200, 255))  # truss
        pc = tuple(int(c + (255 - c) * 0.6 * glint) for c in (190, 150, 80))
        for sx in (-52, -30, 30, 52):
            d.rectangle([x + sx - 8, y - 32, x + sx + 8, y + 32], fill=pc + (255,))  # solar arrays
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
    n2 = rng.random((H // 3, W // 3)).astype(np.float32)
    n2 = np.asarray(Image.fromarray((n2 * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
    return r / WIN_R, n, n2


def frost_layer(grow):
    """Frost creeping in from the window rim: grow 0..1 moves the frost front inward."""
    global FROST
    if FROST is None:
        FROST = frost_ring()
    rr, n, n2 = FROST
    front = 1.0 - 0.3 * grow
    edge = np.clip((rr - front + 0.12 * n) / 0.12, 0, 1)
    a = np.clip(edge * (0.3 + 0.5 * n2) * 220 * min(1.0, grow * 3), 0, 255).astype(np.uint8)
    rgba = np.dstack([np.full((H, W), 236, np.uint8), np.full((H, W), 244, np.uint8), np.full((H, W), 252, np.uint8), a])
    return Image.fromarray(rgba).filter(ImageFilter.GaussianBlur(1.2))


# cabin: Mono's head (left) as its own soft-edged layer so it can breathe
_hm = Image.new("L", (W, H), 0)
ImageDraw.Draw(_hm).ellipse((int(40 * CAB_S) - 40, int(215 * CAB_S) - 80, int(640 * CAB_S) - 40, int(660 * CAB_S) - 80), fill=255)
HEAD_MASK = _hm.filter(ImageFilter.GaussianBlur(14))


# ---------------- 3D Mono frames (mono_anim.py)
MONO_DIR = [Path(x) for x in sys.argv[sys.argv.index("--mono") + 1].split(",")] if "--mono" in sys.argv else None
sys.path.insert(0, str(Path(__file__).parent))
import mono_anim  # noqa: E402


def mono_img(seq, t):
    if MONO_DIR is None:
        return None
    p = next((q for q in (mono_anim.frame_path(d, seq, t) for d in MONO_DIR) if q.exists()), None)
    return Image.open(p).convert("RGBA") if p else None


def rewind_fx(im, s, t):
    r = ease((t - s["rewind"][0]) / (s["rewind"][1] - s["rewind"][0]))
    z = 1.0 + 0.3 * r
    im = kb(im, 1 / max(0.6, 1 - 0.3 * r), 0.5, 0.5) if False else im
    im = im.filter(ImageFilter.GaussianBlur(10 * r))
    im = Image.fromarray((np.asarray(im, np.float32) * (1 - 0.55 * r)).astype(np.uint8))
    a = int(200 * min(1, r * 4) * (1 - ease((r - 0.8) / 0.2)))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dd = ImageDraw.Draw(ov)
    for ox in (-70, 10):  # rewind mark: two left-pointing triangles
        dd.polygon([(W / 2 + ox, H / 2), (W / 2 + ox + 70, H / 2 - 50), (W / 2 + ox + 70, H / 2 + 50)], fill=C["chalk"] + (a,))
    im.paste(ov, (0, 0), ov)
    return im


# ---------------- shots
def shot_door(s, t):
    (z0, x0, y0), (z1, x1, y1) = s["kb"]
    u = ease((t - s["t0"]) / (s["t1"] - s["t0"]))
    return kb(DOOR, z0 + (z1 - z0) * u, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u)


def shot_hatch(s, t):
    """Cold open: the 3D Mono at the open hatch over the 62 mi view; the freeze holds everything; then the rewind."""
    a, b = s["freeze"]
    tt = min(t, a) + max(0.0, t - b) if t > a else t
    u = (tt - s["t0"]) / (s["t1"] - s["t0"])
    im = live_full(min(tt, s["rewind"][0]), 1.04 + 0.06 * u, 0.55, 0.5, var="hatch")
    m = mono_img("cold", min(t, s["rewind"][0]) if not (a <= t <= b) else a)
    if m is not None:
        im.paste(m, (0, 0), m)
    if t >= s["rewind"][0]:
        im = rewind_fx(im, s, t)
    return im


def shot_fall(s, t):
    u = (t - s["t0"]) / (s["t1"] - s["t0"])
    im = live_full(t, 1.03 + 0.05 * u, 0.5, 0.5, var="hatchdown")
    m = mono_img("fall", t)
    if m is not None:
        im.paste(m, (0, 0), m)
    return im


def shot_plat(s, t):
    (z0, x0, y0), (z1, x1, y1) = s["kb"]
    a, b = s["away"]
    u = ease((min(t, a) - s["t0"]) / (a - s["t0"]))
    z = z0 + (z1 - z0) * u; cx = x0 + (x1 - x0) * u; cy = y0 + (y1 - y0) * u
    if t > a:  # the car leaves: pull away and the platform sinks out of frame
        v = ease((t - a) / (b - a))
        z = z + (1.0 - z) * v; cy = cy + (0.95 - cy) * v
    return kb(PLAT, z, cx, cy)


PLATFORM_TOP = None


def platform_top():
    """The sea platform seen from straight above: concrete disc, rail ring, the ribbon's base."""
    S = 900; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = S / 2
    d.ellipse((c - 440, c - 440, c + 440, c + 440), fill=(150, 152, 150, 255))
    d.ellipse((c - 425, c - 425, c + 425, c + 425), fill=(178, 178, 172, 255))
    rng = np.random.default_rng(4)
    for i in range(14):
        a = i * math.pi / 7; d.line([(c, c), (c + 425 * math.cos(a), c + 425 * math.sin(a))], fill=(160, 160, 155, 255), width=3)
    d.ellipse((c - 418, c - 418, c + 418, c + 418), outline=(120, 122, 124, 255), width=5)
    d.ellipse((c - 60, c - 60, c + 60, c + 60), fill=(140, 142, 146, 255)); d.ellipse((c - 30, c - 30, c + 30, c + 30), fill=(205, 207, 210, 255))
    return im


def shot_down(s, t):
    """High angle down the ribbon: the platform (or the cloud deck) shrinking below."""
    u = (t - s["t0"]) / (s["t1"] - s["t0"])
    im = live_full(t, 1.02 + 0.05 * u, 0.5, 0.5, var="down")
    cam = plan.camera(t, "down"); alt = cam["alt"]
    ny = H / 2 + math.tan(math.radians(10)) / math.tan(math.radians(25)) * H / 2 * (1.02 + 0.05 * u)
    nx = W / 2 - math.tan(cam["yaw"] - plan.camera(t)["yaw"] if False else 0) * 0
    global PLATFORM_TOP
    if PLATFORM_TOP is None:
        PLATFORM_TOP = platform_top()
    r = math.tan(math.atan(0.05 / max(alt - 0.02, 0.01))) / math.tan(math.radians(25)) * H / 2 * (1.02 + 0.05 * u)
    if r > 1.5:
        p = PLATFORM_TOP.resize((max(2, int(2 * r)), max(2, int(2 * r * 0.985))), Image.LANCZOS)
        sh = Image.new("RGBA", p.size, (0, 0, 0, 0)); sh.putalpha(p.getchannel("A").point(lambda v: v // 3))
        im.paste(sh, (int(nx - r + r * 0.06), int(ny - r + r * 0.06)), sh)
        im.paste(p, (int(nx - r), int(ny - r)), p)
    # the ribbon: from just under the camera down to the platform's centre
    d = ImageDraw.Draw(im)
    d.polygon([(nx - 70, -10), (nx + 30, -10), (nx + 2, ny), (nx - 2, ny)], fill=(150, 152, 160))
    d.polygon([(nx - 70, -10), (nx - 48, -10), (nx - 1, ny), (nx - 2, ny)], fill=(185, 188, 196))
    if s["t0"] < 60:
        draw_birds(im, t, s["t0"] + 2.0, s["t1"])
    return im


def shot_up(s, t):
    """Low angle up the ribbon from the car's roof: the ribbon narrowing into the sky (and the cloud deck above)."""
    u = (t - s["t0"]) / (s["t1"] - s["t0"])
    im = live_full(t, 1.02 + 0.06 * u, 0.5, 0.5, var="up")
    d = ImageDraw.Draw(im); vx = W / 2 + 30 * math.sin(t * 0.4)
    d.polygon([(vx - 95, H + 10), (vx + 95, H + 10), (vx + 5, -10), (vx - 5, -10)], fill=(140, 142, 150))
    d.polygon([(vx - 95, H + 10), (vx - 55, H + 10), (vx - 2, -10), (vx - 5, -10)], fill=(176, 179, 188))
    return draw_wisps(im, t, wisp_strength(t) * 0.8)


def shot_live(s, t, hud):
    u = (t - s["t0"]) / max(1e-3, s["t1"] - s["t0"])  # slow push-in and drift, so held heights never look frozen
    im = live_full(t, 1.0 + 0.09 * u, 0.5 + 0.03 * math.sin(t * 0.11), 0.5 + 0.02 * math.sin(t * 0.07))
    if "planes" in s:
        draw_planes(im, t, s["planes"])
    if "iss" in s:
        draw_iss(im, t, s["iss"], hud)
    if t > 340:
        draw_satellites(im, t)
    return draw_wisps(im, t, wisp_strength(t) * 0.6)


def shot_cabin(s, t):
    lv = live_at(t)
    hh = int(WIN_R * 2.3); ww = int(hh * lv.width / lv.height)
    lv = lv.resize((ww, hh), Image.BICUBIC)
    bg = Image.new("RGB", (W, H), (0, 0, 0))
    sway = math.sin(t * 0.7) * 6
    bg.paste(lv, (int(WIN_C[0] - ww / 2 + sway), int(WIN_C[1] - hh / 2 + math.sin(t * 0.53) * 4)))
    bg = draw_wisps(bg, t, wisp_strength(t))
    fr = s.get("frost")
    if fr and fr[0] - 1 <= t <= fr[1]:
        g = ease((t - fr[0]) / 30.0) * (1 - ease((t - fr[1] + 3) / 3))
        if g > 0.005:
            f2 = frost_layer(g); bg.paste(f2, (0, 0), f2)
    # cabin light: warm on the ground, cooler and dimmer as the sky goes black
    h = plan.height(t); cool = min(1.0, math.log10(1 + h) / math.log10(1 + 62))
    tint = np.array([1.0 - 0.06 * cool, 1.0 - 0.02 * cool, 0.94 + 0.08 * cool], np.float32) * (1.0 - 0.06 * cool + 0.02 * math.sin(t * 0.21))
    cab = np.asarray(CABIN, np.float32); cab = np.dstack([np.clip(cab[..., :3] * tint, 0, 255), cab[..., 3:]]).astype(np.uint8)
    cab = Image.fromarray(cab)
    bg.paste(cab, (0, 0), cab)
    head = cab.copy(); head.putalpha(Image.fromarray(np.minimum(np.asarray(cab.getchannel("A")), np.asarray(HEAD_MASK))))
    bob = 3.0 * math.sin(t * 2 * math.pi / 4.2)  # breathing
    bg.paste(head, (int(0.6 * math.sin(t * 0.9)), int(-abs(bob))), head)
    u = (t - s["t0"]) / max(1e-3, s["t1"] - s["t0"])
    return kb(bg, 1.0 + 0.045 * u, 0.5 + 0.01 * math.sin(t * 0.2), 0.5)


def shot_ext(s, t, sweep=0.0, var=None):
    u = (t - s["t0"]) / max(1e-3, s["t1"] - s["t0"])
    im = live_full(t, 1.04 + 0.05 * u, 0.5, 0.5, var=var)
    bounce = 0.0
    if "punch" in s:  # a light bounce as the car punches through the cloud deck
        a, b = s["punch"]
        if a <= t <= b:
            bounce = 14 * math.sin((t - a) * 7.0) * math.exp(-(t - a) * 1.3)
    sp = climb_speed(t)
    fr, cy = climber_frame(s["sc"], t, False, sp)
    x = s["x"] * W + math.sin(t * 0.9) * (5 + 4 * sp) - fr.width / 2 - sweep * (u - 0.5) * 14
    y = H / 2 + math.sin(t * 1.3) * 7 + bounce - cy
    if "birds" in s:  # gulls below the car (behind it)
        draw_birds(im, t, *s["birds"])
    im.paste(fr, (int(x), int(y)), fr)
    if t > 340:
        draw_satellites(im, t)
    return draw_wisps(im, t, wisp_strength(t))


def shot_orbit(s, t):
    return shot_ext(s, t, sweep=s["sweep"], var="orbit")


def shot_flyby(s, t):
    """The camera flies past the car: it grows from far to close and slides out of frame."""
    u = (t - s["t0"]) / (s["t1"] - s["t0"]); e = ease(u)
    im = live_full(t, 1.05 + 0.04 * u, 0.5 + 0.06 * (u - 0.5) * s["dir"], 0.5)
    sc = 0.28 + 0.62 * e ** 2
    fr, cy = climber_frame(0.6, t, False, climb_speed(t))
    k = sc / 0.6; fr = fr.resize((max(2, int(fr.width * k)), max(2, int(fr.height * k))), Image.BILINEAR); cy *= k
    x = W * (0.5 + s["dir"] * (-0.35 + 1.15 * e ** 1.6)) - fr.width / 2
    im.paste(fr, (int(x), int(H / 2 - cy + 30 * (u - 0.5))), fr)
    if t > 340:
        draw_satellites(im, t)
    return draw_wisps(im, t, wisp_strength(t))


def geo_backdrop(t):
    """Payoff/bonus: the whole Earth large in the background (about 44% of frame height), low-left, car and Mono in front."""
    lv = live_at(t); k = 1.26 * W / lv.width
    lv = lv.resize((round(lv.width * k), round(lv.height * k)), Image.BICUBIC)
    im = Image.new("RGB", (W, H), (0, 0, 0))
    im.paste(lv, (int(0.34 * W - lv.width / 2), int(0.6 * H - lv.height / 2)))
    return im


def paste_mono(im, m, x, y, h):
    if m is None:
        return
    k = h / 400.0  # Mono is ~400 px tall in the 720 px render
    mm = m.resize((max(2, int(m.width * k)), max(2, int(m.height * k))), Image.LANCZOS)
    im.paste(mm, (int(x - mm.width / 2), int(y - mm.height * 0.5)), mm)


def shot_float(s, t):
    im = geo_backdrop(t)
    fr, cy = climber_frame(0.5, t, True, 0.0)
    im.paste(fr, (int(0.8 * W - fr.width / 2), int(H / 2 + math.sin(t * 1.1) * 5 - cy)), fr)
    u = ease((t - s["t0"]) / 3.5)  # he pushes off from the hatch, then floats a little way from the car
    x = 0.8 * W - 180 - 170 * u + 20 * math.sin(t * 0.21); y = H * 0.47 + math.sin(t * 0.8) * 14
    paste_mono(im, mono_img("float", t), x, y, 190)
    draw_satellites(im, t)
    return im


def shot_drift(s, t):
    im = geo_backdrop(t)
    fr, cy = climber_frame(0.5, t, True, 0.0)
    im.paste(fr, (int(0.8 * W - fr.width / 2), int(H / 2 - cy)), fr)
    u = ease((t - s["t0"] - 0.5) / 9.5)  # he lets go: drifts slowly up and away from the car (outward), waving
    x = 0.8 * W - 350 - 190 * u; y = H * 0.47 + math.sin(t * 0.8) * 12 * (1 - u) - 300 * u
    paste_mono(im, mono_img("drift", t), x, y, 190 * (1 - 0.5 * u))
    return im


SHOT_FN = dict(door=lambda s, t, h: shot_door(s, t), hatch=lambda s, t, h: shot_hatch(s, t), fall=lambda s, t, h: shot_fall(s, t),
               plat=lambda s, t, h: shot_plat(s, t), down=lambda s, t, h: shot_down(s, t), up=lambda s, t, h: shot_up(s, t),
               live=shot_live, cabin=lambda s, t, h: shot_cabin(s, t), ext=lambda s, t, h: shot_ext(s, t),
               orbit=lambda s, t, h: shot_orbit(s, t), flyby=lambda s, t, h: shot_flyby(s, t),
               float=lambda s, t, h: shot_float(s, t), drift=lambda s, t, h: shot_drift(s, t))


def shot_image(s, t, hud):
    return SHOT_FN[s["k"]](s, t, hud)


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
    d.rectangle((0, 0, W, H), fill=C["graphite"] + (int(205 * al),))
    p = plan.physics(22236.0)
    dy = -14.0 * (t - a) / 6.0  # the card drifts gently (never a still frame)
    l1 = "Reaching space: 62 mi up."
    l2 = f"Staying up: {p['need']:,.0f} mph sideways at 22,236 mi."
    d.text((W / 2, 430 + dy), "What if you took an elevator into space?", font=F["end"], fill=C["chalk"] + (int(255 * al),), anchor="mm")
    d.text((W / 2, 560 + dy), l1, font=F["box"], fill=C["chalk"] + (int(255 * al),), anchor="mm")
    tw = d.textlength(l2, font=F["box"])
    d.text((W / 2, 650 + dy), l2, font=F["box"], fill=C["marker"] + (int(255 * al),), anchor="mm")
    d.rectangle((W / 2 - tw / 2 - 24, 650 - 44 + dy, W / 2 + tw / 2 + 24, 650 + 44 + dy), outline=C["marker"] + (int(255 * al),), width=5)
    d.text((W / 2, 790 + dy), "Possibility Lab · a thought experiment · art: AI illustrations", font=F["endsub"], fill=C["chalk2"] + (int(255 * al),), anchor="mm")


def frame(t):
    hud = []
    ws = weights(t)
    acc = None
    for w, s in ws:
        im = shot_image(s, t, hud)
        a = np.asarray(im, np.float32) * w
        acc = a if acc is None else acc + a
    img = Image.fromarray(np.clip(acc + 0.5, 0, 255).astype(np.uint8)) if len(ws) > 1 else Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8))
    if 77.0 <= t <= 84.5:  # a slight shake through the cloud deck (smooth, a few px)
        k = math.sin(math.pi * (t - 77.0) / 7.5) * 4.0
        img = img.transform((W, H), Image.AFFINE, (1, 0, k * math.sin(t * 23.0) + 0.5 * k * math.sin(t * 37.0), 0, 1, k * math.sin(t * 19.0 + 1)), Image.BILINEAR)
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
