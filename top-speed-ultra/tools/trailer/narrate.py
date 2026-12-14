"""The trailer's narrator (owner-refs/briefs/elevenlabs-trailer-2026-12-14.md, Narrator): the owner's one ElevenLabs
take sliced at its pauses into the six lines and laid on the cut, written as a 48 kHz stereo WAV the length of the
trailer, for the mix in control/trailer-v60-2026-12-14/README.md.

    python3 tools/trailer/narrate.py --voice=<narrator mp3> --out=<voice.wav> [--len=28]
"""
import argparse, subprocess, wave
import numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('--voice', required=True); ap.add_argument('--out', required=True); ap.add_argument('--len', type=float, default=28)
a = ap.parse_args()
SR = 48000
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', a.voice, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, dtype=np.float32)
# (source start, source end, where it lands in the trailer), seconds. The take's phrases, by an energy gate (-40 dB,
# 0.25 s hangover): 0.10-1.21 1.49-2.73 | 3.22-3.83 4.13-5.42 | 5.84-7.05 7.32-9.14 | 9.57-10.45 10.74-12.15 |
# 12.50-14.75 | 15.11-16.31 16.63-17.52
LINES = [
    (0.02, 2.95, 0.80),    # Every legend... starts somewhere.         the wheel in the dark
    (3.14, 5.64, 3.90),    # This... is Orange County.                  onto the Real 405 at 4.0
    (5.76, 9.36, 7.95),    # Push it too far... and they will come      "and they will come for you" from 9.4, the cut to Pursuit
    (9.49, 12.37, 11.60),  # Then park it... and walk right in.         a beat after the last line; "and walk right in" over the yard
    (12.42, 14.97, 15.60), # Six cars. One coast.                       "One coast" in the music's silent break, ending before the 17.99 hit
    (15.03, 17.70, 20.60), # OC Ultra. Coming soon.                      the end card
]
out = np.zeros(int(a.len * SR), dtype=np.float32)
for s0, s1, at in LINES:
    seg = x[int(s0 * SR):int(s1 * SR)].copy()
    f = int(0.02 * SR); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)   # 20 ms edges, no clicks
    i = int(at * SR); out[i:i + len(seg)] += seg
st = np.clip(np.stack([out, out], 1), -1, 1)
with wave.open(a.out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype('<i2').tobytes())
print('wrote', a.out, [(round(at, 2), round(at + s1 - s0, 2)) for s0, s1, at in LINES])
