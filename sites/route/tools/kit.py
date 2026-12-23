"""Marea: small things for building a town out of code. One unit is one CSS pixel of the page; up is height.
The car model and the light come from Skylark's tools next door (../../lane-board/tools/car.py)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../lane-board/tools'))
import car as auto
from car import *                                              # bpy, math, np, Vector, clip, material, box, ball, put, clear, grid_mesh ...
from mathutils import Euler, Matrix
clear(); auto.SUN = Vector((-.62, .56, .80)).normalized()                # an evening in June: the sun is low over the sea, shadows fall inland

def rgb(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return tuple(float(v) for v in np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))
MATS = {}
def flat(h, rough=.85, **v):
    key = (h, rough, tuple(sorted(v.items())))
    if key not in MATS: MATS[key] = material('m' + h[1:], Base_Color=rgb(h), Roughness=rough, **v)
    return MATS[key]
def tiles(h, row=1.3, wide=2.1, spread=.12, seam=.72, clay=False):
    """A roof covering: rows of shingles, or clay barrel tiles that run up the slope. It reads the face's own u (along) and v (up)."""
    key = ('t', h, row, wide, clay)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('roof'); m.use_nodes = True; t = m.node_tree; n = t.nodes.new; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; c = np.array(rgb(h)); uv, br = n('ShaderNodeUVMap'), n('ShaderNodeTexBrick')
    br.inputs['Color1'].default_value = (*(c * (1 + spread)), 1); br.inputs['Color2'].default_value = (*(c * (1 - spread)), 1); br.inputs['Mortar'].default_value = (*(c * seam), 1); br.inputs['Scale'].default_value = 1; br.inputs['Mortar Size'].default_value = .13; br.inputs['Mortar Smooth'].default_value = .6
    br.inputs['Brick Width'].default_value = .95 if clay else wide; br.inputs['Row Height'].default_value = row; br.offset = 0 if clay else .5; t.links.new(uv.outputs[0], br.inputs['Vector']); t.links.new(br.outputs[0], b.inputs[0]); MATS[key] = m; return m

def mesh(name, verts, faces, m, uvs=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.materials.append(m) if not isinstance(m, list) else [me.materials.append(q) for q in m]
    if uvs is not None: lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', np.array(uvs, np.float32).ravel())
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    me.update(); return put(bpy.data.objects.new(name, me))
def frame(p):
    """A face's own axes: along its lower edge, up its slope, out of it."""
    p = [Vector(q) for q in p]; e = (p[1] - p[0]).normalized(); n = e.cross(p[-1] - p[0]).normalized(); return p[0], e, n.cross(e), n
def slopes(faces, m):
    v, f, uv = [], [], []
    for p in faces:
        o, e, s, _ = frame(p); f.append(tuple(range(len(v), len(v) + len(p))))
        for q in p: q = Vector(q); v.append(q); uv.append(((q - o).dot(e), (q - o).dot(s)))
    return mesh('roof', v, f, m, uv)
def on(face, u0, u1, v0, v1, m, lift=.12, thick=.12):
    """A panel or a window lying on a slope."""
    o, e, s, n = frame(face); q = [o + e * u + s * v + n * lift for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]; w = [a - n * thick for a in q]; return mesh('panel', q + w, [(0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m)
MADE = []                                                      # everything, in the order it was made. Meshes are written directly: Blender's own operators get slow with thousands of things
def put(o): bpy.context.scene.collection.objects.link(o); MADE.append(o); return o
def solid(name, verts, faces, m, smooth=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m)
    if smooth is not None: me.polygons.foreach_set('use_smooth', smooth)
    me.update(); return put(bpy.data.objects.new(name, me))
def box(x0, x1, y0, y1, z0, z1, m, r=0):
    o = solid('box', [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = min(r, (x1 - x0) * .45, (y1 - y0) * .45, (z1 - z0) * .9); b.segments = 3
    return o
def drum(x, y, z0, z1, r, m, r2=None, n=40, smooth=True):
    r2 = r if r2 is None else r2; a = [2 * math.pi * i / n for i in range(n)]; v = [(x + r * math.cos(q), y + r * math.sin(q), z0) for q in a] + [(x + r2 * math.cos(q), y + r2 * math.sin(q), z1) for q in a]
    o = solid('drum', v, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n, 2 * n)), tuple(range(n - 1, -1, -1))], m, [smooth] * n + [False] * 2); return o
def bar(a, b, r, m, n=6):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); u = d.cross(s); q = [2 * math.pi * i / n for i in range(n)]
    return solid('bar', [tuple(e + s * r * math.cos(t) + u * r * math.sin(t)) for e in (a, b) for t in q], [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], m, [n > 5] * n + [False] * 2)
SEEDS = {}
def stone(kind, m, parts=1):
    """A ball (or a boulder) of radius 1, made once for each colour."""
    if (kind, m.name) not in SEEDS:
        import bmesh; q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=parts, radius=1); me = bpy.data.meshes.new(kind); q.to_mesh(me); q.free(); me.materials.append(m)
        if kind == 'ball': me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        SEEDS[(kind, m.name)] = me
    return put(bpy.data.objects.new(kind, SEEDS[(kind, m.name)]))
def ball(at, size, m, parts=2): o = stone('ball', m, 2); o.location = at; o.scale = size; return o
def slab(x0, x1, y0, y1, z, m, r=0): return box(min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), 0, z, m, r)
def moved(fn, x, y, z=0, big=1., turn=0.):
    i = len(MADE); out = fn(); mv = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(big, 4)
    for q in MADE[i:]: q.matrix_basis = mv @ q.matrix_basis
    return out

# ---------- what grows ----------
GREENS = ('#6E8F4C', '#587A45', '#86A05A', '#4C6B44', '#9AA873')
def crown(seed, tone, size=1.):
    """A tree from above: a heap of leaf clusters, lighter toward the light. Built once, then planted many times."""
    r = np.random.default_rng(seed); v, f, c = [], [], []; ico = stone('rock', flat('#8F8D84')).data; bpy.data.objects.remove(MADE.pop()); V = np.array([p.co for p in ico.vertices]); F = [tuple(p.vertices) for p in ico.polygons]; base = np.array(rgb(tone)); n = 74
    for i in range(n):
        a, h = i * 2.39996 + r.normal(0, .2), 1 - (i + .5) / n; q = math.sqrt(1 - h * h) * (.92 + .16 * math.sin(3 * a + seed)); k = r.uniform(.17, .29); at = np.array((q * math.cos(a) * .86, q * math.sin(a) * .86, .55 + .72 * h * r.uniform(.8, 1.08))); g = r.uniform(.72, 1.28) * (.70 + .42 * h)
        i0 = len(v); v += [tuple(p) for p in V * k * np.array((1, 1, .8)) * r.uniform(.85, 1.15, (len(V), 1)) + at]; f += [tuple(j + i0 for j in q_) for q_ in F]; c += [tuple(base * g)] * len(V)
    me = bpy.data.meshes.new('crown'); me.from_pydata(v, [], f); at = me.color_attributes.new('rgb', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.array(c, np.float32), np.ones(len(c), np.float32)].ravel())
    if 'leaf' not in MATS: m = material('leaf', Roughness=.8); a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'rgb'; m.node_tree.links.new(a.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs[0]); MATS['leaf'] = m
    me.materials.append(MATS['leaf']); return me
WOOD = {}
def tree(x, y, r, seed=0, tone=None, high=1.):
    tone = tone or GREENS[seed % len(GREENS)]; key = (seed % 4, tone)
    if key not in WOOD: WOOD[key] = crown(seed % 4, tone)
    o = put(bpy.data.objects.new('tree', WOOD[key])); o.location = (x, y, 0); o.scale = (r, r, r * high); o.rotation_euler.z = seed * 1.7; return o
def fan(seed, long=5.2):
    """One frond of a palm: a rib with leaflets on both sides, bending down."""
    r = np.random.default_rng(seed); v, f = [], []; bend = r.uniform(.055, .10); up = r.uniform(.15, .55); z = lambda d: up * d - bend * d * d
    for i in range(1, 15):
        d = long * i / 14; w = (1.55 * math.sin(math.pi * min(1, i / 14 * 1.02) ** .72) + .14) * r.uniform(.85, 1.1)
        for s in (1, -1): i0 = len(v); v += [(d - .20, 0, z(d - .2)), (d + .17, 0, z(d + .17)), (d + .62, s * w, z(d) - .30 * w)]; f.append((i0, i0 + 1, i0 + 2) if s > 0 else (i0 + 1, i0, i0 + 2))
    i0 = len(v); k = 9; v += [q for j in range(k) for q in ((long * j / (k - 1), .11, z(long * j / (k - 1)) + .03), (long * j / (k - 1), -.11, z(long * j / (k - 1)) + .03))]; f += [(i0 + 2 * j, i0 + 2 * j + 1, i0 + 2 * j + 3, i0 + 2 * j + 2) for j in range(k - 1)]; return v, f
def palm(x, y, high=15., seed=0, long=5.0):
    r = np.random.default_rng(seed + 40); green = [flat('#5F8A3E', .5), flat('#7A9A4B', .5), flat('#4B7238', .5)]; tipx, tipy = x + r.normal(0, .5), y + r.normal(0, .5)
    for i in range(17): vf = fan(seed * 31 + i, long * r.uniform(.86, 1.08)); o = mesh('frond', *vf, green[i % 3]); o.location = (tipx, tipy, high); o.rotation_euler = Euler((0, r.uniform(-.25, .30), i * 2.39996 + r.normal(0, .1)), 'XYZ')
    ball((tipx, tipy, high), (.55, .55, .5), flat('#8A7B45')); bar((x, y, 0), (tipx, tipy, high), .42, flat('#8D7F6C'), 8)

# ---------- picture ----------
def light(px_blur=1.5):
    s = bpy.context.scene; w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.84, .95, 1.16, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .30
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = math.pi * .74 / auto.SUN.z; l.angle = math.radians(1.2); l.color = (1.03, .985, .90); o = put(bpy.data.objects.new('sun', l)); o.rotation_euler = auto.SUN.to_track_quat('Z', 'Y').to_euler()
def picture(out, wide, tall, ppu, samples=64, threads=4, at=(0, 0), ground=True):
    if ground: bpy.ops.mesh.primitive_plane_add(size=4000); bpy.context.object.is_shadow_catcher = True
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = put(bpy.data.objects.new('c', c)); s.camera = o; c.type = 'ORTHO'; c.ortho_scale = max(wide, tall); c.clip_end = 2000; o.location = (at[0], at[1], 400)
    r = s.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = round(wide * ppu); r.resolution_y = round(tall * ppu); r.threads_mode = 'FIXED'; r.threads = threads; k = s.cycles; k.device = 'CPU'; k.samples = samples; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.max_bounces = 5; k.diffuse_bounces = 2; k.transparent_max_bounces = 12; k.caustics_reflective = k.caustics_refractive = False; k.pixel_filter_type = 'BLACKMAN_HARRIS'; k.filter_width = 1.3; k.use_adaptive_sampling = True; k.adaptive_threshold = .015
    v = s.view_settings; v.view_transform = 'Standard'; v.look = 'None'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out)
