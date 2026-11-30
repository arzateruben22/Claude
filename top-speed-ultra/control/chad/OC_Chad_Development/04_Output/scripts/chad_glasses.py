# OC Chad Phase 4b: chunky square black acetate sunglasses (separate object) over the baked ones.
# python3 -I chad_glasses.py -- <OC_Chad_V2_P3.blend> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a
def P(*s): print('GL', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC); coll = bpy.context.collection
body = bpy.data.objects['Chad_Body']
XO, Z0, Z1 = 0.0855, 1.6905, 1.7450          # outer half-width, bottom, top (m)
BR, XI, ZL0, ZL1 = 0.0105, 0.0745, 1.6965, 1.7345   # bridge half-width, lens outer x, lens bottom/top
YF = lambda x: -0.1037 + 1.6 * x * x + 1.4 * max(0.0, abs(x) - 0.066) ** 1.3 * 6   # wrap, 2 mm proud; end pieces turn back to the hinges
DEPTH = 0.0065
def rrect(x0, x1, z0, z1, r, n=6):
    pts = []
    for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
        for i in range(n + 1):
            t = math.radians(a0 + 90 * i / n); pts.append((cx + r * math.cos(t), cz + r * math.sin(t)))
    return pts
def lens_poly(sgn):
    cx = sgn * (BR + XI) / 2; zc = (ZL0 + ZL1) / 2; h = (ZL1 - ZL0) / 2
    pts = rrect(BR, XI, ZL0, ZL1, 0.009) if sgn > 0 else rrect(-XI, -BR, ZL0, ZL1, 0.009)
    return [(cx + (x - cx) * (1 + 0.07 * (z - zc) / h), z) for x, z in pts]
def mat(name, base, metal, rough, coat=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.02
    return m
ACE = mat('Chad_Glasses_BlackAcetate', (0.002, 0.002, 0.0025), 0.0, 0.38, coat=0.10)
ACE.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.18
LEN = mat('Chad_Glasses_SmokeLens', (0.004, 0.0045, 0.006), 0.0, 0.10, coat=0.4)
RIV = mat('Chad_Glasses_SilverRivet', (0.85, 0.86, 0.88), 1.0, 0.12)
root = bpy.data.objects.new('Chad_Sunglasses', None); coll.objects.link(root)
root['attach'] = 'head bone (Phase 5)'; root['note'] = 'separate object; the baked frames stay under it (fixed-eyewear variant)'

# ---------- frame front: a 2D curve with two lens holes, extruded, then bent to the wrap ----------
cu = bpy.data.curves.new('frame2d', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
cu.extrude = DEPTH / 2; cu.bevel_depth = 0.0012; cu.bevel_resolution = 2
outer = rrect(-XO, XO, Z0, Z1, 0.011)
# a gentle dip over the nose on the bottom edge
outer = [(x, z + (0.0055 * math.exp(-(x / 0.012) ** 2) if z < (Z0 + Z1) / 2 else 0.0)) for x, z in outer]
for poly in (outer, lens_poly(1), lens_poly(-1)):
    sp = cu.splines.new('POLY'); sp.points.add(len(poly) - 1)
    for i, (x, z) in enumerate(poly): sp.points[i].co = (x, z, 0, 1)
    sp.use_cyclic_u = True
fo = bpy.data.objects.new('frame2d', cu); coll.objects.link(fo)
bpy.context.view_layer.objects.active = fo; bpy.ops.object.select_all(action='DESELECT'); fo.select_set(True)
bpy.ops.object.convert(target='MESH')
fr = bpy.context.active_object; fr.name = 'Chad_Glasses_Frame'
for v in fr.data.vertices:   # curve plane (x, z_in_y, depth_in_z) -> world (x, wrap + depth, z)
    x, zz, d = v.co.x, v.co.y, v.co.z
    v.co = Vector((x, YF(x) + DEPTH / 2 - d, zz))
fr.data.materials.clear(); fr.data.materials.append(ACE)
for p in fr.data.polygons: p.use_smooth = True
fr.parent = root

# ---------- lenses ----------
for sgn, sd in ((1, 'L'), (-1, 'R')):
    poly = lens_poly(sgn)
    bm = bmesh.new()
    vs = [bm.verts.new((x, YF(x) + DEPTH * 0.55, z)) for x, z in poly]; bm.faces.new(vs)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1)
    me = bpy.data.meshes.new('lens'); bm.to_mesh(me); bm.free()
    lo = bpy.data.objects.new(f'Chad_Glasses_Lens_{sd}', me); coll.objects.link(lo); me.materials.append(LEN); lo.parent = root

# ---------- temples: thick bars from the hinges back over the ears, with a hook ----------
for sgn, sd in ((1, 'L'), (-1, 'R')):
    path = []
    for t in np.linspace(0, 1, 16):
        y = YF(XO) + 0.004 + (0.010 - (YF(XO) + 0.004)) * t
        x = sgn * (XO - 0.0035 - 0.004 * t)
        z = 1.7330 - 0.006 * t - (0.020 * max(0.0, (t - 0.82) / 0.18) ** 1.5)
        path.append((x, y, z))
    tc = bpy.data.curves.new('temple', 'CURVE'); tc.dimensions = '3D'; tc.use_fill_caps = True
    sp = tc.splines.new('POLY'); sp.points.add(len(path) - 1)
    for i, p in enumerate(path): sp.points[i].co = (*p, 1)
    prof = bpy.data.curves.new('tprof', 'CURVE'); ps = prof.splines.new('POLY'); ps.points.add(3)
    for i, (px, py) in enumerate(((-0.0026, -0.0060), (0.0026, -0.0060), (0.0026, 0.0060), (-0.0026, 0.0060))): ps.points[i].co = (px, py, 0, 1)
    ps.use_cyclic_u = True
    po = bpy.data.objects.new('tprof', prof); coll.objects.link(po)
    tc.bevel_mode = 'OBJECT'; tc.bevel_object = po
    to = bpy.data.objects.new(f'Chad_Glasses_Temple_{sd}', tc); coll.objects.link(to); tc.materials.append(ACE)
    bpy.context.view_layer.objects.active = to; bpy.ops.object.select_all(action='DESELECT'); to.select_set(True)
    bpy.ops.object.convert(target='MESH'); bpy.data.objects.remove(po)
    to = bpy.context.active_object; to.parent = root
    for p in to.data.polygons: p.use_smooth = True
    # silver rivets on the front corners
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0022, depth=0.0016, location=(sgn * (XO - 0.007), YF(XO - 0.007) - 0.0006, Z1 - 0.0075), rotation=(math.radians(90), 0, 0))
    rv = bpy.context.active_object; rv.name = f'Chad_Glasses_Rivet_{sd}'; rv.data.materials.append(RIV); rv.parent = root
    bpy.ops.mesh.primitive_cube_add(size=1, location=(sgn * (XO - 0.0072), YF(XO - 0.0072) - 0.0006, Z1 - 0.0075))
    rb = bpy.context.active_object; rb.scale = (0.0065, 0.0010, 0.0016); rb.name = f'Chad_Glasses_RivetBar_{sd}'; rb.data.materials.append(RIV); rb.parent = root

# ---------- clipping test against the body ----------
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(body, dg)
bad = 0; tot = 0; mind = 9; per = {}; mats = {}
for o in [c for c in root.children if c.type == 'MESH']:
    for v in o.data.vertices:
        p = o.matrix_world @ v.co; tot += 1
        loc, nrm, idx, dist = tree.find_nearest(p)
        if loc is None: continue
        mat_name = body.data.materials[body.data.polygons[idx].material_index].name
        if 'Sunglasses' in mat_name: continue     # touching the baked glasses is fine (they're covered)
        mind = min(mind, dist)
        if (p - loc).dot(nrm) < 0:
            bad += 1; per[o.name] = per.get(o.name, 0) + 1; mats[mat_name] = mats.get(mat_name, 0) + 1
tris = 0
for o in root.children:
    if o.type == 'MESH': o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
P('inside by part', per, 'against', mats)
P('glasses objects', len(root.children), 'tris', tris, '| verts inside skin/hair:', bad, 'of', tot, '| min gap to skin/hair (m):', round(mind, 4))
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
