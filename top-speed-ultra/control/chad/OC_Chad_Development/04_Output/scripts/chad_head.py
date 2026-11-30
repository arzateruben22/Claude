# OC Chad Phase 2: head and hair toward Chad_Original_Front/Profile.png (measured against the photo, EC = eye-to-chin).
# python3 -I chad_head.py -- <OC_Chad_V2_P4.blend> <ref front png> <out.blend> [curls]
import bpy, bmesh, sys, math, random, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from PIL import Image
a = sys.argv[sys.argv.index('--') + 1:]; SRC, REF, OUT = a[0], a[1], a[2]; NCURL = int(a[3]) if len(a) > 3 else 240
def P(*s): print('HEAD', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC); coll = bpy.context.collection
body = bpy.data.objects['Chad_Body']; me = body.data
mats = [m.name for m in me.materials]; SKIN, HAIR = mats.index('Chad_Skin'), mats.index('Chad_Hair')
co = np.array([v.co[:] for v in me.vertices])
pc = np.array([p.center[:] for p in me.polygons]); pm = np.array([p.material_index for p in me.polygons])
# ---------- landmarks from the mesh ----------
EYE_Z = (1.6905 + 1.7450) / 2                                     # the glasses' centre = the eye line
sk = (pm == SKIN) & (np.abs(pc[:, 0]) < 0.012) & (pc[:, 1] < -0.04)
chin_z = pc[sk & (pc[:, 2] > 1.55) & (pc[:, 2] < EYE_Z - 0.06)][:, 2].min()
_dg = bpy.context.evaluated_depsgraph_get(); _t = BVHTree.FromObject(body, _dg); hairline_z = EYE_Z + 0.06
for zz in np.arange(EYE_Z + 0.025, EYE_Z + 0.12, 0.002):
    hh = [_t.ray_cast(Vector((xx, -0.5, zz)), Vector((0, 1, 0)), 1) for xx in (-0.02, 0.0, 0.02)]
    if sum(1 for h_ in hh if h_[2] is not None and me.polygons[h_[2]].material_index == HAIR) >= 2: hairline_z = zz; break
EC = EYE_Z - chin_z
P('eye z', round(EYE_Z, 4), 'chin z', round(chin_z, 4), 'EC', round(EC, 4), 'hairline z', round(hairline_z, 4))

# ---------- 1. jaw, cheeks and neck wider (front-view mismatch), smooth in z ----------
def widen(zv):   # x scale factor by height: +7 % at the cheekbones, +20 % at mouth/jaw-angle level, +4 % at the chin
    t = (EYE_Z - zv) / EC                                          # 0 at the eyes, 1 at the chin
    k = np.interp(t, [-0.15, 0.10, 0.35, 0.55, 0.80, 1.00, 1.30, 1.60], [0.0, 0.05, 0.07, 0.20, 0.18, 0.06, 0.12, 0.0])
    return 1 + k
head_zone = (co[:, 2] > chin_z - 0.20 * EC * 2) & (co[:, 2] < EYE_Z + 0.03) & (np.abs(co[:, 0]) < 0.11)
# keep the shoulders and jacket out: fade by distance from the head/neck axis
r = np.hypot(co[:, 0], co[:, 1] + 0.01)
fade = np.clip((0.115 - r) / 0.03, 0, 1)
f = 1 + (widen(co[:, 2]) - 1) * fade * head_zone
co2 = co.copy(); co2[:, 0] = co[:, 0] * f
# ---------- 2. chin forward about 0.17 EC (profile mismatch) ----------
cz = chin_z + 0.18 * EC
w = np.exp(-((co[:, 2] - cz) / (0.22 * EC)) ** 2) * np.exp(-(co[:, 0] / 0.035) ** 2) * np.clip((-co[:, 1] - 0.02) / 0.03, 0, 1)
co2[:, 1] -= 0.17 * EC * w
# a slightly longer, more defined nose tip (0.27 -> 0.32 EC below the eyes)
nz = EYE_Z - 0.27 * EC
wn = np.exp(-((co[:, 2] - nz) / (0.07 * EC)) ** 2) * np.exp(-(co[:, 0] / 0.012) ** 2) * np.clip((-co[:, 1] - 0.08) / 0.01, 0, 1)
co2[:, 2] -= 0.05 * EC * wn
for i, v in enumerate(me.vertices): v.co = co2[i]
me.update()
for s in ('Chad_EarStud_L', 'Chad_EarStud_R'):
    o = bpy.data.objects.get(s)
    if o: o.location.x *= float(widen(np.array([o.location.z]))[0])
P('verts moved', int((np.linalg.norm(co2 - co, axis=1) > 1e-5).sum()), 'max move (mm)', round(float(np.linalg.norm(co2 - co, axis=1).max()) * 1000, 1))

# ---------- 3. hair colour matched to the photo (Lab transfer from the hair in the reference) ----------
img = next(i for i in bpy.data.images if i.name.startswith('Chad_BaseColor'))
N = img.size[0]; px = np.array(img.pixels[:], np.float32).reshape(N, N, 4)
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
M = np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]]); Wt = np.array([0.95047, 1.0, 1.08883])
def lab(c):
    t = (c @ M) / Wt; f_ = np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)
    return np.stack([116 * f_[:, 1] - 16, 500 * (f_[:, 0] - f_[:, 1]), 200 * (f_[:, 1] - f_[:, 2])], 1)
def unlab(L):
    fy = (L[:, 0] + 16) / 116; f_ = np.stack([fy + L[:, 1] / 500, fy, fy - L[:, 2] / 200], 1)
    t = np.where(f_ ** 3 > 0.008856, f_ ** 3, (f_ - 16 / 116) / 7.787) * Wt
    return np.clip(t @ np.linalg.inv(M), 0, 1)
ref = np.array(Image.open(REF).convert('RGB'), np.float32) / 255; H_, W_ = ref.shape[:2]
hr = ref[int(H_ * .05):int(H_ * .24), int(W_ * .18):int(W_ * .82)].reshape(-1, 3); hr = hr[hr.mean(1) < 0.55]   # hair, not background
rl = lab(s2l(hr))
# hair texels: rasterise the hair faces' UVs
from PIL import ImageDraw, ImageFilter
uv = me.uv_layers[0].data; mk = Image.new('L', (N, N), 0); d = ImageDraw.Draw(mk)
for p in me.polygons:
    if p.material_index == HAIR:
        d.polygon([(uv[li].uv[0] * N, (1 - uv[li].uv[1]) * N) for li in p.loop_indices], fill=255)
mk = np.array(mk.filter(ImageFilter.MaxFilter(3)))[::-1] > 0
src = lab(px[..., :3][mk]); ms, ss = src.mean(0), src.std(0) + 1e-3; mr, sr = rl.mean(0), rl.std(0) + 1e-3
px[..., :3][mk] = unlab((src - ms) / ss * sr + mr)
img.pixels = px.ravel().tolist(); img.pack()
P('hair Lab', ms.round(1), '->', mr.round(1), 'std', ss.round(1), '->', sr.round(1))

# ---------- 4. curl relief on the hair material (procedural bump; baked to a normal map at export) ----------
hm = me.materials[HAIR]; nt = hm.node_tree; b = nt.nodes['Principled BSDF']
tc = nt.nodes.new('ShaderNodeTexCoord'); vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 260
ns = nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 90; ns.inputs['Detail'].default_value = 4
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'VECTOR'; mx.inputs[0].default_value = 0.35
nt.links.new(tc.outputs['Object'], mx.inputs[4]); nt.links.new(ns.outputs['Color'], mx.inputs[5]); nt.links.new(mx.outputs[1], vor.inputs['Vector'])
bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.55; bp.inputs['Distance'].default_value = 0.004
nt.links.new(vor.outputs['Distance'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
b.inputs['Roughness'].default_value = 0.5; b.inputs['Sheen Weight'].default_value = 0.3; b.inputs['Sheen Tint'].default_value = (0.45, 0.28, 0.18, 1)

# ---------- 5. ringlets: fringe curls over the forehead and curl clumps over the hair (the photo's curly silhouette) ----------
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(body, dg)
CURL = bpy.data.materials.new('Chad_Hair_Curls'); CURL.use_nodes = True; cb = CURL.node_tree.nodes['Principled BSDF']
cb.inputs['Roughness'].default_value = 0.45; cb.inputs['Sheen Weight'].default_value = 0.4; cb.inputs['Sheen Tint'].default_value = (0.5, 0.3, 0.2, 1)
cn = CURL.node_tree; at = cn.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'curl_col'; at.attribute_type = 'GEOMETRY'
cn.links.new(at.outputs['Color'], cb.inputs['Base Color'])
rng = random.Random(7)
hair_cols = unlab(rl[rng.sample(range(len(rl)), 400)]) if len(rl) > 400 else unlab(rl)
verts, faces, cols = [], [], []
def ringlet(base, down, out, length, radius, tube, turns, col):
    side = down.cross(out).normalized(); out = side.cross(down).normalized()
    n_seg, n_side = 26, 6; ring0 = len(verts)
    for i in range(n_seg + 1):
        t = i / n_seg; ang = 2 * math.pi * turns * t; rr = radius * (0.65 + 0.35 * math.sin(math.pi * t))
        c = base + down * (length * t) + side * (rr * math.cos(ang)) + out * (rr * math.sin(ang) + 0.003)
        tang = (down * length + (side * (-math.sin(ang)) + out * math.cos(ang)) * rr * 2 * math.pi * turns).normalized()
        u = tang.cross(out).normalized(); vv = tang.cross(u).normalized(); tr = tube * (1 - 0.55 * t)
        for k in range(n_side):
            th = 2 * math.pi * k / n_side; verts.append(c + (u * math.cos(th) + vv * math.sin(th)) * tr); cols.append(col)
    for i in range(n_seg):
        for k in range(n_side):
            a_ = ring0 + i * n_side + k; b_ = ring0 + i * n_side + (k + 1) % n_side
            faces.append((a_, b_, b_ + n_side, a_ + n_side))
placed = 0
def fringe_curl(x0, z_top, z_bot, radius, tube, turns, col):
    n_seg, n_side = 30, 6; ring0 = len(verts)
    for i in range(n_seg + 1):
        t = i / n_seg; z = z_top + (z_bot - z_top) * t; x = x0 + 0.004 * math.sin(t * 2.0)
        h = tree.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)), 1)
        ys = h[0].y if h[0] is not None else -0.1
        ang = 2 * math.pi * turns * t; rr = radius * (0.7 + 0.3 * math.sin(math.pi * t))
        c = Vector((x + rr * math.cos(ang), ys - (radius + tube + 0.0015) + rr * math.sin(ang) * 0.8, z))
        tang = Vector((-math.sin(ang) * rr * 2 * math.pi * turns, math.cos(ang) * rr * 2 * math.pi * turns * 0.8, (z_bot - z_top))).normalized()
        u = tang.cross(Vector((0, -1, 0))).normalized()
        if u.length < 0.5: u = Vector((1, 0, 0))
        vv = tang.cross(u).normalized(); tr = tube * (1 - 0.5 * t)
        for k in range(n_side):
            th = 2 * math.pi * k / n_side; verts.append(c + (u * math.cos(th) + vv * math.sin(th)) * tr); cols.append(col)
    for i in range(n_seg):
        for k in range(n_side):
            a_ = ring0 + i * n_side + k; b_ = ring0 + i * n_side + (k + 1) % n_side
            faces.append((a_, b_, b_ + n_side, a_ + n_side))
# fringe: 11 ringlets along the front hairline, hanging toward the brows (the photo: curls down to the brow line)
# the photo: curls fall over the forehead to about 0.4 EC above the eye line; two staggered rows, following the forehead
for row, (zoff, lo, hi, nrow) in enumerate(((0.006, 0.040, 0.054, 15), (-0.010, 0.024, 0.036, 13))):
    for x in np.linspace(-0.054, 0.054, nrow):
        x += rng.uniform(-0.004, 0.004); zt = hairline_z + zoff
        zb = max(EYE_Z + 0.040, zt - rng.uniform(lo, hi))   # stop above the glasses' top bar
        fringe_curl(x, zt, zb, rng.uniform(0.0055, 0.0080), 0.0030, rng.uniform(1.8, 2.8), tuple(hair_cols[rng.randrange(len(hair_cols))]) + (1,))
        placed += 1
# clumps over the hair surface: sample hair faces above the ears, curls pointing outward and down
hf = [p for p in me.polygons if p.material_index == HAIR and p.center.z > EYE_Z - 0.01]
rng.shuffle(hf)
for p in hf[:NCURL]:
    c = Vector(p.center); n = Vector(p.normal)
    if n.length < 0.5: continue
    out = n.normalized(); down = (Vector((0, 0, -1)) * 0.6 + out * 0.5 + Vector((rng.uniform(-.3, .3), rng.uniform(-.3, .3), 0))).normalized()
    ringlet(c - out * 0.004, down, out, rng.uniform(0.016, 0.030), rng.uniform(0.0045, 0.0070), 0.0026, rng.uniform(1.2, 2.0), tuple(hair_cols[rng.randrange(len(hair_cols))]) + (1,))
    placed += 1
cm = bpy.data.meshes.new('Chad_Hair_Curls'); cm.from_pydata([tuple(v) for v in verts], [], faces); cm.update()
ca = cm.color_attributes.new('curl_col', 'FLOAT_COLOR', 'POINT')
for i, cc in enumerate(cols): ca.data[i].color = cc
for p in cm.polygons: p.use_smooth = True
co_ = bpy.data.objects.new('Chad_Hair_Curls', cm); coll.objects.link(co_); cm.materials.append(CURL)
cm.calc_loop_triangles()
P('ringlets', placed, 'tris', len(cm.loop_triangles))
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
