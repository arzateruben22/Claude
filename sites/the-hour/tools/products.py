"""Back by One: what is on your face in each of the seven steps, modelled close up and seen from straight above.
   python products.py <wash|steam|extract|peel|mask|massage|spf> <flat|lit|normal> <out.exr|png> <pixels per unit> <samples> [threads]
   One unit is the radius of the clock. A product covers 1 up (the rim is at the top, the pin at the bottom) and 1.74 across, enough for a
   slice of twenty minutes. flat: under an even white sky, so that it can be turned. normal: which way its surface faces. lit: as the
   list of steps shows it, under one window from the upper left."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools')); sys.path.insert(1, os.path.join(HERE, '..', '..', 'paint-code', 'tools'))
from trade import *
W, H = 1.74, 1.0; PAD = .06
def field(step):
    x, y = np.arange(-W / 2 - PAD, W / 2 + PAD, step), np.arange(-PAD, H + PAD, step); return np.meshgrid(x, y)
def fbm(X, Y, scale, seed, octaves=5, rough=.55):
    """Soft noise of about unit size, by adding up random bumps on ever finer grids."""
    from scipy.ndimage import map_coordinates
    r = np.random.default_rng(seed); out = np.zeros_like(X); a = 1.; t = 0.
    for o in range(octaves): k = 2 ** o / scale; g = r.normal(size=(64, 64)); out += a * map_coordinates(g, [Y * k + 7.3 * o, X * k + 3.1 * o], order=3, mode='grid-wrap'); t += a * a; a *= rough
    return out / math.sqrt(t)
def cells(points, X, Y, k=2):
    from scipy.spatial import cKDTree
    return cKDTree(points).query(np.stack([X.ravel(), Y.ravel()], 1), k=k)
def scatter(r, n, tight=.92):
    """Points that keep their distance, as bubbles do."""
    p = r.uniform((-W / 2 - PAD, -PAD), (W / 2 + PAD, H + PAD), (n, 2))
    from scipy.spatial import cKDTree
    for _ in range(14):
        d, i = cKDTree(p).query(p, k=7); v = p[:, None] - p[i[:, 1:]]; want = tight * math.sqrt((W + 2 * PAD) * (H + 2 * PAD) / n); push = np.clip(want - d[:, 1:], 0, None)[..., None] * v / np.maximum(d[:, 1:, None], 1e-6); p = p + push.sum(1) * .35; p = np.clip(p, (-W / 2 - PAD, -PAD), (W / 2 + PAD, H + PAD))
    return p
def sheet(name, X, Y, Z, m): return grid(name, X, Y, Z, m)

def wash():
    """Foam: big soft heaps of it, made of small bubbles, with a few large clear ones on top."""
    r = np.random.default_rng(4); X, Y = field(.0022); heap = .060 * fbm(X, Y, .24, 1, 3, .5); Z = heap.copy()
    for n, high, s in ((520, .030, 1), (3000, .0150, 2), (11000, .0065, 3)):
        p = scatter(np.random.default_rng(s), n); size = math.sqrt(W * H / n) * .62; d, i = cells(p, X, Y, 1); z = np.sqrt(np.clip(1 - (d.reshape(X.shape) / size) ** 2, 0, 1)); mask = np.clip(.65 + .5 * fbm(X, Y, .16, 20 + s, 2), .15, 1); Z += high * z * (mask if n > 520 else np.clip(.30 + .8 * fbm(X, Y, .22, 9, 2), 0, 1))
    m, t, b = principled('foam', (.93, .935, .945, 1), .34, Subsurface_Weight=.55, Subsurface_Scale=.012, Subsurface_Radius=(1, 1, 1), Specular_IOR_Level=.4); sheet('foam', X, Y, Z, m)
    film = principled('film', (1, 1, 1, 1), .02, Transmission_Weight=1., IOR=1.12, Specular_IOR_Level=.9)[0]; at = scatter(np.random.default_rng(12), 150); r = np.random.default_rng(5)
    for (x, y) in at[r.random(len(at)) < .42]:
        s = float(np.clip(r.gamma(2.2, .0068), .007, .036)); j, i = int((y + PAD) / .0022), int((x + W / 2 + PAD) / .0022)
        if 0 <= j < Z.shape[0] and 0 <= i < Z.shape[1]: bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=s, location=(x, y, Z[j, i] + s * .35)); o = bpy.context.object; o.data.materials.append(film); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))

def drops_on(X, Y, n, seed, sizes, squash=.55, run=0.):
    """Water that has settled in drops: big ones clear the space around them."""
    r = np.random.default_rng(seed); Z = np.zeros_like(X); taken = []; step = X[0, 1] - X[0, 0]
    for s in sorted(sizes(r, n), reverse=True):
        for _ in range(12):
            x, y = r.uniform(-W / 2 - PAD, W / 2 + PAD), r.uniform(-PAD, H + PAD)
            if all((x - a) ** 2 + (y - b) ** 2 > (s + c) ** 2 * 1.08 for a, b, c in taken): break
        else: continue
        taken.append((x, y, s)); k = int(s / step) + 3; i, j = int((x + W / 2 + PAD) / step), int((y + PAD) / step); a, b, c, d = max(0, j - k), min(X.shape[0], j + k), max(0, i - k), min(X.shape[1], i + k)
        if b <= a or d <= c: continue
        q = X[a:b, c:d] - x, Y[a:b, c:d] - y; w = 1 + .10 * np.sin(np.arctan2(q[1], q[0]) * 3 + r.uniform(0, 6)) + .06 * np.sin(np.arctan2(q[1], q[0]) * 5 + r.uniform(0, 6)); e = np.hypot(q[0], q[1]) / (s * w); Z[a:b, c:d] = np.maximum(Z[a:b, c:d], s * squash * np.clip(1 - e ** 2.6, 0, 1) ** .55)
    return Z
def water(name, X, Y, Z, base, tint, ior=1.33, rough=0.): m = principled(name, (*tint, 1), rough, Transmission_Weight=1., IOR=ior, Specular_IOR_Level=.6)[0]; return sheet(name, X, Y, base + Z, m)

def steam():
    """A cool glass that has steamed up."""
    X, Y = field(.0020); m, t, b = principled('glass', hexa('#BFDDE2'), .55, Specular_IOR_Level=.4); n = noise(t, world_pos(t), 3.2, 4, .6); t.links.new(mix(t, n.outputs['Fac'], hexa('#A9CFD8'), hexa('#D3E8E9')), b.inputs['Base Color']); sheet('glass', X, Y, .012 * fbm(X, Y, .6, 3, 2), m)
    fine = drops_on(X, Y, 2600, 3, lambda r, n: np.clip(r.gamma(1.5, .0034, n), .0028, .012)); big = drops_on(X, Y, 95, 8, lambda r, n: np.clip(r.gamma(2.4, .0105, n), .014, .052), .42); Z = np.where(big > 0, big, np.where(cv_grow(big > 0, 5), 0, fine)); water('drops', X, Y, Z, .013 * 1 + .012 * fbm(X, Y, .6, 3, 2) - .0128, (.93, .985, 1))
def cv_grow(a, k):
    from scipy.ndimage import binary_dilation
    return binary_dilation(a, iterations=k)

def extract():
    """Cotton rounds, pressed in a pattern of dots."""
    X, Y = field(.0022); r = np.random.default_rng(3); Z = np.full_like(X, -.05); m, t, b = principled('cotton', hexa('#F6F1EA'), .95, Subsurface_Weight=.35, Subsurface_Scale=.01, Subsurface_Radius=(1, .8, .7), Specular_IOR_Level=.05, Sheen_Weight=.4); low = np.zeros_like(X); order = [(-.62, .20, .34, .2), (.60, .84, .36, .7), (.66, .16, .34, 1.1), (-.60, .92, .35, .4), (.02, .02, .33, .9), (.0, .66, .37, .15)]
    for i, (x, y, R_, a) in enumerate(order):
        d = np.hypot(X - x, Y - y); u, v = (X - x) * math.cos(a) - (Y - y) * math.sin(a), (X - x) * math.sin(a) + (Y - y) * math.cos(a); s = .058; k = np.round(v / (s * .866)); uu = u - (k % 2) * s / 2; du, dv = uu - np.round(uu / s) * s, v - k * s * .866; dent = np.exp(-(du * du + dv * dv) / (.0125 ** 2)); dome = np.clip(1 - (d / R_) ** 7, 0, 1) ** .5; z = low + .032 * dome - .020 * dent * np.clip((R_ - .035 - d) / .02, 0, 1) - .010 * np.exp(-((d - R_ + .030) / .007) ** 2) + .0030 * fbm(X, Y, .02, 30 + i, 4, .7); inside = d < R_; Z = np.where(inside, np.maximum(z, Z), Z); low = np.where(inside, np.maximum(low, z * .55), low)
    sheet('cotton', X, Y, Z + .0011 * fbm(X, Y, .006, 77, 2, .7), m); tray = principled('under', hexa('#F2C9A8'), .5)[0]; mesh('under', [(-2, -1, -.012), (2, -1, -.012), (2, 2, -.012), (-2, 2, -.012)], [(0, 1, 2, 3)], tray)

def gel(name, color, deep, X, Y, Z, ground, bubbles, seed, ior=1.4, size=(.004, .016)):
    """Something clear and colored, a little deep, with air in it."""
    m, t, b = principled(name, (1, 1, 1, 1), .015, Transmission_Weight=1., IOR=ior, Specular_IOR_Level=.65); v = node(t, 'ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = hexa(color); v.inputs['Density'].default_value = deep; t.links.new(v.outputs[0], t.nodes['Material Output'].inputs['Volume']); ny, nx = X.shape; top = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(nx * ny).reshape(ny, nx); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    ring_ = np.concatenate([i[0, :], i[1:, -1], i[-1, -2::-1], i[-2:0:-1, 0]]); V = np.concatenate([top, top[ring_] * (1, 1, 0) + (0, 0, .0005)]); n = len(ring_); a = np.arange(n); side = np.stack([ring_[(a + 1) % n], ring_[a], nx * ny + a, nx * ny + (a + 1) % n], -1); me = bpy.data.meshes.new(name); f = np.concatenate([q, side]); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); loops = np.concatenate([f.ravel(), nx * ny + a[::-1]]); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops.astype(np.int32)); me.polygons.add(len(f) + 1); me.polygons.foreach_set('loop_start', np.concatenate([np.arange(0, f.size, 4), [f.size]]).astype(np.int32)); me.update(calc_edges=True); s = np.zeros(len(f) + 1, bool); s[:len(q)] = True; me.polygons.foreach_set('use_smooth', s); me.materials.append(m); me.update(); bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))
    g = principled('ground', hexa(ground), .6)[0]; mesh('ground', [(-2, -1, -.004), (2, -1, -.004), (2, 2, -.004), (-2, 2, -.004)], [(0, 1, 2, 3)], g); air = principled('air', (1, 1, 1, 1), 0., Transmission_Weight=1., IOR=1 / ior, Specular_IOR_Level=.5)[0]; r = np.random.default_rng(seed); st = X[0, 1] - X[0, 0]
    for _ in range(bubbles):
        x, y = r.uniform(-W / 2, W / 2), r.uniform(0, H); s = float(np.clip(r.gamma(1.6, size[0]), size[0] * .5, size[1])); z = Z[min(ny - 1, int((y + PAD) / st)), min(nx - 1, int((x + W / 2 + PAD) / st))]
        if z > 2.6 * s: bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=s, location=(x, y, r.uniform(1.2 * s, z - 1.3 * s))); o = bpy.context.object; o.data.materials.append(air); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
def peel():
    """Fruit acid: a thin pink jelly, spread with a brush."""
    X, Y = field(.0030); Z = .055 + .016 * fbm(X, Y, .34, 5, 3, .45) + .010 * np.sin((X * .5 + Y) * 21 + 2.2 * fbm(X, Y, .5, 8, 2)); gel('jelly', '#F0748C', 11., X, Y, np.maximum(Z, .02), '#FFE7E2', 210, 3)
def massage():
    """Oil: a golden pool that has run together from drops."""
    X, Y = field(.0030); Z = np.maximum(.004, .050 + .030 * fbm(X, Y, .42, 21, 2, .4)); d = drops_on(X, Y, 60, 5, lambda r, n: np.clip(r.gamma(2.6, .014, n), .014, .085), .30); gel('oil', '#F2B33C', 13., X, Y, Z + d * .7, '#FFF0D2', 90, 9, 1.46, (.003, .011))
def mask():
    """Clay, spread with a flat brush: ridges along the stroke, a lip where a stroke ends."""
    X, Y = field(.0020); r = np.random.default_rng(6); Z = .02 + .010 * fbm(X, Y, .3, 2, 3); k = 0
    for cx, cy, a, wide, long in ((-.55, .30, .35, .30, 1.5), (.55, .70, .30, .32, 1.5), (-.30, .82, .22, .27, 1.4), (.42, .14, .18, .28, 1.5), (.0, .48, .26, .29, 1.7)):
        u, v = (X - cx) * math.cos(a) + (Y - cy) * math.sin(a), -(X - cx) * math.sin(a) + (Y - cy) * math.cos(a); v = v + .05 * u * u + .012 * fbm(u, v * 0, .4, 40 + k, 2); g = np.interp(v, np.linspace(-.3, .3, 260), np.convolve(r.normal(size=260), np.ones(3) / 3, 'same')); inside = np.clip(1 - (np.abs(v) / (wide / 2)) ** 10, 0, 1) * np.clip((long / 2 - np.abs(u)) / .02, 0, 1); lip = np.exp(-((np.abs(v) - wide / 2 + .008) / .010) ** 2) * (np.abs(u) < long / 2); new = Z * .35 + .030 + .0085 * g * (.7 + .3 * fbm(u, v, .5, 50 + k, 2)) + .013 * lip + .004 * fbm(X, Y, .12, 60 + k, 3); Z = Z * (1 - inside) + np.maximum(new, Z * .8) * inside; k += 1
    m, t, b = principled('clay', hexa('#A9BC93'), .72, Subsurface_Weight=.18, Subsurface_Scale=.006, Subsurface_Radius=(1, 1, .8), Specular_IOR_Level=.35); n = noise(t, world_pos(t), 5, 5, .65); t.links.new(mix(t, n.outputs['Fac'], hexa('#9CB187'), hexa('#B8C9A2')), b.inputs['Base Color']); n = noise(t, world_pos(t), 160, 3, .7); bump(t, b, n.outputs['Fac'], .35, .0016); sheet('clay', X, Y, Z, m)
def spf():
    """Sunscreen: white, in one long fold after another, the way it leaves the tube."""
    X, Y = field(.0020); q = X * .34 + Y * .94 + .055 * np.sin(X * 4.6 + 1) + .030 * fbm(X, Y, .55, 7, 2); s = .118; k = np.floor(q / s); f = q / s - k; Z = .082 * np.sin(math.pi * np.clip(f, 0, 1) ** .62) ** .8 + .010 * np.sin(k * 2.3) + .006 * fbm(X, Y, .25, 3, 3) + .0025 * np.sin((X * .94 - Y * .34) * 150 + 9 * f) * f * (1 - f) * 4
    from scipy.ndimage import gaussian_filter
    Z = gaussian_filter(Z, 3.2); m = principled('cream', (.985, .98, .965, 1), .22, Subsurface_Weight=.6, Subsurface_Scale=.012, Subsurface_Radius=(1, .95, .85), Specular_IOR_Level=.5, Coat_Weight=.35, Coat_Roughness=.12)[0]; sheet('cream', X, Y, Z, m)

if __name__ == '__main__':
    what, how, out, ppu, spp = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), int(sys.argv[5]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    globals()[what](); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.type = 'ORTHO'; c.ortho_scale = W; o.location = (0, H / 2, 5); sc.render.resolution_x = round(W * ppu); sc.render.resolution_y = round(H * ppu)
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = 1. if how != 'lit' else .42
    if how == 'lit':
        a = lamp((-2.2, 2.6, 2.6), (1.3, 1.3), 62, (0, .5, 0), (1, .98, .95)); a.data.shape = 'SQUARE'; lamp((2.6, -.6, 1.4), (2, 1), 9, (0, .5, 0), (.92, .96, 1))
    cycles(spp, 14); sc.cycles.transmission_bounces = 10; sc.cycles.caustics_refractive = sc.cycles.caustics_reflective = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[6]) if len(sys.argv) > 6 else 4; sc.view_settings.view_transform = 'Raw' if how == 'normal' else 'Standard'
    if how == 'normal':
        for m in bpy.data.materials:
            if not m.use_nodes: continue
            t = m.node_tree; e = node(t, 'ShaderNodeEmission'); g = node(t, 'ShaderNodeNewGeometry'); v = node(t, 'ShaderNodeVectorMath', operation='MULTIPLY_ADD'); v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5); t.links.new(g.outputs['Normal'], v.inputs[0]); t.links.new(v.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); [t.links.remove(l) for l in list(t.nodes['Material Output'].inputs['Volume'].links)]
        sc.cycles.max_bounces = 0; sc.cycles.use_denoising = False
    sc.render.image_settings.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    if out.endswith('.exr'): sc.render.image_settings.color_depth = '16'
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', what, how)
