"""STATUS: NEVER RUN (no finished LOD files exist yet; parked 2026-11-30).

Side-by-side preview sheets: source vs chad_L0/L1/L2, identical cameras and neutral lighting.

    python3 chad_lod_previews.py -- --src <OC_Chad_Base_V2.glb> --lods <dir with chad_L*.glb> --out <previews dir>
                                    [--work <scratch dir>]
The source goes through the same frame transform as chad_lods.py (imported from it).
"""
import bpy, sys, os, math, argparse
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chad_lods

a = sys.argv[sys.argv.index('--') + 1:]
p = argparse.ArgumentParser(); p.add_argument('--src'); p.add_argument('--lods'); p.add_argument('--out')
p.add_argument('--work', default='/tmp/chad_lod_previews')
A = p.parse_args(a)
os.makedirs(A.out, exist_ok=True); os.makedirs(A.work, exist_ok=True)

src, s, _, _ = chad_lods.load_source(A.src, None)
models = {'source': src}
for L in ('L0', 'L1', 'L2'):
    f = os.path.join(A.lods, f'chad_{L}.glb')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    assert len(new) == 1 and new[0].type == 'MESH', new
    models[L] = new[0]
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24
sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('N'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.62, 0.62, 0.64, 1); bg.inputs['Strength'].default_value = 0.9
k = bpy.data.lights.new('Key', 'SUN'); k.energy = 2.2; ko = bpy.data.objects.new('Key', k); sc.collection.objects.link(ko)
ko.rotation_euler = (math.radians(55), 0, math.radians(-30))
camd = bpy.data.cameras.new('C'); cam = bpy.data.objects.new('C', camd); sc.collection.objects.link(cam); sc.camera = cam
camd.clip_start = 0.01; camd.lens = 85
H = 1.88
# az: degrees from the front (-Y) toward +X (the character's left); negative = his right
VIEWS = {
    'front': (0, Vector((0, 0, 0.94)), H * 3.1, (300, 400)),
    'side': (-90, Vector((0, 0, 0.94)), H * 3.1, (300, 400)),
    'three_quarter': (-35, Vector((0, 0, 0.94)), H * 3.1, (300, 400)),
    'back': (180, Vector((0, 0, 0.94)), H * 3.1, (300, 400)),
    'face': (-20, Vector((0, -0.02, 1.73)), 1.25, (400, 400)),
    'hand': (-35, Vector((-0.31, -0.01, 0.84)), 0.85, (400, 400)),
}


def shoot(view, clay):
    az, tgt, dist, (rx, ry) = VIEWS[view]
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    azr = math.radians(az); d = Vector((math.sin(azr), -math.cos(azr), 0.0))
    cam.location = tgt + d * dist
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if clay:
        sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'
        sh.color_type = 'SINGLE'; sh.single_color = (0.75, 0.75, 0.75); sh.show_cavity = False
    else:
        sc.render.engine = 'BLENDER_EEVEE'
    out = {}
    for name, ob in models.items():
        for o2 in models.values():
            o2.hide_render = o2 is not ob
        fp = os.path.join(A.work, f'{view}_{"clay" if clay else "tex"}_{name}.png')
        sc.render.filepath = fp; bpy.ops.render.render(write_still=True); out[name] = fp
    return out


from PIL import Image, ImageDraw
rows_body = [('front', False), ('side', False), ('three_quarter', False), ('back', False), ('front', True)]
rows_close = [('face', False), ('face', True), ('hand', False), ('hand', True)]


def sheet(rows, fname):
    shots = [(v, c, shoot(v, c)) for v, c in rows]
    cw, ch = Image.open(shots[0][2]['source']).size
    lab = 22
    W = 4 * cw; Hh = lab + sum(Image.open(r[2]['source']).size[1] for r in shots)
    im = Image.new('RGB', (W, Hh), (255, 255, 255)); d = ImageDraw.Draw(im)
    for i, n in enumerate(['source (293k)', 'L0', 'L1', 'L2']):
        d.text((i * cw + 6, 5), n, fill=(0, 0, 0))
    y = lab
    for v, c, fps in shots:
        for i, n in enumerate(['source', 'L0', 'L1', 'L2']):
            t = Image.open(fps[n]).convert('RGB'); im.paste(t, (i * cw, y))
        d.text((6, y + 4), f'{v}{" clay" if c else ""}', fill=(20, 20, 20))
        y += t.size[1]
    path = os.path.join(A.out, fname)
    for q in (88, 82, 76, 70, 62, 55, 48):
        im.save(path, 'JPEG', quality=q, optimize=True)
        if os.path.getsize(path) <= 400 * 1024:
            break
    print('SHEET', path, im.size, os.path.getsize(path), 'q', q, flush=True)


sheet(rows_body, 'chad_lods_body.jpg')
sheet(rows_close, 'chad_lods_closeups.jpg')
