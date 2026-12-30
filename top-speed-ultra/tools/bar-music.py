#!/usr/bin/env python3
"""Run the bar's two songs (owner, 2026-12-29: "have a soundtrack to match the atmosphere"), made with ElevenLabs Music, cut to whole bars so that each
runs on into its own start. The tempo is measured, and the bars are the count whose end sounds most like the start's own lead-in.
From top-speed-ultra/:  python3 tools/bar-music.py      (needs numpy and ffmpeg)      -> src/game/audio/music/bar-*.m4a"""
import os, subprocess
import numpy as np
SR = 44100
dec = lambda f: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
def spec(m, hop=441, n=2048):
    w = np.hanning(n); return np.array([np.log1p(50 * np.abs(np.fft.rfft(m[i:i + n] * w))[:400]) for i in range(0, len(m) - n, hop)])
for name, guess in (('lounge', 112), ('club', 124)):
    x = dec(f'owner-refs/audio/bar-music-2026-12-29/{name}.mp3'); m = x.mean(1); S = spec(m); on = np.maximum(0, np.diff(S, axis=0)).sum(1); on = on - on.mean()
    # the tempo: the lag of many beats that lines the onsets up best
    N = len(on); F = np.fft.rfft(on, 2 * N); ac = np.fft.irfft(F * np.conj(F))[:N] / np.maximum(1, N - np.arange(N))
    fine = np.arange(guess - 4, guess + 4, 0.02); score = [sum(np.interp(k * 6000 / b, np.arange(N), ac) for k in range(4, 65, 4)) for b in fine]; bpm = fine[int(np.argmax(score))]
    bar = 240 / bpm; a = int(np.argmax(np.abs(x).max(1) > 0.03)) / SR; best = None
    for bars in range(16, 33, 4):
        for a0 in (a, a + bar * 2, a + bar * 4):
            L = bars * bar; i, j, w = round(a0 * 100), round((a0 + L) * 100), round(bar * 100)
            if j + w > len(S): continue
            A, B = S[i:i + w], S[j:j + w]; sim = (A * B).sum() / np.sqrt((A ** 2).sum() * (B ** 2).sum()); v = sim + bars * 0.002
            if best is None or v > best[0]: best = (v, sim, bars, a0)
    _, sim, bars, a0 = best; n = round(bars * bar * SR)
    # to the sample: what follows the last bar laid on the first
    s = round(a0 * SR); ref = m[s:s + 2 * SR]; cand = range(-900, 900, 3); off = max(cand, key=lambda o: float(np.dot(ref, m[s + n + o:s + n + o + 2 * SR])) if s + n + o + 2 * SR <= len(m) else -1e9); n += off
    y = x[s:s + n].copy(); k = int(0.02 * SR); r = np.linspace(0, 1, k)[:, None]; y[:k] = y[:k] * r + x[s + n:s + n + k] * (1 - r)     # (the seam: what came next anyway, faded into the start)
    y *= 0.84 / np.abs(y).max(); dst = f'src/game/audio/music/bar-{name}.m4a'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', dst], input=y.astype(np.float32).tobytes(), check=True)
    rms = lambda q: 20 * np.log10(np.sqrt((q ** 2).mean()) + 1e-9)
    print(f'{name}: {bpm:.2f} bpm, {bars} bars from {a0:.2f} s, loop {n / SR:.4f} s, the end is like the start {sim:.3f}, level first/last 2 s {rms(y[:2 * SR]):.1f}/{rms(y[-2 * SR:]):.1f} dB, all {rms(y):.1f} dB, {os.path.getsize(dst)} bytes')
