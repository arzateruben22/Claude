"""Heat 5's shouted radio warning (owner, 2026-12-27): three versions of "Heat five! Heat five! SWAT is moving in!",
made from new spoken takes (owner-refs/audio/heat5-shout-2026-12-27/takes/, an AI voice each, nothing sampled from any
game or recording) through our own radio: the takes are cut tight, narrowed to a radio's 300 to 3,400 Hz,
overdriven until the peaks break up into static, and keyed on and off with a squelch click.

    python3 tools/heat5-shout.py owner-refs/audio/heat5-shout-2026-12-27      (needs numpy, scipy and ffmpeg)

The game's own is a copy of the one chosen: src/game/audio/radio/heat5.mp3.
"""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

SR = 44100
TAKES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owner-refs', 'audio', 'heat5-shout-2026-12-27', 'takes')
s = lambda sec: int(round(sec * SR))
db = lambda d: 10 ** (d / 20)


def take(name, cuts, gaps, tempo, pitch=1.0):
    """the take's phrases (from, to: s) with `gaps` s between them, then played `tempo` times as fast at the same pitch"""
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(TAKES, name + '.mp3'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, dtype=np.float32).astype(float)
    out, f = [], s(0.008)
    for i, (a, b) in enumerate(cuts):
        p = x[s(a):s(b)].copy(); p[:f] *= np.linspace(0, 1, f); p[-f:] *= np.linspace(1, 0, f)
        out += [p, np.zeros(s(gaps[i]) if i < len(gaps) else 0)]
    y = np.concatenate(out).astype(np.float32)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'rubberband=tempo={tempo}:pitch={pitch}:formant=preserved', '-f', 'f32le', '-'], input=y.tobytes(), capture_output=True, check=True)
    y = np.frombuffer(r.stdout, dtype=np.float32).astype(float)
    return y / np.abs(y).max()


def band(x, lo, hi, n=3): return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)


def follow(x, up, down):
    """the envelope: rises in `up` s, falls in `down` s"""
    a, b, e, out = np.exp(-1 / (up * SR)), np.exp(-1 / (down * SR)), 0.0, np.empty(len(x))
    for i, v in enumerate(np.abs(x)):
        k = a if v > e else b; e = k * e + (1 - k) * v; out[i] = e
    return out


def radio(x, drive, rough, r, lo=300, hi=3400):
    """the transmitter: narrow, driven hard, and past what it can carry it breaks up. `drive`, `rough`: a number, or one per
    sample. (Nothing is squeezed or brightened before the drive: that turned "heat" into "eight", measured with a transcriber.)"""
    x = band(x, lo, hi, 2); x /= np.abs(x).max(); n = len(x)
    e = follow(x, 0.003, 0.03); over = np.clip((e / np.quantile(e, 0.99) - 0.45) / 0.4, 0, 1) * rough
    y = np.tanh(drive * x) + 0.2 * rough * np.sin(2.2 * drive * x)
    # static in the peaks, in splinters, and holes of a few thousandths of a second where the carrier drops
    gate = np.repeat((r.random(n // 90 + 1) < 0.55).astype(float), 90)[:n]; y += 0.5 * band(r.standard_normal(n), 900, 3300, 2) * over * gate
    holes = np.ones(n)
    for i in np.where(r.random(n) < over * 10 / SR)[0]: holes[i:i + s(r.uniform(0.002, 0.007))] = 0.15
    return band(y * sosfiltfilt(butter(1, 900, fs=SR, output='sos'), holes), lo, hi, 2)


def flat(y, lo=300, hi=3400):
    """flat out, and still inside the radio's band: clipped and filtered, twice"""
    for _ in range(2): y = band(np.clip(1.3 * y / np.quantile(np.abs(y), 0.985), -1, 1), lo, hi, 2)
    return y


def click(r, secs, level, falls):
    """the squelch: a snap, then a rush of static"""
    n = s(secs); y = band(r.standard_normal(n), 700, 3300, 2) * level * np.exp(-np.arange(n) / s(falls))
    k = s(0.004); y[:k] += np.sin(2 * np.pi * 1300 * np.arange(k) / SR) * np.linspace(1, 0, k) * level * 2.4
    return y


def keyed(y, r, hiss, open_=0.1, tail=0.1):
    """key down (a click, the channel's hiss), the words, key up (a click, the squelch's tail, dead)"""
    n = s(open_) + len(y) + s(tail) + s(0.02); out = np.zeros(n); a = s(open_); z = a + len(y)
    bed = band(r.standard_normal(n), 500, 3200, 2); bed[z + s(0.03):] = 0; out += bed * hiss
    out[a:z] += y
    for c, at in ((click(r, 0.06, 0.42, 0.006), 0), (click(r, tail, 0.55, 0.045), z + s(0.012))): out[at:at + len(c)] += c
    return out


def true_peak(x): return np.abs(resample_poly(x, 4, 1)).max()
def level(x, tp=-1.6):
    """the last few peaks rounded off, and the true peak at `tp` dBFS (an mp3 comes back a little higher than it went in)"""
    x = np.tanh(1.7 * x / np.quantile(np.abs(x), 0.997)); return x * db(tp) / true_peak(x)


def sirens(n):
    """two of our own: a wail and a yelp, some way off behind him"""
    t = np.arange(n) / SR
    def sing(lo, hi, rate, at, shape):
        u = (at + t * rate) % 1; k = 0.5 - 0.5 * np.cos(2 * np.pi * u) if shape == 'wail' else 1 - np.abs(2 * u - 1)
        ph = np.cumsum(lo * (hi / lo) ** k) / SR; return 2 * (ph % 1) - 1
    y = sing(620, 1380, 0.42, 0.15, 'wail') + 0.7 * sing(700, 1500, 3.1, 0.4, 'yelp')
    room = np.random.default_rng(5).standard_normal(s(0.35)) * np.exp(-np.arange(s(0.35)) / s(0.09)); room[0] = 6
    return band(fftconvolve(y, room)[:n], 500, 2600, 2)


def make_a():
    """A, the raw shout: one man, his mouth on the microphone, everything in the red"""
    r = np.random.default_rng(29)
    return keyed(flat(radio(take('a', [(0.10, 0.96), (1.06, 2.00), (2.10, 3.27)], [0.06, 0.06], 1.36), 10, 2.0, r)), r, 0.02)


def make_b():
    """B, two men over each other: a hoarse one shouts it, from the second "Heat five" on another is on his heels on a second radio, sirens behind both"""
    r = np.random.default_rng(13)
    x = take('b1', [(0.10, 0.82), (0.90, 1.72), (1.80, 2.98)], [0.06, 0.06], 1.25); n = len(x) + s(0.08); X = np.zeros(n); Y = np.zeros(n); X[:len(x)] = x
    for cut, at in (((0.64, 1.24), 0.71), ((1.42, 2.31), 1.41)): y = take('b2', [cut], [], 1.05); Y[s(at):s(at) + len(y)] += y
    a, b, w = radio(X, 6, 0.8, r), flat(radio(Y, 6, 0.5, r, 600, 2600), 600, 2600), sirens(n)
    return keyed(flat(sum(k * q / np.abs(q).max() for k, q in ((1, a), (0.25, b), (0.14, w)))), r, 0.02)


def make_c():
    """C, the dispatcher: cold and clear, then louder, then she is screaming and the radio can't hold her"""
    r = np.random.default_rng(18)
    p = [take('c', [c], [], t) for c, t in (((0.17, 0.86), 1.3), ((1.53, 2.42), 1.45), ((2.76, 4.20), 1.4))]
    p[2][:s(0.1)] *= 3      # (the s of SWAT: most of it is above what a radio carries)
    gap = np.zeros(s(0.05)); x = np.concatenate([p[0] * 0.5, gap, p[1] * 0.75, gap, p[2]])
    m = [len(p[0]) + len(gap), len(p[0]) + len(p[1]) + 2 * len(gap)]
    ramp = lambda a, b, c: np.interp(np.arange(len(x)), [0, m[0], m[0] + s(0.1), m[1], m[1] + s(0.2), len(x)], [a, a, b, b, c, c])
    y = radio(x, ramp(3, 5, 6), ramp(0, 0.3, 1.2), r)
    parts = [y[:m[0]], y[m[0]:m[1]], flat(y[m[1]:])]
    return keyed(np.concatenate([db(d) * q / np.quantile(np.abs(q), 0.99) for q, d in zip(parts, (-8, -4, 0))]), r, 0.02)


def one_after_another(all_):
    """for the owner's ears: a beep, A, two beeps, B, three beeps, C"""
    out = [np.zeros(s(0.3))]; t = np.arange(s(0.09)) / SR
    for i, y in enumerate(all_):
        for _ in range(i + 1): out += [0.12 * np.sin(2 * np.pi * 880 * t) * np.sin(np.pi * t / t[-1]), np.zeros(s(0.11))]
        out += [np.zeros(s(0.45)), y, np.zeros(s(1.1))]
    return np.concatenate(out)


def save(y, name):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', name], input=y.astype(np.float32).tobytes(), check=True)
    print(os.path.basename(name), f'{len(y) / SR:.2f} s', f'{os.path.getsize(name) / 1024:.0f} KB')


if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    made = [level(f()) for f in (make_a, make_b, make_c)]
    for y, k in zip(made, 'ABC'): save(y, os.path.join(out, k + '.mp3'))
    save(one_after_another(made), os.path.join(out, 'A-B-C.mp3'))
