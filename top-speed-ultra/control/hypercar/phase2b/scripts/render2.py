# Studio renders scaled to whatever car is in the file. python3 render2.py -- <blend> <outdir> <prefix> <engine> <views>
import bpy, sys, math, os
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
src, outdir, prefix, engine, views = a[0], a[1], a[2], a[3], a[4].split(',')
os.makedirs(outdir, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=src)
sc = bpy.context.scene
meshes = [o for o in sc.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
L = mx.y - mn.y; ctr = (mn + mx) / 2
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 960, 540, 100
for o in list(sc.objects):
    if o.type == 'LIGHT': bpy.data.objects.remove(o)
if engine == 'workbench':
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'SINGLE'; sh.single_color = (0.75, 0.75, 0.78); sh.show_cavity = True
else:
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24
    try: sc.eevee.use_raytracing = True
    except Exception: pass
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('Studio'); sc.world = w; w.use_nodes = True; nt = w.node_tree
    bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB'); r = ramp.color_ramp
    r.elements[0].position = 0.45; r.elements[0].color = (0.05, 0.05, 0.055, 1)
    r.elements[1].position = 0.52; r.elements[1].color = (0.85, 0.88, 0.92, 1)
    e = r.elements.new(0.75); e.color = (0.35, 0.5, 0.75, 1)
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; mr.inputs['From Max'].default_value = 1
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.0; sun.angle = math.radians(3)
    so = bpy.data.objects.new('Sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(45), 0, math.radians(-35))
    ar = bpy.data.lights.new('Soft', 'AREA'); ar.energy = 300 * (L / 4.7) ** 2; ar.size = L
    ao = bpy.data.objects.new('Soft', ar); sc.collection.objects.link(ao); ao.location = (ctr.x, ctr.y, mx.z + L * 0.6)
bpy.ops.mesh.primitive_plane_add(size=L * 8, location=(ctr.x, ctr.y, mn.z))
g = bpy.context.active_object; gm = bpy.data.materials.new('Ground'); gm.use_nodes = True
gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value = (0.09, 0.09, 0.1, 1); gb.inputs['Roughness'].default_value = 0.55
g.data.materials.append(gm)
camd = bpy.data.cameras.new('C'); cam = bpy.data.objects.new('C', camd); sc.collection.objects.link(cam); sc.camera = cam; camd.lens = 50
tgt = bpy.data.objects.new('T', None); sc.collection.objects.link(tgt); tgt.location = (ctr.x, ctr.y, mn.z + (mx.z - mn.z) * 0.38)
con = cam.constraints.new('TRACK_TO'); con.target = tgt; con.track_axis = 'TRACK_NEGATIVE_Z'; con.up_axis = 'UP_Y'
P = {'front': (180, 5, 1.15), 'front34': (138, 7, 1.45), 'side': (90, 4, 1.7), 'rear34': (42, 9, 1.5), 'rear': (0, 6, 1.2), 'top': (0, 89, 2.0),
     'frontclose': (165, 6, 0.62, 0, -1.6, 0.4), 'wheelFL': (120, 4, 0.36, 0.83, -1.255, 0.35),
     'rearclose': (15, 8, 0.62, 0, 1.9, 0.55), 'sideclose': (80, 3, 0.62, 0.9, 0.35, 0.5)}
for v in views:
    pv = P[v]; az, el, R = pv[:3]; R *= L; az, el = math.radians(az), math.radians(el)
    tgt.location = Vector(pv[3:6]) if len(pv) > 3 else Vector((ctr.x, ctr.y, mn.z + (mx.z - mn.z) * 0.38))
    cam.location = tgt.location + Vector((R * math.sin(az) * math.cos(el), R * math.cos(az) * math.cos(el), R * math.sin(el)))
    sc.render.filepath = os.path.join(outdir, f'{prefix}_{engine}_{v}.png'); bpy.ops.render.render(write_still=True)
    print('RENDERED', v, flush=True)
