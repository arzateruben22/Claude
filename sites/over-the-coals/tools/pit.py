"""Pinquito: the pit, modelled. A steel box with red oak burned down to coals, a grate over it, tri-tip on the grate.
   Measures in millimetres in here, metres in the scene. x runs along the grate, y away from the cook, z up. The top of the bars is z = 0.
   python pit.py look <out.png> <pixels wide> <samples> [threads]      everything at once, to look at it
   The other pictures are made by shoot.py. finish.py turns them into img/."""
import os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools')); sys.path.insert(1, os.path.join(HERE, '..', '..', 'paint-code', 'tools'))
from trade import *
import numpy as np
from scipy.ndimage import map_coordinates
TILT = 36.                                  # how far the camera looks down
DEEP = 85.                                  # the top of the coals lies this far under the grate

# ---------------------------------------------------------------- noise, for points
def rough(P, size, seed, octaves=3, fall=.5):
    """Soft noise of about -1 to 1 at points in millimetres, its largest lumps as big as size."""
    r = np.random.default_rng(seed); out = 0.; a = 1.; t = 0.
    for o in range(octaves):
        g = r.normal(size=(24, 24, 24)); q = P / size * 2 ** o + 11.7 * (o + 1) + seed % 7; out = out + a * map_coordinates(g, q.T, order=3, mode='grid-wrap'); t += a * a; a *= fall
    return out / math.sqrt(t) * .8
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def verts(o): n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3).astype(float) / MM
def normals(o):
    n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('normal', v); v = v.reshape(-1, 3).astype(float); p = verts(o); return v if ((p - p.mean(0)) * v).sum() > 0 else -v
def put(o, v): o.data.vertices.foreach_set('co', (v * MM).astype(np.float32).ravel()); o.data.update()
def zone_(o, name, value): a = o.data.attributes.new(name, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(value, np.float32))
def attr(t, name): return node(t, 'ShaderNodeAttribute', attribute_name=name).outputs['Fac']

# ---------------------------------------------------------------- the meat
def crust():
    if 'crust' in bpy.data.materials: return bpy.data.materials['crust']
    m, t, b = principled('crust', hexa('#5A2814'), .42, Specular_IOR_Level=.55, Coat_Weight=.22, Coat_Roughness=.18, Subsurface_Weight=.06, Subsurface_Scale=.004); p = node(t, 'ShaderNodeTexCoord').outputs['Object']
    big, mid, fine = noise(t, p, 34, 4, .6), noise(t, p, 130, 5, .62), noise(t, p, 620, 3, .7)
    base = ramp(t, mid.outputs['Fac'], [(.30, hexa('#2A0D06')), (.44, hexa('#5C210E')), (.57, hexa('#97401A')), (.72, hexa('#C97431'))]).outputs['Color']
    red = mix(t, ramp(t, big.outputs['Fac'], [(.42, (0, 0, 0, 1)), (.66, (1, 1, 1, 1))]).outputs['Color'], base, mix(t, .55, base, hexa('#7A1F10')))
    fat = mix(t, attr(t, 'fat'), red, ramp(t, fine.outputs['Fac'], [(.3, hexa('#A8652A')), (.7, hexa('#E0AE66'))]).outputs['Color'])
    out_ = mix(t, attr(t, 'char'), fat, ramp(t, fine.outputs['Fac'], [(.3, hexa('#080504')), (.78, hexa('#1E0F0B'))]).outputs['Color'])
    # where it was carved: the crust, a thin grey edge, then pink, and finest where the fibers were cut across
    g = node(t, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); g.inputs['Scale'].default_value = 520; t.links.new(p, g.inputs['Vector']); depth = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(attr(t, 'deep'), depth.inputs[0]); depth.inputs[1].default_value = 1 / 30.; w = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(big.outputs['Fac'], w.inputs[0]); w.inputs[1].default_value = .22; w.inputs[2].default_value = -.11; t.links.new(w.outputs[0], depth.inputs[2])
    pink = ramp(t, depth.outputs[0], [(.0, hexa('#2A120A')), (.05, hexa('#5E3422')), (.13, hexa('#8E5A44')), (.27, hexa('#A94F3E')), (.46, hexa('#A8352E')), (.80, hexa('#9A2624'))]).outputs['Color']; fiber = ramp(t, g.outputs['Distance'], [(.0, (.62, .60, .60, 1)), (.10, (1, 1, 1, 1))]).outputs['Color']
    t.links.new(mix(t, attr(t, 'cut'), out_, mix(t, .8, pink, fiber, 'MULTIPLY')), b.inputs['Base Color'])
    r = node(t, 'ShaderNodeMapRange'); r.inputs['To Min'].default_value = .62; r.inputs['To Max'].default_value = .20; t.links.new(attr(t, 'oil'), r.inputs['Value']); t.links.new(r.outputs[0], b.inputs['Roughness'])
    h = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(mid.outputs['Fac'], h.inputs[0]); h.inputs[1].default_value = 1.; t.links.new(fine.outputs['Fac'], h.inputs[2]); bump(t, b, h.outputs[0], .75, .0016); return m
def bits(name, h, rough_=.6, coat=0.):
    return bpy.data.materials.get(name) or principled(name, hexa(h), rough_, Specular_IOR_Level=.45, Coat_Weight=coat)[0]
def crumbs(name, at_, size, mat, r, long=1.):
    """Many small broken pieces as one mesh, no two alike."""
    import bmesh as bm_; b = bm_.new(); bm_.ops.create_icosphere(b, subdivisions=1, radius=1); V = np.array([v.co[:] for v in b.verts]); F = np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); n = len(at_)
    k = r.uniform(.55, 1.15, (n, len(V), 1)); s = np.asarray(size)[:, None, None] * r.uniform(.6, 1.1, (n, 1, 3)); s[..., 0] *= long; q = r.normal(size=(n, 4)); q /= np.linalg.norm(q, axis=1, keepdims=True); w, x, y, z = q.T
    M = np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1).reshape(n, 3, 3)
    v = (np.einsum('nij,nvj->nvi', M, V[None] * k * s) + np.asarray(at_)[:, None]).reshape(-1, 3); f = (F[None] + (np.arange(n) * len(V))[:, None, None]).reshape(-1, 3); return skin(name, v, f, mat, False)
def skin(name, v, f, mat, smooth=True):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', (v * MM).astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); me.materials.append(mat); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
# The cut is a triangle: a thick heel, a shoulder that sticks out and a thin tail. turn is how the grain runs and how the marks of the grate cross it.
SHAPES = [dict(pts=[(-106, 30), (-96, -14), (-22, -66), (12, -70), (66, -36), (114, 6), (104, 26), (20, 46), (-60, 48)], thick=68, thin=34, heel=(-60, 0), grain=-14, marks=62),
          dict(pts=[(-114, -18), (-100, -32), (-30, -42), (58, -50), (100, -34), (106, 8), (40, 62), (6, 70), (-52, 30)], thick=66, thin=32, heel=(66, -4), grain=16, marks=-58),
          dict(pts=[(-104, -38), (-60, -52), (30, -46), (112, -22), (116, -4), (50, 30), (-10, 66), (-46, 68), (-92, 12)], thick=70, thin=34, heel=(-54, 4), grain=10, marks=52),
          dict(pts=[(-116, 14), (-70, -26), (-8, -62), (34, -68), (88, -34), (104, 22), (84, 44), (4, 48), (-88, 34)], thick=64, thin=30, heel=(56, 0), grain=-10, marks=-66)]
def roast(kind, seed, cut=None):
    """One tri-tip as it comes off the fire: rubbed with salt, pepper and garlic, marked by the bars when it was turned over.
       cut: (from, to), only that slice of it, measured along x."""
    S = SHAPES[kind % len(SHAPES)]; pts = np.array(S['pts'], float); r = np.random.default_rng(seed); gx, gy = math.cos(R(S['grain'])), math.sin(R(S['grain'])); mx, my = math.cos(R(S['marks'])), math.sin(R(S['marks']))
    def flat(x, y):
        d = np.full(x.shape, 1e9); s = np.ones(x.shape); n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]; ex, ey = b - a; wx, wy = x - a[0], y - a[1]; k = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); d = np.minimum(d, (wx - ex * k) ** 2 + (wy - ey * k) ** 2)
            c1, c2, c3 = y >= a[1], y < b[1], ex * wy > ey * wx; s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        return s * np.sqrt(d)
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; far = np.hypot(x - S['heel'][0], (y - S['heel'][1]) * 1.25); T = S['thin'] + (S['thick'] - S['thin']) * step(185, 25, far); q = np.clip((flat(x, y) + 34) / 34, 0, None); e = np.abs((z - T * .46) / (T * .52)); return ((q ** 2.5 + e ** 2.5) ** (1 / 2.5) - 1) * 30
    def make():
        whole = lambda P: np.maximum(f(P), np.abs(P[..., 0] - (cut[0] + cut[1]) / 2) - (cut[1] - cut[0]) / 2) if cut else f(P)
        o = solid('roast', whole, (max(-136, cut[0] - 4) if cut else -136, -92, -8), (min(136, cut[1] + 4) if cut else 136, 92, 86), 1.1 if cut else 1.5, crust()); v, n = verts(o), normals(o); inside = -f(v); outer = 1 - step(.7, 2.2, inside); up = n[:, 2]; q = np.stack([v[:, 0] * gx + v[:, 1] * gy, (-v[:, 0] * gy + v[:, 1] * gx) * 3.6, v[:, 2] * 3.2], 1)
        seam = np.abs(rough(v * np.array([.75, 1.7, 1.7]), 58, seed + 5, 2)); mark = np.abs(((v[:, 0] * mx + v[:, 1] * my + 2.2 * rough(v, 40, seed + 15, 2) + seed * 3.1) / 23.) % 1 - .5) * 23.; mark = step(5.6, 2.9, mark + .9 * rough(v, 9, seed + 19, 2)) * step(.30, .72, up) * step(-1.1, -.25, rough(v, 46, seed + 17, 3))
        d = 3.0 * rough(v, 70, seed, 2) + 1.25 * rough(q, 26, seed + 1, 3) - 3.6 * step(.16, 0, seam) + .62 * rough(v, 5.2, seed + 2, 3) - 2.1 * mark; d *= (step(-4, 12, v[:, 2]) * .85 + .15) * outer
        v = v + n * d[:, None]; v[:, 2] = np.where(v[:, 2] < .5, .5 + .18 * (v[:, 2] - .5), v[:, 2]); put(o, v); n = normals(o); up = n[:, 2]
        burnt = .50 * rough(v, 34, seed + 7, 4, .6) * (1 - mark) + .85 * step(22, 3, v[:, 2]) + 1.35 * mark - .12 + .3 * step(.16, 0, seam); zone_(o, 'char', step(.42, 1.12, burnt) * .95)
        zone_(o, 'cut', 1 - outer); zone_(o, 'deep', inside)
        zone_(o, 'fat', step(.35, .95, rough(v * np.array([1, 1.5, 1.5]), 66, seed + 9, 4, .6)) * step(.15, .6, up) * (1 - .8 * mark) * .75); zone_(o, 'oil', step(-.7, .8, rough(v, 20, seed + 11, 4, .65)))
        w = np.clip(up, 0, 1) ** .6 + .25; w = w * (v[:, 2] > 5) * outer; w /= w.sum()
        for name, count, size, mat, long in (('pepper', 1500, (.55, 1.35), bits('pepper', '#120B08', .5), 1.2), ('garlic', 520, (.5, 1.25), bits('garlic', '#C99A5B', .45, .2), 1.), ('salt', 240, (.4, .8), bits('salt', '#EBDCC6', .3, .2), 1.), ('leaf', 110, (.7, 1.5), bits('leaf', '#2B3012', .6), 1.6)):
            count = max(8, round(count * min(1, (cut[1] - cut[0]) / 230))) if cut else count
            i = r.choice(len(v), count, p=w); s = r.uniform(*size, count); crumbs(name, v[i] + n[i] * s[:, None] * .35, s, mat, r, long)
    return group('roast%d-%d' % (kind, seed), make)

# ---------------------------------------------------------------- the fire
def ember():
    """Burned oak: black where it broke, a grey skin of ash on top, fine checks all over. Returns the material and where its checks are."""
    m, t, b = principled('ember', (.03, .03, .03, 1), .95, Specular_IOR_Level=.15); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(node(t, 'ShaderNodeNewGeometry').outputs['Normal'], s.inputs[0])
    ash = noise(t, p, 30, 7, .72); fine = noise(t, p, 260, 4, .75); bend = noise(t, p, 40, 2, .5); w = node(t, 'ShaderNodeVectorMath', operation='MULTIPLY_ADD'); t.links.new(bend.outputs['Color'], w.inputs[0]); w.inputs[1].default_value = (.014,) * 3; t.links.new(p, w.inputs[2]); v = node(t, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = 105; t.links.new(w.outputs[0], v.inputs['Vector']); line = ramp(t, v.outputs['Distance'], [(.012, (1, 1, 1, 1)), (.075, (0, 0, 0, 1))]).outputs['Color']
    k = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(s.outputs[2], k.inputs[0]); k.inputs[1].default_value = .22; t.links.new(ash.outputs['Fac'], k.inputs[2])
    a = ramp(t, k.outputs[0], [(.60, (0, 0, 0, 1)), (.68, (.25, .25, .25, 1)), (.84, (.9, .9, .9, 1))]).outputs['Color']; black = ramp(t, fine.outputs['Fac'], [(.3, hexa('#080606')), (.75, hexa('#211A17'))]).outputs['Color']; grey = ramp(t, fine.outputs['Fac'], [(.25, hexa('#8A8178')), (.7, hexa('#E6DFD5'))]).outputs['Color']
    t.links.new(mix(t, line, mix(t, a, black, grey), hexa('#070504')), b.inputs['Base Color']); h = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(line, h.inputs[0]); h.inputs[1].default_value = -.9; t.links.new(fine.outputs['Fac'], h.inputs[2]); bump(t, b, h.outputs[0], .8, .0018); return m, line
def lump(seed, div=4):
    """A broken piece of burned oak: flat breaks, blunt edges, checked across the grain like all charcoal."""
    r = np.random.default_rng(seed); b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=div, radius=1); V = np.array([v.co[:] for v in b.verts]); F = np.array([[v.index for v in f.verts] for f in b.faces]); b.free()
    n = np.concatenate([r.normal(size=(9, 3)), np.array([[1, 0, 0], [-1, 0, 0], [0, 1, .1], [0, -1, .1], [0, 0, 1], [0, 0, -1]]) + r.normal(0, .12, (6, 3))]); n /= np.linalg.norm(n, axis=1, keepdims=True); d = np.concatenate([r.uniform(.72, 1.05, 9), r.uniform(.62, .9, 6)]); k = np.clip(V @ n.T, 1e-3, None) / d; R_ = (k ** 16).sum(1) ** (-1 / 16); P = V * R_[:, None] * np.array([1.4, 1., .85])
    q = P * 30; a = np.abs(np.sin(P[:, 0] * 6.2 + 1.1 * rough(q, 30, seed + 1, 2))); c = np.abs(np.sin(P[:, 1] * 5.1 + P[:, 2] * 3.7 + 1.3 * rough(q, 26, seed + 2, 2) + 1.)); check = np.minimum(a, c * 1.25); P = P * (1 + .030 * rough(q, 15, seed, 3) - .055 * step(.20, .0, check))[:, None]; return P, F, check
def coals(wide, deep, seed, count=520, under=DEEP, glow=1., plain=False):
    """A bed of coals that repeats: what leaves on one side comes back in on the other."""
    r = np.random.default_rng(seed); m, line = ember(); t = m.node_tree; b = t.nodes['Principled BSDF']; shapes = []
    for i in range(14):
        P, F, check = lump(seed * 50 + i); o = skin('lump', P, F, m); zone_(o, 'crack', step(.22, .03, check)); shapes.append(o.data); bpy.data.objects.remove(o)
    # Hottest low down between the lumps and where the check runs deep. Ash keeps the tops dark.
    p = world_pos(t); hot = noise(t, p, 17, 3, .55); s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(node(t, 'ShaderNodeNewGeometry').outputs['Normal'], s.inputs[0]); z = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(p, z.inputs[0])
    low = node(t, 'ShaderNodeMapRange'); low.inputs['From Min'].default_value = -(under - 4) * MM; low.inputs['From Max'].default_value = -(under + 34) * MM; t.links.new(z.outputs[2], low.inputs['Value']); total = None
    for value, k in ((low.outputs[0], .56), (attr(t, 'crack'), .10), (line, .26), (s.outputs[2], -.20), (hot.outputs['Fac'], .80)):
        q = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(value, q.inputs[0]); q.inputs[1].default_value = k; q.inputs[2].default_value = 0.
        if total: t.links.new(total, q.inputs[2])
        total = q.outputs[0]
    # plain: how hot, in grey. The page gives it its color, so that it can breathe there.
    stops = [(.36, 0.), (.50, .02), (.64, .13), (.80, .42), (.95, .80), (1.08, 1.2)] if plain else [(.36, (0, 0, 0, 1)), (.52, (.10, .005, .0005, 1)), (.70, (.62, .075, .005, 1)), (.88, (1., .30, .035, 1)), (1.05, (1., .52, .12, 1))]
    c = ramp(t, total, [(a, (q, q, q, 1) if plain else q) for a, q in stops]); t.links.new(c.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.7 * glow; m.cycles.emission_sampling = 'NONE'
    n = 0
    for layer, (many, low, high) in enumerate(((count, -46, -24), (int(count * .62), -24, -2), (int(count * .16), -6, 14))):
        for _ in range(many):
            x, y = r.uniform(0, wide), r.uniform(0, deep); z = -under + r.uniform(low, high); k = min(r.gamma(5, 2.9) + 7, 34); rot = r.uniform(0, 6.28, 3); d = shapes[r.integers(len(shapes))]; n += 1
            for dx in (-wide, 0, wide):
                for dy in (-deep, 0, deep):
                    if not (-60 < x + dx < wide + 60 and -130 < y + dy < deep + 130): continue
                    o = bpy.data.objects.new('coal', d); o.location = ((x + dx) * MM, (y + dy) * MM, z * MM); o.rotation_euler = rot; o.scale = (k,) * 3; bpy.context.scene.collection.objects.link(o)
    return n

# ---------------------------------------------------------------- the grate
def iron(name='iron', h='#1B1715'):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m, t, b = principled(name, hexa(h), .46, .55, Specular_IOR_Level=.5); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; n = noise(t, p, 42, 6, .7); f = noise(t, p, 420, 3, .7)
    t.links.new(ramp(t, n.outputs['Fac'], [(.32, hexa('#0D0B0A')), (.55, hexa(h)), (.74, hexa('#4A3324'))]).outputs['Color'], b.inputs['Base Color']); t.links.new(ramp(t, n.outputs['Fac'], [(.35, (.34,) * 3 + (1,)), (.7, (.66,) * 3 + (1,))]).outputs['Color'], b.inputs['Roughness']); bump(t, b, f.outputs['Fac'], .35, .0007); return m
def grate(wide, deep, seed, pitch=23., thick=4.6, cross=250.):
    """Round bars from front to back on a few rods. It repeats both ways."""
    r = np.random.default_rng(seed); m = iron(); n = round(wide / pitch)
    for i in range(-3, n + 3):
        k = np.random.default_rng(seed + i % n); dx, dz, ra = k.normal(0, .8), k.normal(0, .35), thick + k.uniform(-.25, .25); w = k.uniform(-1.1, 1.1); x = (i + .5) * pitch + dx; y = np.linspace(-deep, 2 * deep, 7); tube('bar', [((x + w * math.sin(q / deep * 2 * math.pi + i % n)) * MM, q * MM, (-ra + dz) * MM) for q in y], ra * MM, m)
    for y in np.arange(-deep + cross / 2, 2 * deep, cross): tube('rod', [((-wide) * MM, y * MM, -(thick * 2 + 5) * MM), (2 * wide * MM, y * MM, -(thick * 2 + 5) * MM)], 5.2 * MM, m, kind='POLY')

# ---------------------------------------------------------------- light and camera
def world(low, top, power):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; g = t.nodes['Background']; s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(node(t, 'ShaderNodeTexCoord').outputs['Generated'], s.inputs[0]); t.links.new(ramp(t, s.outputs[2], [(.0, low), (.12, low), (.75, top)]).outputs['Color'], g.inputs[0]); g.inputs[1].default_value = power; return g
def sunlight(power, turn=-38., high=50., size=2.2, color=(1, .95, .86)):
    """turn: 0 is behind the pit, less than nothing is to the left."""
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.angle = R(size); l.color = color; o = bpy.data.objects.new('sun', l); a, e = R(turn), R(high); o.rotation_euler = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))).to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o
def flat_view(look, wide, w, h, tilt=TILT):
    """A camera without perspective. look in millimetres, wide: what the width of the picture shows, in millimetres."""
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc = bpy.context.scene; sc.collection.objects.link(o); sc.camera = o; c.type = 'ORTHO'; c.clip_start = .01; c.clip_end = 60; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = wide * MM; a = R(tilt); o.location = Vector(look) * MM + Vector((0, -math.cos(a), math.sin(a))) * 12; o.rotation_euler = (R(90 - tilt), 0, 0); sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
def clear(): [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
def out(path, spp, threads=4, alpha=False, bounces=8, png=False):
    sc = bpy.context.scene; cycles(spp, bounces); sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.film_transparent = alpha; i = sc.render.image_settings; i.file_format = 'PNG' if png else 'OPEN_EXR'; i.color_mode = 'RGBA' if alpha else 'RGB'
    if not png: i.color_depth = '16'
    sc.view_settings.view_transform = 'AgX' if png else 'Raw'; sc.view_settings.look = 'None'
    if png: sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('done', path, flush=True)
AMBER = hexa('#EFA92F')

if __name__ == '__main__':
    what, path, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4; clear()
    if what == 'meat':
        at(roast(0, 3), (0, 0, 0), 12); grate(460, 400, 4); world(AMBER, (.80, .88, 1, 1), .75); sunlight(4.2); flat_view((0, 0, 20), 320, wide, round(wide * .62)); out(path, spp, threads, png=True)
    if what == 'fire':
        coals(700, 400, 3, 480); world((.5, .45, .4, 1), (.9, .95, 1, 1), 1.1); flat_view((350, 200, -DEEP), 420, wide, round(wide * .5)); out(path, spp, threads, png=True)
    if what == 'look':
        coals(1100, 900, 3, 1600, glow=2.6); grate(1100, 900, 4); [at(roast(k, s), (x * MM, y * MM, 0), a) for k, s, x, y, a in ((0, 3, 240, 370, 12), (1, 8, 500, 380, -168), (2, 5, 760, 360, 24), (3, 6, 330, 200, -14), (1, 9, 610, 205, 8))]; world(AMBER, (.80, .88, 1, 1), .55); sunlight(4.2); flat_view((550, 300, 0), 1000, wide, round(wide * .42)); out(path, spp, threads, png=True)
