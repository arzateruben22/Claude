import bpy, bmesh, sys, math, os
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
src, outdir, engine = a[0], a[1], a[2]
views = a[3].split(',')
os.makedirs(outdir, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=src)
sc = bpy.context.scene
ob = bpy.data.objects['geometry_0']

if engine == 'topo':
    # topology check on an in-memory copy: weld by distance, count what's left
    bm = bmesh.new(); bm.from_mesh(ob.data)
    v0 = len(bm.verts)
    for d in (1e-6, 1e-4):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
        nm = sum(1 for e in bm.edges if not e.is_manifold); bd = sum(1 for e in bm.edges if e.is_boundary)
        seen = set(); parts = 0
        for v in bm.verts:
            if v.index in seen: continue
            parts += 1; st = [v]
            while st:
                x = st.pop()
                if x.index in seen: continue
                seen.add(x.index); st.extend(e.other_vert(x) for e in x.link_edges)
        print('WELD', d, 'verts', v0, '->', len(bm.verts), 'nonmanifold', nm, 'boundary', bd, 'parts', parts)
    for im in bpy.data.images:
        if im.packed_file:
            im.filepath_raw = os.path.join(outdir, im.name + '.png'); im.file_format = 'PNG'; im.save()
    sys.exit(0)

sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 960, 540, 100
sc.render.film_transparent = False
if engine == 'workbench':
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'SINGLE'; sh.single_color = (0.75, 0.75, 0.78)
    sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_object_outline = False
    sc.display.render_aa = 'FXAA'
else:
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.eevee.taa_render_samples = 16
    w = sc.world or bpy.data.worlds.new('W'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.55, 0.6, 0.68, 1); bg.inputs[1].default_value = 0.8
    L = bpy.data.objects['Light']; L.data.type = 'SUN'; L.data.energy = 3.5
    L.rotation_euler = (math.radians(50), 0, math.radians(30))
# ground plane
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, ob.matrix_world.translation.z - 0.1248))
g = bpy.context.active_object
gm = bpy.data.materials.new('Ground'); gm.diffuse_color = (0.18, 0.18, 0.2, 1)
gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.12, 0.12, 0.13, 1)
g.data.materials.append(gm)

cam = bpy.data.objects['Camera']; cam.data.lens = 50
tgt = bpy.data.objects.new('T', None); sc.collection.objects.link(tgt); tgt.location = (0, 0, 0)
con = cam.constraints.new('TRACK_TO'); con.target = tgt; con.track_axis = 'TRACK_NEGATIVE_Z'; con.up_axis = 'UP_Y'
R = 2.6
# azimuth degrees measured from +Y axis toward +X; elevation degrees
P = {'posY': (0, 6), 'negY': (180, 6), 'posX': (90, 4), 'negX': (270, 4),
     'q_posY': (35, 14), 'q_negY': (215, 14), 'top': (0, 89),
     'ref_front': (180, 5, 1.15), 'ref_front34': (138, 7, 1.45), 'ref_side': (90, 4, 1.7), 'ref_rear34': (42, 9, 1.5)}
for v in views:
    if v == 'pov':
        cam.constraints.clear(); cam.data.lens = 18
        cam.location = (0.05, 0.02, 0.055); cam.rotation_euler = (math.radians(84), 0, math.radians(180))
        sc.render.filepath = os.path.join(outdir, f'{engine}_{v}.png'); bpy.ops.render.render(write_still=True); print('RENDERED', v); continue
    pv = P[v]; az, el = pv[0], pv[1]; R = pv[2] if len(pv) > 2 else 2.6
    tgt.location = (0, 0, -0.03)
    az, el = math.radians(az), math.radians(el)
    cam.location = (R * math.sin(az) * math.cos(el), R * math.cos(az) * math.cos(el), R * math.sin(el))
    sc.render.filepath = os.path.join(outdir, f'{engine}_{v}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', v)
