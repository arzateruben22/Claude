"""Procedural sound bed (no voice): 48 kHz stereo WAV.

  python3 -I sound.py <out.wav> [t0 t1]

- a curious, playful plucked pulse in A lydian (100 BPM 8ths = the channel's 50 BPM 16ths) that steps up in key and
  gets brighter with height; a soft pad and bass under it
- an ASMR layer (asmr()): cabin room tone and vent hiss, soft roller clicks matched to the climb, muffled hull wind
  below ~12 mi, frost crackles in ch3, soft rounded taps for chips, rustles/creaks when Mono moves, a breath-like swell
  at the payoff; nothing booms in space; the whole mix is low-passed at ~10 kHz
- wind rush in the lower atmosphere (louder while climbing fast), fading to near-silence above ~12 mi
- a soft blip per chip, a low thud + downward whoosh for the fall, whooshes for the cloud deck / ISS / rewind,
  an airy sting at the payoff and the channel's signature plucks (A4, E5, D#5, 9 frames apart) on the end card
Integrated loudness is set to -17 LUFS (measured with ffmpeg ebur128) with true peak kept under -1.5 dBTP.
"""
import json
import math
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import plan  # noqa: E402

SR = 48000
rng = np.random.default_rng(11)


def env_ar(n, a, r):
    t = np.arange(n) / SR
    return np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / r)


def lowpass_box(x, n):
    c = np.cumsum(np.concatenate([[0.0], x]))
    y = (c[n:] - c[:-n]) / n
    return np.concatenate([y, np.zeros(len(x) - len(y))])


def band_noise(n, lo_n, hi_n):
    w = rng.standard_normal(n)
    a = lowpass_box(lowpass_box(w, hi_n), hi_n)
    b = lowpass_box(lowpass_box(w, lo_n), lo_n)
    return a - b


KEY = {"00": 0, "01": 0, "02": 2, "03": 3, "04": 5, "05": 5, "06": 7, "07": 8, "08": 10, "09": 12, "10": 12}
# A lydian chords (semitones from A3 = 220 Hz): Amaj7, B/A, F#m7, B/A
CHORDS = [[0, 4, 7, 11, 16], [2, 6, 9, 14, 18], [-3, 4, 7, 9, 16], [2, 6, 9, 14, 18]]
ARP = [0, 2, 1, 3, 2, 4, 3, 1]


def chapter_at(t):
    code = "00"
    for c, _, s in plan.CH:
        if t >= s:
            code = c
    return code


def music_gain(t):
    g = 1.0
    if 265.5 <= t <= 273.0:  # the fall: the music drops out
        g = 0.12
    elif 263.5 <= t < 265.5:
        g = 1 - 0.88 * (t - 263.5) / 2
    elif 273.0 < t < 276.0:
        g = 0.12 + 0.88 * (t - 273.0) / 3
    if 5.2 <= t <= 7.0:  # the cold-open freeze: hold the breath
        g = 0.3
    if t > 560.0:
        g *= max(0.0, 1 - (t - 560.0) / 4.0)
    return g


def pluck(buf, t, f, amp, bright, dur=1.1, pan=0.0):
    i0 = int(t * SR); n = int(dur * SR)
    if i0 >= buf.shape[1]:
        return
    n = min(n, buf.shape[1] - i0)
    tt = np.arange(n) / SR
    s = np.zeros(n)
    for k in range(1, 6):
        s += (bright ** (k - 1)) / k * np.sin(2 * np.pi * f * k * tt) * np.exp(-tt * (3.0 + 2.2 * k))
    s *= np.minimum(1.0, tt / 0.004) * amp
    buf[0, i0:i0 + n] += s * (1 - pan) * 0.5 ** 0.5 * 1.2
    buf[1, i0:i0 + n] += s * (1 + pan) * 0.5 ** 0.5 * 1.2


def build(t0, t1):
    N = int((t1 - t0) * SR)
    T = t0 + np.arange(N) / SR
    out = np.zeros((2, N))
    # ---- music: plucks + bass + pad
    beat = 60 / 100 / 2
    k = 0
    tn = math.ceil(t0 / beat) * beat
    while tn < t1:
        ch = chapter_at(tn); g = music_gain(tn)
        h = plan.height(tn); hl = min(1.0, math.log10(1 + h) / math.log10(22237))
        bright = 0.25 + 0.55 * hl
        bar = int(tn / (beat * 16)); chord = CHORDS[bar % 4]; step = int(round(tn / beat)) % 8
        semi = chord[ARP[step] % len(chord)] + KEY[ch]
        f = 220 * 2 ** (semi / 12)
        sparse = ch == "00" and step % 2 == 1
        if g > 0.01 and not sparse:
            pluck(out, tn - t0, f * (2 if step in (3, 5) and hl > 0.5 else 1), 0.10 * g * (0.8 + 0.2 * (step == 0)), bright,
                  pan=0.35 * math.sin(step * 1.3))
        if step == 0 and g > 0.01:
            fb = 55 * 2 ** ((chord[0] + KEY[ch]) / 12)
            i0 = int((tn - t0) * SR); n = min(int(2.2 * SR), N - i0)
            if n > 0:
                tt = np.arange(n) / SR
                b = 0.12 * g * np.sin(2 * np.pi * fb * tt) * np.minimum(1, tt / 0.02) * np.exp(-tt / 0.9)
                out[:, i0:i0 + n] += b
        tn += beat; k += 1
    # pad: chord tones, slow swell per bar, airier with height
    bar_len = beat * 16
    b0 = math.floor(t0 / bar_len)
    for bi in range(b0, int(t1 / bar_len) + 2):
        bs = bi * bar_len; ch = chapter_at(max(bs, 0)); chord = CHORDS[bi % 4]
        i0 = int((bs - t0) * SR); n = int(bar_len * 1.5 * SR)
        a = max(0, -i0); i0 = max(0, i0); n2 = min(n - a, N - i0)
        if n2 <= 0:
            continue
        tt = (np.arange(n2) + a) / SR
        envp = np.sin(np.pi * np.clip(tt / (bar_len * 1.5), 0, 1)) ** 2
        g = np.array([music_gain(x) for x in (bs + tt[::4800])]); g = np.interp(tt, tt[::4800], g)
        h = plan.height(bs + bar_len / 2); hl = min(1.0, math.log10(1 + h) / math.log10(22237))
        for j, sm in enumerate(chord[:4]):
            f = 220 * 2 ** ((sm + KEY[ch]) / 12)
            for det, side in ((-0.15, 0), (0.15, 1)):
                ph = rng.random() * 6.28
                v = np.sin(2 * np.pi * f * (1 + det / 100) * tt + ph) + 0.25 * hl * np.sin(2 * np.pi * 2 * f * tt + ph)
                out[side, i0:i0 + n2] += 0.016 * envp * g * v
    out += 2.5 * asmr(t0, t1, N, T)  # the ASMR layer sits ~9 dB under the music
    # ---- cues
    def add(t, sig, pan=0.0):
        i0 = int((t - t0) * SR)
        if i0 >= N or i0 + len(sig) <= 0:
            return
        a = max(0, -i0); i0 = max(0, i0); n = min(len(sig) - a, N - i0)
        out[0, i0:i0 + n] += sig[a:a + n] * (1 - pan) ** 0.5
        out[1, i0:i0 + n] += sig[a:a + n] * (1 + pan) ** 0.5

    def whoosh(dur, lo, hi, amp, shape="bell"):
        n = int(dur * SR); x = band_noise(n, lo, hi); tt = np.linspace(0, 1, n)
        e = np.sin(np.pi * tt) ** 2 if shape == "bell" else (tt ** 2 * (1 - tt) * 6.75)
        return amp * e * x / (np.abs(x).max() + 1e-9)

    for c in plan.cues():
        t, kd = c["t"], c["k"]
        if not (t0 - 6 <= t <= t1):
            continue
        if kd == "tap":  # chips / HUD: a soft, rounded, dull tap (no bright blip)
            add(t, soft_tap(0.07, 520.0), 0.15); add(t + 0.07, soft_tap(0.035, 690.0), -0.15)
        elif kd == "freeze":  # the cold-open freeze: one soft tap and a held breath
            add(t, soft_tap(0.09, 440.0))
        elif kd == "rewind":
            sig = whoosh(3.6, 120, 14, 0.18, "rise")
            add(t, sig[::-1].copy())
        elif kd == "cloud":  # muffled push through the cloud deck (heard through the hull)
            add(t, whoosh(3.6, 260, 30, 0.22))
        elif kd == "rustle":  # Mono moves: fabric rustle + a small vinyl creak
            add(t, rustle(0.5, 0.045), 0.3 * math.sin(t)); add(t + 0.12, creak(0.3, 0.03), -0.2)
        elif kd == "hatch":  # the door unlatches: a soft muffled clunk, felt (inside the car)
            add(t, soft_tap(0.12, 180.0, decay=0.06)); add(t + 0.05, soft_tap(0.05, 330.0))
        elif kd == "letgo":  # he lets go: no boom in a vacuum, only a low soft swell in the cabin
            add(t, 0.12 * whoosh(4.0, 900, 90, 1.0, "rise")[::-1].copy())
        elif kd == "breath":  # the payoff: a slow, calm breath-like swell
            add(t, breath(7.0, 0.16)); add(t + 8.5, breath(7.5, 0.1))
        elif kd == "fall":
            n = int(1.0 * SR); tt = np.arange(n) / SR
            thud = 0.55 * np.sin(2 * np.pi * np.cumsum(60 - 28 * np.minimum(1, tt / 0.5)) / SR) * np.exp(-tt / 0.28) * np.minimum(1, tt / 0.005)
            add(t, thud)
            add(t + 0.3, whoosh(6.0, 300, 20, 0.30, "rise")[::-1].copy())
        elif kd == "iss":
            sig = whoosh(1.4, 40, 4, 0.30)
            i0 = int((t - t0) * SR)
            for side, pan in ((0, -1), (1, 1)):
                pass
            add(t, sig, -0.6); add(t + 0.25, sig * 0.8, 0.6)
        elif kd == "plane":  # a distant airliner, muffled, under the clouds
            add(t, whoosh(7.0, 900, 120, 0.06))
        elif kd == "box":
            for j, sm in enumerate((0, 7)):
                pluck(out, t - t0 + j * 0.3, 440 * 2 ** (sm / 12), 0.16, 0.5)
        elif kd == "sting":
            n = int(4.5 * SR); tt = np.arange(n) / SR; e = np.minimum(1, tt / 0.6) * np.exp(-tt / 1.6)
            sig = sum(np.sin(2 * np.pi * f * tt) * (0.5 + 0.5 * np.sin(2 * np.pi * 5.5 * tt + i)) for i, f in enumerate((1318.5, 1760, 2217.5, 2637)))
            add(t, 0.05 * e * sig); add(t, whoosh(3.0, 30, 3, 0.12))
        elif kd == "end":
            for j, sm in enumerate((0, 7, 6)):  # A4, E5, D#5 — 9 frames apart
                pluck(out, t - t0 + j * 9 / 30, 440 * 2 ** (sm / 12), 0.2, 0.45, dur=2.0)
    return out


def soft_tap(amp, f, decay=0.025):
    n = int(0.25 * SR); tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * tt) * np.exp(-tt / decay) + 0.4 * np.sin(2 * np.pi * f * 0.5 * tt) * np.exp(-tt / (decay * 1.6))
    return amp * body * np.minimum(1.0, tt / 0.003)


def rustle(dur, amp):
    n = int(dur * SR); x = band_noise(n, 30, 6); tt = np.linspace(0, 1, n)
    grain = np.interp(np.arange(n), np.arange(0, n, 480), 0.4 + 0.6 * rng.random(len(range(0, n, 480))))
    return amp * np.sin(np.pi * tt) ** 1.5 * grain * x / (np.abs(x).max() + 1e-9)


def creak(dur, amp):
    n = int(dur * SR); tt = np.arange(n) / SR; f = 230 - 50 * tt / dur
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 34 * tt)))
    s = lowpass_box(lowpass_box(s, 8), 8)
    return amp * s * np.sin(np.pi * tt / dur) ** 2


def breath(dur, amp):
    n = int(dur * SR); tt = np.linspace(0, 1, n); x = band_noise(n, 240, 40)
    e = np.where(tt < 0.4, np.sin(np.pi / 2 * tt / 0.4) ** 2, np.cos(np.pi / 2 * (tt - 0.4) / 0.6) ** 2)
    return amp * e * x / (np.abs(x).max() + 1e-9)


def asmr(t0, t1, N, T):
    """Close, soft, intimate texture under the music: room tone, vent hiss, roller clicks, hull wind, frost crackles."""
    out = np.zeros((2, N))
    # cabin room tone: very soft low hum + faint air-vent hiss, independent per side (gentle width)
    for side in (0, 1):
        out[side] += 0.006 * np.sin(2 * np.pi * 60 * T + side) + 0.0035 * np.sin(2 * np.pi * 120 * T + 0.7 * side)
        out[side] += 0.012 * band_noise(N, 600, 120)        # low rumble (~80-400 Hz)
        hiss = band_noise(N, 14, 5)                           # ~3.4-9.6 kHz air hiss
        out[side] += 0.010 * hiss * (0.8 + 0.2 * np.sin(2 * np.pi * T / 11.0 + side))
    # gentle roller clicks on the ribbon, rate matched to the climb (felt more than heard)
    ts = np.arange(t0, t1 + 0.05, 0.05)
    v = np.array([min(1.0, math.log10(1 + abs(plan.height(x + 0.25) - plan.height(x - 0.25)) / 0.5 * 4) / 1.2) for x in ts])
    rate = 0.55 + 3.2 * v
    phase = np.cumsum(rate) * 0.05 + 0.3
    ticks = ts[1:][np.diff(np.floor(phase)) > 0]
    n = int(0.08 * SR); tt = np.arange(n) / SR
    click = (np.sin(2 * np.pi * 310 * tt) * np.exp(-tt / 0.012) + 0.35 * np.sin(2 * np.pi * 1150 * tt) * np.exp(-tt / 0.004)) * np.minimum(1, tt / 0.0015)
    for j, tk in enumerate(ticks):
        i0 = int((tk - t0) * SR)
        if i0 + n >= N:
            continue
        a = 0.028 * (0.85 + 0.3 * rng.random()); pan = 0.25 if j % 2 else -0.25
        out[0, i0:i0 + n] += a * click * (1 - pan); out[1, i0:i0 + n] += a * click * (1 + pan)
    # muffled wind against the hull: thick air and speed; near silence above ~12 mi
    hs = np.array([plan.height(x) for x in ts])
    air = np.exp(-hs / 4.0) * np.clip(1 - (hs - 9) / 4, 0, 1)
    wenv = np.interp(T, ts, air * (0.3 + 0.7 * v))
    gust = np.interp(T, np.arange(t0, t1 + 3, 2.3), 0.7 + 0.3 * rng.random(len(np.arange(t0, t1 + 3, 2.3))))
    for side in (0, 1):
        out[side] += 0.16 * wenv * gust * band_noise(N, 420, 45)   # ~110-1000 Hz: through the hull
    # tiny frost crackles at the window (ch3)
    if t1 > 149 and t0 < 200:
        k = 0
        tc = max(t0, 149.0)
        while tc < min(t1, 199.0):
            dens = 0.5 + 5.5 * math.sin(math.pi * (tc - 149.0) / 50.0) ** 2
            tc += rng.exponential(1.0 / dens)
            i0 = int((tc - t0) * SR); m = int((0.003 + 0.007 * rng.random()) * SR)
            if 0 <= i0 < N - m:
                g = band_noise(m + 64, 9, 3)[32:32 + m] * np.exp(-np.arange(m) / (m / 4))
                a = 0.012 + 0.02 * rng.random(); pan = rng.random() * 2 - 1
                out[0, i0:i0 + m] += a * g * (1 - pan) ** 0.5 * 4; out[1, i0:i0 + m] += a * g * (1 + pan) ** 0.5 * 4
    return out


def lowpass_fft(x, fc=9600.0, taps=1023, blk=1 << 18):
    """Linear-phase FIR low-pass (no harsh highs above ~10 kHz), overlap-add FFT convolution."""
    f = np.fft.rfftfreq(taps * 4, 1 / SR); resp = np.clip((10400.0 - f) / (10400.0 - fc), 0, 1)
    h = np.fft.irfft(resp)[: taps * 4]; h = np.roll(h, taps // 2)[:taps] * np.hanning(taps); h /= h.sum()
    nfft = 1 << int(math.ceil(math.log2(blk + taps))); H_ = np.fft.rfft(h, nfft)
    y = np.zeros((x.shape[0], x.shape[1] + taps))
    for i in range(0, x.shape[1], blk):
        seg = x[:, i:i + blk]; Y = np.fft.irfft(np.fft.rfft(seg, nfft, axis=1) * H_, nfft, axis=1)[:, : seg.shape[1] + taps]
        y[:, i:i + seg.shape[1] + taps] += Y
    return y[:, taps // 2: taps // 2 + x.shape[1]]


def limit(x, th, blk=240):
    """Peak limiter: per-5 ms block gain so no sample exceeds th, spread over neighbouring blocks, interpolated."""
    n = x.shape[1] // blk * blk
    pk = np.abs(x[:, :n]).max(axis=0).reshape(-1, blk).max(axis=1)
    g = np.minimum(1.0, th / np.maximum(pk, 1e-9))
    g = np.minimum.reduce([np.roll(g, k) for k in range(-3, 4)])
    gi = np.interp(np.arange(x.shape[1]), np.arange(len(g)) * blk + blk / 2, g)
    return np.clip(x * gi, -th, th)


def write_wav(path, x):
    y = np.clip(x, -1, 1)
    pcm = (y.T * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind("Summary:"):]
    I = float(tail.split("I:")[1].split("LUFS")[0]); TP = float(tail.split("Peak:")[1].split("dBFS")[0])
    return I, TP


def main():
    out = Path(sys.argv[1])
    t0, t1 = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (0.0, plan.END)
    x = lowpass_fft(build(t0, t1))
    # fades at the very ends
    n = int(0.05 * SR); x[:, :n] *= np.linspace(0, 1, n); x[:, -n:] *= np.linspace(1, 0, n)
    x /= np.abs(x).max() + 1e-9; x *= 0.5
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d) / "a.wav"
        for _ in range(3):  # set loudness, limit peaks, re-measure
            write_wav(tmp, x); I, TP = measure(tmp)
            x *= 10 ** ((-17.0 - I) / 20)
            x = limit(x, 10 ** (-3.0 / 20))
        write_wav(out, x)
    I, TP = measure(out)
    print(f"{out}: {t1 - t0:.1f} s, integrated {I:.1f} LUFS, true peak {TP:.1f} dBTP")


if __name__ == "__main__":
    main()
