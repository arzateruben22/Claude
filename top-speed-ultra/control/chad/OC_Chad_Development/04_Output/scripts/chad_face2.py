# OC Chad facial structure pass 2 (measured on zoomed grids vs Chad_Original_Front/Profile.png; EC = eye-to-chin).
# python3 -I chad_face2.py -- <in.blend> <out.blend> [jaw_scale nose_scale lip_fwd_mm lip_v mouth_w]
import bpy, sys, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
JAW, NOSE, LIPF, LIPV, MOUTHW = (float(v) for v in a[2:7]) if len(a) >= 7 else (0.88, 0.76, 6.5, 1.16, 0.93)
def P(*s): print('F2', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
body = bpy.data.objects['Chad_Body']; me = body.data
EYE_Z, CHIN_Z = 1.7178, 1.6061; EC = EYE_Z - CHIN_Z
co = np.array([v.co[:] for v in me.vertices]); x, y, z = co[:, 0], co[:, 1], co[:, 2]
t = (EYE_Z - z) / EC
new = co.copy()
r = np.hypot(x, y + 0.01); fade = np.clip((0.115 - r) / 0.03, 0, 1)
# 1. jaw back toward the photo's 1.12 EC at mouth level (pass 1 overshot to 1.33): x scale by height
k = np.interp(t, [0.25, 0.42, 0.55, 0.80, 1.00, 1.20, 1.40], [1.0, 0.97, JAW, JAW + 0.01, 0.93, 0.97, 1.0])
new[:, 0] = x * (1 + (k - 1) * fade)
# 2. nose wings 0.40 -> 0.29 EC: narrow toward the midline round the nose base
wn = np.exp(-((t - 0.30) / 0.10) ** 2) * np.exp(-(x / 0.030) ** 2) * np.clip((-y - 0.070) / 0.012, 0, 1)
new[:, 0] = new[:, 0] * (1 - (1 - NOSE) * wn)
# 3. lips: forward (the photo's lips sit just ahead of the chin in profile), fuller, a little narrower
wl = np.exp(-((t - 0.57) / 0.075) ** 2) * np.exp(-(x / 0.026) ** 2) * np.clip((-y - 0.066) / 0.012, 0, 1)
new[:, 1] -= (LIPF / 1000.0) * wl
mz = EYE_Z - 0.57 * EC
new[:, 2] = new[:, 2] + (z - mz) * (LIPV - 1) * wl
new[:, 0] = new[:, 0] * (1 - (1 - MOUTHW) * wl)
d = np.linalg.norm(new - co, axis=1)
for i, v in enumerate(me.vertices): v.co = new[i]
me.update()
for s in ('Chad_EarStud_L', 'Chad_EarStud_R'):
    o = bpy.data.objects.get(s)
    if o:
        tt = (EYE_Z - o.location.z) / EC; o.location.x *= float(np.interp(tt, [0.25, 0.42, 0.55], [1.0, 0.97, JAW]))
P('params jaw', JAW, 'nose', NOSE, 'lips fwd mm', LIPF, 'lip v', LIPV, 'mouth w', MOUTHW, '| verts moved', int((d > 1e-5).sum()), 'max mm', round(float(d.max()) * 1000, 1))
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
