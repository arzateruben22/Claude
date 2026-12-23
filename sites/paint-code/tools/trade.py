"""Halide: the things that lie about in a paint studio, built out of code. Measures in millimetres, z up; at(...) brings them into a scene in metres.
   python trade.py <polisher|small|all> <out.png> <pixels wide> <samples>       to look at them"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools'))
from scene import *
import numpy as np
from skimage.measure import marching_cubes
MM = .001

# ---------- shapes from distances ----------
def ell(P, c, r): q = (P - np.array(c)) / np.array(r); k = np.linalg.norm(q, axis=-1); g = np.linalg.norm(q / np.array(r), axis=-1); return k * (k - 1) / np.maximum(g, 1e-6)
def cone(P, a, b, ra, rb): a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def block(P, c, half, r, turn=0.):
    q = P - np.array(c, float)
    if turn: s, k = math.sin(turn), math.cos(turn); q = np.stack([q[..., 0] * k + q[..., 1] * s, -q[..., 0] * s + q[..., 1] * k, q[..., 2]], -1)
    q = np.abs(q) - np.array(half) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def both(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def less(a, b, k): h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)
def solid(name, f, lo, hi, step, mats, zones=None):
    """The skin of f = 0 inside a box. zones: name -> distance in millimetres to the edge of a part of it (less than nothing inside), for the material to read."""
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); v, t, _, _ = marching_cubes(f(P).astype(np.float32), 0., spacing=(step,) * 3); v = v + np.array(lo)
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', (v * MM).astype(np.float32).ravel()); t = t[:, ::-1]; me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.astype(np.int32).ravel()); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(0, t.size, 3, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    for m in mats if isinstance(mats, (list, tuple)) else [mats]: me.materials.append(m)
    for k, g in (zones or {}).items(): a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(g(v), np.float32))
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def grid(name, X, Y, Z, mat, smooth=True):
    n, w = X.shape; v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange((n - 1) * w).reshape(n - 1, w)[:, :-1].ravel(); f = np.stack([i, i + 1, i + w + 1, i + w], -1)
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.materials.append(mat); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def group(name, make):
    """Everything make() adds, held by one handle."""
    old = set(bpy.data.objects); make(); h = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(h)
    for o in set(bpy.data.objects) - old - {h}:
        if o.parent is None: o.parent = h
    return h
def at(h, loc, turn=0., tilt=(0., 0.), size=1.): h.location = loc; h.rotation_euler = (R(tilt[0]), R(tilt[1]), R(turn)); h.scale = (size,) * 3; return h
def ring(name, prof, m, seg=96, loc=(0, 0, 0), rot=(0, 0, 0)): return lathe(name, [(r * MM, z * MM) for r, z in prof], tuple(q * MM for q in loc), m, seg, rot=rot)

# ---------- materials ----------
def foam_skin(name, h, deep=.55, grain=1.):
    m, t, b = principled(name, hexa(h), .95, Specular_IOR_Level=.12, Sheen_Weight=.25, Subsurface_Weight=.12, Subsurface_Scale=.004); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; v = node(t, 'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 620 * grain; t.links.new(p, v.inputs['Vector']); n = noise(t, p, 260 * grain, 4, .7)
    c = hexa(h); r = ramp(t, v.outputs['Distance'], [(.12, tuple(q * deep for q in c[:3]) + (1,)), (.55, c)]); t.links.new(mix(t, n.outputs['Fac'], r.outputs['Color'], tuple(min(1, q * 1.12) for q in c[:3]) + (1,)), b.inputs['Base Color']); bump(t, b, v.outputs['Distance'], .7, .0012); return m
def plastic(name, h, rough=.42, grain=0.):
    m, t, b = principled(name, hexa(h), rough, Specular_IOR_Level=.45); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; n = noise(t, p, 1400, 3, .7)
    if grain: bump(t, b, n.outputs['Fac'], grain, .0003)
    return m
def ribbed(name, h, every=5.5):
    m, t, b = principled(name, hexa(h), .62, Specular_IOR_Level=.35); s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(node(t, 'ShaderNodeTexCoord').outputs['Object'], s.inputs[0]); w = node(t, 'ShaderNodeMath', operation='SINE'); k = node(t, 'ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = 6.283 / (every * MM); t.links.new(s.outputs['X'], k.inputs[0]); t.links.new(k.outputs[0], w.inputs[0]); bump(t, b, w.outputs[0], .8, .0011); return m
def terry(name, h):
    m, t, b = principled(name, hexa(h), 1., Specular_IOR_Level=.05, Sheen_Weight=.7, Sheen_Roughness=.6); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; v = node(t, 'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 520; t.links.new(p, v.inputs['Vector']); n = noise(t, p, 40, 4, .6); c = hexa(h)
    t.links.new(mix(t, ramp(t, v.outputs['Distance'], [(.1, (1, 1, 1, 1)), (.7, (0, 0, 0, 1))]).outputs['Color'], tuple(q * .72 for q in c[:3]) + (1,), tuple(min(1, q * 1.1) for q in c[:3]) + (1,)), b.inputs['Base Color']); a = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(v.outputs['Distance'], a.inputs[0]); t.links.new(n.outputs['Fac'], a.inputs[1]); bump(t, b, a.outputs[0], 1., .0022); return m

# ---------- the polisher ----------
def zone(t, name, soft=.35):
    a = node(t, 'ShaderNodeAttribute', attribute_name=name); m = node(t, 'ShaderNodeMapRange'); m.inputs['From Min'].default_value = soft; m.inputs['From Max'].default_value = -soft; t.links.new(a.outputs['Fac'], m.inputs['Value']); return m.outputs[0]
def casing(name, base, grip, band, vent):
    """One skin for the whole body: hard plastic, soft rubber where a hand goes, a band and the air slots."""
    m, t, b = principled(name, hexa(base), .34, Specular_IOR_Level=.5); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; c = hexa(base); v = node(t, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = 230; v.inputs['Randomness'].default_value = .12; t.links.new(p, v.inputs['Vector']); g = zone(t, 'grip')
    col = mix(t, zone(t, 'vent'), mix(t, zone(t, 'band'), mix(t, g, c, hexa(grip)), hexa(band)), hexa(vent)); t.links.new(col, b.inputs['Base Color']); r = node(t, 'ShaderNodeMapRange'); r.inputs['To Min'].default_value = .30; r.inputs['To Max'].default_value = .72; t.links.new(g, r.inputs['Value']); t.links.new(r.outputs[0], b.inputs['Roughness'])
    k = node(t, 'ShaderNodeMapRange'); k.inputs['From Max'].default_value = .16; t.links.new(v.outputs['Distance'], k.inputs['Value']); h = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(k.outputs[0], h.inputs[0]); t.links.new(g, h.inputs[1]); bump(t, b, h.outputs[0], .55, .0007); return m
def polisher(pad='#D9742B', cable=None, band='#D9C48F'):
    """A machine polisher. It stands on its pad at 0, 0, 0 and its body runs towards +x."""
    dark = plastic('dark', '#101113', .5, .2); rubber = plastic('rubber', '#141516', .7, .3); bow = lambda y: np.cos(np.clip(np.abs(y) / 32, 0, 1) * math.pi)
    def f(P):
        head = both(ell(P, (4, 0, 84), (54, 47, 35)), ell(P, (-40, 0, 98), (38, 38, 27)), 18); barrel = both(cone(P, (30, 0, 90), (175, 0, 101), 35.5, 31), cone(P, (175, 0, 101), (258, 0, 100), 31, 35), 10); z = both(head, barrel, 18); x, y = P[..., 0], P[..., 1]
        slot = np.maximum(np.abs((x - 226) % 8.2 - 4.1) - 1.5, np.maximum(11 - np.abs(y), np.maximum(226 - x, x - 275))); z = less(z, np.maximum(slot, -(z + 4)), .8); z = z + .9 * np.exp(-((x - 206) / 1.3) ** 2) + .8 * np.exp(-((x - 215) / 1.3) ** 2)
        edge = np.minimum(np.abs(zones['grip'](P)), 9.); z = z + .9 * np.exp(-(edge / 1.4) ** 2); return -both(-z, 286 - x, 7.)
    zones = {'grip': lambda P: np.minimum(np.maximum(66 + 11 * bow(P[..., 1]) - P[..., 0], P[..., 0] - 192 - 11 * bow(P[..., 1])), np.maximum(P[..., 0] + 20 + .16 * np.abs(P[..., 1]), 86 - P[..., 2])),
             'band': lambda P: np.abs(P[..., 0] - 210.5) - 3.4, 'vent': lambda P: np.maximum(np.abs((P[..., 0] - 226) % 8.2 - 4.1) - 1.3, np.maximum(11.5 - np.abs(P[..., 1]), np.maximum(226 - P[..., 0], P[..., 0] - 275)))}
    def make():
        solid('casing', f, (-84, -52, 40), (294, 52, 142), 1.25, casing('casing', '#34383C', '#17181A', band, '#060607'), zones)
        ring('shroud', [(44, 74), (50, 66), (57, 50), (59, 40), (56, 38), (0, 38)], dark); ring('plate', [(0, 34), (61, 34), (63, 32), (63, 28), (0, 28)], dark)
        ring('pad', [(0, 0), (66, 0), (71, 1.2), (74, 4.5), (75.5, 12), (75.5, 21), (74, 25), (70, 27), (0, 27)], foam_skin('pad' + pad, pad)); ring('velcro', [(0, 28.5), (68, 28.5), (70, 27.6), (70, 26.6), (0, 26.6)], plastic('velcro', '#D8D3C4', .9))
        ring('dial', [(0, 6), (8, 6), (9, 5), (9, 0)], dark, 24, (252, 0, 134), (0, 0, 0)); ring('gland', [(13, 0), (11, 14), (8, 34), (6.2, 46), (0, 46)], rubber, 40, (284, 0, 98), (0, R(90), 0))
        if cable: tube('cable', [tuple(q * MM for q in p) for p in cable], 3.6 * MM, plastic('cable', '#D2561E', .5))
    return group('polisher', make)

# ---------- washing ----------
def clay():
    """A bar of detailing clay, kneaded flat, with what it has picked up."""
    r = np.random.default_rng(5); q = [(r.uniform(-20, 20), r.uniform(-13, 13), r.uniform(6, 12), r.uniform(9, 15)) for _ in range(9)]
    def f(P):
        z = ell(P, (0, 0, 8), (39, 27, 11))
        for x, y, h, s in q: z = both(z, ell(P, (x, y, h), (s, s * .8, 7)), 7)
        w = P * .22; z = z + .7 * np.sin(w[..., 0] + 2 * np.sin(w[..., 1])) * np.cos(w[..., 1] * 1.3 + 1.7 * np.sin(w[..., 0] * .7)); return np.maximum(z, .4 - P[..., 2])
    m, t, b = principled('clay', hexa('#8E9BA0'), .38, Specular_IOR_Level=.5, Subsurface_Weight=.15, Subsurface_Scale=.004); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; n = noise(t, p, 75, 6, .68); w = noise(t, p, 900, 3, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.34, hexa('#6B767A')), (.52, hexa('#84929A')), (.75, hexa('#93A1A8'))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, w.outputs['Fac'], .25, .0004)
    return group('clay', lambda: solid('clay', f, (-46, -34, -1), (46, 34, 24), .9, m))
def balls(name, at_, radii, m, parts=2):
    """Many small balls as one mesh."""
    import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=parts, radius=1); V = np.array([v.co[:] for v in b.verts]); F = np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); n = len(at_); v = (V[None] * np.asarray(radii)[:, None, None] + np.asarray(at_)[:, None]).reshape(-1, 3) * MM; f = (F[None] + (np.arange(n) * len(V))[:, None, None]).reshape(-1, 3)
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.materials.append(m); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def suds(seed, spots, name='suds', fine=1., bed=None):
    """Foam: soft heaps, skinned with bubbles. spots: (x, y, radius, height). bed: radius and height of one flat heap under them all."""
    r = np.random.default_rng(seed); B = []
    for x, y, rad, h in spots:
        for _ in range(int(9 * rad * rad / 400) + 8):
            a, d = r.uniform(0, 6.28), rad * math.sqrt(r.uniform(0, 1)); k = 1 - (d / rad) ** 2; s = r.uniform(.16, .30) * rad * (.45 + .75 * k); B.append((x + d * math.cos(a), y + d * math.sin(a), h * k * r.uniform(.15, .8), s))
    B = np.array(B); lo, hi = B[:, :3].min(0) - 16, B[:, :3].max(0) + 16; lo[2] = -1.
    if bed: lo[:2] = np.minimum(lo[:2], -bed[0] - 4); hi[:2] = np.maximum(hi[:2], bed[0] + 4)
    def f(P):
        z = ell(P, (0, 0, 0), (bed[0], bed[0], bed[1])) if bed else np.full(P.shape[:-1], 1e3); st = P[1, 0, 0, 0] - P[0, 0, 0, 0]; org = P[0, 0, 0]
        for x, y, h, s in B:
            i = [slice(max(0, int((c - s - 10 - o) / st)), int((c + s + 10 - o) / st) + 2) for c, o in zip((x, y, h), org)]; q = P[i[0], i[1], i[2]]; d = (np.linalg.norm((q - np.array([x, y, h])) * np.array([1, 1, 1.35]), axis=-1) - s) * .86; z[i[0], i[1], i[2]] = both(z[i[0], i[1], i[2]], d, 5.)
        return z
    m, t, b = principled('suds', (.955, .96, .965, 1), .36, Subsurface_Radius=(1, 1, 1), Subsurface_Weight=.5, Subsurface_Scale=.008, Specular_IOR_Level=.5); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; v = node(t, 'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 900; t.links.new(p, v.inputs['Vector']); bump(t, b, v.outputs['Distance'], .6, -.0008)
    film = principled('bubble', (.965, .97, .98, 1), .12, Subsurface_Radius=(1, 1, 1), Subsurface_Weight=.4, Subsurface_Scale=.004, Specular_IOR_Level=.5, Coat_Weight=.25, Coat_Roughness=.03)[0]
    def make():
        o = solid(name, f, lo, hi, 1., m); n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3) / MM; v = v[v[:, 2] > .3]; k = min(len(v), int(len(v) * .30 * fine)); i = r.choice(len(v), k, replace=False); s = np.clip(r.gamma(1.8, .36, k), .3, 3.0); c = v[i] + r.normal(0, .25, (k, 3)); c[:, 2] = np.maximum(c[:, 2] - s * .2, s * .5); balls('bubbles', c, s, film)
    return group(name, make)

# ---------- coating ----------
def bottle30():
    """A 30 ml bottle of coating: thick clear glass, a black cap, a plain paper label."""
    glass = principled('glass30', (1, 1, 1, 1), .0, Transmission_Weight=1., IOR=1.5)[0]; oil = principled('oil', (.96, .93, .82, 1), .0, Transmission_Weight=1., IOR=1.42)[0]
    def make():
        ring('glass', [(0, 0), (14.5, 0), (16.5, 1.2), (17, 3), (17, 50), (16, 55), (12, 60), (9.2, 62), (9.2, 72), (7.4, 72), (7.4, 62), (10, 58.5), (13.6, 54), (14.6, 50), (14.6, 5.5), (12, 4.2), (0, 4.2)], glass, 72); ring('oil', [(0, 4.3), (12, 4.3), (14.5, 5.6), (14.5, 40), (0, 40)], oil, 72)
        ring('cap', [(0, 92), (9.6, 92), (11, 90.6), (11.4, 88), (11.4, 65.5), (11, 64.5), (0, 64.5)], plastic('cap', '#111214', .32), 72)
        for i in range(36): a = i * math.pi / 18; box('rib', (.9 * MM, .9 * MM, 20 * MM), (11.5 * MM * math.cos(a), 11.5 * MM * math.sin(a), 76 * MM), plastic('cap', '#111214', .32), rot=(0, 0, a))
        s = np.linspace(-1.95, 1.95, 60); v = [(17.15 * math.sin(a) * MM, -17.15 * math.cos(a) * MM, z * MM) for z in (10, 46) for a in s]; mesh('label', v, [(i, i + 1, i + 61, i + 60) for i in range(59)], plastic('label', '#F1EEE4', .6), True)
        v = [(17.3 * math.sin(a) * MM, -17.3 * math.cos(a) * MM, z * MM) for z in (36, 39.5) for a in s]; mesh('stripe', v, [(i, i + 1, i + 61, i + 60) for i in range(59)], plastic('stripe', '#8F1B15', .5), True)
    return group('bottle30', make)
def applicator():
    """A foam block with a suede cloth folded round it, the cloth damp with coating."""
    suede, t, b = principled('suede', hexa('#5C6468'), .85, Sheen_Weight=.55, Sheen_Roughness=.4, Specular_IOR_Level=.25); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; n = noise(t, p, 60, 5, .6); w = noise(t, p, 1500, 3, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.35, hexa('#4B5357')), (.7, hexa('#69737A'))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, w.outputs['Fac'], .4, .0004); f = foam_skin('sponge', '#1D1E20', .6)
    def cloth(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = block(P, (0, 0, 11), (46, 22, 11.4), 4.5); lift = 2.2 * np.exp(-((np.abs(x) - 40) / 7) ** 2) * np.abs(np.sin(y * .16 + .6)) + .5 * np.sin(x * .11 + 1.4 * np.sin(y * .13)) * np.sin(y * .09 + .8); return np.maximum(np.abs(d - .3 - .35 * lift) - .55, z - 15.6 - 1.4 * np.sin(x * .07 + .5) - .8 * np.sin(x * .19))
    def make():
        solid('cloth', cloth, (-54, -31, -2), (54, 31, 24), .8, suede); solid('foam', lambda P: block(P, (0, 0, 14.5), (45, 21, 14), 2.6), (-48, -24, -2), (48, 24, 31), 1., f)
    return group('applicator', make)

def view(lo, look, fov, w, h):
    c = bpy.data.cameras.new('c'); c.angle_x = R(fov); c.clip_start = .01; o = bpy.data.objects.new('c', c); o.location = lo; o.rotation_euler = (Vector(look) - Vector(lo)).to_track_quat('-Z', 'Y').to_euler(); sc = bpy.context.scene; sc.collection.objects.link(o); sc.camera = o; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
def lamp(at_, size, power, look=(0, 0, 0), c=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = c; o = bpy.data.objects.new('l', l); o.location = at_; o.rotation_euler = (Vector(look) - Vector(at_)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o

if __name__ == '__main__':
    what, out, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    mesh('floor', [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [(0, 1, 2, 3)], principled('f', hexa('#BDBEBA'), .5)[0]); lamp((-.6, -.4, 1.4), (1.2, .5), 26); lamp((1.1, .8, 1.), (.4, .9), 9)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .83, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
    if what in ('polisher', 'all'): at(polisher(cable=[(320, 0, 98), (420, 0, 60), (520, 60, 6), (430, 190, 5), (240, 190, 5)]), (-.08, .06 if what == 'all' else 0, 0), 24)
    if what in ('small', 'all'): at(clay(), (-.10, -.14, 0), 20); at(suds(3, [(0, 0, 46, 24), (52, 18, 30, 15), (-44, 26, 26, 12), (30, -34, 18, 8)]), (.02, -.12, 0)); at(bottle30(), (.15, -.16, 0), 12); at(applicator(), (.10, -.22, 0), -24)
    view(*(((.05, -.9, .62), (.02, 0, .045), 26) if what != 'small' else ((.03, -.68, .46), (.03, -.145, .02), 24)), wide, round(wide * .62)); cycles(spp, 6); bpy.context.scene.view_settings.view_transform = 'Standard'; bpy.context.scene.render.filepath = out; bpy.context.scene.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True); print('done', out)
