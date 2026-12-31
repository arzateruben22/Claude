#!/usr/bin/env python3
"""Heat 6's sounds (owner, 2026-12-29). Run from top-speed-ultra/:  python3 tools/heat6-sound.py   (numpy, scipy, ffmpeg)

The song: "make the edm song like more upbeat beat still". Heat 5's own song (owner-approved take), played at 170 beats a minute instead
of 150 at the same pitch, with a harder kick on every beat, an open hat between them, sixteenth hats and a clap on two and four laid
on its grid. Still 40 bars, so its end runs on into its start.
The voice: "Unstoppable heat. There's no going back." An original AI voice (ElevenLabs), lowered, doubled an octave down and
put in a great hall over a sub hit. Nothing copies an actor. owner-refs/audio/heat6-2026-12-29/A..D.mp3 are the versions."""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; BPM0, BPM, BARS = 150, 170, 40
REF = 'owner-refs/audio/heat6-2026-12-29'
def dec(f, ch=2, af=None):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, *(['-af', af] if af else []), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, ch).astype(float)
def enc(y, f, *a):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(y.shape[1]), '-i', '-', '-map_metadata', '-1', *a, f], input=y.astype(np.float32).tobytes(), check=True)
flt = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x, axis=0)
rng = np.random.default_rng(6)

def song():
    x = dec('owner-refs/audio/heat5-edm-2026-12-29/take1-approved.mp3'); n0 = round(BARS * 240 / BPM0 * SR)
    a = min(int(np.argmax(np.abs(x).max(1) > 0.02)), len(x) - n0); x = x[a:a + n0]
    # (three times round, and the middle one kept: the stretcher's edges are never heard)
    k = SR * 4; pad = np.concatenate([x[-k:], x, x[:k]])
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', f'rubberband=tempo={BPM / BPM0}:transients=crisp', '-f', 'f32le', '-'], input=pad.astype(np.float32).tobytes(), capture_output=True, check=True)
    y = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(float); n = round(BARS * 240 / BPM * SR); off = round(k * BPM0 / BPM)
    # (the kicks put exactly on the grid: the shift, within 150 ms, at which the low end's rises fall on the beats)
    beat = 60 / BPM * SR; low = np.abs(flt(y.mean(1), 40, 140)); rise = np.maximum(0, np.diff(np.convolve(low, np.ones(240) / 240, 'same'), prepend=0))
    at = np.arange(BARS * 4) * beat; best = max(range(-7200, 7201, 48), key=lambda d: sum(rise[int(off + d + t) - 100:int(off + d + t) + 300].sum() for t in at if 100 < off + d + t < len(y) - 400))
    y = y[off + best:off + best + n].copy(); y /= np.abs(y).max(); add = np.zeros_like(y)
    def put(s, t, g, pan=0):
        i = int(round(t)) % n; m = len(s); idx = (i + np.arange(m)) % n; add[idx, 0] += s * g * (1 - pan); add[idx, 1] += s * g * (1 + pan)
    t = np.arange(int(0.2 * SR)) / SR; kick = np.sin(2 * np.pi * (48 * t + 32 * (1 - np.exp(-t * 38)) / 9)) * np.exp(-t * 17); kick[:96] += np.linspace(0.5, 0, 96)
    h = lambda s, lo, f: flt(rng.standard_normal(int(s * SR)), lo, 15000) * np.exp(-np.arange(int(s * SR)) / (f * SR))
    closed, opened = h(0.05, 8000, 0.012), h(0.14, 6500, 0.045); clap = flt(rng.standard_normal(int(0.16 * SR)), 1100, 6500) * np.exp(-np.arange(int(0.16 * SR)) / (0.035 * SR))
    for s in (closed, opened, clap): s /= np.abs(s).max()
    for b in range(BARS * 4):
        put(kick, b * beat, 0.42); put(opened, (b + 0.5) * beat, 0.2, 0.15)
        for q in (0.25, 0.75): put(closed, (b + q) * beat, 0.12, -0.25 if q < 0.5 else 0.25)
        if b % 2: put(clap, b * beat, 0.22)
        if b % 32 >= 28:                                   # (every eighth bar rolls into the next)
            for q in range(8): put(clap, (b + q / 8) * beat, 0.05 + 0.03 * ((b % 4) + q / 8), 0)
    duck = np.ones(n); d = 1 - 0.35 * np.exp(-np.arange(int(beat)) / (0.05 * SR))
    for b in range(BARS * 4): i = int(b * beat); duck[i:i + len(d)] = d[:max(0, min(len(d), n - i))]
    z = np.tanh(1.25 * (y * duck[:, None] * 0.85 + add)); f = int(0.003 * SR); z[-f:] *= np.linspace(1, 0, f)[:, None]; z[:24] *= np.linspace(0, 1, 24)[:, None]
    z *= 10 ** (-1.5 / 20) / np.abs(z).max(); dst = 'src/game/audio/music/heat6-edm.m4a'
    enc(z, dst, '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart'); enc(np.concatenate([z[-SR * 6:], z[:SR * 14]]), REF + '/song-over-the-loop.mp3', '-b:a', '160k')
    e = dec(dst); on = np.where(np.abs(e).max(1) > 1e-3)[0]; print(dst, f'loop {n / SR:.4f} s, moved {best / SR * 1000:.1f} ms, {os.path.getsize(dst)} bytes, as decoded {(on[-1] - on[0] + 1) / SR:.4f} s')

def voice(take, pitch, tempo):
    x = dec(take, 1, 'silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse'); tmp = '/tmp/h6.wav'; enc(x, tmp)
    p = lambda k, t=tempo: dec(tmp, 1, f'rubberband=pitch={k}:tempo={t}')[:, 0]
    a, b = p(pitch), p(pitch / 2); m = len(a); b = np.pad(b, (0, max(0, m - len(b))))[:m]
    y = a / np.abs(a).max() + 0.38 * sosfilt(butter(2, 900, fs=SR, output='sos'), b) / np.abs(b).max(); y += 0.5 * sosfilt(butter(1, 180, fs=SR, output='sos'), y)
    y = np.tanh(1.6 * y / np.abs(y).max()); n = m + int(0.9 * SR); y = np.pad(y, (int(0.06 * SR), n - m))
    h = rng.standard_normal(int(1.5 * SR)) * np.exp(-np.arange(int(1.5 * SR)) / (0.33 * SR)); h = flt(h, 120, 4200); wet = fftconvolve(y, h)[:len(y)]; y = y + 0.24 * wet / np.abs(wet).max()
    t = np.arange(int(1.1 * SR)) / SR; hit = np.sin(2 * np.pi * (34 * t + 26 * (1 - np.exp(-t * 9)) / 9)) * np.exp(-t * 3.2); y[:len(hit)] += 0.55 * hit
    y[-int(0.4 * SR):] *= np.linspace(1, 0, int(0.4 * SR)); y = np.tanh(1.3 * y); return (y * 10 ** (-1.6 / 20) / np.abs(y).max())[:, None]
if __name__ == '__main__':
    if 'voice' not in sys.argv: song()
    if 'song' not in sys.argv:
        for i, k in enumerate('ABCD'):
            v = voice(f'{REF}/takes/take{i + 1}.mp3', 0.84, 1.0); enc(v, f'{REF}/{k}.mp3', '-c:a', 'libmp3lame', '-b:a', '112k'); print(k, f'{len(v) / SR:.2f} s')
