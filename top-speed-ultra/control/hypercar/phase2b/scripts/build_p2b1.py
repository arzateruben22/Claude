# Phase 2b-1: front intake module (five blades on hex mesh), lit splitter edge, V LED edges, headlamp blades,
# new forged wheels with tyres, discs and blue calipers. python3 build_p2b1.py -- <P2a_v3.blend> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
def P(*s): print('P2B1', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene; coll = bpy.context.collection
body = bpy.data.objects['OC_Hypercar_Body']
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(body, dg)
def front_y(x, z, back=False):
    o = Vector((x, -3.0, z)); h = tree.ray_cast(o, Vector((0, 1, 0)), 6.0)
    return h[0].y if h[0] is not None else None

# ---------- materials ----------
def pr(name, base, metal=0.0, rough=0.5, coat=0.0, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m
EMIS = pr('OC_Emissive_IceBlue', (0.02, 0.05, 0.08), rough=0.3, emit=((0.25, 0.7, 1.0), 12.0))
LAMP = pr('OC_Headlamp_IceWhite', (0.6, 0.8, 1.0), rough=0.2, emit=((0.55, 0.85, 1.0), 25.0))
CARBON = bpy.data.materials.get('OC_Carbon')
if CARBON is None:  # same twill as the body's carbon zones
    CARBON = pr('OC_Carbon', (0.03, 0.03, 0.033), metal=0.2, rough=0.28, coat=1.0)
    cim = bpy.data.images['OC_CarbonTwill']; nt = CARBON.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (19, 19, 19)
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = cim; ti.projection = 'BOX'; ti.projection_blend = 0.25
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ti.inputs['Vector']); nt.links.new(ti.outputs['Color'], b.inputs['Base Color'])
GLOSSBLK = pr('OC_GlossBlack', (0.012, 0.012, 0.014), rough=0.12, coat=1.0)
# hex mesh: generated tile -> colour + bump
N = 256; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
s3 = math.sqrt(3); cell = 32.0
q = (xx * s3 / 3 - yy / 3) / (cell / 2); r = (yy * 2 / 3) / (cell / 2)
def hexround(q, r):
    x, z = q, r; y = -x - z
    rx, ry, rz = np.round(x), np.round(y), np.round(z)
    dx, dy, dz = abs(rx - x), abs(ry - y), abs(rz - z)
    rx = np.where((dx > dy) & (dx > dz), -ry - rz, rx); rz = np.where(~((dx > dy) & (dx > dz)) & ~(dy > dz), -rx - ry, rz)
    return rx, rz
hq, hr = hexround(q, r); d = np.maximum(np.maximum(abs(q - hq), abs(r - hr)), abs((q - hq) + (r - hr)))
web = np.clip((d - 0.38) / 0.12, 0, 1).astype(np.float32)   # 1 on the web, 0 in the holes
hx = bpy.data.images.new('OC_HexMesh', N, N); hx.pixels = np.stack([web, web, web, np.ones_like(web)], -1).ravel().tolist(); hx.pack()
HEX = bpy.data.materials.new('OC_HexMesh'); HEX.use_nodes = True; nt = HEX.node_tree; hb = nt.nodes['Principled BSDF']
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (28, 28, 28)
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = hx; ti.interpolation = 'Linear'
nt.links.new(tc.outputs['UV'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ti.inputs['Vector'])
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (0.0, 0.0, 0.0, 1); mx.inputs[7].default_value = (0.06, 0.06, 0.065, 1)
nt.links.new(ti.outputs['Color'], mx.inputs[0]); nt.links.new(mx.outputs[2], hb.inputs['Base Color'])
bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6
nt.links.new(ti.outputs['Color'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], hb.inputs['Normal'])
hb.inputs['Metallic'].default_value = 0.6; hb.inputs['Roughness'].default_value = 0.4

def mesh_obj(name, verts, faces, mat, uvs=None, smooth=False, parent=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if uvs is not None:
        uvl = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices: uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new(name, me); coll.objects.link(o); me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o
def box(cx, cy, cz, sx, sy, sz):
    v = [(cx + dx * sx / 2, cy + dy * sy / 2, cz + dz * sz / 2) for dx in (-1, 1) for dy in (-1, 1) for dz in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return v, f
def ribbon_on_surface(name, pts2d, mat, width=0.012, proud=0.004, steps=40):
    """A thin emissive tube following the body's front surface through (x, z) control points."""
    xs = np.array([p[0] for p in pts2d]); zs = np.array([p[1] for p in pts2d])
    t = np.linspace(0, 1, len(pts2d)); tt = np.linspace(0, 1, steps)
    path = []
    for u in tt:
        x = float(np.interp(u, t, xs)); z = float(np.interp(u, t, zs))
        c = [front_y(x, z + dz) for dz in (-0.015, 0.0, 0.015)]; c = [q for q in c if q is not None]
        if c: path.append(Vector((x, min(c) - proud, z)))
    if len(path) > 5:
        yv = np.array([p.y for p in path]); k = 7
        ys_ = np.convolve(np.pad(yv, k // 2, mode='edge'), np.ones(k) / k, mode='valid'); ys_ = np.minimum(ys_, yv)
        for p, y_ in zip(path, ys_): p.y = float(y_)
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = width / 2; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(path) - 1)
    for i, p in enumerate(path): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); coll.objects.link(o); cu.materials.append(mat)
    return o

# ---------- front intake module ----------
X0, X1, Z0, Z1 = 0.70, 0.60, 0.15, 0.40   # half-width at the bottom / top, height range (trapezoid like the reference)
nx, nz = 48, 12
ymin_col = {}
for i in range(nx + 1):
    fx = -1 + 2 * i / nx
    col = []
    for k in range(nz + 1):
        z = Z0 + (Z1 - Z0) * k / nz; x = fx * (X0 + (X1 - X0) * k / nz); y = front_y(x, z)
        if y is not None: col.append(y)
    ymin_col[i] = min(col) if col else -2.3
ys = np.array([ymin_col[i] for i in range(nx + 1)]); ys = np.convolve(np.pad(ys, 3, mode='edge'), np.ones(7) / 7, mode='valid')
verts, faces, uvs = [], [], []
for i in range(nx + 1):
    fx = -1 + 2 * i / nx
    for k in range(nz + 1):
        z = Z0 + (Z1 - Z0) * k / nz; x = fx * (X0 + (X1 - X0) * k / nz)
        verts.append((x, ys[i] - 0.004, z)); uvs.append((x / 1.4 + 0.5, (z - Z0) / 1.4))
for i in range(nx):
    for k in range(nz):
        a_ = i * (nz + 1) + k; faces.append((a_, a_ + nz + 1, a_ + nz + 2, a_ + 1))
grille = mesh_obj('OC_Front_HexGrille', verts, faces, HEX, uvs)
def yat(x):
    i = int(round((x / X0 + 1) * nx / 2)); i = max(0, min(nx, i)); return ys[i]
# five vertical carbon blades, proud of the mesh, gently raked
blades = []
for j, fx in enumerate((-0.64, -0.32, 0.0, 0.32, 0.64)):
    x = fx * X1; yb = yat(x)
    v, f = box(x, yb + 0.012, (Z0 + Z1) / 2, 0.020, 0.05, (Z1 - Z0) + 0.02)
    blades.append(mesh_obj(f'OC_Front_Blade_{j + 1}', v, f, CARBON))
# surround: gloss-black frame bars top and bottom, and slanted sides
frame = []
for (xa, za), (xb, zb) in (((-X1, Z1), (X1, Z1)), ((-X0, Z0), (X0, Z0)), ((-X0, Z0), (-X1, Z1)), ((X0, Z0), (X1, Z1))):
    cu = bpy.data.curves.new('frame', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.014; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); pts = []
    for u in np.linspace(0, 1, 16):
        x = xa + (xb - xa) * u; z = za + (zb - za) * u; pts.append((x, yat(x) - 0.008, z))
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new('OC_Front_GrilleFrame', cu); coll.objects.link(o); cu.materials.append(GLOSSBLK); frame.append(o)

# ---------- splitter edge light ----------
pts = []
for x in np.linspace(-0.95, 0.95, 60):
    cand = [front_y(x, z) for z in (0.07, 0.09, 0.11, 0.13)]
    cand = [c for c in cand if c is not None]
    if cand: pts.append(Vector((x, min(cand) - 0.006, 0.095)))
cu = bpy.data.curves.new('OC_Splitter_Light', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.006; cu.bevel_resolution = 2
sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
ysm = np.convolve(np.pad([p.y for p in pts], 4, mode='edge'), np.ones(9) / 9, mode='valid')
for i, p in enumerate(pts): sp.points[i].co = (p.x, ysm[i], p.z, 1)
split_o = bpy.data.objects.new('OC_Splitter_Light', cu); coll.objects.link(split_o); cu.materials.append(EMIS)

# ---------- headlamp blades and V LED edges (both sides) ----------
lights = [split_o]
for sgn, side in ((1, 'L'), (-1, 'R')):
    lights.append(ribbon_on_surface(f'OC_Headlamp_{side}', [(sgn * 0.36, 0.43), (sgn * 0.60, 0.47), (sgn * 0.84, 0.56)], LAMP, width=0.018))
    lights.append(ribbon_on_surface(f'OC_DRL_V_{side}', [(sgn * 0.80, 0.53), (sgn * 0.80, 0.36), (sgn * 0.88, 0.14)], EMIS, width=0.010))

# ---------- wheels: replace the TRELLIS placeholders ----------
def revolve(profile, segs=72):
    """profile: list of (x, r) around the X axis -> verts, quad faces (closed ring)."""
    v = []; f = []; n = len(profile)
    for s in range(segs):
        th = 2 * math.pi * s / segs; c, sn = math.cos(th), math.sin(th)
        for (x, r) in profile: v.append((x, r * c, r * sn))
    for s in range(segs):
        s2 = (s + 1) % segs
        for k in range(n - 1): f.append((s * n + k, s2 * n + k, s2 * n + k + 1, s * n + k + 1))
    return v, f
TYRE = pr('OC_Tyre', (0.022, 0.022, 0.024), rough=0.82)
RIM = pr('OC_Rim_ForgedBlack', (0.018, 0.018, 0.02), metal=0.85, rough=0.32, coat=0.5)
DISC = pr('OC_BrakeDisc', (0.32, 0.32, 0.33), metal=1.0, rough=0.38)
CAL = pr('OC_Caliper_Blue', (0.01, 0.10, 0.85), metal=0.1, rough=0.25, coat=1.0)
CHROME = pr('OC_Chrome', (0.9, 0.9, 0.92), metal=1.0, rough=0.08)
new_wheels = []
for old in [o for o in bpy.data.objects if o.name.startswith('OC_Wheel_')]:
    name = old.name.replace('_TEMP', ''); hub = Vector(old['hub_m']) if 'hub_m' in old else old.location.copy()
    front = 'F' in name.split('_')[-1][:1]; out = 1 if hub.x > 0 else -1
    R = 0.361 if front else 0.378; W = 0.27 if front else 0.33; Rr = 0.292 if front else 0.305   # 21"/22" rims
    bpy.data.objects.remove(old)
    xo, xi = out * W / 2, -out * W / 2
    prof = [(xi, Rr), (xi * 1.02, Rr + 0.03), (xi * 0.98, R - 0.03), (xi * 0.85, R - 0.004), (xi * 0.5, R), (xo * 0.5, R), (xo * 0.85, R - 0.004), (xo * 0.98, R - 0.03), (xo * 1.02, Rr + 0.03), (xo, Rr)]
    v, f = revolve(prof); tyre = mesh_obj(name, v, f, TYRE, smooth=True)
    tyre.location = hub
    # rim barrel + lip
    v, f = revolve([(xi * 0.95, Rr - 0.006), (xo * 0.95, Rr - 0.006), (xo * 0.98, Rr + 0.004)])
    barrel = mesh_obj(name + '_Barrel', v, f, RIM, smooth=True, parent=tyre)
    # ten forged spokes (double-five), concave toward the hub
    sp_v, sp_f = [], []
    for kk in range(10):
        th = 2 * math.pi * kk / 10 + (0.06 if kk % 2 else -0.06)
        for seg in range(6):
            r0 = 0.07 + (Rr - 0.085) * seg / 6; r1 = 0.07 + (Rr - 0.085) * (seg + 1) / 6
            w0 = 0.034 - 0.012 * seg / 6; w1 = 0.034 - 0.012 * (seg + 1) / 6
            x0 = xo * 0.70 - out * 0.035 * (1 - seg / 6); x1 = xo * 0.70 - out * 0.035 * (1 - (seg + 1) / 6)
            c, s_ = math.cos(th), math.sin(th); tc_, ts_ = -s_, c
            base = len(sp_v)
            for (rr, ww, xx_) in ((r0, w0, x0), (r1, w1, x1)):
                for dx in (-0.014, 0.014):
                    for dw in (-1, 1):
                        sp_v.append((xx_ + dx * out, rr * c + dw * ww / 2 * tc_, rr * s_ + dw * ww / 2 * ts_))
            q_ = [base + i for i in range(8)]
            sp_f += [(q_[0], q_[1], q_[5], q_[4]), (q_[2], q_[6], q_[7], q_[3]), (q_[0], q_[4], q_[6], q_[2]), (q_[1], q_[3], q_[7], q_[5])]
    spokes = mesh_obj(name + '_Spokes', sp_v, sp_f, RIM, parent=tyre)
    v, f = revolve([(xo * 0.62 - out * 0.04, 0.0), (xo * 0.62 - out * 0.035, 0.075), (xo * 0.62 - out * 0.05, 0.085)], segs=36)
    hubc = mesh_obj(name + '_Hub', v, f, RIM, smooth=True, parent=tyre)
    v, f = revolve([(xo * 0.62 - out * 0.028, 0.0), (xo * 0.62 - out * 0.03, 0.028)], segs=6)
    nut = mesh_obj(name + '_CentreLock', v, f, CHROME, parent=tyre)
    dr = 0.200 if front else 0.190
    v, f = revolve([(xo * 0.15 - 0.017, 0.10), (xo * 0.15 - 0.017, dr), (xo * 0.15 + 0.017, dr), (xo * 0.15 + 0.017, 0.10)], segs=64)
    disc = mesh_obj(name + '_Disc', v, f, DISC, parent=tyre)
    # caliper: an arc block at the top-front of the disc; NOT parented to the spinning wheel (it only steers)
    cv, cf = [], []; segs = 10; a0, a1 = math.radians(95), math.radians(150)
    for i in range(segs + 1):
        th = a0 + (a1 - a0) * i / segs
        for (rr, xx_) in ((dr - 0.07, xo * 0.15 - 0.045), (dr + 0.018, xo * 0.15 - 0.045), (dr + 0.018, xo * 0.15 + 0.045), (dr - 0.07, xo * 0.15 + 0.045)):
            cv.append((xx_, rr * math.cos(th) * -1 * -1 * (1), 0))
            cv[-1] = (xx_, -rr * math.sin(th - math.pi / 2), rr * math.cos(th - math.pi / 2))
    for i in range(segs):
        for k in range(4):
            k2 = (k + 1) % 4; cf.append((i * 4 + k, i * 4 + k2, (i + 1) * 4 + k2, (i + 1) * 4 + k))
    cf += [(0, 1, 2, 3)[::-1], tuple(segs * 4 + k for k in range(4))]
    cal = mesh_obj(name.replace('Wheel', 'Caliper'), cv, cf, CAL)
    cal.location = hub
    tyre['hub_m'] = tuple(round(x, 4) for x in hub); tyre['spin_axis'] = 'X'; tyre['steers'] = front
    cal['follows'] = name; cal['steers'] = front; cal['spins'] = False
    new_wheels.append(tyre)

for o in coll.objects:
    if o.type == 'CURVE': o.data.use_fill_caps = True
P('front parts', len(blades), 'blades,', len(lights), 'lights; wheels', [w.name for w in new_wheels])
def tris(o):
    if o.type == 'MESH': o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles(); n = len(m.loop_triangles); return n
tot = sum(tris(o) for o in coll.objects if o.type in ('MESH', 'CURVE'))
P('total tris', tot, 'objects', len([o for o in coll.objects if o.type in ('MESH', 'CURVE')]))
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
