# Phase 5: the OC Hypercar's three game tiers as glTF, ready for gltfpack. (2026-11-30)
#
#   python3 export_glb.py <OC_Hypercar_P4.blend> <out_dir> [--tiers 0,1,2] [--textures probe]
#
# The .blend is opened and changed in memory only; it is never saved. For each tier it writes
# <out_dir>/tier<N>/oc-hyper.gltf (+ .bin and textures); pack.mjs then runs gltfpack and writes the manifest.
#
# What it does, per tier (PROJECT_OC_HYPERCAR.md section 13 has the reasons and the numbers):
#   1. Curves to meshes, at the tier's resolution.
#   2. The TRELLIS body shell and the doors: weld the UV-seam duplicates, drop the faces no ray from outside reaches
#      (the hidden inner layers: 47% of the shell), decimate what is left to the tier's body target.
#   3. Join what never moves against its parent, so a draw call is a material and not a part: the static exterior,
#      the cockpit, each door, the steering wheel, each wheel's spinning parts, each lamp.
#   4. Turn the root 180 degrees about Z (Blender front -Y; the game faces -Z after the exporter's Y-up), and write
#      the collision box's size on the root (extras collision_box: length, width, height).
#   5. Export with extras, no cameras, lights or animation.
#
# --textures probe (the only mode built here): the body gets a stand-in for the bake, made straight from the TRELLIS
# texture on its old UVs: silver where it is light, black where it is dark, and the paint mask in the base colour's
# alpha (1 keeps the baked colour, 0 is paint). It proves the runtime path and the budget; it is not the look.
# The real bake (new UVs on the decimated shell, Cycles bakes from the P4 materials) replaces `probe_body_textures`
# and is the Opus queue's step (phase5/EXPORT.md).
import bpy, bmesh, sys, os, json, math, struct, zlib
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
SRC, OUT = argv[0], argv[1]
def opt(k, d):
    return argv[argv.index(k) + 1] if k in argv else d
TIERS = [int(x) for x in opt('--tiers', '0,1,2').split(',')]

# the tiers: body triangles, glass triangles, the ratio kept of every other joined mesh, curve resolution
# (bevel, along), texture sizes (base colour, metal/roughness; 0 = none)
TIER = {
    0: dict(body=60000, door=1.0, glass=1200, parts=1.0, wheel=1.0, bevel=None, res=None, base=2048, orm=1024),
    1: dict(body=32000, door=0.6, glass=800, parts=0.6, wheel=0.6, bevel=1, res=6, base=1024, orm=512),
    2: dict(body=22000, door=0.4, glass=400, parts=0.4, wheel=0.4, bevel=0, res=4, base=512, orm=0),
}
LAMPS = ['headL', 'headR', 'tailL', 'tailR', 'brakeGlow', 'sigL', 'sigR', 'reverse', 'drl']

def write_png(path, rgba):                      # rgba: H x W x 4 uint8, top row first
    h, w, _ = rgba.shape
    raw = b''.join(b'\x00' + rgba[y].tobytes() for y in range(h))
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))

def pixels(img):                                # float H x W x 4, top row first
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(a)
    return np.flipud(a.reshape(h, w, 4))
def shrink(a, size):                            # box filter down to size (powers of two)
    while a.shape[0] > size:
        a = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) * 0.25
    return a

def sel(objs, active=None):
    for o in bpy.data.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]
def tris_of(o):
    me = o.data; me.calc_loop_triangles(); return len(me.loop_triangles)
def descendants(o):
    out = []
    for c in o.children: out.append(c); out.extend(descendants(c))
    return out
def join(objs, name, parent=None):
    objs = [o for o in objs if o.type == 'MESH']
    if not objs: return None
    sel(objs)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if parent is not None and o.parent is not parent:
        m = o.matrix_world.copy(); o.parent = parent; o.matrix_world = m
    o.name = name; o.data.name = name
    return o
def decimate(o, ratio):
    if ratio >= 0.999: return
    sel([o]); m = o.modifiers.new('lod', 'DECIMATE'); m.ratio = max(0.02, ratio); m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=m.name)

# 48 directions over the sphere: a face none of them leaves from is a hidden inner layer
DIRS = []
for i in range(48):
    y = 1 - 2 * (i + 0.5) / 48; r = math.sqrt(max(0, 1 - y * y)); a = i * math.pi * (3 - math.sqrt(5))
    DIRS.append(Vector((math.cos(a) * r, y, math.sin(a) * r)))
def seen_shell(objs):
    """weld each object, then keep only the faces seen from outside (plus one ring round them)"""
    bms = []
    allbm = bmesh.new()
    for o in objs:
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bms.append(bm)
        tmp = bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); allbm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    tree = BVHTree.FromBMesh(allbm)
    for o, bm in zip(objs, bms):
        bm.faces.ensure_lookup_table(); keep = set()
        for f in bm.faces:
            c = f.calc_center_median(); n = f.normal
            for d in DIRS:
                s = 1.0 if d.dot(n) >= 0 else -1.0
                if tree.ray_cast(c + n * (0.002 * s), d, 12.0)[0] is None: keep.add(f); break
        for f in list(keep):
            for e in f.edges:
                for g in e.link_faces: keep.add(g)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
        bm.transform(o.matrix_world.inverted())
        bm.to_mesh(o.data); bm.free(); o.data.update()
    allbm.free()

def probe_body_textures(tdir, T):
    """the stand-in for the bake (see the header): base colour + paint mask, and the TRELLIS metal/roughness map"""
    base = pixels(bpy.data.images['Image_0'])
    lum = base[..., 0] * 0.2126 + base[..., 1] * 0.7152 + base[..., 2] * 0.0722
    t = np.clip((lum - 0.25) / 0.35, 0, 1); t = t * t * (3 - 2 * t)          # 0 dark trim .. 1 paint
    silver, black = np.array([0.784, 0.796, 0.816], np.float32), np.array([0.04, 0.04, 0.045], np.float32)
    rgba = np.empty(base.shape, np.float32)
    rgba[..., :3] = black + (silver - black) * t[..., None]; rgba[..., 3] = 1 - t   # alpha: 1 keeps the baked colour, 0 is paint
    out = {}
    b = shrink(rgba, T['base']); write_png(os.path.join(tdir, 'oc_body_base.png'), (np.clip(b, 0, 1) * 255 + 0.5).astype(np.uint8)); out['base'] = 'oc_body_base.png'
    if T['orm']:
        mr = shrink(pixels(bpy.data.images['Image_1']), T['orm']); mr[..., 3] = 1
        from PIL import Image                                                  # (data, not colour: JPEG at quality 90 is a tenth of the PNG)
        Image.fromarray((np.clip(mr[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(tdir, 'oc_body_orm.jpg'), quality=90); out['orm'] = 'oc_body_orm.jpg'
    return out

def build(tier):
    T = TIER[tier]
    bpy.ops.wm.open_mainfile(filepath=SRC)
    root = bpy.data.objects['OC_Hypercar']
    D = bpy.data.objects
    # the collision shapes: the box's size goes on the root, the meshes stay out of the game file
    cb = D.get('collision_box')
    if cb: root['collision_box'] = [round(cb.dimensions.y, 3), round(cb.dimensions.x, 3), round(cb.dimensions.z, 3)]
    for o in list(D):
        if o.name in ('Camera', 'Light', 'collision_box', 'collision_hull') or o.name.startswith('neckprof'): bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    for o in bpy.data.objects: o.hide_set(False); o.hide_select = False; o.hide_viewport = False
    # 1. curves to meshes
    curves = [o for o in bpy.data.objects if o.type == 'CURVE']
    for o in curves:
        if T['bevel'] is not None: o.data.bevel_resolution = min(o.data.bevel_resolution, T['bevel'])
        if T['res'] is not None: o.data.resolution_u = min(o.data.resolution_u, T['res'])
    if curves: sel(curves); bpy.ops.object.convert(target='MESH')
    # 2. the body shell and the doors
    body = D['OC_Hypercar_Body']; doors = [D[n] for n in ('door_L', 'door_R') if n in D]
    before = tris_of(body)
    seen_shell([body] + doors)
    shell = tris_of(body)
    decimate(body, T['body'] / max(1, shell))
    for d in doors: decimate(d, T['door'])
    glass = D.get('OC_Hypercar_Glass')
    if glass: decimate(glass, T['glass'] / max(1, tris_of(glass)))
    # 3. joins
    special = set(LAMPS) | {'OC_Hypercar_Body', 'OC_Hypercar_Glass', 'cockpit', 'eye', 'steer_column', 'door_L_hinge', 'door_R_hinge'}
    wheels = [o for o in root.children if o.name.startswith('wheel_') and o.name.endswith('_steer')]
    for w in wheels:
        spin = next(c for c in w.children if c.name.endswith('_spin'))
        m = join(descendants(spin), w.name.replace('_steer', '_mesh'), spin); decimate(m, T['wheel'])
    # the tail's centre bar is a tail lamp: it goes with tailL so it takes the brake level
    if 'OC_TailBar_Centre' in D and 'tailL' in D: join([D['tailL'], D['OC_TailBar_Centre']], 'tailL')
    for name in LAMPS:
        o = D.get(name)
        if o and o.type == 'EMPTY': join(descendants(o), name + '_mesh', o)
    col = D.get('steer_column'); cockpit = D.get('cockpit')
    if col:
        sw = D.get('steering_wheel')
        if sw: m = join(descendants(sw), 'steering_wheel_mesh', sw); decimate(m, T['parts'])
        loose = [c for c in col.children if c.type == 'MESH']             # the shroud doesn't turn: it goes with the cockpit
        for c in loose:
            mw = c.matrix_world.copy(); c.parent = cockpit or root; c.matrix_world = mw
    if cockpit:
        keep = {'display_cluster', 'display_centre'} | {o.name for o in descendants(cockpit) if o.get('seat_only')}   # (seat-only trim: the game draws it from the seat alone, so it stays its own node)
        m = join([o for o in descendants(cockpit) if o.name not in keep], 'cockpit_static', cockpit); decimate(m, T['parts'])
        for o in list(descendants(cockpit)):
            if o.type == 'EMPTY': bpy.data.objects.remove(o)
    for side in ('L', 'R'):
        h = D.get(f'door_{side}_hinge')
        if h: join(descendants(h), f'door_{side}_mesh', h)
    static = [o for o in root.children if o.type == 'MESH' and o.name not in special and not o.name.startswith('wheel_')]
    m = join(static, 'OC_Static', root)
    if m: decimate(m, T['parts'])
    # the probe's body textures, on a plain material the exporter writes as it is
    tdir = os.path.join(OUT, f'tier{tier}'); os.makedirs(tdir, exist_ok=True)
    tex = probe_body_textures(tdir, T)
    mat = bpy.data.materials['OC_Body_TexGuided']; nt = mat.node_tree; nt.nodes.clear()
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); outn = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(bsdf.outputs[0], outn.inputs[0])
    img = bpy.data.images.load(os.path.join(tdir, tex['base'])); tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img
    nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Metallic'].default_value = 0.35; bsdf.inputs['Roughness'].default_value = 0.28
    if 'orm' in tex:
        im2 = bpy.data.images.load(os.path.join(tdir, tex['orm'])); im2.colorspace_settings.name = 'Non-Color'
        t2 = nt.nodes.new('ShaderNodeTexImage'); t2.image = im2; sp = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t2.outputs['Color'], sp.inputs[0]); nt.links.new(sp.outputs[1], bsdf.inputs['Roughness']); nt.links.new(sp.outputs[2], bsdf.inputs['Metallic'])
    # 4. the game's way round
    root.rotation_euler.z += math.pi
    bpy.context.view_layer.update()
    counts = {o.name: tris_of(o) for o in bpy.data.objects if o.type == 'MESH'}
    # 5. export
    path = os.path.join(tdir, 'oc-hyper.gltf')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLTF_SEPARATE', use_selection=False, export_extras=True, export_apply=True,
        export_yup=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_image_format='AUTO')
    # the exporter may re-encode an image and drop its alpha: the files written here are the ones that ship
    g = json.load(open(path))
    for im in g.get('images', []):
        for k, f in tex.items():
            if os.path.splitext(os.path.basename(im.get('uri', '')))[0] == os.path.splitext(f)[0] and im['uri'] != f:
                os.replace(os.path.join(tdir, f), os.path.join(tdir, im['uri']))
    # the skin is opaque: its texture's alpha is the paint mask, not transparency
    for m in g.get('materials', []):
        if 'Body' in m.get('name', ''): m['alphaMode'] = 'OPAQUE'; m.pop('alphaCutoff', None)
    json.dump(g, open(path, 'w'))
    info = dict(tier=tier, body_source_tris=before, body_seen_shell_tris=shell, tris=sum(counts.values()), meshes=counts, textures=tex, target=T)
    json.dump(info, open(os.path.join(tdir, 'export.json'), 'w'), indent=1)
    print(f"tier {tier}: {info['tris']} tris ({before} -> shell {shell} -> body {counts.get('OC_Hypercar_Body')}), {len(counts)} meshes -> {path}")

for t in TIERS: build(t)
