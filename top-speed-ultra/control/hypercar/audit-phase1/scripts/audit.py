import bpy, bmesh, json, sys, os
from mathutils import Vector, kdtree

src = sys.argv[sys.argv.index('--') + 1]
out = sys.argv[sys.argv.index('--') + 2]
bpy.ops.wm.open_mainfile(filepath=src)
R = {'blender': bpy.app.version_string, 'file_version': list(bpy.data.version),
     'scenes': [s.name for s in bpy.data.scenes], 'unit': bpy.context.scene.unit_settings.system,
     'scale_length': bpy.context.scene.unit_settings.scale_length, 'objects': []}
dg = bpy.context.evaluated_depsgraph_get()
tot = 0
for o in bpy.data.objects:
    d = {'name': o.name, 'type': o.type, 'parent': o.parent.name if o.parent else None,
         'loc': [round(v, 4) for v in o.location], 'rot': [round(v, 4) for v in o.rotation_euler],
         'scale': [round(v, 4) for v in o.scale], 'modifiers': [m.type for m in o.modifiers],
         'collections': [c.name for c in o.users_collection], 'hidden': o.hide_render}
    if o.type == 'MESH':
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        tris = len(me.loop_triangles); tot += tris
        ws = [o.matrix_world @ v.co for v in me.vertices]
        mn = Vector([min(p[i] for p in ws) for i in range(3)]); mx = Vector([max(p[i] for p in ws) for i in range(3)])
        d.update(verts=len(me.vertices), faces=len(me.polygons), tris=tris,
                 bbox_min=[round(v, 4) for v in mn], bbox_max=[round(v, 4) for v in mx],
                 dims=[round(v, 4) for v in (mx - mn)], uv_layers=[u.name for u in me.uv_layers],
                 color_attrs=[a.name for a in me.color_attributes],
                 materials=[m.name if m else None for m in o.data.materials])
        # topology
        bm = bmesh.new(); bm.from_mesh(me)
        d['non_manifold_edges'] = sum(1 for e in bm.edges if not e.is_manifold)
        d['boundary_edges'] = sum(1 for e in bm.edges if e.is_boundary)
        d['loose_parts'] = None
        try:
            import collections
            seen = set(); parts = 0
            for v in bm.verts:
                if v.index in seen: continue
                parts += 1; st = [v]
                while st:
                    x = st.pop()
                    if x.index in seen: continue
                    seen.add(x.index)
                    st.extend(e.other_vert(x) for e in x.link_edges)
            d['loose_parts'] = parts
        except Exception as e:
            d['loose_parts'] = str(e)
        bm.free()
        # symmetry across each axis through bbox centre: % verts with a mirror match within tol
        c = (mn + mx) / 2
        kd = kdtree.KDTree(len(ws))
        for i, p in enumerate(ws): kd.insert(p, i)
        kd.balance()
        diag = (mx - mn).length
        sym = {}
        for ax in range(3):
            for tol_f in (0.005, 0.02):
                tol = diag * tol_f; hit = 0; step = max(1, len(ws) // 20000); n = 0
                for p in ws[::step]:
                    q = p.copy(); q[ax] = 2 * c[ax] - q[ax]
                    _, _, dist = kd.find(q); n += 1
                    if dist <= tol: hit += 1
                sym['xyz'[ax] + '@' + str(tol_f)] = round(hit / max(n, 1), 3)
        d['mirror_match'] = sym
        o.evaluated_get(dg).to_mesh_clear()
    R['objects'].append(d)
R['total_tris'] = tot
R['materials'] = []
for m in bpy.data.materials:
    md = {'name': m.name, 'users': m.users, 'nodes': []}
    if m.use_nodes:
        for n in m.node_tree.nodes:
            nd = {'type': n.type}
            if n.type == 'TEX_IMAGE' and n.image: nd['image'] = n.image.name
            if n.type == 'BSDF_PRINCIPLED':
                for k in ('Base Color', 'Metallic', 'Roughness', 'Emission Strength'):
                    if k in n.inputs:
                        i = n.inputs[k]
                        nd[k] = (list(i.default_value)[:3] if hasattr(i.default_value, '__len__') else round(i.default_value, 3)) if not i.is_linked else 'linked'
            md['nodes'].append(nd)
    R['materials'].append(md)
R['images'] = [{'name': i.name, 'size': list(i.size), 'packed': i.packed_file is not None,
                'packed_bytes': i.packed_file.size if i.packed_file else 0, 'filepath': i.filepath,
                'source': i.source, 'colorspace': i.colorspace_settings.name} for i in bpy.data.images]
R['packed_other'] = {k: [x.name for x in getattr(bpy.data, k) if getattr(x, 'packed_file', None)]
                     for k in ('fonts', 'sounds', 'volumes')}
R['texts'] = [t.name for t in bpy.data.texts]
R['cameras'] = [c.name for c in bpy.data.cameras]; R['lights'] = [l.name for l in bpy.data.lights]
R['armatures'] = [a.name for a in bpy.data.armatures]; R['actions'] = [a.name for a in bpy.data.actions]
R['node_groups'] = [g.name for g in bpy.data.node_groups]
R['libraries'] = [l.filepath for l in bpy.data.libraries]
json.dump(R, open(out, 'w'), indent=1)
print('AUDIT_OK', tot)
