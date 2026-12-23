"""What makes this coast this coast: the piers, King Harbor, the refinery's tanks, the runways' ends at LAX, the lighthouse on the
Palos Verdes cliffs, the port and the bridge at San Pedro. All of them small, simple, and in the order the road meets them."""
from homes import *
CONC, PALE = '#CFCDC2', '#E8E5DA'
def person(x, y, z=0, seed=0): c = ['#C4483A', '#2B4F7F', '#E7E3D8', '#D9A441', '#3F7F74', '#39414A'][seed % 6]; drum(x, y, z, z + 1.5, .42, flat(c), n=8); ball((x, y, z + 1.75), (.34, .34, .34), flat('#8A5F43'), 8)
def rocks(points, wide=5., seed=0, tone='#A9A79C', size=(1.0, 2.0), high=2.2):
    """A line of boulders."""
    r = np.random.default_rng(seed); P = np.array(points, float); seg = np.hypot(*np.diff(P, axis=0).T); s = np.r_[0, np.cumsum(seg)]; n = int(s[-1] * wide * .62); m = [flat(tone), flat('#8F8D84'), flat('#BDBAAE')]
    for i in range(n):
        d = r.uniform(0, s[-1]); x, y = np.interp(d, s, P[:, 0]), np.interp(d, s, P[:, 1]); j = min(np.searchsorted(s, d), len(seg)); t = (P[j] - P[j - 1]) / seg[j - 1]; o = np.clip(r.normal(0, .30), -.5, .5) * wide; k = r.uniform(*size)
        q = stone('rock', m[r.integers(0, 3)]); q.location = (x - t[1] * o, y + t[0] * o, high * (1 - abs(o) / wide * 1.6) * .6); q.scale = (k * r.uniform(.8, 1.3), k * r.uniform(.8, 1.3), k * .75); q.rotation_euler = (r.uniform(0, 3), r.uniform(0, 3), r.uniform(0, 3))
def boat(x, y, turn=0., long=9., kind=0, z=0.):
    """Bow along +x. 0: a sailboat at rest, 1: a motorboat, 2: under sail."""
    def make():
        b = long * (.30 if kind != 1 else .34); k = 11; u = np.linspace(-.5, .5, k); w = np.where(u < .05, b / 2 * (.80 + .20 * np.clip((u + .5) / .55, 0, 1)), b / 2 * np.clip(1 - ((u - .05) / .45) ** 2.1, 0, 1)); L = [(long * a, c) for a, c in zip(u, w)]; ring = L + [(a, -c) for a, c in L[::-1]]; n = len(ring); hull = flat('#F6F4EC', .4)
        v = [(a * .96, c * .8, 0) for a, c in ring] + [(a, c, 1.5) for a, c in ring]; mesh('hull', v, [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], hull)
        wood = flat('#C6A477'); mesh('well', [(a * .80 - long * .03, c * .66, 1.54) for a, c in ring], [tuple(range(n))], wood if kind != 1 else flat('#D8D9D4'))
        if kind == 1: box(-long * .18, long * .16, -b * .30, b * .30, 1.5, 2.6, flat('#F4F2EA', .4), .3); box(long * .10, long * .20, -b * .27, b * .27, 1.6, 2.5, flat('#2A3A48', .15), .1)
        else: box(-long * .05, long * .24, -b * .24, b * .24, 1.5, 2.2, hull, .2); bar((long * .06, 0, 1.5), (long * .06, 0, long * 1.45), .13, flat('#E9E7DF', .4), 6)
        if kind == 0: box(-long * .38, long * .05, -.30, .30, 2.7, 3.2, flat(['#2C4F7E', '#B5483A', '#3C6E5A', '#E6E0CF'][int(abs(x * 7 + y * 3)) % 4]), .2)
        if kind == 2:
            sail = flat('#FBFAF4', .7); t = np.linspace(0, 1, 12); belly = .20 * long * np.sin(np.pi * t) * .6; mesh('main', [(long * (.06 - .52 * a), c + .55 * a * long * .22, 2.4) for a, c in zip(t, belly)] + [(long * .06 - .1, 0, long * 1.4)], [(i, i + 1, 12) for i in range(11)], sail)
            mesh('jib', [(long * (.48 - .38 * a), c * .8 + .1 * a * long, 1.9) for a, c in zip(t, belly)] + [(long * .07, 0, long * 1.25)], [(i, i + 1, 12) for i in range(11)], sail)
    moved(make, x, y, z, 1, turn)
def wake(long=26, wide=5, a=.55):
    m = bpy.data.materials.new('wake'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.93, .96, .97, 1); b.inputs['Alpha'].default_value = a
    for s in (1, -1): mesh('wake', [(-3, s * 1.0, .03), (-long * .4, s * wide * .36, .03), (-long, s * wide, .03), (-long * .9, s * wide * .62, .03), (-long * .35, s * wide * .12, .03)], [(0, 1, 2, 3, 4)], m)
def railing(a, b, z, m, every=2.6):
    d = Vector(b) - Vector(a); n = max(1, int(d.length / every)); bar((*a, z + 1.1), (*b, z + 1.1), .13, m, 5)
    for i in range(n + 1): p = Vector(a) + d * i / n; bar((p.x, p.y, z), (p.x, p.y, z + 1.1), .10, m, 4)
def pier(long=84, wide=7.4, end='round', seed=0):
    """From the sand at x = 0 out to sea, to the left."""
    r = np.random.default_rng(seed); z = 5.; plank = tiles('#D3CDBD', row=2.6, wide=30, spread=.05, seam=.80); w = wide / 2; white = flat('#F5F3EA', .5); slopes([[(-long, -w, z), (4, -w, z), (4, w, z), (-long, w, z)]], plank); box(-long, 4, -w, w, z - .9, z - .02, flat('#B9B3A3'), 0)
    x1 = -long + (8 if end == 'round' else 0); railing((x1, w - .25), (3, w - .25), z, white); railing((x1, -w + .25), (3, -w + .25), z, white)
    for i in range(int(long / 10)):
        for s in (1, -1): x = -6 - i * 10; bar((x, s * (w - .4), z), (x, s * (w - .4), z + 4.4), .16, flat('#5E6A6A', .5), 6); ball((x, s * (w - .4), z + 4.7), (.5, .5, .5), flat('#FFFDF2', .3), 10)
    if end == 'round':
        drum(-long - 2, 0, z - .9, z + .05, 11.5, flat('#D3CDBD'), n=48); R = [(-long - 2 + 11.2 * math.cos(a), 11.2 * math.sin(a)) for a in np.linspace(math.radians(25), math.radians(335), 26)]; [railing(p, q, z, white, 3) for p, q in zip(R, R[1:])]
        c = (-long - 2.5, 0); o8 = [(c[0] + 6.4 * math.cos(a), c[1] + 6.4 * math.sin(a)) for a in np.linspace(math.pi / 8, math.pi / 8 + 2 * math.pi, 9)[:-1]]; drum(*c, z, z + 5.5, 5.7, flat('#F3EFE2'), n=8, smooth=False); slopes([[(*o8[i], z + 5.4), (*o8[(i + 1) % 8], z + 5.4), (*c, z + 9.2)] for i in range(8)], tiles('#C4674A', clay=True)); [bar((*q, z + 5.45), (*c, z + 9.3), .16, flat('#EBD9C6'), 5) for q in o8]; ball((*c, z + 9.6), (.8, .8, .9), white, 12)
    else: box(-long - 6, -long, -8.5, 8.5, z - .9, z, flat('#D3CDBD'), 0); [railing(p, q, z, white) for p, q in (((-long - 5.8, -8.3), (-long - 5.8, 8.3)), ((-long - 5.8, 8.3), (-long, 8.3)), ((-long - 5.8, -8.3), (-long, -8.3)))]; box(-long - 4.4, -long - 1.4, -1.8, 1.8, z, z + 3, flat('#4F8C9A'), .2)
    for i in range(int(long / 4.2)): person(r.uniform(-long, 0), r.uniform(-w + 1, w - 1), z, i)
def harbor():
    """King Harbor: a breakwater round three docks, and the horseshoe pier below it. The land is at x = 0."""
    rocks([(6, 41), (-22, 42), (-48, 37), (-62, 25), (-67, 8), (-64, -7)], 5.4, 3); wood = flat('#CDB893'); r = np.random.default_rng(5)
    for y in (27, 10, -7):
        box(-51, 5, y - .9, y + .9, .3, 1.1, wood, 0)
        for i in range(11):
            x = -49 + i * 4.7
            for s in (1, -1):
                box(x - .28, x + .28, y + (0 if s > 0 else -6.4), y + (6.4 if s > 0 else 0), .3, .9, wood, 0)
                if r.random() < .84: boat(x + 2.3, y + s * 4.3, s * math.pi / 2 * (1 if r.random() < .75 else -1), r.uniform(5.8, 7.4), 0 if r.random() < .68 else 1)
    z = 4.; plank = flat('#D3CDBD'); a = np.linspace(-.5 * math.pi, .5 * math.pi, 28); out = [(-20 - 15 * math.cos(q), -33 + 13 * math.sin(q)) for q in a]; inn = [(-20 - 9 * math.cos(q), -33 + 7.4 * math.sin(q)) for q in a]; mesh('horseshoe', [(*p, z) for p in out] + [(*p, z) for p in inn], [(i + 1, i, i + 28, i + 29) for i in range(27)], plank)
    for y in (-23, -43.2): box(-20.2, 6, y - 2.9, y + 2.9, z - .8, z + .04, plank, 0)
    for p, q in zip(out, out[1:]): bar((*p, z + .9), (*q, z + .9), .16, flat('#F5F3EA'), 5)
    gable(-14, -2, -26, -20.6, z + 4.5, 2.4, tiles('#5E8C97'), 'x'); gable(-16, -6, -46, -40.8, z + 4.5, 2.4, tiles('#C77F5C', clay=True), 'x'); box(-31.5, -27.5, -36, -30, z, z + 4, flat('#E9D9B5'), .1); [person(r.uniform(-30, 2), r.choice([-23, -43]) + r.uniform(-2, 2), z, i) for i in range(16)]
def tanks():
    """The refinery at El Segundo: white tanks in their basins."""
    r = np.random.default_rng(2); spots = [(-29, 21, 9), (-6, 23, 7), (14, 19, 9.5), (33, 24, 6), (-34, -1, 6.5), (-15, 2, 8.6), (7, -4, 7.4), (28, 1, 10), (-26, -22, 8.8), (-4, -21, 7.8), (15, -23, 6.4), (32, -23, 7.2)]
    for i, (x, y, q) in enumerate(spots):
        drum(x, y, 0, .7, q + 2.6, flat('#CFC9A8'), q + 1.9); drum(x, y, .5, 6.6, q, flat('#F2F0E7', .6)); drum(x, y, 6.6, 7.2 if i % 3 else 6.9, q, flat('#E3E1D7' if i % 3 else '#C9CEC9', .6), q * .15 if i % 3 else q * .97)
        a = r.uniform(0, 6.28); bar((x + q * .2 * math.cos(a), y + q * .2 * math.sin(a), 7.4), (x + q * math.cos(a), y + q * math.sin(a), 7.2), .16, flat('#8B928F'), 5); drum(x + q * .4 * math.cos(a + 2), y + q * .4 * math.sin(a + 2), 6.8, 7.8, .6, flat('#9AA09C'), n=10)
    pipe = flat('#D7D6CC', .5)
    for y in (11.4, 12.4, 13.4, -12.2, -13.2): bar((-44, y, 1), (44, y, 1), .24, pipe, 6)
    for x in (-18.5, 21.0): bar((x, -34, 1), (x, 34, 1), .24, pipe, 6); bar((x + 1, -34, 1), (x + 1, 34, 1), .24, pipe, 6)
def runways():
    """The ocean end of two runways. The rest of the airport is out of the picture to the right."""
    tar, line, side = flat('#A3A8A3'), flat('#F7F6EF', .7), flat('#B9BDB4')
    for y in (24, -20):
        slab(0, 250, y - 8, y + 8, .10, side); slab(6, 250, y - 6.4, y + 6.4, .16, tar)
        for k in range(8): slab(9, 20, y - 5.6 + k * 1.48, y - 5.6 + k * 1.48 + .8, .20, line)
        for k in range(16): slab(36 + k * 14, 43 + k * 14, y - .35, y + .35, .20, line)
        for s in (1, -1): slab(6, 250, y + s * 5.9 - .16, y + s * 5.9 + .16, .20, line); [slab(56 + k * 9, 61 + k * 9, y + s * 3.4 - .5, y + s * 3.4 + .5, .20, line) for k in range(2)]
    slab(0, 250, -1, 5, .12, side); [slab(x, x + 7, a, b, .12, side) for x in (24, 110) for a, b in ((-12, -1), (5, 16))]; slab(0, 250, 1.85, 2.15, .18, flat('#E0B33A'))
def jet():
    """An airliner, nose to the left."""
    w = flat('#FBFAF6', .35); g = flat('#C5CBCC', .4); blue = flat('#1D64A8', .4); k = 28; x = np.linspace(-17, 17, k); rad = 1.75 * np.clip(np.sqrt(np.clip((x + 17) / 5.5, 0, 1) * (2 - np.clip((x + 17) / 5.5, 0, 1))), 0, 1) * np.where(x > 6, 1 - ((x - 6) / 11) ** 1.7 * .92, 1); v, f = [], []; m = 16
    for a, q in zip(x, rad): v += [(a, q * math.cos(t), 5 + q * math.sin(t) + (.10 * max(0, a - 6))) for t in np.linspace(0, 2 * math.pi, m, endpoint=False)]
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(k - 1) for j in range(m)]; mesh('body', v, f, w, smooth=True)
    def wing(root, tip, y, z0, z1, mt, h=.35):
        for s in (1, -1): p = [(root[0], 0, z0), (tip[0], s * y, z1), (tip[1], s * y, z1), (root[1], 0, z0)]; mesh('wing', p + [(a, b, c + h * (1 if i in (0, 3) else .4)) for i, (a, b, c) in enumerate(p)], [(4, 5, 6, 7) if s < 0 else (7, 6, 5, 4), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5)], mt)
    wing((-4.5, 4.6), (4.6, 6.4), 15.5, 4.2, 5.0, g); wing((12.0, 15.6), (15.2, 16.8), 5.8, 5.6, 5.9, g, .25); mesh('fin', [(10.6, 0, 6.6), (16.4, 0, 6.2), (17.4, 0, 11), (15.2, 0, 11)], [(0, 1, 2, 3)], blue); box(10.8, 17.2, -.18, .18, 6.4, 9.5, blue, .1)
    for s in (1, -1): bar((-3.9, s * 5.6, 3.6), (.3, s * 5.6, 3.6), 1.05, w, 16)
def lighthouse():
    """Point Vicente: a white tower on a lawn."""
    drum(0, 0, 0, .15, 11, flat('#B4CB8E'), n=48); slab(-1, 12, -.8, .8, .22, flat('#E3E1D8')); drum(0, 0, 0, 17, 2.6, flat('#FBFAF5', .6), 1.9); drum(0, 0, 16.6, 17.2, 2.7, flat('#F4F2EA')); drum(0, 0, 17.2, 19.6, 1.5, flat('#2C3336', .3)); drum(0, 0, 19.6, 21, 1.8, flat('#A8432F'), .2); hip(4.5, 11, 3, 8, 4.2, 2.4, tiles('#C4674A', clay=True)); tree(-6, 6, 2.4, 3); tree(-7.5, -4, 2.0, 5); tree(6, -6, 2.6, 1)
def villa(seed):
    """A house on the hill: clay roofs round a court, more trees than lawn."""
    r = np.random.default_rng(seed + 900); clay = tiles(['#C5704A', '#B9623F', '#CF8258', '#A9573B'][seed % 4], clay=True); slab(-20, 20, -16, 16, .12, flat(['#B7CB8F', '#C3D09A'][seed % 2]), .06); k = seed % 3; con = flat('#E9E1CF')
    if k == 0: gable(-13, 13, 1, 9.5, 6.4, 3.4, clay, 'x'); gable(-13, -5, -9, 6, 6.2, 3.2, clay, 'y'); gable(6, 13, -5, 6, 5.6, 2.8, clay, 'y'); slab(-5, 6, -7, 1, .24, con); pool(-3.6, 4.6, -5.6, -.6)
    elif k == 1: hip(-14, 4, -5, 7, 6.6, 3.8, clay); hip(3, 13, -9, 1, 5.6, 3.2, clay); slab(-12, 2, -13, -5, .24, con); pool(-10, -1, -11.6, -7)
    else: gable(-11, 2, -11, 11, 6.6, 3.8, clay, 'y'); gable(1, 14, 2, 10.5, 5.8, 3.0, clay, 'x'); slab(2, 14, -8, 2, .24, con); pool(4, 12.4, -6, -1.4)
    slab(8, 12.5, 9 if k != 1 else 1, 16.4, .2, con)
    if r.random() < .7: parked(10.2, 13.0, COLORS[r.integers(0, 9)], math.pi / 2, 12.6)
    for i in range(r.integers(8, 12)): a = r.uniform(0, 6.28); q = r.uniform(2.0, 4.4); tree(17.0 * math.cos(a) * r.uniform(.92, 1.05), 13.4 * math.sin(a) * r.uniform(.92, 1.05), q, int(r.integers(0, 40)), ['#4C6B44', '#587A45', '#5F7B50', '#7C8F5C'][r.integers(0, 4)], 1.5)
def market(seed):
    """A shop with its lot."""
    r = np.random.default_rng(seed + 70); slab(-30, 30, -17.3, 17.3, .12, flat('#C3C6BC')); x0 = -29 if seed % 2 else -1; deck(x0, x0 + 30, -16, 16, 7.5, ['#ECE9DE', '#DAD9CF'][seed % 2], '#F7F4EA', 5, seed); box(x0 + 1, x0 + 29, -17.6, -16, 0, 4.4, flat(['#C4674A', '#4F8C9A'][seed % 2]), 0); px = x0 + 31.5 if x0 < -5 else -29
    line = flat('#F5F3EA')
    for i in range(6): x = px + i * 5.2; [slab(x - .16, x + .16, y0, y0 + 10, .2, line) for y0 in (6.6, -16.6)]
    for i in range(5):
        for y0 in (11.4, -11.6):
            if r.random() < .7: parked(px + 2.6 + i * 5.2, y0, COLORS[r.integers(0, 9)], math.pi / 2 * r.choice([-1, 1]), 9.6)
    tree(px + 13, .5, 2.6, seed); tree(px + 5, -.5, 2.2, seed + 3)
def port():
    """San Pedro's side of the harbor: boxes on the quay, two cranes over a ship."""
    r = np.random.default_rng(11); slab(-62, 62, -2, 46, 2.2, flat('#D5D4C9'), .1); box(-62, 62, -2.6, -1.6, 0, 2.7, flat('#8E8D85'), 0); hues = ['#B5483A', '#2F6393', '#D9A441', '#4B8468', '#E9E6DB', '#C9764A', '#3B4B63', '#B5483A']
    def stack(x, y, z, n, along=6.4): [box(x, x + along, y, y + 1.65, z + k * 1.55, z + k * 1.55 + 1.5, flat(hues[r.integers(0, 8)], .6), 0) for k in range(n)]
    for bx in range(5):
        for by in range(3):
            for i in range(3):
                for j in range(5):
                    if r.random() < .9: stack(-58 + bx * 23.6 + i * 6.8, 14 + by * 10.6 + j * 1.8, 2.2, int(r.integers(1, 4 if by < 2 else 3)))
    blue = flat('#2D6F9F', .5)
    for x in (-30, 12):                                                                          # a crane: four legs, a beam out over the ship
        for a in (-5, 5):
            for y in (1, 11): bar((x + a, y, 2), (x + a, y, 27), .55, blue, 6)
            bar((x + a, 1, 26), (x + a, 11, 26), .5, blue, 6); bar((x + a * .5, -20, 28), (x + a * .5, 26, 28), .55, blue, 6)
        for y in (1, 11, -20, 26, -8): bar((x - 5 if y in (1, 11) else x - 2.5, y, 28), (x + 5 if y in (1, 11) else x + 2.5, y, 28), .45, blue, 6)
        for y in np.arange(-17, 25, 4.0): bar((x - 2.5, y, 28), (x + 2.5, y + 2, 28), .18, blue, 5)
        box(x - 1.8, x + 1.8, 15, 20, 28.4, 31, flat('#F0EEE4'), .1)
    n = 24; u = np.linspace(-.5, .5, n); w = np.where(u > .28, 6.4 * np.clip(1 - ((u - .28) / .22) ** 2.2, 0, 1), 6.4); ring = [(104 * a, c) for a, c in zip(u, w)] + [(104 * a, -c) for a, c in zip(u[::-1], w[::-1])]; k = len(ring); shift = lambda p, z: (p[0] - 4, p[1] - 10.2, z)
    mesh('ship', [shift((a * .985, c * .9), 0) for a, c in ring] + [shift(p, 5.5) for p in ring], [tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)], [flat('#24456B', .5)]); mesh('shipdeck', [shift((a * .97, c * .86), 5.6) for a, c in ring], [tuple(range(k))], flat('#A5563F'))
    for i in range(10):
        for j in range(6):
            if i != 2 and r.random() < .95: stack(-50 + i * 7.0, -15.6 + j * 1.85, 5.6, int(r.integers(1, 4)))
    box(-37, -31.5, -15.8, -4.6, 5.6, 17, flat('#F6F4EC', .5), .2); box(-37.4, -31.0, -16.6, -3.8, 15, 17.6, flat('#F6F4EC', .5), .2); drum(-34, -10, 17, 20, 1.2, flat('#B5483A'), n=16)
def bridge():
    """The green bridge at San Pedro, for the road that goes anywhere on Saturdays. The page draws its own road under it."""
    g = flat('#2F7A5E', .5); H = 62
    for s in (1, -1):
        x = s * 10.2; box(x - .7, x + .7, -H, H, 5.4, 6.6, g, 0); top = 30; pts = [(-H, 7), (-30, top), *[(q, 8 + (top - 8) * (q / 30) ** 2) for q in np.linspace(-26, 26, 14)], (30, top), (H, 7)]
        for (a, za), (b, zb) in zip(pts, pts[1:]): bar((x, a, za), (x, b, zb), .42, g, 6)
        for q in np.linspace(-54, 54, 28): z = np.interp(q, [p[0] for p in pts], [p[1] for p in pts]); bar((x, q, 6), (x, q, z), .11, g, 4)
        for y in (-30, 30): bar((x, y, 0), (x, y, 31), .95, g, 8)
    for y in (-30, 30): bar((-10.2, y, 30), (10.2, y, 30), .7, g, 6); bar((-10.2, y, 20), (10.2, y, 20), .5, g, 6); box(-13, 13, y - 3, y + 3, 0, 1.4, flat('#C9C6BA'), .3)
def breakwater():
    """The long one off San Pedro, with the light at its end."""
    rocks([(-84, -5), (-50, -1), (0, 1), (50, 0), (84, -2)], 5.2, 8, high=2.6); drum(88, -2, 0, 3, 5.6, flat('#BDBAAE'), 4.8, 20); drum(88, -2, 3, 16, 2.4, flat('#F7F5EC', .6), 1.8, 24); [drum(88 + 2.2 * math.cos(a), -2 + 2.2 * math.sin(a), 3, 15.4, .34, flat('#23282B'), n=6) for a in np.linspace(0, 6.28, 7)[:-1]]; drum(88, -2, 16, 18, 1.4, flat('#23282B', .3), n=16); drum(88, -2, 18, 19.4, 1.8, flat('#23282B'), .2, 16)
def lookout():
    """A lifeguard tower, the pale blue ones."""
    b = flat('#8FC1D4', .6); box(-2.6, 2.6, -2.4, 2.4, 3.6, 7.0, flat('#F4F2EA'), .1); box(-3.2, 3.2, -3.0, 3.0, 7.0, 7.6, b, .15); box(-4.4, -2.6, -2.6, 2.6, 3.2, 3.6, flat('#DCD6C6'), 0); mesh('ramp', [(2.4, -1.1, 3.5), (8.6, -1.1, .1), (8.6, 1.1, .1), (2.4, 1.1, 3.5)], [(0, 1, 2, 3)], flat('#D3CDBD')); [bar((x, y, 0), (x, y, 3.6), .25, flat('#D3CDBD'), 5) for x in (-4, 2) for y in (-2, 2)]
def court():
    """Beach volleyball."""
    t = flat('#2F6FA8'); [slab(*a, .12, t) for a in ((-9, 9, 4.3, 4.6), (-9, 9, -4.6, -4.3), (-9, -8.7, -4.6, 4.6), (8.7, 9, -4.6, 4.6))]; [bar((0, y, 0), (0, y, 3.6), .2, flat('#E9D9A2'), 6) for y in (5.4, -5.4)]
    for z in (3.4, 2.6): bar((0, 5.4, z), (0, -5.4, z), .10, flat('#F5F3EA'), 4)
    for y in np.linspace(-5.2, 5.2, 14): bar((0, y, 2.6), (0, y, 3.4), .05, flat('#F5F3EA'), 4)
    for i, (x, y) in enumerate(((-5, 2), (-6, -2), (4, 1), (6.5, -2.4))): person(x, y, 0, i)
def shade(seed):
    """Umbrellas, towels and the people who came with them."""
    r = np.random.default_rng(seed + 20); hues = ['#D9553C', '#F1C64A', '#F6F4EC', '#2F8C96', '#2B5F9E', '#E58FA0']
    for i in range(3):
        x, y = (i - 1) * 7.6 + r.uniform(-1.2, 1.2), r.uniform(-3.4, 3.4); c = hues[(seed * 2 + i) % 6]; n = 8; R = 2.7; top = (x, y, 4.9)
        for k in range(n): a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; mesh('u', [(x + R * math.cos(a), y + R * math.sin(a), 4.0), (x + R * math.cos(b), y + R * math.sin(b), 4.0), top], [(0, 1, 2)], flat(c if k % 2 else '#FBF8EE'))
        bar((x, y, 0), top, .13, flat('#E9E7DF'), 5)
        for q in range(2): tx, ty = x + r.uniform(-1, 1) + (q * 2 - 1) * 1.7, y - 3.4 + r.uniform(-.6, .6); slab(tx - .8, tx + .8, ty - 1.5, ty + 1.5, .12, flat(hues[r.integers(0, 6)])); (person if q else (lambda *a: None))(tx, ty + 2.6, 0, int(r.integers(0, 6)))
