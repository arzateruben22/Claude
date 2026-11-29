# Phase 2a v3: keep the source surface; game scale; texture-guided PBR; separate wheels; glass canopy.
# python3 build_p2a3.py -- <master copy> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
LEN_M, WIDTH_M, ZMIN = 4.72, 2.02, -0.1248
WHEELS = [('FL', -0.266, 0.074, 1), ('FR', -0.266, 0.074, -1), ('RL', 0.310, 0.077, 1), ('RR', 0.310, 0.077, -1)]
def P(*s): print('P2A3', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
body = bpy.data.objects['geometry_0']; body.parent = None; coll = bpy.context.collection
mat0 = body.data.materials[0]
s = LEN_M / 1.0006; sx = WIDTH_M / (2 * 0.232 * s); S = Matrix.Diagonal((s * sx, s, s, 1.0))
def to_m(p): return Vector((p[0] * s * sx, p[1] * s, (p[2] - ZMIN) * s))

# ---------- wheels: cut faces inside each wheel cylinder into their own object ----------
bm = bmesh.new(); bm.from_mesh(body.data); bm.faces.ensure_lookup_table()
assign = {}
for f in bm.faces:
    c = f.calc_center_median()
    for name, yc, r, sxn in WHEELS:
        if 0.12 < c.x * sxn < 0.245 and math.hypot(c.y - yc, c.z - (ZMIN + r)) < r + 0.003: assign[f.index] = name; break
wheels = []
for name, yc, r, sxn in WHEELS:
    wb = bm.copy(); wb.faces.ensure_lookup_table()
    bmesh.ops.delete(wb, geom=[f for f in wb.faces if assign.get(f.index) != name], context='FACES')
    me = bpy.data.meshes.new('OC_Wheel_' + name); wb.to_mesh(me); wb.free()
    o = bpy.data.objects.new('OC_Wheel_' + name, me); coll.objects.link(o)
    hub = to_m((0.19 * sxn, yc, ZMIN + r))
    me.transform(S); me.transform(Matrix.Translation((0, 0, -ZMIN * s)))
    me.transform(Matrix.Translation(-hub)); o.location = hub
    o['hub_m'] = tuple(round(x, 4) for x in hub); o['spin_axis'] = 'X'; o['steers'] = name.startswith('F')
    wheels.append(o)
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in assign], context='FACES')

# ---------- glass canopy: convex hull of the greenhouse, nudged 6 mm outward ----------
gh = [v.co.copy() for v in bm.verts if -0.17 < v.co.y < 0.21 and v.co.z > 0.05 and abs(v.co.x) < 0.2
      and not (abs(v.co.x) < 0.05 and v.co.z > 0.112)]
bm.to_mesh(body.data); bm.free()
hb = bmesh.new()
for p in gh: hb.verts.new(p)
bmesh.ops.convex_hull(hb, input=hb.verts[:])
bmesh.ops.delete(hb, geom=[v for v in hb.verts if not v.link_faces], context='VERTS')
hb.normal_update()
bmesh.ops.delete(hb, geom=[f for f in hb.faces if f.normal.z < -0.2], context='FACES')
bmesh.ops.subdivide_edges(hb, edges=hb.edges[:], cuts=4, use_grid_fill=True)
bmesh.ops.triangulate(hb, faces=hb.faces[:])
hb.normal_update()
for _ in range(8): bmesh.ops.smooth_vert(hb, verts=[v for v in hb.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
hb.normal_update()
for v in hb.verts: v.co += v.normal * 0.0013
gme = bpy.data.meshes.new('OC_Hypercar_Glass'); hb.to_mesh(gme); hb.free()
glass_o = bpy.data.objects.new('OC_Hypercar_Glass', gme); coll.objects.link(glass_o)
for me in (body.data, gme):
    me.transform(S); me.transform(Matrix.Translation((0, 0, -ZMIN * s)))
body.name = 'OC_Hypercar_Body'; body.data.name = 'OC_Hypercar_Body'
for o in list(bpy.data.objects):
    if o.name == 'world': bpy.data.objects.remove(o)

# ---------- materials: the TRELLIS texture as a mask between pearl silver and black/carbon ----------
nt = mat0.node_tree; N = nt.nodes; Lk = nt.links
tex = next(n for n in N if n.type == 'TEX_IMAGE' and n.image and n.image.name == 'Image_0')
rtex = next(n for n in N if n.type == 'TEX_IMAGE' and n.image and n.image.name == 'Image_1')
sepc = next(n for n in N if n.type == 'SEPARATE_COLOR')
old = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
N.remove(old)
mat0.name = 'OC_Body_TexGuided'
bw = N.new('ShaderNodeRGBToBW'); Lk.new(tex.outputs['Color'], bw.inputs['Color'])
mask = N.new('ShaderNodeMapRange'); mask.interpolation_type = 'SMOOTHSTEP'
mask.inputs['From Min'].default_value = 0.30; mask.inputs['From Max'].default_value = 0.55
Lk.new(bw.outputs['Val'], mask.inputs['Value'])
# paint: pearl silver, facing tint to ice blue
pnt = N.new('ShaderNodeBsdfPrincipled')
pnt.inputs['Metallic'].default_value = 0.35; pnt.inputs['Roughness'].default_value = 0.28
pnt.inputs['Coat Weight'].default_value = 1.0; pnt.inputs['Coat Roughness'].default_value = 0.04
lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
ramp = N.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.85, 0.87, 0.91, 1); ramp.color_ramp.elements[1].color = (0.62, 0.70, 0.82, 1)
Lk.new(lw.outputs['Facing'], ramp.inputs['Fac']); Lk.new(ramp.outputs['Color'], pnt.inputs['Base Color'])
# dark: gloss black, carbon twill in the lower aero, wing and diffuser zones (object space, metres)
n_ = 512; yy, xx = np.mgrid[0:n_, 0:n_]; t = 32
tow = ((xx // t + yy // t) % 4 < 2); ph = np.where(tow, (xx % t) / t, (yy % t) / t); sh = 0.55 + 0.45 * np.sin(ph * np.pi)
v_ = (0.025 + 0.06 * sh).astype(np.float32)
cim = bpy.data.images.new('OC_CarbonTwill', n_, n_); cim.pixels = np.stack([v_, v_, v_ * 1.08, np.ones_like(v_)], -1).ravel().tolist(); cim.pack()
tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (19, 19, 19)
ct = N.new('ShaderNodeTexImage'); ct.image = cim; ct.projection = 'BOX'; ct.projection_blend = 0.25
Lk.new(tc.outputs['Object'], mp.inputs['Vector']); Lk.new(mp.outputs['Vector'], ct.inputs['Vector'])
sxyz = N.new('ShaderNodeSeparateXYZ'); Lk.new(tc.outputs['Object'], sxyz.inputs['Vector'])
def cmp(src, op, val):
    m = N.new('ShaderNodeMath'); m.operation = op; Lk.new(src, m.inputs[0]); m.inputs[1].default_value = val; return m.outputs[0]
def op2(x, y, op):
    m = N.new('ShaderNodeMath'); m.operation = op; Lk.new(x, m.inputs[0]); Lk.new(y, m.inputs[1]); return m.outputs[0]
Y, Z = sxyz.outputs['Y'], sxyz.outputs['Z']
lower = cmp(Z, 'LESS_THAN', 0.26)
wing = op2(cmp(Y, 'GREATER_THAN', 1.70), cmp(Z, 'GREATER_THAN', 0.85), 'MULTIPLY')
diff = op2(cmp(Y, 'GREATER_THAN', 1.89), cmp(Z, 'LESS_THAN', 0.45), 'MULTIPLY')
cmask = op2(op2(lower, wing, 'MAXIMUM'), diff, 'MAXIMUM')
blk = N.new('ShaderNodeBsdfPrincipled'); blk.inputs['Coat Weight'].default_value = 1.0; blk.inputs['Coat Roughness'].default_value = 0.03
mixc = N.new('ShaderNodeMix'); mixc.data_type = 'RGBA'
mixc.inputs[6].default_value = (0.012, 0.012, 0.014, 1); Lk.new(ct.outputs['Color'], mixc.inputs[7]); Lk.new(cmask, mixc.inputs[0])
Lk.new(mixc.outputs[2], blk.inputs['Base Color'])
rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.12; rr.inputs['To Max'].default_value = 0.45
Lk.new(sepc.outputs['Green'], rr.inputs['Value']); Lk.new(rr.outputs['Result'], blk.inputs['Roughness'])
blk.inputs['Metallic'].default_value = 0.1
mixs = N.new('ShaderNodeMixShader'); Lk.new(mask.outputs['Result'], mixs.inputs['Fac'])
Lk.new(blk.outputs['BSDF'], mixs.inputs[1]); Lk.new(pnt.outputs['BSDF'], mixs.inputs[2])
Lk.new(mixs.outputs['Shader'], out.inputs['Surface'])
for o in wheels:
    o.data.materials.clear(); o.data.materials.append(mat0)   # rims/tyres keep the textured look until 2b rebuilds them
gm = bpy.data.materials.new('OC_Glass_Smoked'); gm.use_nodes = True
gb = gm.node_tree.nodes['Principled BSDF']
gb.inputs['Base Color'].default_value = (0.002, 0.003, 0.006, 1); gb.inputs['Roughness'].default_value = 0.02
gb.inputs['Coat Weight'].default_value = 1.0; gb.inputs['Alpha'].default_value = 0.97
try: gm.surface_render_method = 'BLENDED'
except Exception: gm.blend_method = 'BLEND'
gme.materials.append(gm)
em = bpy.data.materials.new('OC_Emissive_IceBlue'); em.use_nodes = True; eb = em.node_tree.nodes['Principled BSDF']
eb.inputs['Base Color'].default_value = (0.02, 0.05, 0.08, 1); eb.inputs['Emission Color'].default_value = (0.25, 0.7, 1.0, 1)
eb.inputs['Emission Strength'].default_value = 12.0; em.use_fake_user = True
for o in [glass_o]:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
for m in list(bpy.data.materials):
    if m.users == 0 and not m.use_fake_user: bpy.data.materials.remove(m)
for o in [body, glass_o] + wheels:
    o.data.calc_loop_triangles(); bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    P(o.name, 'tris', len(o.data.loop_triangles), 'dims', [round(max(p[i] for p in bb) - min(p[i] for p in bb), 3) for i in range(3)], 'loc', [round(x, 3) for x in o.location])
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
