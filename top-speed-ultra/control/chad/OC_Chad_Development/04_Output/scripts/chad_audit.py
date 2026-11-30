# OC Chad Phase 1 audit of one GLB (read-only on the input). python3 -I chad_audit.py -- <glb> <out.json> <save.blend>
import bpy, bmesh, sys, json, numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
a = sys.argv[sys.argv.index('--') + 1:]; GLB, OUTJ, OUTB = a
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
R = {'file': GLB.split('/')[-1], 'blender': bpy.app.version_string, 'objects': [], 'images': [], 'materials': []}
for o in bpy.data.objects:
    d = {'name': o.name, 'type': o.type, 'parent': o.parent.name if o.parent else None, 'rot': [round(x, 4) for x in o.rotation_euler], 'scale': [round(x, 4) for x in o.scale]}
    if o.type == 'MESH':
        me = o.data; me.calc_loop_triangles()
        co = np.array([o.matrix_world @ v.co for v in me.vertices])
        mn, mx = co.min(0), co.max(0)
        d.update(verts=len(me.vertices), tris=len(me.loop_triangles), dims=(mx - mn).round(4).tolist(), bbox_min=mn.round(4).tolist(), bbox_max=mx.round(4).tolist(),
                 uv_layers=[u.name for u in me.uv_layers], color_attrs=[c.name for c in me.color_attributes], materials=[m.name for m in me.materials])
        bm = bmesh.new(); bm.from_mesh(me)
        d['open_edges_raw'] = sum(1 for e in bm.edges if e.is_boundary)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bm.verts.ensure_lookup_table()
        d['verts_welded'] = len(bm.verts); d['open_edges_welded'] = sum(1 for e in bm.edges if e.is_boundary)
        d['nonmanifold_welded'] = sum(1 for e in bm.edges if not e.is_manifold)
        seen = set(); comps = []
        for v in bm.verts:
            if v.index in seen: continue
            st = [v]; n = 0; lo = Vector((9, 9, 9)); hi = Vector((-9, -9, -9))
            while st:
                x = st.pop()
                if x.index in seen: continue
                seen.add(x.index); n += 1
                p = o.matrix_world @ x.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
                st.extend(e.other_vert(x) for e in x.link_edges)
            comps.append((n, [round(c, 3) for c in lo], [round(c, 3) for c in hi]))
        comps.sort(key=lambda c: -c[0])
        d['components_welded'] = len(comps); d['largest_components'] = comps[:8]
        # inconsistent normals: fraction of manifold edges whose two faces disagree in winding
        bad = 0; tot = 0
        for e in bm.edges:
            if len(e.link_faces) == 2:
                tot += 1
                f1, f2 = e.link_faces
                l1 = next(l for l in f1.loops if l.edge == e); l2 = next(l for l in f2.loops if l.edge == e)
                if l1.vert == l2.vert: bad += 1
        d['winding_flips_frac'] = round(bad / max(tot, 1), 4)
        bm.free()
        # left/right symmetry about the bbox centre on the widest horizontal axis
        c = (mn + mx) / 2; kd = KDTree(len(co))
        for i, p in enumerate(co): kd.insert(p, i)
        kd.balance(); diag = float(np.linalg.norm(mx - mn)); sym = {}
        for ax in (0, 1):
            hits = 0; S = co[::max(1, len(co) // 15000)]
            for p in S:
                q = p.copy(); q[ax] = 2 * c[ax] - q[ax]
                if kd.find(q)[2] <= diag * 0.005: hits += 1
            sym['xyz'[ax]] = round(hits / len(S), 3)
        d['mirror_match_0.5pct'] = sym
    R['objects'].append(d)
for m in bpy.data.materials:
    md = {'name': m.name, 'nodes': []}
    if m.node_tree:
        for n in m.node_tree.nodes:
            nd = {'type': n.type}
            if n.type == 'TEX_IMAGE' and n.image: nd['image'] = n.image.name; nd['out_links'] = [l.to_socket.name for l in n.outputs['Color'].links] + [l.to_socket.name for l in n.outputs['Alpha'].links]
            md['nodes'].append(nd)
    R['materials'].append(md)
for im in bpy.data.images:
    R['images'].append({'name': im.name, 'size': list(im.size), 'channels': im.channels, 'colorspace': im.colorspace_settings.name, 'packed': im.packed_file is not None, 'file_format': im.file_format})
json.dump(R, open(OUTJ, 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=OUTB, compress=True)
print('AUDIT_OK', R['file'])
