# Cabin renders. python3 render_cabin.py -- <blend> <outdir> <prefix> <views> [demo]
# 'demo' puts a sample cluster/centre image on the blank display slots for this render only (never saved).
import bpy, sys, math, os
from mathutils import Vector
from PIL import Image, ImageDraw
a = sys.argv[sys.argv.index('--') + 1:]
src, outdir, prefix, views = a[0], a[1], a[2], a[3].split(','); demo = len(a) > 4 and a[4] == 'demo'
bpy.ops.wm.open_mainfile(filepath=src); sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = 960, 540
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24
try: sc.eevee.use_raytracing = True
except Exception: pass
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('Day'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.62, 0.72, 0.85, 1); bg.inputs['Strength'].default_value = 1.6
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.5; so = bpy.data.objects.new('Sun', sun); sc.collection.objects.link(so)
so.rotation_euler = (math.radians(40), 0, math.radians(160))
fill = bpy.data.lights.new('Fill', 'AREA'); fill.energy = 25; fill.size = 0.8
fo = bpy.data.objects.new('Fill', fill); sc.collection.objects.link(fo); fo.location = (0.0, 0.1, 1.0)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)); g = bpy.context.active_object
gm = bpy.data.materials.new('G'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.08, 0.08, 0.09, 1); g.data.materials.append(gm)
if demo and 'display_cluster' in bpy.data.objects:
    def img(name, size, draw):
        im = Image.new('RGB', size, (0, 0, 0)); d = ImageDraw.Draw(im); draw(d, size)
        p = os.path.join(outdir, name + '.png'); im.save(p); return bpy.data.images.load(p)
    def cl(d, s):
        W, H = s
        for i in range(40):
            x = 60 + i * 22; c = (40, 170, 255) if i < 26 else ((255, 60, 40) if i > 34 else (120, 200, 255))
            d.rectangle((x, 30, x + 14, 30 + 12 + i), fill=c if i < 30 else (40, 40, 50))
        d.text((W // 2 - 60, 120), '97', fill=(230, 245, 255), font_size=120)
        d.text((W // 2 - 30, 250), 'MPH', fill=(120, 190, 255), font_size=36)
        d.text((W // 2 + 170, 150), '4', fill=(60, 180, 255), font_size=110)
        d.text((40, 270), 'DEMO IMAGE: the game draws this live', fill=(90, 110, 130), font_size=22)
    def ce(d, s):
        W, H = s
        for k in range(14): d.line((0, 60 * k, W, 60 * k + 120), fill=(20, 40, 60), width=3)
        d.line((W // 2, H, W // 2 + 60, 200), fill=(40, 170, 255), width=14)
        d.ellipse((W // 2 - 20, H - 140, W // 2 + 20, H - 100), fill=(255, 255, 255))
        d.text((30, 30), 'I-405 N', fill=(200, 230, 255), font_size=48); d.text((30, H - 60), 'DEMO', fill=(90, 110, 130), font_size=30)
    for slot, size, fn in (('display_cluster', (1024, 320), cl), ('display_centre', (512, 768), ce)):
        o = bpy.data.objects[slot]; m = o.data.materials[0].copy(); o.data.materials[0] = m
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(slot + '_demo', size, fn)
        nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 2.5
camd = bpy.data.cameras.new('C'); cam = bpy.data.objects.new('C', camd); sc.collection.objects.link(cam); sc.camera = cam
V = {'refpov': ((0.10, 0.62, 1.04), (0.10, -0.70, 0.70), 14), 'eye': ((0.30, 0.06, 0.955), (0.30, -1.2, 0.84), 18),
     'wheel': ((0.30, -0.02, 0.88), (0.30, -0.40, 0.74), 32), 'console': ((-0.25, 0.25, 0.95), (0.0, -0.40, 0.50), 20)}
for v in views:
    p, t, lens = V[v]; cam.location = p; camd.lens = lens; camd.clip_start = 0.01
    d = (Vector(t) - Vector(p)); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(outdir, f'{prefix}_{v}.png'); bpy.ops.render.render(write_still=True); print('RENDERED', v, flush=True)
