# Identical neutral renders of a Chad model. python3 -I chad_render.py -- <blend> <outdir> <prefix> <views> [workbench]
import bpy, sys, math, os
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
src, out, pre, views = a[0], a[1], a[2], a[3].split(','); wb = len(a) > 4 and a[4] == 'workbench'
os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=src); sc = bpy.context.scene
ms = [o for o in sc.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]
mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)]); H = mx.z - mn.z
sc.render.resolution_x, sc.render.resolution_y = 720, 960
if wb:
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'SINGLE'; sh.single_color = (0.75, 0.75, 0.75); sh.show_cavity = True
else:
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('N'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.62, 0.62, 0.64, 1); bg.inputs['Strength'].default_value = 0.9
    k = bpy.data.lights.new('Key', 'SUN'); k.energy = 2.2; ko = bpy.data.objects.new('Key', k); sc.collection.objects.link(ko)
    ko.rotation_euler = (math.radians(55), 0, math.radians(-30))
camd = bpy.data.cameras.new('C'); cam = bpy.data.objects.new('C', camd); sc.collection.objects.link(cam); sc.camera = cam
# front = -Y (glTF +Z forward becomes Blender -Y). az: degrees from -Y toward +X (the character's left)
V = {'front': (0, 'body'), 'three_quarter': (-35, 'body'), 'profile': (-90, 'body'), 'back': (180, 'body'),
     'face_front': (0, 'face'), 'face_three_quarter': (-35, 'face'), 'face_profile': (-90, 'face')}
for v in views:
    az, kind = V[v]; azr = math.radians(az)
    if kind == 'body': tgt = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z + H * 0.5)); dist = H * 3.1; camd.lens = 85
    else: tgt = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2 - 0.01 * H, mn.z + H * 0.905)); dist = H * 0.75; camd.lens = 85
    d = Vector((math.sin(azr), -math.cos(azr), 0.0)); cam.location = tgt + d * dist
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler(); camd.clip_start = 0.001
    sc.render.filepath = os.path.join(out, f'{pre}_{v}.png'); bpy.ops.render.render(write_still=True); print('RENDERED', v, flush=True)
