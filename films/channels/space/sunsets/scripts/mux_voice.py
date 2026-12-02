"""Drop the owner's ElevenLabs lines into the finished film.

    python3 -I scripts/mux_voice.py <clips dir> [--video FILM.mp4] [--bed BED.wav] [--out OUT.mp4] [--check]

<clips dir> holds files named by code (voice/README.md): oo-00-hook.mp3, oo-00-cliff.wav, ... (mp3/wav/m4a/flac/ogg).
Each clip is trimmed of leading/trailing silence, levelled to -16 LUFS, and placed at its slot start
(timeline/voice_slots.json). A clip longer than its slot's max_dur_s is reported; if it would run into the next slot
or past the chapter's swap it is trimmed with a 150 ms fade (otherwise it is allowed to run over and only warned).
The music bed is ducked by 6 dB under the voice (0.25 s ramps). The mix is mastered to -15 LUFS, true peak <= -1.5
dBTP, and muxed with the film's picture (copied, not re-encoded). --check only reports what it would do.
Defaults: --video <scratch>/final/sunsets-16x9.mp4, --bed <scratch>/audio/bed.wav, --out <scratch>/final/sunsets-16x9-voice.mp4
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

SR = 48000
EXTS = (".wav", ".mp3", ".m4a", ".flac", ".ogg", ".aac")


def arg(name, default):
    a = sys.argv
    return Path(a[a.index(name) + 1]) if name in a else default


def decode(p):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()


def loudness(x):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "loudnorm=I=-16:TP=-1.5:LRA=20:print_format=json", "-f", "null", "-"],
                       input=np.asarray(x, "<f4").tobytes(), capture_output=True)
    t = p.stderr.decode()
    j = json.loads(t[t.rindex("{"): t.rindex("}") + 1])
    return float(j["input_i"]), float(j["input_tp"])


def trim_silence(x, thr_db=-45):
    e = np.abs(x).max(1)
    thr = 10 ** (thr_db / 20)
    idx = np.where(e > thr)[0]
    if not len(idx):
        return x
    a, b = max(0, idx[0] - int(0.03 * SR)), min(len(x), idx[-1] + int(0.12 * SR))
    return x[a:b]


def main():
    if len(sys.argv) < 2 or sys.argv[1].startswith("--"):
        print(__doc__)
        sys.exit(1)
    clips = Path(sys.argv[1])
    video = arg("--video", film.SCRATCH / "final" / "sunsets-16x9.mp4")
    bedp = arg("--bed", film.SCRATCH / "audio" / "bed.wav")
    out = arg("--out", film.SCRATCH / "final" / "sunsets-16x9-voice.mp4")
    check = "--check" in sys.argv
    slots = json.loads((film.FILM / "timeline" / "voice_slots.json").read_text())
    bed = decode(bedp)
    N = len(bed)
    voice = np.zeros_like(bed)
    active = np.zeros(N, np.float32)
    for k, s in enumerate(slots):
        f = next((clips / (s["code"] + e) for e in EXTS if (clips / (s["code"] + e)).exists()), None)
        if f is None:
            print(f"MISSING {s['code']}: \"{s['text']}\"")
            continue
        x = trim_silence(decode(f))
        dur = len(x) / SR
        ch = film.CHAPTERS[s["chapter"]]
        hard_end = min([ch["start"] + ch["dur"] + 0.4] + [t["start_s"] - 0.15 for t in slots[k + 1:k + 2]])
        limit = hard_end - s["start_s"]
        msg = f"{s['code']}: {dur:.2f} s at {s['start_s']:.2f} s (slot {s['max_dur_s']:.2f} s)"
        if dur > s["max_dur_s"]:
            msg += f"  OVER by {dur - s['max_dur_s']:.2f} s"
        if dur > limit:
            n = int(limit * SR)
            x = x[:n].copy()
            fl = int(0.15 * SR)
            x[-fl:] *= np.linspace(1, 0, fl)[:, None]
            msg += f"  TRIMMED to {limit:.2f} s (next slot / swap)"
        print(msg)
        if check:
            continue
        i, _ = loudness(x)
        x = x * 10 ** ((-16 - i) / 20)
        i0 = int(s["start_s"] * SR)
        n = min(len(x), N - i0)
        voice[i0:i0 + n] += x[:n]
        active[i0:i0 + n] = 1
    if check:
        return
    # duck: -6 dB under the voice with 0.25 s ramps (and 0.15 s lead)
    lead, ramp = int(0.15 * SR), int(0.25 * SR)
    a = active.copy()
    a[:-lead] = np.maximum(a[:-lead], active[lead:])            # start ducking a little before the voice
    c = np.concatenate([[0.0], np.cumsum(a, dtype=np.float64)])  # moving average = linear ramps
    lo = np.clip(np.arange(N) - ramp // 2, 0, N)
    hi = np.clip(np.arange(N) + ramp // 2, 0, N)
    sm = ((c[hi] - c[lo]) / np.maximum(hi - lo, 1)).astype(np.float32)
    gain = 10 ** (-6 * sm / 20)
    mix = bed * gain[:, None] + voice
    i, tp = loudness(mix)
    mix *= 10 ** ((-15 - i) / 20)
    lim = 10 ** (-1.9 / 20)
    over = np.abs(mix) > 0.8 * lim
    mix = np.where(over, np.sign(mix) * (0.8 * lim + 0.2 * lim * np.tanh((np.abs(mix) - 0.8 * lim) / (0.2 * lim))), mix)
    i2, tp2 = loudness(mix)
    print(f"mix: {i2:.1f} LUFS, true peak {tp2:.1f} dBTP")
    wav = out.with_suffix(".wav")
    out.parent.mkdir(parents=True, exist_ok=True)
    import wave
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(np.clip(mix * 32767, -32768, 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-i", str(wav), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                    "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", str(out)], check=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
