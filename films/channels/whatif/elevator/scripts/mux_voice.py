"""Drop the owner's voice clips into the finished film.

  python3 -I mux_voice.py <film_dir> <picture_or_master.mp4> <out.mp4> [--voice-dir DIR] [--bed bed.wav]

- reads timeline/voice_slots.json (code, start_s, max_dur_s); for each slot looks for <voice-dir>/<code>.(wav|mp3|m4a|flac)
  (default voice-dir: <film_dir>/voice). Missing clips are listed and skipped.
- places each clip at its start_s; WARNS if a clip is longer than its slot (it still plays in full, so check the overlap
  with the next beat).
- the music bed (sound.py output; regenerated if --bed is not given) is ducked -6 dB under the voice (40 ms attack,
  350 ms release), then voice + bed are mixed and set to -16 LUFS integrated with true peak <= -1.5 dBTP.
- the picture is copied untouched; audio AAC 256 kb/s.
"""
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 48000


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64)


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1).T * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


def loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind("Summary:"):]
    return float(tail.split("I:")[1].split("LUFS")[0]), float(tail.split("Peak:")[1].split("dBFS")[0])


def main():
    film = Path(sys.argv[1]); pic = sys.argv[2]; out = sys.argv[3]
    vdir = Path(arg("--voice-dir", film / "voice"))
    slots = json.load(open(film / "timeline/voice_slots.json"))
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        bed_p = arg("--bed")
        if not bed_p:
            bed_p = d / "bed.wav"
            subprocess.run([sys.executable, "-I", str(HERE / "sound.py"), str(bed_p)], check=True)
        bed = decode(bed_p)
        voice = np.zeros_like(bed); missing = []
        for s in slots:
            clip = next((p for ext in ("wav", "mp3", "m4a", "flac") for p in [vdir / f"{s['code']}.{ext}"] if p.exists()), None)
            if clip is None:
                missing.append(s["code"]); continue
            v = decode(clip)
            dur = v.shape[1] / SR
            if dur > s["max_dur_s"]:
                print(f"WARNING {s['code']}: clip {dur:.2f} s is longer than its slot {s['max_dur_s']:.2f} s "
                      f"(starts {s['start_s']:.2f} s, runs to {s['start_s'] + dur:.2f} s)")
            i0 = int(s["start_s"] * SR); n = min(v.shape[1], voice.shape[1] - i0)
            voice[:, i0:i0 + n] += v[:, :n]
        if missing:
            print("no clip for:", ", ".join(missing))
        # sidechain duck: -6 dB wherever the voice is active
        act = np.abs(voice).max(axis=0) > 10 ** (-45 / 20)
        hop = 480; a = act[: len(act) // hop * hop].reshape(-1, hop).any(axis=1).astype(float)
        g = np.ones_like(a); duck = 10 ** (-6 / 20); att = 1 - np.exp(-hop / SR / 0.04); rel = 1 - np.exp(-hop / SR / 0.35)
        cur = 1.0
        for i, on in enumerate(a):
            tgt = duck if on else 1.0
            cur += (tgt - cur) * (att if tgt < cur else rel); g[i] = cur
        gain = np.interp(np.arange(bed.shape[1]), np.arange(len(g)) * hop, g)
        mix = bed * gain + voice
        tmp = d / "mix.wav"; write_wav(tmp, mix / max(1e-9, np.abs(mix).max()) * 0.5)
        I, _ = loudness(tmp)
        m = mix / max(1e-9, np.abs(mix).max()) * 0.5 * 10 ** ((-16 - I) / 20)
        sys.path.insert(0, str(HERE)); from sound import limit
        for _ in range(3):  # loudness to -16 LUFS, peaks limited to -3 dBFS (true peak margin), re-measure
            m = limit(m, 10 ** (-3.0 / 20)); write_wav(tmp, m); I, _ = loudness(tmp); m *= 10 ** ((-16 - I) / 20)
        m = limit(m, 10 ** (-3.0 / 20))
        write_wav(tmp, m)
        I, TP = loudness(tmp)
        print(f"mix: {I:.1f} LUFS integrated, true peak {TP:.1f} dBTP")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", pic, "-i", str(tmp), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                        "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", out], check=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
