#!/usr/bin/env python3
"""T3's whole sound track, from cut.json, with no recordings and no browser.

  python3 -B sound.py <work dir> [--out=friday-night.wav]

Reads cut.json beside it (`audio.music`, `audio.cues`), renders the two house tunes with venue_music.py, synthesizes every
other sound, mixes them at the frames given there and writes a 48 kHz stereo WAV as long as the picture, at -14 LUFS and under
-1.5 dB true peak (a limiter and one plain gain; ffmpeg's EBU R128 meter). The cut only has to lay it under the picture.

Ported from the game's code, formula by formula (Web Audio's filters and envelopes as in venue_music.py):
  chime, shutter              src/onfoot/engine/fan-club-view.ts class FanSound
  latch-butterfly             src/game/audio/AudioEngine.ts latch(true, 'butterfly') (the doors branch)
  siren, whoosh, engine       AudioEngine.ts siren(), passBy(), engineVoice() and its five voices, tanh and lowpass
  cheer, groan, clink, spark, tick, murmur, broadcast, freeway-hum, and the room's echo     venues/sportsbar/audio.ts
Made for the cut: pop (a bubble), steps, cricket, stampede, street-air, siren-down (the siren's own two voices running down)
and strut-button (one last chord on venue_music.py's own instruments).
`db` in cut.json is a sound's peak in the mix before the master; for the tunes, over their own peak of -3 dB."""
import sys, os, json, math, subprocess
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import venue_music as VM
from venue_music import SR, lti, osc, env, hz
HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(3309)
noise = lambda n: rng.uniform(-1, 1, n)
T = lambda n: np.arange(n) / SR
N = lambda s: int(round(s * SR))
norm = lambda x: x / max(1e-9, np.abs(x).max())

# ---------------------------------------------------------------- small tools
def glide(points, n):
    """a frequency that runs exponentially through [[at 0..1, Hz], ...]"""
    p = np.array(points, float); return np.exp(np.interp(np.linspace(0, 1, n), p[:, 0], np.log(p[:, 1])))
def voice(kind, f):
    ph = np.cumsum(f) / SR
    if kind == 'sine': return np.sin(2 * np.pi * ph)
    q = ph % 1
    return 2 * q - 1 if kind == 'saw' else np.where(q < 0.5, 1.0, -1.0) if kind == 'square' else 4 * np.abs(q - 0.5) - 1
def swept(x, kind, freqs, q):
    """a biquad whose frequency moves: filtered in 1024-sample pieces, cross-faded"""
    H, out, w = 512, np.zeros(len(x) + 2048), np.hanning(1024)
    for i in range(0, len(x), H):
        a = max(0, i - 512); seg = x[a:i + 1536]; y = lti(seg, kind, float(freqs[min(i, len(freqs) - 1)]), q)[i - a:i - a + 1024]; out[i:i + len(y)] += y * w[:len(y)]
    return out[:len(x)]
def ae_burst(dur, kind, f, gain, q=1, to=None):                       # AudioEngine.burst
    n = N(dur + 0.05); t = T(n); up = min(0.02, dur * 0.2); x = noise(n)
    x = swept(x, kind, glide([[0, f], [1, to]], n), q) if to else lti(x, kind, f, q)
    e = np.where(t < up, 1e-4 * (gain / 1e-4) ** (t / up), np.maximum(1e-4, gain * (1e-4 / gain) ** (np.minimum(1, (t - up) / (dur - up))))); return x * e
def sb_burst(dur, kind, f, q, a, attack=0.002):                       # sportsbar audio.ts burst
    n = N(dur + 0.05); t = T(n); return lti(noise(n), kind, f, q) * np.where(t < attack, a * t / attack, a * np.exp(-np.maximum(0, t - attack) / (dur / 3)))
def sb_tone(f, a, dec, kind='sine', to=None, secs=None):              # sportsbar audio.ts tone
    n = N((dec * 7 + 0.01)); t = T(n); fr = np.full(n, f, float)
    if to: fr = f * (to / f) ** np.minimum(1, t / secs)
    return voice({'sine': 'sine', 'triangle': 'tri'}[kind], fr) * np.where(t < 0.002, a * t / 0.002, a * np.exp(-np.maximum(0, t - 0.004) / dec))
def add(out, x, at=0):
    i = N(at); m = max(len(out), i + len(x)); o = np.zeros(m); o[:len(out)] = out; o[i:i + len(x)] += x; return o
def room(x, wet=0.2, secs=0.8):
    """the bar's own echo (audio.ts impulse): 0.8 s of decaying, softened noise"""
    n = N(secs); w = noise(n); y = np.zeros(n); v = 0.0
    for i, s in enumerate(w.tolist()): v += 0.35 * (s - v); y[i] = v
    y *= np.exp(-T(n) / 0.17); y /= np.sqrt((y ** 2).sum()); L = len(x) + n; f = np.fft.irfft(np.fft.rfft(x, 1 << math.ceil(math.log2(L))) * np.fft.rfft(y, 1 << math.ceil(math.log2(L))))[:L]
    return np.concatenate([x, np.zeros(n)]) + f * wet

# ---------------------------------------------------------------- the sounds: each returns mono samples (any level; it is set by db)
def chime(c, n):
    out = np.zeros(N(1.0))
    for f, d, a in ((1568, 0.9, 1), (2349, 0.7, 0.6), (3136, 0.45, 0.3)):
        t = T(N(d + 0.05)); out = add(out, np.sin(2 * np.pi * f * t) * np.where(t < 0.01, a * t / 0.01, a * (0.001 / a) ** np.minimum(1, (t - 0.01) / (d - 0.01))))
    return out
def shutter(c, n):
    m = N(0.06); s = 12345; d = np.zeros(m)
    for i in range(m):
        s = (s * 1103515245 + 12345) & 0xffffffff; d[i] = ((s / 4294967296) * 2 - 1) * math.exp(-i / (m * 0.12)) + (((s % 997) / 997 - 0.5) * 0.6 * math.exp(-(i - m * 0.55) / (m * 0.08)) if i > m * 0.55 else 0)
    return lti(np.concatenate([d, np.zeros(N(0.05))]), 'bandpass', 3200, 0.9)
def latch(c, n): return add(ae_burst(0.05, 'highpass', 3200, 0.1, 1.2), ae_burst(0.7, 'bandpass', 900, 0.05, 1.4, 1500) * 1.6)
def siren(c, n):
    """phrases of AudioEngine.siren (rise 1.4, dur 2.6), one after another; `phase` starts part way in"""
    ph = c.get('phase', 0); need = n + N(2.6); f = np.concatenate([glide([[0, 480], [1.4 / 2.6, 1280], [(1.4 + 1.2 * 0.55) / 2.6, 720], [1, 1180]], N(2.6))] * (need // N(2.6) + 1))[N(2.6 * ph):][:n]
    x = 0.5 * voice('saw', f) + 0.5 * voice('square', f * 1.006); return lti(x, 'bandpass', 1100, 0.9)
def siren_down(c, n):
    f = glide([[0, 980], [1, 260]], n); x = 0.5 * voice('saw', f) + 0.5 * voice('square', f * 1.006); return swept(x, 'bandpass', glide([[0, 1100], [1, 420]], n), 0.9) * np.linspace(1, 0, n) ** 1.6
def whoosh(c, n): return ae_burst(0.6, 'bandpass', 1600, 0.5, 0.8, 380)
def engine(c, n):
    """engineVoice(): a V8, four pulses a turn, five voices into tanh and a lowpass the throttle opens"""
    r = np.array(c['rpm'], float); rpm = np.interp(np.linspace(0, 1, n), r[:, 0], r[:, 1]); load = c.get('throttle', 0.0); f = rpm / 60 * 4; x = np.zeros(n)
    for kind, mult, g in (('saw', 1, 0.34), ('saw', 2.003, 0.12), ('square', 0.5, 0.2), ('sine', 0.25, 0.34), ('tri', 3.01, 0.05)): x += g * voice(kind, f * mult)
    am = 0.8 + 0.28 * (1 - load * 0.7) * np.clip(2500 / rpm, 0.2, 1) * voice('tri', f / 4)
    y = swept(np.tanh(2.4 * x * am), 'lowpass', 380 + rpm * 0.32 + load * 3600, 0.9) * (0.18 + load * 0.24 + rpm / 8000 * 0.18)
    y += swept(noise(n), 'bandpass', f * 2.6, 1.0) * (0.05 + load * 0.12) * 0.6; return y
def cheer(c, n):
    k = c.get('k', 12); lv = min(1, 0.25 + 0.12 * math.sqrt(k)); out = add(sb_burst(2.0, 'bandpass', 1150, 0.7, 0.6 * lv, 0.15), sb_burst(1.6, 'bandpass', 2400, 0.9, 0.3 * lv, 0.2), 0.05)
    for i in range(min(18, 4 + round(k * 1.5))): out = add(out, sb_burst(0.02, 'highpass', 1500, 0.7, 0.25 * lv, 0.001), 0.2 + 1.6 * rng.random())
    return out
def groan(c, n):
    m = N(2.2); t = T(m); f = 150 * (95 / 150) ** np.minimum(1, t / 1.3); x = lti(voice('saw', f), 'bandpass', 480, 2.5)
    return x * np.where(t < 0.4, 0.18 * t / 0.4, 0.18 * np.exp(-np.maximum(0, t - 0.6) / 0.35)) + np.pad(sb_burst(1.4, 'lowpass', 600, 0.7, 0.04, 0.3), (0, m))[:m]
def clink(c, n):
    out = np.zeros(1)
    for f, a in ((2480, 0.14), (4130, 0.1), (5870, 0.07), (7310, 0.05)): out = add(out, sb_tone(f, a, 0.09))
    return out
def spark(c, n): return sb_tone(600, 0.08, 0.06, 'triangle', 1800, 0.28)
def tick(c, n): return add(sb_tone(2000, 0.05, 0.004), sb_tone(1200, 0.03, 0.012), 0.004)
def murmur(c, n):
    out = np.zeros(n)
    for i in range(4):
        w = noise(n)
        for j, base in enumerate((520, 1450, 2550)): m = n // N(0.5) + 2; pts = base * (1 + 0.04 * i) * (0.8 + 0.4 * rng.random(m)); out += swept(w, 'bandpass', np.interp(np.arange(n) / N(0.5), np.arange(m), pts), 3.5 - j * 0.6)
    return out
def broadcast(c, n):
    V = [(730, 1090), (530, 1840), (270, 2290), (570, 840), (300, 870), (640, 1190), (490, 1350)]; out = np.zeros(n); i = 0
    while i < n:
        ln = N(0.07 + 0.15 * rng.random()); a, b = V[rng.integers(7)]; f = np.full(ln, 165 * (0.85 + 0.3 * rng.random())); x = voice('saw', f); y = (lti(x, 'bandpass', a, 5) + lti(x, 'bandpass', b, 6)) * np.minimum(1, T(ln) / 0.012) * np.minimum(1, (ln / SR - T(ln)) / 0.03); m = min(ln, n - i); out[i:i + m] += y[:m]; i += ln + N(0.4 if rng.random() < 0.12 else 0.02)
    return out
def hum(c, n):
    w = noise(n + SR); b = np.zeros(3); y = np.zeros(len(w))
    for i, x in enumerate(w.tolist()): b[0] = 0.997 * b[0] + 0.029591 * x; b[1] = 0.985 * b[1] + 0.032534 * x; b[2] = 0.95 * b[2] + 0.048056 * x; y[i] = (b[0] + b[1] + b[2] + 0.1848 * x) * 0.35
    return lti(y, 'lowpass', 380)[SR:][:n]
def street_air(c, n): return lti(noise(n), 'bandpass', 500, 0.5)
def pop(c, n):
    p = c.get('pitch', 1); m = N(0.09); t = T(m); return np.sin(2 * np.pi * np.cumsum(p * (420 + 420 * np.minimum(1, t / 0.035))) / SR) * np.minimum(1, t / 0.003) * np.exp(-t / 0.022)
def steps(c, n):
    """one man jogging in good shoes: a heel, then a scuff, every `every` seconds"""
    out = np.zeros(n + N(0.3)); t = 0.02; m = N(0.12); u = T(m)
    while t < n / SR: h = np.sin(2 * np.pi * 110 * u) * np.exp(-u / 0.014) + 0.8 * lti(noise(m), 'bandpass', 1900, 0.8) * np.exp(-u / 0.006) + 0.35 * lti(noise(m), 'bandpass', 3200, 0.7) * np.exp(-((u - 0.045) / 0.016) ** 2); i = N(t); out[i:i + m] += h * (0.85 + 0.15 * rng.random()); t += c.get('every', 0.3)
    return out
def cricket(c, n):
    """one chirp: four pulses at 4.5 kHz, 32 ms apart"""
    m = N(0.17); t = T(m); a = np.zeros(m)
    for k in range(4): q = (t - k * 0.034) / 0.021; a += np.where((q > 0) & (q < 1), np.sin(np.pi * np.clip(q, 0, 1)) ** 2, 0) * (0.7 + 0.1 * k)
    return a * np.sin(2 * np.pi * 4480 * t + 0.6 * np.sin(2 * np.pi * 47 * t))
def stampede(c, n):
    out = np.zeros(n + N(0.3)); t = 0.0; L = n / SR
    while t < L:
        k = t / L; m = N(0.09); u = T(m); h = (np.sin(2 * np.pi * (95 + 30 * rng.random()) * u) + 0.7 * lti(noise(m), 'lowpass', 420, 0.8)) * np.exp(-u / 0.022) * (0.18 + 0.82 * k ** 1.4) * (0.6 + 0.4 * rng.random()); i = N(t); out[i:i + m] += h; t += (0.085 - 0.055 * k) * (0.6 + 0.8 * rng.random())
    return out
def button(c, n):
    """the tune's last chord: its kick, bass, organ and lead on A minor 7, at once"""
    r = VM.Render('bar'); R = r.S['root']; r.kick(0, 0.36); r.clap(0, 0.09); r.bass(R - 24, 0, 0.55, 0.3, 'sawtooth', 700)
    for i in (0, 3, 7, 10): r.organ(R + i, 0, 0.32, 0.055)
    r.lead(R + 12, 0, 0.5, 0.05); r.lead(R + 24, 0, 0.5, 0.03); return room(r.buf[:N(1.2)], 0.5)
MAKE = {'chime': chime, 'shutter': shutter, 'latch-butterfly': latch, 'siren': siren, 'siren-down': siren_down, 'whoosh': whoosh, 'engine': engine, 'cheer': cheer, 'groan': groan, 'clink': clink, 'spark': spark, 'tick': tick,
        'murmur': murmur, 'broadcast': broadcast, 'freeway-hum': hum, 'street-air': street_air, 'pop': pop, 'steps': steps, 'cricket': cricket, 'stampede': stampede, 'strut-button': button}

# ---------------------------------------------------------------- the mix
def main():
    work = sys.argv[1]; out = next((a[6:] for a in sys.argv if a.startswith('--out=')), 'friday-night.wav'); os.makedirs(work, exist_ok=True)
    cut = json.load(open(os.path.join(HERE, next((a[6:] for a in sys.argv if a.startswith('--cut=')), 'cut.json')))); A = cut['audio']; fps = cut['fps']; n = N(cut['frames'] / fps); mix = np.zeros((n + SR * 2, 2))
    at = lambda f: N(f / fps); db = lambda d: 10 ** (d / 20)
    tune = {}
    for m in A['music']:
        k = {'halftime-strut': 'bar', 'patio-lights': 'lot'}[m['track']]
        if k not in tune: x = VM.Render(k).run(); tune[k] = x / np.abs(x).max() * db(-3)
        L = at(m['to_frame'] + 1) - at(m['frame']); i = N(m['in_s']); tail = N(m.get('tape_stop', 0) / fps); src = np.concatenate([tune[k], tune[k]])[i:i + L + tail + SR]; x = src[:L].copy()
        c = m['chain']
        if c == 'room': sp = VM.speaker(src[:L]); x = room(0.5 * x + 0.75 * sp, 0.2)[:L]
        elif c == 'street': x = VM.speaker(src[:L], 0.31)
        elif c == 'small': x = lti(lti(x, 'highpass', 260), 'lowpass', 3400)
        for d in m.get('duck', []):
            a, b = at(d['frames'][0]) - at(m['frame']), at(d['frames'][1] + 1) - at(m['frame']); low = lti(x, 'lowpass', d['lp']); r = N(0.03); g = np.zeros(L); g[a:b] = 1; ker = np.ones(r) / r; g = np.convolve(g, ker, 'same'); x = x * (1 - g) + low * g * db(d['db'])
        e = N(1 / fps); x[:N(0.004)] *= np.linspace(0, 1, N(0.004)); x[-N(0.012):] *= np.linspace(1, 0, N(0.012))
        if tail: q = np.cumsum(np.linspace(1, 0.05, tail)); x = np.concatenate([x[:-N(0.012)], src[L - N(0.012):L], np.interp(q, np.arange(len(src) - L), src[L:]) * np.linspace(1, 0, tail) ** 1.2])
        g = db(m['db']) / db(-3) * db(-3); mix[at(m['frame']):at(m['frame']) + len(x)] += (x * db(m['db']))[:, None]
    for c in A['cues']:
        i = at(c['frame']); L = at(c['to_frame'] + 1) - i if 'to_frame' in c else 0; x = MAKE[c['sound']](c, L)
        if L: x = np.pad(x, (0, max(0, L - len(x))))[:L + (N(0.25) if c['sound'] == 'stampede' else 0)]; r = min(N(0.03), len(x) // 4); x[:r] *= np.linspace(0, 1, r); x[-r:] *= np.linspace(1, 0, r)
        x = norm(x) * db(c['db'])
        if 'gain_to' in c: x = x * np.geomspace(1, db(c['gain_to'] - c['db']), len(x))
        if c['sound'] in ('chime', 'groan', 'cheer', 'clink', 'spark'): x = room(x, 0.25)
        p = np.linspace(*c['pan'], len(x)) if 'pan' in c else np.zeros(len(x)); th = (p + 1) * np.pi / 4; m2 = min(len(x), len(mix) - i)
        mix[i:i + m2] += (np.stack([np.cos(th), np.sin(th)], 1) * math.sqrt(2) * x[:, None])[:m2]
    # the quiet: whatever rings into it is let go in 50 ms; its own cue sounds, over its `bed` (the room, very low, so a pause isn't taken for a fault)
    beds = []
    for s in A['silence']:
        a, b = at(s['frames'][0]), at(s['frames'][1] + 1); keep = np.zeros_like(mix[a:b])
        for c in A['cues']:
            if s['frames'][0] <= c['frame'] <= s['frames'][1]: x = room(norm(MAKE[c['sound']](c, 0)) * db(c['db']), 0.25); j = at(c['frame']) - a; m2 = min(len(x), b - a - j); keep[j:j + m2] += x[:m2, None]
        g = np.zeros(b - a); r = N(0.05); g[:r] = np.linspace(1, 0, r) ** 2; rest = mix[a:b] - keep; mix[a:b] = rest * g[:, None] + keep
        if 'bed' in s: x = MAKE[s['bed']['sound']](s['bed'], b - a); x *= db(s['bed']['rms_db']) / np.sqrt((x ** 2).mean()); q = N(0.03); x[:q] *= np.linspace(0, 1, q); beds.append((a, b, x))
    mix = mix[:n]; f0, f1 = cut['end_card']['fade_out']; a, b = at(f0), n; mix[a:b] *= np.linspace(1, 0, b - a)[:, None] ** 0.7
    # the master: peaks held by a short look-ahead limiter, then one plain gain for the whole track (ffmpeg's loudnorm would ride
    # the level by itself here and lift the silences); measured with ffmpeg's EBU R128 meter
    L, P = A['master']['lufs'], A['master']['true_peak_db']; dst = os.path.join(work, out); gain = 1.0
    for _ in range(5):
        y = limit(mix * gain, db(P - 0.65))
        for u, v, x in beds: y[u:v] += x[:, None]                  # (its level is the finished track's, so it goes on after the gain)
        VM.write(dst, y); q = meter(dst)
        if abs(q['lufs'] - L) < 0.1: break
        gain *= db(L - q['lufs'])
    print(json.dumps({'file': dst, 'seconds': round(n / SR, 3), 'gain_db': round(20 * math.log10(gain), 2), 'limited_db': round(20 * math.log10(max(1e-9, np.abs(mix * gain).max()) / db(P - 0.35)), 2), **q}, indent=1))

def limit(x, ceiling, look=0.004, release=0.09):
    """no sample over the ceiling: the gain comes down over `look` before a peak and back up over `release`"""
    m = len(x); peak = np.zeros(m)                                     # peaks between the samples too: four times the rate
    for ch in range(x.shape[1]): F = np.fft.rfft(x[:, ch]); up = np.fft.irfft(np.concatenate([F, np.zeros(4 * m // 2 + 1 - len(F))]), 4 * m) * 4; peak = np.maximum(peak, np.abs(up).reshape(m, 4).max(1))
    g = np.minimum(1, ceiling / np.maximum(1e-9, peak)); w = N(look); pad = np.concatenate([g, np.ones(w)])
    k = np.lib.stride_tricks.sliding_window_view(pad, w + 1)[:m].min(1); a = math.exp(-1 / (release * SR)); o = np.empty(m); v = 1.0
    for i, t in enumerate(k.tolist()): v = t if t < v else t + (v - t) * a; o[i] = v
    c = np.cumsum(np.concatenate([np.ones(w), o])); sm = (c[w:] - c[:-w])[:m] / w; return x * np.minimum(sm, g)[:, None]
def meter(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; r = r[r.rindex('Summary:'):]
    f = lambda k: float(r.split(k)[1].split()[0]); return {'lufs': f('I:'), 'range_lu': f('LRA:'), 'true_peak_db': f('Peak:')}
if __name__ == '__main__': main()
