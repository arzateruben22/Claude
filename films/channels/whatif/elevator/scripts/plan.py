"""The film as data: chapters, the car's height h(t), shots, chips, voice slots, sound cues and the live-view camera.

  python3 -I plan.py <film_dir>            # writes timeline/film.json, timeline/voice_slots.json, out/chapters.txt
  python3 -I plan.py <film_dir> --live <frames.json> [t0 t1]   # the live-view frames view.html must render

All HUD numbers come from the formulas of calc.py (same constants), evaluated at the car's height.
"""
import json
import math
import re
import sys
from pathlib import Path

# ---- calc.py's constants and formulas (do not change: the HUD must match calc.out)
R_MI = 3959.0; GM = 398600.4418; W_EARTH = 7.2921159e-5; MPH = 2236.936


def physics(h):
    r = (R_MI + h) * 1.609344
    return dict(weight=(R_MI / (R_MI + h)) ** 2 * 100, car=W_EARTH * r * MPH, need=math.sqrt(GM / r) * MPH,
                horizon=math.sqrt(2 * R_MI * h + h * h))


FPS = 30
CH = [  # code, title, start (s)
    ("00", "Cold open: should he step out?", 0.0),
    ("01", "Ground floor (0 to 1 mi)", 18.0),
    ("02", "Above the clouds (to 7 mi)", 80.0),
    ("03", "The deadly line (to 12 mi)", 140.0),
    ("04", "Space (to 62 mi)", 198.0),
    ("05", "The twist (62 mi)", 260.0),
    ("06", "The space station (to 250 mi)", 330.0),
    ("07", "The long climb (to 22,236 mi)", 392.0),
    ("08", "Arrival (22,236 mi)", 458.0),
    ("09", "He floats", 503.0),
    ("10", "Bonus: any higher?", 548.0),
]
END = 564.0


def ch_start(code):
    return next(s for c, _, s in CH if c == code)


def ch_end(code):
    i = [c for c, _, _ in CH].index(code)
    return CH[i + 1][2] if i + 1 < len(CH) else END


# ---- the car's height (miles): monotone cubic through keys in asinh space (eases, never overshoots)
HKEYS = [(17.0, 0.0), (30.0, 0.0), (64.0, 1.0), (72.0, 1.0), (79.0, 1.45), (82.0, 2.1), (85.5, 7.0),
         (134.0, 7.0), (144.0, 12.0), (190.0, 12.0), (201.5, 62.0), (327.0, 62.0), (334.5, 250.0),
         (394.0, 250.0), (461.0, 22236.0), (END + 5, 22236.0)]
U = lambda h: math.asinh(h / 0.3)
UI = lambda u: 0.3 * math.sinh(u)


def _pchip(keys):
    xs = [k[0] for k in keys]; ys = [U(k[1]) for k in keys]; n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [0.0] * n
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0:
            w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1]); w2 = (xs[i + 1] - xs[i]) + 2 * (xs[i] - xs[i - 1])
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    return xs, ys, m


_X, _Y, _M = _pchip(HKEYS)


def height(t):
    """Height of the car (mi). The cold open shows the 62 mi door, then rewinds to the ground floor."""
    if t < 13.5:
        return 62.0
    if t < 17.0:
        u = (t - 13.5) / 3.5; s = u * u * (3 - 2 * u)
        return UI(U(62.0) * (1 - s))
    if t >= _X[-1]:
        return _Y[-1]
    i = max(j for j in range(len(_X) - 1) if _X[j] <= t)
    hh = _X[i + 1] - _X[i]; s = (t - _X[i]) / hh
    h00 = 2 * s ** 3 - 3 * s ** 2 + 1; h10 = s ** 3 - 2 * s ** 2 + s; h01 = -2 * s ** 3 + 3 * s ** 2; h11 = s ** 3 - s ** 2
    return max(0.0, UI(h00 * _Y[i] + h10 * hh * _M[i] + h01 * _Y[i + 1] + h11 * hh * _M[i + 1]))


# climb segments (for the honest "time xN" badge: the car's assumed 200 mph vs screen time)
CLIMBS = [(30.0, 64.0), (72.0, 85.5), (134.0, 144.0), (190.0, 201.5), (327.0, 334.5), (394.0, 461.0)]


def time_factor(t):
    for a, b in CLIMBS:
        if a <= t <= b:
            real_s = (height(b) - height(a)) / 200.0 * 3600
            return a, b, real_s / (b - a)
    return None


# ---- shots: type, t0, t1, params (comp.py draws them; cross-dissolves of 'xf' seconds at each cut)
SHOTS = [  # k: shot kind; cam: live-view camera variant (None = the base POV camera); comp.py draws them
    dict(k="door", t0=0.0, t1=3.9, kb=[[1.0, 0.5, 0.5], [1.05, 0.42, 0.5]]),
    dict(k="hatch", t0=3.6, t1=18.4, cam="hatch", seq="cold", freeze=[5.2, 7.0], rewind=[13.5, 17.6]),
    dict(k="plat", t0=18.0, t1=38.0, kb=[[1.0, 0.5, 0.5], [1.16, 0.47, 0.62]], away=[29.0, 38.0]),
    dict(k="down", t0=37.0, t1=47.0, cam="down"),
    dict(k="ext", t0=46.0, t1=56.0, sc=0.62, x=0.55, birds=[46.5, 55.5]),
    dict(k="cabin", t0=56.0, t1=66.0),
    dict(k="up", t0=66.0, t1=76.0, cam="up"),
    dict(k="ext", t0=76.0, t1=90.0, sc=0.6, x=0.5, punch=[78.5, 82.5]),
    dict(k="live", t0=90.0, t1=96.0),
    dict(k="orbit", t0=96.0, t1=108.0, cam="orbit", sc=0.58, x=0.58, sweep=24.0),
    dict(k="live", t0=108.0, t1=126.0, planes=[[109.0, 121.0, 0.62, 1], [113.5, 125.0, 0.8, -1]]),
    dict(k="cabin", t0=126.0, t1=140.0),
    dict(k="flyby", t0=140.0, t1=146.0, dir=1),
    dict(k="cabin", t0=146.0, t1=160.0, frost=[149.0, 198.0]),
    dict(k="live", t0=160.0, t1=178.0),
    dict(k="down", t0=178.0, t1=188.0, cam="down"),
    dict(k="ext", t0=188.0, t1=198.5, sc=0.6, x=0.62),
    dict(k="live", t0=198.0, t1=214.0),
    dict(k="cabin", t0=214.0, t1=234.0),
    dict(k="orbit", t0=234.0, t1=250.0, cam="orbit", sc=0.62, x=0.56, sweep=-26.0),
    dict(k="door", t0=250.0, t1=262.0, kb=[[1.04, 0.5, 0.5], [1.18, 0.32, 0.5]]),
    dict(k="fall", t0=262.0, t1=274.0, cam="hatchdown", seq="fall"),
    dict(k="ext", t0=274.0, t1=302.0, sc=0.55, x=0.46, gap=[276.0, 330.0]),
    dict(k="cabin", t0=302.0, t1=330.0, gap=[276.0, 330.0]),
    dict(k="live", t0=330.0, t1=352.0, iss=[[336.0, 1.3], [346.5, 1.1]]),
    dict(k="cabin", t0=352.0, t1=372.0),
    dict(k="flyby", t0=372.0, t1=378.0, dir=-1),
    dict(k="ext", t0=378.0, t1=392.0, sc=0.6, x=0.6),
    dict(k="live", t0=392.0, t1=416.0),
    dict(k="orbit", t0=416.0, t1=428.0, cam="orbit", sc=0.5, x=0.6, sweep=20.0),
    dict(k="live", t0=428.0, t1=440.0),
    dict(k="ext", t0=440.0, t1=458.0, sc=0.56, x=0.47),
    dict(k="live", t0=458.0, t1=476.0),
    dict(k="cabin", t0=476.0, t1=490.0),
    dict(k="ext", t0=490.0, t1=503.0, sc=0.42, x=0.79, box=[490.5, 503.0]),
    dict(k="float", t0=503.0, t1=533.0, seq="float"),
    dict(k="door", t0=533.0, t1=548.0, kb=[[1.0, 0.5, 0.5], [1.08, 0.4, 0.52]], hud_off=True),
    dict(k="drift", t0=548.0, t1=END, seq="drift"),
]
XF = 0.6  # cross-dissolve length (s) at each cut

# ---- chips (max two per chapter; none repeats a spoken line). kind: calc (marker ≈), part (chalk), anchor (blue ◆)
CHIPS = [
    dict(t0=7.0, t1=12.6, text="YES or NO?", kind="calc", big=True),
    dict(t0=22.5, t1=29.0, text="Ground floor: 0 mi", kind="part"),
    dict(t0=64.5, t1=72.0, text="Horizon: {hz} mi away", kind="calc", at=1.0),
    dict(t0=110.0, t1=117.0, text="Airliners cruise ~35,000 ft", kind="part"),
    dict(t0=118.0, t1=125.5, text="Most weather happens below here", kind="part"),
    dict(t0=150.0, t1=158.0, text="Armstrong limit ≈ 12 mi", kind="part"),
    dict(t0=205.5, t1=212.5, text="Kármán line: 62 mi", kind="part"),
    dict(t0=222.0, t1=229.5, text="Horizon: {hz} mi away", kind="calc", at=62.0),
    dict(t0=284.0, t1=293.0, text="Too slow by {gap} mph", kind="calc", at=62.0),
    dict(t0=356.0, t1=363.0, text="The car here: {car} mph sideways", kind="calc", at=250.0),
    dict(t0=373.0, t1=380.0, text="Weight {wt}%: he'd still fall", kind="calc", at=250.0),
    dict(t0=404.0, t1=411.0, text="The real climb: 4.6 days at 200 mph", kind="anchor"),
    dict(t0=470.0, t1=477.0, text="Geostationary height", kind="part"),
    dict(t0=515.0, t1=523.5, text="Earth's pull here: {wt}%… he floats anyway", kind="calc", at=22236.0),
    dict(t0=537.0, t1=545.0, text="At 62 mi: NO.  At 22,236 mi: YES.", kind="calc", big=True),
]


def chip_text(c):
    if "at" not in c:
        return c["text"]
    p = physics(c["at"])
    return c["text"].format(hz=f"{p['horizon']:,.0f}", gap=f"{round(p['need']) - round(p['car']):,}",
                            car=f"{p['car']:,.0f}", wt=f"{p['weight']:.0f}")


# ---- voice (owner's ElevenLabs clips, voice/README.md). HOOK 1.5 s into its chapter; CLIFF ends 1 s before the next.
def voice_lines(film):
    txt = (film / "voice/README.md").read_text()
    sec = txt.split("## Possibility Lab", 1)[1]
    return {m.group(1): m.group(2) for m in re.finditer(r"\[(pl-\d\d-(?:hook|cliff|bonus))\]\s+\"([^\"]+)\"", sec)}


def voice_slots(film):
    lines = voice_lines(film); out = []
    for code, _, start in CH:
        for kind in ("hook", "cliff", "bonus"):
            key = f"pl-{code}-{kind}"
            if key not in lines:
                continue
            text = lines[key]; words = len(text.replace("...", " ").split()); dur = round(words / 2.6 + 1.0, 2)
            if kind == "cliff":
                st = ch_end(code) - 1.0 - dur
            else:
                st = start + 1.5
            out.append(dict(code=key, text=text, start_s=round(st, 2), max_dur_s=dur, words=words))
    return out


# ---- sound cues (sound.py)
def cues():
    c = [dict(t=ch["t0"], k="tap") for ch in CHIPS]
    c += [dict(t=5.2, k="freeze"), dict(t=13.5, k="rewind"), dict(t=79.0, k="cloud"), dict(t=109.0, k="plane"), dict(t=113.5, k="plane"),
          dict(t=490.5, k="box"), dict(t=505.0, k="breath"), dict(t=558.0, k="end")]
    # Mono's moves (soft vinyl creak / fabric rustle)
    for t in (3.7, 7.2, 9.6, 262.6, 264.4, 265.5, 503.5, 507.0, 513.0, 521.0, 549.5, 553.0):
        c.append(dict(t=t, k="rustle"))
    c += [dict(t=264.4, k="hatch"), dict(t=266.6, k="letgo")]
    return sorted(c, key=lambda x: x["t"])


# ---- the live view's camera (km, radians) for view.html
D2R = math.pi / 180
SUN = [0.45, 0.8, 0.35]; _n = math.sqrt(sum(x * x for x in SUN)); SUN = [x / _n for x in SUN]
COFF = [800.0, 0.0, 6100.0]
LON0 = 7.5 * D2R  # the platform: on the equator in the Gulf of Guinea (between São Tomé and Gabon)


def smooth(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)


def camera(t, var=None):
    h = height(t); alt = h * 1.609344 + 0.03
    Rk = 6371.0; dip = math.degrees(math.acos(Rk / (Rk + alt)))
    k = 0.08 + 0.92 * smooth(math.log10(300), math.log10(30000), math.log10(max(alt, 1)))
    pitch = -(dip + 4.0 + k * (90 - dip - 4.0))
    yaw = 60.0 + 4.0 * math.sin(t / 37.0)
    # from the climb to the ISS on, turn to look west-northwest over the open Gulf of Guinea (ocean-dominant view),
    # then, as the camera tips down toward the whole Earth, to north-up
    yaw = yaw + (-60.0 - yaw) * smooth(326.0, 340.0, t)
    yaw = yaw + (0.0 - yaw) * smooth(394.0, 461.0, t)
    fov = 50.0 - 10.0 * smooth(3000, 30000, alt)
    expo = 0.6 - 0.27 * smooth(15, 160, alt)
    fog = 0.0
    if 1.45 < h < 1.9:  # crossing the cumulus deck (~1.6 mi): a short white-out
        fog = smooth(1.45, 1.58, h) * (1 - smooth(1.7, 1.9, h))
    roll = 0.0
    camX = camZ = 0.0
    if t >= 548.0:  # bonus: the view backs away (he drifts outward)
        alt += 3000.0 * smooth(549.0, 562.0, t)
    if var == "hatch":  # outside the car at the 62 mi door, looking out at the curve
        alt, pitch, yaw, fov, expo = 100.0, -15.0, 60.0 + 3.0 * math.sin(t / 5.0), 50.0, 0.33
    elif var == "hatchdown":  # above the door, looking down past Mono at Earth
        alt, pitch, yaw, fov, expo = 101.0, -40.0 - 32.0 * smooth(266.4, 270.5, t), 60.0, 50.0, 0.33
    elif var == "up":  # from the car's roof, up the ribbon (low angle)
        pitch = 22.0 + 3.0 * math.sin(t / 3.0)
    elif var == "down":  # from the car's floor, down the ribbon (high angle)
        pitch = -80.0; yaw = yaw + 8.0 * math.sin(t / 4.0)
    elif var == "orbit":  # slow orbit around the car: the background sweeps
        s0 = next(x for x in SHOTS if x.get("cam") == "orbit" and x["t0"] - 1.5 <= t <= x["t1"] + 1.5)
        yaw += s0["sweep"] * ((t - s0["t0"]) / (s0["t1"] - s0["t0"]) - 0.5); pitch += 3.0
    far = smooth(110.0, 300.0, alt) if t >= 300.0 else 0.0  # orbit-view cloud/land style (only ch6 on)
    # from ch7 on, the day/night line slowly crosses the Earth (the Sun's direction turns ~100 deg about Earth's axis)
    a = math.radians(100.0) * smooth(392.0, 564.0, t)
    sun = [SUN[0] * math.cos(a) - SUN[1] * math.sin(a), SUN[0] * math.sin(a) + SUN[1] * math.cos(a), SUN[2]]
    waves = 1.0 if var == "down" and alt < 3.0 else 0.0
    return dict(waves=waves, far=far, alt=alt, pitch=pitch * D2R, yaw=yaw * D2R, roll=roll * D2R, fovY=fov * D2R, expo=expo, sunI=20.0,
                fog=fog, drift=t * 0.03, camX=camX, camZ=camZ, sunD=sun, cOff=COFF, lon0=LON0)


LIVE_KINDS = {"live", "cabin", "ext", "fall", "float", "drift", "hatch", "down", "up", "orbit", "flyby"}
FAST = [(76.0, 86.0), (189.0, 203.0), (262.0, 274.0), (326.0, 336.0)]


def live_times(t0=0.0, t1=END):
    """(t, variant) pairs the live view must be rendered for; variant None = the base camera."""
    ts = set()
    for s in SHOTS:
        if s["k"] not in LIVE_KINDS:
            continue
        a = max(t0, s["t0"] - XF - 0.3); b = min(t1, s["t1"] + XF + 0.3)
        t = math.floor(a * 6) / 6
        while t <= b + 1e-9:
            fast = any(x <= t <= y for x, y in FAST)
            ts.add((round(t, 3), s.get("cam")))
            t += (1 / 15) if fast else (1 / 6)
    return sorted(ts, key=lambda x: (x[1] or "", x[0]))


def frame_name(t, var=None):
    return (f"{var}_" if var else "") + f"t{int(round(t * 1000)):07d}"


if __name__ == "__main__":
    film = Path(sys.argv[1])
    if "--live" in sys.argv:
        i = sys.argv.index("--live"); out = sys.argv[i + 1]
        a, b = (float(sys.argv[i + 2]), float(sys.argv[i + 3])) if len(sys.argv) > i + 3 else (0.0, END)
        fr = [dict(name=frame_name(t, v), **camera(t, v)) for t, v in live_times(a, b)]
        json.dump(fr, open(out, "w")); print(len(fr), "live frames ->", out); sys.exit()
    slots = voice_slots(film)
    (film / "timeline").mkdir(exist_ok=True)
    json.dump(slots, open(film / "timeline/voice_slots.json", "w"), indent=1, ensure_ascii=False)
    chips = [dict(t0=c["t0"], t1=c["t1"], text=chip_text(c), kind=c["kind"], big=c.get("big", False)) for c in CHIPS]
    heights = {f"{t:.0f}": round(height(t), 3) for t in range(0, int(END) + 1, 2)}
    film_json = dict(title="What If You Took an Elevator Into Space?", channel="whatif", fps=FPS, size=[1920, 1080],
                     duration_s=END, aiArt=True,
                     aiArtNote="Plates are the owner's ChatGPT illustrations (art/plates.json); Mono seen whole (cold open, twist, payoff, bonus) is the channel's 3D robot (set/robot.js), animated.",
                     chapters=[dict(code=c, title=n, start_s=s, end_s=ch_end(c)) for c, n, s in CH],
                     shots=SHOTS, chips=chips, cues=cues(), climbs=CLIMBS, height_every_2s=heights,
                     hud_formulas="calc.py: weight=(R/(R+h))^2, car=w*(R+h), needed=sqrt(GM/(R+h)); R=3959 mi")
    json.dump(film_json, open(film / "timeline/film.json", "w"), indent=1, ensure_ascii=False)
    (film / "out").mkdir(exist_ok=True)
    with open(film / "out/chapters.txt", "w") as f:
        for c, n, s in CH:
            f.write(f"{int(s // 60)}:{int(s % 60):02d} {n}\n")
    for s in slots:
        print(f"{s['code']:12s} {s['start_s']:7.2f} +{s['max_dur_s']:4.1f}  {s['text']}")
    for h in (1, 7, 12, 62, 250, 22236):
        p = physics(h); print(h, f"{p['weight']:.1f}% car {p['car']:,.0f} need {p['need']:,.0f} hz {p['horizon']:,.0f}")
    for t in (0, 14, 17, 20, 40, 64, 72, 79, 80, 81, 82, 85.5, 140, 144, 200, 202, 330, 335, 400, 420, 440, 458, 461):
        print(t, round(height(t), 3))
    print(len(live_times()), "live frames")
