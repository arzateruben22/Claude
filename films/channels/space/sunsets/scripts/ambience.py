"""ASMR ambience layer for The Same Sunset on Every Planet (numpy, procedural, stereo, nothing above ~10 kHz).

Close and intimate, under the pads: the astronaut's slow calm breathing inside the helmet; faint suit rustles driven
by how much the rig is moving; footsteps and kneel/sit settles matched to each surface (from rig.py's walk phase and
pose); a per-world ambience bed cross-faded like the music; a slow airy whoosh with a soft hum on each flight.
Used by sound.py (mixed into the bed, so mux_voice.py ducks it with the music).
"""
import math

import numpy as np

import film
import rig

SR = 48000
rng = np.random.default_rng(2026)


def db(x):
    return 10 ** (x / 20)


def band(x, lo, hi, order=2):
    """Zero-phase band-pass by FFT (works on 1-D or (n, 2)); long signals in padded blocks."""
    n = len(x)
    if n > 30 * SR:
        blk, pad = 20 * SR, SR
        out = np.empty(x.shape, np.float32)
        for i0 in range(0, n, blk):
            a, b = max(0, i0 - pad), min(n, i0 + blk + pad)
            y = band(x[a:b], lo, hi, order)
            out[i0:min(n, i0 + blk)] = y[i0 - a:i0 - a + min(blk, n - i0)]
        return out
    nf = 1 << int(np.ceil(np.log2(max(n, 2))))
    X = np.fft.rfft(x, nf, axis=0)
    f = np.fft.rfftfreq(nf, 1 / SR)
    g = 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    if X.ndim == 2:
        g = g[:, None]
    return np.fft.irfft(X * g, nf, axis=0)[:n].astype(np.float32)


def noise(n, ch=2):
    return rng.standard_normal((n, ch)).astype(np.float32) if ch > 1 else rng.standard_normal(n).astype(np.float32)


def smooth_env(x, sec):
    k = max(1, int(sec * SR))
    c = np.concatenate([[0.0], np.cumsum(x, dtype=np.float64)])
    i = np.arange(len(x))
    lo, hi = np.clip(i - k // 2, 0, len(x)), np.clip(i + k // 2, 0, len(x))
    return ((c[hi] - c[lo]) / np.maximum(hi - lo, 1)).astype(np.float32)


def slow_lfo(n, period, seed):
    r = np.random.default_rng(seed)
    t = np.arange(n) / SR
    return (0.5 + 0.25 * np.sin(2 * np.pi * t / period + r.uniform(0, 6)) + 0.25 * np.sin(2 * np.pi * t / (period * 2.7) + r.uniform(0, 6))).astype(np.float32)


def add(buf, x, t0, gain=1.0, pan=0.5):
    i0 = int(t0 * SR)
    if i0 >= len(buf) or i0 + len(x) <= 0:
        return
    a, b = max(0, -i0), min(len(x), len(buf) - i0)
    seg = x[a:b] * gain
    if seg.ndim == 1:
        buf[i0 + a:i0 + b, 0] += seg * math.sqrt(2 * (1 - pan))
        buf[i0 + a:i0 + b, 1] += seg * math.sqrt(2 * pan)
    else:
        buf[i0 + a:i0 + b] += seg


# ---------------- the astronaut ----------------
def breathing(N):
    """Slow calm breaths inside the helmet: ~5.6 s cycle, inhale brighter, exhale softer and lower."""
    out = np.zeros((N, 2), np.float32)
    t = 1.2
    k = 0
    while t < N / SR:
        cyc = 5.6 + 0.35 * math.sin(k * 1.7)
        ins, exs = 1.9, 2.6
        for (dur, lo, hi, g, off) in ((ins, 500, 2600, 1.0, 0.0), (exs, 280, 1700, 0.8, ins + 0.15)):
            n = int(dur * SR)
            u = np.arange(n) / n
            env = np.sin(np.pi * u) ** 2 * (u ** 0.3)
            x = band(noise(n, 1), lo, hi) * env * g
            x = x + 0.35 * np.concatenate([np.zeros(int(0.004 * SR), np.float32), x[:-int(0.004 * SR)]])   # helmet: a very short reflection
            add(out, x, t + off, 0.0055, 0.5 + 0.03 * math.sin(k))
        t += cyc
        k += 1
    return out


def motion_track(N):
    """Per-sample movement energy of the rig (for suit rustles) and footstep/settle events with their surface."""
    fps = 30
    nfr = int(N / SR * fps) + 1
    energy = np.zeros(nfr, np.float32)
    events = []                                       # (time, world, kind, strength)
    names = ["lean", "twist", "hpitch", "hyaw", "lhip", "rhip", "lknee", "rknee", "lsh", "rsh", "lsho", "rsho", "lelb", "relb", "yaw"]
    for c in film.CHAPTERS:
        prev = None
        last_contact = None
        last_low = None
        for i in range(int(c["dur"] * fps)):
            tau = i / fps
            sx = film.project(*film.sun_at(c, tau))
            p = rig.pose_at(c["n"], tau, sx)
            T = c["start"] + tau
            fi = int(T * fps)
            if prev is not None and fi < nfr:
                e = sum(abs(p[k] - prev[k]) for k in names) / 15.0 + 30 * (abs(p["pelvis"] - prev["pelvis"]) + abs(p["x"] - prev["x"]) + abs(p["z"] - prev["z"]))
                energy[fi] = e
            if p["walk"] > 0.4:
                ph = rig.walk_phase(c["n"], tau)
                contact = int(ph // math.pi)
                if last_contact is not None and contact != last_contact:
                    events.append((T, c["world"], "step", p["walk"]))
                last_contact = contact
            low = p["pelvis"] < -0.25
            if last_low is not None and low and not last_low:
                events.append((T + 0.25, c["world"], "settle", 1.0))
            if last_low is not None and last_low and not low:
                events.append((T, c["world"], "rise", 0.6))
            last_low = low
            prev = p
    e = np.interp(np.arange(N) / SR, np.arange(nfr) / fps, energy).astype(np.float32)
    return smooth_env(np.clip(e, 0, 3), 0.25), events


def rustles(N, energy):
    """Suit fabric: soft granular noise 1-6 kHz, amplitude from the rig's movement."""
    out = np.zeros((N, 2), np.float32)
    step = 60 * SR
    for i0 in range(0, N, step):
        n = min(step + SR, N - i0)
        x = band(noise(n), 900, 6000)
        gran = band(np.abs(noise(n, 1)), 15, 70)                     # crinkly grain
        x *= (0.6 + 2.0 * np.clip(gran, 0, None))[:, None]
        seg = x[:min(step, N - i0)]
        out[i0:i0 + len(seg)] = seg
    env = np.clip(energy / 1.2, 0, 1) ** 0.8
    return out * env[:, None] * 0.0035


def grains(n, density, lo, hi, decay, seed):
    """Sparse tiny clicks (grit, ice ticks, drizzle) shaped by a band."""
    r = np.random.default_rng(seed)
    x = np.zeros(n, np.float32)
    k = r.poisson(density * n / SR)
    pos = r.integers(0, n, k)
    x[pos] = r.uniform(-1, 1, k) * r.uniform(0.3, 1, k)
    if decay > 0:
        m = int(decay * SR)
        ker = np.exp(-np.arange(m) / (decay * SR / 5)).astype(np.float32)
        x = np.convolve(x, ker)[:n].astype(np.float32)
    return band(x, lo, hi)


def footstep(world, kind, strength, seed):
    r = np.random.default_rng(seed)
    dur = {"step": 0.22, "settle": 0.45, "rise": 0.25}[kind]
    n = int(dur * SR)
    u = np.arange(n) / n
    env = (np.clip(u / 0.06, 0, 1) ** 0.7) * np.exp(-u * 5)
    nz = r.standard_normal(n).astype(np.float32)
    if world == "earth":                       # soft sand
        x = band(nz, 150, 2400) * env + 0.6 * grains(n, 900, 800, 4000, 0.002, seed) * env
    elif world == "mercury":                   # fine regolith grit (heard through the suit: muffled)
        x = band(nz, 120, 1500) * env * 0.5 + grains(n, 1400, 900, 3500, 0.001, seed) * env
    elif world == "venus":                     # gritty basalt in thick air (muffled)
        x = band(nz, 90, 1100) * env + 0.7 * grains(n, 500, 300, 1500, 0.003, seed) * env
    elif world == "mars":                      # dusty crunch
        x = band(nz, 200, 3200) * env + 0.9 * grains(n, 1100, 900, 4500, 0.002, seed) * env
    elif world == "europa":                    # crisp ice squeak
        t = np.arange(n) / SR
        f = 950 + 380 * u
        sq = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.6 + 0.4 * np.sin(2 * np.pi * 37 * t)) * env
        x = 0.5 * sq.astype(np.float32) + 0.6 * grains(n, 900, 1500, 5500, 0.001, seed) * env
    elif world == "titan":                     # damp pebbles
        t = np.arange(n) / SR
        knock = sum(np.sin(2 * np.pi * r.uniform(280, 620) * t) * np.exp(-t / 0.035) * (t > d) * np.exp(-(t - d) * 0) for d in r.uniform(0, 0.08, 3))
        x = 0.4 * knock.astype(np.float32) * env + band(nz, 120, 1300) * env * 0.6
    else:                                      # triton / pluto: frosty creak
        t = np.arange(n) / SR
        f = 330 + 160 * np.sin(u * 3) + 40 * r.standard_normal(n).cumsum() / np.sqrt(n)
        cr = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 70 * t)) * 0.4) * env
        x = 0.35 * cr.astype(np.float32) + 0.5 * grains(n, 700, 1200, 5000, 0.001, seed) * env
    pk = np.abs(x).max() + 1e-6
    return (x / pk * 0.020 * strength * (1.6 if kind == "settle" else 1.0)).astype(np.float32)


# ---------------- worlds ----------------
def world_bed(world, n, seed):
    t = np.arange(n) / SR
    out = np.zeros((n, 2), np.float32)
    room = band(noise(n), 40, 260) * 0.0016                                    # helmet room tone, always there
    out += room
    if world == "earth":
        swell = (0.5 - 0.5 * np.cos(2 * np.pi * t / 7.0)) ** 2
        swell2 = (0.5 - 0.5 * np.cos(2 * np.pi * t / 9.3 + 1.3)) ** 2
        waves = band(noise(n), 80, 1400) * (0.25 + 0.75 * swell)[:, None] * 0.010
        wash = band(noise(n), 600, 4500) * (swell2 ** 3)[:, None] * 0.0035
        wind = band(noise(n), 180, 700) * slow_lfo(n, 11, seed)[:, None] * 0.0035
        out += waves + wash + wind
    elif world == "venus":
        hush = band(noise(n), 25, 220) * (0.7 + 0.3 * slow_lfo(n, 13, seed))[:, None] * 0.020
        out += hush
    elif world == "mars":
        hiss = band(noise(n), 1500, 6000) * slow_lfo(n, 6, seed)[:, None] ** 2 * 0.0030
        low = band(noise(n), 90, 400) * slow_lfo(n, 9, seed + 1)[:, None] * 0.0040
        out += hiss + low
    elif world == "europa":
        out[:, 0] += grains(n, 1.2, 2000, 7000, 0.004, seed) * 0.020
        out[:, 1] += grains(n, 1.2, 2000, 7000, 0.004, seed + 1) * 0.020
    elif world == "titan":
        lap = np.zeros(n, np.float32)
        r = np.random.default_rng(seed)
        tt = 0.3
        while tt < n / SR - 1:
            m = int(r.uniform(0.6, 1.1) * SR)
            u = np.arange(m) / m
            lap_seg = np.sin(np.pi * u) ** 3
            i0 = int(tt * SR)
            lap[i0:i0 + m] += lap_seg[: len(lap[i0:i0 + m])] * r.uniform(0.5, 1)
            tt += r.uniform(1.6, 3.2)
        out += band(noise(n), 150, 1200) * lap[:, None] * 0.010
        out[:, 0] += grains(n, 22, 1000, 4000, 0.003, seed + 2) * 0.012
        out[:, 1] += grains(n, 22, 1000, 4000, 0.003, seed + 3) * 0.012
    elif world == "uranus":
        whisper = band(noise(n), 900, 5000) * slow_lfo(n, 8, seed)[:, None] ** 1.5 * 0.0045
        low = band(noise(n), 40, 200) * 0.004
        out += whisper + low
    elif world == "triton":
        gey = band(noise(n), 1200, 4200) * (0.5 + 0.5 * slow_lfo(n, 5, seed))[:, None] * 0.0018
        out += gey
    elif world == "pluto":
        r = np.random.default_rng(seed)
        x = np.zeros((n, 2), np.float32)
        tt = 1.0
        while tt < n / SR - 1:
            f = r.uniform(3000, 6000)
            m = int(0.6 * SR)
            u = np.arange(m) / SR
            v = (np.sin(2 * np.pi * f * u) * np.exp(-u / 0.12) * np.clip(u / 0.004, 0, 1)).astype(np.float32) * r.uniform(0.3, 1)
            add(x, v, tt, 0.0035, r.uniform(0.2, 0.8))
            tt += r.uniform(0.7, 2.6)
        out += x
    return out


def flights(N):
    out = np.zeros((N, 2), np.float32)
    for c in film.CHAPTERS[1:]:
        t0, dur = c["start"] - 2.5, 6.0
        n = int(dur * SR)
        u = np.arange(n) / n
        env = np.sin(np.pi * u) ** 2
        # airy whoosh: noise whose brightness rises then falls (time-varying one-pole low-pass)
        x = noise(n)
        cut = 300 + 2600 * np.sin(np.pi * u) ** 2
        a = np.exp(-2 * np.pi * cut / SR)
        y = np.zeros_like(x)
        for ch in range(2):
            xs, al, s0 = x[:, ch].tolist(), a.tolist(), 0.0
            ys = [0.0] * n
            for i in range(n):
                s0 = al[i] * s0 + (1 - al[i]) * xs[i]
                ys[i] = s0
            y[:, ch] = ys
        y = band(y, 60, 9000) * env[:, None] * 0.040
        tt = np.arange(n) / SR
        hum = (np.sin(2 * np.pi * 110 * tt) + 0.3 * np.sin(2 * np.pi * 165 * tt)) * env * 0.006
        y += hum[:, None].astype(np.float32)
        add(out, y, t0)
    return out


def rms(x):
    return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)))) + 1e-12


# levels relative to the music's RMS (dB): close and intimate, but under the pads
REL = dict(breath=-12.0, rustle=-15.0, step_peak=6.0, flight=-8.0, room=-28.0,
           bed=dict(earth=-9.0, mercury=-60.0, venus=-10.0, mars=-13.0, europa=-19.0, titan=-11.0, uranus=-12.0, triton=-17.0, pluto=-19.0))


def build(total, ref):
    """ref = RMS of the music bed the ambience sits under."""
    N = int(total * SR)
    amb = np.zeros((N, 2), np.float32)
    br = breathing(N)
    amb += br * (ref * db(REL["breath"]) / rms(br))
    energy, events = motion_track(N)
    ru = rustles(N, energy)
    act = ru[energy > 0.2]
    if len(act):
        amb += ru * (ref * db(REL["rustle"]) / rms(act))
    for k, (T, world, kind, st) in enumerate(events):
        x = footstep(world, kind, st, k)
        add(amb, x * (ref * db(REL["step_peak"]) / (np.abs(x).max() + 1e-9)) * st * (1.4 if kind == "settle" else 1.0), T, 1.0, 0.42)
    for c in film.CHAPTERS:
        a = max(0.0, c["start"] - 1.3)
        b = min(total, c["start"] + c["dur"] + 2.3)
        i0, i1 = int(a * SR), int(b * SR)
        bed = world_bed(c["world"], i1 - i0, 100 + c["n"])
        room = band(noise(i1 - i0), 40, 260)
        bed = bed * (ref * db(REL["bed"][c["world"]]) / rms(bed)) + room * (ref * db(REL["room"]) / rms(room))
        t = np.arange(i0, i1) / SR
        fin = np.ones_like(t) if c["n"] == 0 else np.clip((t - (c["start"] - 1.0)) / 3.0, 0, 1)
        nxt = c["start"] + c["dur"]
        fout = np.ones_like(t) if c["n"] == len(film.CHAPTERS) - 1 else 1 - np.clip((t - (nxt - 1.0)) / 3.0, 0, 1)
        w = (np.sin(fin * np.pi / 2) * np.cos((1 - fout) * np.pi / 2)).astype(np.float32)
        amb[i0:i1] += bed * w[:, None]
    fl = flights(N)
    act = fl[np.abs(fl).max(1) > 1e-6]
    amb += fl * (ref * db(REL["flight"]) / rms(act))
    return band(amb, 20, 10000)
