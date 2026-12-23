"""The houses. home(x, y, seed, front): one piece of land, 30 wide and 35 deep, with its house, its driveway and its garden.
front 1: the street runs along the top. front -1: along the bottom."""
from kit import *
ROOFS = ['#D9D6CB', '#BFC1BB', '#A7ACA8', '#8E9595', '#CDBE9F', '#B79F80', '#C77F5C', '#E4E1D6', '#7C8A92', '#AEB4B0', '#C9C6BB', '#9F8E7C']
LAWN = ['#B2C78A', '#C1CE98', '#A8BF80', '#CBD0A6']; DRIVE = ['#E3E1D8', '#D8D6CC', '#EAE6DA']; WALL = flat('#F1EEE4')
CARPIC = {}
def hip(x0, x1, y0, y1, z, h, m, cap='#F0ECDF'):
    w, d = x1 - x0, y1 - y0; walls(x0, x1, y0, y1, z)
    if w >= d: a, b = (x0 + d / 2, (y0 + y1) / 2, z + h), (x1 - d / 2, (y0 + y1) / 2, z + h); F = [[(x0, y0, z), (x1, y0, z), b, a], [(x1, y0, z), (x1, y1, z), b], [(x1, y1, z), (x0, y1, z), a, b], [(x0, y1, z), (x0, y0, z), a]]
    else: a, b = ((x0 + x1) / 2, y0 + w / 2, z + h), ((x0 + x1) / 2, y1 - w / 2, z + h); F = [[(x0, y0, z), (x1, y0, z), a], [(x1, y0, z), (x1, y1, z), b, a], [(x1, y1, z), (x0, y1, z), b], [(x0, y1, z), (x0, y0, z), a, b]]
    slopes(F, m); ends = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]; line = flat(cap)
    bar(a, b, .20, line); [bar(e, a if (Vector(e) - Vector(a)).length < (Vector(e) - Vector(b)).length else b, .16, line) for e in ends]; return F
def gable(x0, x1, y0, y1, z, h, m, along='x', cap='#F0ECDF'):
    walls(x0, x1, y0, y1, z); xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
    if along == 'x': a, b = (x0, ym, z + h), (x1, ym, z + h); F = [[(x0, y0, z), (x1, y0, z), b, a], [(x1, y1, z), (x0, y1, z), a, b]]; ends = [[(x0, y1, z), (x0, y0, z), a], [(x1, y0, z), (x1, y1, z), b]]
    else: a, b = (xm, y0, z + h), (xm, y1, z + h); F = [[(x1, y0, z), (x1, y1, z), b, a], [(x0, y1, z), (x0, y0, z), a, b]]; ends = [[(x0, y0, z), (x1, y0, z), a], [(x1, y1, z), (x0, y1, z), b]]
    slopes(F, m); slopes(ends, WALL); bar(a, b, .20, flat(cap)); return F
def walls(x0, x1, y0, y1, z): box(x0 + .5, x1 - .5, y0 + .5, y1 - .5, 0, z - .05, WALL, 0); box(x0, x1, y0, y1, z - .35, z - .02, WALL, 0)
def deck(x0, x1, y0, y1, z, h='#E9E6DB', edge='#F7F4EA', stuff=0, seed=0):
    """A flat roof behind a low wall."""
    r = np.random.default_rng(seed); box(x0, x1, y0, y1, 0, z, flat(h), 0); e = flat(edge)
    for a in ((x0, x1, y0, y0 + .55), (x0, x1, y1 - .55, y1), (x0, x0 + .55, y0, y1), (x1 - .55, x1, y0, y1)): box(*a, z - .1, z + .8, e, 0)
    for i in range(stuff):
        w, d = r.uniform(1.4, 2.8), r.uniform(1.3, 2.2); x, y = r.uniform(x0 + 2.5, x1 - 2.5), r.uniform(y0 + 2, y1 - 2); box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + 1.3, flat('#C9CCC8'), .08); drum(x, y, z + 1.3, z + 1.42, min(w, d) * .34, flat('#8A908D'), n=16)
def sun_panels(F, i, n=(3, 2), seed=0):
    o, e, s, _ = frame(F[i]); long = (Vector(F[i][1]) - Vector(F[i][0])).length; up = (Vector(F[i][-1]) - Vector(F[i][0])).dot(s); u0 = long / 2 - n[0] * 1.25; blue = flat('#26344B', .25, Metallic=.2); v0 = max(.9, up * .22)
    for a in range(n[0]):
        for b in range(n[1]):
            if v0 + b * 2.0 + 1.8 < up - .4: on(F[i], u0 + a * 2.5, u0 + a * 2.5 + 2.3, v0 + b * 2.0, v0 + b * 2.0 + 1.8, blue, .22)
def light_in(F, i, u, v, w=1.5, d=1.2): on(F[i], u, u + w, v, v + d, flat('#DCE9EE', .1), .25, .3)
def pool(x0, x1, y0, y1, turn=0): slab(x0 - .9, x1 + .9, y0 - .9, y1 + .9, .26, flat('#F0ECE2'), .1); box(x0, x1, y0, y1, .1, .30, flat('#58BFC9', .08), .25)
def hedge(x0, x1, y0, y1, h=1.5, tone='#5D7F48'): o = box(x0, x1, y0, y1, 0, h, flat(tone), .25); return o
def parked(x, y, which, turn=0., long=15.):
    """A car: its picture from above, over a block that throws its shadow."""
    from PIL import Image
    f = os.path.join(os.environ.get('MAREA_CARS', '.'), which + '.png')
    if which not in CARPIC:
        im = bpy.data.images.load(f); m = bpy.data.materials.new(which); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); n = t.nodes.new; tx, em, tr, mx, o = n('ShaderNodeTexImage'), n('ShaderNodeBsdfDiffuse'), n('ShaderNodeBsdfTransparent'), n('ShaderNodeMixShader'), n('ShaderNodeOutputMaterial'); tx.image = im; tx.extension = 'CLIP'; t.links.new(tx.outputs[0], em.inputs[0]); t.links.new(tx.outputs[1], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); CARPIC[which] = (m, im.size[1] / im.size[0])
    m, k = CARPIC[which]; L, W = long * 1.06, long * 1.06 * k; o = mesh('car', [(-L / 2, -W / 2, 2.0), (L / 2, -W / 2, 2.0), (L / 2, W / 2, 2.0), (-L / 2, W / 2, 2.0)], [(0, 1, 2, 3)], m, [(0, 0), (1, 0), (1, 1), (0, 1)]); o.visible_shadow = False
    b = box(-long * .47, long * .47, -long * .20, long * .20, .3, 1.7, flat('#333333'), .5); b.visible_camera = False
    for q in (o, b): q.matrix_basis = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z')
COLORS = ['white', 'silver', 'black', 'blue', 'red', 'sky', 'white', 'silver', 'green']

def home(cx, cy, seed, front=1, W=29.4, D=34.6, empty=False):
    r = np.random.default_rng(seed * 7 + 3); first = len(MADE); s = 1 if r.random() < .5 else -1                             # s: which side the driveway is on
    lawn = flat(LAWN[r.integers(0, 4)]); con = flat(DRIVE[r.integers(0, 3)]); hue = ROOFS[seed % len(ROOFS)]; roof = tiles(hue, clay=hue == '#C77F5C'); h = r.uniform(5.2, 6.6)
    slab(-W / 2, W / 2, -D / 2, D / 2, .12, lawn, .06); f = D / 2 - r.uniform(7.2, 8.6); back = -D / 2 + r.uniform(8.5, 11.5)                        # the house stands between y = back and y = f; the street is up
    dx = s * (W / 2 - 5.2); slab(dx - 3.7, dx + 3.7, f - 1, D / 2 + .6, .2, con)
    kind = seed % 6; x0, x1 = -W / 2 + 1.7, W / 2 - 1.7; gx = (dx - 4.0, dx + 4.0)                                                              # the garage stands behind the driveway
    rest = (x0, gx[0] - .1) if s > 0 else (gx[1] + .1, x1)
    if kind == 0: F = hip(x0, x1, back, f - 1.2, h, 4.2, roof); i = 0
    elif kind == 1: F = gable(*rest, back, f, h, 4.6, roof, 'x'); gable(gx[0], gx[1], back + 5, f - 1.5, h - 1.4, 2.6, roof, 'y'); i = 0
    elif kind == 2: F = hip(x0, x1, back + 6.5, f, h, 3.6, roof); hip(*rest, back, back + 11, h, 3.4, roof); i = 2
    elif kind == 3: F = None; deck(*rest, back, f, h + 1.6, seed=seed, stuff=2); deck(gx[0], gx[1], back + 6, f - 1, h - 1.2, '#D8D5C9', seed=seed + 1); on([(rest[0], back, h + 1.6), (rest[1], back, h + 1.6), (rest[1], f, h + 1.6), (rest[0], f, h + 1.6)], 3, 8, 3, 6.5, flat('#26344B', .25), .5, .4)
    elif kind == 4: F = gable(x0, x1, back + 2, f - 4.5, h, 4.4, roof, 'x'); w = rest[1] - rest[0]; gable(rest[0] + w * .18, rest[0] + w * .72, f - 9, f, h, 3.2, roof, 'y'); i = 0
    else: F = hip(*rest, back, f, h + 1.0, 4.4, roof); hip(gx[0], gx[1], back + 3, f - 2, h - 1.2, 2.4, roof); i = 1 if s > 0 else 3
    if F and r.random() < .42: sun_panels(F, i, (3, 2))
    elif F and r.random() < .6: light_in(F, 0, 5, 2.2); light_in(F, 0, 9, 2.2)
    if r.random() < .6 and kind != 3: bx, by = r.uniform(rest[0] + 3, rest[1] - 3), r.uniform(back + 3, back + 8); box(bx - .8, bx + .8, by - .7, by + .7, 0, h + 4.8, flat('#C9A58C'), .05); box(bx - .4, bx + .4, by - .35, by + .35, h + 4.7, h + 5.1, flat('#4A443E'), 0)
    if r.random() < .62 and not empty: parked(dx + r.normal(0, .3), D / 2 - 6.2 + r.uniform(-.6, .8) if f < D / 2 - 7.6 else D / 2 - 5.6, COLORS[r.integers(0, 9)], math.pi / 2 * (1 if r.random() < .5 else -1), r.uniform(13.2, 14.6) if False else 13.4)
    path = -s * r.uniform(1, 4); slab(path - .8, path + .8, f - .5, D / 2 + .4, .2, con)
    b0, b1 = -D / 2 + 1.4, back - 1.0                                                                                                           # behind the house
    if r.random() < .34 and b1 - b0 > 5.6: px = r.uniform(-4, 4); pool(px - 4.6, px + 4.6, b0 + .9, b1 - .7)
    elif r.random() < .6: px = r.uniform(-7, 7); slab(px - 4, px + 4, b1 - 4.2, b1 + 1, .22, flat('#D9CDB6')); drum(px + 1, b1 - 1.8, 2.3, 3.1, 1.7, flat(['#F3F0E6', '#E9D6A2', '#7FB0B8'][r.integers(0, 3)]), .05, n=8, smooth=False)
    for k in range(r.integers(2, 5)): rr = r.uniform(1.6, 3.3); tree(r.uniform(-W / 2 + rr * .8, W / 2 - rr * .8), r.uniform(b0, b0 + 3.5), rr, int(r.integers(0, 40)), high=1.15)
    for k in range(r.integers(1, 4)): rr = r.uniform(1.0, 2.5); tree(-s * r.uniform(2.5, W / 2 - 2), D / 2 - r.uniform(1.8, 4.4), rr, int(r.integers(0, 40)), high=1.2)
    for q in (-1, 1):
        if r.random() < .55: hedge(q * W / 2 - .55, q * W / 2 + .55, -D / 2 + .6, r.uniform(-6, 4), r.uniform(1.2, 2.2), ['#5D7F48', '#6F8F52', '#D9D3C4'][r.integers(0, 3)])
    if r.random() < .5: hedge(-W / 2 + .6, W / 2 - .6, -D / 2 + .1, -D / 2 + .7, 1.6, '#C9BFA8')
    mv = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(0 if front > 0 else math.pi, 4, 'Z')
    for q in MADE[first:]: q.matrix_basis = mv @ q.matrix_basis
if __name__ == '__main__':
    out, n = sys.argv[1], int(sys.argv[2])
    for i in range(6): home((i - 2.5) * 31, 22.3, i, -1); home((i - 2.5) * 31, -22.3 + 0, i + 6, 1)
    palm(-60, 0, 15, 1); palm(30, 0, 16, 2); light(); picture(out, 200, 96, 6, n)
