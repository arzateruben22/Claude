"""Back by One: what is on your face in each of the seven steps, close up and seen from straight above.
   python products.py tile <name> <out folder> <pixels per unit> <samples> [threads]     <name>-flat.npy (its color under an even sky) and <name>-lean.npy (which way it faces)
   One unit is the radius of the clock. A tile stands with the pin at the bottom middle and the rim at the top, and is as wide as the
   widest slice the step ever fills. dial.js lays the tiles into the clock and lights them there, so that they can turn under a light that does not.
   finish.py puts the tiles together. steps.py uses the same surfaces for the list of steps."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools')); sys.path.insert(1, os.path.join(HERE, '..', '..', 'paint-code', 'tools'))
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, gaussian_laplace, binary_dilation
from scipy.spatial import cKDTree
WIDE = {'wash': .60, 'steam': 1.04, 'extract': 1.76, 'peel': 1.04, 'mask': 1.04, 'massage': 1.76, 'spf': .60}
PAD = .05
def field(wide, step, tall=1.):
    x = np.arange(-wide / 2 - PAD, wide / 2 + PAD, step); y = np.arange(-PAD, tall + PAD, step); return np.meshgrid(x, y)
def fbm(X, Y, scale, seed, octaves=5, rough=.55):
    """Soft noise of about unit size, by adding up random bumps on ever finer grids."""
    r = np.random.default_rng(seed); out = np.zeros_like(X); a = 1.; t = 0.
    for o in range(octaves):
        k = 2 ** o / scale; g = r.normal(size=(64, 64)); out += a * map_coordinates(g, [Y * k + 7.3 * o, X * k + 3.1 * o], order=3, mode='grid-wrap'); t += a * a; a *= rough
    return out / math.sqrt(t)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def scatter(seed, n, X, Y, tight=.92):
    """Points that keep their distance, as bubbles do."""
    lo, hi = np.array([X.min(), Y.min()]), np.array([X.max(), Y.max()]); r = np.random.default_rng(seed); p = r.uniform(lo, hi, (n, 2)); want = tight * math.sqrt(np.prod(hi - lo) / n)
    for _ in range(14):
        d, i = cKDTree(p).query(p, k=7); v = p[:, None] - p[i[:, 1:]]; push = np.clip(want - d[:, 1:], 0, None)[..., None] * v / np.maximum(d[:, 1:, None], 1e-6); p = np.clip(p + push.sum(1) * .35, lo, hi)
    return p

# ---------------------------------------------------------------- the surfaces: how high each one stands
def wash(X, Y):
    """Foam: soft heaps of it, made of small bubbles, some large."""
    area = np.ptp(X) * np.ptp(Y); Z = .050 * fbm(X, Y, .30, 1, 2, .45)
    for per, high, s in ((210, .038, 1), (1300, .0175, 2), (5200, .0080, 3)):
        n = int(per * area); p = scatter(s, n, X, Y); size = math.sqrt(area / n) * .62; d = cKDTree(p).query(np.stack([X.ravel(), Y.ravel()], 1))[0].reshape(X.shape); z = np.sqrt(np.clip(1 - (d / size) ** 2, 0, 1)); Z = Z + high * z * (np.clip(.65 + .5 * fbm(X, Y, .16, 20 + s, 2), .15, 1) if s > 1 else np.clip(.30 + .8 * fbm(X, Y, .22, 9, 2), 0, 1))
    return Z
def drops(X, Y, n, seed, size, squash, crowd=1.08):
    """Water that has settled in drops. Gives back how high it stands and how far out in its drop every point lies (1 is the edge)."""
    r = np.random.default_rng(seed); Z = np.zeros_like(X); E = np.full_like(X, 9.); taken = np.zeros((0, 3)); st = X[0, 1] - X[0, 0]; x0, y0 = X[0, 0], Y[0, 0]
    for s in sorted(size(r, n), reverse=True):
        for _ in range(14):
            x, y = r.uniform(X.min(), X.max()), r.uniform(Y.min(), Y.max())
            if not len(taken) or (((taken[:, 0] - x) ** 2 + (taken[:, 1] - y) ** 2) > ((taken[:, 2] + s) * crowd) ** 2).all(): break
        else: continue
        taken = np.vstack([taken, (x, y, s)]); k = int(s * 1.3 / st) + 2; i, j = int((x - x0) / st), int((y - y0) / st); a, b, c, d = max(0, j - k), min(X.shape[0], j + k), max(0, i - k), min(X.shape[1], i + k)
        if b <= a or d <= c: continue
        u, v = X[a:b, c:d] - x, Y[a:b, c:d] - y; t = np.arctan2(v, u); w = 1 + .07 * np.sin(2 * t + r.uniform(0, 6)) + .04 * np.sin(3 * t + r.uniform(0, 6)); e = np.hypot(u, v) / (s * w); z = s * squash * np.sqrt(np.clip(1 - e * e, 0, 1)); more = z > Z[a:b, c:d]; Z[a:b, c:d] = np.where(more, z, Z[a:b, c:d]); E[a:b, c:d] = np.where(more, e, E[a:b, c:d])
    return Z, E
def steam(X, Y):
    """A glass that has steamed up: large drops, each with a clear ring round it, and a mist of small ones between."""
    area = np.ptp(X) * np.ptp(Y); big, eb = drops(X, Y, int(78 * area), 8, lambda r, n: np.clip(r.gamma(2.0, .0125, n), .010, .056), .46); mid, em = drops(X, Y, int(900 * area), 5, lambda r, n: np.clip(r.gamma(2.2, .0034, n), .0036, .012), .5, 1.); near = gaussian_filter((eb < 1.).astype(float), .010 / (X[0, 1] - X[0, 0])) > .12; mid = np.where(near, 0, mid); em = np.where(near, 9., em)
    return np.maximum(big, mid), np.minimum(eb, em), near
ROUNDS = ((-.66, .30, .30, .2), (.62, .88, .33, .7), (.68, .27, .29, 1.1), (-.58, .92, .32, .4), (.02, .13, .27, .9), (.0, .66, .335, .15))      # x, y, radius, turn
def extract(X, Y):
    """Cotton rounds, pressed in a pattern of dots."""
    Z = np.full_like(X, -.05); low = np.zeros_like(X); on = np.zeros(X.shape, bool)
    for i, (x, y, R, a) in enumerate(ROUNDS):
        d = np.hypot(X - x, Y - y); u, v = (X - x) * math.cos(a) - (Y - y) * math.sin(a), (X - x) * math.sin(a) + (Y - y) * math.cos(a); s = .058; k = np.round(v / (s * .866)); uu = u - (k % 2) * s / 2; du, dv = uu - np.round(uu / s) * s, v - k * s * .866; dent = np.exp(-(du * du + dv * dv) / (.0125 ** 2)); inside = d < R
        z = low + .034 * np.clip(1 - (d / R) ** 8, 0, 1) ** .5 - .020 * dent * np.clip((R - .035 - d) / .02, 0, 1) - .010 * np.exp(-((d - R + .030) / .007) ** 2) + .0030 * fbm(X, Y, .02, 30 + i, 4, .7); Z = np.where(inside, np.maximum(z, Z), Z); low = np.where(inside, np.maximum(low, z * .55), low); on |= inside
    return np.where(on, Z + .0011 * fbm(X, Y, .006, 77, 2, .7), 0), on
def mask(X, Y):
    """Clay, spread with a brush that went round with the hands: ridges along the stroke, a lip where one stroke lies over another."""
    r = np.random.default_rng(6); R = np.hypot(X, Y); A = np.arctan2(X, Y); q = R + .016 * fbm(X, Y, .5, 40, 2); Z = .020 + .006 * fbm(X, Y, .25, 2, 3); at = np.linspace(-.2, 1.3, 1500)
    def bristles(seed): g = np.random.default_rng(seed).normal(size=1500); return 1.1 * gaussian_filter(g, 16) * 16 ** .5 + .55 * gaussian_filter(g[::-1], 5) * 5 ** .5 + .22 * gaussian_filter(np.roll(g, 77), 2) * 2 ** .5
    for k, (mid, half, a0, a1) in enumerate(((.10, .13, -2, 2), (.98, .15, -2, .22), (.30, .14, -2, 2), (.55, .17, -.30, 2), (.80, .15, -2, 2), (1.02, .10, .05, 2), (.42, .12, -2, .12))):
        v = q - mid + .03 * fbm(A * .6, A * 0 + k, .4, 60 + k, 2); edge = .010 * fbm(X, Y, .05, 70 + k, 3); inside = step(half + .004, half - .012, np.abs(v) + edge) * step(a0 - .02, a0 + .02, A + edge * 2) * step(a1 + .02, a1 - .02, A + edge * 2); g = np.interp(q + .010 * fbm(X, Y, .30, 80 + k, 2), at, bristles(90 + k)); fade = np.clip(.75 + .35 * fbm(A * .5, R, .3, 100 + k, 2), .2, 1.3); lip = np.exp(-((np.abs(v) - half + .012) / .011) ** 2) + 1.1 * np.exp(-((A - a0 - .035) * R / .012) ** 2) * (a0 > -1) + 1.1 * np.exp(-((A - a1 + .035) * R / .012) ** 2) * (a1 < 1); Z = Z * (1 - inside) + np.maximum(Z * .45 + .026 + .0062 * g * fade + .012 * np.clip(lip, 0, 1.2) * np.clip(.7 + .5 * fbm(X, Y, .06, 110 + k, 3), .2, 1.4), Z * .7) * inside
    return Z + .0010 * fbm(X, Y, .012, 5, 3, .7)
def spf(X, Y):
    """Sunscreen: white, in one long fold after another, the way it leaves the tube."""
    q = X * .34 + Y * .94 + .060 * np.sin(X * 4.4 + 1) + .045 * fbm(X, Y, .5, 7, 2); s = .165; k = np.floor(q / s); f = q / s - k; run = X * .94 - Y * .34; high = .086 + .020 * np.sin(k * 2.3 + 1) + .018 * fbm(run, k * 3.1, .35, 13, 2); Z = high * np.clip(np.sin(math.pi * np.clip(f, 0, 1) ** .60), 0, 1) ** .72 + .010 * fbm(X, Y, .20, 3, 2) + .0028 * np.sin(q / s * 2 * math.pi * 5 + 1.6 * fbm(X, Y, .3, 4, 2)) * np.clip(np.sin(math.pi * f), 0, 1); return gaussian_filter(Z, .0068 / (X[0, 1] - X[0, 0]))
def peel(X, Y):
    """Fruit acid: a pink jelly, spread with a brush, with air in it."""
    q = (X * .45 + Y * .9) / .20 + .55 * fbm(X, Y, .55, 8, 2); f = q - np.floor(q); return np.maximum(.040 + .016 * fbm(X, Y, .34, 5, 2, .42) + .036 * np.sin(math.pi * f ** .7) ** 2, .014)
def massage(X, Y):
    """Oil: a golden pool that has run together from drops."""
    Z = np.maximum(.020, .046 + .020 * fbm(X, Y, .40, 21, 2, .4)); area = np.ptp(X) * np.ptp(Y); d = drops(X, Y, int(26 * area), 5, lambda r, n: np.clip(r.gamma(2.2, .021, n), .018, .105), .42)[0]; st = X[0, 1] - X[0, 0]; return Z + .7 * gaussian_filter(d, .004 / st)
def bubbles(X, Y, Z, seed, n, a, b):
    """Air in something clear: a dark ring, a bright middle. As a factor on the color, and what it adds to the slope."""
    r = np.random.default_rng(seed); st = X[0, 1] - X[0, 0]; F = np.ones_like(X); B = np.zeros_like(X)
    for _ in range(n):
        x, y, s = r.uniform(X.min(), X.max()), r.uniform(Y.min(), Y.max()), float(np.clip(r.gamma(1.5, a), a * .6, b)); k = int(s * 1.4 / st) + 2; i, j = int((x - X[0, 0]) / st), int((y - Y[0, 0]) / st); u = slice(max(0, j - k), min(X.shape[0], j + k)), slice(max(0, i - k), min(X.shape[1], i + k))
        if Z[min(j, X.shape[0] - 1), min(i, X.shape[1] - 1)] < 2 * s: continue
        e = np.hypot(X[u] - x, Y[u] - y) / s; F[u] *= 1 - .55 * np.exp(-((e - .86) / .13) ** 2) + .30 * np.exp(-(e / .45) ** 2); B[u] = np.maximum(B[u], .55 * s * np.sqrt(np.clip(1 - e * e, 0, 1)))
    return F, B

# ---------------------------------------------------------------- color under an even sky
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)])
APRICOT = lin('#FFAE73')
def clear(X, Z, ground, takes, focus):
    """Something you can see through: the ground, colored by how much of it the light has to pass (takes: red, green, blue, per unit of depth),
    brighter where the surface bends it together."""
    st = X[0, 1] - X[0, 0]; bend = -gaussian_laplace(Z, .010 / st) / st ** 2; bend = bend / (np.abs(bend).std() + 1e-9); return ground * np.exp(-np.outer(Z.ravel(), takes).reshape(*Z.shape, 3)) * (1 + focus * np.tanh(bend * .5))[..., None]
def solid(name, X, Y, Z, spp, threads, on=None):
    """The ones you can't see through: rendered, for the light that goes round in them."""
    from trade import bpy, grid, principled, hexa, mix, noise, world_pos, bump, mesh, cycles
    sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    if name == 'wash': m = principled('foam', (.93, .935, .945, 1), .34, Subsurface_Weight=.55, Subsurface_Scale=.012, Subsurface_Radius=(1, 1, 1), Specular_IOR_Level=.4)[0]
    if name == 'spf': m = principled('cream', (.985, .98, .965, 1), .22, Subsurface_Weight=.6, Subsurface_Scale=.012, Subsurface_Radius=(1, .95, .85), Specular_IOR_Level=.5)[0]
    if name == 'mask': m, t, b = principled('clay', hexa('#A6BD88'), .8, Subsurface_Weight=.2, Subsurface_Scale=.008, Subsurface_Radius=(1, 1, .8), Specular_IOR_Level=.3); n = noise(t, world_pos(t), 5, 5, .65); t.links.new(mix(t, n.outputs['Fac'], hexa('#98B179'), hexa('#B4C897')), b.inputs['Base Color'])
    if name == 'extract': m = principled('cotton', hexa('#F6F1EA'), .95, Subsurface_Weight=.35, Subsurface_Scale=.01, Subsurface_Radius=(1, .8, .7), Specular_IOR_Level=.05)[0]; Z = np.where(on, Z, -.05); mesh('under', [(-2, -1, -.002), (2, -1, -.002), (2, 2, -.002), (-2, 2, -.002)], [(0, 1, 2, 3)], principled('under', (*APRICOT, 1), .7)[0])
    grid(name, X, Y, Z, m); h, w = X.shape; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.type = 'ORTHO'; st = X[0, 1] - X[0, 0]; c.ortho_scale = max(w, h) * st; o.location = ((X[0, 0] + X[0, -1]) / 2, (Y[0, 0] + Y[-1, 0]) / 2, 5); sc.render.resolution_x, sc.render.resolution_y = w, h
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); cycles(spp, 10); sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '16'; f = '/tmp/one-' + name + '.exr'; sc.render.filepath = f; bpy.ops.render.render(write_still=True)
    import OpenEXR
    ch = OpenEXR.File(f).channels(); os.remove(f); return np.asarray(ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[k].pixels for k in 'RGB'], -1), np.float32)[::-1, :, :3]
def tile(name, ppu, spp, threads):
    """Color and slope of one product, bottom row first, with its padding still on."""
    X, Y = field(WIDE[name], 1 / ppu); st = 1 / ppu
    if name == 'steam':
        Z, E, near = steam(X, Y); mist = .5 + .5 * np.tanh(.9 * fbm(X, Y, .30, 31, 3)); fine = fbm(X, Y, .0075, 33, 2, .7); C = lin('#CFE6E8') * (1 - mist)[..., None] + lin('#E9F4F3') * mist[..., None]; C = C * (1 + .045 * fine * ~near)[..., None]; wet = lin('#9CCBD3'); C = np.where(near[..., None], C * .90 + .10 * wet, C); inside = step(1.02, .92, E)[..., None]; body = wet * (.80 + .34 * np.clip(E, 0, 1) ** 2)[..., None]; C = C * (1 - inside) + body * inside; C = C * (1 - .34 * np.exp(-((E - .97) / .06) ** 2))[..., None]
    elif name == 'peel': Z = peel(X, Y); F, B = bubbles(X, Y, Z, 3, int(170 * np.ptp(X)), .0040, .017); C = clear(X, Z, lin('#FFF6F2'), np.array([1.4, 31., 19.]), .16) * F[..., None]; Z = Z + B * .5
    elif name == 'massage': Z = massage(X, Y); F, B = bubbles(X, Y, Z, 9, int(70 * np.ptp(X)), .0032, .011); C = clear(X, Z, lin('#FFF9E8'), np.array([.9, 11.5, 47.]), .20) * F[..., None]; Z = Z + B * .5
    elif name == 'extract': Z, on = extract(X, Y); C = solid(name, X, Y, Z, spp, threads, on); Z = np.where(on, Z, 0)
    else: Z = {'wash': wash, 'mask': mask, 'spf': spf}[name](X, Y); C = solid(name, X, Y, Z, spp, threads)
    soft = gaussian_filter(Z, .7); gy, gx = np.gradient(soft, st); n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); k = round(PAD * ppu); cut = slice(k, k + round(ppu)), slice(k, k + round(WIDE[name] * ppu)); return C[cut].astype(np.float32), n[..., :2][cut].astype(np.float32)
if __name__ == '__main__' and sys.argv[1] == 'tile':
    C, N = tile(sys.argv[2], float(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6]) if len(sys.argv) > 6 else 4); np.save(os.path.join(sys.argv[3], sys.argv[2] + '-flat.npy'), C); np.save(os.path.join(sys.argv[3], sys.argv[2] + '-lean.npy'), N); print('done', sys.argv[2], C.shape, 'mean', C.mean((0, 1)).round(3), 'lean', np.abs(N).max().round(2))
