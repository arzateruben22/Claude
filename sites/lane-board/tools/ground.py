"""The ground: tiles that repeat, worked out in numpy. Colors are what the page shows. python ground.py <out folder>"""
import sys, numpy as np
from PIL import Image
O = sys.argv[1]; rng = np.random.default_rng(5); clip = np.clip
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(h, w, big, small, beta=1., seed=0):
    """Repeats at the edges. big, small: sizes in pixels."""
    r = np.random.default_rng(seed); f = np.hypot(np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]); k = np.where((f > 1 / big) & (f < 1 / small), np.maximum(f, 1e-6) ** -beta, 0); q = np.fft.ifft2(np.fft.fft2(r.standard_normal((h, w))) * k).real; return q / q.std()
def lit(z, amount): gx = np.roll(z, -1, 1) - np.roll(z, 1, 1); gy = np.roll(z, 1, 0) - np.roll(z, -1, 0); return amount * (-gx * .7 - gy * .7)      # light from the upper right
def save(name, rgb, q): Image.fromarray((clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)).save(O + '/' + name, quality=q, method=6)
def wander(w, amp, seed, big, small=14): r = np.random.default_rng(seed); f = np.abs(np.fft.fftfreq(w)); k = np.where((f > 1 / big) & (f < 1 / small), np.maximum(f, 1e-6) ** -1.5, 0); q = np.fft.ifft(np.fft.fft(r.standard_normal(w)) * k).real; return amp * q / q.std()

# asphalt, 60 pixels to the metre. One lane is 3 m: two tracks where the tires roll, and oil along the middle where cars stand
w, h = 1440, 180; stones = noise(h, w, 5, 2, .1, 1); fine = noise(h, w, 2.6, 2, 0, 2); worn = noise(h, w, 700, 60, 1.3, 3); blot = noise(h, w, 60, 10, .9, 4); Y, X = np.mgrid[0:h, 0:w]
track = np.exp(-(((np.abs(Y - 90) - 47) / 15) ** 2)); v = .215 + .010 * worn + .006 * blot + .017 * stones + .010 * fine + lit(stones, .010) + .024 * track * (1 + .25 * worn); v += .09 * (stones > 2.5) * (fine > .3)
r = np.random.default_rng(6)
for i in range(120): cx, cy, s_ = r.uniform(0, w), 90 + r.normal(0, 7), r.gamma(2.2, 1.5) + .8; dx = np.minimum(np.abs(X - cx), w - np.abs(X - cx)); v = v * (1 - .30 * r.uniform(.4, 1) * np.exp(-((dx / s_) ** 2 + ((Y - cy) / s_) ** 2) ** 1.5))
v = v * (1 - .13 * np.exp(-((Y - 90) / 15) ** 2) * step(-1.4, 1.2, noise(h, w, 260, 30, 1, 7)))
def lane(v): return np.stack([v * .985, v * 1.01, v * 1.065], -1)
save('lane.webp', lane(v), 70)
paint = np.array((63, 201, 192)) / 255; gone = step(1.7, 3.6, noise(h, w, 46, 2, .7, 8) * .9 + .9 * track + .5 * noise(h, w, 300, 40, 1, 9)); thick = .90 + .020 * worn + .035 * stones + .02 * fine - .055 * track - .10 * np.exp(-((Y - 90) / 15) ** 2) * step(-1.2, 1.4, noise(h, w, 260, 30, 1, 7)); col = paint * thick[..., None]; save('lane-paid.webp', col + (lane(v) * 1.1 - col) * (.50 * gone)[..., None], 74)
w, h = 1440, 720; stones = noise(h, w, 5, 2, .1, 1); fine = noise(h, w, 2.6, 2, 0, 2); worn = noise(h, w, 900, 80, 1.3, 3); blot = noise(h, w, 60, 10, .9, 4); v = .215 + .010 * worn + .005 * blot + .017 * stones + .010 * fine + lit(stones, .010); v += .09 * (stones > 2.5) * (fine > .3); save('asphalt.webp', lane(v), 66)

# roof paint on rolled roofing, 60 pixels to the metre: one seam, down the tile
w, h = 1200, 600; Y, X = np.mgrid[0:720, 0:1440]; grain = noise(h, w, 4, 2, .1, 11); roll_ = noise(h, w, 90, 10, .8, 12); sheet = noise(h, w, 900, 120, 1.5, 13); z = grain * .5
y = Y[:h, :w]; x = X[:h, :w]; edge = 296 + wander(w, 1.1, 14, 500); d = y - edge[None]; seam = np.exp(-((d - 1) / 1.6) ** 2); high = np.exp(-((d + 1.8) / 1.3) ** 2)
drip = clip(noise(h, w, 520, 60, 1.4, 15) - .9, 0, 2) * .5
base = np.array((63, 201, 192)) / 255; k = 1 + .016 * sheet + .009 * roll_ + .011 * grain + lit(grain, .010) - .040 * drip; col = base * k[..., None]; col = col + (np.array((.80, .78, .66)) - col) * (.05 * step(.6, 2.2, sheet) + .055 * drip)[..., None]; save('roof.webp', col, 80)
# one seam of the roofing: a strip that repeats, laid where no words are
w, h = 1200, 14; Y, X = np.mgrid[0:h, 0:w]; edge = 7 + wander(w, 1.1, 14, 500); d = Y - edge[None]; dark = .30 * np.exp(-((d - 1) / 1.5) ** 2); lite = .26 * np.exp(-((d + 1.8) / 1.2) ** 2); al = np.maximum(dark, lite); tone = np.where((dark >= lite)[..., None], np.array((8, 60, 62)), np.array((226, 255, 250)))
Image.fromarray(np.dstack([tone, al * 255]).clip(0, 255).astype(np.uint8), 'RGBA').save(O + '/seam.webp', quality=80, method=6)
Y, X = np.mgrid[0:720, 0:1440]

# washed concrete, 60 pixels to the metre
w, h = 1200, 720; grain = noise(h, w, 4, 2, .1, 21); cloud = noise(h, w, 700, 60, 1.35, 22); mott = noise(h, w, 60, 9, .8, 23); broom = np.zeros((h, w)); r = np.random.default_rng(24); f = np.fft.rfftfreq(h); lines = np.fft.irfft(np.fft.rfft(r.standard_normal(h)) * (f > .08), h); broom = np.roll(np.tile(lines[:, None], (1, w)), 0, 0); wave = (wander(w, 3, 25, 900)).astype(int); broom = broom[(Y[:h, :w] + wave[None]) % h, X[:h, :w]]; broom /= broom.std()
base = np.array((247, 240, 224)) / 255; pits = (noise(h, w, 9, 3, .2, 26) > 3.1); k = 1 + .010 * cloud + .006 * mott + .007 * grain + .0065 * broom - .10 * pits; col = base * k[..., None]; stain = clip(noise(h, w, 420, 50, 1.4, 27) - 1.0, 0, 2); col = col * (1 - .010 * stain[..., None] * np.array((.6, .9, 1.4))); jd = np.minimum(np.abs((X[:h, :w] + 90) % 300 - 150), np.abs((Y[:h, :w] + 60) % 240 - 120)); jl = np.minimum(np.abs((X[:h, :w] + 90) % 300 - 152.5), np.abs((Y[:h, :w] + 60) % 240 - 117.5)); col = col * (1 - .13 * np.exp(-(jd / 1.1) ** 2) + .02 * np.exp(-(jl / 1.2) ** 2))[..., None]; save('concrete.webp', col, 78)

# a worn painted line on asphalt: 6 m on, 3 m off, 12 cm wide. White on nothing.
w, h = 540, 20; Y, X = np.mgrid[0:h, 0:w]; n = noise(h, w, 30, 2, .5, 31) + .7 * noise(h, w, 4, 2, 0, 32); a = step(4.2, 5.4, Y) * step(14.8, 13.6, Y) * step(6, 8, X) * step(350, 348, X) * step(-1.9, -1.2, n + .3); a = a * (.86 + .06 * n)
Image.merge('RGBA', [Image.fromarray(np.full((h, w), c, np.uint8)) for c in (246, 243, 232)] + [Image.fromarray((clip(a, 0, 1) * 235).astype(np.uint8))]).save(O + '/paint-line.webp', quality=80, method=6)
# wear for anything painted on the ground: white is paint that is still there
w, h = 480, 240; n = noise(h, w, 130, 2, .75, 41) + .5 * noise(h, w, 4, 2, 0, 42); a = .80 + .20 * step(-2.1, -.9, n); a = a * (1 - .8 * (noise(h, w, 26, 3, .6, 43) > 2.6)); Image.merge('LA', [Image.fromarray(np.full((h, w), 255, np.uint8)), Image.fromarray((clip(a, 0, 1) * 255).astype(np.uint8))]).convert('RGBA').save(O + '/wear.webp', quality=20, method=6, alpha_quality=40)
import os
for f in sorted(os.listdir(O)): print(f, os.path.getsize(O + '/' + f) // 1024, 'KB')
