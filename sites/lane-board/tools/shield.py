"""The windshield of the yellow car, from where the greeter stands, in the Paid ahead lane.
   python shield.py <out.png> <pixels wide> <light samples> [threads] [x0,x1,y0,y1 for a part of it, 0 to 1 from the lower left]

   Two surfaces make the car. TOP runs up the windshield and over the roof and bends down into the side windows. LOW is
   the hood, the fenders and the doors. Every panel is cut out of one of them with a rounded edge and a real gap."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from scipy.spatial import Delaunay
from scipy.interpolate import PchipInterpolator as Pchip
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from skimage.measure import points_in_poly
from mathutils import Vector, Euler
from car import clear, put, material
import things

rad, cos, sin = np.radians, np.cos, np.sin
def total(f, x): return np.concatenate([[0], np.cumsum((f[1:] + f[:-1]) / 2 * np.diff(x))])

# ---------------------------------------------------------------- the two surfaces
T = np.linspace(-.3, 3.3, 3601); TH = gaussian_filter1d(rad(Pchip([-.3, 0, .4, .75, .92, 1.03, 1.16, 1.4, 1.9, 2.6, 3.3], [31.5, 31, 29, 25.5, 22, 15, 9, 4.5, 0, -5, -12])(T)), 30)
PX, PZ = -total(cos(TH), T), total(sin(TH), T); PX -= np.interp(0, T, PX); PZ += 1.02 - np.interp(0, T, PZ)
WIDE = Pchip([-.3, 0, .92, 1.2, 1.9, 3.3], [.705, .69, .555, .535, .54, .50]); BACK = Pchip([-.3, 0, .92, 1.25, 3.3], [.21, .20, .11, .03, 0]); DOWN = Pchip([-.3, 0, .92, 1.3, 3.3], [.045, .045, .055, .05, .05])
A = np.linspace(0, 2.4, 4801); BEND = gaussian_filter1d(rad(Pchip([0, .98, 1.03, 1.09, 1.16, 1.22, 1.4, 2.4], [0, 0, 8, 34, 58, 64, 65, 66])(A)), 14, mode='nearest'); OUT, FALL = total(cos(BEND), A), total(sin(BEND), A)

def top(a, t):
    s = np.abs(a); w = WIDE(t); q = np.minimum(s, 1.25) ** 2.2; g = np.interp(s, A, FALL)
    return np.stack([np.interp(t, T, PX) - BACK(t) * q - .28 * w * g, np.sign(a) * w * np.interp(s, A, OUT), np.interp(t, T, PZ) - DOWN(t) * q - w * g], -1)

B = np.linspace(0, 1.9, 3801); ROLL = gaussian_filter1d(rad(Pchip([0, .4, .7, .79, .84, .90, .97, 1.1, 1.4, 1.9], [0, 3, 7, 12, 27, 54, 75, 86, 93, 98])(B)), 24, mode='nearest'); LY, LZ = total(cos(ROLL), B), total(sin(ROLL), B)
def low(s, x):
    k = np.abs(s); crease = .40 - .10 * x; lift = .017 / (1 + np.exp(-(crease - k) / .011)) * np.clip((x + .15) / .4, 0, 1)
    return np.stack([x, np.sign(s) * np.interp(k, B, LY), 1.0 - .055 * np.maximum(x, 0) - .085 * np.maximum(x, 0) ** 2 + .01 * np.minimum(x, 0) - np.interp(k, B, LZ) + lift], -1)

def normal(surf, p, e=1e-3):
    u, v = p[:, 0], p[:, 1]; n = np.cross(surf(u + e, v) - surf(u - e, v), surf(u, v + e) - surf(u, v - e)); n /= np.linalg.norm(n, axis=1, keepdims=True)
    return n * np.sign(np.sum(n * (surf(u, v) - [-.6, 0, .5]), 1, keepdims=True))   # always away from the middle of the car

# ---------------------------------------------------------------- cutting a panel out of a surface
def around(p, step):                                                         # the same outline with a point every `step`
    q = np.vstack([p, p[:1]]); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); n = max(8, int(d[-1] / step)); s = np.linspace(0, d[-1], n, endpoint=False); return np.stack([np.interp(s, d, q[:, 0]), np.interp(s, d, q[:, 1])], -1)
def rounded(p, r, n=10):                                                     # corners of a polygon made round: r for all, or one for each
    out = []; m = len(p); r = [r] * m if np.isscalar(r) else r
    for i in range(m):
        a, b, c = p[i - 1], p[i], p[(i + 1) % m]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); k = min(r[i], .48 * lu, .48 * lv)
        if k < 1e-6: out.append(b); continue
        u, v = b + u / lu * k, b + v / lv * k; out += [(1 - s) ** 2 * u + 2 * s * (1 - s) * b + s * s * v for s in np.linspace(0, 1, n)]
    return np.array(out)
def mesh(name, co, faces, no, mat, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(co.tolist(), [], faces); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if uv is not None: idx = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', idx); me.uv_layers.new(name='uv').data.foreach_set('uv', uv[idx].astype(np.float32).ravel())
    if no is not None: me.normals_split_custom_set_from_vertices(no.tolist())
    me.materials.append(mat); return put(bpy.data.objects.new(name, me))
def panel(name, line, surf, mat, wide=1., step=.014, lip=.0035, deep=.02, uv=None):
    k = np.array([wide, 1.]); edge = around(line * k, .006); area = np.sum(edge[:, 0] * np.roll(edge[:, 1], -1) - np.roll(edge[:, 0], -1) * edge[:, 1]); edge = edge if area > 0 else edge[::-1]
    lo, hi = edge.min(0), edge.max(0); g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2)
    tan = np.roll(edge, -1, 0) - np.roll(edge, 1, 0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); out = np.stack([tan[:, 1], -tan[:, 0]], -1)
    g = g[points_in_poly(g, edge - out * step * .55)]; p = np.vstack([edge, g]); tri = Delaunay(p).simplices; tri = tri[points_in_poly(p[tri].mean(1), edge)]
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]; u_, v_ = b - a, c - a; cw = u_[:, 0] * v_[:, 1] - u_[:, 1] * v_[:, 0] < 0; tri[cw] = tri[cw][:, ::-1]
    co, no = surf(*(p / k).T), normal(surf, p / k); faces = tri.tolist(); m = len(edge); P, N = co[:m], no[:m]
    O = surf(*((edge + out * 2e-3) / k).T) - P; O -= N * np.sum(O * N, 1, keepdims=True); O /= np.linalg.norm(O, axis=1, keepdims=True); rings, rn, last = [co], [no], np.arange(m)
    for j, ang in enumerate([.35, .75, 1.15, 1.5708, None]):
        s, c_ = (1, 0) if ang is None else (sin(ang), cos(ang)); q = P + O * lip * s - N * (lip * (1 - c_) if ang is not None else deep); here = np.arange(m) + sum(len(r) for r in rings); rings.append(q); rn.append(N * c_ + O * s)
        faces += [[int(last[i]), int(here[i]), int(here[(i + 1) % m]), int(last[(i + 1) % m])] for i in range(m)]; last = here
    t0 = tri[len(tri) // 2]; faces = faces if np.dot(np.cross(co[t0[1]] - co[t0[0]], co[t0[2]] - co[t0[0]]), no[t0[0]]) > 0 else [f[::-1] for f in faces]
    u = None if uv is None else uv(np.vstack([p / k] + [edge / k] * 5)); return mesh(name, np.vstack(rings), faces, np.vstack(rn), mat, u)
def both(name, line, *a, **k): return [panel(name, line, *a, **k), panel(name, line * [-1, 1], *a, **k)]

def sweep(name, path, up, prof, mat, scale=None):                            # a profile pulled along a line in space; scale: one number for each point
    path = np.asarray(path, float); n = len(path); tan = np.gradient(path, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); side = np.cross(tan, up); side /= np.linalg.norm(side, axis=1, keepdims=True); u = np.cross(side, tan)
    s = np.ones(n) if scale is None else np.asarray(scale); m = len(prof); co = (path[:, None] + (side[:, None] * prof[None, :, :1] + u[:, None] * prof[None, :, 1:]) * s[:, None, None]).reshape(-1, 3)
    f = [[i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j] for i in range(n - 1) for j in range(m)] + [list(range(m))[::-1], [(n - 1) * m + j for j in range(m)]]
    o = mesh(name, co, f, None, mat); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = rad(38); return o
def soft_box(size, at, mat, r=.03, turn=(0, 0, 0), levels=4):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 6; b.limit_method = 'NONE'
    for f in o.data.polygons: f.use_smooth = True
    w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); o.location = at; o.rotation_euler = turn; o.data.materials.append(mat); return o
def nodes(name): m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; return m, t, t.nodes.new, t.links.new, t.nodes['Principled BSDF'], t.nodes['Material Output']
def picture(a, name, colour=False):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; b = np.ones((h, w, 4), np.float32); b[..., :3] = a[::-1]; im.pixels.foreach_set(b.ravel()); im.pack(); return im
def grain(shape, size, seed): g = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), size, mode='wrap'); return g / g.std()

# ---------------------------------------------------------------- what things are made of
def paint():
    m, t, n, link, p, o = nodes('paint'); p.inputs['Base Color'].default_value = (.88, .475, .012, 1); p.inputs['Roughness'].default_value = .42; p.inputs['Coat Weight'].default_value = 1; p.inputs['Coat Roughness'].default_value = .025; p.inputs['Specular IOR Level'].default_value = .35; return m
def bumpy(name, tone, rough, size, amount):
    m, t, n, link, p, o = nodes(name); p.inputs['Base Color'].default_value = (*tone, 1); p.inputs['Roughness'].default_value = rough; ns, bp, co = n('ShaderNodeTexNoise'), n('ShaderNodeBump'), n('ShaderNodeTexCoord'); ns.inputs['Scale'].default_value = size; ns.inputs['Detail'].default_value = 3
    link(co.outputs['Object'], ns.inputs['Vector']); link(ns.outputs[0], bp.inputs['Height']); bp.inputs['Strength'].default_value = amount; bp.inputs['Distance'].default_value = .0006; link(bp.outputs[0], p.inputs['Normal']); return m

GT, HW = .92, .625                                                           # the glass is 1 across on either side, .92 m high along the slope; HW: how wide "1" is, on average
def glass():
    """Red: the black border baked on the glass, with its dots. Green: road dust, thinner where the wipers go. Blue: the tinted strip."""
    h, w = 1840, 2500; t, a = np.mgrid[0:h, 0:w]; t = GT * (1 - (t + .5) / h); a = ((a + .5) / w * 2 - 1); x = a * (.69 + (.555 - .69) * t / GT); r = .075
    half = .69 + (.555 - .69) * t / GT; qx, qy = np.abs(x) - half + r, np.abs(t - GT / 2) - GT / 2 + r; d = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)
    band = .030 + .020 * np.clip(1 - t / .07, 0, 1) + .014 * np.clip((t - GT + .10) / .10, 0, 1) + .050 * np.exp(-(x / .085) ** 4) * np.clip((t - GT + .2) / .1, 0, 1); fr = np.clip((band - d) / .0012 + .5, 0, 1); g = .0072
    row = np.floor(t / g); cx = (np.mod(x + (row % 2) * g / 2, g) - g / 2); cy = np.mod(t, g) - g / 2; size = .0034 * np.clip(1 - (d - band) / .024, 0, 1) ** .8; dots = np.clip((size - np.hypot(cx, cy)) / .0007 + .5, 0, 1) * (size > .0004); fr = np.maximum(fr, dots)
    def swept(px, pt, long): dist = np.hypot(x - px, t - pt); return np.clip((long - dist) / .012 + .5, 0, 1) * np.clip((dist - .13) / .02 + .5, 0, 1)
    clean = np.maximum(swept(.50, -.06, .70), swept(-.10, -.07, .60)); cloud = grain((h // 4, w // 4), 26, 5).repeat(4, 0).repeat(4, 1)[:h, :w]; fine = grain((h, w), 1.1, 6); dust = (1 - .82 * clean) * np.clip(.034 + .012 * cloud + .009 * fine, 0, .2) + .045 * np.clip(1 - d / .10, 0, 1) ** 2
    im = picture(np.stack([fr, np.clip(dust, 0, 1), np.clip((t - GT + .17) / .15, 0, 1) ** 1.3], -1), 'glass')
    m, tr, n, link, p, o = nodes('glass'); tx, sep = n('ShaderNodeTexImage'), n('ShaderNodeSeparateColor'); tx.image = im; tx.extension = 'EXTEND'; link(tx.outputs[0], sep.inputs[0]); tint = n('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.inputs[6].default_value = (.74, .85, .82, 1); tint.inputs[7].default_value = (.17, .30, .33, 1); link(sep.outputs[2], tint.inputs[0])
    thru, gl, fz, mul, mx = n('ShaderNodeBsdfTransparent'), n('ShaderNodeBsdfGlossy'), n('ShaderNodeFresnel'), n('ShaderNodeMath'), n('ShaderNodeMixShader'); link(tint.outputs[2], thru.inputs[0]); gl.inputs['Roughness'].default_value = 0; gl.inputs[0].default_value = (1, 1, 1, 1); fz.inputs[0].default_value = 1.52; mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 2.1; mul.use_clamp = True
    link(fz.outputs[0], mul.inputs[0]); link(mul.outputs[0], mx.inputs[0]); link(thru.outputs[0], mx.inputs[1]); link(gl.outputs[0], mx.inputs[2]); p.inputs['Base Color'].default_value = (.006, .006, .007, 1); p.inputs['Roughness'].default_value = .06; m1, m2, df = n('ShaderNodeMixShader'), n('ShaderNodeMixShader'), n('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value = (.60, .53, .43, 1)
    link(sep.outputs[0], m1.inputs[0]); link(mx.outputs[0], m1.inputs[1]); link(p.outputs[0], m1.inputs[2]); link(sep.outputs[1], m2.inputs[0]); link(m1.outputs[0], m2.inputs[1]); link(df.outputs[0], m2.inputs[2]); link(m2.outputs[0], o.inputs[0]); return m
def side_glass():
    m, t, n, link, p, o = nodes('side'); thru, gl, fz, mul, mx = n('ShaderNodeBsdfTransparent'), n('ShaderNodeBsdfGlossy'), n('ShaderNodeFresnel'), n('ShaderNodeMath'), n('ShaderNodeMixShader'); thru.inputs[0].default_value = (.55, .66, .64, 1); gl.inputs['Roughness'].default_value = 0; fz.inputs[0].default_value = 1.52; mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 2; mul.use_clamp = True
    link(fz.outputs[0], mul.inputs[0]); link(mul.outputs[0], mx.inputs[0]); link(thru.outputs[0], mx.inputs[1]); link(gl.outputs[0], mx.inputs[2]); link(mx.outputs[0], o.inputs[0]); return m

def ground():
    """The Paid ahead lane: turquoise paint on asphalt, worn where the tires run, a white line on either side."""
    n = 3200; m = 1.8; y, x = np.mgrid[0:n, 0:n] / n * 2 * m - m; fine, mid, big = grain((n, n), 1.6, 1), grain((n, n), 12, 2), grain((n, n), 110, 3); tar = np.stack([.052 + .012 * fine + .004 * mid] * 3, -1) * [1, 1.02, 1.08]
    wear = np.clip((np.exp(-((np.abs(x) - .78) / .20) ** 2) * .8 + .28 * big + .30 * mid + .20 * fine - .95) * 1.6, 0, 1); tone = np.array([.035, .46, .41]) * (1 + .05 * big + .05 * mid + .05 * fine)[..., None]; c = tar + (tone - tar) * (1 - .85 * wear)[..., None]
    line = np.clip((.055 - np.abs(np.abs(x) - 1.47)) / .004 + .5, 0, 1) * np.clip(1.15 - .5 * np.clip(mid + .6 * fine - .8, 0, 2), 0, 1); c = c + (np.array([.80, .79, .74]) - c) * line[..., None]; out = np.clip((np.abs(x) - 1.525) / .01, 0, 1)[..., None]; c = c + (tar - c) * out
    c = np.clip(c, 0, 1); im = picture(np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055), 'lane', True); mt, t, nn, link, p, o = nodes('lane'); tx = nn('ShaderNodeTexImage'); tx.image = im; link(tx.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .82; h = nn('ShaderNodeBump'); hh = nn('ShaderNodeTexImage'); hh.image = picture(np.stack([.5 + .12 * fine] * 3, -1), 'rough'); link(hh.outputs[0], h.inputs['Height']); h.inputs['Strength'].default_value = .5; h.inputs['Distance'].default_value = .003; link(h.outputs[0], p.inputs['Normal'])
    # The texture runs across the car: x of the picture is y of the world.
    for i in range(-5, 2): mesh('lane', np.array([[m, -m, 0], [m, m, 0], [-m, m, 0], [-m, -m, 0]], float) + [i * 2 * m, 0, 0], [[0, 1, 2, 3]], None, mt, np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))
    tarmac = material('tarmac', Base_Color=(.052, .053, .056), Roughness=.85); [mesh('beside', np.array([[8, k * m, 0], [8, k * 30, 0], [-30, k * 30, 0], [-30, k * m, 0]], float), [[0, 1, 2, 3]], None, tarmac) for k in (-1, 1)]

def sky(strength=.68, sun=4.2, side=(.0, -.86, .51)):
    s = bpy.context.scene; w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; t = w.node_tree; n, link = t.nodes.new, t.links.new; bg = t.nodes['Background']; tc, sep, ramp, ns, cr, mx = n('ShaderNodeTexCoord'), n('ShaderNodeSeparateXYZ'), n('ShaderNodeValToRGB'), n('ShaderNodeTexNoise'), n('ShaderNodeValToRGB'), n('ShaderNodeMix')
    link(tc.outputs['Generated'], sep.inputs[0]); link(sep.outputs['Z'], ramp.inputs[0]); e = ramp.color_ramp.elements; e[0].position = 0; e[0].color = (.80, .84, .88, 1); e[1].position = 1; e[1].color = (.17, .36, .74, 1); k = e.new(.35); k.color = (.46, .64, .90, 1); ns.inputs['Scale'].default_value = 1.7; ns.inputs['Detail'].default_value = 7; ns.inputs['Roughness'].default_value = .50; link(tc.outputs['Generated'], ns.inputs['Vector'])
    link(ns.outputs[0], cr.inputs[0]); c = cr.color_ramp.elements; c[0].position = .54; c[0].color = (0, 0, 0, 1); c[1].position = .74; c[1].color = (1, 1, 1, 1); mx.data_type = 'RGBA'; link(cr.outputs[0], mx.inputs[0]); link(ramp.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (1.7, 1.7, 1.7, 1); link(mx.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = strength
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = rad(.9); l.color = (1, .945, .86); o = put(bpy.data.objects.new('sun', l)); o.rotation_euler = Vector(side).to_track_quat('Z', 'Y').to_euler()

# ---------------------------------------------------------------- the car
def body():
    yellow, black, rubber, trim = paint(), bumpy('plastic', (.016, .016, .018), .52, 900, .35), material('rubber', Base_Color=(.008, .008, .009), Roughness=.55), material('trim', Base_Color=(.010, .010, .012), Roughness=.22)
    r = .11; frame = rounded(np.array([[-1, 0], [1, 0], [1, GT], [-1, GT]], float) * [HW, 1], .075, 16) / [HW, 1]
    panel('glass', frame, top, glass(), HW, .012, .001, .004, uv=lambda p: np.stack([(p[:, 0] + 1) / 2, p[:, 1] / GT], -1))
    e = around(frame * [HW, 1], .012); tan = np.roll(e, -1, 0) - np.roll(e, 1, 0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); o = np.stack([tan[:, 1], -tan[:, 0]], -1); q = (e + o * .0065) / [HW, 1]; P, N = top(*q.T), normal(top, q)
    c = bpy.data.curves.new('seal', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .0068; c.bevel_resolution = 4; sp = c.splines.new('POLY'); sp.points.add(len(P) - 1); sp.use_cyclic_u = True; sp.points.foreach_set('co', np.c_[P - N * .003, np.ones(len(P))].astype(np.float32).ravel()); c.materials.append(rubber); put(bpy.data.objects.new('seal', c))
    # The roof and the two pillars are one panel with the glass cut out of it: a horseshoe.
    g = .024; inner = [[1 + g * 1.5, -.16], [1 + g * 1.5, GT - .07]] + [[(1 + g * 1.5) - (.075 + g) / HW * (1 - cos(k)), GT - .07 + (.07 + g) * sin(k)] for k in np.linspace(0, math.pi / 2, 12)]
    half = np.array(inner + [[0, GT + g]]); left = half[::-1][1:] * [-1, 1]; line = np.vstack([half, left, [[-1.205, -.16], [-1.205, GT], [-1.205, 1.6], [-1.205, 3.0], [1.205, 3.0], [1.205, 1.6], [1.205, GT], [1.205, -.16]]]); panel('roof', line, top, yellow, HW, .016, .003, .015)
    both('window', rounded(np.array([[1.235, -.05], [1.235, 2.2], [1.95, 2.2], [1.95, -.05]]) * [HW, 1], .01) / [HW, 1], top, side_glass(), HW, .02, .001, .004); both('rail', np.array([[1.213, -.12], [1.213, 2.6], [1.243, 2.6], [1.243, -.12]]), top, trim, HW, .012, .002, .01)
    # The hood, the fenders, the doors.
    rear = lambda s: .100 - .245 * (np.abs(s) / .74) ** 2.2; side = lambda x: .748 - .055 * x; s = np.linspace(-.728, .728, 61); hood = np.vstack([np.c_[s, rear(s)], [[side(1.5) - .004, 1.5], [-side(1.5) + .004, 1.5]]]); hood = rounded(hood, [.03] + [0] * 59 + [.03, 0, 0]); panel('hood', hood, low, yellow, 1, .016, .004, .03)
    x = np.linspace(1.5, -.262, 40); both('fender', np.vstack([np.c_[side(x) + .004, x], [[1.75, -.262], [1.75, 1.5]]]), low, yellow, 1, .016, .003, .03); both('door', np.array([[.80, -.269], [.80, -2.3], [1.75, -2.3], [1.75, -.269]]), low, yellow, 1, .018, .003, .03); both('belt', np.array([[.782, -.29], [.782, -2.3], [.803, -2.3], [.803, -.29]]), low, trim, 1, .012, .003, .01)
    # The grille between the hood and the glass, with its slots.
    u = np.linspace(-1, 1, 241); v = np.linspace(0, 1, 40); low_edge = top(u * 1.0, np.full_like(u, -.012)); hy = np.interp(np.abs(u), [0, 1], [0, .72]) * np.sign(u); front = low(hy, rear(hy) + .02) - [0, 0, .022]; P = low_edge[:, None] * (1 - v[None, :, None]) + front[:, None] * v[None, :, None]; P[..., 2] -= .012 * np.sin(np.pi * v)[None]
    slot = (np.mod(np.arange(len(u)), 6) < 3)[:, None] & ((v > .34) & (v < .74))[None] & (np.abs(u) < .80)[:, None]; P[..., 2] -= .02 * slot; m = len(v); f = [[i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1] for i in range(len(u) - 1) for j in range(m - 1)]; o = mesh('grille', P.reshape(-1, 3), f, None, black); o.modifiers.new('e', 'EDGE_SPLIT').split_angle = rad(40)
    for y in (-.27, .27): p = low(np.array([y]), np.array([rear(y) + .055]))[0]; soft_box((.026, .034, .012), p + [0, 0, .004], black, .005, (0, .06, 0))
    # Mirrors.
    for k in (-1, 1):
        o = soft_box((.105, .205, .135), (-.40, k * 1.005, 1.035), yellow, .05, (0, rad(8), k * rad(-9))); o = soft_box((.112, .165, .05), (-.402, k * .985, .978), black, .022, (0, rad(8), k * rad(-9))); soft_box((.060, .13, .028), (-.385, k * .870, .972), black, .013, (0, 0, k * rad(-6)))
    return black, rubber, trim

def wipers(black, rubber):
    """Both rest pointing to the passenger's side, the way they do on a car driven on the right."""
    blade = np.array([[-.0055, 0], [-.0075, .0035], [-.0040, .0085], [.0005, .0125], [.0030, .0120], [.0050, .0060], [.0068, .0030], [.0055, 0]]); lipp = np.array([[-.0012, -.0065], [-.0022, .001], [.0022, .001], [.0012, -.0065]]); bar = np.array([[-.009, -.003], [-.0085, .0025], [-.005, .0045], [.005, .0045], [.0085, .0025], [.009, -.003]])
    satin = material('satin', Base_Color=(.020, .020, .022), Roughness=.34)
    for y0, y1, t0, t1, pivot in ((.80, -.10, .072, .102, (.905, -.040)), (-.17, -.905, .078, .098, (-.065, -.050))):
        a = np.linspace(y0, y1, 70); t = t0 + (t1 - t0) * np.linspace(0, 1, 70) + .010 * sin(np.linspace(0, math.pi, 70)); q = np.c_[a, t]; P, N = top(a, t), normal(top, q); s = np.interp(np.linspace(0, 1, 70), [0, .06, .5, .94, 1], [.45, .85, 1.12, .85, .45]); sweep('blade', P + N * .0075, np.array([.45, 0, .89]), blade, satin, s); sweep('lip', P + N * .0062, np.array([.45, 0, .89]), lipp, rubber)
        mid = P[35] + N[35] * .020; foot = top(np.array([pivot[0]]), np.array([pivot[1]]))[0] + [0, 0, .016]; k = np.linspace(0, 1, 40)[:, None]; hump = np.array([[.0, 0, .016]]) * np.sin(np.pi * k ** .8); sweep('arm', foot * (1 - k) + mid * k + hump, np.array([.45, 0, .89]), bar, satin, np.interp(k[:, 0], [0, .3, 1], [1.5, 1.15, .72]))
        soft_box((.042, .050, .024), foot + [0, 0, -.002], satin, .010, (0, -.4, 0)); bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=.013, location=foot + [.006, 0, .011]); o = bpy.context.object; o.scale = (1, 1, .55); o.data.materials.append(satin); [setattr(f, 'use_smooth', True) for f in o.data.polygons]; soft_box((.018, .040, .012), mid + [0, 0, .002], satin, .005, (0, -.45, 0))

def inside():
    pad, dark, hide, thread = bumpy('pad', (.022, .023, .026), .62, 420, .5), material('dark', Base_Color=(.012, .012, .014), Roughness=.7), bumpy('hide', (.235, .088, .030), .40, 260, .45), material('thread', Base_Color=(.50, .30, .15), Roughness=.7)
    # The dash: a pad with a hood over the dials, a grille for the warm air and a lip.
    x, y = np.meshgrid(np.linspace(-.02, -.78, 150), np.linspace(-.74, .74, 260), indexing='ij'); z = .962 + .012 * np.exp(-((x + .30) / .22) ** 2) - .9 * np.maximum(-.66 - x, 0) ** 1.35; dial = np.exp(-((y - .36) / .185) ** 6) * np.clip((-.36 - x) / .16, 0, 1) ** 1.4 * np.clip((x + .76) / .06, 0, 1) ** .6; z = z + .062 * dial - .02 * (np.abs(y) / .74) ** 4
    air = (np.abs(x + .215) < .020) & (np.abs(y) < .46) & (np.mod(y, .014) < .0085); z = z - .012 * air; n, m = x.shape; mesh('dash', np.stack([x, y, z], -1).reshape(-1, 3), [[i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1] for i in range(n - 1) for j in range(m - 1)], None, pad)
    # The wheel, leaning toward the driver.
    up = Vector((-.90, 0, .43)).normalized(); at = Vector((-.905, .36, .925)); q = up.to_track_quat('Z', 'Y'); M = q.to_matrix(); leather, steel = bumpy('wrap', (.30, .125, .045), .38, 700, .35), material('steel', Base_Color=(.62, .62, .62), Metallic=1., Roughness=.24)
    bpy.ops.mesh.primitive_torus_add(major_radius=.183, minor_radius=.0150, major_segments=160, minor_segments=24, location=at, rotation=q.to_euler()); o = bpy.context.object; o.data.materials.append(leather); [setattr(f, 'use_smooth', True) for f in o.data.polygons]
    for ang in (rad(8), rad(172), rad(270)): d = M @ Vector((cos(ang), sin(ang), 0)); mid = at + d * .105 - up * .012; b = soft_box((.17, .026, .007), mid, steel, .003); b.rotation_euler = (q @ Euler((0, 0, float(ang))).to_quaternion()).to_euler()
    b = soft_box((.12, .105, .045), at - up * .012, dark, .020); b.rotation_euler = q.to_euler(); b = soft_box((.09, .09, .26), at - up * .16, dark, .03); b.rotation_euler = q.to_euler()
    # Two seats and the bench behind them: channels sewn across a cognac hide.
    def seat(y, wide=.50, back=-1.50, bench=False):
        lean = rad(20)
        for i in range(7 if bench else 5): w = wide / (7 if bench else 5); yy = y - wide / 2 + w * (i + .5); soft_box((.105, w * 1.02, .60), (back - .115, yy, .82), hide, .030, (0, -lean, 0)); soft_box((.50, w * 1.02, .13), (back + .24, yy, .50), hide, .030, (0, rad(-7), 0))
        for k in (-1, 1): soft_box((.15, .085, .56), (back - .085, y + k * (wide / 2 + .018), .80), hide, .038, (0, -lean, 0)); soft_box((.48, .08, .15), (back + .25, y + k * (wide / 2 + .016), .515), hide, .036, (0, rad(-7), 0))
        if not bench: soft_box((.10, .27, .17), (back - .245, y, 1.235), hide, .045, (0, -lean, 0)); [soft_box((.012, .012, .16), (back - .215, y + k * .07, 1.12), steel, .005, (0, -lean, 0)) for k in (-1, 1)]
    seat(.365); seat(-.365); seat(0, 1.24, -2.42, True); soft_box((1.05, .17, .22), (-1.22, 0, .47), pad, .03); soft_box((.03, .03, .14), (-1.02, 0, .64), dark, .012, (0, .2, 0)); soft_box((.05, .045, .06), (-1.005, 0, .72), dark, .02)
    soft_box((3.0, 1.52, .04), (-1.5, 0, .27), dark, .01); [soft_box((2.4, .05, .62), (-1.55, k * .765, .64), pad, .02) for k in (-1, 1)]
    # The mirror on the glass.
    p = top(np.array([0.]), np.array([.80]))[0]; soft_box((.034, .245, .068), p + [-.055, 0, -.052], dark, .024, (0, rad(-14), 0)); soft_box((.05, .03, .05), p + [-.022, 0, -.022], dark, .012, (0, rad(-30), 0))

if __name__ == '__main__':
    out, px, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); th = int(sys.argv[4]) if len(sys.argv) > 4 else 4; clear(); black, rubber, trim = body(); wipers(black, rubber); inside(); ground(); sky()
    for x, y, h, s in ((-.9, -5.2, 10.5, 3), (-2.6, 3.4, 9.5, 5)):
        old = set(bpy.data.objects); things.palm(x, y, h, 1.15, s)
        for o in set(bpy.data.objects) - old: o.visible_shadow = False; o.visible_diffuse = False
    s = bpy.context.scene; look = Vector((-.36, 0, 1.13)); up = rad(47); far = 2.95; cam = bpy.data.cameras.new('c'); o = put(bpy.data.objects.new('c', cam)); s.camera = o; cam.lens = 50; o.location = look + Vector((math.cos(up), 0, math.sin(up))) * far; o.rotation_euler = (look - o.location).to_track_quat('-Z', 'Y').to_euler()
    r = s.render; r.engine = 'CYCLES'; r.resolution_x = px; r.resolution_y = round(px * .625); r.threads_mode = 'FIXED'; r.threads = th; k = s.cycles; k.device = 'CPU'; k.samples = n; k.use_denoising = True; k.transparent_max_bounces = 12; k.max_bounces = 8; k.sample_clamp_indirect = 6; k.use_adaptive_sampling = True; k.adaptive_threshold = .012
    v = s.view_settings; v.view_transform = 'Standard'; v.look = 'None'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.filepath = out
    if len(sys.argv) > 5: r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, sys.argv[5].split(','))
    bpy.ops.render.render(write_still=True); print('SAVED', out)
