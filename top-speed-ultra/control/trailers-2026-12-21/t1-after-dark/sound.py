"""T1 "After Dark": the whole sound track from cut.json's audio block. The owner's score and narrator, and every effect made
here with numpy (nothing recorded, nothing downloaded). Needs no captured frame, so the sound can be judged first.

    python3 sound.py --work=<scratch dir> --out=<mix.wav> [--cut=cut.json] [--root=<top-speed-ultra>]

Writes <work>/effects.wav, <work>/voice.wav, the mix, and prints what was measured (JSON).
"""
import argparse, json, os, subprocess, wave
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('--work', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--cut', default=os.path.join(HERE, 'cut.json')); ap.add_argument('--root', default=os.path.normpath(os.path.join(HERE, '../../..')))
a = ap.parse_args(); os.makedirs(a.work, exist_ok=True)
CUT = json.load(open(a.cut)); AU = CUT['audio']; SR = AU['rate']; T = CUT['frames'] / CUT['fps']; NT = int(round(T * SR))
D1, A2, D2, D3, FS3, A3 = 36.708, 110.0, 73.416, 146.832, 184.997, 220.0      # the score's own notes
rng = np.random.default_rng(1201)

# ------------------------------------------------------------------------------------------------------------ helpers
def noise(n): return rng.standard_normal(n)
def band(x, lo=0, hi=1e9, o=2):
    """a band by its magnitude (Butterworth skirts, order o), no phase shift"""
    n = len(x); m = 1 << int(np.ceil(np.log2(n + 4096))); f = np.fft.rfftfreq(m, 1 / SR); g = np.ones_like(f)
    if lo > 0: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * o))
    if hi < SR / 2: g *= 1 / np.sqrt(1 + (f / hi) ** (2 * o))
    return np.fft.irfft(np.fft.rfft(x, m) * g, m)[:n]
def line(pts, n, secs):
    """[[seconds, value], ...] as a line over n samples"""
    t = np.arange(n) / SR; p = np.array(pts, float); return np.interp(t, p[:, 0], p[:, 1])
def sweep(x, centre, width=0.55, lo=80, hi=9000, bands=18):
    """a moving band: centre (Hz, one per sample) over a bank of fixed bands, cross-faded in log frequency"""
    fs = np.geomspace(lo, hi, bands); step = np.log(fs[1] / fs[0]); out = np.zeros(len(x)); lc = np.log(centre); w = max(width, step)
    for f in fs:
        g = np.exp(-0.5 * ((lc - np.log(f)) / w) ** 2)
        if g.max() > 1e-3: out += band(x, f / np.exp(step / 2), f * np.exp(step / 2), 3) * g
    return out
def tone(freq, n):
    f = freq if np.ndim(freq) else np.full(n, float(freq)); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def st(x, pan=0.0):
    p = (np.clip(pan, -1, 1) + 1) * np.pi / 4; return np.stack([x * np.cos(p), x * np.sin(p)], 1) * np.sqrt(2)
def rms50(x):
    """the loudest 50 ms, RMS over both channels"""
    m = (x ** 2).mean(axis=1) if x.ndim == 2 else x ** 2; k = int(0.05 * SR)
    if len(m) < k: m = np.pad(m, (0, k - len(m)))
    c = np.concatenate([[0], np.cumsum(m)]); return float(np.sqrt(max(1e-20, ((c[k:] - c[:-k]) / k).max())))
def db(v): return 20 * np.log10(max(1e-12, v))
def tail(x, decay, level, seed=7):
    """a dark hall: exponentially falling noise, both sides their own"""
    r = np.random.default_rng(seed); n = int(decay * 1.4 * SR); t = np.arange(n) / SR; out = np.zeros((len(x) + n, 2)); m = x if x.ndim == 1 else x.mean(axis=1)
    L = 1 << int(np.ceil(np.log2(len(m) + n)))
    for c in (0, 1):
        ir = band(r.standard_normal(n), 180, 3200, 1) * 10 ** (-60 * t / decay / 20); ir[:int(0.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = np.fft.irfft(np.fft.rfft(m, L) * np.fft.rfft(ir, L), L)[:len(out)] * 10 ** (level / 20)
    return out

# ------------------------------------------------------------------------------------------------------------ the synths
def rain(q, n):
    """rain on a wet street: two sides of hiss, the low patter of it on the road, single drops near the lens"""
    out = np.stack([band(noise(n), 1500, 9500, 1) + 0.55 * band(noise(n), 220, 900, 1) for _ in (0, 1)], 1)
    slow = 1 + 0.10 * np.interp(np.arange(n) / SR, np.arange(0, n / SR + 1, 0.45), rng.standard_normal(int(n / SR / 0.45) + 4)[:len(np.arange(0, n / SR + 1, 0.45))]); out *= slow[:, None]
    for _ in range(int(n / SR * 34)):
        m = int(rng.uniform(0.004, 0.011) * SR); i = int(rng.uniform(0, max(1, n - m))); f = rng.uniform(1800, 5200)
        out[i:i + m] += st(np.sin(2 * np.pi * f * np.arange(m) / SR) * np.exp(-np.arange(m) / (m / 5)) * rng.uniform(0.6, 2.4), rng.uniform(-0.9, 0.9))[:max(0, n - i)]
    return out
def hum(q, n):
    t = np.arange(n) / SR; x = 0.7 * tone(D2, n) + 0.5 * tone(A2, n) * (1 + 0.2 * np.sin(2 * np.pi * 0.7 * t)) + 0.12 * tone(A3, n) + 0.9 * band(noise(n), 40, 180, 2); return st(x)
def saw(f, n, top=7000):
    ph = 2 * np.pi * np.cumsum(f) / SR; x = np.zeros(n)
    for k in range(1, int(top / f.max()) + 1): x += np.sin(k * ph) * (2 / np.pi / k) * (-1) ** (k + 1)
    return x
def square(f, n, top=7000):
    ph = 2 * np.pi * np.cumsum(f) / SR; x = np.zeros(n)
    for k in range(1, int(top / f.max()) + 1, 2): x += np.sin(k * ph) * (4 / np.pi / k)
    return x
def engine_mono(rpm, load, n):
    """the game's own engine voice (AudioEngine.ts: a V8's four pulses a turn; saw, saw an octave up, a half-speed square, a
    quarter-speed sine, a little triangle; a soft clip; a low-pass that opens with the revs and the throttle)"""
    f = rpm / 60 * 4; t = np.arange(n) / SR; wob = 0.8 + 0.25 * (2 / np.pi) * np.arcsin(np.sin(2 * np.pi * 8 * t))
    x = 0.34 * saw(f, n) + 0.12 * saw(f * 2.003, n) + 0.2 * square(f * 0.5, n) + 0.34 * tone(f * 0.25, n) + 0.05 * (8 / np.pi ** 2) * tone(f * 3.01, n)
    x = np.tanh(2.4 * x * wob); cut = 380 + rpm * 0.32 + load * 3600; lo, hi = max(120, cut.min() * 0.98), cut.max() * 1.02
    if hi / lo < 1.05: return band(x, 25, float(cut.mean()), 2)
    A, B = band(x, 25, lo, 2), band(x, 25, hi, 2); k = np.log(cut / lo) / np.log(hi / lo); return A * (1 - k) + B * k
def engine(q, n):
    x = engine_mono(line(q['rpm'], n, n / SR), line(q['load'], n, n / SR), n)
    if 'level' in q: x = x * 10 ** (line(q['level'], n, n / SR) / 20)
    return st(x, 0.08)
def passby(q, n):
    """the car goes by 1.95 m to the lens's right at 30 m/s: wet tyres, a body of air, the engine with its own Doppler"""
    t = np.arange(n) / SR + q['at'] - q['hit']; v, off, c = 30.0, 1.95, 343.0; s = v * t; d = np.sqrt(off ** 2 + 1 + s ** 2); near = (off / d)
    dop = c / (c + v * s / d)
    tyre = sweep(noise(n), 900 + 3600 * near ** 0.7, 0.8) * near ** 0.9; air = band(noise(n), 60, 420, 2) * near ** 1.4 * 1.6
    spray = band(noise(n), 2500, 11000, 1) * np.where(t > 0, np.exp(-t / 0.55), near ** 2) * 0.35
    eng = engine_mono(np.full(n, 3300.0) * dop, np.full(n, 0.25), n) * near ** 0.75 * 0.9
    pan = np.clip(0.75 * near ** 0.5, 0, 0.75) * np.where(t > 0, np.maximum(0.25, np.exp(-t / 0.4)), 1)
    x = st(tyre / rms50(tyre) + 0.8 * air / rms50(air) + 0.35 * eng / rms50(eng), pan) + st(spray / rms50(spray) * 0.5, -0.1)
    edge = np.minimum(1, np.arange(n) / (0.3 * SR)) * np.minimum(1, (n - np.arange(n)) / (0.6 * SR)); return x * edge[:, None]
def road(q, n):
    """a dry freeway at 60 mph: tyres, wind over the roof, the engine far under them"""
    t = np.arange(n) / SR; w = 1 + 0.16 * np.sin(2 * np.pi * 0.23 * t + 1) + 0.09 * np.sin(2 * np.pi * 0.61 * t)
    x = np.stack([band(noise(n), 90, 520, 1) + 0.30 * band(noise(n), 500, 1900, 1) * w for _ in (0, 1)], 1)
    e = engine_mono(np.full(n, 3300.0), np.full(n, 0.12), n); return x / rms50(x) + st(e / rms50(e) * 0.42)
def air(q, n): return np.stack([band(noise(n), 120, 700, 1) for _ in (0, 1)], 1)
def neon(q, n):
    """the tubes catching: small strikes, then a hum on A that opens up"""
    out = np.zeros((n, 2)); t = np.arange(n) / SR + q['at']; pans = [-0.7, 0.55, -0.25, 0.8]
    buzz = sum(tone(A2 * k, n) / k ** 0.8 for k in range(1, 15)); buzz = band(buzz, 90, 2600, 2)
    for i, at in enumerate(q['ticks']):
        m = int(0.09 * SR); s = int((at - q['at']) * SR); k = np.arange(m) / SR; z = band(noise(m), 2500, 9000, 2) * np.exp(-k / 0.004) * 1.3 + buzz[:m] * np.exp(-k / 0.035) * 0.9; out[s:s + m] += st(z, pans[i % 4])[:max(0, n - s)]
    up = np.clip((t - q['ticks'][0]) / 1.1, 0, 1) ** 1.6; down = np.clip((q['end'] - t) / 0.35, 0, 1)
    glow = 0.20 * tone(D3 * 2, n) + 0.14 * tone(A3 * 2, n) + 0.09 * tone(FS3 * 4, n); trem = 1 + 0.12 * np.sin(2 * np.pi * 5.1 * t)
    return out + st((buzz * 0.33 + glow * trem) * up * down)
def wet(q, n):
    """tyres on a wet street, the wheel's own turn in it"""
    hz = line(q['wheel_hz'], n, n / SR); ph = 2 * np.pi * np.cumsum(hz) / SR; am = 1 + 0.30 * np.sin(ph) + 0.12 * np.sin(2 * ph + 0.8); v = np.clip(hz / 11.2, 0.2, 1)
    return st(band(noise(n), 1100, 6500, 1) * am * v, -0.35) + st(band(noise(n), 260, 1100, 1) * v * 0.7, 0.1) + st(band(noise(n), 3000, 10000, 1) * am * v * 0.35, 0.45)
def brake(q, n):
    t = np.arange(n) / SR; e = np.minimum(1, t / 0.03) * np.exp(-t / 0.42); thud = tone(D2 * np.exp(-t / 0.5) + 30, n) * np.exp(-t / 0.13)
    red = band(sum(tone(A2 * k, n) / k for k in (1, 2, 3, 5)), 60, 900, 2) * np.minimum(1, t / 0.12) * np.exp(-t / 0.6)
    return st(thud * 1.5 + red * 0.55, 0) + st(band(noise(n), 1500, 4200, 2) * e * 0.8, 0.2)
def riser(q, n):
    t = np.linspace(0, 1, n); g = 10 ** (-34 * (1 - t) / 20); x = sweep(noise(n), 260 * (6500 / 260) ** t, 0.6) * 1.0
    y = tone(D2 * 2 ** (t ** 2), n) * 0.5 + tone(A2 * 2 ** (t ** 2), n) * 0.3
    return st((x / rms50(x) + 0.5 * y / rms50(y)) * g)
def ring(q, n):
    """a ring of light goes by: a soft low knock on the beat and air pushed past both ears"""
    n = int(0.62 * SR); t = np.arange(n) / SR - 0.16; e = np.where(t < 0, np.exp(t / 0.05), np.exp(-t / 0.10)); x = sweep(noise(n), np.where(t < 0, 500 + 2600 * np.exp(t / 0.06), 500 + 2600 * np.exp(-t / 0.09)), 0.6) * e
    k = np.maximum(t, 0); low = tone(np.where(t > 0, D2 * (1 + 0.6 * np.exp(-k / 0.02)), D2), n) * np.where(t > 0, np.minimum(1, k / 0.003) * np.exp(-k / 0.12), 0)
    y = band(noise(n), 700, 5000, 1) * e; return st(low * 1.3) + np.stack([x / rms50(x) * 0.42 + y / rms50(y) * 0.10, x / rms50(x) * 0.42 - y / rms50(y) * 0.10], 1), 0.16
def drip(q, n):
    m = int(0.09 * SR); t = np.arange(m) / SR; x = np.sin(2 * np.pi * np.cumsum(D3 * 8 * (1 + 0.5 * t / 0.09)) / SR) * np.exp(-t / 0.014) * np.minimum(1, t / 0.001); return st(np.concatenate([x, np.zeros(int(0.01 * SR))]), 0.35)[:, :] * 1.0, 0.0, (1.3, -6)
def breath(q, n):
    t = np.linspace(0, 1, n); g = 10 ** (-30 * (1 - t) / 20); x = sweep(noise(n), 300 + 2600 * t ** 2, 0.8); return st((x / rms50(x) + 0.6 * tone(D1 * 2, n)) * g)
def impact(q, n):
    n = int(2.6 * SR); t = np.arange(n) / SR; sub = tone(D1 + (D2 - D1) * np.exp(-t / 0.07), n) * np.exp(-t / 0.75) * np.minimum(1, t / 0.002); body = tone(D2 * (1 + 0.8 * np.exp(-t / 0.012)), n) * np.exp(-t / 0.16)
    crack = band(noise(n), 200, 2400, 1) * np.exp(-t / 0.05) * 0.5; wash = np.stack([band(noise(n), 120, 900, 1) * np.exp(-t / 0.55) * 0.12 for _ in (0, 1)], 1); return st(sub * 1.2 + body * 0.8 + crack) + wash, 0.0
def lights(q, n):
    """current: up from the centre of the splitter to the eyes, a small tick as the blades light, a hum that stays"""
    t = np.arange(n) / SR; b = q['blades'] - q['at']; k = np.clip(t / b, 0, 1); f = A2 * 2 ** (3 * k); zip_ = (tone(f, n) + 0.5 * tone(f * 2, n) + 0.3 * tone(f * 3.01, n)) * np.where(t < b, 0.25 + 0.75 * k, np.exp(-(t - b) / 0.10))
    m = np.maximum(t - b, 0); tick = (tone(D3 * 16, n) + 0.6 * tone(FS3 * 16, n)) * np.where(t >= b, np.exp(-m / 0.035), 0) * 0.45 + band(noise(n), 3000, 9000, 2) * np.where(t >= b, np.exp(-m / 0.006), 0) * 0.7
    stay = band(sum(tone(A2 * j, n) / j for j in (1, 2, 3, 4)), 80, 900, 2) * np.where(t >= b, np.minimum(1, m / 0.2) * np.exp(-m / 1.3), 0) * 0.32
    side = np.clip(t / b, 0, 1) * 0.55; return st(zip_ * 0.5, -side) + st(zip_ * 0.5, side) + st(tick, 0) + st(stay)
def bar(q, n):
    """a room with music in it, heard through its wall: 120 to the minute, on D, opening a little with the door"""
    t = np.arange(n) / SR + q['at']; ph = (t * 2) % 1 / 2; kick = tone(52 + 60 * np.exp(-ph / 0.03), n) * np.exp(-ph / 0.11); st8 = (t * 4).astype(int); seq = np.array([D2, D2, A2 / 2 * 2, D2, FS3 / 2, D2, A2, FS3 / 2]); bass = saw(np.repeat(1.0, n) * seq[st8 % 8] / 1.0, n, 900)
    gate = np.exp(-((t * 4) % 1) / 4 / 0.09); x = kick + 0.35 * bass * gate; shut = band(x + 0.05 * noise(n), 30, 190, 3); opened = band(x + 0.22 * band(noise(n), 300, 1500, 1), 30, 900, 2)
    o = np.clip((t - q['opens']) / 0.9, 0, 1) * 0.55; e = np.minimum(1, (t - q['at']) / 0.25) * np.minimum(1, (q['end'] - t) / 0.12); return st((shut * (1 - o) + opened * o) * e, -0.3)
def latch(q, n):
    t = np.arange(n) / SR; click = band(noise(n), 3200, 12000, 1) * np.minimum(1, t / 0.004) * np.exp(-t / 0.012); t2 = np.maximum(t - 0.055, 0); click2 = band(noise(n), 1700, 7000, 1) * np.where(t > 0.055, np.minimum(1, t2 / 0.003) * np.exp(-t2 / 0.010), 0) * 0.6
    strut = sweep(noise(n), 900 * (1500 / 900) ** np.clip(t / 0.9, 0, 1), 0.35) * np.minimum(1, t / 0.12) * np.clip((0.9 - t) / 0.25, 0, 1); return st(click + click2, -0.1) + st(strut / rms50(strut) * rms50(click) * 0.24, -0.1)
def buzz(q, n):
    t = np.arange(n) / SR; x = band(sum(tone(A2 * k, n) / k ** 0.6 for k in range(1, 26)), 200, 3600, 1) * (1 + 0.15 * np.sin(2 * np.pi * 13 * t)); dip = 1 - 0.8 * np.exp(-((t - 0.30) / 0.02) ** 2) - 0.6 * np.exp(-((t - 0.37) / 0.015) ** 2); return st(x * dip, -0.35)
def low(q, n):
    n = int(2.4 * SR); t = np.arange(n) / SR; return st((tone(D2, n) + 0.8 * tone(D1, n)) * np.minimum(1, t / 0.02) * np.exp(-t / 0.7)), 0.0
SYNTH = dict(rain=rain, hum=hum, passby=passby, road=road, air=air, neon=neon, wet=wet, brake=brake, riser=riser, ring=ring, drip=drip, breath=breath, impact=impact, lights=lights, engine=engine, bar=bar, latch=latch, buzz=buzz, low=low)

# ------------------------------------------------------------------------------------------------------------ the effects stem
fx = np.zeros((NT, 2)); made = []
for q in AU['effects']:
    n = int(round((q.get('end', q['at']) - q['at']) * SR)); r = SYNTH[q['synth']](q, n); lead, hall = 0.0, None
    if isinstance(r, tuple): r, lead, hall = (r + (None,))[:3] if len(r) < 3 else r
    if q.get('in'): m = min(len(r), int(q['in'] * SR)); r[:m] *= np.linspace(0, 1, m)[:, None]
    if q.get('out'): m = min(len(r), int(q['out'] * SR)); r[-m:] *= np.linspace(1, 0, m)[:, None]
    if not q.get('out'): m = min(len(r) // 3, int((0.004 if 'end' in q else 0.25) * SR)); r[-m:] *= np.linspace(1, 0, m)[:, None]   # (a one-shot rings out, it does not click off)
    r = r * 10 ** (q['db'] / 20) / rms50(r)
    if q['synth'] not in ('impact', 'drip'): c = 5.0 * 10 ** (q['db'] / 20); r = np.tanh(r / c) * c   # no crest over 14 dB: hiss and clicks stay soft
    if hall: h = tail(r, *hall); h[:len(r)] += r; r = h
    i = int(round((q['at'] - lead) * SR)); j = max(0, -i); k = min(len(r), NT - i); fx[i + j:i + k] += r[j:k]
    made.append({'id': q['id'], 'at': q['at'], 'db': round(db(rms50(r)), 1), 'peak': round(db(np.abs(r).max()), 1)})

# ------------------------------------------------------------------------------------------------------------ the voice
def read(path, ch):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, ch).astype(float)
def write(path, x):
    with wave.open(path, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
vsrc = read(os.path.join(a.root, AU['voice']['file']), 1)[:, 0]; vo = np.zeros((NT, 2)); spoken = []
for l in AU['voice']['lines']:
    seg = vsrc[int(l['from'] * SR):int(l['to'] * SR)].copy(); e = int(0.02 * SR); seg[:e] *= np.linspace(0, 1, e); seg[-e:] *= np.linspace(1, 0, e); i = int(l['at'] * SR); seg *= 10 ** (l.get('db', 0) / 20); vo[i:i + len(seg)] += seg[:, None]
    if 'tail' in l: h = tail(seg, l['tail']['decay_s'], l['tail']['db']); m = min(len(h), NT - i); vo[i:i + m] += h[:m]
    on = np.where(np.abs(seg) > 0.01)[0]; spoken.append((l['says'], round(l['at'] + on[0] / SR, 2), round(l['at'] + on[-1] / SR, 2)))
E, VO = os.path.join(a.work, 'effects.wav'), os.path.join(a.work, 'voice.wav'); write(E, fx); write(VO, vo)

# ------------------------------------------------------------------------------------------------------------ the mix (cut_promo.py's, plus the effects)
def curve(p):
    s = '0'
    for (t0, v0), (t1, v1) in reversed(list(zip(p, p[1:]))): s = f'if(lt(t,{t1}),{v0}+({v1}-{v0})*(t-{t0})/{t1 - t0},{s})'
    return s
def duck(k): d = AU['ducking'][k]; return f"threshold={d['threshold']}:ratio={d['ratio']}:attack={d['attack_ms']}:release={d['release_ms']}"
SC = AU['score']; lift = f"pow(10,({curve(SC['open_lift_db'])})/20)-1"; L = AU['loudness']
graph = (f"[0:a]atrim=0:{T},asetpts=N/SR/TB,aresample={SR},aformat=channel_layouts=stereo,volume='pow(10,({SC['db']}+{curve(SC['ride_db'])})/20)':eval=frame,asplit=2[m][mb];"
    f"[1:a]aresample={SR},highpass=f=70,acompressor=threshold=0.1:ratio=3:attack=5:release=120,aecho=0.8:0.5:35:0.12,asplit=3[v0][vs][vs2];[v0]volume={AU['voice']['db']}dB[v];"
    f"[mb]volume='{lift}':eval=frame[mx];[m][mx]amix=inputs=2:normalize=0[ms];[ms][vs]sidechaincompress={duck('score_under_voice')}[md];[2:a][vs2]sidechaincompress={duck('effects_under_voice')}[fxd];"
    f"[md]asplit=2[mus][musout];[fxd]asplit=2[fxm][fxout];[v]asplit=2[vm][vout];"
    f"[mus][fxm][vm]amix=inputs=3:normalize=0,afade=t=out:st={T - 0.4}:d=0.4[mix]")
raw = {k: os.path.join(a.work, f'bus-{k}.wav') for k in ('mix', 'music', 'effects', 'voice')}
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(a.root, SC['file']), '-i', VO, '-i', E, '-filter_complex', graph, '-map', '[mix]', '-c:a', 'pcm_f32le', raw['mix'],
    '-map', '[musout]', '-c:a', 'pcm_f32le', raw['music'], '-map', '[fxout]', '-c:a', 'pcm_f32le', raw['effects'], '-map', '[vout]', '-c:a', 'pcm_f32le', raw['voice']], check=True)
def loud(path, extra=''):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', extra + f"loudnorm=I={L['integrated_lufs']}:TP={L['true_peak_dbtp']}:LRA=20:print_format=json", '-f', 'null', '-'], capture_output=True, text=True).stderr; return json.loads(e[e.rindex('{'):e.rindex('}') + 1])
# one gain for the whole film and a look-ahead limiter for the hit, so the quiet stays quiet (loudnorm's own dynamic mode would lift the silence)
def master(g): return f"volume={g:.2f}dB,alimiter=level=false:limit={10 ** ((L['true_peak_dbtp'] - 1.0) / 20):.4f}:attack=4:release=120:latency=true"
m0 = loud(raw['mix']); g = L['integrated_lufs'] - float(m0['input_i'])
for _ in range(4): m1 = loud(raw['mix'], master(g) + ','); g += L['integrated_lufs'] - float(m1['input_i'])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw['mix'], '-af', master(g) + f',aresample={SR},atrim=0:{T}', '-c:a', 'pcm_s24le', a.out], check=True); fin = loud(a.out)

# ------------------------------------------------------------------------------------------------------------ what came out
B = {k: read(v, 2) for k, v in raw.items()}; F = read(a.out, 2)
def lev(x, t0, t1): s = x[int(t0 * SR):int(t1 * SR)]; return round(db(np.sqrt((s ** 2).mean())), 1)
def clear(t0, t1):
    """how far the voice stands over everything else between 250 and 4000 Hz, while he is speaking (the pauses left out)"""
    h = int(0.05 * SR); i, j = int(t0 * SR), int(t1 * SR); v = band(B['voice'][i:j].mean(axis=1), 250, 4000, 3); o = band((B['music'] + B['effects'])[i:j].mean(axis=1), 250, 4000, 3); n = len(v) // h
    V, O = (v[:n * h].reshape(n, h) ** 2).mean(1), (o[:n * h].reshape(n, h) ** 2).mean(1); on = V > V.max() * 10 ** -2; return round(db(np.sqrt(V[on].mean())) - db(np.sqrt(O[on].mean())), 1)
report = {'length_s': round(len(F) / SR, 3), 'integrated_lufs': fin['input_i'], 'true_peak_dbtp': fin['input_tp'], 'loudness_range': fin['input_lra'], 'gain_db': round(g, 1),
    'voice': [{'says': s, 'from': t0, 'to': t1, 'over_the_rest_db': clear(t0, t1)} for s, t0, t1 in spoken],
    'mix_by_second_db': [lev(F, i, i + 1) for i in range(int(T))], 'break_16.3_17.1': lev(F, 16.3, 17.1), 'last_30ms_before_hit': lev(F, 17.96, 17.99), 'hit_18.0_18.1': lev(F, 18.0, 18.1), 'effects': made}
print(json.dumps(report, indent=1, ensure_ascii=False))
