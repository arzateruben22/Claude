# Phase 2a: body cleanup, symmetry, real scale, glass split, procedural PBR materials.
# Usage: python3 build_p2a.py -- <master copy .blend> <out .blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
LEN_M, WIDTH_M, TARGET_HALF_TRIS = 4.72, 2.02, 50000
bpy.ops.wm.open_mainfile(filepath=SRC)
ob = bpy.data.objects['geometry_0']
me = ob.data
log = []

# ---------- 1. weld UV-seam splits, drop debris ----------
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.ensure_lookup_table()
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
log.append(f'weld+debris: verts {len(bm.verts)} faces {len(bm.faces)} (removed {len(kill)} debris verts)')

# ---------- 2. classify faces from the TRELLIS texture + geometry ----------
img = np.array(bpy.data.images['Image_0'].pixels[:], dtype=np.float32).reshape(2048, 2048, 4)
uvl = bm.loops.layers.uv.active
bm.faces.ensure_lookup_table(); bm.normal_update()
tree = BVHTree.FromBMesh(bm)
WHEELS = [(-0.266, 0.074), (0.310, 0.077)]  # (y centre, radius) in source units; contacts measured in the audit
ZMIN = -0.1248
def lum_of(f):
    u = sum(l[uvl].uv[0] for l in f.loops) / len(f.loops); v = sum(l[uvl].uv[1] for l in f.loops) / len(f.loops)
    c = img[min(2047, max(0, int(v * 2048))), min(2047, max(0, int(u * 2048)))]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def sees_out(f, dirs):
    c = f.calc_center_median()
    return any(tree.ray_cast(c + d * 4e-3, d, 5.0)[0] is None for d in dirs)
MAT = {'paint': 0, 'black': 1, 'carbon': 2, 'glass': 3, 'tyre': 4, 'rim': 5, 'interior': 6}
counts = {k: 0 for k in MAT}
for f in bm.faces:
    c = f.calc_center_median(); x, y, z = abs(c.x), c.y, c.z
    cls = None
    for yc, r in WHEELS:
        zc = ZMIN + r; d = math.hypot(y - yc, z - zc)
        if 0.12 < x < 0.24 and d < r + 0.003:
            cls = 'tyre' if d > 0.70 * r else 'rim'; break
    if cls is None:
        L = lum_of(f)
        if L > 0.42: cls = 'paint'
        else:
            canopy = (-0.22 < y < 0.26) and z > 0.035 and x < 0.2
            cabin = (-0.22 < y < 0.26) and -0.06 < z <= 0.035 and x < 0.17
            if canopy:
                sx_ = 1 if c.x >= 0 else -1
                cls = 'glass' if sees_out(f, (Vector((0, 0, 1)), Vector((sx_, 0, 0)), Vector((sx_, 0, 0.7)).normalized())) else 'interior'
            elif cabin and not sees_out(f, (Vector((0, 0, 1)), Vector((1 if c.x >= 0 else -1, 0, 0)))): cls = 'interior'
            elif z < -0.065 or (y > 0.36 and z > 0.055): cls = 'carbon'
            else: cls = 'black'
    f.material_index = MAT[cls]; counts[cls] += 1
# majority filter: 2 passes over edge neighbours to remove speckle
for _ in range(2):
    new = {}
    for f in bm.faces:
        nb = [g.material_index for e in f.edges for g in e.link_faces if g is not f]
        if nb:
            best = max(set(nb), key=nb.count)
            if nb.count(best) > len(nb) / 2 and best != f.material_index: new[f] = best
    for f, m in new.items(): f.material_index = m
counts = {k: sum(1 for f in bm.faces if f.material_index == i) for k, i in MAT.items()}
# smooth the panel surfaces: verts whose faces are all paint; then the rear relief (rebuilt in 2b)
panel = [v for v in bm.verts if v.link_faces and all(f.material_index == 0 for f in v.link_faces) and not v.is_boundary]
for _ in range(12): bmesh.ops.smooth_vert(bm, verts=panel, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
rear0 = [v for v in bm.verts if v.co.y > 0.40 and -0.075 < v.co.z < 0.06 and abs(v.co.x) < 0.205 and not v.is_boundary]
for _ in range(20): bmesh.ops.smooth_vert(bm, verts=rear0, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
log.append(f'panel verts smoothed {len(panel)}, rear relief {len(rear0)}')
log.append('classes: ' + str(counts)); print('P2A', log[-1], flush=True)

# ---------- 3. symmetry: keep the +X (driver) half, mirror it ----------
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
bm.to_mesh(me); bm.free()
idx = np.zeros(len(me.polygons), dtype=np.int32); me.polygons.foreach_get('material_index', idx)

# ---------- 4. materials ----------
def principled(name, base, metal, rough, coat=0.0, coat_r=0.03, emit=None, alpha=1.0, trans=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_r
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    if trans: b.inputs['Transmission Weight'].default_value = trans
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    return m, b
paint, pb = principled('OC_Paint_PearlSilver', (0.80, 0.82, 0.86), 0.35, 0.32, coat=1.0, coat_r=0.05)
# subtle pearl: facing-angle tint from cool white to ice blue
nt = paint.node_tree; lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
ramp = nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.84, 0.86, 0.90, 1); ramp.color_ramp.elements[1].color = (0.62, 0.70, 0.82, 1)
nt.links.new(lw.outputs['Facing'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], pb.inputs['Base Color'])
black, _ = principled('OC_GlossBlack', (0.015, 0.015, 0.018), 0.0, 0.12, coat=1.0)
# carbon twill: a generated 512 tile, box-projected on object coords (glTF bake comes in Phase 5)
N = 512; yy, xx = np.mgrid[0:N, 0:N]; t = 32
tow = ((xx // t + yy // t) % 4 < 2)  # 2x2 twill
ph = np.where(tow, (xx % t) / t, (yy % t) / t); sheen = 0.55 + 0.45 * np.sin(ph * np.pi)
v = (0.025 + 0.06 * sheen).astype(np.float32)
px = np.stack([v, v, v * 1.08, np.ones_like(v)], -1).ravel()
cim = bpy.data.images.new('OC_CarbonTwill', N, N); cim.pixels = px.tolist(); cim.pack()
carbon, cb = principled('OC_Carbon', (0.03, 0.03, 0.033), 0.2, 0.28, coat=1.0, coat_r=0.02)
cn = carbon.node_tree; tc = cn.nodes.new('ShaderNodeTexCoord'); mp = cn.nodes.new('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (90, 90, 90)
ti = cn.nodes.new('ShaderNodeTexImage'); ti.image = cim; ti.projection = 'BOX'; ti.projection_blend = 0.25
cn.links.new(tc.outputs['Object'], mp.inputs['Vector']); cn.links.new(mp.outputs['Vector'], ti.inputs['Vector'])
cn.links.new(ti.outputs['Color'], cb.inputs['Base Color'])
glass, gb = principled('OC_Glass_Smoked', (0.02, 0.025, 0.03), 0.0, 0.03, coat=0.0)
tyre, _ = principled('OC_Tyre', (0.025, 0.025, 0.025), 0.0, 0.85)
rim, _ = principled('OC_Rim_ForgedBlack', (0.02, 0.02, 0.022), 0.9, 0.38)
interior, _ = principled('OC_Interior_Alcantara', (0.03, 0.03, 0.032), 0.0, 0.9)
emis, _ = principled('OC_Emissive_IceBlue', (0.02, 0.05, 0.08), 0.0, 0.3, emit=((0.25, 0.7, 1.0), 12.0))  # used by Phase 2b parts
me.materials[0] = paint
for m in (black, carbon, glass, tyre, rim, interior): me.materials.append(m)
me.polygons.foreach_set('material_index', idx); me.update()
emis.use_fake_user = True

# ---------- 5. decimate the half, mirror, smooth the rear relief ----------
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
half_tris = sum(len(p.vertices) - 2 for p in me.polygons)
dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, TARGET_HALF_TRIS / half_tris); dec.use_symmetry = False
bpy.ops.object.modifier_apply(modifier='dec')
mir = ob.modifiers.new('mir', 'MIRROR'); mir.use_axis[0] = True; mir.use_clip = True; mir.use_mirror_merge = True; mir.merge_threshold = 1e-4
bpy.ops.object.modifier_apply(modifier='mir')
bm = bmesh.new(); bm.from_mesh(me)
rear = [v for v in bm.verts if v.co.y > 0.40 and -0.075 < v.co.z < 0.06 and abs(v.co.x) < 0.205 and not v.is_boundary]
for _ in range(6): bmesh.ops.smooth_vert(bm, verts=rear, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
log.append(f'rear relief smoothed: {len(rear)} verts')
bm.to_mesh(me); bm.free()

# ---------- 6. real-world scale, ground at z=0, glass split, smoothing ----------
s = LEN_M / 1.0006; bodyw = 2 * 0.232 * s; sx = WIDTH_M / bodyw
ob.scale = (s * sx, s, s); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
zmin = min(v.co.z for v in me.vertices)
ob.location.z -= zmin; bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
ob.parent = None
for o in list(bpy.data.objects):
    if o.name == 'world': bpy.data.objects.remove(o)
ob.name = 'OC_Hypercar_Body'; me.name = 'OC_Hypercar_Body'
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(60))
gl = ob.copy(); gl.data = me.copy(); bpy.context.collection.objects.link(gl)
for o, keep_glass in ((ob, False), (gl, True)):
    b2 = bmesh.new(); b2.from_mesh(o.data)
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if (f.material_index == 3) != keep_glass], context='FACES')
    b2.to_mesh(o.data); b2.free()
gl.name = 'OC_Hypercar_Glass'; gl.data.name = 'OC_Hypercar_Glass'
for im in list(bpy.data.images):
    if im.name in ('Image_0', 'Image_1'): bpy.data.images.remove(im)
for m in list(bpy.data.materials):
    if m.users == 0 and not m.use_fake_user: bpy.data.materials.remove(m)
dg = bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
    if o.type == 'MESH':
        mm = o.data; mm.calc_loop_triangles()
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        dims = [max(p[i] for p in bb) - min(p[i] for p in bb) for i in range(3)]
        log.append(f'{o.name}: tris {len(mm.loop_triangles)} dims {[round(d, 3) for d in dims]} m')
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print('\n'.join('P2A ' + l for l in log))
