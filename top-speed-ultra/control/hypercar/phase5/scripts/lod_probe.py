# Phase 5 probe (2026-11-30): how far the TRELLIS body shell decimates, measured.
#   python3 lod_probe.py <P4.blend> <out.json>
# Reads a COPY in memory only (never saves the .blend). For the body (OC_Hypercar_Body + door_L + door_R):
#   1. weld the UV-seam duplicates (1e-5 m); 2. find the faces that can be seen from outside (ray casts from each
#   face toward 48 directions, both sides: a face no ray escapes from is a hidden inner layer); 3. decimate the
#   seen shell (collapse) to a list of triangle targets; 4. measure each target's deviation from the seen shell
#   (nearest-surface distance, both ways, mm).
import bpy, bmesh, sys, json, math, random, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=src)
names = ['OC_Hypercar_Body', 'door_L', 'door_R']
objs = [bpy.data.objects[n] for n in names]
bm = bmesh.new()
for o in objs:
    me = o.data.copy(); me.transform(o.matrix_world)
    bm.from_mesh(me)
bmesh.ops.triangulate(bm, faces=bm.faces)
raw = len(bm.faces)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
welded_v, welded_f = len(bm.verts), len(bm.faces)
tree = BVHTree.FromBMesh(bm, epsilon=0.0)

# 48 directions on the sphere (Fibonacci)
N = 48
dirs = []
for i in range(N):
    y = 1 - 2 * (i + 0.5) / N; r = math.sqrt(max(0, 1 - y * y)); a = i * math.pi * (3 - math.sqrt(5))
    dirs.append(Vector((math.cos(a) * r, y, math.sin(a) * r)))
t0 = time.time(); seen = []; hidden = 0
EPS = 0.002
for f in bm.faces:
    c = f.calc_center_median(); n = f.normal; vis = False
    for d in dirs:
        s = 1.0 if d.dot(n) >= 0 else -1.0            # leave from the side of the face the ray points away from
        hit = tree.ray_cast(c + n * (EPS * s), d, 12.0)
        if hit[0] is None: vis = True; break
    if vis: seen.append(f)
    else: hidden += 1
t_vis = time.time() - t0
# keep the seen faces plus one ring (so no pinholes open where a face was only grazed)
keep = set(seen)
for f in seen:
    for e in f.edges:
        for g in e.link_faces: keep.add(g)
drop = [f for f in bm.faces if f not in keep]
bmesh.ops.delete(bm, geom=drop, context='FACES')
shell_f = len(bm.faces)
shell = bpy.data.meshes.new('shell'); bm.to_mesh(shell); bm.free()
ob = bpy.data.objects.new('shell', shell); bpy.context.scene.collection.objects.link(ob)
ref_bm = bmesh.new(); ref_bm.from_mesh(shell); ref_tree = BVHTree.FromBMesh(ref_bm)
ref_pts = [v.co.copy() for v in ref_bm.verts]
random.seed(7); ref_s = random.sample(ref_pts, min(20000, len(ref_pts)))

def stats(d):
    d.sort(); n = len(d)
    return {'mean_mm': round(1000 * sum(d) / n, 2), 'p95_mm': round(1000 * d[int(n * 0.95)], 2), 'max_mm': round(1000 * d[-1], 2)}
res = {'source_tris': raw, 'welded': {'verts': welded_v, 'tris': welded_f}, 'hidden_tris': hidden, 'seen_tris': len(seen), 'shell_tris': shell_f, 'vis_seconds': round(t_vis, 1), 'lods': []}
for target in [90000, 60000, 40000, 25000, 14000, 8000, 4000]:
    o2 = ob.copy(); o2.data = shell.copy(); bpy.context.scene.collection.objects.link(o2)
    m = o2.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, target / shell_f); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o2.evaluated_get(dg))
    b2 = bmesh.new(); b2.from_mesh(me); bmesh.ops.triangulate(b2, faces=b2.faces); t2 = BVHTree.FromBMesh(b2)
    fwd = [(ref_tree.find_nearest(v.co)[3] or 0.0) for v in b2.verts]            # LOD vertex -> the shell
    back = [(t2.find_nearest(p)[3] or 0.0) for p in ref_s]                        # shell sample -> the LOD
    # open (boundary) edges: holes the collapse may have widened
    b2.edges.ensure_lookup_table(); open_e = sum(1 for e in b2.edges if len(e.link_faces) == 1)
    res['lods'].append({'target': target, 'tris': len(b2.faces), 'verts': len(b2.verts), 'open_edges': open_e, 'lod_to_shell': stats(fwd), 'shell_to_lod': stats(back)})
    b2.free(); bpy.data.objects.remove(o2)
json.dump(res, open(out, 'w'), indent=1)
print(json.dumps(res, indent=1))
