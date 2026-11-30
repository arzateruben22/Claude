# OC Chad Phases 3/4 (fixed eyewear): per-part materials, corrected base colour, ear studs, 1.88 m scale.
# python3 -I chad_p3.py -- <chad_V2.blend (imported, unmodified)> <ref face crop png> <outdir>
import bpy, bmesh, sys, os, math, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter
a = sys.argv[sys.argv.index('--') + 1:]; SRC, REF, OUT = a; os.makedirs(OUT, exist_ok=True)
def P(*s): print('CHAD', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
ob = bpy.data.objects['geometry_0']; me = ob.data; ob.parent = None
N = 4096
base = np.array(bpy.data.images['Image_0'].pixels[:], dtype=np.float32).reshape(N, N, 4)   # linear, bottom-up rows
rgb = base[..., :3].copy()
uv = me.uv_layers[0].data
polys = me.polygons; nP = len(polys)
fuv = np.zeros((nP, 3, 2), np.float32); fc = np.zeros((nP, 3), np.float32); fn = np.zeros((nP, 3), np.float32)
for p in polys:
    li = list(p.loop_indices)[:3]
    fuv[p.index] = [uv[i].uv[:] for i in li]; fc[p.index] = p.center[:]; fn[p.index] = p.normal[:]
cu = fuv.mean(1); px = np.clip((cu * N).astype(int), 0, N - 1)
col = rgb[px[:, 1], px[:, 0]]                       # each face's texel (linear)
L = col @ np.array([0.2126, 0.7152, 0.0722])
mx_, mn_ = col.max(1), col.min(1); sat = (mx_ - mn_) / np.maximum(mx_, 1e-4)
x, y, z = fc[:, 0], fc[:, 1], fc[:, 2]

# ---------- classify faces ----------
CL = np.full(nP, -1)
SK, HA, SU, SH, SO, GF, GL = range(7)
names = ['skin', 'hair', 'suit', 'shirt', 'shoes', 'glasses_frame', 'glasses_lens']
head = z > 0.335
front_g = (z > 0.395) & (z < 0.424) & (np.abs(x) < 0.041) & (y < -0.040) & (L < 0.075)
temple = (z > 0.404) & (z < 0.423) & (np.abs(x) > 0.028) & (np.abs(x) < 0.050) & (y > -0.046) & (y < 0.004) & (L < 0.075)
glass = front_g | temple
lens = front_g & (L < 0.03) & (np.abs(x) > 0.003)
CL[glass] = GF; CL[lens] = GL
shirt = (L > 0.30) & (sat < 0.16) & (z < 0.40)
CL[(CL < 0) & shirt] = SH
# hair vs skin in the head by 2-means on (L, warmth) seeded from the maps
hs = head & (CL < 0)
feat = np.stack([L, (col[:, 0] - col[:, 2]) / np.maximum(L, 1e-3)], 1)
c_hair, c_skin = np.array([0.06, 0.25]), np.array([0.30, 0.45])
for _ in range(10):
    d1 = np.linalg.norm(feat[hs] - c_hair, axis=1); d2 = np.linalg.norm(feat[hs] - c_skin, axis=1)
    lab = d2 < d1; c_hair = feat[hs][~lab].mean(0); c_skin = feat[hs][lab].mean(0)
idx = np.where(hs)[0]; CL[idx[lab]] = SK; CL[idx[~lab]] = HA
CL[(z > 0.47) & (CL == SK)] = HA                    # nothing above the hairline is skin
scalp = (z > 0.428) | ((y > 0.004) & (z > 0.372))   # forehead hairline / behind the ears and the nape
CL[(CL == HA) & ~scalp] = SK
CL[(CL == SU) & (z > 0.300) & (z < 0.372) & (np.abs(x) < 0.034) & (y < -0.02) & (L > 0.035) & (col[:, 0] > col[:, 2])] = SK
# hands: skin-coloured faces at the cuffs
hands = (CL < 0) & (z < 0.05) & (z > -0.13) & (np.abs(x) > 0.135) & (L > 0.06) & (sat > 0.12)
CL[hands] = SK
CL[(CL < 0) & (z < -0.455)] = SO
CL[CL < 0] = SU
# majority filter over face neighbours (2 passes) via the mesh's edges
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
for _ in range(2):
    new = CL.copy()
    for f in bm.faces:
        if CL[f.index] in (GF, GL): continue
        nb = [CL[g.index] for e in f.edges for g in e.link_faces if g is not f]
        if nb:
            v, c = np.unique(nb, return_counts=True)
            if c.max() > len(nb) / 2 and v[c.argmax()] not in (GF, GL): new[f.index] = v[c.argmax()]
    CL = new
bm.free()
vneck = (z > 0.290) & (z < 0.372) & (np.abs(x) < 0.036) & (y < 0.012)
CL[vneck & (CL == SU) & (sat > 0.15) & (L > 0.12) & (col[:, 0] > col[:, 2])] = SK
CL[vneck & (CL == SU) & (sat <= 0.15) & (L > 0.30)] = SH
P('classes', {names[k]: int((CL == k).sum()) for k in range(7)}, 'kmeans hair', c_hair.round(3), 'skin', c_skin.round(3))

# ---------- rasterize class masks into texture space ----------
masks = []
for k in range(7):
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for t in fuv[CL == k]:
        d.polygon([(u * N, (1 - v) * N) for u, v in t], fill=255)
    im = im.filter(ImageFilter.MaxFilter(5))
    masks.append(np.array(im)[::-1] > 0)           # back to bottom-up rows
order = [SU, SO, SH, HA, SK, GF, GL]                 # later wins on overlaps
owner = np.full((N, N), -1, np.int8)
for k in order: owner[masks[k]] = k

# ---------- corrected colours ----------
Lt = rgb @ np.array([0.2126, 0.7152, 0.0722])
out = rgb.copy()
def m(k): return owner == k
# suit: neutral black wool, fold shading kept, the brown blotches gone (no hue, lightness capped)
k = m(SU); l = np.clip(Lt[k], 0, 0.12); lv = 0.005 + 0.16 * l
out[k] = np.stack([lv, lv, lv * 1.06], 1)
# shoes: black, a little lighter on highlights (polish comes from the material)
k = m(SO); l = np.clip(Lt[k], 0, 0.2); lv = 0.008 + 0.2 * l; out[k] = np.stack([lv, lv, lv * 1.04], 1)
# shirt and pocket square: clean white
k = m(SH); l = Lt[k]; lv = 0.62 + 0.3 * np.clip(l / max(np.percentile(l, 95), 1e-3), 0, 1); out[k] = np.stack([lv, lv, lv * 1.02], 1)
# hair: dark brown with chestnut highlights (owner's references), ramped by local lightness
k = m(HA); l = Lt[k]; q = np.clip((l - np.percentile(l, 5)) / max(np.percentile(l, 97) - np.percentile(l, 5), 1e-4), 0, 1) ** 1.6
dark, mid, hi = np.array([0.010, 0.0055, 0.0035]), np.array([0.045, 0.020, 0.010]), np.array([0.20, 0.090, 0.040])
out[k] = np.where(q[:, None] < 0.6, dark + (mid - dark) * (q[:, None] / 0.6), mid + (hi - mid) * ((q[:, None] - 0.6) / 0.4))
# skin: Lab colour transfer from the owner's front face crop (cheeks/forehead), luminance detail kept
def srgb2lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin2xyz(c): return c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])
def xyz2lab(X):
    w = np.array([0.95047, 1.0, 1.08883]); t = X / w; f = np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)
    return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)
def lab2lin(Lb):
    fy = (Lb[:, 0] + 16) / 116; fx = fy + Lb[:, 1] / 500; fz = fy - Lb[:, 2] / 200
    f = np.stack([fx, fy, fz], 1); t = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * np.array([0.95047, 1.0, 1.08883])
    return np.clip(t @ np.linalg.inv(np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])), 0, 1)
ref = np.array(Image.open(REF).convert('RGB'), np.float32) / 255.0; H, W = ref.shape[:2]
patches = [ref[int(H * .52):int(H * .62), int(W * .27):int(W * .40)], ref[int(H * .52):int(H * .62), int(W * .60):int(W * .73)], ref[int(H * .30):int(H * .37), int(W * .40):int(W * .60)]]
rs = xyz2lab(lin2xyz(srgb2lin(np.concatenate([p_.reshape(-1, 3) for p_ in patches]))))
k = m(SK); src = xyz2lab(lin2xyz(np.clip(out[k], 0, 1)))
ms, ss = src.mean(0), src.std(0) + 1e-3; mr, sr = rs.mean(0), rs.std(0) + 1e-3
tgt = (src - ms) + np.array([mr[0] * 0.9 + ms[0] * 0.1, ms[1] + (mr[1] - ms[1]) * 0.55, ms[2] + (mr[2] - ms[2]) * 0.6])
out[k] = lab2lin(tgt)
P('skin Lab src mean', ms.round(1), '-> ref mean', mr.round(1))
# glasses: black
out[m(GF)] = 0.006; out[m(GL)] = 0.004
newimg = bpy.data.images.new('Chad_BaseColor_v1', N, N, alpha=False)
newimg.pixels = np.concatenate([out, np.ones((N, N, 1), np.float32)], 2).ravel().tolist()
newimg.filepath_raw = os.path.join(OUT, 'Chad_BaseColor_v1.png'); newimg.file_format = 'PNG'; newimg.save(); newimg.pack()

# ---------- materials, one per part, sharing the corrected texture ----------
spec = {SK: ('Chad_Skin', 0.0, 0.48, 0.0, 0.25), HA: ('Chad_Hair', 0.0, 0.62, 0.0, 0.0), SU: ('Chad_Suit_Wool', 0.0, 0.80, 0.0, 0.22),
        SH: ('Chad_Shirt_Cotton', 0.0, 0.70, 0.0, 0.0), SO: ('Chad_Shoes_Polished', 0.0, 0.18, 1.0, 0.0),
        GF: ('Chad_Sunglasses_Acetate', 0.0, 0.14, 1.0, 0.0), GL: ('Chad_Sunglasses_Lens', 0.4, 0.04, 1.0, 0.0)}
me.materials.clear(); slot = {}
for k in (SK, HA, SU, SH, SO, GF, GL):
    nm, met, rough, coat, sheen = spec[k]
    mt = bpy.data.materials.new(nm); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']
    t = mt.node_tree.nodes.new('ShaderNodeTexImage'); t.image = newimg
    mt.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = 0.4
    if k == SK: b.inputs['Subsurface Weight'].default_value = 0.08; b.inputs['Subsurface Radius'].default_value = (0.01, 0.004, 0.002)
    if k == GL:   # lenses: no texture, dark smoke with a mirror-ish coat
        mt.node_tree.links.remove(b.inputs['Base Color'].links[0]); b.inputs['Base Color'].default_value = (0.01, 0.012, 0.016, 1)
    slot[k] = len(me.materials); me.materials.append(mt)
mi = np.array([slot[c] for c in CL], np.int32); me.polygons.foreach_set('material_index', mi); me.update()
for im in list(bpy.data.images):
    if im.name in ('Image_0', 'Image_1'): bpy.data.images.remove(im)

# ---------- diamond ear studs at the lobes ----------
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(ob, dg)
DIA = bpy.data.materials.new('Chad_EarStud_Diamond'); DIA.use_nodes = True; db = DIA.node_tree.nodes['Principled BSDF']
db.inputs['Base Color'].default_value = (1, 1, 1, 1); db.inputs['Metallic'].default_value = 1.0; db.inputs['Roughness'].default_value = 0.03
studs = []
for sgn in (1, -1):
    best = None
    for yy in np.linspace(-0.006, 0.022, 15):
        for zz in np.linspace(0.383, 0.395, 7):
            h = tree.ray_cast(Vector((sgn * 0.3, yy, zz)), Vector((-sgn, 0, 0)), 0.5)
            if h[0] is not None and abs(h[0].x) > 0.03:
                if best is None or abs(h[0].x) > abs(best.x): best = h[0]
    if best is None: continue
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.0011, location=(best.x + sgn * 0.0005, best.y, best.z))
    s = bpy.context.active_object; s.name = f'Chad_EarStud_{"L" if sgn > 0 else "R"}'; s.data.materials.append(DIA); studs.append(s)
P('ear studs', [tuple(round(c, 4) for c in s.location) for s in studs])

# ---------- scale to 1.88 m, feet on the ground, origin between the feet ----------
zmin = min(v.co.z for v in me.vertices); hgt = max(v.co.z for v in me.vertices) - zmin; S = 1.88 / hgt
for o in [ob] + studs:
    if o is ob:
        me.transform(Matrix.Translation((0, 0, -zmin))); me.transform(Matrix.Scale(S, 4))
    else:
        o.location = Vector((o.location.x, o.location.y, o.location.z - zmin)) * S; o.scale = (S, S, S)
ob.name = 'Chad_Body'; me.name = 'Chad_Body'
for o in list(bpy.data.objects):
    if o.name == 'world': bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'OC_Chad_V2_P3.blend'), compress=True)
P('saved; height', round(hgt * S, 3), 'm; scale', round(S, 4))
