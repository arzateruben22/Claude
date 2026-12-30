# The OC Hypercar as a mystery (src/ui/menu/art/mystery.webp): a private showing. A black hall with mirrors stood round it, one long light over a
# black car on a turntable, the floor polished like glass, its lamps lit; what the light finds is the outline and no more.
#   node tools/mystery-mirrors.cjs <built game page> <folder>; python3 tools/mystery-reveal.py <folder> [out.webp]
# (owner, 2026-12-29: "an exotic premium luxury exotic car showcasing type of mystery reveal"; "a different background than lines. Let's do mirrors
# surrounding it"; "Make the mirrors work scientifically too matching the mirror reflections": what each mirror shows is the car, the ring and the
# light carried across that mirror's plane and seen by the same camera, and a second mirror's view inside it.)
import sys, json, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
W, H = 1280, 720; DIR = sys.argv[1]; SC = json.load(open(DIR + '/scene.json')); VP = np.array(SC['cam']).reshape(4, 4).T
F = lambda i: np.asarray(i).astype(float) / 255; I = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
B = lambda a, r: F(I(a).filter(ImageFilter.GaussianBlur(r)))
def load(name):
    q = np.asarray(Image.open(f'{DIR}/{name}.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float) / 255; m = q[..., 1]; b = q[..., 2]
    return q[..., 0], m, np.clip((b - 0.62) / 0.3, 0, 1) * m, np.clip(1 - np.abs(b - 0.5) / 0.17, 0, 1) * (m > 0.9)
fr, m, lamp, nose = load('car')
Y, X = np.mgrid[0:H, 0:W].astype(float); foot = np.where(m.max(1) > 0.5)[0].max(); mx = (np.where(m.max(0) > 0.5)[0].min() + np.where(m.max(0) > 0.5)[0].max()) / 2
def draw(f, k=2):
    i = Image.new('L', (W * k, H * k)); f(ImageDraw.Draw(i), k); return F(i.resize((W, H), Image.LANCZOS))
rng = np.random.default_rng(4)
def noise(sx, sy):
    t = np.zeros((H, W)); amp = 1; tot = 0
    for o in range(4): t += amp * F(I(rng.random((int(sy * 2 ** o) + 2, int(sx * 2 ** o) + 2))).resize((W, H), Image.BICUBIC)); tot += amp; amp *= 0.5
    return t / tot
col = lambda *c: np.array(c, float) / 255
WHITE, GOLD, RED = col(236, 242, 255), col(255, 206, 140), col(255, 36, 62); img = np.zeros((H, W, 3)) + col(4, 4, 6)
# --- where things stand, in metres round the car (y up), and where the camera sees them
MIR = SC['mirrors']; TALL = SC['tall']; E = np.array(SC['eye']); view = -E[[0, 2]] / np.hypot(E[0], E[2]); right = np.array([-view[1], view[0]])
def flip(i):
    a, b = np.array(MIR[i]['a']), np.array(MIR[i]['b']); d = b - a; n = np.array([-d[1], d[0]]) / np.hypot(*d); k = n @ a; M = np.eye(4); M[0, 0] = 1 - 2 * n[0] ** 2; M[2, 2] = 1 - 2 * n[1] ** 2; M[0, 2] = M[2, 0] = -2 * n[0] * n[1]; M[0, 3] = 2 * k * n[0]; M[2, 3] = 2 * k * n[1]; return M
def screen(pts, M=np.eye(4)):          # clipped where it passes behind the eye
    q = [VP @ M @ np.array([*p, 1.0]) for p in pts]; o = []
    for i in range(len(q)):
        a, b = q[i], q[(i + 1) % len(q)]
        if a[3] > 0.05: o.append(a)
        if (a[3] > 0.05) != (b[3] > 0.05): t = (0.05 - a[3]) / (b[3] - a[3]); o.append(a + (b - a) * t)
    return [((v[0] / v[3] * 0.5 + 0.5) * W, (0.5 - v[1] / v[3] * 0.5) * H) for v in o]
wall = lambda i: [(MIR[i]['a'][0], 0, MIR[i]['a'][1]), (MIR[i]['b'][0], 0, MIR[i]['b'][1]), (MIR[i]['b'][0], TALL, MIR[i]['b'][1]), (MIR[i]['a'][0], TALL, MIR[i]['a'][1])]
fillp = lambda P: draw(lambda d, k: d.polygon([(x * k, y * k) for x, y in P], fill=255)) if len(P) > 2 else np.zeros((H, W))
linep = lambda P, w: draw(lambda d, k: d.line([(x * k, y * k) for x, y in P + P[:1]], fill=255, width=max(2, int(w * k)), joint='curve')) if len(P) > 2 else np.zeros((H, W))
RING = 2.62; ringp = [(RING * np.cos(t), 0.0, RING * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 121)[:-1]]
flat = lambda u, v, y: (right[0] * u + view[0] * v, y, right[1] * u + view[1] * v); LIGHT = [flat(-2.3, -0.5, 2.92), flat(2.3, -0.5, 2.92), flat(2.3, 0.9, 2.92), flat(-2.3, 0.9, 2.92)]
def outline(m): return np.clip(m - F(I(m).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))), 0, 1)
def seen(name, M, soft):               # the room as a mirror shows it: the ring, the light over the car, the car's lit outline and its lamps
    f2, m2, rear, front = load(name); r2 = linep(screen(ringp, M), 2.2); l2 = linep(screen(LIGHT, M), 3); up = Y[np.argmax(m2 > 0.5, 0), X.astype(int)]; tall = max(20, np.ptp(np.where(m2.max(1) > 0.5)[0]) if (m2 > 0.5).any() else 20)
    hi = np.clip(1.25 - (Y - up) / (0.6 * tall), 0.12, 1); q = GOLD * (r2 * 0.75 + B(r2, 4) * 0.6)[..., None] + WHITE * (l2 * 1.1 + B(l2, 6) * 0.7)[..., None]
    q = q * (1 - m2[..., None]) + WHITE * ((outline(m2) * 1.5 + np.clip(f2, 0, 1) ** 1.6 * m2 * 0.75) * hi)[..., None] + RED * (rear * 1.5 + B(rear, 6) * 1.3)[..., None] + WHITE * (front * 1.5 + B(front, 5) * 1.5 + B(front, 18) * 1.2)[..., None]
    return np.stack([B(np.clip(q[..., c], 0, 1), soft) for c in range(3)], -1), m2
tint = col(168, 188, 226); order = sorted(range(len(MIR)), key=lambda i: -np.hypot(*(np.add(MIR[i]['a'], MIR[i]['b']) / 2 - E[[0, 2]])))
hall = max(y for i in order[:3] for x, y in screen(wall(i)))
for i in order:
    P = screen(wall(i)); pane = fillp(P); S1 = flip(i); q, body = seen(f'm{i}', S1, 0.6); deep = np.zeros((H, W, 3))
    for j in range(len(MIR)):
        if j == i: continue
        inner = fillp(screen(wall(j), S1))
        if (inner * pane).max() < 0.5: continue
        q2, b2 = seen(f'm{i}-{j}', S1 @ flip(j), 0.8); edge2 = linep(screen(wall(j), S1), 1.2); deep = deep * (1 - inner[..., None]) + (q2 * 0.55 + tint * 0.05 * (1 - b2)[..., None]) * inner[..., None] + WHITE * (edge2 * 0.22)[..., None]
    q = q + deep * (1 - body[..., None]); y0, y1 = min(y for x, y in P), max(y for x, y in P); v = np.clip((Y - y0) / (y1 - y0), 0, 1); xs = [x for x, y in P]; h2 = np.clip((X - min(xs)) / max(1, max(xs) - min(xs)), 0, 1)
    glass = 0.035 + 0.10 * np.exp(-(v / 0.4) ** 2) + 0.035 * np.clip(1 - np.abs(h2 - 0.62 + 0.5 * v) / 0.14, 0, 1)
    rimg = linep(P, 1.8); img = img * (1 - pane[..., None]) + (q * 0.8 + tint * (glass * (1 - body))[..., None]) * pane[..., None] + WHITE * ((rimg * 0.6 + B(rimg, 5) * 0.22) * (0.35 + 0.65 * (1 - v)))[..., None]
# the light over the car, seen from under it, and the floor's ring
bar = linep(screen(LIGHT), 6); img += WHITE * (bar * 1.7 + B(bar, 9) * 1.0 + B(bar, 40) * 0.8 + fillp(screen(LIGHT)) * 0.05)[..., None]
TOP = max(y for x, y in screen(LIGHT)); mx = np.mean([x for x, y in screen(LIGHT)])
# the light coming down through the haze, in a soft wide wedge and two tighter beams
def cone(x, half0, half1, y0): s = np.clip((Y - y0) / (foot - y0), 0, 1); q = half0 + (half1 - half0) * s; return np.exp(-((X - x) / q) ** 4) * (Y > y0) * (1 - 0.72 * s)
haze = 0.55 + 0.9 * noise(5, 3); img += WHITE * ((cone(mx, 300, 520, TOP) * 0.11 + cone(mx - 250, 14, 130, TOP) * 0.10 + cone(mx + 250, 14, 130, TOP) * 0.10) * haze)[..., None]
# the turntable: a black disc, one thin line of champagne light round it
disc = fillp(screen(ringp)); ring = linep(screen(ringp), 3.4); front = np.clip((Y - foot) / (0.12 * H) + 0.8, 0.3, 1); ty = np.mean([y for x, y in screen(ringp)])
img = img * (1 - 0.35 * disc[..., None]) + WHITE * (disc * np.exp(-((X - mx) / (0.3 * W)) ** 2 - ((Y - ty) / (0.12 * H)) ** 2) * 0.11)[..., None]
img += GOLD * ((ring * 1.5 + B(ring, 6) * 1.3 + B(ring, 26) * 1.1) * front)[..., None]
# the car: black, the long light laid along every edge that faces up, a colder thread down the sides
thin = np.clip(m - F(I(m).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))), 0, 1); edge = np.clip(fr, 0, 1) ** 1.7 * m
crown = Y[np.argmax(m > 0.5, 0), X.astype(int)]; high = np.clip(1.2 - (Y - crown) / (0.30 * H), 0.07, 1); centre = 0.45 + 0.55 * np.exp(-((X - mx) / (0.3 * W)) ** 2)
car = np.zeros((H, W, 3)) + col(2, 2, 3) + WHITE * ((edge * 0.62 + thin * 1.35) * high * centre)[..., None]
img = img * (1 - m[..., None]) + car * m[..., None]
streak = B(F(I(lamp).resize((W // 12, H)).filter(ImageFilter.GaussianBlur(2)).resize((W, H), Image.BICUBIC)), 1)
img += (RED * (B(lamp, 6) * 1.5 + B(lamp, 24) * 1.3 + streak * 0.3)[..., None] + (RED * 0.4 + 0.6) * (lamp * 1.6)[..., None])
# the floor: polished black, the car upside down in it (carried across the floor's own plane)
_, mf, rf, nf = load('floor'); ff = load('floor')[0]; off = 1 - m[..., None]; deepf = np.clip(1 - (Y - foot + 0.10 * H) / (0.34 * H), 0.1, 1)
low2 = WHITE * (outline(mf) * 0.9 + ff ** 1.8 * mf * 0.4)[..., None] + RED * (rf * 1.3 + B(rf, 10) * 1.2)[..., None]; low2 = np.stack([B(np.clip(low2[..., c], 0, 1), 3) for c in range(3)], -1)
img = img * (1 - 0.35 * (B(mf, 3) * off[..., 0])[..., None]) + low2 * (0.42 * deepf)[..., None] * off
# a low drift of smoke round the wheels
low = np.clip((noise(6, 6) - 0.4) * 3, 0, 1) * np.exp(-((Y - foot + 6) / (0.055 * H)) ** 2) * np.exp(-((X - mx) / (0.46 * W)) ** 4); img += (WHITE * 0.75 + RED * 0.25) * (low * 0.20)[..., None]
img = 1 - np.exp(-img * 1.9); img *= (1 - 0.6 * np.clip(np.hypot((X - W / 2) / (W * 0.6), (Y - H * 0.52) / (H * 0.75)) - 0.55, 0, 1))[..., None]
img += (rng.random((H, W, 1)) - 0.5) * 0.008
I(img).resize((960, 540), Image.LANCZOS).save(sys.argv[2] if len(sys.argv) > 2 else 'src/ui/menu/art/mystery.webp', quality=88, method=6)
print('tires', [tuple(round(c * 0.75) for c in screen([p])[0]) for p in ((-1.0, 0, 1.4), (-1.0, 0, -1.4), (1.0, 0, 1.4))], 'ring', [tuple(round(c * 0.75) for c in screen([flat(RING * np.cos(t), RING * np.sin(t), 0)])[0]) for t in np.linspace(-np.pi, 0, 7)])
