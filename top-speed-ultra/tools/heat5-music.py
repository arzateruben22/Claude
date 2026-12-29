#!/usr/bin/env python3
"""Heat 5's own song (owner, 2026-12-29: "the edm take was goated so make sure it's just looped correctly so it can play
infinitely while being in heat 5"). owner-refs/audio/heat5-edm-2026-12-29/take1-approved.mp3 (made with ElevenLabs Music) is
150 beats a minute and its music is exactly 40 bars, 64.000 s, from its first kick: cut there, its end runs on into its start on
the beat. Run from top-speed-ultra/:  python3 tools/heat5-music.py      (needs numpy and ffmpeg)
It writes src/game/audio/music/heat5-edm.m4a; the game finds the loop's ends in the decoded sound (audio/Score.ts, loopOf)."""
import os, subprocess
import numpy as np
SRC, DST, SR, BARS, BPM = 'owner-refs/audio/heat5-edm-2026-12-29/take1-approved.mp3', 'src/game/audio/music/heat5-edm.m4a', 48000, 40, 150
dec = lambda f: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(float)
x = dec(SRC); n = round(BARS * 240 / BPM * SR)
a = int(np.argmax(np.abs(x).max(1) > 0.02))                # the first kick
a = min(a, len(x) - n); y = x[a:a + n].copy()
assert len(y) == n, 'shorter than its bars'
k = int(0.003 * SR); y[-k:] *= np.linspace(1, 0, k)[:, None]; y[:24] *= np.linspace(0, 1, 24)[:, None]     # (no tick at the seam)
y *= 10 ** (-1.5 / 20) / np.abs(y).max()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', DST], input=y.astype(np.float32).tobytes(), check=True)
d = dec(DST); on = np.where(np.abs(d).max(1) > 1e-3)[0]; print(f'{DST}: starts {a / SR:.4f} s in, loop {n / SR:.3f} s, {os.path.getsize(DST)} bytes; as decoded the sound runs {(on[-1] - on[0] + 1) / SR:.4f} s from {on[0] / SR:.4f} s')
