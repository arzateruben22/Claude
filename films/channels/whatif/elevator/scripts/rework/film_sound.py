"""Sound bed for the v3 film (no voice): the channel pulse + an ASMR layer, cued to timeline.js.
  python3 -I film_sound.py <out.wav> [t0 t1]
Music: A-lydian plucks (100 BPM 8ths), key steps up by chapter, drops out for the fall, lifts at the orbit reveal and arrival.
ASMR: cabin room tone + vent hiss, soft roller clicks paced by the climb, muffled wind in thick air (silent in space),
soft rounded taps under each caption, rustles when Mono moves, bubbling for the glass, breath-like swells; nothing booms
in a vacuum. Low-passed at ~10 kHz; -17 LUFS, true peak under -1.5 dBTP. mux_voice.py ducks all of it under the voice.
"""
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent)); sys.path.insert(0, str(HERE))
import sound as S  # noqa: E402
import plan3  # noqa: E402

SR = S.SR
CAPTION_T = [6.2, 34.0, 104.5, 143.0, 171.8, 193.0, 228.5, 249.3, 253.9, 259.2, 276.0, 352.5, 410.0, 449.8, 464.5, 499.5, 545.0]
KEY = {"00": 5, "01": 0, "02": 2, "03": 3, "04": 5, "05": 5, "06": 7, "07": 8, "08": 10, "09": 12, "10": 12}
CHORDS = [[0, 4, 7, 11, 16], [2, 6, 9, 14, 18], [-3, 4, 7, 9, 16], [2, 6, 9, 14, 18]]
ARP = [0, 2, 1, 3, 2, 4, 3, 1]


def chapter(t):
    c = "00"
    for code, _, s in plan3.CH:
        if t >= s:
            c = code
    return c


def mgain(t):
    g = 1.0
    if 233.0 < t < 246.0:
        g = 0.12 + 0.88 * max(0.0, min(1.0, (t - 244.0) / 2.0)) if t > 244 else 0.12
    if 13.4 < t < 18.0:
        g = 0.45
    if t < 1.0:
        g *= t
    if t > plan3.END - 3:
        g *= max(0.0, (plan3.END - t) / 3.0)
    return g


def build(t0, t1):
    N = int((t1 - t0) * SR); T = t0 + np.arange(N) / SR; out = np.zeros((2, N))
    beat = 0.3; tn = math.ceil(t0 / beat) * beat
    while tn < t1:
        ch = chapter(tn); g = mgain(tn); step = int(round(tn / beat)) % 8; bar = int(tn / (beat * 16)); chord = CHORDS[bar % 4]
        h = plan3.car_mi(tn); hl = min(1.0, math.log10(1 + h) / math.log10(22237)); bright = 0.25 + 0.5 * hl
        f = 220 * 2 ** ((chord[ARP[step] % len(chord)] + KEY[ch]) / 12)
        lift = (259.2 < tn < 266) or (449.5 < tn < 470) or (491 < tn < 536)
        if g > 0.02:
            S.pluck(out, tn - t0, f * (2 if lift and step in (3, 5) else 1), 0.09 * g, bright, pan=0.35 * math.sin(step * 1.3))
        if step == 0 and g > 0.02:
            fb = 55 * 2 ** ((chord[0] + KEY[ch]) / 12); i0 = int((tn - t0) * SR); n = min(int(2.2 * SR), N - i0)
            if n > 0:
                tt = np.arange(n) / SR; out[:, i0:i0 + n] += 0.11 * g * np.sin(2 * np.pi * fb * tt) * np.minimum(1, tt / 0.02) * np.exp(-tt / 0.9)
        tn += beat

    def add(t, sig, pan=0.0):
        i0 = int((t - t0) * SR)
        if i0 >= N or i0 + len(sig) <= 0:
            return
        a = max(0, -i0); i0 = max(0, i0); n = min(len(sig) - a, N - i0)
        out[0, i0:i0 + n] += sig[a:a + n] * (1 - pan) ** 0.5; out[1, i0:i0 + n] += sig[a:a + n] * (1 + pan) ** 0.5

    def whoosh(dur, lo, hi, amp, rise=0.5):
        n = int(dur * SR); x = S.band_noise(n, lo, hi); u = np.linspace(0, 1, n)
        e = np.where(u < rise, np.sin(np.pi / 2 * u / rise) ** 2, np.cos(np.pi / 2 * (u - rise) / (1 - rise)) ** 2)
        return amp * e * x / (np.abs(x).max() + 1e-9)

    # ---- ASMR layer
    for side in (0, 1):
        out[side] += 0.016 * S.band_noise(N, 600, 120) + 0.012 * S.band_noise(N, 14, 5) * (0.8 + 0.2 * np.sin(2 * np.pi * T / 11 + side))
        out[side] += 0.006 * np.sin(2 * np.pi * 60 * T + side) + 0.003 * np.sin(2 * np.pi * 120 * T)
    ts = np.arange(t0, t1 + 0.05, 0.05); hs = np.array([plan3.car_mi(x) for x in ts])
    v = np.clip(np.log10(1 + np.abs(np.gradient(hs, 0.05)) * 4) / 1.2, 0, 1)
    phase = np.cumsum(0.5 + 3.0 * v) * 0.05; ticks = ts[1:][np.diff(np.floor(phase)) > 0]
    n = int(0.08 * SR); tt = np.arange(n) / SR
    click = (np.sin(2 * np.pi * 310 * tt) * np.exp(-tt / 0.012) + 0.35 * np.sin(2 * np.pi * 1150 * tt) * np.exp(-tt / 0.004)) * np.minimum(1, tt / 0.0015)
    for j, tk in enumerate(ticks):
        add(tk, 0.06 * (0.85 + 0.3 * S.rng.random()) * click, 0.25 if j % 2 else -0.25)
    air = np.exp(-hs * MI_KM / 4.0 / 1.0) * np.clip(1 - (hs - 9) / 4, 0, 1)
    wenv = np.interp(T, ts, air * (0.25 + 0.75 * v))
    for side in (0, 1):
        out[side] += 0.35 * wenv * S.band_noise(N, 420, 45)
    # ---- cues
    for t in CAPTION_T:
        add(t, S.soft_tap(0.07, 520), 0.15); add(t + 0.07, S.soft_tap(0.035, 690), -0.15)
    add(13.3, whoosh(4.6, 300, 30, 0.35, 0.7), 0.0)                       # the rewind down the ribbon (into thicker air)
    add(70.5, whoosh(6.0, 260, 30, 0.4, 0.45))                            # through the cloud deck
    for t in (80, 86):
        add(t, whoosh(9.0, 900, 120, 0.08, 0.5), 0.3)                     # distant airliners, muffled
    for k in range(60):                                                   # the glass: soft bubbling
        tb = 135.5 + k * 0.23 + 0.1 * math.sin(k * 7.1)
        add(tb, S.soft_tap(0.02 + 0.015 * ((k * 37) % 5) / 5, 700 + 180 * ((k * 13) % 7)), 0.5 * math.sin(k))
    for t in (3.0, 6.6, 9.2, 19.0, 222.8, 231.8, 233.4, 491.2, 495.0, 536.6, 542.0):
        add(t, S.rustle(0.5, 0.06), 0.3 * math.sin(t)); add(t + 0.12, S.creak(0.3, 0.035), -0.2)
    add(224.2, S.soft_tap(0.08, 300, decay=0.05))                         # stepping on the scale
    add(233.4, 0.18 * whoosh(5.0, 900, 90, 1.0, 0.15)[::-1].copy())       # he lets go: a low swell, no boom
    for t0_, d in ((247.5, 2.6), (251.5, 3.2), (256.0, 4.6)):
        add(t0_, whoosh(0.8, 40, 6, 0.1, 0.2), 0.3)
    for t in (250.1, 254.7):
        add(t, S.soft_tap(0.09, 260, decay=0.05), 0.4)
    add(258.8, S.breath(7.0, 0.2))                                        # the orbit: a calm breath
    for j in range(6):
        S.pluck(out, 268.3 + j * 0.12 - t0, 880 * 2 ** (j / 12), 0.05, 0.5, pan=0.4)
    S.pluck(out, 268.9 - t0, 330, 0.06, 0.4, pan=-0.3)
    add(290.0, whoosh(8.0, 200, 30, 0.12, 0.8)[::-1].copy())              # rewind back up into the door
    add(330.8, S.breath(3.0, 0.08))                                       # the station: silent in vacuum, a soft shimmer
    add(380.0, whoosh(58.0, 600, 60, 0.05, 0.5))                          # the spin: a very soft airy bed
    for j, (a, b) in enumerate(((0, 0), (7, 7))):
        S.pluck(out, 464.4 + j * 0.25 - t0, 440 * 2 ** (a / 12), 0.08, 0.5)
    add(491.0, S.breath(7.5, 0.16)); add(500.0, S.breath(7.0, 0.1))
    for j, sm in enumerate((0, 7, 6)):
        S.pluck(out, 551.0 + j * 9 / 30 - t0, 440 * 2 ** (sm / 12), 0.16, 0.45, dur=2.0)
    return out


MI_KM = 1.609344


def main():
    outp = sys.argv[1]
    t0, t1 = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (0.0, plan3.END)
    x = S.lowpass_fft(build(t0, t1)); x /= np.abs(x).max() + 1e-9; x *= 0.5
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d) / "a.wav"
        for _ in range(3):
            S.write_wav(tmp, x); I, TP = S.measure(tmp); x *= 10 ** ((-17.0 - I) / 20); x = S.limit(x, 10 ** (-3.0 / 20))
    S.write_wav(outp, x); I, TP = S.measure(outp); print(f"{outp}: {t1 - t0:.1f} s, {I:.1f} LUFS, TP {TP:.1f} dBTP")


if __name__ == "__main__":
    main()
