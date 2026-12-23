"""What the bread lies on: the sheet pan, the round tray, the tongs, the box and the cake. In centimetres, in the light of pan.py.

    python props.py <pan|disc|arc|tongs|shut|box|cake|bag> <out.png> <px across> <samples> [threads]
"""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector
name, out, px, samples = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); threads = int(sys.argv[5]) if len(sys.argv) > 5 else 3
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; rng = np.random.default_rng(7)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def node(t, kind, **v):
    n = t.nodes.new(kind)
    for k, x in v.items(): setattr(n, k, x)
    return n
def mat(name, color, rough, metal=0., aniso=0., noise=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if aniso:
        b.inputs['Anisotropic'].default_value = aniso; g = node(t, 'ShaderNodeTangent', direction_type='RADIAL', axis='Z'); t.links.new(g.outputs[0], b.inputs['Tangent'])
    return m, t, b
def link(ob): s.collection.objects.link(ob); return ob
def mesh(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    ob = link(bpy.data.objects.new(name, me)); ob.data.materials.append(m); return ob
def ring(w, h, r, n=14):
    """A rectangle with round corners, w and h from the middle."""
    p = []
    for cx, cy, a in ((w - r, h - r, 0), (-w + r, h - r, 90), (-w + r, -h + r, 180), (w - r, -h + r, 270)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); p.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return p
def loft(name, rings, m, close=True):
    n = len(rings[0]); v = [q for r in rings for q in r]; f = []
    for k in range(len(rings) - 1):
        for i in range(n): j = (i + 1) % n; f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    if close: f.append([(len(rings) - 1) * n + i for i in range(n)])
    return mesh(name, v, f, m)
def bump(t, b, scale, strength, detail=3, stretch=None):
    tc = node(t, 'ShaderNodeTexCoord'); no = node(t, 'ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = detail; bu = node(t, 'ShaderNodeBump'); bu.inputs['Strength'].default_value = strength; bu.inputs['Distance'].default_value = .05
    src = tc.outputs['Object']
    if stretch: mp = node(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; t.links.new(src, mp.inputs[0]); src = mp.outputs[0]
    t.links.new(src, no.inputs[0]); t.links.new(no.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal']); return no
def field(z, col, rough, w, h, m_kw={}):
    """A surface over a w by h rectangle with a color and a roughness at every point. Nothing where z is 0."""
    ny, nx = z.shape; x = np.linspace(-w / 2, w / 2, nx); y = np.linspace(-h / 2, h / 2, ny); X, Y = np.meshgrid(x, y); on = z > .01; big = on.copy(); big[1:] |= on[:-1]; big[:-1] |= on[1:]; big[:, 1:] |= on[:, :-1]; big[:, :-1] |= on[:, 1:]
    idx = np.full(z.shape, -1, np.int64); idx[big] = np.arange(big.sum()); co = np.stack([X[big], Y[big], np.where(on, z, 0)[big]], -1).astype(np.float32); q = big[:-1, :-1] & big[1:, :-1] & big[:-1, 1:] & big[1:, 1:]; f = np.stack([idx[:-1, :-1][q], idx[:-1, 1:][q], idx[1:, 1:][q], idx[1:, :-1][q]], -1)
    me = bpy.data.meshes.new('f'); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    a = me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(co), 4), np.float32); c[:, :3] = np.broadcast_to(col, z.shape + (3,))[big]; c[:, 3] = np.broadcast_to(rough, z.shape)[big]; a.data.foreach_set('color', c.ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update()
    m, t, b = mat('field', (1, 1, 1), .5, **m_kw); p = node(t, 'ShaderNodeVertexColor', layer_name='paint'); t.links.new(p.outputs['Color'], b.inputs['Base Color']); t.links.new(p.outputs['Alpha'], b.inputs['Roughness']); ob = link(bpy.data.objects.new('f', me)); me.materials.append(m); return ob, m, t, b

ground = True; W, H = 30., 30.; persp = None
def alu(rough, aniso=0., tint=(.86, .865, .87)):
    m, t, b = mat('alu', tint, rough, 1., aniso); return m, t, b
if name == 'pan':
    W, H = 44, 34; w, h, R = 19.2, 14.2, 2.6; m, t, b = alu(.30); r = node(t, 'ShaderNodeTexNoise'); r.inputs['Scale'].default_value = .9; r.inputs['Detail'].default_value = 6; mr = node(t, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .27; mr.inputs['To Max'].default_value = .36; tc = node(t, 'ShaderNodeTexCoord'); t.links.new(tc.outputs['Object'], r.inputs[0]); t.links.new(r.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], b.inputs['Roughness'])
    prof = [(.46 + .46 * math.cos(a), 1.9 + .46 * math.sin(a)) for a in np.linspace(math.pi * 1.35, -.15, 14)] + [(1.02, 1.72), (1.25, .95), (1.5, .30), (1.72, .10), (2.1, .05)]
    loft('pan', [[(x, y, z) for x, y in ring(w - o, h - o, max(R - o, .3))] for o, z in prof], m)
    pm, pt, pb = mat('paper', (.955, .925, .865), .78); pb.inputs['Specular IOR Level'].default_value = .25; bump(pt, pb, .55, .35, 5); lo = 1.95; loft('paper', [[(x, y, z) for x, y in ring(w - o, h - o, .5)] for o, z in ((lo, .10), (lo + .05, .135), (lo + .25, .14), (lo + 3, .14))], pm)
elif name in ('disc', 'arc'):
    W = H = 42; far = 34 if name == 'arc' else 0; m, t, b = alu(.27, .82, (.88, .885, .89)); n = 256 + far * 20
    prof = [(19.6 + .42 * math.cos(a), 1.55 + .42 * math.sin(a)) for a in np.linspace(-1.2, math.pi * .62, 12)] + [(19.2, 1.90), (18.2, 1.84), (17.7, 1.74), (17.1, 1.10), (16.6, .45), (16.2, .22), (15.6, .16), (12, .14), (8, .14), (4, .14), (1, .14)]
    loft('disc', [[(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for i in range(n)] for r, z in [(r + far if r > 1 else r, z) for r, z in prof]], m)
    if far: W, H = 46, 14
    # the lathe's grooves, and the scratches tongs leave
    tc = node(t, 'ShaderNodeTexCoord'); vl = node(t, 'ShaderNodeVectorMath', operation='LENGTH'); sx = node(t, 'ShaderNodeCombineXYZ'); no = node(t, 'ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9; no.inputs['Detail'].default_value = 5; mr = node(t, 'ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .19; mr.inputs['To Max'].default_value = .37
    t.links.new(tc.outputs['Object'], vl.inputs[0]); t.links.new(vl.outputs['Value'], sx.inputs[0]); t.links.new(sx.outputs[0], no.inputs[0]); t.links.new(no.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], b.inputs['Roughness']); bu = node(t, 'ShaderNodeBump'); bu.inputs['Strength'].default_value = .10; bu.inputs['Distance'].default_value = .02; t.links.new(no.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal'])
elif name in ('tongs', 'shut'):
    W, H = 27., 12.; nx, ny = 1620, 720; X, Y = np.meshgrid(np.linspace(-W / 2, W / 2, nx), np.linspace(-H / 2, H / 2, ny)); x0, x1 = -11.4, 11.6; t_ = np.clip((X - x0) / (x1 - x0), 0, 1)
    z = np.zeros_like(X); half = .42 + .16 * step(.05, .30, t_) - .10 * step(.55, .80, t_)                      # half the depth of the folded arm
    open_ = .30 if name == 'shut' else 1; line = .62 + 3.05 * open_ * t_ ** .92 + .55 * np.sin(math.pi * t_) - .85 * open_ * step(.80, 1.0, t_) ** 1.5             # the arm, away from the middle
    on = (X > x0) & (X < x1); a = np.abs(Y); d = (a - line) / half; arm = on & (np.abs(d) < 1) & (t_ < .83); fold = np.exp(-((np.abs(d) - .86) / .16) ** 2); z = np.where(arm, 1.05 + .16 * fold - .22 * (1 - d ** 2), z)
    # the heads: three flutes, like a shell seen from the side
    u = np.clip((t_ - .76) / .24, 0, 1); hw = .50 + .95 * np.sin(np.clip(u, 0, 1) ** .72 * math.pi * .80) ** 1.1; e = (a - (line - .30 * u)) / hw; end = u + .055 * np.cos(e * 7.2); head = on & (t_ > .76) & (np.abs(e) < 1) & (end < .985); z = np.where(head, 1.0 + 1.15 * np.sqrt(np.clip(1 - e ** 2, 0, 1)) * (.35 + .65 * step(0, .4, u)) + .17 * np.cos(e * 9.4) * step(.12, .5, u), z)
    # the spring where the arms meet
    c = np.hypot(X - (x0 + .15), Y); spring = (np.abs(c - .78) < .34) & (X < x0 + .7); z = np.where(spring, 1.05 + .34 * np.sqrt(np.clip(1 - ((c - .78) / .34) ** 2, 0, 1)), z); k = np.hypot(X - (x0 + 2.0), a - .82) / .24; z = np.where(k < 1, np.maximum(z, 1.1 + .30 * np.sqrt(np.clip(1 - k ** 2, 0, 1))), z)
    ob, m, t, b = field(z, np.array((.84, .845, .85)), .24, W, H, dict(metal=1.))
elif name == 'box':
    W, H = 40, 36; pink, pt, pb = mat('pink', (.86, .36, .46), .55); bump(pt, pb, 3, .05); inner, it, ib = mat('inner', (.93, .50, .58), .6); w, h, hi = 16.5, 12.4, 7.0; cy = -3.2; T = .14
    def slab(a, b_, c_, d_, m1, m2, thick=T):
        a, b_, c_, d_ = map(Vector, (a, b_, c_, d_)); n = (b_ - a).cross(d_ - a).normalized() * thick; v = [a, b_, c_, d_, a + n, b_ + n, c_ + n, d_ + n]; mesh('s', v[:4], [(0, 1, 2, 3)], m1, False); mesh('s', v[4:], [(0, 1, 2, 3)], m2, False); mesh('s', v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], pink, False)
    mesh('floor', [(-w, cy - h, .1), (w, cy - h, .1), (w, cy + h, .1), (-w, cy + h, .1)], [(0, 1, 2, 3)], inner, False)
    slab((-w, cy - h, 0), (w, cy - h, 0), (w, cy - h, hi), (-w, cy - h, hi), pink, inner, -T); slab((w, cy + h, 0), (-w, cy + h, 0), (-w, cy + h, hi), (w, cy + h, hi), pink, inner, -T); slab((-w, cy + h, 0), (-w, cy - h, 0), (-w, cy - h, hi), (-w, cy + h, hi), pink, inner, -T); slab((w, cy - h, 0), (w, cy + h, 0), (w, cy + h, hi), (w, cy - h, hi), pink, inner, -T)
    # the lid, folded back, with its own three edges
    ly = cy + h; q = lambda x, f, up: (x, ly + f * math.cos(math.radians(22)) - up * math.sin(math.radians(22)), hi - f * math.sin(math.radians(22)) * .55 + up)
    slab(q(-w, 0, 0), q(w, 0, 0), q(w, 9.2, 0), q(-w, 9.2, 0), inner, inner, .12); slab(q(-w, 0, 0), q(-w, 9.2, 0), q(-w - .4, 9.2, 2.6), q(-w - .4, .3, 2.6), pink, inner, -T); slab(q(w, 9.2, 0), q(w, 0, 0), q(w + .4, .3, 2.6), q(w + .4, 9.2, 2.6), pink, inner, -T); slab(q(w, 9.2, 0), q(-w, 9.2, 0), q(-w, 9.6, 2.6), q(w, 9.6, 2.6), inner, pink, .12)
    # tissue in the box, a little larger than the floor
    N = 260; x = np.linspace(-w + .15, w - .15, N); y = np.linspace(cy - h + .15, cy + h - .15, N); X, Y = np.meshgrid(x, y); f = np.fft.fftfreq(N); k = np.sqrt(f[None] ** 2 + f[:, None] ** 2); wv = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.where((k > .008) & (k < .09), 1 / np.maximum(k, .001), 0)).real; wv /= wv.std(); ed = np.minimum(np.minimum(X + w, w - X), np.minimum(Y - cy + h, h - Y + cy)); Z = np.full_like(X, .30)
    for i in range(26): a = rng.uniform(0, math.pi); d = X * math.cos(a) + (Y - cy) * math.sin(a) - rng.uniform(-13, 13); Z = Z + rng.uniform(-.075, .075) * np.minimum(np.abs(d), rng.uniform(2, 7))
    Z = Z - Z.min() + .15 + .035 * wv + 2.6 * np.exp(-ed / .55) * (1 + .25 * np.sin(X * 1.3) * np.sin(Y * 1.1)); v = np.stack([X, Y, Z], -1).reshape(-1, 3); fc = [(i * N + j, i * N + j + 1, (i + 1) * N + j + 1, (i + 1) * N + j) for i in range(N - 1) for j in range(N - 1)]; tm, tt, tb = mat('tissue', (.965, .955, .935), .7); mesh('tissue', v, fc, tm); persp = 95
elif name == 'cake':
    W, H = 36., 26.; nx, ny = 1500, 1083; X, Y = np.meshgrid(np.linspace(-W / 2, W / 2, nx), np.linspace(-H / 2, H / 2, ny)); w, h = 16.3, 11.3
    fx = np.fft.fftfreq(nx, W / nx); fy = np.fft.fftfreq(ny, H / ny); k = np.sqrt(fx[None] ** 2 + fy[:, None] ** 2); noise = lambda big, small, beta=1.: (lambda q: q / q.std())(np.fft.ifft2(np.fft.fft2(rng.standard_normal((ny, nx))) * np.where((k > 1 / big) & (k < 1 / small), np.maximum(k, 1e-6) ** -beta, 0)).real)
    dx, dy = np.abs(X) - w + .6, np.abs(Y) - h + .6; sd = .6 - (np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)); m_ = sd > 0
    z = np.where(m_, 4.2 * (1 - np.exp(-np.clip(sd, 0, 9) / .16)), 0) + m_ * (.055 * np.sin(Y * 2.1 + .8 * np.sin(X * .35 + 1) + .7 * noise(9, 2.5)) + .02 * noise(5, 1) + .006 * noise(.7, .12, .5)) * step(.2, 1.2, sd); col = np.broadcast_to(np.array((.975, .945, .885)), z.shape + (3,)).copy()
    near = np.exp(-((X / 9.5) ** 2 + (Y / 6.0) ** 2) ** 1.3); dust = step(1.55, 2.35, noise(.17, .06, 0.) + 1.55 * near + .22 * noise(3.0, .8) - .25) * m_; col = col * (1 - dust[..., None] * .8) + np.array((.40, .175, .065)) * dust[..., None] * .8
    # a piped edge: shells, one leaning on the next
    P = []; L = 1.62
    for sx in (-1, 1): P += [((-w + 1.15) + i * L * (2 * w - 2.3) / (round((2 * w - 2.3) / L) * L), sx * (h - 1.15), 0 if sx < 0 else math.pi) for i in range(round((2 * w - 2.3) / L) + 1)]
    for sx in (-1, 1): P += [(sx * (w - 1.15), (-h + 1.15) + i * L * (2 * h - 2.3) / (round((2 * h - 2.3) / L) * L), math.pi / 2 if sx > 0 else -math.pi / 2) for i in range(1, round((2 * h - 2.3) / L))]
    for (cx, cy, a) in P:
        a += rng.uniform(-.10, .10); j0, j1 = np.searchsorted(X[0], (cx - 2.2, cx + 2.2)); i0, i1 = np.searchsorted(Y[:, 0], (cy - 2.2, cy + 2.2)); xx, yy = X[i0:i1, j0:j1] - cx, Y[i0:i1, j0:j1] - cy; u = xx * math.cos(a) + yy * math.sin(a); v = -xx * math.sin(a) + yy * math.cos(a)
        wd = .98 * np.clip(1 - np.clip((u + .30) / 1.75, -.62, 1) ** 2, 0, 1) ** .5 * (1 - .28 * step(-.2, 1.5, u)); e = v / np.maximum(wd, .02); shell = np.where((np.abs(e) < 1) & (u > -1.35) & (u < 1.45), 4.15 + 1.75 * np.sqrt(np.clip(1 - e ** 2, 0, 1)) * (1 - .55 * step(-.4, 1.45, u)) * step(-1.36, -.8, u) + .24 * np.cos(e * 8.6 + 1.1 * u), 0); z[i0:i1, j0:j1] = np.maximum(z[i0:i1, j0:j1], shell); c = col[i0:i1, j0:j1]; c[shell > 4.16] = (.985, .96, .91)
    side = step(.20, .02, sd) * m_; col = col * (1 - side[..., None] * .8) + np.array((.90, .70, .42)) * side[..., None] * .8; ob, m, t, b = field(np.where(m_, z, 0), col, .52, W, H); b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (1, .7, .5); b.inputs['Subsurface Scale'].default_value = .25

elif name == 'bag':
    # a kraft bag full of bread, lying down: its top folded over once, so the saw-toothed edge shows. The shop's name is printed on it
    from PIL import Image, ImageDraw, ImageFont
    W, H = 30., 38.; nx, ny = 1350, 1710; X, Y = np.meshgrid(np.linspace(-W / 2, W / 2, nx), np.linspace(-H / 2, H / 2, ny)); w, lo, hi_ = 10.7, -15.8, 14.6
    fx = np.fft.fftfreq(nx, W / nx); fy = np.fft.fftfreq(ny, H / ny); k = np.sqrt(fx[None] ** 2 + fy[:, None] ** 2); noise = lambda big, small, beta=1.: (lambda q: q / q.std())(np.fft.ifft2(np.fft.fft2(rng.standard_normal((ny, nx))) * np.where((k > 1 / big) & (k < 1 / small), np.maximum(k, 1e-6) ** -beta, 0)).real)
    e = w + .055 * noise(24, 5)[:, :1] * np.ones_like(X) - .30 * step(-5, lo, Y) - .12 * step(6, hi_, Y); ax = np.abs(X); on = (ax < e) & (Y > lo + .05 * noise(20, 4)[:1]) & (Y < hi_)
    loaf = 0
    for bx, by, rx, ry, a_ in ((-3.6, -10.5, 5.6, 4.2, .85), (4.2, -9.6, 5.2, 4.4, .75), (-.4, -3.8, 6.4, 4.2, .9), (-4.8, 1.2, 5.0, 4.0, .55), (4.8, 1.6, 5.2, 4.2, .6)): loaf = loaf + a_ * np.exp(-(((X - bx) / rx) ** 2 + ((Y - by) / ry) ** 2) ** 1.25)      # what is in it shows through
    puff = (1 - np.clip(ax / w, 0, 1) ** 2.6) * step(lo - .4, lo + 6.5, Y) * (1 - .80 * step(.5, 13.5, Y)); z = .55 + 3.6 * puff + 2.1 * loaf * puff
    def crease(px_, py_, a, long_, sharp, high):           # a fold of handled paper: a ridge with two flat sides that runs out at both ends
        d = (X - px_) * math.cos(a) + (Y - py_) * math.sin(a); l = -(X - px_) * math.sin(a) + (Y - py_) * math.cos(a); return high * np.maximum(1 - np.abs(d) / sharp, 0) ** 1.25 * np.exp(-(l / long_) ** 4)
    for i in range(34): z = z + crease(rng.uniform(-9, 9), rng.uniform(-14, 8), rng.uniform(0, math.pi), rng.uniform(1.6, 5.2), rng.uniform(.9, 2.6), rng.choice((-1, 1)) * rng.uniform(.10, .30))
    for i in range(15): z = z + crease(rng.uniform(-9.4, 9.4), rng.uniform(3.5, 8), rng.uniform(-.36, .36), rng.uniform(2.6, 5.5), rng.uniform(.5, 1.3), rng.choice((-1, 1)) * rng.uniform(.14, .34))     # and the ones that run down from the fold
    for i in range(16):
        a = rng.uniform(0, math.pi); d = X * math.cos(a) + Y * math.sin(a) - rng.uniform(-14, 14); z = z + rng.uniform(-.055, .055) * np.minimum(np.abs(d), rng.uniform(1.2, 5.5))
    gus = np.exp(-((ax - (w - 1.75)) / .16) ** 2); z = z + .13 * gus - .30 * step(w - 1.7, w - .05, ax) + .012 * noise(4, .6) + .05 * noise(9, 3); z = z * (1 - np.exp(-np.clip(e - ax, 0, 9) / .22)) * (1 - np.exp(-np.clip(Y - lo, 0, 9) / .25))
    z = np.maximum(z, .12); tooth = 9.0 + .20 * (np.abs(((X / .82) % 1) - .5) * 4 - 1) + .05 * noise(20, 6)[:1]; flap = on & (Y > tooth); u = np.clip((hi_ - Y) / 5.6, 0, 1); lift = .34 + .30 * np.sin(math.pi * np.clip(u, 0, 1)) + .10 * noise(9, 2.5)
    z = np.where(flap, (z + lift) * (1 - np.exp(-np.clip(hi_ - Y, 0, 9) / .16)), z); z = np.where(on, np.maximum(z, .12), 0)
    kraft = np.array((.64, .375, .176)); grain = 1 + .045 * noise(.5, .07, .3) + .030 * noise(6, 1.2) + .022 * np.sin(X * 2 * math.pi / .19) + .05 * (noise(.9, .12, 0) > 2.3); col = kraft * grain[..., None]
    T = Image.new('L', (nx, ny)); f_ = ImageFont.truetype('sansita-800.ttf', 176); dr = ImageDraw.Draw(T); q = dr.textbbox((0, 0), 'La Vitrina', font=f_); cx, cy = nx / 2, (H / 2 + 5.4) / H * ny; dr.text((cx - (q[0] + q[2]) / 2, cy - (q[1] + q[3]) / 2), 'La Vitrina', font=f_, fill=255); ink = np.asarray(T)[::-1].astype(np.float32) / 255
    ink = ink * np.clip(.93 + .10 * noise(.5, .07, .3), 0, 1); ink = np.where(flap, 0, ink); col = col * (1 - ink[..., None]) + np.array((.040, .011, .006)) * ink[..., None]
    field(z, np.clip(col, 0, 1), .60, W, H)

bpy.ops.mesh.primitive_plane_add(size=200); g = bpy.context.object; g.is_shadow_catcher = True
sun = bpy.data.lights.new('window', 'AREA'); sun.energy = 7600; sun.size = 17; sun.color = (1, .955, .89); o = link(bpy.data.objects.new('window', sun)); o.location = (-30, 27, 25)
k = max(1, W / 30); more = {'cake': 1.42, 'box': 1.25, 'bag': 1.2}.get(name, 1); o.location = Vector((-30, 27, 25)) * k; sun.energy = 7600 * k * k * more; sun.size = 17 * k; o.rotation_euler = (o.location * -1).to_track_quat('-Z', 'Y').to_euler()
if name == 'pan':          # it is stretched to every shelf, so the light on it is even
    sun = bpy.data.lights.new('even', 'SUN'); sun.energy = 3.15; sun.angle = math.radians(34); sun.color = (1, .96, .905); o2 = link(bpy.data.objects.new('even', sun)); o2.rotation_euler = o.rotation_euler; bpy.data.objects.remove(o)
# metal shows the room: a pale ceiling, darker walls. Everything else gets the same soft light as the bread
w_ = bpy.data.worlds.new('w'); s.world = w_; w_.use_nodes = True; t = w_.node_tree; bg = t.nodes['Background']; bg.inputs[0].default_value = (1, .93, .90, 1); bg.inputs[1].default_value = .30; bg2 = node(t, 'ShaderNodeBackground'); tc = node(t, 'ShaderNodeTexCoord'); sp = node(t, 'ShaderNodeSeparateXYZ'); ra = node(t, 'ShaderNodeValToRGB'); e = ra.color_ramp.elements; e[0].position = .30; e[0].color = (.16, .13, .13, 1); e[1].position = .97; e[1].color = (.66, .63, .62, 1); x = e.new(.72); x.color = (.36, .32, .32, 1)
lp = node(t, 'ShaderNodeLightPath'); mx = node(t, 'ShaderNodeMixShader'); t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs['Z'], ra.inputs[0]); t.links.new(ra.outputs[0], bg2.inputs[0]); t.links.new(lp.outputs['Is Glossy Ray'], mx.inputs[0]); t.links.new(bg.outputs[0], mx.inputs[1]); t.links.new(bg2.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['World Output'].inputs[0])
c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); s.camera = o
if persp: c.type = 'PERSP'; o.location = (0, 0, persp); c.angle = 2 * math.atan(max(W, H) / 2 / persp); c.clip_end = 500
else: c.type = 'ORTHO'; c.ortho_scale = max(W, H); o.location = (0, 54.0 - 6.2 if name == 'arc' else 0, 60)
r = s.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = px; r.resolution_y = round(px * H / W); r.threads_mode = 'FIXED'; r.threads = threads; k = s.cycles; k.device = 'CPU'; k.samples = samples; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.max_bounces = 6
s.view_settings.exposure = .38; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out)
