"""Low Guard: five clipper guards standing in the sun, and a pair of shears, modelled in centimetres.

x = right, y = away from the camera, z = up. Each guard stands with its teeth in a strip of hair of the length it leaves,
its number facing the camera, the sun behind it, so that its own color falls on the ground in front of it.
Needs Blender as a Python module (pip install bpy) and the font M PLUS Rounded 1c Black as mplus-900.ttf beside this file.

    python guards.py <what> <out.exr> <height in px> <samples> [option=value ...]
      what: row (all five, to judge) | 0..4 (one of them) | shears | bare (the ground alone)

    The pictures of the site:
      python guards.py 2 2-down.exr 1500 56                                       standing in the hair (0 to 4)
      python guards.py 2 2-up.exr 1500 56 up=.55                                  lifted out of it (0 to 4)
      python guards.py shears shears-tall.exr 2400 40 elev=39 turn=18 open=7 frame=.6,8.2,11.5,12.3
      python guards.py shears shears.exr 1360 48 azim=60 elev=31 turn=26 open=8 frame=11.5,33,9.2,12.8
    Then pictures.py turns them into what img/ holds.
"""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
what, out, high, samples = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
opt = dict(a.split('=', 1) for a in sys.argv[5:])
num = lambda k, d: float(opt.get(k, d))
R = math.radians

STEP = 5.54                                   # from one guard to the next, when they stand in a row
LEAVES = [0, .32, .64, .95, 1.27]             # what each guard leaves, in cm: 1/8, 1/4, 3/8, 1/2 inch
# what the plate lets through: the same blue, four depths of it
PLATE = [None, (.50, .82, .985), (.21, .58, .985), (.065, .34, .97), (.012, .15, .92)]
DEPTH = (.86, .945, .99)                      # what 2 mm of its inside take away
ELEV, AZIM = num('elev', 28), num('azim', 6)  # the sun: how high, and how far round to the left behind the guards
PITCH = num('pitch', 40)                      # the camera looks down by this much
THICK = .2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- materials ----------
def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes['Principled BSDF'], m.node_tree.nodes['Material Output']

def add(t, kind, **inputs):
    n = t.nodes.new(kind)
    for k, v in inputs.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n

def plain(name, color, rough, metal=0.0, **more):
    m, t, b, o = material(name)
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m

def ground():
    m, t, b, o = material('ground')
    b.inputs['Base Color'].default_value = (.86, .86, .86, 1); b.inputs['Roughness'].default_value = .95; b.inputs['Specular IOR Level'].default_value = .1
    geo = add(t, 'ShaderNodeNewGeometry')
    a = add(t, 'ShaderNodeTexNoise', Scale=26.0, Detail=5.0, Roughness=.62)
    t.links.new(geo.outputs['Position'], a.inputs['Vector'])
    bump = add(t, 'ShaderNodeBump', Strength=.10, Distance=.02)
    t.links.new(a.outputs['Fac'], bump.inputs['Height']); t.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

def plastic(n):
    """Clear plastic with the colour inside it, so that thicker is deeper. A shadow ray goes straight through and is only
    colored: that is how the light reaches the ground without waiting for thousands of samples."""
    m, t, b, o = material('plastic-%d' % n)
    b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Roughness'].default_value = .045; b.inputs['IOR'].default_value = 1.49
    b.inputs['Transmission Weight'].default_value = 1
    way = add(t, 'ShaderNodeLightPath'); clear = add(t, 'ShaderNodeBsdfTransparent'); both = add(t, 'ShaderNodeMixShader')
    skin = [math.sqrt(v / d) for v, d in zip(PLATE[n], DEPTH)]
    b.inputs['Base Color'].default_value = (*skin, 1)
    # near its rounded edges plastic bends the light: a thin bright line beside a dark one, on the ground too
    side = add(t, 'ShaderNodeLayerWeight', Blend=.5); edge = add(t, 'ShaderNodeValToRGB'); e = edge.color_ramp.elements
    e[0].position = .30; e[0].color = (1, 1, 1, 1); e[1].position = 1; e[1].color = (.25, .3, .42, 1)
    for p, v in ((.52, 1.35), (.66, 1.5), (.80, .7)): x = e.new(p); x.color = (v, v, v, 1)
    tint = add(t, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs[0].default_value = 1; tint.inputs[7].default_value = (*skin, 1)
    t.links.new(side.outputs['Facing'], edge.inputs['Fac']); t.links.new(edge.outputs['Color'], tint.inputs[6]); t.links.new(tint.outputs[2], clear.inputs['Color'])
    t.links.new(way.outputs['Is Shadow Ray'], both.inputs[0]); t.links.new(b.outputs[0], both.inputs[1]); t.links.new(clear.outputs[0], both.inputs[2])
    t.links.new(both.outputs[0], o.inputs['Surface'])
    sigma = [-math.log(v) / THICK for v in DEPTH]; top = max(sigma)
    vol = add(t, 'ShaderNodeVolumeAbsorption'); vol.inputs['Density'].default_value = top
    vol.inputs['Color'].default_value = (*[1 - s / top for s in sigma], 1)
    t.links.new(vol.outputs[0], o.inputs['Volume'])
    return m

# ---------- shapes ----------
def arc(cx, cz, r, a0, a1, n=8):
    return [(cx + r * math.cos(R(a0 + (a1 - a0) * i / n)), cz + r * math.sin(R(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def slab(name, points, y0, y1, axis='y', bevel=.045, seg=3):
    """A flat outline with thickness. axis y: the outline is (x, z), as seen from the front. axis x: it is (y, z), from the side."""
    bm = bmesh.new()
    make = (lambda a, b, d: (a, d, b)) if axis == 'y' else (lambda a, b, d: (d, a, b))
    face = bm.faces.new([bm.verts.new(make(a, b, y0)) for a, b in points])
    push = bmesh.ops.extrude_face_region(bm, geom=[face])
    move = Vector((0, y1 - y0, 0)) if axis == 'y' else Vector((y1 - y0, 0, 0))
    bmesh.ops.translate(bm, vec=move, verts=[v for v in push['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        flat = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > R(60)]
        bmesh.ops.bevel(bm, geom=flat, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    return ob

def smooth(ob, angle=35):
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=R(angle))

def join(first, rest):
    bpy.context.view_layer.objects.active = first
    for other in rest:
        mod = first.modifiers.new('u', 'BOOLEAN'); mod.operation = 'UNION'; mod.solver = 'EXACT'; mod.object = other
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(other, do_unlink=True)
    return first

def curve(p0, p1, p2, p3, n=10):
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(1, n + 1))]

def guard(n, x):
    w, foot, top, r, tab, up = 2.3, 2.02, 5.05, .5, .86, .46
    # the plate: rounded on top, with the tab a thumb pushes to take it off
    f = .16
    line = [(-w, foot), (w, foot)] + arc(w - r, top - r, r, 0, 90) + \
        [(tab + f, top)] + [(tab + f - a, top + b) for a, b in [(f * math.sin(R(q)), f * (1 - math.cos(R(q)))) for q in (30, 60, 90)]] + \
        arc(tab - .2, top + up - .2, .2, 0, 90, 6) + arc(-tab + .2, top + up - .2, .2, 90, 180, 6) + \
        [(-tab - f + a, top + b) for a, b in [(f * math.sin(R(q)), f * (1 - math.cos(R(q)))) for q in (90, 60, 30)]] + [(-tab - f, top)] + \
        arc(-w + r, top - r, r, 90, 180)
    body = slab('guard-%d' % n, line, 0, THICK)
    L, teeth, fins = LEAVES[n], 9, []
    for i in range(teeth):
        cx = -w + .1 + (2 * w - .2) * i / (teeth - 1)
        # from the side: flush with the plate in front, a belly of the length it leaves behind, and a tip that curls back up
        b = THICK + L
        shape = [(.012, 2.26), (.012, .32)] + arc(.13, .13, .118, 180, 300, 6) + curve((.19, .03), (THICK + L * .75, .12), (b, .55), (b, 1.25)) + [(b, 1.35)] + curve((b, 1.35), (b, 2.0), (b - L * .25, 2.22), (THICK - .04, 2.26))
        fins.append(slab('fin', shape, cx - .088, cx + .088, axis='x', bevel=.05, seg=2))
    join(body, fins); smooth(body, 40)
    body.data.materials.clear(); body.data.materials.append(plastic(n))
    body.data.polygons.foreach_set('material_index', np.zeros(len(body.data.polygons), np.int32)); body.data.update(); body.location.x = x
    lean(body, x); no = number(n, x)
    for ob in (body, no): ob.location += Vector((0, math.sin(LEAN), math.cos(LEAN))) * num('up', 0)
    return body

LEAN = R(num('lean', 7))                      # it leans back a little, away from the camera
def lean(ob, x): ob.rotation_euler.x = -LEAN

def number(n, x):
    font = bpy.data.fonts.load(os.path.join(HERE, 'mplus-900.ttf'))
    c = bpy.data.curves.new('no-%d' % n, 'FONT'); c.body = str(n); c.font = font; c.size = 2.75; c.align_x = 'CENTER'; c.extrude = .006
    ob = bpy.data.objects.new('no-%d' % n, c); scene.collection.objects.link(ob)
    ob.rotation_euler = (math.pi / 2 - LEAN, 0, 0); bpy.context.view_layer.update()
    z = 2.93
    ob.location = (x, (-.056 if n == 0 else -.014) + math.sin(LEAN) * z, math.cos(LEAN) * z)
    c.materials.append(plain('ink', (.004, .005, .009), .6, Specular_IOR_Level=.25)); ob.visible_shadow = False
    return ob

def hair(n, x, seed):
    """The strip it stands in: real hairs, each a little different, cut to what this guard leaves."""
    L = LEAVES[n]
    if not L: return
    rng = np.random.default_rng(seed); count = int(num('hairs', 5200)); k = 7
    px = rng.uniform(-2.5, 2.5, count); py = rng.uniform(-.42, .62 + L * .5, count)
    # an edge that is not ruled: fewer hairs toward the border
    keep = rng.random(count) < np.clip(np.minimum.reduce([(px + 2.5) / .16, (2.5 - px) / .16, (py + .42) / .16, (.62 + L * .5 - py) / .16]), .05, 1)
    px, py = px[keep], py[keep]; count = len(px)
    long = L * rng.normal(1, .045, count) * 1.02 / math.cos(R(20))
    # they all lean the same way, and little groups lean together
    sweep = .34 + .10 * np.sin(px * 2.3 + seed) + rng.normal(0, .10, count); side = .16 * np.sin(px * 3.1 + py * 2.0 + seed) + rng.normal(0, .10, count)
    t = np.linspace(0, 1, k)[None, :]
    pos = np.zeros((count, k, 3)); bend = t ** 1.6
    pos[..., 0] = px[:, None] + side[:, None] * long[:, None] * bend
    pos[..., 1] = py[:, None] - sweep[:, None] * long[:, None] * bend
    pos[..., 2] = -.02 + long[:, None] * t * np.sqrt(np.clip(1 - (sweep[:, None] * bend) ** 2 * .5, .5, 1))
    data = bpy.data.hair_curves.new('hair-%d' % n); data.add_curves([k] * count)
    data.attributes['position'].data.foreach_set('vector', (pos + np.array([x, 0, 0])).reshape(-1).astype(np.float32))
    rad = data.attributes.get('radius') or data.attributes.new('radius', 'FLOAT', 'POINT')
    rad.data.foreach_set('value', (np.broadcast_to(np.array([1, 1, 1, .98, .92, .78, .5])[None, :], (count, k)) * rng.uniform(.0036, .0052, count)[:, None]).reshape(-1).astype(np.float32))
    ob = bpy.data.objects.new('hair-%d' % n, data); scene.collection.objects.link(ob)
    m = bpy.data.materials.get('hair')
    if not m:
        m = bpy.data.materials.new('hair'); m.use_nodes = True; t_ = m.node_tree; t_.nodes.remove(t_.nodes['Principled BSDF'])
        h = add(t_, 'ShaderNodeBsdfHairPrincipled'); h.parametrization = 'MELANIN'; h.inputs['Melanin'].default_value = .93; h.inputs['Melanin Redness'].default_value = .55; h.inputs['Roughness'].default_value = .32; h.inputs['Radial Roughness'].default_value = .42; h.inputs['Random Color'].default_value = .25
        t_.links.new(h.outputs[0], t_.nodes['Material Output'].inputs['Surface'])
    data.materials.append(m)
    return ob

# ---------- 0: no guard, the bare blade ----------
def steel():
    m, t, b, o = material('steel'); b.inputs['Metallic'].default_value = 1; b.inputs['Base Color'].default_value = (.66, .67, .69, 1)
    geo = add(t, 'ShaderNodeTexCoord'); size = add(t, 'ShaderNodeMapping'); size.inputs['Scale'].default_value = (1.2, 60, 60)
    grain = add(t, 'ShaderNodeTexNoise', Scale=3.0, Detail=4.0, Roughness=.6); t.links.new(geo.outputs['Object'], size.inputs['Vector']); t.links.new(size.outputs[0], grain.inputs['Vector'])
    r = add(t, 'ShaderNodeMapRange'); r.inputs['To Min'].default_value = .20; r.inputs['To Max'].default_value = .40; t.links.new(grain.outputs['Fac'], r.inputs['Value']); t.links.new(r.outputs[0], b.inputs['Roughness'])
    bump = add(t, 'ShaderNodeBump', Strength=.12, Distance=.004); t.links.new(grain.outputs['Fac'], bump.inputs['Height']); t.links.new(bump.outputs[0], b.inputs['Normal'])
    return m

def loft(name, rings, n=72):
    """rings: (z, half width, half depth, y of its middle, squareness)"""
    bm = bmesh.new(); all_ = []
    for z, a, b_, cy, p in rings:
        ring = []
        for i in range(n):
            q = 2 * math.pi * i / n; c, s = math.cos(q), math.sin(q)
            ring.append(bm.verts.new((a * math.copysign(abs(c) ** (2 / p), c), cy + b_ * math.copysign(abs(s) ** (2 / p), s), z)))
        all_.append(ring)
    for lo, hi in zip(all_, all_[1:]):
        for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    bm.faces.new(all_[-1]); bm.faces.new(all_[0][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); smooth(ob, 50); return ob

def blade(name, w, foot, top, teeth, long, y0, y1, taper):
    """A plate whose upper edge is cut into teeth, each a little narrower at its tip."""
    pitch = 2 * w / teeth; line = [(-w + .22, foot), (w - .22, foot), (w, foot + .22), (w, top - long)]
    for i in reversed(range(teeth)):
        cx = -w + pitch * (i + .5); a, b = pitch * .36, pitch * .22
        line += [(cx + a, top - long + .02), (cx + b + .008, top - .03), (cx + b - .012, top), (cx - b + .012, top), (cx - b - .008, top - .03), (cx - a, top - long + .02)]
    line += [(-w, top - long), (-w, foot + .22)]
    ob = slab(name, line, y0, y1, bevel=.012, seg=1); ob.data.materials.append(bpy.data.materials.get('steel') or steel())
    # ground thinner toward the tips, the way a blade is. The cut keeps both halves of the face flat
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, top - long - .35), plane_no=(0, 0, 1)); bm.to_mesh(ob.data); bm.free()
    for v in ob.data.vertices:
        k = max(0, min(1, (v.co.z - (top - long - .35)) / (long + .35))); v.co.y += k * taper * (1 if v.co.y < (y0 + y1) / 2 else 0)
    return ob

def clipper(x):
    dark = plain('body', tuple(float(v) for v in opt['body'].split(',')) if 'body' in opt else (.010, .011, .014), .30, Coat_Weight=.5, Coat_Roughness=.12)
    parts = [loft('body', [(-1, 1.78, 1.25, .95, 3.2), (0, 1.84, 1.28, .95, 3.2), (.9, 1.93, 1.22, .90, 3.3), (1.55, 2.0, 1.04, .78, 3.6), (1.95, 2.0, .88, .70, 3.8), (2.16, 1.93, .76, .68, 3.8), (2.22, 1.80, .66, .68, 3.8)])]
    parts[0].data.materials.append(dark)
    parts.append(blade('fixed', 2.3, 1.62, 5.2, 26, .52, -.04, .20, .13))
    parts.append(blade('moving', 1.95, 3.1, 5.06, 14, .50, .215, .36, .0))
    for sx in (-1, 1):
        for deep, r, m in ((.012, .20, 'steel'), (.03, .055, 'ink')):
            bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=deep, location=(sx * 1.42, -.044, 2.16), rotation=(math.pi / 2, 0, 0)); s = bpy.context.object
            if m == 'ink': s.scale = (3.0, .55, 1); s.rotation_euler.y = R(28 * sx)
            s.data.materials.append(bpy.data.materials[m] if m in bpy.data.materials else plain('ink', (.004, .005, .009), .6, Specular_IOR_Level=.25)); parts.append(s)
    whole = bpy.data.objects.new('clipper', None); scene.collection.objects.link(whole)
    for p in parts: p.parent = whole
    whole.location.x = x; lean(whole, x); no = number(0, x)
    for ob in (whole, no): ob.location += Vector((0, math.sin(LEAN), math.cos(LEAN))) * num('up', 0)

# ---------- no guard: the shears ----------
def shears(x):
    """Standing on their points, a little open. Drawn from the front, the pivot at z = 7."""
    m = bpy.data.materials.get('steel') or steel(); m2 = plain('polished', (.72, .73, .75), .10, 1.0); whole = bpy.data.objects.new('shears', None); scene.collection.objects.link(whole); open_ = R(num('open', 7))
    keys = [(-7, 0, .03, .10), (-6, 0, .17, .10), (-4, 0, .36, .11), (-2, -.01, .50, .12), (-.8, -.05, .56, .14), (0, -.16, .52, .17), (.9, -.30, .30, .24), (2, -.42, .02, .32), (3.1, -.52, -.16, .34), (4.0, -.62, -.30, .30)]
    at = lambda z, c: float(np.interp(z, [k[0] for k in keys], [k[c] for k in keys]))
    zs = [-7 + 11 * i / 60 for i in range(61)]
    soft = lambda c: [np.mean([at(z + d, c) for d in (-.6, -.4, -.2, 0, .2, .4, .6)]) if z > -6 else at(z, c) for z in zs]
    left, right, deep = soft(1), soft(2), soft(3)
    for side in (-1, 1):
        half = bpy.data.objects.new('half', None); scene.collection.objects.link(half); half.parent = whole; y = -.07 * side
        line = [(side * a, z) for a, z in zip(left, zs)] + [(side * a, z) for a, z in reversed(list(zip(right, zs)))]
        if side > 0: line = line[::-1]
        b = slab('blade', line, -.05, .05, bevel=.03, seg=2)
        for v in b.data.vertices: v.co.y = v.co.y / .05 * float(np.interp(v.co.z, zs, deep)) / 2 + y
        smooth(b, 50); b.data.materials.append(m); b.parent = half
        # the ring it ends in, one bent rod
        cx, cz, rx, rz = side * -1.34, 5.45 + (.3 if side > 0 else 0), .98, 1.30; c0 = R(-50); rod = [(side * -.34, 2.9, .13), (side * -.45, 3.6, .16)]
        for i in range(37):
            q = c0 + 2 * math.pi * i / 36; rod.append((cx + side * rx * math.cos(q), cz + rz * math.sin(q), .155 + .035 * math.sin(q) ** 2))
        def bar(points):
            c = bpy.data.curves.new('rod', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 7; c.resolution_u = 8; c.use_fill_caps = True
            s = c.splines.new('NURBS'); s.points.add(len(points) - 1); s.order_u = 4; s.use_endpoint_u = True
            for p, (a, z, r) in zip(s.points, points): p.co = (a, y, z, 1); p.radius = r
            ob = bpy.data.objects.new('rod', c); scene.collection.objects.link(ob); c.materials.append(m2); ob.parent = half
        bar(rod)
        if side > 0: bar([(cx + .30, cz + 1.25, .14), (cx + .42, cz + 1.7, .13), (cx + .36, cz + 2.1, .11), (cx + .10, cz + 2.45, .10), (cx - .1, cz + 2.55, .06)])
        half.rotation_euler.y = -side * open_; half.location.z = 7
    bpy.ops.mesh.primitive_cylinder_add(vertices=56, radius=.33, depth=.36, location=(0, 0, 7.05), rotation=(math.pi / 2, 0, 0)); s = bpy.context.object
    bv = s.modifiers.new('b', 'BEVEL'); bv.width = .05; bv.segments = 3; s.data.materials.append(plain('screw', (.05, .16, .75), .22, 1.0)); s.parent = whole
    whole.location = (x, 0, -.25); whole.rotation_euler.z = R(num('turn', 0)); whole.rotation_euler.x = -LEAN

# ---------- the light, the ground, the camera ----------
def set_up(cx, width, down, up):
    """width: cm across. down, up: cm on the picture below and above the foot of the guard."""
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0)); bpy.context.object.data.materials.append(ground())
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = num('sun', 3.9); sun.angle = R(num('soft', .8)); sun.color = (1, .985, .955)
    ob = bpy.data.objects.new('sun', sun); scene.collection.objects.link(ob)
    # it stands behind the guards, a little to the left: the light travels toward the camera and to the right
    way = Vector((math.sin(R(AZIM)) * math.cos(R(ELEV)), -math.cos(R(AZIM)) * math.cos(R(ELEV)), -math.sin(R(ELEV))))
    ob.rotation_euler = way.to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('sky'); scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.80, .90, 1.0, 1); w.node_tree.nodes['Background'].inputs[1].default_value = num('sky', .24)
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; tall = up + down
    cam.ortho_scale = max(width, tall); cam.clip_end = 1000
    ob = bpy.data.objects.new('cam', cam); scene.collection.objects.link(ob); scene.camera = ob
    p = R(PITCH); look = Vector((0, math.cos(p), -math.sin(p))); upward = Vector((0, math.sin(p), math.cos(p)))
    ob.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    ob.location = Vector((cx, 0, 0)) + upward * ((up - down) / 2) - look * 120
    scene.render.resolution_y = high; scene.render.resolution_x = round(high * width / tall)

def render():
    c = scene.cycles; scene.render.engine = 'CYCLES'; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .012
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 14; c.transmission_bounces = 12; c.transparent_max_bounces = 32; c.caustics_reflective = False; c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    scene.render.threads_mode = 'FIXED'; scene.render.threads = int(num('threads', 4))
    scene.view_settings.view_transform = 'Raw' if out.endswith('.exr') else 'Standard'
    s = scene.render.image_settings; s.file_format = 'OPEN_EXR'; s.color_mode = 'RGB'; s.color_depth = '16'
    scene.render.filepath = out; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    if what == 'row':
        clipper(-2 * STEP)
        for n in range(1, 5): guard(n, (n - 2) * STEP); hair(n, (n - 2) * STEP, n)
        set_up(0, STEP * 5, 8.2, 5.4)
    else:
        if what == '0': clipper(0)
        elif what == 'shears': shears(0)
        elif what in '1234': guard(int(what), 0); hair(int(what), 0, int(what))
        set_up(*[float(v) for v in opt['frame'].split(',')]) if what == 'shears' else set_up(.6, 8.4, 7.9, 5.1)
    render(); print('SAVED', out)
