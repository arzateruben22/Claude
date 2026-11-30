# Phase 2b-2: side intakes, sill/skirt light lines, rear hex fascia, red tail blades, three exhausts, lit diffuser fins,
# tall wing on swan necks (old TRELLIS wing removed). python3 build_p2b2.py -- <P2b1.blend> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
def P(*s): print('P2B2', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
coll = bpy.context.collection; body = bpy.data.objects['OC_Hypercar_Body']

# ---------- remove the old low TRELLIS wing (above the deck, behind the cabin) ----------
bm = bmesh.new(); bm.from_mesh(body.data)
old = [f for f in bm.faces if (lambda c: (c.y > 1.70 and c.z > 0.875) or (c.y > 1.75 and c.z > 0.80 and abs(c.x) > 0.70))(f.calc_center_median())]
bmesh.ops.delete(bm, geom=old, context='FACES'); bm.to_mesh(body.data); bm.free()
P('old wing faces removed', len(old))
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(body, dg)
def hit(o, d):
    h = tree.ray_cast(Vector(o), Vector(d), 6.0); return h[0]
def side_x(y, z, sgn):   # outer surface x on side sgn
    h = hit((2.0 * sgn, y, z), (-sgn, 0, 0)); return h.x if h is not None else None
def rear_y(x, z):
    h = hit((x, 3.0, z), (0, -1, 0)); return h.y if h is not None else None

M = bpy.data.materials
EMIS, HEX, CARBON, GLOSS, CHROME = M['OC_Emissive_IceBlue'], M['OC_HexMesh'], M['OC_Carbon'], M['OC_GlossBlack'], M['OC_Chrome']
for n_ in HEX.node_tree.nodes:
    if n_.type == 'MIX': n_.inputs[7].default_value = (0.16, 0.16, 0.17, 1)
def pr(name, base, metal=0.0, rough=0.5, coat=0.0, emit=None):
    m = M.get(name) or M.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m
TAIL = pr('OC_TailLight_Red', (0.3, 0.0, 0.0), rough=0.2, emit=((1.0, 0.04, 0.03), 18.0))
TITAN = pr('OC_Exhaust_Titanium', (0.25, 0.24, 0.26), metal=1.0, rough=0.25)
SOOT = pr('OC_Exhaust_Inner', (0.01, 0.01, 0.01), rough=0.9)

def mesh_obj(name, verts, faces, mat, uvs=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if uvs is not None:
        uvl = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices: uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new(name, me); coll.objects.link(o); me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o
def tube(name, pts, mat, r=0.006, shape='round'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2 if shape == 'round' else 0
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); coll.objects.link(o); cu.materials.append(mat); return o
def smooth1(v, k=7):
    v = np.array(v, dtype=float); return np.convolve(np.pad(v, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
def box(cx, cy, cz, sx, sy, sz):
    v = [(cx + dx * sx / 2, cy + dy * sy / 2, cz + dz * sz / 2) for dx in (-1, 1) for dy in (-1, 1) for dz in (-1, 1)]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]

# ---------- side: triangular intake panel + sill and skirt lines, both sides ----------
TRI = [(-0.30, 0.42), (0.92, 0.38), (0.92, 0.78)]   # (y, z): front tip, rear-bottom, rear-top
for sgn, sd in ((1, 'L'), (-1, 'R')):
    n = 20; verts, faces, uvs = [], [], []
    A, B, C = [Vector((0, *p)) for p in TRI]
    idx = {}
    for i in range(n + 1):
        for j in range(n + 1 - i):
            p = A + (B - A) * (i / n) + (C - A) * (j / n)
            cs = [side_x(p.y + dy, p.z + dz, sgn) for dy in (-0.02, 0, 0.02) for dz in (-0.02, 0, 0.02)]
            cs = [q for q in cs if q is not None]
            x = max(cs, key=lambda q: q * sgn) if cs else sgn * 0.95
            idx[(i, j)] = len(verts); verts.append((x + sgn * 0.004, p.y, p.z)); uvs.append((p.y, p.z))
    for i in range(n):
        for j in range(n - i):
            f1 = (idx[(i, j)], idx[(i + 1, j)], idx[(i, j + 1)]); faces.append(f1 if sgn > 0 else f1[::-1])
            if (i + 1, j + 1) in idx:
                f2 = (idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]); faces.append(f2 if sgn > 0 else f2[::-1])
    mesh_obj(f'OC_SideIntake_{sd}', verts, faces, HEX, uvs)
    edge = []
    for (p0, p1) in ((TRI[0], TRI[1]), (TRI[1], TRI[2]), (TRI[2], TRI[0])):
        for u in np.linspace(0, 1, 18):
            y = p0[0] + (p1[0] - p0[0]) * u; z = p0[1] + (p1[1] - p0[1]) * u; x = side_x(y, z, sgn)
            if x is not None: edge.append((x + sgn * 0.008, y, z))
    tube(f'OC_SideIntake_Frame_{sd}', edge + edge[:1], GLOSS, r=0.012)
    for name, z, y0, y1, prd in (('Sill', 0.30, -0.95, 0.92, 0.006), ('Skirt', 0.11, -0.95, 1.00, 0.006)):
        pts = []
        for y in np.linspace(y0, y1, 50):
            c = [side_x(y, z + dz, sgn) for dz in (-0.01, 0, 0.01)]; c = [q for q in c if q is not None]
            if c: pts.append([max(c, key=lambda q: q * sgn) + sgn * prd, y, z])
        xs = smooth1([p[0] for p in pts], 9)
        xs = [max(a_, b_) if sgn > 0 else min(a_, b_) for a_, b_ in zip(xs, [p[0] for p in pts])]
        tube(f'OC_{name}Light_{sd}', [(xs[k], p[1], p[2]) for k, p in enumerate(pts)], EMIS, r=0.005)

# ---------- rear hex fascia over the noisy relief ----------
XF, ZF0, ZF1 = 0.92, 0.40, 0.72
nx, nz = 48, 10
cols = []
for i in range(nx + 1):
    x = -XF + 2 * XF * i / nx
    c = [rear_y(x, ZF0 + (ZF1 - ZF0) * k / nz) for k in range(nz + 1)]; c = [q for q in c if q is not None]
    cols.append(max(c) if c else 2.3)
ys = smooth1(cols, 7)
verts, faces, uvs = [], [], []
for i in range(nx + 1):
    x = -XF + 2 * XF * i / nx
    for k in range(nz + 1):
        z = ZF0 + (ZF1 - ZF0) * k / nz; verts.append((x, ys[i] + 0.004, z)); uvs.append((x / 1.4 + 0.5, z / 1.4))
for i in range(nx):
    for k in range(nz):
        a_ = i * (nz + 1) + k; faces.append((a_, a_ + 1, a_ + nz + 2, a_ + nz + 1))
mesh_obj('OC_Rear_HexFascia', verts, faces, HEX, uvs)
def yat(x):
    i = int(round((x + XF) / (2 * XF) * nx)); return ys[max(0, min(nx, i))]
tube('OC_Rear_FasciaFrame', [(x, yat(x) + 0.010, ZF1) for x in np.linspace(-XF, XF, 30)], GLOSS, r=0.012)
tube('OC_Rear_FasciaFrameLow', [(x, yat(x) + 0.010, ZF0) for x in np.linspace(-XF, XF, 30)], GLOSS, r=0.012)
# red tail blades, swept, just above the fascia; a thin centre bar joins them
for sgn, sd in ((1, 'L'), (-1, 'R')):
    pts = [(sgn * x, yat(sgn * x) + 0.012, 0.80 - 0.07 * ((x - 0.12) / 0.8) ** 1.5) for x in np.linspace(0.12, 0.92, 24)]
    tube(f'OC_TailBlade_{sd}', pts, TAIL, r=0.011)
tube('OC_TailBar_Centre', [(x, yat(x) + 0.012, 0.80) for x in np.linspace(-0.12, 0.12, 6)], TAIL, r=0.004)
# three exhausts, centre-low in the fascia
for k, x in enumerate((-0.17, 0.0, 0.17)):
    segs = 32; r_out, r_in = 0.058, 0.048; y0 = yat(x) - 0.10; y1 = yat(x) + 0.025; z = 0.45
    v, f = [], []
    for s in range(segs):
        th = 2 * math.pi * s / segs; c, sn = math.cos(th), math.sin(th)
        for (yy, rr) in ((y0, r_out), (y1, r_out), (y1, r_in), (y0, r_in)): v.append((x + rr * c * 1.15, yy, z + rr * sn))
    for s in range(segs):
        s2 = (s + 1) % segs
        for q in range(3): f.append((s * 4 + q, s2 * 4 + q, s2 * 4 + q + 1, s * 4 + q + 1))
    mesh_obj(f'OC_Exhaust_{k + 1}', v, f, TITAN, smooth=True)
    vb, fb = box(x, y0 + 0.02, z, 0.11, 0.01, 0.10); mesh_obj(f'OC_Exhaust_{k + 1}_Inner', vb, fb, SOOT)

# ---------- diffuser: six carbon fins with ice-blue rear edges ----------
for k, x in enumerate((-0.66, -0.42, -0.18, 0.18, 0.42, 0.66)):
    yr = max([q for q in (rear_y(x, z) for z in (0.12, 0.18, 0.24)) if q is not None] or [2.3])
    L_, H0, H1 = 0.50, 0.32, 0.12
    v = [(x - 0.008, yr - L_, H1 + 0.01), (x - 0.008, yr + 0.03, 0.11), (x - 0.008, yr + 0.03, H0), (x - 0.008, yr - L_, H1 + 0.06),
         (x + 0.008, yr - L_, H1 + 0.01), (x + 0.008, yr + 0.03, 0.11), (x + 0.008, yr + 0.03, H0), (x + 0.008, yr - L_, H1 + 0.06)]
    f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    mesh_obj(f'OC_Diffuser_Fin_{k + 1}', v, f, CARBON)
    tube(f'OC_Diffuser_FinLight_{k + 1}', [(x, yr + 0.034, 0.12), (x, yr + 0.034, H0 - 0.01)], EMIS, r=0.0045)

# ---------- tall wing on swan necks ----------
def airfoil(chord, thick, n=16):
    up, lo = [], []
    for i in range(n + 1):
        t = i / n; yt = 5 * thick * (0.2969 * math.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1015 * t ** 4)
        camber = 0.06 * thick * 4 * t * (1 - t) * 3
        up.append((t * chord, camber + yt)); lo.append((t * chord, camber - yt))
    return up + lo[::-1][1:-1]
WX, WZ, WY0, CH, AOA = 0.88, 1.13, 1.90, 0.32, math.radians(9)
prof = airfoil(CH, 0.11); m = len(prof); v, f = [], []
for xi, x in enumerate(np.linspace(-WX, WX, 25)):
    sweep = 0.03 * (abs(x) / WX) ** 2
    for (u, w) in prof:
        yy = WY0 + sweep + u * math.cos(AOA) + w * math.sin(AOA); zz = WZ - u * math.sin(AOA) + w * math.cos(AOA) + 0.02 * (abs(x) / WX) ** 2
        v.append((x, yy, zz))
for xi in range(24):
    for k in range(m):
        k2 = (k + 1) % m; f.append((xi * m + k, xi * m + k2, (xi + 1) * m + k2, (xi + 1) * m + k))
f.append(tuple(range(m))[::-1]); f.append(tuple(24 * m + k for k in range(m)))
wing = mesh_obj('OC_Wing_Main', v, f, CARBON, smooth=True)
for sgn, sd in ((1, 'L'), (-1, 'R')):
    x = sgn * (WX + 0.006)
    ep = [(WY0 - 0.04, WZ - 0.09), (WY0 + CH + 0.05, WZ - 0.11), (WY0 + CH + 0.08, WZ + 0.10), (WY0 + 0.04, WZ + 0.07)]
    vv = [(x - 0.005, a_, b_) for a_, b_ in ep] + [(x + 0.005, a_, b_) for a_, b_ in ep]
    ff = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    mesh_obj(f'OC_Wing_Endplate_{sd}', vv, ff, CARBON)
    # swan neck: from the rear deck, up and over, down onto the wing's top surface
    xn = sgn * 0.40
    deck = hit((xn, 1.62, 1.05), (0, 0, -1)); zd = deck.z if deck is not None else 0.85
    pts = [(xn, 1.60, zd - 0.01), (xn, 1.70, zd + 0.12), (xn, 1.82, WZ + 0.09), (xn, 1.93, WZ + 0.08), (xn, WY0 + 0.10, WZ + 0.025)]
    cu = bpy.data.curves.new(f'OC_Wing_SwanNeck_{sd}', 'CURVE'); cu.dimensions = '3D'; cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]; bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    prof_c = bpy.data.curves.new('neckprof', 'CURVE'); ps = prof_c.splines.new('POLY'); ps.points.add(3)
    for i, (px, py) in enumerate(((-0.012, -0.035), (0.012, -0.035), (0.012, 0.035), (-0.012, 0.035))): ps.points[i].co = (px, py, 0, 1)
    ps.use_cyclic_u = True
    po = bpy.data.objects.new('neckprof', prof_c); coll.objects.link(po); po.hide_render = True; po.hide_viewport = True
    cu.bevel_mode = 'OBJECT'; cu.bevel_object = po
    o = bpy.data.objects.new(f'OC_Wing_SwanNeck_{sd}', cu); coll.objects.link(o); cu.materials.append(CARBON)

dg = bpy.context.evaluated_depsgraph_get(); tot = 0
for o in coll.objects:
    if o.type in ('MESH', 'CURVE') and not o.hide_render:
        mm = o.evaluated_get(dg).to_mesh(); mm.calc_loop_triangles(); tot += len(mm.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
P('total tris', tot)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
