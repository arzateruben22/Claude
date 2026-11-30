# OC Chad refinement: stubble, hair depth and highlights, temple/top volume curls, skin tone (toward Chad_Original_Front.png).
# python3 -I chad_p6.py -- <OC_Chad_V2_P5.blend> <out.blend>
import bpy, bmesh, sys, math, random, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a
def P(*s): print('P6', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC); coll = bpy.context.collection
body = bpy.data.objects['Chad_Body']; me = body.data
mats = [m.name for m in me.materials]; SKIN, HAIR = mats.index('Chad_Skin'), mats.index('Chad_Hair')
EYE_Z, CHIN_Z = 1.7178, 1.6061; EC = EYE_Z - CHIN_Z
img = next(i for i in bpy.data.images if i.name.startswith('Chad_BaseColor')); N = img.size[0]
px = np.array(img.pixels[:], np.float32).reshape(N, N, 4)
uv = me.uv_layers[0].data
def mask_of(pred, grow=3):
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for p in me.polygons:
        if pred(p): d.polygon([(uv[li].uv[0] * N, (1 - uv[li].uv[1]) * N) for li in p.loop_indices], fill=255)
    return np.array(im.filter(ImageFilter.MaxFilter(grow)))[::-1].astype(np.float32) / 255.0
# ---------- 1. stubble: jaw, chin, cheeks below the cheekbones, upper lip; not the lips ----------
def beard(p):
    if p.material_index != SKIN: return False
    x, y, z = p.center; t = (EYE_Z - z) / EC
    if y > 0.015 or abs(x) > 0.068: return False
    if not (0.40 < t < 1.12): return False
    lips = abs(x) < 0.024 and 0.50 < t < 0.66
    cheek_top = t < 0.55 and abs(x) > 0.030 and y < -0.055   # keep the upper cheeks clean
    return not lips and not cheek_top
bm_ = mask_of(beard, 3)
soft = np.array(Image.fromarray((bm_ * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10)))[..., None] / 255.0
rng = np.random.default_rng(3)
speck = rng.random((N, N)).astype(np.float32)
speck = np.array(Image.fromarray((speck * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)[..., None] / 255.0
stub_col = np.array([0.050, 0.030, 0.019], np.float32)
amt = soft * (0.10 + 0.20 * speck)
px[..., :3] = px[..., :3] * (1 - amt) + stub_col * amt
P('stubble texels', int((bm_ > 0).sum()))
# ---------- 2. skin tone: a touch less pink, a touch more olive ----------
sk = mask_of(lambda p: p.material_index == SKIN, 3)[..., None]
c = px[..., :3]; L = (c @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
olive = np.clip(c * np.array([0.985, 1.0, 0.975], np.float32) + (L - c) * 0.025, 0, 1)
px[..., :3] = c * (1 - sk) + olive * sk
# ---------- 3. hair: deepen the base mass between curls ----------
hm = mask_of(lambda p: p.material_index == HAIR, 3)[..., None]
px[..., :3] = px[..., :3] * (1 - hm * 0.28)
img.pixels = px.ravel().tolist(); img.pack()
# ---------- 4. curls: brighter tips on half of them, and more volume at the temples and on top ----------
cur = bpy.data.objects['Chad_Hair_Curls']; cm = cur.data; ca = cm.color_attributes['curl_col']
nv = len(cm.vertices); seg = 31 * 6   # verts per ringlet in the clump builder (26+1 rings x 6) or the fringe (31 x 6): brighten by ringlet id
cols = np.array([ca.data[i].color[:] for i in range(nv)], np.float32)
r_ = random.Random(11)
for start in range(0, nv, 162):
    if r_.random() < 0.5: cols[start:start + 162, :3] = np.clip(cols[start:start + 162, :3] * np.array([1.75, 1.35, 1.05], np.float32), 0, 1)
for i in range(nv): ca.data[i].color = cols[i]
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(body, dg)
hair_cols = cols[::162, :3]
verts, faces, vcol = [], [], []
def ringlet(base, down, out, length, radius, tube, turns, col):
    side = down.cross(out).normalized(); out = side.cross(down).normalized(); n_seg, n_side = 26, 6; r0 = len(verts)
    for i in range(n_seg + 1):
        t = i / n_seg; ang = 2 * math.pi * turns * t; rr = radius * (0.65 + 0.35 * math.sin(math.pi * t))
        cc = base + down * (length * t) + side * (rr * math.cos(ang)) + out * (rr * math.sin(ang) + 0.003)
        tang = (down * length + (side * (-math.sin(ang)) + out * math.cos(ang)) * rr * 2 * math.pi * turns).normalized()
        u = tang.cross(out).normalized(); vv = tang.cross(u).normalized(); tr = tube * (1 - 0.55 * t)
        for k in range(n_side):
            th = 2 * math.pi * k / n_side; verts.append(cc + (u * math.cos(th) + vv * math.sin(th)) * tr); vcol.append(col)
    for i in range(n_seg):
        for k in range(n_side):
            a_ = r0 + i * n_side + k; b_ = r0 + i * n_side + (k + 1) % n_side; faces.append((a_, b_, b_ + n_side, a_ + n_side))
hairf = [p for p in me.polygons if p.material_index == HAIR]
temple = [p for p in hairf if abs(p.center.x) > 0.045 and EYE_Z - 0.015 < p.center.z < EYE_Z + 0.07 and p.center.y < 0.05]
top = [p for p in hairf if p.center.z > EYE_Z + 0.09]
r_.shuffle(temple); r_.shuffle(top); added = 0
for p, (lo, hi, rad) in [(p, (0.026, 0.040, (0.0055, 0.0080))) for p in temple[:70]] + [(p, (0.018, 0.030, (0.0060, 0.0090))) for p in top[:90]]:
    out = Vector(p.normal).normalized()
    if out.length < 0.5: continue
    down = (Vector((0, 0, -1)) * (0.8 if abs(p.center.x) > 0.045 else 0.45) + out * 0.5 + Vector((r_.uniform(-.3, .3), r_.uniform(-.3, .3), 0))).normalized()
    col = tuple(hair_cols[r_.randrange(len(hair_cols))] * (np.array([1.75, 1.35, 1.05]) if r_.random() < 0.5 else 1.0)) + (1,)
    ringlet(Vector(p.center) - out * 0.003, down, out, r_.uniform(lo, hi), r_.uniform(*rad), 0.0028, r_.uniform(1.3, 2.2), tuple(min(1, v) for v in col))
    added += 1
bm2 = bmesh.new(); bm2.from_mesh(cm)
base_i = len(bm2.verts)
lay = bm2.verts.layers.float_color.get('curl_col') or bm2.verts.layers.float_color.new('curl_col')
nvs = [bm2.verts.new(v) for v in verts]
for v, cc in zip(nvs, vcol): v[lay] = cc
for f_ in faces:
    try: bm2.faces.new([nvs[i] for i in f_]).smooth = True
    except ValueError: pass
bm2.to_mesh(cm); bm2.free(); cm.calc_loop_triangles()
P('curls added', added, '; curls mesh tris', len(cm.loop_triangles))
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
