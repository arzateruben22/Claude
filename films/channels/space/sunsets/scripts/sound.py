"""Music bed + tonal effects for The Same Sunset on Every Planet (no voice), procedural, numpy only.

    python3 -I scripts/sound.py [out.wav]      # default: scratch/audio/bed.wav (48 kHz stereo, mastered)

Bible: "vast and calm", E dorian, 75 BPM (a bar = 3.2 s), open pads in a long hall; nothing booms in a vacuum, so every
effect is tonal. Each world gets its own tone colour: airless worlds thinner and quieter (high-passed, no sub, drier),
thick-air worlds muffled and warmer (low-passed, more hall). A soft ping on each HUD chip, a slow tonal glide on each
world swap, a rising row of pings as the payoff strip lines up, and the channel's signature (E5, B5, F#6) on the last chip.
Master: integrated loudness -17 LUFS, true peak <= -1.5 dBTP (ffmpeg loudnorm, measured then applied linearly).
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

SR = 48000
BAR = 3.2
TARGET_LUFS, TARGET_TP = -17.0, -1.5
rng = np.random.default_rng(75)


def midi(n):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    p, o = (n[:-1], int(n[-1]))
    return 440.0 * 2 ** ((names[p] + 12 * (o + 1) - 69) / 12)


PROG = [(["E3", "B3", "D4", "F#4"], "E2"), (["A2", "E3", "B3", "C#4"], "A1"), (["D3", "F#3", "A3", "E4"], "D2"), (["B2", "F#3", "A3", "E4"], "B1")]
SCALE_HI = ["E5", "F#5", "G5", "A5", "B5", "C#6", "D6", "E6"]

# per world: stem gains (dB), high-pass/low-pass (Hz), low-mid warmth (dB at 250 Hz), hall wet, overall level (dB)
TONE = {
    "earth":   dict(pad=0, sub=-4, mel=-2, hp=40, lp=7000, warm=1.0, wet=0.32, level=0.0),
    "mercury": dict(pad=-2, sub=-60, mel=-1, hp=260, lp=5200, warm=-2.0, wet=0.16, level=5.0),
    "venus":   dict(pad=0, sub=-2, mel=-9, hp=35, lp=850, warm=4.0, wet=0.45, level=-2.5),
    "mars":    dict(pad=-1, sub=-12, mel=-3, hp=120, lp=3200, warm=0.0, wet=0.24, level=1.5),
    "europa":  dict(pad=-2, sub=-60, mel=-1, hp=280, lp=5600, warm=-2.0, wet=0.14, level=4.5),
    "titan":   dict(pad=0, sub=-3, mel=-8, hp=35, lp=1100, warm=3.5, wet=0.42, level=-2.5),
    "uranus":  dict(pad=0, sub=-6, mel=-4, hp=60, lp=2600, warm=1.5, wet=0.48, level=-1.5),
    "triton":  dict(pad=-3, sub=-60, mel=0, hp=320, lp=6000, warm=-3.0, wet=0.12, level=6.0),
    "pluto":   dict(pad=-3, sub=-60, mel=0, hp=300, lp=4800, warm=-2.0, wet=0.18, level=5.5),
}


def db(x):
    return 10 ** (x / 20)


TABLE_N = 4096
_ph = np.arange(TABLE_N) / TABLE_N
TABLE = sum((1 / k ** 1.35) * np.sin(2 * np.pi * k * _ph + 0.3 * k) for k in range(1, 13))
TABLE = (TABLE / np.abs(TABLE).max()).astype(np.float32)


def osc(freq, n, detune_c=0.0, vib=0.0, seed=0):
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    f = freq * 2 ** (detune_c / 1200) * (1 + vib * np.sin(2 * np.pi * r.uniform(0.08, 0.2) * t + r.uniform(0, 6.28)))
    ph = (np.cumsum(f / SR) + r.uniform()) % 1.0
    return np.interp(ph * TABLE_N, np.arange(TABLE_N + 1), np.append(TABLE, TABLE[0])).astype(np.float32)


def env_asr(n, attack, release, total):
    t = np.arange(n) / SR
    a = np.clip(t / attack, 0, 1)
    a = np.sin(a * np.pi / 2) ** 2
    r = np.clip((total - t) / release, 0, 1)
    return (a * np.sin(r * np.pi / 2) ** 2).astype(np.float32)


def stems(total):
    N = int(total * SR)
    pad = np.zeros((N, 2), np.float32)
    sub = np.zeros((N, 2), np.float32)
    mel = np.zeros((N, 2), np.float32)
    k = 0
    t0 = 0.0
    seed = 1
    while t0 < total:
        notes, root = PROG[k % 4]
        dur = 2 * BAR
        L = dur + 3.2
        n = int(min(L, total + 4 - t0) * SR)
        i0 = int(t0 * SR)
        n = min(n, N - i0)
        if n <= 0:
            break
        e = env_asr(n, 2.4, 3.2, L)
        for j, nt in enumerate(notes):
            f = midi(nt)
            for c, det in ((0, -5), (1, 5)):
                v = osc(f, n, det, 0.0012, seed) + 0.6 * osc(f, n, -det * 0.4, 0.0015, seed + 50)
                seed += 1
                pan = 0.5 + 0.18 * (j - 1.5) / 1.5 * (1 if c == 0 else -1)
                pad[i0:i0 + n, c] += v * e * 0.11 * (pan if c == 0 else 1 - pan) * 2
        # sub: pure sine root, slow
        fr = midi(root)
        tt = np.arange(n) / SR
        s = np.sin(2 * np.pi * fr * tt).astype(np.float32) * e * 0.20
        sub[i0:i0 + n] += s[:, None]
        # sparse high pings melody: one or two soft notes per chord
        for m in range(rng.integers(1, 3)):
            tn = t0 + rng.uniform(0.8, dur - 1.0)
            nt = SCALE_HI[rng.integers(0, len(SCALE_HI))]
            add_ping(mel, tn, midi(nt) / 2, 0.045, decay=1.8, pan=rng.uniform(0.3, 0.7))
        t0 += dur
        k += 1
    return pad, sub, mel


def add_ping(buf, t, f, amp, decay=0.9, pan=0.5, echo=True):
    n = int((decay * 5) * SR)
    i0 = int(t * SR)
    if i0 >= len(buf):
        return
    n = min(n, len(buf) - i0)
    tt = np.arange(n) / SR
    att = np.sin(np.clip(tt / 0.025, 0, 1) * np.pi / 2) ** 2          # rounded onset (no click), pure sine body
    v = (np.sin(2 * np.pi * f * tt) + 0.12 * np.sin(2 * np.pi * f * 0.5 * tt)) * np.exp(-tt / decay) * att * amp
    v = v.astype(np.float32)
    buf[i0:i0 + n, 0] += v * (1 - pan) * 2 * 0.7
    buf[i0:i0 + n, 1] += v * pan * 2 * 0.7
    if echo:
        for k, (dt, g) in enumerate(((0.32, 0.35), (0.64, 0.12))):
            j0 = i0 + int(dt * SR)
            if j0 < len(buf):
                m = min(n, len(buf) - j0)
                buf[j0:j0 + m, 1 - (k % 2)] += v[:m] * g


def add_glide(buf, t, dur, f0, semis, amp):
    n = int(dur * SR)
    i0 = int(t * SR)
    n = min(n, len(buf) - i0)
    tt = np.arange(n) / SR
    u = tt / dur
    fr = f0 * 2 ** (semis * (u * u * (3 - 2 * u)) / 12)
    env = np.sin(np.pi * u) ** 2
    for c, det in ((0, 0.997), (1, 1.003)):
        ph = np.cumsum(fr * det / SR)
        v = (np.sin(2 * np.pi * ph) + 0.3 * np.sin(2 * np.pi * 1.5 * ph)) * env * amp
        buf[i0:i0 + n, c] += v.astype(np.float32)


def eq(x, hp, lp, warm):
    n = len(x)
    nf = 1 << int(np.ceil(np.log2(n)))
    X = np.fft.rfft(x, nf, axis=0)
    f = np.fft.rfftfreq(nf, 1 / SR)
    g = 1 / np.sqrt(1 + (hp / np.maximum(f, 1)) ** 4)          # 2nd-order-like high-pass
    g = g / np.sqrt(1 + (f / lp) ** 4)                          # 2nd-order-like low-pass
    g = g * db(warm * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / 250) / 0.9) ** 2))
    return np.fft.irfft(X * g[:, None], nf, axis=0)[:n].astype(np.float32)


def hall_ir(sec=4.2, seed=3):
    n = int(sec * SR)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    ir = r.standard_normal((n, 2)).astype(np.float32) * np.exp(-t / (sec / 6.9))[:, None].astype(np.float32)
    ir[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    # darker tail
    ir = eq(ir, 80, 5000, 0)
    return ir / np.sqrt((ir ** 2).sum(0))[None, :] * 0.9


IR = None


def reverb(x):
    global IR
    if IR is None:
        IR = hall_ir()
    n = len(x) + len(IR) - 1
    nf = 1 << int(np.ceil(np.log2(n)))
    out = np.zeros((len(x), 2), np.float32)
    for c in range(2):
        y = np.fft.irfft(np.fft.rfft(x[:, c], nf) * np.fft.rfft(IR[:, c], nf), nf)[: len(x)]
        out[:, c] = y
    return out


def build(total=film.TOTAL):
    pad, sub, mel = stems(total + 4)
    N = int(total * SR)
    pad, sub, mel = pad[:N], sub[:N], mel[:N]
    music = np.zeros((N, 2), np.float32)
    for c in film.CHAPTERS:
        tone = TONE[c["world"]]
        a = max(0.0, c["start"] - 1.3)
        b = min(total, c["start"] + c["dur"] + 2.3)
        i0, i1 = int(a * SR), int(b * SR)
        seg = pad[i0:i1] * db(tone["pad"]) + sub[i0:i1] * db(tone["sub"]) + mel[i0:i1] * db(tone["mel"])
        seg = eq(seg, tone["hp"], tone["lp"], tone["warm"])
        seg = seg * (1 - tone["wet"] * 0.5) + reverb(seg) * tone["wet"]
        seg *= db(tone["level"])
        # equal-power cross-fade with the neighbours over the visual swap
        t = (np.arange(i0, i1) / SR)
        fin = np.ones_like(t) if c["n"] == 0 else np.clip((t - (c["start"] - 1.0)) / 3.0, 0, 1)
        nxt = c["start"] + c["dur"]
        fout = np.ones_like(t) if c["n"] == len(film.CHAPTERS) - 1 else 1 - np.clip((t - (nxt - 1.0)) / 3.0, 0, 1)
        w = (np.sin(fin * np.pi / 2) * np.cos((1 - fout) * np.pi / 2)).astype(np.float32)
        music[i0:i1] += seg * w[:, None]
    fx = np.zeros((N, 2), np.float32)
    for c in film.CHAPTERS:
        if c["n"] > 0:                                     # the flight between worlds: a slow glide up (lift-off) and down (landing)
            add_glide(fx, c["start"] - 2.6, 3.4, midi("E3"), 7, 0.040)
            add_glide(fx, c["start"] + 0.2, 3.4, midi("B3"), -7, 0.032)
        last_chip = len(c["chips"]) - 1
        for k, (at, d, text) in enumerate(c["chips"]):
            t = c["start"] + at
            if c["n"] == 9 and k == last_chip:             # the channel's signature on the film's last chip
                for j, nt in enumerate(["E5", "B5", "F#6"]):
                    add_ping(fx, t + j * 0.2, midi(nt) / 2, 0.065, decay=1.3, pan=0.4 + 0.1 * j)
            else:
                add_ping(fx, t, midi("E5" if k == 0 else "B4"), 0.06, decay=0.9, pan=0.62)
        if c.get("strip"):
            s0 = c["start"] + c["strip"][0]
            notes = ["E5", "F#5", "G5", "A5", "B5", "C#6", "D6", "E6", "F#6"]
            for i, nt in enumerate(notes):
                add_ping(fx, s0 + 0.35 * i, midi(nt) / 2, 0.032, decay=1.0, pan=0.25 + 0.5 * i / 8, echo=False)
    fx = fx * 0.8 + reverb(fx) * 0.35
    import ambience
    ref = float(np.sqrt(np.mean(np.square(music, dtype=np.float64))))
    mix = music + fx + ambience.build(total, ref)
    mix = ambience.band(mix, 20, 10000)                 # nothing above ~10 kHz
    # fade in / out
    t = np.arange(N) / SR
    mix *= np.clip(t / 2.5, 0, 1)[:, None] ** 2
    mix *= np.clip((total - t) / (film.END_FADE + 0.5), 0, 1)[:, None] ** 1.5
    return mix


def write_wav(path, x):
    import wave
    x16 = np.clip(x * 32767, -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x16.tobytes())


def write_f32(path, x):
    np.asarray(x, "<f4").tofile(path)


def measure(path_or_raw):
    args = ["ffmpeg", "-hide_banner", "-nostats"] + path_or_raw + ["-af", "loudnorm=I=-17:TP=-1.5:LRA=20:print_format=json", "-f", "null", "-"]
    r = subprocess.run(args, capture_output=True, text=True)
    txt = r.stderr
    j = json.loads(txt[txt.rindex("{"): txt.rindex("}") + 1])
    return float(j["input_i"]), float(j["input_tp"])


def master(x, tmp):
    raw = Path(tmp)
    write_f32(raw, x)
    src = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(raw)]
    i, tp = measure(src)
    g = TARGET_LUFS - i
    if tp + g > TARGET_TP:                              # soft-clip the rare peaks instead of lowering the whole bed
        x = x * db(g)
        lim = db(TARGET_TP - 0.4)
        x = np.where(np.abs(x) > lim * 0.8, np.sign(x) * (lim * 0.8 + (lim * 0.2) * np.tanh((np.abs(x) - lim * 0.8) / (lim * 0.2))), x)
        write_f32(raw, x)
        i2, tp2 = measure(src)
        x = x * db(TARGET_LUFS - i2)
    else:
        x = x * db(g)
    write_f32(raw, x)
    i3, tp3 = measure(src)
    raw.unlink()
    return x, i3, tp3


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else film.SCRATCH / "audio" / "bed.wav"
    out.parent.mkdir(parents=True, exist_ok=True)
    mix = build()
    mix, lufs, tp = master(mix, out.with_suffix(".f32"))
    write_wav(out, mix)
    print(f"wrote {out}: {len(mix) / SR:.2f} s, {lufs:.1f} LUFS, TP {tp:.1f} dBTP")
    (out.with_suffix(".json")).write_text(json.dumps(dict(lufs=lufs, true_peak=tp, dur=len(mix) / SR)))
