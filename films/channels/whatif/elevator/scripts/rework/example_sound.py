"""Sound for the 42 s rework example (no voice): the film's pulse + ASMR textures, cued to the example's beats.
  python3 -I example_sound.py <out.wav>
"""
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.argv_save = list(sys.argv)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import sound as S  # noqa: E402  (pluck, band_noise, soft_tap, rustle, creak, breath, lowpass_fft, limit, measure, write_wav)

SR = S.SR; DUR = 42.0; N = int(DUR * SR); T = np.arange(N) / SR
out = np.zeros((2, N))
CH = [[0, 4, 7, 11, 16], [2, 6, 9, 14, 18], [-3, 4, 7, 9, 16], [2, 6, 9, 14, 18]]
ARP = [0, 2, 1, 3, 2, 4, 3, 1]


def gain(t):
    g = 1.0
    if 12.6 < t < 17.0:  # the fall: the pulse drops out
        g = 0.15 + 0.85 * max(0.0, (t - 16.0)) if t > 16.0 else 0.15
    if t < 1.0:
        g *= t
    if t > 40.0:
        g *= max(0.0, (42.0 - t) / 2.0)
    return g


def key(t):
    return 5 if t < 28.8 else (7 if t < 38.0 else 9)


beat = 0.3
tn = 0.0; i = 0
while tn < DUR:
    g = gain(tn)
    bright = 0.35 + 0.35 * (tn > 28.8)
    bar = int(tn / (beat * 16)); chord = CH[bar % 4]; step = i % 8
    f = 220 * 2 ** ((chord[ARP[step] % len(chord)] + key(tn)) / 12)
    if g > 0.02:
        S.pluck(out, tn, f * (2 if (tn > 28.8 and step in (3, 5)) else 1), 0.09 * g, bright, pan=0.35 * math.sin(step * 1.3))
    tn += beat; i += 1


def add(t, sig, pan=0.0):
    i0 = int(t * SR)
    if i0 >= N:
        return
    n = min(len(sig), N - i0)
    out[0, i0:i0 + n] += sig[:n] * (1 - pan) ** 0.5; out[1, i0:i0 + n] += sig[:n] * (1 + pan) ** 0.5


def whoosh(dur, lo, hi, amp, rise=0.5):
    n = int(dur * SR); x = S.band_noise(n, lo, hi); u = np.linspace(0, 1, n)
    e = np.where(u < rise, np.sin(np.pi / 2 * u / rise) ** 2, np.cos(np.pi / 2 * (u - rise) / (1 - rise)) ** 2)
    return amp * e * x / (np.abs(x).max() + 1e-9)


# ASMR bed: room tone + vent hiss, very soft, all the way
for side in (0, 1):
    out[side] += 0.025 * S.band_noise(N, 600, 120) + 0.02 * S.band_noise(N, 14, 5) * (0.8 + 0.2 * np.sin(2 * np.pi * T / 9 + side))
# the swoop: air rushing past, muffled, thinning out as the sky turns black
add(0.2, whoosh(6.5, 160, 18, 0.5, 0.35), -0.2); add(0.6, whoosh(5.5, 300, 30, 0.3, 0.4), 0.25)
# arrival, the scale, the step, the fall (no boom: a soft low swell)
add(7.6, S.soft_tap(0.09, 520)); add(9.8, S.soft_tap(0.08, 440)); add(10.15, S.soft_tap(0.06, 590))
add(11.3, S.rustle(0.6, 0.12), 0.2); add(11.45, S.creak(0.35, 0.08), -0.1); add(12.3, S.soft_tap(0.1, 180, decay=0.06))
add(12.9, 0.22 * whoosh(4.5, 900, 90, 1.0, 0.15)[::-1].copy())
add(13.0, S.soft_tap(0.07, 520))
# the pull-back
add(16.2, whoosh(3.2, 200, 25, 0.22, 0.6))
# captions: soft rounded taps
for t in (19.8, 21.4, 24.6, 28.8, 30.0, 35.0, 36.2, 39.4, 40.2):
    add(t, S.soft_tap(0.07, 520), 0.15); add(t + 0.07, S.soft_tap(0.035, 690), -0.15)
# the throws: a soft swish out of the tower, a dull tap where it lands; the orbit: a calm breath swell
for t0, d in ((20.6, 2.6), (23.6, 3.2), (27.2, 4.6)):
    add(t0, whoosh(0.8, 40, 6, 0.12, 0.2), 0.3)
for t in (23.2, 26.8):
    add(t, S.soft_tap(0.1, 260, decay=0.05), 0.4)
add(28.6, S.breath(6.5, 0.22))
# the two speeds: two plucks racing (high and fast vs low and slow)
for j in range(6):
    S.pluck(out, 34.0 + j * 0.12, 880 * 2 ** (j / 12), 0.06, 0.5, pan=0.4)
S.pluck(out, 34.8, 330, 0.07, 0.4, pan=-0.3)
# the tease: an airy swell
add(37.6, S.breath(5.0, 0.16))

x = S.lowpass_fft(out)
x /= np.abs(x).max() + 1e-9; x *= 0.5
with tempfile.TemporaryDirectory() as d:
    tmp = Path(d) / "a.wav"
    for _ in range(3):
        S.write_wav(tmp, x); I, TP = S.measure(tmp); x *= 10 ** ((-17.0 - I) / 20); x = S.limit(x, 10 ** (-3.0 / 20))
S.write_wav(sys.argv_save[1], x)
I, TP = S.measure(sys.argv_save[1]); print(f"{sys.argv_save[1]}: {DUR:.0f} s, {I:.1f} LUFS, TP {TP:.1f} dBTP")
