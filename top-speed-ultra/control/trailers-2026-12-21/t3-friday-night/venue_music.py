#!/usr/bin/env python3
"""The game's two house tracks as WAV, without a browser: a numpy port of src/onfoot/engine/venue-music.ts.

  python3 venue_music.py <out dir> [bar] [lot]        (default: both)

writes <out dir>/halftime-strut.wav   Vega & Vinnie's: 118 BPM, A minor (dorian), 32 bars = 65.085 s
       <out dir>/patio-lights.wav     Diamond Boulevard: 96 BPM, D major, 32 bars = 80.000 s
each one whole loop, stereo 48 kHz 24-bit, bar 1 beat 1 at sample 0, with 1.5 s of tail after the loop.

What is copied: every note, chord table, step pattern, envelope, oscillator, filter and level of that file, and its
seeded per-bar choices (hash(bar + 1, k + s * 7)), so this is the tune the game plays, bar for bar. The filters use Web
Audio's own biquad formulas (in Web Audio a lowpass's and a highpass's Q is in dB, a bandpass's is linear).
What differs: the game's noise is Math.random (the hats' and claps' grain is different on every play; here it is
seeded), and nothing of the venue's speaker or walls is baked in: speaker() below is the bar's jukebox chain
(sportsbar/audio.ts: highpass 170, peaking 1300 +4 dB, lowpass 640 + 4560 x leak), used by the cut when the camera is
in the room or outside its door."""
import sys, math, wave
import numpy as np

SR = 48000
LEVEL = 0.35
STYLES = {
    'lot': dict(file='patio-lights', bpm=96, bars=32, root=62, scale=[0, 2, 4, 7, 9], sections=[
        [(0, 'M7'), (9, 'm7'), (5, 'M7'), (7, '7'), (0, 'M7'), (9, 'm7'), (5, 'M7'), (7, '7')],
        [(0, 'M7'), (4, 'm7'), (5, 'M7'), (7, '7'), (9, 'm7'), (4, 'm7'), (2, 'm7'), (7, '7')],
        [(5, 'M7'), (7, '7'), (4, 'm7'), (9, 'm7'), (2, 'm7'), (7, '7'), (0, 'M7'), (0, 'M7')],
        [(0, 'M7'), (9, 'm7'), (2, 'm7'), (7, '7'), (5, 'M7'), (4, 'm7'), (2, 'm7'), (7, '7')]]),
    'bar': dict(file='halftime-strut', bpm=118, bars=32, root=57, scale=[0, 3, 5, 7, 10], sections=[
        [(0, 'm7'), (0, 'm7'), (5, '7'), (5, '7'), (0, 'm7'), (0, 'm7'), (10, 'M'), (7, 'm')],
        [(0, 'm7'), (5, '7'), (0, 'm7'), (5, '7'), (3, 'M'), (10, 'M'), (7, 'm'), (7, 'm')],
        [(5, '7'), (5, '7'), (0, 'm7'), (0, 'm7'), (10, 'M'), (10, 'M'), (7, 'm'), (0, 'm7')],
        [(0, 'm7'), (0, 'm7'), (5, '7'), (10, 'M'), (3, 'M'), (10, 'M'), (7, 'm'), (7, 'm')]]),
}
QUAL = {'M': [0, 4, 7], 'm': [0, 3, 7], 'M7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], '7': [0, 4, 7, 10]}
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def hash01(a, b):
    s = math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return s - math.floor(s)

# ---------------------------------------------------------------- Web Audio's biquads
def coeffs(kind, f, q, gain=0.0):
    w = 2 * math.pi * min(f, SR / 2 - 1) / SR
    c, s = math.cos(w), math.sin(w)
    if kind in ('lowpass', 'highpass'):
        a = s / (2 * 10 ** (q / 20))
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2] if kind == 'lowpass' else [(1 + c) / 2, -(1 + c), (1 + c) / 2]
        return b, [1 + a, -2 * c, 1 - a]
    a = s / (2 * q)
    if kind == 'bandpass': return [a, 0, -a], [1 + a, -2 * c, 1 - a]
    A = 10 ** (gain / 40)                                        # peaking
    return [1 + a * A, -2 * c, 1 - a * A], [1 + a / A, -2 * c, 1 - a / A]

def lti(x, kind, f, q=1.0, gain=0.0):
    """a fixed biquad, applied in the frequency domain (exact, with room for the filter's own tail)"""
    b, a = coeffs(kind, f, q, gain)
    n = 1 << math.ceil(math.log2(len(x) + SR // 5))
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    H = (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)
    return np.fft.irfft(np.fft.rfft(x, n) * H, n)[:len(x)]

def swept_lowpass(x, f0, f1, dur, q):
    """the bass's lowpass: its frequency falls exponentially from f0 to f1 over dur, then stays"""
    y = np.zeros(len(x)); x1 = x2 = y1 = y2 = 0.0; k = math.log(f1 / f0) / dur
    b = a = None
    for i, v in enumerate(x.tolist()):
        if i % 16 == 0:
            b, a = coeffs('lowpass', f0 * math.exp(k * min(dur, i / SR)), q); r = 1 / a[0]
            b0, b1, b2, a1, a2 = b[0] * r, b[1] * r, b[2] * r, a[1] * r, a[2] * r
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y[i] = o
    return y

# ---------------------------------------------------------------- Web Audio's oscillators (band-limited, sine series)
def osc(kind, f, n, detune=0):
    f *= 2 ** (detune / 1200); t = np.arange(n) / SR
    if kind == 'sine': return np.sin(2 * np.pi * f * t)
    top = int(min(SR / 2 * 0.98, 14000) // f); ph = 2 * np.pi * f * t; out = np.zeros(n)
    for k in range(1, top + 1):
        if kind == 'sawtooth': a = (2 / (math.pi * k)) * (1 if k % 2 else -1)
        elif kind == 'square': a = 4 / (math.pi * k) if k % 2 else 0
        else: a = 8 * math.sin(k * math.pi / 2) / (math.pi * k) ** 2 if k % 2 else 0
        if a: out += a * np.sin(k * ph)
    return out

def env(n, a, peak, d):
    t = np.arange(n) / SR
    return np.where(t < a, peak * t / a, peak * np.exp(-np.maximum(0, t - a) / (d / 3)))

class Render:
    def __init__(self, kind, seed=9):
        self.S = STYLES[kind]; self.kind = kind; self.six = 60 / self.S['bpm'] / 4
        self.len = self.S['bars'] * 16 * self.six
        self.buf = np.zeros(int((self.len + 1.5) * SR)); self.rng = np.random.default_rng(seed)
        self.noise = self.rng.uniform(-1, 1, SR); self.cache = {}; self.events = []
    def put(self, t, x):
        i = round(t * SR); n = min(len(x), len(self.buf) - i)
        if n > 0: self.buf[i:i + n] += x[:n]
    def once(self, key, make):
        if key not in self.cache: self.cache[key] = make()
        return self.cache[key]
    def note(self, name, t, m): self.events.append((round(t, 4), name, m))
    def keys(self, m, t, dur, v):
        self.note('keys', t, m); n = int((dur + 0.6) * SR)
        self.put(t, self.once(('keys', m, round(dur, 4), v), lambda: lti(osc('sine', hz(m), n) + osc('triangle', hz(m), n, 6), 'lowpass', 2200) * env(n, 0.03, v, dur)))
    def bell(self, m, t, dur, v):
        self.note('bell', t, m); n = int((dur + 0.4) * SR); h = int(dur * 0.5 * SR)
        def make():
            x = osc('sine', hz(m), n); x[:h] += osc('sine', hz(m) * 3, h); return x * env(n, 0.005, v, dur)
        self.put(t, self.once(('bell', m, v), make))
    def bass(self, m, t, dur, v, kind, cut):
        self.note('bass', t, m); n = int((dur + 0.3) * SR); q = 6 if kind == 'sawtooth' else 0.7
        self.put(t, self.once(('bass', m, round(dur, 4), v), lambda: swept_lowpass(osc(kind, hz(m), n), cut * 2, cut * 0.5, dur, q) * env(n, 0.008, v, dur)))
    def organ(self, m, t, dur, v):
        self.note('organ', t, m); n = int((dur + 0.2) * SR)
        self.put(t, self.once(('organ', m), lambda: lti(osc('square', hz(m), n) + osc('sawtooth', hz(m) * 2, n, -8), 'lowpass', 2600) * env(n, 0.004, v, dur)))
    def lead(self, m, t, dur, v):
        self.note('lead', t, m); n = int((dur + 0.3) * SR)
        self.put(t, self.once(('lead', m), lambda: lti(osc('sawtooth', hz(m), n), 'bandpass', hz(m) * 2, 1.2) * env(n, 0.01, v, dur)))
    def hit(self, t, v, dur, kind, f, q=0.8):
        n = int((dur + 0.1) * SR); at = int(self.rng.uniform(0, 0.5) * SR); x = np.take(self.noise, np.arange(at, at + n), mode='wrap')
        self.put(t, lti(x, kind, f, q) * env(n, 0.002, v, dur))
    def hat(self, t, v, dur, f): self.note('hat', t, 0); self.hit(t, v, dur, 'highpass', f)
    def rim(self, t, v): self.note('rim', t, 0); self.hit(t, v, 0.04, 'bandpass', 1800, 4)
    def clap(self, t, v): self.note('clap', t, 0); self.hit(t, v, 0.12, 'bandpass', 1400, 1.4); self.hit(t + 0.012, v * 0.7, 0.1, 'bandpass', 1100, 1.4)
    def kick(self, t, v):
        self.note('kick', t, 0)
        def make():
            n = int(0.35 * SR); s = np.arange(n) / SR; f = np.where(s < 0.12, 120 * (45 / 120) ** (s / 0.12), 45)
            return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, v, 0.22)
        self.put(t, self.once(('kick',), make))
    def step(self, step):
        S = self.S; t = step * self.six; six = self.six
        bar = (step // 16) % S['bars']; s = step % 16; sec = bar // 8; cr, cq = S['sections'][sec][bar % 8]
        r = lambda k: hash01(bar + 1, k + s * 7)
        root = S['root']; chord = [root + cr + i for i in QUAL[cq]]
        if self.kind == 'lot':
            if s == 0:
                for n in chord: self.keys(n - 12 + (12 if n - 12 < root - 7 else 0), t, six * 15, 0.09)
            if s == 8 and r(1) < 0.5:
                for n in chord[1:]: self.keys(n, t, six * 7, 0.05)
            if s == 0: self.bass(root - 24 + cr, t, six * 5, 0.3, 'triangle', 900)
            if s == 6: self.bass(root - 24 + cr + 7, t, six * 3, 0.22, 'triangle', 900)
            if s == 10: self.bass(root - 24 + cr + (12 if r(2) < 0.5 else 7), t, six * 3, 0.24, 'triangle', 900)
            if s == 14 and r(3) < 0.35: self.bass(root - 24 + cr + 5, t, six * 2, 0.18, 'triangle', 900)
            if s % 2 == 0: self.hat(t, 0.05 if s % 4 == 2 else 0.028, 0.05, 7000)
            if s in (4, 12): self.rim(t, 0.07)
            if sec in (1, 3) and s % 2 == 0 and r(4) < 0.42: self.bell(root + 12 + S['scale'][int(r(5) * 5)], t, six * 3, 0.05)
        else:
            if s % 4 == 0: self.kick(t, 0.32)
            if s in (4, 12): self.clap(t, 0.09)
            if s % 4 == 2 and r(1) > 0.08: self.hat(t, 0.05, 0.16, 6000)
            elif s % 2 == 1: self.hat(t, 0.022, 0.04, 9000)
            bl = [0, -1, -1, 12, -1, -1, 0, -1, 0, -1, 7, -1, -1, 10, 12, -1][s]
            if bl >= 0: self.bass(root - 24 + cr + bl, t, six * 1.6, 0.26, 'sawtooth', 700)
            if s % 4 == 2:
                for n in chord: self.organ(n, t, six * 1.2, 0.045)
            if (sec in (1, 3) and s in (0, 3, 6, 10)) or (bar % 8 == 7 and s >= 12 and s % 2 == 0):
                self.lead(root + 12 + S['scale'][(int(r(6) * 5) + s) % 5], t, six * 1.8, 0.04)
    def run(self):
        for k in range(self.S['bars'] * 16): self.step(k)
        return self.buf * LEVEL

def speaker(x, leak=1.0):
    """the bar's jukebox chain at the camera: leak 1 in the room; outside, leak = 1 / (1 + 0.1 x metres to the door)"""
    y = lti(lti(lti(x, 'highpass', 170), 'peaking', 1300, 1.0, 4.0), 'lowpass', 640 + 4560 * leak)
    return y * (0.38 + 0.62 * leak)

def write(path, x):
    x = np.clip(np.stack([x, x], 1) if x.ndim == 1 else x, -1, 1)
    q = (x * 8388607).astype('<i4').reshape(-1, 1).view('u1').reshape(-1, 4)[:, :3]
    with wave.open(path, 'wb') as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(q.tobytes())

if __name__ == '__main__':
    import json, os
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for kind in (sys.argv[2:] or ['bar', 'lot']):
        r = Render(kind); x = r.run(); f = STYLES[kind]['file']
        write(f'{out}/{f}.wav', x / np.abs(x).max() * 10 ** (-3 / 20))          # peak at -3 dBFS: the cut sets its level
        json.dump(r.events, open(f'{out}/{f}.events.json', 'w'))
        print(f, f'{r.len:.3f} s loop, {len(r.events)} notes, beat {r.six * 4:.4f} s = {r.six * 4 * 30:.2f} frames, bar {r.six * 16 * 30:.2f} frames, raw peak {np.abs(x).max():.3f}')
