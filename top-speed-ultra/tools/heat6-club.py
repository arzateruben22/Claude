#!/usr/bin/env python3
"""Unstoppable Heat, the club version (owner, 2026-12-31, with a clip of a festival set: "I want both the voice to sound like that and the
music track to follow along with it"). Every sound here is made by this file: nothing is taken from the clip, only its manner (a deep, dry voice
chopped over a build, a riser, half a beat of nothing, then a rolling tech house drop). The voice is our own AI take.
  python3 tools/heat6-club.py <voice.mp3> <out.mp3> <bpm> [drop bars]      (numpy, scipy, ffmpeg)"""
import subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
PITCH, TEMPO = 0.71, 0.89      # (the owner, 2026-12-31, sample by sample: 1 to 5: 0.9, 1; 6: 0.84, 1.08; 7: 0.77, 1.08; 8: 0.71, 0.96; 9: "slightly slower still and add in more voice effect but not deeper", fx 1.5)
CLEAN = 'clean' in sys.argv; SR = 48000; rng = np.random.default_rng(66)
def dec(f, af=None): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, *(['-af', af] if af else []), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def F(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x, axis=0)
T = lambda s: np.arange(int(s * SR)) / SR
noise = lambda s: rng.standard_normal(int(s * SR))
nz = lambda x: x / (np.abs(x).max() + 1e-9)
def saw(f, ph=0.0):                                         # band-limited enough: polyBLEP
    dt = f / SR; p = (ph + np.cumsum(dt)) % 1; y = 2 * p - 1
    a = p < dt; t = p[a] / dt[a]; y[a] -= t + t - t * t - 1
    b = p > 1 - dt; t = (p[b] - 1) / dt[b]; y[b] -= t * t + t + t + 1
    return y
def sweep(x, fc, q=1.2):                                    # state-variable low-pass, two in a row, a cutoff a sample
    for _ in range(2):
        lo = bd = 0.0; o = np.empty_like(x); g = 2 * np.sin(np.pi * np.minimum(fc, 9000) / (2 * SR)); d = 1 / q
        for i in range(len(x)):
            for _ in (0, 1): lo += g[i] * bd; hi = x[i] - lo - d * bd; bd += g[i] * hi
            o[i] = lo
        x = o; q = 0.8
    return x
def lines(voice):                                           # the take, low, dry and close: its two lines
    v = dec(voice, f'silenceremove=start_periods=1:start_threshold=-40dB,rubberband=pitch={PITCH}:tempo={TEMPO}:formant=preserved'); v = F(v, 'high', 95, 4); e = np.sqrt(np.convolve(v * v, np.ones(720) / 720, 'same')); v = v * (e.max() / np.maximum(e, e.max() * 0.09)) ** 0.62; v += 0.55 * F(v, 'high', 2600) ; v = np.tanh(2.3 * nz(v)); v = F(v, 'high', 110)
    e = np.sqrt(np.convolve(v * v, np.ones(960) / 960, 'same')); lo = np.where(e[int(.8 * SR):int(1.7 * SR)] < e.max() * 0.12)[0] + int(.8 * SR); a_end, b0 = lo[0], lo[-1]; A, Bv = v[:a_end + 900].copy(), v[b0:].copy()
    def ends(x, s=0.004): k = int(s * SR); x = x.copy(); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k); return x
    A, Bv = ends(A), ends(Bv, .01); print(f'voice: first line {len(A) / SR:.2f} s, second {len(Bv) / SR:.2f} s')
    return A, Bv, ends
def over(voice, out, fx=1.0, bars=16, alone=False):
    """the voice over the song the game already has (owner, 2026-12-31: "try mixing the original heat level 6 soundtrack we have into the voice
    effect ... using sample 4. Just slightly add in the voice effect more"): the song's last four bars, muffled and opening, then its start"""
    song = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', 'src/game/audio/music/heat6-edm.m4a', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
    B = 60 / 170; bar = 4 * B; loop = int(round(40 * bar * SR)); song = song[:loop]; lead = int(4 * bar * SR); x = np.concatenate([song[-lead:], song[:int(bars * bar * SR)]]); tot = len(x)
    k = np.clip(np.arange(tot) / lead, 0, 1)[:, None]; dull = F(x, 'low', 420, 2); half = F(x, 'low', 1800, 2); u = np.clip(k * 2 - .5, 0, 1); intro = dull * (1 - u) + half * u; w = np.clip((np.arange(tot) - lead + 480) / 480, 0, 1)[:, None]
    y = intro * .8 * (1 - w) + x * w
    A, Bv, ends = lines(voice); V = np.zeros((tot, 2)); S = np.zeros((tot, 2))
    def put(buf, s, t, g=1.0, pan=0.0): i = int(t * SR); m = min(len(s), tot - i); buf[i:i + m, 0] += s[:m] * g * min(1, 1 - pan); buf[i:i + m, 1] += s[:m] * g * min(1, 1 + pan)
    def say(s, t, tail, g=1.0):
        put(V, s, t, g)
        lo = F(dec_shift(s, .5), 'low', 700); put(V, lo, t, .3 * fx * g)                                        # an octave under it
        put(S, F(s, 'high', 300), t + .013, .3 * fx * g, -1); put(S, F(s, 'high', 300), t + .021, .3 * fx * g, 1)   # a double either side
        e = ends(s[-int(tail * SR):], .02); at = t + (len(s) - len(e)) / SR
        for i in range(1, 8): e = F(F(e, 'high', 320), 'low', 3600); put(S, e, at + i * .75 * B, .36 * fx * g * .72 ** (i - 1), .7 if i % 2 else -.7)   # its last word, thrown side to side
    say(A, .5 * B, .35); say(Bv, 6 * B, .4)                    # over the muffled bars: the second line ends as the song opens
    say(A, 4 * bar + 8 * bar, .35, .9); say(Bv, 4 * bar + 8 * bar + 5.5 * B, .4, .9)
    n = int(1.9 * SR); hall = np.stack([F(rng.standard_normal(n), 'band', [250, 5500]) * np.exp(-np.arange(n) / (.42 * SR)) for _ in '..'], 1)
    wet = np.stack([fftconvolve(V[:, c] + .5 * S[:, c], hall[:, c])[:tot] for c in (0, 1)], 1) * (.14 * fx / 9)
    if alone:                                                  # the game's own file: only the voice; the song comes in as its last echo goes
        i, n = int(.5 * B * SR) - 240, int(4.2 * SR); y = (.95 * V + S + wet)[i:i + n]; f = int(.7 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5; y = np.tanh(y * .95); y *= .3 / np.abs(y).max()      # (-14 LUFS: the voice before it was -18)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '44100', '-b:a', '128k', out], input=y.astype(np.float32).tobytes(), check=True); return
    e = np.sqrt(np.convolve(V.mean(1) ** 2, np.ones(4800) / 4800, 'same')); e = np.clip(e * 3.2, 0, 1)[:, None]; y = y * (1 - .28 * e) - .4 * F(y, 'band', [400, 3500], 1) * e
    y = y + .95 * V + S + wet; f = int(1.5 * SR); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5; y = np.tanh(y * .95); y *= .87 / np.abs(y).max()
    r = lambda a, a0, a1: 20 * np.log10(np.sqrt((a[int(a0 * SR):int(a1 * SR)] ** 2).mean()) + 1e-9); t2 = 12 * bar
    print(out, f'{tot / SR:.1f} s; voice against song: {r(V + S, .2, 3) - r(intro * .8, .2, 3):.1f} dB in the intro, {r(V + S, t2, t2 + 3) - r(x, t2, t2 + 3):.1f} dB in the full song')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '44100', '-b:a', '256k', out], input=y.astype(np.float32).tobytes(), check=True)
def dec_shift(s, k):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'rubberband=pitch={k}', '-f', 'f32le', '-'], input=s.astype(np.float32).tobytes(), capture_output=True, check=True); return np.frombuffer(p.stdout, np.float32).astype(float)
def main(voice, out, bpm, bars):
    B = 60 / bpm; bar = 4 * B; BUILD = 4; tot = int((BUILD + bars) * bar * SR + 1.2 * SR); L = np.zeros((tot, 2)); W = np.zeros((tot, 2)); LOW = np.zeros(tot); V = np.zeros((tot, 2)); K = np.zeros(tot)
    def put(buf, s, t, g=1.0, pan=0.0):
        i = int(t * SR); m = min(len(s), tot - i)
        if m <= 0: return
        if buf.ndim == 1: buf[i:i + m] += s[:m] * g
        elif s.ndim == 2: buf[i:i + m] += s[:m] * g
        else: buf[i:i + m, 0] += s[:m] * g * min(1, 1 - pan); buf[i:i + m, 1] += s[:m] * g * min(1, 1 + pan)
    # drums
    t = T(0.34); kick = np.sin(2 * np.pi * (54 * t + 105 * (1 - np.exp(-t * 34)) / 34 + 420 * (1 - np.exp(-t * 260)) / 260)) * np.exp(-t * 12) * np.clip((0.34 - t) / 0.05, 0, 1); kick += 0.25 * F(noise(0.34), 'high', 2500) * np.exp(-t * 420); kick = np.tanh(2.2 * kick)
    hat = lambda s, d, f=7500: nz(F(noise(s), 'high', f, 4) * np.exp(-T(s) / d)); ch, oh = hat(0.06, 0.012, 8500), hat(0.2, 0.06, 7000); ride = nz(F(noise(0.3), 'band', [5200, 13000]) * np.exp(-T(0.3) / 0.09) * (1 + 0.5 * np.sin(2 * np.pi * 5400 * T(0.3))))
    tt = T(0.3); cl = F(noise(0.3), 'band', [900, 7500]); clap = nz(cl * (np.exp(-tt / 0.055) * (tt > 0.022) + 0.8 * np.exp(-(tt % 0.011) / 0.003) * (tt < 0.022)))
    room = F(noise(0.9), 'band', [300, 7000]) * np.exp(-T(0.9) / 0.16); room = np.stack([room, np.roll(room, 811)], 1); hall = np.stack([F(noise(2.4), 'band', [250, 6000]) * np.exp(-T(2.4) / 0.55) for _ in '..'], 1)
    sn = lambda f: nz(0.6 * np.sin(2 * np.pi * f * T(0.16)) * np.exp(-T(0.16) / 0.03) + 0.7 * F(noise(0.16), 'high', 1500) * np.exp(-T(0.16) / 0.045))
    conga = lambda f: nz(np.sin(2 * np.pi * (f * T(0.18) + 1.1 * (1 - np.exp(-T(0.18) * 60)))) * np.exp(-T(0.18) / 0.045))
    D0 = BUILD * bar; sw = 0.055 * B                         # (the swing: every second sixteenth a little late)
    # the build: a filtered kick, the bass far away, a snare that doubles and doubles, noise and a horn rising
    for b in range(12): put(K, F(kick, 'high', 40 + 14 * b), b * B, 0.85)
    for b in range(12):
        put(L, oh, (b + 0.5) * B, 0.05 + 0.007 * b, 0.1)
        for q in (0.25, 0.75): put(L, ch, (b + q) * B + sw, 0.05 + 0.006 * b, -0.3)
    hits = [8 + k * 0.5 for k in range(8)] + [12 + k * 0.25 for k in range(8)] + [14 + k * 0.125 for k in range(10)]
    for i, h in enumerate(hits): put(L, sn(170 + 5 * i), h * B, 0.12 + 0.3 * (h - 8) / 7.5)
    n = int(15.25 * B * SR); r = np.linspace(0, 1, n); nzz = noise(n / SR + 0.01)[:n]; up = np.zeros(n)
    for k in range(24): i, j = k * n // 24, (k + 1) * n // 24; f = 400 * 18 ** ((k + 0.5) / 24); up[i:j] = F(nzz, 'band', [f, min(f * 2.4, 20000)])[i:j]
    up *= r ** 2.2; put(L, np.stack([up, np.roll(up, 900)], 1), 0, 0.2); put(W, up, 0, 0.12)
    n2 = int(7.25 * B * SR); r2 = np.linspace(0, 1, n2); f = 349.23 * 2 ** (1.0 * r2 ** 1.6) * (1 + 0.012 * np.sin(2 * np.pi * 6.2 * np.arange(n2) / SR) * r2); horn = sum(saw(f * d, p) for d, p in ((1, 0), (1.007, .3), (0.5, .6), (1.498, .1))); horn = F(horn, 'low', 2600) * (0.15 + 0.85 * r2) * (0.65 + 0.35 * np.sign(np.sin(2 * np.pi * np.arange(n2) / SR / (B / 4)))); put(L, nz(horn), 8 * B, 0.12); put(W, nz(horn), 8 * B, 0.1)
    # the bass: F, sixteenths that leave the kick alone, a growl whose mouth opens differently on every note, a slide into each bar
    n0 = 43.654; pat = [(0.5, .22, 1, 900), (0.75, .2, 1, 420), (1.5, .24, 1, 1300), (1.75, .2, 1, 500), (2.25, .2, 1, 420), (2.5, .34, 1.189, 1700), (3.25, .18, 1, 600), (3.5, .2, 1.335, 1100), (3.75, .22, .891, 700)]
    alt = [(0.5, .22, 1, 900), (0.75, .2, 1, 420), (1.25, .2, 1, 480), (1.5, .42, 1, 2100), (2.5, .22, 1, 800), (2.75, .2, 1.189, 1200), (3.25, .2, 1.498, 1500), (3.5, .44, 2, 2600)]
    cache = {}
    def bass(d, m, fc):
        if (d, m, fc) in cache: return cache[d, m, fc]
        s = d * B * 4 / 1.0 if False else d * 1.0 * B * 1.05; t = T(s + 0.02); fr = n0 * m * (1 + 0.55 * np.exp(-t * 48)); x = 0.7 * saw(2 * fr) + 0.55 * saw(2.014 * fr, .4) + 0.35 * np.sign(np.sin(2 * np.pi * np.cumsum(fr) / SR))
        fcv = 110 + fc * np.exp(-((t - 0.045) / (0.055 + d * .09)) ** 2); y = np.tanh(2.6 * sweep(x, fcv, 3.2)); sub = 0.6 * np.sin(2 * np.pi * np.cumsum(fr) / SR) + 0.75 * np.sin(4 * np.pi * np.cumsum(fr) / SR); e = np.clip(t / 0.004, 0, 1) * np.clip((s + 0.02 - t) / 0.025, 0, 1)
        cache[d, m, fc] = (sub * e, F(y, 'high', 90) * e); return cache[d, m, fc]
    G = np.zeros((tot, 2))
    # a stab: an F minor ninth without its root, short, through the room
    st = T(0.3); chord = lambda up_: nz(F(sum(saw(np.full(len(st), f * up_ * d), p) for f in (207.65, 261.63, 311.13, 392.0) for d, p in ((.996, .1), (1.005, .7))), 'low', 3400) * np.exp(-st / 0.075))
    c1, c2 = chord(1), chord(1.189)
    for k in range(bars):
        o = D0 + k * bar; fill = k % 8 == 7; half = k % 4 == 3
        for b in range(4):
            if not (fill and b == 3): put(K, kick, o + b * B, 1.0)
            put(L, oh, o + (b + .5) * B, 0.25, 0.08)
            for q in range(4): put(L, ch, o + (b + q / 4) * B + (sw if q % 2 else 0), [0.07, 0.12, 0.05, 0.14][q], -0.3 if q % 2 else 0.25)
            if b % 2: put(L, clap, o + b * B, 0.42); put(W, clap, o + b * B, 0.13)
            if k >= 4: put(L, ride, o + b * B, 0.08, -0.15); put(L, ride, o + (b + .5) * B, 0.1, -0.15)
        for q, f, g in ((0.75, 210, .16), (1.75, 180, .13), (2.25, 260, .15), (2.75, 210, .12), (3.5, 180, .17)): put(L, conga(f), o + q * B + sw * (q * 4 % 2), g, 0.35 if f > 200 else -0.35)
        for q, d, m, fc in (alt if half else pat):
            if fill and q >= 3: continue
            s, gx = bass(d, m, fc * (1 + 0.35 * (k >= 4))); put(LOW, s, o + q * B, 0.42); put(G, gx, o + q * B, 0.36); w = np.roll(gx, 380); put(G, np.stack([gx, w], 1) - np.stack([w, gx], 1), o + q * B, 0.06)
        if k >= 2:
            for q, c in ((1.5, c1), (1.75 + .5, c1), (3.75, c2)) if k % 2 else ((0.75, c1), (2.5, c1)): put(L, c, o + q * B, 0.2, 0.1); put(W, c, o + q * B, 0.15)
        if fill:
            for i in range(6): put(L, sn(190 + 12 * i), o + (3 + i / 8 + .25 * 0) * B, 0.2 + 0.04 * i)
    crash = nz(F(noise(2.2), 'high', 3500) * np.exp(-T(2.2) / 0.5)); put(L, np.stack([crash, np.roll(crash, 777)], 1), D0, 0.3); s8 = T(1.1); put(LOW, np.sin(2 * np.pi * (36 * s8 + 60 * (1 - np.exp(-s8 * 7)) / 7)) * np.exp(-s8 * 3), D0, 0.5)
    if bars > 8: put(L, crash, D0 + 8 * bar, 0.22)
    # the voice: low, dry and close, its words on the beat; then its first word cut up over the drop
    A, Bv, ends = lines(voice)
    def throw(x, t, g=0.22, n=4):                            # an echo a dotted eighth apart, side to side, darker each time
        y = x
        for i in range(1, n + 1): y = F(F(y, 'high', 350), 'low', 3200); put(V, y, t + i * .75 * B, g * .62 ** (i - 1), 0.6 if i % 2 else -0.6)
    un = ends(A[:int(.2 * SR)]); _ = ends(A[int(.0 * SR):int(.36 * SR)])
    # (no stutter as it opens: the owner, 2026-12-31, "I don't like that stutter in the beginning". `clean`: none anywhere)
    put(V, A, 4 * B, 1.0); throw(A[-int(.35 * SR):], 4 * B + (len(A) - int(.35 * SR)) / SR); put(V, Bv, 8 * B, 1.0); throw(Bv[-int(.4 * SR):], 8 * B + (len(Bv) - int(.4 * SR)) / SR, .3, 3)
    for i, q in enumerate(() if CLEAN else (12, 12.5, 13, 13.5, 14, 14.25, 14.5, 14.75, 15, 15.125, 15.25)): put(V, F(un, 'high', 150 + 60 * i), q * B, 0.4 + .03 * i)
    # (the last half beat before the drop: only the tail of the hall)
    for buf in (L, K, LOW, G, V): i, j = int(15.45 * B * SR), int(16 * B * SR); buf[i:j] *= (0 if buf.ndim == 1 else 0)
    for k in range(0, bars, 4):
        o = D0 + k * bar
        for q in () if CLEAN else (0, .75, 1.5): put(V, un, o + q * B, 0.62)
        put(V, A, o + 2 * B, 0.85); throw(A[-int(.3 * SR):], o + 2 * B + (len(A) - int(.3 * SR)) / SR, .2, 3)
        if k % 8 == 4: put(V, Bv, o + 2 * bar + 0 * B, 0.85); throw(Bv[-int(.4 * SR):], o + 2 * bar + (len(Bv) - int(.4 * SR)) / SR, .25, 3)
    # together: everything but the drums breathes with the kick
    d = np.ones(tot); shape = 1 - np.exp(-(T(B * .98) / (0.2 * B)) ** 2.2)
    for b in range(BUILD * 4 + bars * 4):
        if BUILD * 4 > b >= 12 or (b >= 16 and (b - 16) % 32 == 31): continue
        i = int(b * B * SR); m = min(len(shape), tot - i); d[i:i + m] = np.minimum(d[i:i + m], shape[:m] if b >= 16 else .5 + .5 * shape[:m])
    wet = np.stack([fftconvolve(W[:, c] + .10 * V[:, c], hall[:, c])[:tot] for c in (0, 1)], 1); wet *= 1 / 26; wr = np.stack([fftconvolve(F(L[:, c], 'high', 600), room[:, c])[:tot] for c in (0, 1)], 1) / 60
    low = F(LOW, 'low', 160) * d
    y = 1.02 * K[:, None] + 0.9 * low[:, None] + G * d[:, None] + L * (.45 + .55 * d[:, None]) + (wet + wr) * (.25 + .75 * d[:, None])
    ve = np.sqrt(np.convolve(V.mean(1) ** 2, np.ones(2400) / 2400, 'same')); y -= F(y, 'band', [500, 3500], 1) * np.clip(ve * 2.4, 0, .5)[:, None]; y += .8 * V
    end = int((BUILD + bars) * bar * SR); y[end:] *= np.linspace(1, 0, tot - end)[:, None]
    dr = np.clip((np.arange(tot) / SR - D0 + .01) / .01, 0, 1)[:, None]      # (the drop's own balance, set beside the owner's clip: less below 55 Hz, more air)
    y = y - .45 * F(y, 'low', 52, 1) + dr * (1.0 * F(y, 'high', 1400, 1) + .35 * F(y, 'band', [180, 900], 1)); m_, s_ = y.mean(1), (y[:, 0] - y[:, 1]) / 2; s_ = F(s_, 'high', 160) * 1.7; y = np.stack([m_ + s_, m_ - s_], 1)
    y = y * (0.8 + .2 * dr); y = np.tanh(1.15 * y / np.percentile(np.abs(y), 99.7)); y /= np.abs(y).max()
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'alimiter=limit=0.87:attack=2:release=60:level=false', '-ar', '44100', '-b:a', '256k', out], input=y.astype(np.float32).tobytes()); print(out, f'{tot / SR:.1f} s'); p.check_returncode()
if __name__ == '__main__' and sys.argv[1] in ('over', 'voice'): over(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 1.0, alone=sys.argv[1] == 'voice')
elif __name__ == '__main__': main(sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 12)
