#!/usr/bin/env python3
# Pursuit's music: the owner's two tracks (owner-refs/audio/pursuit-music-2026-12-07/, kept as sent) made into the
# game's loops, src/game/audio/music/*.m4a. Run from top-speed-ultra/:  python3 tools/pursuit-music.py
# Each original is 120.0 s of music with no silence and no fade at either end, cut hard, so a plain loop would jump at
# the seam. The loop is baked in: the last second fading out over the first second fading in (equal power), then the
# rest up to one second before the end: 119.0 s whose end runs straight on into its start. Then 96 kbps AAC stereo
# (ffmpeg's own encoder), about 1.4 MB each. The game finds the loop's exact ends in the decoded sound, so an
# encoder's padding at either end is left out (audio/Score.ts).
import math, os, subprocess, sys
from array import array

OUT, X, SR = 'src/game/audio/music', 1.0, 48000
os.makedirs(OUT, exist_ok=True)
# (2026-12-07, later) the home screen's track, "Midnight Grid" (owner-refs/audio/menu-music-2026-12-07/), the same way
for SRC, name in (('owner-refs/audio/pursuit-music-2026-12-07', 'shadow-briefing'), ('owner-refs/audio/pursuit-music-2026-12-07', 'shadow-circuit'), ('owner-refs/audio/menu-music-2026-12-07', 'midnight-grid')):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{name}.mp4', '-vn', '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    pcm = array('h'); pcm.frombytes(raw)
    n, x = len(pcm) // 2, int(X * SR)
    out = array('h', bytes(4 * (n - x)))
    for i in range(x):                      # the seam: the tail out, the head in
        k = (i + 0.5) / x; a, b = math.sin(k * math.pi / 2), math.cos(k * math.pi / 2)
        for c in (0, 1):
            v = pcm[2 * i + c] * a + pcm[2 * (n - x + i) + c] * b
            out[2 * i + c] = max(-32768, min(32767, round(v)))
    out[2 * x:] = pcm[2 * x:2 * (n - x)]
    dst = f'{OUT}/{name}.m4a'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', dst], input=out.tobytes(), check=True)
    # the file as a browser will decode it: its length (the encoder pads the end; the game trims it)
    dec = array('h'); dec.frombytes(subprocess.run(['ffmpeg', '-v', 'error', '-i', dst, '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout)
    print(f'{dst}: {n / SR:.3f} s in, {(n - x) / SR:.3f} s of loop, {os.path.getsize(dst)} bytes; decoded {len(dec) / 2 / SR:.4f} s')
