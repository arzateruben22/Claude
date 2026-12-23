"""What each wash does to the yellow car.
   python wash.py <sedan|suv|van> <1|2|3|4|5> <side|up> <out.png> <px per metre> <samples> [threads]
   side: nose to the right, for a row. up: nose up, for a bay. 5: a gift, with a bow."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from car import *
from mathutils import Euler
import car as C; C.PLAIN = True; kind, what, way, out, ppm, n = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6]); th = int(sys.argv[7]) if len(sys.argv) > 7 else 2; up = way == 'up'
YELLOW = (.86, .47, .008); clear(); W, H = (6.6, 6.0) if up else (7.6, 4.2); L = KINDS[kind]['L']; wide = KINDS[kind]['W'] / 2
def foam(color, cover, thick, seed, big=.7, small=.09):
    def lay(s, here):
        X, Y, Z, D = s['X'], s['Y'], s['Z'], s['D']; q = X.shape; a = noise(q, big, small, 1.2, seed); warp = noise(q, 1.2, .3, 1.5, seed + 1)
        b = a * .75 + warp * .55 + .30 * step(.0, .25, .26 - D) ; t0 = np.quantile(b[D > 0], 1 - cover); T = np.clip((b - t0) / 1.1, 0, 1.2) ** .55 * thick; T = T * (1 + .09 * noise(q, .16, .04, .8, seed + 2)) + (T > .004) * .0013 * noise(q, .035, .010, .1, seed + 3); on = (T > .004) & (D > .004) & here
        m = material('foam', Base_Color=color, Roughness=.85)
        grid_mesh(X, Y, np.where(D < .06, np.maximum(Z, .30 + (KINDS[kind]['belt'] - .60) * step(0, .06, D)), Z) + np.maximum(T, .001), on, None, 'foam').data.materials.append(m)
    return lay
def drop(x, y, r, color, high=.02, seed=0):
    """A little suds on the ground."""
    k = 220; g = np.linspace(-r * 1.4, r * 1.4, k); X, Y = np.meshgrid(g, g); global GRID; b = noise(X.shape, .5 / .0045 * (g[1] - g[0]) * 60 * .0045 / .5, .05, 1.3, seed) if False else np.random.default_rng(seed).standard_normal((k, k)); f = np.fft.fft2(b); fr = hyp(np.fft.fftfreq(k)[:, None], np.fft.fftfreq(k)[None]); w = np.where(fr > 0, np.maximum(fr, .004) ** -1.9, 0) * (fr < .10); b = np.fft.ifft2(f * w).real; b /= b.std()
    T = 1 - hyp(X, Y) / r + .20 * b; Z = np.clip(T, 0, 1) ** .5 * high * 1.8; m = material('suds', Base_Color=color, Roughness=.85); o = grid_mesh(X, Y, Z + .001, T > .02, None, 'suds'); o.location = (x, y, 0); o.data.materials.append(m)
def tube(points, r, m):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.resolution_u = 24; sp = c.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
    for p, q in zip(sp.bezier_points, points): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = put(bpy.data.objects.new('tube', c)); c.materials.append(m); return o
def bucket(x, y, color, suds=(.93, .94, .95)):
    m = material('bucket', Base_Color=color, Roughness=.35); bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=.135, radius2=.175, depth=.36, end_fill_type='NOTHING', location=(x, y, .18)); bpy.context.object.data.materials.append(m)
    bpy.ops.mesh.primitive_torus_add(major_radius=.178, minor_radius=.011, major_segments=96, location=(x, y, .36)); bpy.context.object.data.materials.append(m); drop(x, y, .150, suds, .10, 4); bpy.context.scene.objects[-1]; bpy.data.objects['suds'].location.z = .27 if 'suds' in bpy.data.objects else 0
    tube([(x - .175, y, .36), (x - .10, y - .20, .37), (x + .10, y - .20, .37), (x + .175, y, .36)], .006, material('wire', Base_Color=CHROME, Metallic=1., Roughness=.3))
def cloth(x, y, z, w, h, color, turn=0, seed=1, folds=.012):
    k = 140; g = np.linspace(-.5, .5, k); U, V = np.meshgrid(g * w, g * h); rg = np.random.default_rng(seed); b = np.fft.fft2(rg.standard_normal((k, k))); fr = hyp(np.fft.fftfreq(k)[:, None], np.fft.fftfreq(k)[None]); q = np.fft.ifft2(b * np.where(fr > 0, np.maximum(fr, .006) ** -1.7, 0) * (fr < .026)).real; q /= np.abs(q).max()
    fuzz = np.fft.ifft2(np.fft.fft2(rg.standard_normal((k, k))) * (fr > .12)).real; e = np.minimum(w / 2 - np.abs(U), h / 2 - np.abs(V)); Z = .012 + folds * (q + 1) * 1.1 + .0005 * fuzz; Z = Z * np.clip(e / .012, .2, 1); o = grid_mesh(U + .03 * q, V + .02 * np.roll(q, 40, 0), Z, np.ones_like(U, bool), None, 'cloth'); o.location = (x, y, z); o.rotation_euler.z = math.radians(turn); o.data.materials.append(material('cloth', Base_Color=color, Roughness=.95)); return o
def mat(x, y, w, h, turn=0, seed=0):
    k = (round(h / .004), round(w / .004)); yy, xx = np.meshgrid(np.linspace(-h / 2, h / 2, k[0]), np.linspace(-w / 2, w / 2, k[1]), indexing='ij'); d = np.minimum(np.maximum(np.abs(xx) - w / 2 + .07, np.abs(yy) - h / 2 + .07), 0) + hyp(np.maximum(np.abs(xx) - w / 2 + .07, 0), np.maximum(np.abs(yy) - h / 2 + .07, 0)) - .07
    rg = np.random.default_rng(seed); pile = rg.standard_normal(k); z = .014 + .0016 * pile + .004 * (np.abs(d + .016) < .010); pad = (np.abs(xx - w * .12) < w * .18) & (np.abs(yy) < h * .26); z = z + pad * .003 * np.sign(np.sin(xx * 210)); rgb = np.where((np.abs(d + .016) < .010)[..., None], (.02, .30, .27), np.where(pad[..., None], (.020, .020, .021), (.040, .041, .045))) * (1 + .14 * pile[..., None])
    o = grid_mesh(xx, yy, z, d < 0, dict(rgb=rgb.astype(np.float32), rough=np.full(k, .9, np.float32)), 'mat'); o.data.materials.append(wired('carpet', dict(rgb='Base Color', rough='Roughness'))); o.location = (x, y, 0); o.rotation_euler.z = math.radians(turn)
def rides(s, x, y): i = np.argmin(np.abs(s['X'][0] - x)); j = np.argmin(np.abs(s['Y'][:, 0] - y)); return float(s['Z'][j, i])
def vac(x, y, turn=0):
    """A shop vacuum from above: tank, lid, handle, four wheels. Returns where its hose begins."""
    teal, dark, steel = material('tank', Base_Color=(.02, .42, .38), Roughness=.30), material('lid', Base_Color=(.030, .031, .034), Roughness=.45), material('grip', Base_Color=CHROME, Metallic=1., Roughness=.25)
    def drum(r, z0, z1, m, soft=.02):
        bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2)); o = bpy.context.object; o.data.materials.append(m); b = o.modifiers.new('b', 'BEVEL'); b.width = soft; b.segments = 5; bpy.ops.object.shade_smooth(); return o
    for a_ in (45, 135, 225, 315): t_ = math.radians(a_ + turn); ball((x + .235 * math.cos(t_), y + .235 * math.sin(t_), .035), (.042, .042, .035), dark)
    drum(.245, .05, .11, dark); drum(.215, .11, .46, teal, .03); drum(.228, .44, .50, teal, .022); drum(.140, .50, .60, dark, .035); drum(.055, .60, .612, material('knob', Base_Color=(.86, .47, .008), Roughness=.4), .004); t_ = math.radians(turn + 90); c_, s_ = math.cos(t_), math.sin(t_)
    tube([(x - .13 * c_ - .10 * s_, y - .13 * s_ + .10 * c_, .60), (x - .10 * s_, y + .10 * c_, .68), (x + .13 * c_ - .10 * s_, y + .13 * s_ + .10 * c_, .60)], .011, steel); t_ = math.radians(turn); return (x + .20 * math.cos(t_), y + .20 * math.sin(t_), .34)
extra = {1: foam((.90, .925, .95), .47, .050, 21, .8, .11), 3: foam((.98, .30, .48), .86, .060, 33, .8, .12)}.get(what)
s = car(kind, YELLOW, seats=(.055, .052, .05), extra=extra, swing=42 if what == 2 else 0); tail, nose = -L / 2, L / 2; right = -wide
MINT, WHITE = (.02, .42, .38), (.86, .87, .88); hx = nose - .66                                        # the middle of the hood
if what == 1:
    if up: bucket(.95, right - .62, MINT); spots = ((.45, right - .42, .13), (.70, right - .95, .07), (1.30, right - .36, .08), (-.30, right - .30, .10), (tail + .5, right - .26, .12), (tail - .16, .30, .10), (nose + .10, -.40, .10))
    else: bucket(tail - .55, .48, MINT); spots = ((tail - .30, .06, .11), (tail - .86, .22, .07), (tail - .42, -.30, .15), (nose + .14, -.52, .11), (tail - .72, -.42, .06), (.9, right - .22, .09))
    cloth(hx, .16, rides(s, hx, .16) + .03, .30, .23, MINT, 24, 3, .03)
    for i, (x, y, r) in enumerate(spots): drop(x, y, r, (.90, .925, .95), .03, 50 + i)
if what == 2:
    hose = material('hose', Base_Color=(.030, .032, .036), Roughness=.42); d0 = s['doors'][0]
    if up: p = vac(-1.35, right - 1.30, 20); way_ = [p, (-.60, right - 1.55, .06), (.35, right - 1.30, .05), (d0 - .95, right - .62, .30), (d0 - .62, -.62, .72)]
    else: p = vac(tail - .80, -.72, -20); way_ = [p, (tail - .05, -1.32, .05), (tail + .9, -1.50, .05), (d0 - 1.6, -1.52, .08), (d0 - .85, -1.12, .50), (d0 - .62, -.62, .72)]
    tube(way_, .030, hose); tube([way_[-1], (d0 - .56, -.30, .62)], .021, material('wand', Base_Color=CHROME, Metallic=1., Roughness=.25)); cloth(hx, .20, rides(s, hx, .20) + .005, .34, .26, WHITE, -18, 5, .02)
if what == 3:
    spots = ((.9, right - .18, .17), (.45, right - .34, .08), (-1.0, right - .16, .13), (tail - .14, -.35, .16), (tail - .12, .50, .12), (nose + .08, .34, .13), (nose + .06, -.52, .12), (-.4, wide + .14, .12)) if up else ((tail - .20, -.30, .22), (tail - .22, .48, .15), (tail - .52, -.05, .10), (nose + .12, .34, .13), (nose + .09, -.55, .15), (-.6, wide + .12, .14), (.9, wide + .10, .10), (tail - .62, .34, .06))
    for i, (x, y, r) in enumerate(spots): drop(x, y, r, (.98, .34, .52), .045, 80 + i)
if what == 4:
    if up: places = ((.85, right - .52, .70, .50, 3), (.85, right - 1.12, .70, .50, -2), (.12, right - .52, .48, .46, -4), (.12, right - 1.12, .48, .46, 4))
    else: places = ((tail - .52, .50, .70, .50, 3), (tail - .52, -.42, .70, .50, -2), (tail - 1.18, .44, .48, .46, -4), (tail - 1.18, -.46, .48, .46, 5))
    for i, (x, y, w_, h_, t_) in enumerate(places): mat(x, y, w_, h_, t_, i + 1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=.075, depth=.035, location=(hx + .04, -.20, rides(s, hx + .04, -.20) + .020)); bpy.context.object.data.materials.append(material('tin', Base_Color=(.62, .02, .02), Roughness=.25)); bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=.062, depth=.004, location=(hx + .04, -.20, rides(s, hx + .04, -.20) + .040)); bpy.context.object.data.materials.append(material('wax', Base_Color=(.80, .62, .25), Roughness=.35)); cloth(hx + .05, .24, rides(s, hx + .05, .24) + .004, .34, .28, WHITE, 14, 9, .018)
if what == 5:
    silk = material('silk', Base_Color=(.62, .010, .045), Roughness=.32, Sheen_Weight=.3, Coat_Weight=.3); X, Y, Z, D = s['X'], s['Y'], s['Z'], s['D']; mid = (s['xt'] + s['xb']) / 2; band = ((np.abs(Y) < .075) | (np.abs(X - mid) < .075)) & (D > .004); lift = np.maximum.reduce([np.roll(Z, k_, 1) for k_ in (-10, -5, 0, 5, 10)]); grid_mesh(X, Y, np.where(D < .05, np.maximum(Z, .5), lift) + .012, band, None, 'ribbon').data.materials.append(silk)
    top = rides(s, mid, 0) + .02
    for a_, big in ((28, 1.), (152, 1.), (-32, .92), (-148, .92), (90, .7), (-90, .7)):
        k_ = 60; u = np.linspace(0, 1, k_); v = np.linspace(-1, 1, 14); U, V = np.meshgrid(u, v); r_ = .46 * big; px_ = r_ * np.sin(math.pi * U) ** .8 * (.55 + .45 * np.sin(math.pi * U)) ; fold = .5 - .5 * np.cos(2 * math.pi * U); xx = r_ * np.sin(math.pi * U); zz = .17 * big * np.sin(2 * math.pi * U) * .9 + .15 * big; yy = V * (.030 + .085 * np.sin(math.pi * U) ** 1.3); zz = zz + .018 * np.cos(V * 3.1) * np.sin(math.pi * U); me = bpy.data.meshes.new('loop'); vs = np.stack([xx, yy, zz], -1).reshape(-1, 3); fs = [(j * k_ + i, j * k_ + i + 1, (j + 1) * k_ + i + 1, (j + 1) * k_ + i) for j in range(13) for i in range(k_ - 1)]; me.from_pydata(vs.tolist(), [], fs); me.polygons.foreach_set('use_smooth', np.ones(len(fs), bool)); o = put(bpy.data.objects.new('loop', me)); o.location = (mid, 0, top); o.rotation_euler.z = math.radians(a_); me.materials.append(silk)
    ball((mid, 0, top + .16), (.075, .075, .06), silk)
    for a_ in (205, 338):
        g_ = np.linspace(0, .85, 60); v = np.linspace(-.07, .07, 10); U, V = np.meshgrid(g_, v); zz = np.zeros_like(U) + .03 + .018 * np.sin(U * 14); o = grid_mesh(U, V + .03 * np.sin(U * 6), zz, (U < .85 - .6 * (.07 - np.abs(V)) * 1.0), None, 'tail'); o.location = (mid, 0, top); o.rotation_euler.z = math.radians(a_); o.data.materials.append(silk)
catcher_ = None; bpy.context.view_layer.update(); from mathutils import Matrix
move = Matrix.Translation((-.62, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') if up else Matrix.Translation((3.1 - nose, .12, 0))      # up: things lie at the right of the car. side: the nose is always at the same place
for o in list(bpy.context.scene.objects):
    if o.type in ('MESH', 'CURVE'): o.matrix_world = move @ o.matrix_world
catcher(); sky(sun=2.9 if what == 4 else 2.7, clouds=1. if what == 4 else .75); render(out, W, H, round(W * ppm), n, th)
