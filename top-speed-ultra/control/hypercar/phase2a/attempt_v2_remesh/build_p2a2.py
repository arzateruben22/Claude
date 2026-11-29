# Phase 2a v2: a clean outer shell by voxel remesh. python3 build_p2a2.py -- <master copy> <out.blend> [voxel]
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]; VOX = float(a[2]) if len(a) > 2 else 0.0025
LEN_M, WIDTH_M, HALF_TRIS = 4.72, 2.02, 40000
ZMIN = -0.1248
WHEELS = [('FL', -0.266, 0.074, 1), ('FR', -0.266, 0.074, -1), ('RL', 0.310, 0.077, 1), ('RR', 0.310, 0.077, -1)]
log = []
def P(*s): print('P2A2', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
src = bpy.data.objects['geometry_0']; src.parent = None
coll = bpy.context.collection

# ---------- source: weld, debris, per-face luminance from the TRELLIS texture ----------
bm = bmesh.new(); bm.from_mesh(src.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
seen = set(); kill = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; comp = []
    while st:
        x = st.pop()
        if x.index in seen: continue
        seen.add(x.index); comp.append(x); st.extend(e.other_vert(x) for e in x.link_edges)
    if len(comp) < 30: kill.extend(comp)
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bm.faces.ensure_lookup_table(); bm.normal_update()
img = np.array(bpy.data.images['Image_0'].pixels[:], dtype=np.float32).reshape(2048, 2048, 4)
uvl = bm.loops.layers.uv.active
flum = np.zeros(len(bm.faces), dtype=np.float32)
for f in bm.faces:
    u = sum(l[uvl].uv[0] for l in f.loops) / 3; v = sum(l[uvl].uv[1] for l in f.loops) / 3
    c = img[min(2047, max(0, int(v * 2048))), min(2047, max(0, int(u * 2048)))]
    flum[f.index] = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
src_tree = BVHTree.FromBMesh(bm)
P('source faces', len(bm.faces))

# ---------- wheels out: four placeholder objects (rebuilt in 2b), pivots at the hubs ----------
def in_wheel(c):
    for name, yc, r, sx in WHEELS:
        if 0.12 < c.x * sx < 0.245 and math.hypot(c.y - yc, c.z - (ZMIN + r)) < r + 0.003: return name, yc, r
    return None
wheel_faces = {w[0]: [] for w in WHEELS}
for f in bm.faces:
    h = in_wheel(f.calc_center_median())
    if h: wheel_faces[h[0]].append(f.index)
wheel_objs = []
for name, yc, r, sx in WHEELS:
    keep = set(wheel_faces[name])
    wb = bm.copy(); wb.faces.ensure_lookup_table()
    bmesh.ops.delete(wb, geom=[f for f in wb.faces if f.index not in keep], context='FACES')
    for f in wb.faces:
        c = f.calc_center_median(); f.material_index = 0 if math.hypot(c.y - yc, c.z - (ZMIN + r)) > 0.70 * r else 1
    me = bpy.data.meshes.new('OC_Wheel_' + name); wb.to_mesh(me); wb.free()
    o = bpy.data.objects.new('OC_Wheel_' + name + '_TEMP', me); coll.objects.link(o)
    o['hub'] = (0.19 * sx, yc, ZMIN + r)
    wheel_objs.append(o)
bmesh.ops.delete(bm, geom=[bm.faces[i] for fs in wheel_faces.values() for i in fs], context='FACES')
P('wheel faces', {k: len(v) for k, v in wheel_faces.items()})

# ---------- canopy: convex hull of the greenhouse (the TRELLIS canopy is an open frame) ----------
gh = [v.co.copy() for v in bm.verts if -0.22 < v.co.y < 0.26 and v.co.z > 0.035 and abs(v.co.x) < 0.2
      and not (abs(v.co.x) < 0.05 and v.co.z > 0.112)]
hb = bmesh.new()
for p in gh: hb.verts.new(p)
bmesh.ops.convex_hull(hb, input=hb.verts[:])
bmesh.ops.delete(hb, geom=[v for v in hb.verts if not v.link_faces], context='VERTS')
# drop the hull's underside (it closes against the body below the beltline)
bmesh.ops.delete(hb, geom=[f for f in hb.faces if f.normal.z < -0.2], context='FACES')
hme = bpy.data.meshes.new('canopy_hull'); hb.to_mesh(hme)
hull_tree = BVHTree.FromBMesh(hb); hb.free()

# ---------- body + canopy -> voxel remesh ----------
bme = bpy.data.meshes.new('body_src'); bm.to_mesh(bme); bm.free()
body = bpy.data.objects.new('OC_Hypercar_Body', bme); coll.objects.link(body)
hobj = bpy.data.objects.new('hull', hme); coll.objects.link(hobj)
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True); hobj.select_set(True); bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
target = body.copy(); target.data = body.data.copy(); coll.objects.link(target); target.name = 'wrap_target'
COARSE = float(a[3]) if len(a) > 3 else 0.008
rm = body.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = COARSE; rm.adaptivity = 0.0
bpy.ops.object.modifier_apply(modifier='rm')
sm = body.modifiers.new('sm', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 4
bpy.ops.object.modifier_apply(modifier='sm')
rm = body.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = VOX; rm.adaptivity = 0.0
bpy.ops.object.modifier_apply(modifier='rm')
sw = body.modifiers.new('sw', 'SHRINKWRAP'); sw.target = target; sw.wrap_method = 'NEAREST_SURFACEPOINT'
bpy.ops.object.modifier_apply(modifier='sw')
cs = body.modifiers.new('cs', 'CORRECTIVE_SMOOTH'); cs.iterations = 3; cs.smooth_type = 'SIMPLE'; cs.use_only_smooth = True
bpy.ops.object.modifier_apply(modifier='cs')
bpy.data.objects.remove(target)
P('remeshed verts', len(body.data.vertices), 'faces', len(body.data.polygons))

# keep the largest connected shell (internal cavities come out as separate shells)
bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
seen = set(); comps = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; comp = []
    while st:
        x = st.pop()
        if x.index in seen: continue
        seen.add(x.index); comp.append(x); st.extend(e.other_vert(x) for e in x.link_edges)
    comps.append(comp)
comps.sort(key=len, reverse=True)
main_set = set(v.index for v in comps[0])
tmp = bmesh.new()
for v in comps[0]: pass
mtree = BVHTree.FromBMesh(bm)
dropped = []; kept_extra = 0
for c in comps[1:]:
    cen = sum((v.co for v in c), Vector()) / len(c)
    enclosed = 0
    for d in (Vector((0, 0, 1)), Vector((0, 0, -1)), Vector((1, 0, 0)), Vector((-1, 0, 0)), Vector((0, 1, 0)), Vector((0, -1, 0))):
        o = cen.copy(); hits = 0
        for _ in range(8):
            h = mtree.ray_cast(o, d, 3.0)
            if h[0] is None: break
            if h[2] is not None and all(v.index in main_set for v in bm.faces[h[2]].verts): hits += 1
            o = h[0] + d * 1e-4
        enclosed += hits % 2
    if enclosed >= 4 or len(c) < 200: dropped.extend(c)
    else: kept_extra += 1
bmesh.ops.delete(bm, geom=dropped, context='VERTS')
P('shells', len(comps), 'kept extra (mirrors etc.)', kept_extra)
# symmetry: keep +X, smooth lightly
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
for _ in range(3): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(body.data); bm.free()

bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body
half = sum(len(p.vertices) - 2 for p in body.data.polygons)
dec = body.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, HALF_TRIS / half)
bpy.ops.object.modifier_apply(modifier='dec')
mir = body.modifiers.new('mir', 'MIRROR'); mir.use_axis[0] = True; mir.use_clip = True; mir.use_mirror_merge = True; mir.merge_threshold = VOX * 0.5
bpy.ops.object.modifier_apply(modifier='mir')

# ---------- materials by region + smoothed source luminance ----------
def principled(name, base, metal, rough, coat=0.0, coat_r=0.03, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_r
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m, b
paint, pb = principled('OC_Paint_PearlSilver', (0.80, 0.82, 0.86), 0.35, 0.30, coat=1.0, coat_r=0.04)
nt = paint.node_tree; lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
ramp = nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.85, 0.87, 0.91, 1); ramp.color_ramp.elements[1].color = (0.62, 0.70, 0.82, 1)
nt.links.new(lw.outputs['Facing'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], pb.inputs['Base Color'])
black, _ = principled('OC_GlossBlack', (0.015, 0.015, 0.018), 0.0, 0.15, coat=1.0)
N = 512; yy, xx = np.mgrid[0:N, 0:N]; t = 32
tow = ((xx // t + yy // t) % 4 < 2); ph = np.where(tow, (xx % t) / t, (yy % t) / t); sheen = 0.55 + 0.45 * np.sin(ph * np.pi)
v_ = (0.025 + 0.06 * sheen).astype(np.float32)
cim = bpy.data.images.new('OC_CarbonTwill', N, N); cim.pixels = np.stack([v_, v_, v_ * 1.08, np.ones_like(v_)], -1).ravel().tolist(); cim.pack()
carbon, cb = principled('OC_Carbon', (0.03, 0.03, 0.033), 0.2, 0.28, coat=1.0, coat_r=0.02)
cn = carbon.node_tree; tc = cn.nodes.new('ShaderNodeTexCoord'); mp = cn.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (90, 90, 90)
ti = cn.nodes.new('ShaderNodeTexImage'); ti.image = cim; ti.projection = 'BOX'; ti.projection_blend = 0.25
cn.links.new(tc.outputs['Object'], mp.inputs['Vector']); cn.links.new(mp.outputs['Vector'], ti.inputs['Vector']); cn.links.new(ti.outputs['Color'], cb.inputs['Base Color'])
glass, _ = principled('OC_Glass_Smoked', (0.01, 0.012, 0.016), 0.0, 0.03, coat=1.0, coat_r=0.0)
tyre, _ = principled('OC_Tyre', (0.025, 0.025, 0.025), 0.0, 0.85)
rim, _ = principled('OC_Rim_ForgedBlack', (0.02, 0.02, 0.022), 0.9, 0.38)
emis, _ = principled('OC_Emissive_IceBlue', (0.02, 0.05, 0.08), 0.0, 0.3, emit=((0.25, 0.7, 1.0), 12.0)); emis.use_fake_user = True
me = body.data
for m in (paint, black, carbon, glass): me.materials.append(m)
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); bm.normal_update()
vl = np.zeros(len(bm.verts), dtype=np.float32)
for v in bm.verts:
    n = v.normal
    hit = src_tree.ray_cast(v.co + n * 0.004, -n, 0.012)
    if hit[2] is None: hit = src_tree.find_nearest(v.co)
    vl[v.index] = flum[hit[2]] if hit[2] is not None else 1.0
nbrs = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
for _ in range(6): vl = np.array([0.5 * vl[i] + 0.5 * (vl[n].mean() if n else vl[i]) for i, n in enumerate(nbrs)], dtype=np.float32)
cnt = [0, 0, 0, 0]
for f in bm.faces:
    c = f.calc_center_median(); x, y, z = abs(c.x), c.y, c.z
    hd = hull_tree.find_nearest(c)
    if z > 0.03 and hd[0] is not None and hd[3] < VOX * 2.0 and (-0.23 < y < 0.27): mi = 3
    else:
        L = np.mean([vl[v.index] for v in f.verts])
        if L > 0.40: mi = 0
        elif z < -0.07 or (y > 0.36 and z > 0.055) or (y > 0.40 and z < -0.03): mi = 2
        else: mi = 1
    f.material_index = mi; cnt[mi] += 1
bm.to_mesh(me); bm.free()
P('classes paint/black/carbon/glass', cnt)

# ---------- glass as its own object ----------
gl = body.copy(); gl.data = me.copy(); coll.objects.link(gl); gl.name = 'OC_Hypercar_Glass'; gl.data.name = 'OC_Hypercar_Glass'
for o, keep_glass in ((body, False), (gl, True)):
    b2 = bmesh.new(); b2.from_mesh(o.data)
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if (f.material_index == 3) != keep_glass], context='FACES')
    b2.to_mesh(o.data); b2.free()
for o in wheel_objs:
    o.data.materials.append(tyre); o.data.materials.append(rim)

# ---------- delete source, scale everything to metres, ground at z=0, wheel pivots at hubs ----------
for o in list(bpy.data.objects):
    if o.name in ('geometry_0', 'world'): bpy.data.objects.remove(o)
s = LEN_M / 1.0006; sx = WIDTH_M / (2 * 0.232 * s)
S = (s * sx, s, s)
parts = [body, gl] + wheel_objs
for o in parts:
    o.data.transform(__import__('mathutils').Matrix.Diagonal((*S, 1.0)))
zmin = min(min((v.co.z for v in o.data.vertices), default=0) for o in parts)
for o in parts:
    o.data.transform(__import__('mathutils').Matrix.Translation((0, 0, -zmin)))
for o in wheel_objs:
    h = Vector(o['hub']); hub = Vector((h.x * S[0], h.y * S[1], h.z * S[2] - zmin))
    o.data.transform(__import__('mathutils').Matrix.Translation(-hub)); o.location = hub; o['hub'] = tuple(hub)
for o in parts:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
for im in list(bpy.data.images):
    if im.name in ('Image_0', 'Image_1'): bpy.data.images.remove(im)
for m in list(bpy.data.materials):
    if m.users == 0 and not m.use_fake_user: bpy.data.materials.remove(m)
for me_ in list(bpy.data.meshes):
    if me_.users == 0: bpy.data.meshes.remove(me_)
for o in parts:
    o.data.calc_loop_triangles()
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    P(o.name, 'tris', len(o.data.loop_triangles), 'dims', [round(max(p[i] for p in bb) - min(p[i] for p in bb), 3) for i in range(3)], 'loc', [round(x, 3) for x in o.location])
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
P('saved', OUT)
