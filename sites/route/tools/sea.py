"""Four patterns that repeat without a seam, one above the other in one grey picture: ripples (a height), foam (a lace), cloudy
patches, and hills with their light and shade. model.js mixes the sea, the surf, the sand and the hill out of them.   python sea.py <out folder>"""
import sys
import numpy as np
from PIL import Image
N = 512; r = np.random.default_rng(7); fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.fftfreq(N)[None] * N; k = np.hypot(fx, fy)
unit = lambda q: (q - q.min()) / (q.max() - q.min())
def field(w, seed): g = np.random.default_rng(seed); q = np.fft.ifft2(np.fft.fft2(g.standard_normal((N, N))) * w).real; return q / q.std()
# Ripples: a sea's spectrum, most of it running the way the wind goes (from the upper left).
kk = np.maximum(k, 1e-6); wind = np.array((.80, .60)); along = (fx * wind[0] + fy * wind[1]) / kk; w = np.where(k > 0, np.exp(-(7. / kk) ** 2) / kk ** 1.55 * (.12 + np.abs(along) ** 2.6) * np.exp(-(kk / 120) ** 2), 0); h = field(w, 3); h = np.sign(h) * np.abs(h) ** .92 + .22 * np.maximum(h, 0) ** 2                     # crests a little sharper than troughs
ripples = np.clip(.5 + h / 7.5, 0, 1)
def cells(n, seed, power=1.):
    """Distance to the nearest edge between scattered cells, on a tile that repeats."""
    g = np.random.default_rng(seed); j = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + g.uniform(.08, .92, (n * n, 2))) * N / n; P = np.concatenate([j + np.array((a, b)) * N for a in (-1, 0, 1) for b in (-1, 0, 1)]); P = P[(P > -N / n * 2.2).all(1) & (P < N + N / n * 2.2).all(1)]
    wob = 5.0 * N / 512; ax, ay = field(np.where((k > 2) & (k < 26), 1 / kk ** 1.0, 0), seed + 1), field(np.where((k > 2) & (k < 26), 1 / kk ** 1.0, 0), seed + 2); Y, X = np.mgrid[0:N, 0:N].astype(float); q = np.stack([X + ax * wob, Y + ay * wob], -1).reshape(-1, 2).astype(np.float32); P = P.astype(np.float32); d = np.concatenate([np.sqrt(np.partition(((q[i:i + 8192, None] - P[None]) ** 2).sum(-1), 1, 1)[:, :2]) for i in range(0, len(q), 8192)]); d.sort(1); return ((d[:, 1] - d[:, 0]) * n / N).reshape(N, N)
big, small = cells(15, 11), cells(38, 23); lace = np.clip(1 - big / .30, 0, 1) ** 1.3 * .85 + np.clip(1 - small / .42, 0, 1) ** 1.6 * .55; soft = field(np.where(k > 3, 1 / kk ** 1.1, 0), 31); foam = unit(np.clip(lace * (.78 + .16 * soft) + .06 * soft, 0, 1.25))
clouds = unit(np.clip(field(np.where((k > 0) & (k < 90), 1 / kk ** 1.55, 0), 41), -2.4, 2.4))
# Hills: ridges that branch into smaller ridges, worn down by water, then lit from the upper left.
def octave(at, seed): return field(np.exp(-((np.log(np.maximum(k, 1e-6) / at)) / .34) ** 2) * (k > 0), seed)
def warp(q, ax, ay): Y, X = np.mgrid[0:N, 0:N]; x, y = X + ax, Y + ay; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - x0, y - y0; g = lambda a, b: q[b % N, a % N]; return (g(x0, y0) * (1 - u) + g(x0 + 1, y0) * u) * (1 - v) + (g(x0, y0 + 1) * (1 - u) + g(x0 + 1, y0 + 1) * u) * v
high, much, weight = np.zeros((N, N)), 1., np.ones((N, N)); bend = [octave(3, 71), octave(3.4, 72)]
for i, at in enumerate((2.6, 5.4, 11, 23, 47)): ridge = (1 - np.minimum(np.abs(warp(octave(at, 80 + i), bend[0] * 20 / (1 + i * .5), bend[1] * 20 / (1 + i * .5))) * .95, 1.6)) ; ridge = np.sign(ridge) * np.abs(ridge) ** 1.25; high += ridge * much * weight; weight = np.clip(ridge * 1.15 + .30, .12, 1.); much *= .50
high = np.fft.ifft2(np.fft.fft2(high) * np.exp(-(k / 95) ** 2)).real; gx, gy = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * .5, (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * .5; steep = 13.; n = np.stack([-gx * steep, -gy * steep, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); sun = np.array((-.60, -.56, .57)); sun /= np.linalg.norm(sun); hills = np.clip(.10 + .72 * np.clip(n @ sun, 0, 1) / sun[2] * .62 + .12 * unit(high), 0, 1)
Image.fromarray((np.concatenate([ripples, foam, clouds, hills]) * 255 + .5).astype(np.uint8)).save(sys.argv[1] + '/sea.webp', quality=86, method=6); print('sea', [round(float(v.mean()), 3) for v in (ripples, foam, clouds, hills)])
