"""La Vitrina: every piece in the case, modelled in centimetres and seen straight from above.

A piece is a surface z(x, y) on a fine grid with a color and a roughness of its own at every point, worked out in numpy, then
lit in Blender like bread on a counter by a window. --v changes the seed: no two pieces of a kind are the same.

    venv/bin/python pan.py <piece> <variant> <out.png> <px> <samples> [threads]
"""
import bpy, math, os, sys
import numpy as np

N, SPAN = 720, 13.2                                    # points along a side, cm across the picture
ax = np.linspace(-SPAN / 2, SPAN / 2, N, dtype=np.float32); X, Y = np.meshgrid(ax, ax)
A = lambda *v: np.array(v, np.float32)
clip, step = np.clip, lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]

class Dice:
    def __init__(self, seed): self.r = np.random.default_rng(seed); self.f = np.fft.fftfreq(N, SPAN / N)
    def noise(self, big, small, beta=1.0):
        """A field of bumps between two sizes in cm, evenly spread around 0, about 1 high."""
        k = np.sqrt(self.f[None] ** 2 + self.f[:, None] ** 2); w = np.where((k > 1 / big) & (k < 1 / small), np.maximum(k, 1e-6) ** -beta, 0)
        q = np.fft.ifft2(np.fft.fft2(self.r.standard_normal((N, N))) * w).real; return (q / q.std()).astype(np.float32)
    def cells(self, size):
        """Distance to the nearest edge between cells of about this size: cracks."""
        n = int((SPAN / size) ** 2); p = self.r.uniform(-SPAN / 2, SPAN / 2, (n, 2)).astype(np.float32); M = 240; a = np.linspace(-SPAN / 2, SPAN / 2, M, dtype=np.float32); x, y = np.meshgrid(a, a)
        d = np.sort(np.sqrt((x[..., None] - p[:, 0]) ** 2 + (y[..., None] - p[:, 1]) ** 2), -1); e = d[..., 1] - d[..., 0]
        i = (np.arange(N) * (M - 1) / (N - 1)); i0 = np.minimum(i.astype(int), M - 2); t = (i - i0).astype(np.float32); g = e[i0] * (1 - t[:, None]) + e[i0 + 1] * t[:, None]; return g[:, i0] * (1 - t) + g[:, i0 + 1] * t
    def u(self, a, b): return float(self.r.uniform(a, b))

def soft(z, cm):
    k = np.exp(-2 * (math.pi * cm) ** 2 * (np.fft.fftfreq(N, SPAN / N)[None] ** 2 + np.fft.fftfreq(N, SPAN / N)[:, None] ** 2)); return np.fft.ifft2(np.fft.fft2(z) * k).real.astype(np.float32)

def dome(d, r, high, p=2.4, q=.55, wob=.02):
    """d is how far out a point is, 0 to 1 at the rim."""
    return high * np.clip(1 - np.clip(d, 0, 1) ** p, 0, 1) ** q

CRUST, GOLD, PALE, DEEP = A(.50, .185, .036), A(.74, .385, .095), A(.90, .68, .36), A(.24, .075, .018)
def bread(heat, d):
    """From pale dough to a dark crust. heat 0 to 1."""
    c = mix(PALE, GOLD, step(.0, .42, heat)); c = mix(c, CRUST, step(.38, .78, heat)); return mix(c, DEEP, step(.8, 1.15, heat))

# ---------- the pieces: each gives z, color, roughness ----------
def concha(d, top, crumb):
    R = 5.4 * d.u(.97, 1.02); th = np.arctan2(Y, X); wob = 1 + .020 * np.sin(2 * th + d.u(0, 6)) + .012 * np.sin(3 * th + d.u(0, 6)); r = np.hypot(X, Y) / wob; q = r / R
    z = 3.7 * np.sqrt(np.clip(1 - np.clip(q, 0, 1) ** 2.5, 0, 1)) * (1 + .012 * d.noise(6, 2)); heat = .52 + .34 * step(.66, .95, q) + .06 * d.noise(4, .8); rough = np.full_like(z, .30)
    # the shell: cuts that fan out from one side and bend round the dome; they open as the dough rises
    a = d.u(-2.3, -.85); px, py = R * 1.05 * math.cos(a), R * 1.05 * math.sin(a); vx, vy = X - px, Y - py; far = np.hypot(vx, vy); ang = (np.arctan2(vy, vx) - a + 2 * math.pi) % (2 * math.pi) - math.pi
    rel = far / (2 * R); ang = ang * (1 + .55 * rel * rel) + .014 * d.noise(5, 1.4); gap = .335; k = np.round(ang / gap); off = np.abs(ang - k * gap) * far
    open_ = (.05 + .235 * step(.05, .62, rel) * (1 - .35 * step(.8, 1, q))) * (1 + .26 * d.noise(2.6, .8)) + .024 * d.noise(.9, .16)
    cut = 1 - step(open_ * .70, open_ * 1.25 + .05, off); cut = np.maximum(cut, 1 - step(.75, 1.25, far + .12 * d.noise(1, .3)))
    # where the shell gave way across a strip
    e = d.cells(1.5) + .05 * d.noise(1.2, .2); tear = (1 - step(.02, .15, e)) * step(.35, 1.3, d.noise(3.2, 1)) * step(.3, .75, q)
    keep = step(.955, .905, q + .022 * d.noise(2.2, .35)) * (1 - np.clip(cut, 0, 1)) * (1 - tear); fat = soft(keep, .055); paste = step(.30, .62, fat)
    z = z + .46 * np.clip(fat, 0, 1) ** .7 * step(.2, .7, fat) + paste * (.020 * d.noise(.55, .09, .7) + .035 * d.noise(2.4, .5)) + (1 - paste) * .012 * d.noise(.35, .06, .5)
    fine = (1 - step(0, .030, d.cells(.62) + .012 * d.noise(.4, .08))) * step(.3, 1.2, d.noise(2.6, .7)) * paste; z = z - .05 * fine
    tone = top * (1 + .045 * d.noise(2.2, .35)[..., None] + .05 * d.noise(.26, .06, .2)[..., None]); warm = top * (A(.90, .72, .50) if top[0] > .3 else A(.72, .66, .62)); tone = mix(tone, np.broadcast_to(warm, tone.shape), np.clip(step(.66, .93, q) * .55 + (1 - step(.45, .95, fat)) * .45, 0, 1)); tone = mix(tone, tone * .72, fine * .8)
    z = np.where(q < .995, z, 0); return z, mix(bread(heat, d) * A(1.04, 1, .92), tone, paste), np.where(paste > .5, .82, rough)

def oreja(d):
    # two rolls that meet: every layer of the pastry shows as a line
    z = np.zeros_like(X); col = np.zeros((N, N, 3), np.float32); lay = np.full_like(X, 9.); ang_all = np.zeros_like(X); mask = np.zeros_like(X)
    for s in (-1, 1):
        cx, cy = s * 2.35, 1.15 + d.u(-.12, .12); vx, vy = (X - cx) * s, Y - cy; th = np.arctan2(vy, vx); r = np.hypot(vx * .96, vy) * (1 + .015 * d.noise(5, 2)); pitch = .98
        w = (th + math.pi * .5) % (2 * math.pi) / (2 * math.pi); k = r / pitch - w; f = np.abs(k - np.round(k)) * pitch; ins = step(3.05, 2.85, r); lay = np.where(ins > .5, np.minimum(lay, f), lay); mask = np.maximum(mask, ins)
    # the tail where both rolls come together
    wide = 4.75 * np.clip((Y + 5.35) / 5.4, 0, 1) ** .74; tail = step(.12, -.12, np.abs(X) - wide) * (Y < .4); lane = np.abs(X) / np.maximum(wide, .05) * 4.6; inner = np.abs(lane - np.round(lane)) * np.maximum(wide, .3) / 4.6
    lay = np.where((tail > .5) & (mask < .5), np.minimum(lay, inner), lay); mask = np.maximum(mask, tail); m = soft(mask, .10); m = step(.35, .75, m)
    ridge = np.exp(-(lay / .20) ** 2); flake = d.noise(1.2, .12, .8)
    z = m * (1.05 + .34 * ridge + .035 * flake + .10 * d.noise(5, 1.6)); edge = 1 - step(.0, .55, soft(mask, .3) - .45)
    heat = .42 + .34 * ridge * (.6 + .4 * d.noise(3, .8)) + .30 * edge + .06 * flake; col = bread(heat, d) * A(1.06, 1.0, .92)
    sugar = step(1.25, 1.7, d.noise(.22, .07, .0)) * m; z = z + .03 * sugar; col = mix(col, A(.93, .86, .74), sugar * .75); return z, col, np.where(sugar > .4, .22, .34 + .1 * (flake > 0))

def cuernito(d):
    # a crescent: the distance to an arc, thick in the middle, wound in turns
    R = 4.0; cy = -2.1; vx, vy = X, Y - cy; th = np.arctan2(vx, vy); far = np.hypot(vx, vy); half = 1.72; t = np.clip(th / half, -1, 1)
    thick = 1.95 * (1 - np.abs(t) ** 2.3) ** .62 + .26; turns = 4.35; s = np.abs(t) * turns; k = np.floor(s + .5); inn = s + .5 - k; stepup = .34 * (1 - inn) ** .8 * (1 - np.abs(t) * .55) * (k < 5)
    slant = .22 * (far - R) * np.sign(t); s = np.abs(np.clip((th + .10 * slant) / half, -1, 1)) * turns; k = np.floor(s + .5); inn = s + .5 - k; stepup = .30 * (1 - step(.0, .9, inn)) * (1 - np.abs(t) * .5)
    w = thick * (1 + .11 * (1 - inn)); off = (far - R) / w; endcut = np.clip((np.abs(th) - half) * R / .5, 0, 1); q = np.sqrt(off ** 2 + endcut ** 2)
    z = np.where(q < 1, np.sqrt(np.clip(1 - q ** 2, 0, 1)) ** 1.0 * w * 1.12 + stepup * np.sqrt(np.clip(1 - q ** 2, 0, 1)), 0) * (1 + .012 * d.noise(4, 1.2))
    seam = np.exp(-((1 - inn) / .06) ** 2) * (np.abs(t) < .97); fine = np.sin((far * 10 + 3 * d.noise(3, 1)) * 1.0) * .5
    heat = .50 + .30 * (1 - inn) * step(.9, .2, np.abs(off)) - .30 * step(.55, 1, np.abs(off)) - .34 * np.exp(-(inn / .16) ** 2) * step(0, .3, s) + .05 * d.noise(2.4, .4) + .035 * fine
    return z + .012 * fine * (q < .95) + .01 * d.noise(.6, .08, .6) * (q < .97), bread(heat, d) * A(1.05, 1, .95), .20 + .22 * step(.4, 1, np.abs(off))

def outline(points, grow=0.0):
    """Signed distance in cm to a closed outline, inside is above 0."""
    p = np.array(points, np.float32); M = 260; a = np.linspace(-SPAN / 2, SPAN / 2, M, dtype=np.float32); x, y = np.meshgrid(a, a); best = np.full((M, M), 1e9, np.float32); inside = np.zeros((M, M), bool)
    for (x0, y0), (x1, y1) in zip(p, np.roll(p, -1, 0)):
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); best = np.minimum(best, np.hypot(x - x0 - t * dx, y - y0 - t * dy)); hit = ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0); inside ^= hit
    s = np.where(inside, best, -best) + grow; i = np.arange(N) * (M - 1) / (N - 1); i0 = np.minimum(i.astype(int), M - 2); t = (i - i0).astype(np.float32); g = s[i0] * (1 - t[:, None]) + s[i0 + 1] * t[:, None]; return g[:, i0] * (1 - t) + g[:, i0 + 1] * t

def curve(points, n=12):
    """A smooth closed line through the points."""
    p = np.array(points, np.float32); out = []
    for i in range(len(p)):
        a, b, c, e = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.linspace(0, 1, n, endpoint=False): out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3))
    return out

PIG = [(-5.2, .55), (-5.05, 1.35), (-4.3, 1.75), (-3.95, 2.35), (-3.75, 3.15), (-3.05, 2.65), (-2.3, 2.75), (0, 2.75), (2.5, 2.65), (3.75, 1.95), (4.35, 1.75), (4.95, 2.25), (5.25, 1.65), (4.75, 1.05), (4.45, .4), (4.35, -.9), (4.2, -2.75), (2.75, -2.85), (2.35, -1.55), (.2, -1.75), (-1.45, -1.55), (-1.6, -2.8), (-3.05, -2.85), (-3.25, -1.25), (-4.0, -.35), (-4.75, -.15)]
def puerquito(d):
    s = outline(curve(PIG)); m = s > 0; z = 1.02 * (1 - np.exp(-np.clip(s, 0, 9) / .34)) + .10 * step(.2, 2.4, s); z = np.where(m, z, 0)
    line = lambda pts, w: np.exp(-(outline(pts) / w) ** 2)
    ear = np.exp(-((np.abs(np.hypot((X + 3.05) * 1.0, (Y - 1.75) * .8) - .75)) / .10) ** 2) * step(2.15, 1.55, Y) * step(-4.0, -3.6, X); eye = np.exp(-((X + 4.05) ** 2 + (Y - 1.05) ** 2) / .022); mouth = np.exp(-((Y - .35 - .1 * (X + 5)) / .07) ** 2) * (X < -4.35) * (X > -5.3)
    legs = sum(np.exp(-((X - lx) / .075) ** 2) * step(-.3, -1.3, Y) * (Y > -1.9) for lx in (-3.15, -1.55, 2.42, 4.2)); press = np.clip(ear + eye * 1.4 + mouth + .0 * legs, 0, 1.2)
    crack = (1 - step(0, .045, d.cells(1.5) + .015 * d.noise(.7, .1))) * step(.4, 1.3, d.noise(4, 1)) * m; z = z - .16 * press * m - .05 * crack + m * (.018 * d.noise(.9, .12, .7) + .03 * d.noise(4, 1.2))
    base = A(.47, .200, .062); col = base * (1 + .06 * d.noise(2.5, .3)[..., None]); col = mix(col, base * A(.55, .48, .42), np.clip(press * .8 + crack * .5 + step(.45, .0, s) * .55, 0, 1)); col = mix(col, base * A(1.42, 1.46, 1.5), step(.5, 1.6, s) * step(-.4, 1.4, d.noise(5, 1.5)) * .45); return z, col, np.full_like(z, .34)

def ojo(d):
    R = 5.25; th = np.arctan2(Y, X); r = np.hypot(X, Y) / (1 + .014 * np.sin(3 * th + d.u(0, 6))); ring = 4.15; w = 1.22; q = np.abs(r - ring) / w
    z = np.where(q < 1, 2.25 * np.sqrt(np.clip(1 - q ** 2, 0, 1)) ** .85, 0); layers = np.sin((r * 13 + 1.6 * d.noise(3, .7))); braid = .10 * np.sin(th * 26 + r * 2.2 + d.u(0, 6)); z = z + (q < .96) * (.035 * layers + braid * (1 - q ** 2))
    heat = .55 + .20 * layers * .5 + .25 * step(.2, -.6, braid * 10 * .1 + 0 * r) + .2 * step(.2, .95, (r - ring) / w) + .06 * d.noise(2, .3); col = bread(heat, d); rough = np.full_like(z, .26)
    c = r / 3.15; cake = np.where(c < 1, 1.15 + 1.35 * (1 - c ** 2) ** .8, 0); crack = (1 - step(0, .11, d.cells(1.7) + .03 * d.noise(.8, .12))) * step(1, .55, c); cake = cake - .28 * crack + .03 * d.noise(.5, .07, .5)
    inside = cake > z; ck = mix(np.broadcast_to(A(.80, .435, .075), (N, N, 3)), np.broadcast_to(A(.62, .265, .045), (N, N, 3)), step(.45, .98, c) * .8); ck = mix(ck, np.broadcast_to(A(.92, .62, .17), (N, N, 3)), crack * .9)
    sugar = step(1.45, 1.8, d.noise(.24, .08, 0)) * (q < .8) * ~inside; z = z + .035 * sugar; col = mix(col, np.broadcast_to(A(.95, .9, .8), (N, N, 3)), sugar * .8)
    cake = np.where(c < 1.1, cake, 0); z = np.where(q < 1, z, 0); inside = cake > z; return np.maximum(z, cake), np.where(inside[..., None], ck * (1 + .06 * d.noise(.5, .07, .4)[..., None]), col), np.where(inside, .72, rough)

def empanada(d):
    # a half moon: straight side below, the rim pressed shut
    cy = -1.75; vx, vy = X / 5.7, (Y - cy) / 5.35; far = np.hypot(vx, vy); up = step(-.02, .02, vy) ; th = np.arctan2(vy, vx); s = np.where(Y > cy, (1 - far) * 5.35, -np.abs(Y - cy)); fold = (Y - cy)
    s = np.minimum((1 - far) * 5.4, fold + .15) ; m = step(0, .10, s); belly = np.sqrt(np.clip(s - 0, 0, 9)); rim = step(1.20, .92, (1 - far) * 5.4) * step(.02, .12, vy)
    a, b = (1 - far) * 5.4 - 1.42, fold * 1.05 + .12; near = -np.log(np.exp(-1.9 * np.clip(a, -4, 9)) + np.exp(-1.9 * np.clip(b, -4, 9))) / 1.9; z = 2.65 * (1 - np.exp(-np.log1p(np.exp(6 * near)) / 6 / .95)) + .62 * np.sqrt(np.clip(s / .55, 0, 1)); crimp = np.cos(th * 21 + d.u(0, 6)); z = z + rim * (.30 * np.clip(crimp, -.8, .7)) * m - .22 * np.exp(-(((1 - far) * 5.4 - 1.12) / .13) ** 2) * step(.02, .12, vy)
    z = z * (1 + .018 * d.noise(5, 1.4)); slits = sum(np.exp(-(((X - a) * 1.0 + (Y - .55) * .25) / .075) ** 2) * np.exp(-((Y - .85) / .62) ** 4) for a in (-1.05, 0, 1.05)); z = z - .34 * slits
    heat = .52 + .30 * step(1.4, .3, (1 - far) * 5.4) * (.55 + .45 * crimp) + .13 * d.noise(3.2, .7) - .16 * step(1.6, .0, fold) ; col = bread(heat, d); col = mix(col, np.broadcast_to(A(.35, .10, .015), (N, N, 3)), np.clip(slits * 1.2, 0, 1))
    sugar = step(1.0, 1.5, d.noise(.20, .06, 0)) * step(-.6, .5, d.noise(2.5, .5)) * m; z = z + .028 * sugar; col = mix(col, np.broadcast_to(A(.90, .78, .60), (N, N, 3)), sugar * .7); return np.where(m > .02, z, 0), col, np.where(sugar > .4, .3, .38)

def polvoron(d):
    R = 5.1; th = np.arctan2(Y, X); r = np.hypot(X, Y) / (1 + .02 * np.sin(2 * th + d.u(0, 6)) + .012 * d.noise(3, .8)); q = r / R; z = dome(q, R, 1.75, 5.0, .62); a = d.u(0, 6.28); u = X * math.cos(a) + Y * math.sin(a) + .25 * d.noise(4, 1)
    c1, c2, c3 = A(.80, .30, .36), A(.90, .74, .47), A(.30, .135, .062); col = mix(np.broadcast_to(c1, (N, N, 3)), np.broadcast_to(c2, (N, N, 3)), step(-1.75, -1.62, u)); col = mix(col, np.broadcast_to(c3, (N, N, 3)), step(1.62, 1.75, u))
    e = d.cells(1.35) + .03 * d.noise(.9, .12); crack = (1 - step(0, .13, e)) * step(-.35, .9, d.noise(4, 1.2)) * step(1, .8, q); seam = np.maximum(np.exp(-((u + 1.68) / .10) ** 2), np.exp(-((u - 1.68) / .10) ** 2)) * .6
    z = z - .26 * np.maximum(crack, seam) * (q < 1) + (q < 1) * (.022 * d.noise(.6, .07, .5) + .04 * d.noise(3, .8)); col = col * (1 + .07 * d.noise(.4, .06, .3)[..., None]); col = mix(col, col * .55, crack * .75); col = mix(col, col * A(.80, .62, .45), step(.80, 1, q) * .6)
    dust = step(.9, 1.6, d.noise(.18, .06, 0)) * step(-.2, .8, d.noise(3, .6)); return z + .015 * dust * (q < .97), mix(col, np.broadcast_to(A(.94, .90, .84), (N, N, 3)), dust * .55), np.full_like(z, .9)

def mantecada(d):
    th = np.arctan2(Y, X); r = np.hypot(X, Y); pleat = np.abs(((th * 34 / math.pi) % 2) - 1); R = 4.75 + .20 * pleat + .05 * np.sin(5 * th + d.u(0, 6)); paper = (r < R) * step(3.3, 4.6, r) * (2.6 + (r - 3.7) * .55 + .22 * pleat); red = A(.50, .018, .022)
    q = np.hypot(X * 1.0, Y) / (4.28 * (1 + .02 * np.sin(4 * th + d.u(0, 6)))); cake = np.where(q < 1, 2.75 + 1.75 * np.clip(1 - q ** 2.2, 0, 1) ** .62, 0); a = d.u(-.5, .5)
    line = np.abs((X * math.sin(a) + Y * math.cos(a)) + .32 * d.noise(3.5, .8)); crack = (1 - step(.10, .55, line)) * step(3.1, 1.6, r); cake = cake - .42 * crack + (q < .99) * (.03 * d.noise(.6, .08, .6) + .05 * d.noise(3, .9))
    heat = .30 + .44 * step(.35, .97, q) - .34 * crack + .10 * d.noise(2.5, .5); ck = bread(heat, d) * A(1.05, 1.0, .82); ck = mix(ck, np.broadcast_to(A(.90, .66, .27), (N, N, 3)), crack * .85); inside = cake > paper
    col = np.where(inside[..., None], ck, np.broadcast_to(red, (N, N, 3)) * (.72 + .5 * pleat[..., None])); return np.maximum(cake, paper), col, np.where(inside, .6, .5)

def roll(d, L, W, high, tip):
    t = X / L; w = W * np.clip(1 - np.abs(t) ** tip, 0, 1) ** .72; q = np.abs(Y) / np.maximum(w, .02); return t, w, q, np.where((np.abs(t) < 1) & (q < 1), high * np.clip(1 - np.abs(t) ** tip, 0, 1) ** .55 * np.sqrt(np.clip(1 - q ** 2.2, 0, 1)), 0)

def bolillo(d, filled=False):
    Yb = Y + .12 * np.sin(X * .7 + d.u(0, 6)); t, w, q, z = roll(d, 6.15, 3.05, 3.25, 2.1); m = z > .01; nub = np.where((np.abs(X) > 5.0) & (np.hypot(np.abs(X) - 5.7, Y * 1.1) < .62), .9 * np.sqrt(np.clip(1 - (np.hypot(np.abs(X) - 5.7, Y * 1.1) / .62) ** 2, 0, 1)), 0); z = np.maximum(z, nub); m = z > .01
    u = Yb - .28 * np.sin(X * .55) - .15; op = .62 * np.clip(1 - (X / 4.7) ** 2, 0, 1) ** .7; cut = step(1.25, .55, np.abs(u) / np.maximum(op, .02)) * (np.abs(X) < 4.75); lip = np.exp(-((u - op * 1.35) / .20) ** 2) * (np.abs(X) < 4.6)
    z = z - .62 * cut + .30 * lip * m + m * (.02 * d.noise(1.6, .25) + .03 * d.noise(5, 1.6)); heat = .48 + .17 * step(-.4, 1, 1 - q) + .10 * d.noise(3, .6) + .28 * lip - .10 * step(.6, 1, q) + .22 * step(4.6, 6, np.abs(X)); col = bread(heat, d)
    raw = mix(np.broadcast_to(A(.88, .72, .46), (N, N, 3)), np.broadcast_to(A(.72, .46, .20), (N, N, 3)), step(-.5, 1.4, d.noise(.9, .15, .7))); rough = np.where(cut > .5, .8, .33)
    if filled:
        flow = step(1.9, .9, np.abs(u) / np.maximum(op, .02) + .28 * d.noise(1.6, .3)) * (np.abs(X) < 5.0); z = z + .42 * soft(flow.astype(np.float32), .12) * (1 + .18 * d.noise(1.0, .2)); ch = mix(np.broadcast_to(A(.90, .52, .10), (N, N, 3)), np.broadcast_to(A(.52, .18, .025), (N, N, 3)), step(-.1, 1.5, d.noise(1.4, .25))); col = mix(col, ch, flow); rough = np.where(flow > .5, .30, rough)
        for i in range(5):
            cx, cy = -3.5 + 1.75 * i + d.u(-.25, .25), .15 + d.u(-.3, .3); e = np.hypot(X - cx, (Y - cy) * 1.12); g = np.exp(-((e - .46) / .15) ** 2); f = (e < .5); z = z + .20 * g + .06 * f; col = mix(col, np.broadcast_to(A(.12, .24, .025), (N, N, 3)), np.clip(g * 1.4, 0, 1)); col = mix(col, np.broadcast_to(A(.50, .55, .16), (N, N, 3)), step(.36, .22, e) * .85)
    else: col = mix(col, raw, cut); z = z + cut * .035 * d.noise(.5, .08, .6)
    flour = step(.7, 1.7, d.noise(.5, .06, .4) + .5 * d.noise(4, 1.2)) * m * (0 if filled else 1) * (1 - cut); return np.where(m, z, 0), mix(col, np.broadcast_to(A(.92, .88, .80), (N, N, 3)), flour * .42), rough

def telera(d):
    q = (np.abs(X / 6.0) ** 2.5 + np.abs(Y / 4.15) ** 2.5) ** (1 / 2.5) * (1 + .010 * d.noise(6, 2)); z = np.where(q < 1, 2.35 * np.clip(1 - q ** 2.8, 0, 1) ** .55, 0); g = sum(np.exp(-((Y - a - .10 * np.sin(X * .6 + a)) / .30) ** 2) for a in (-1.32, 1.32)) * step(1.02, .8, np.abs(X / 6.0)); z = z - .78 * g * (q < 1) + (q < 1) * (.02 * d.noise(1.6, .25) + .03 * d.noise(5, 1.5))
    heat = .34 + .20 * step(.95, .3, q) * (1 - g) + .12 * d.noise(3.4, .7) + .16 * step(.75, .97, q) - .30 * g; col = bread(heat, d); flour = step(.1, 1.5, d.noise(.5, .06, .4) + .45 * d.noise(4, 1.2) + .5 * g) * (q < .98); return z, mix(col, np.broadcast_to(A(.92, .87, .77), (N, N, 3)), flour * .52), np.full_like(z, .62)

def slab_mask(w, h, r): dx, dy = np.abs(X) - w + r, np.abs(Y) - h + r; return r - (np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0))

def tresleches(d):
    s = slab_mask(5.0, 3.7, .35); m = s > 0; z = np.where(m, 4.4 * (1 - np.exp(-np.clip(s, 0, 9) / .10)) + 0, 0); swirl = .10 * np.sin(Y * 3.6 + .9 * np.sin(X * .9 + d.u(0, 6)) + .5 * d.noise(4, 1.2)); z = z + m * (swirl * step(.1, .6, s) + .012 * d.noise(.8, .1, .6)); col = np.broadcast_to(A(.90, .86, .78), (N, N, 3)).copy()
    dust = step(.4, 1.8, d.noise(.22, .06, .1) + .55 * d.noise(3.5, 1)) * m; col = mix(col, np.broadcast_to(A(.42, .20, .09), (N, N, 3)), dust * .62); e = np.hypot(X - .1, Y); th = np.arctan2(Y, X - .1); ros = np.where(e < 1.65, .85 * np.clip(1 - (e / 1.65) ** 2, 0, 1) ** .5 * (1 + .16 * np.cos(9 * th + e * 3.4)), 0)
    z = z + ros * m; col = np.where((ros > .02)[..., None], A(.93, .90, .84), col); b = np.hypot(X - .1, Y) / .82; berry = np.where(b < 1, 1.25 * np.sqrt(np.clip(1 - b ** 2, 0, 1)), 0); z = z + berry; seeds = step(1.5, 1.8, d.noise(.30, .14, 0)) ; col = np.where((b < .98)[..., None], mix(np.broadcast_to(A(.62, .020, .022), (N, N, 3)), np.broadcast_to(A(.90, .60, .25), (N, N, 3)), seeds * .8), col)
    side = step(.16, .02, s); return z, mix(col, np.broadcast_to(A(.86, .64, .34), (N, N, 3)), side * .8 * m), np.where(b < 1, .22, .5)

def flan(d):
    # a slice of a round one, in its caramel
    cx, cy = -5.0, 0; vx, vy = X - cx, Y - cy; r = np.hypot(vx, vy); th = np.arctan2(vy, vx); s = np.minimum(np.minimum(9.9 - r, (math.radians(24) - np.abs(th)) * r), r - .1); s = s + .18 * (1 - np.exp(-np.clip(s, 0, 9) / .3)) * 0; m = step(-.02, .16, s); pud = step(.10, .5, .9 + soft((s > -.55).astype(np.float32), .35) * 1.2 - .95 + .05 * d.noise(4, 1.5) - .25)
    z = np.where(s > 0, 3.4 * (1 - np.exp(-np.clip(s, 0, 9) / .12)), 0); puddle = .16 * step(.2, .7, soft((s > -.62).astype(np.float32), .30)); z = np.maximum(z, puddle); top = step(.16, .45, s); amber = mix(np.broadcast_to(A(.60, .215, .025), (N, N, 3)), np.broadcast_to(A(.27, .066, .010), (N, N, 3)), step(5.5, 9.8, r) * .85 + .15 * step(0, 1, d.noise(4, 1.2)))
    col = np.where((s > 0)[..., None], mix(np.broadcast_to(A(.90, .66, .27), (N, N, 3)), amber, top), A(.30, .085, .012)); z = z + (s > .3) * .015 * d.noise(3, .8); return np.where(z > .03, z, 0), col, np.full_like(z, .07)

def cup(d, thick):
    ox = -.75; vx = X - ox; r = np.hypot(vx, Y); clay = A(.42, .125, .045); wall = 4.55; z = np.zeros_like(X); inn = 4.02; body = np.where(r < wall + .35, 0, 0); rim = np.exp(-(((r - (wall + inn) / 2) / .30) ** 2) ** 1.4); z = np.where(r < wall, 6.4, 0); z = np.where((r >= wall) & (r < 4.95), 6.4 * np.sqrt(np.clip(1 - ((r - wall) / .40) ** 2, 0, 1)), z)
    level = 5.35; drink = r < inn; z = np.where(drink, level, z); lip = (r >= inn) & (r < wall + .15); z = np.where(lip, 6.4 + .22 * np.sqrt(np.clip(1 - ((r - (inn + wall + .15) / 2) / .36) ** 2, 0, 1)), z)
    h = np.hypot((X - 4.35) / 1.75, Y / 1.75); hw = np.abs(np.hypot((X - 4.15), Y) - 1.45); ear = np.where((hw < .42) & (X > 3.6), 4.6 + .42 * np.sqrt(np.clip(1 - (hw / .42) ** 2, 0, 1)), 0); z = np.maximum(z, ear); col = np.broadcast_to(clay, (N, N, 3)) * (1 + .07 * d.noise(2, .2)[..., None]); band = (r > 4.62) & (r < 4.80); rough = np.full_like(z, .28)
    if thick: froth = step(-.4, 1.6, soft(d.noise(3.4, .9), .12) + 1.3 * step(2.0, 4, r)); liq = mix(np.broadcast_to(A(.235, .105, .052), (N, N, 3)), np.broadcast_to(A(.46, .27, .16), (N, N, 3)), froth * .8); bub = step(1.9, 2.3, d.noise(.4, .16, 0)) * froth; z = np.where(drink, z + .020 * d.noise(3, .9) + .04 * bub, z)
    else: liq = np.broadcast_to(A(.030, .011, .005), (N, N, 3)) * 1.0; ringc = step(3.55, 4.0, r); liq = mix(liq, np.broadcast_to(A(.17, .065, .022), (N, N, 3)), ringc * .8)
    col = np.where(drink[..., None], liq, col); rough = np.where(drink, .30 if thick else .035, rough); a = d.u(.3, .9); u, v = vx * math.cos(a) + Y * math.sin(a), -vx * math.sin(a) + Y * math.cos(a); stick = (np.abs(v - .8) < .36) & (u > -2.4) & (u < 2.9) & drink
    curl = np.abs(np.abs(v - .8) - .17); z = np.where(stick, level + .34 - .9 * curl + .02 * np.sin(u * 9 + 4 * v), z); col = np.where(stick[..., None], np.where((curl < .06)[..., None], A(.30, .11, .04), A(.36, .145, .055)), col); rough = np.where(stick, .7, rough); return z, col, rough

VAN, CHO, FRE = A(.95, .84, .62), A(.165, .064, .030), A(.90, .30, .36)
PIECES = [('concha-vainilla', lambda d: concha(d, VAN, 1)), ('concha-chocolate', lambda d: concha(d, CHO, 1)), ('concha-fresa', lambda d: concha(d, FRE, 1)), ('oreja', oreja), ('cuernito', cuernito), ('puerquito', puerquito), ('ojo-de-buey', ojo), ('bolillo', bolillo), ('telera', telera), ('empanada-calabaza', empanada), ('polvoron', polvoron), ('mantecada', mantecada), ('bolillo-jalapeno', lambda d: bolillo(d, True)), ('tres-leches-slice', tresleches), ('flan-slice', flan), ('cafe-de-olla', lambda d: cup(d, False)), ('champurrado', lambda d: cup(d, True))]

# ---------- into Blender ----------
def surface(z, col, rough):
    z = np.where(np.isfinite(z), z, 0).astype(np.float32); on = z > .02; big = on.copy(); big[1:] |= on[:-1]; big[:-1] |= on[1:]; big[:, 1:] |= on[:, :-1]; big[:, :-1] |= on[:, 1:]
    idx = np.full((N, N), -1, np.int64); idx[big] = np.arange(big.sum()); co = np.stack([X[big], Y[big], np.where(on, z, 0)[big]], -1); q = big[:-1, :-1] & big[1:, :-1] & big[:-1, 1:] & big[1:, 1:]; f = np.stack([idx[:-1, :-1][q], idx[:-1, 1:][q], idx[1:, 1:][q], idx[1:, :-1][q]], -1)
    me = bpy.data.meshes.new('piece'); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    a = me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(co), 4), np.float32); c[:, :3] = np.clip(col, 0, 1)[big]; c[:, 3] = np.broadcast_to(rough, (N, N))[big]; a.data.foreach_set('color', c.ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update()
    ob = bpy.data.objects.new('piece', me); bpy.context.scene.collection.objects.link(ob); return ob

def dough(crumb=.10):
    m = bpy.data.materials.new('dough'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; p = t.nodes.new('ShaderNodeVertexColor'); p.layer_name = 'paint'; t.links.new(p.outputs['Color'], b.inputs['Base Color']); t.links.new(p.outputs['Alpha'], b.inputs['Roughness'])
    b.inputs['Subsurface Weight'].default_value = crumb; b.inputs['Subsurface Radius'].default_value = (1, .45, .2); b.inputs['Subsurface Scale'].default_value = .22; b.inputs['Specular IOR Level'].default_value = .42; return m

if __name__ == '__main__':
    name, v, out, px, samples = sys.argv[1], int(sys.argv[2]), sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); threads = int(sys.argv[6]) if len(sys.argv) > 6 else 2
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; i = [n for n, _ in PIECES].index(name); z, col, rough = PIECES[i][1](Dice(1000 * i + v)); ob = surface(z, col, rough); ob.data.materials.append(dough(.0 if name.startswith(('cafe', 'champ')) else .10)); ob.rotation_euler.z = 0 if name.startswith(('concha', 'cafe', 'champ', 'flan')) else float(np.random.default_rng(77 + 10 * i + v).uniform(-.10, .10))
    bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.context.object; g.is_shadow_catcher = True
    sun = bpy.data.lights.new('window', 'AREA'); sun.energy = 7600; sun.size = 17; sun.color = (1, .955, .89); o = bpy.data.objects.new('window', sun); s.collection.objects.link(o); o.location = (-30, 27, 25); o.rotation_euler = (o.location * -1).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .93, .90, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .30
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = SPAN; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = (0, 0, 60); s.camera = o
    r = s.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = r.resolution_y = px; r.threads_mode = 'FIXED'; r.threads = threads; k = s.cycles; k.device = 'CPU'; k.samples = samples; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.max_bounces = 6
    s.view_settings.exposure = .38; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out)
