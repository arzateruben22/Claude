"""Skylark: the cars in the lanes, modelled in metres and seen from above. Every car faces right (+x).

A body is a surface z(x, y) on a fine grid, worked out from a few measurements, with paint, glass, lights and seams told
apart point by point. Under the glass is a cabin with seats, a dashboard and a wheel.
"""
import bpy, math
import numpy as np
from mathutils import Vector

GRID = .0045
clip, hyp = np.clip, np.hypot
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def smin(a, b, k): h = clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def through(x, pts):
    """A smooth line through (x, z) points."""
    p = np.array(sorted(pts), float); px, pz = p[:, 0], p[:, 1]; d = np.gradient(pz, px); i = clip(np.searchsorted(px, x) - 1, 0, len(px) - 2); h = px[i + 1] - px[i]; t = clip((x - px[i]) / h, 0, 1)
    return (2 * t ** 3 - 3 * t ** 2 + 1) * pz[i] + (t ** 3 - 2 * t ** 2 + t) * h * d[i] + (-2 * t ** 3 + 3 * t ** 2) * pz[i + 1] + (t ** 3 - t ** 2) * h * d[i + 1]
def noise(shape, big, small, beta=1., seed=0):
    r = np.random.default_rng(seed); fy, fx = np.fft.fftfreq(shape[0], GRID)[:, None], np.fft.fftfreq(shape[1], GRID)[None]; k = hyp(fx, fy); w = np.where((k > 1 / big) & (k < 1 / small), np.maximum(k, 1e-6) ** -beta, 0)
    q = np.fft.ifft2(np.fft.fft2(r.standard_normal(shape)) * w).real; return (q / q.std()).astype(np.float32)

# L long, W wide. cowl, top: how far behind the nose the windshield starts and ends. back, tail: where the roof ends and where
# the rear glass meets the body, from the tail. hood, belt, deck, roof: heights. square: how upright the sides and corners are.
KINDS = {
  'sedan':  dict(L=4.78, W=1.84, cowl=1.22, top=1.98, back=1.62, tail=.74, nose=.68, hood=.95, belt=.97, deck=1.04, roof=1.44, bow=.17, rf=.36, rr=.26, tumble=.21),
  'hatch':  dict(L=4.10, W=1.76, cowl=.98, top=1.66, back=.62, tail=.13, nose=.70, hood=.98, belt=1.00, deck=1.02, roof=1.49, bow=.16, rf=.34, rr=.28, tumble=.19),
  'coupe':  dict(L=4.62, W=1.89, cowl=1.46, top=2.18, back=1.72, tail=.52, nose=.60, hood=.90, belt=.93, deck=1.00, roof=1.32, bow=.20, rf=.42, rr=.32, tumble=.24),
  'suv':    dict(L=4.92, W=1.95, cowl=1.16, top=1.78, back=.52, tail=.16, nose=.86, hood=1.12, belt=1.15, deck=1.16, roof=1.74, bow=.13, rf=.28, rr=.22, tumble=.17, rails=True),
  'van':    dict(L=5.34, W=2.02, cowl=.74, top=1.40, back=.20, tail=.06, nose=.82, hood=1.08, belt=1.16, deck=1.16, roof=2.02, bow=.13, rf=.26, rr=.14, tumble=.12, ribs=True),
  'pickup': dict(L=5.72, W=2.03, cowl=1.42, top=2.02, back=2.62, tail=2.34, nose=.98, hood=1.22, belt=1.24, deck=1.24, roof=1.88, bow=.11, rf=.22, rr=.10, tumble=.16, bed=True),
}

PLAIN = False                                              # True: nothing on the roof, so a number can be read there
def shape(kind, seed=0, sunroof=False, dirt=0.):
    k = dict(KINDS[kind]); L, W = k['L'], k['W']; F, R = L / 2, -L / 2; hw0 = W / 2; pad = .06
    x = np.arange(R - pad, F + pad, GRID); y = np.arange(-hw0 - pad, hw0 + pad, GRID); X, Y = np.meshgrid(x, y); a = np.abs(Y)
    hw = hw0 - .055 * step(F - 1.15, F, X) ** 1.4 - .045 * step(R + .95, R, X) ** 1.4 - .012 * np.exp(-((X - .1) / .75) ** 2)      # drawn in a little at both ends and at the doors
    dx = np.minimum(F - k['bow'] * (a / hw0) ** 2.2 - X, X - R - .07 * (a / hw0) ** 2.4); dy = hw - a; rad = np.where(X > 0, k['rf'], k['rr'])
    qx, qy = rad - dx, rad - dy; D = rad - (hyp(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0))         # metres inside the outline
    xc, xt, xb, xr = F - k['cowl'], F - k['top'], R + k['back'], R + k['tail']; hood, belt, deck, roof = k['hood'], k['belt'], k['deck'], k['roof']; n = Y / hw0
    line = through(X, [(F, k['nose']), (F - .10, k['nose'] + .10), (F - .55, hood - .055), (xc, hood + .035), ((xc + xb) / 2, belt), (xr + .05, deck), (R + .16, deck + (.0 if kind in ('hatch', 'suv', 'van') else .012)), (R, deck - .05)])
    ridge = .70 * hw0 + .05 * (F - X)
    body = line - .050 * np.abs(n) ** 2.2 + .020 * np.exp(-((a - ridge) / .085) ** 2) * step(xc - .2, F - .5, X) + .010 * np.exp(-((a - .36 - .10 * (F - X)) / .035) ** 2) * step(F - .12, F - .5, X) * step(xc - .1, xc + .25, X)
    rs, rh = .175, .34 if kind in ('suv', 'van', 'pickup') else .30; e = clip((rs - D) / rs, 0, 1); body = body - rh * (1 - np.sqrt(clip(1 - e ** 2.15, 0, 1)))
    # the glasshouse: four slopes and a roof, joined with soft edges
    hb = hw - .115 - .045 * step(0, R + .5, X); base = xc - .20 * (a / .75) ** 2.1; rbase = xr + (.13 if kind in ('sedan', 'coupe') else .05) * (a / .75) ** 2
    sf = (roof - .035 - hood - .03) / (xc - xt); sr = (roof - .035 - deck) / max(xb - xr, .05); ss = (roof - .06 - belt) / k['tumble']
    zf = hood + .03 + (base - X) * sf; zr = deck + (X - rbase) * sr; zs = belt + (hb - a) * ss
    mid = (xt + xb) / 2; half = (xt - xb) / 2; zt = roof - .045 * np.minimum(((X - mid) / (half + .2)) ** 2, 1.5) - .055 * (a / .62) ** 2.3
    if kind == 'van': zt = roof - .02 * ((X - mid) / half) ** 6 - .05 * (a / .8) ** 4 + .010 * step(.35, .8, np.sin(X * 2 * math.pi / .34)) * step(.78, .70, a) * step(xb + .2, xb + .4, X) * step(xt - .1, xt - .4, X)
    ends = smin(zf, zr, .03); up = smin(smin(ends, zs, .045), zt, .05); z = smax(body, up, .012); house = up > body + .004
    pillar = .058 if kind != 'van' else .07; w = 1 / math.hypot(1, sf)
    inF = house & (zf < zr) & (zf - zs < -pillar * ss * .92) & (zt - zf > .030) & (X < base - .035)
    inR = house & (zr <= zf) & (zr - zs < -pillar * ss * 1.05) & (zt - zr > .030) & (X > rbase + .03) & (kind != 'van')
    side = house & (zs < ends - .075 * min(sf, 1.2)) & (zt - zs > .045) & (zs > belt + .035); front = xt + {'coupe': .50, 'van': .30}.get(kind, .42); doors = [front] + [front - v for v in {'sedan': (1.06, 1.94), 'hatch': (.98, 1.76), 'suv': (1.06, 1.98), 'coupe': (1.34,), 'van': (1.02, 2.20), 'pickup': (1.04,)}[kind]]
    bar = np.zeros_like(side)
    for p in doors[1:]: bar |= np.abs(X - p) < .035
    if kind == 'van': side &= X > doors[1] + .04
    G = (inF | inR | (side & ~bar)) & (D > 0)
    # what lies on or is cut into the surface
    col = np.zeros(X.shape + (3,), np.float32); kindof = np.zeros(X.shape, np.int8)              # 0 paint, 1 black trim, 2 lamp, 3 tail lamp, 4 chrome, 5 glass on top, 6 bed
    black = lambda m: kindof.__setitem__(m & ~G, 1)
    grown = G.copy()
    for s_ in range(1, 6): grown[s_:] |= G[:-s_]; grown[:-s_] |= G[s_:]; grown[:, s_:] |= G[:, :-s_]; grown[:, :-s_] |= G[:, s_:]
    black(grown & house); black(side & bar); black((X < base + .055) & (X > base - .04) & ~house & (a < hb)) if kind != 'van' else black((X < base + .03) & (X > base - .04) & (a < hb))
    def groove(dist, m=True, wide=.0052, deep=.010):
        g = np.exp(-(dist / wide) ** 2) * m; return deep * g, (np.abs(dist) < wide * .95) & (m if not isinstance(m, bool) else True)
    def cut(dist, m=True, wide=.0052, deep=.010):
        nonlocal z; g, on = groove(dist, m, wide, deep); z = z - g; black(on & (D > .012))
    fx = F - k['bow'] * (a / hw0) ** 2.2 - X; hy = .76 * hw0 - .10 * step(xc, F, X); inhood = (X > base + .055) & (fx > .15)
    cut(a - hy, inhood & (a < hw - .05)); cut(fx - .155 - .02 * (a / .6) ** 2, a < hy + .004)
    if kind in ('sedan', 'coupe'): cut(X - R - .055 - .07 * (a / hw0) ** 2.4, a < .60); cut(a - .60 - .09 * step(R, xr, X), (X < rbase - .02) & (X > R + .055))
    lo = (a > hb - .01) if kind != 'van' else (a > hb - .01)
    for i, p in enumerate(doors): cut(X - p - (0 if i == 0 else -.03 if i == 1 else .16) * step(belt - .02, belt - .28, z), lo & (D > .01), .0055)
    for p in doors[1:]:                                                                    # door handles
        h = step(.105, .085, np.abs(X - p - .19)) * step(.012, .006, np.abs(D - .055)); z = z + .020 * h; kindof[(h > .5) & ~G] = 0
    lamp = (a > .47) & (D > .022) & (fx < .055 + .27 * step(.45, hw0, a)) & (fx > .015) if kind not in ('pickup', 'van') else (a > .60) & (D > .03) & (fx < .19) & (fx > .02)
    kindof[lamp] = 2; rx = X - R - .07 * (a / hw0) ** 2.4; tl = (a > .52) & (D > .016) & (rx < .045 + .13 * step(.5, hw0, a)) & (rx > .008) if kind not in ('pickup',) else (a > hw0 - .16) & (D > .02) & (rx < .12) & (rx > .01); kindof[tl] = 3
    grille = (fx < .05) & (fx > .006) & (a < .43); kindof[grille] = 1; badge = hyp(fx - .10, Y * 1.0) < .034; kindof[badge] = 4; z = z + .006 * badge
    if k.get('bed'):
        inside = (X < xr - .10) & (X > R + .085) & (a < hw0 - .13); f = np.minimum(np.minimum(xr - .10 - X, X - R - .085), hw0 - .13 - a); arch = (np.abs(X - (R + 1.18)) < .46) & (a > hw0 - .34); floor = .78 + .010 * np.sign(np.sin(Y * 2 * math.pi / .13)) * step(0, .02, np.abs(np.sin(Y * 2 * math.pi / .13)) - .2); floor = np.where(arch, 1.02, floor)
        z = np.where(inside, np.maximum(floor, z - 6 * clip(f, 0, 9)), z); kindof[inside] = 6; rail = (X < xr - .06) & (X > R + .05) & (np.abs(a - (hw0 - .095)) < .035); kindof[rail & ~inside] = 1; cut(X - (R + .075), a < hw0 - .06)
    if kind not in ('van', 'coupe'): cut(a - (hb - k['tumble'] - .022), house & (X < xt - .02) & (X > xb + .02) & ~G, .0065, .008)
    if k.get('rails'):
        r = (np.abs(a - (hb - k['tumble'] + .015)) < .018) & (X < xt - .12) & (X > xb + .02); z = np.where(r, np.maximum(z, roof + .035), z); kindof[r & ~G] = 1
        for p in () if PLAIN else (mid + .42, mid - .42): c = (np.abs(X - p) < .022) & (a < hb - k['tumble'] + .01); z = np.where(c, np.maximum(z, roof + .050), z); kindof[c] = 1
    if sunroof:
        sx, sy = np.abs(X - (xt - .52)) - .27, a - .41; q = np.minimum(np.maximum(sx, sy), 0) + hyp(np.maximum(sx + .06, 0), np.maximum(sy + .06, 0)) - .06; kindof[q < 0] = 5; z = z - .004 * np.exp(-(q / .006) ** 2)
    if kind not in ('van', 'pickup') and not PLAIN:
        fin = 1 - ((X - xb - .22) / .095) ** 2 - (Y / (.026 * clip(1 - (X - xb - .22) / .12, .25, 1.3))) ** 2; z = np.where(fin > 0, z + .055 * np.sqrt(clip(fin, 0, 1)) * step(.12, -.02, X - xb - .22), z); kindof[(fin > 0)] = 1
    # wipers lie on the glass
    wip = np.zeros_like(G)
    for ax_, ay_, bx, by in ((xc - .05, .10, xc - .16, .66), (xc - .05, -.44, xc - .13, .06)):
        vx, vy = bx - ax_, by - ay_; t = clip(((X - ax_) * vx + (Y - ay_) * vy) / (vx * vx + vy * vy), 0, 1); d_ = hyp(X - ax_ - t * vx + .055 * np.sin(math.pi * t), Y - ay_ - t * vy); wip |= d_ < .0115
    wip &= inF
    z = np.where(D > 0, np.where(D < GRID * 1.6, np.minimum(z, .30), z), 0)
    return dict(X=X, Y=Y, Z=z.astype(np.float32), D=D, G=G, kind=kindof, wip=wip, inF=inF, k=k, name=kind, xc=xc, xt=xt, xb=xb, xr=xr, hb=hw0 - .12, doors=doors, base=base, house=house)

# ---------- into Blender ----------
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene
def put(ob): bpy.context.scene.collection.objects.link(ob); return ob
def material(name, **v):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for key, val in v.items(): b.inputs[key.replace('_', ' ')].default_value = val if not (isinstance(val, tuple) and len(val) == 3) else (*val, 1)
    return m
def grid_mesh(X, Y, Z, on, paint, name):
    idx = np.full(Z.shape, -1, np.int64); q = on[:-1, :-1] & on[1:, :-1] & on[:-1, 1:] & on[1:, 1:]; used = np.zeros_like(on); used[:-1, :-1] |= q; used[1:, :-1] |= q; used[:-1, 1:] |= q; used[1:, 1:] |= q; idx[used] = np.arange(used.sum())
    co = np.stack([X[used], Y[used], Z[used]], -1).astype(np.float32); f = np.stack([idx[:-1, :-1][q], idx[:-1, 1:][q], idx[1:, 1:][q], idx[1:, :-1][q]], -1)
    me = bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    if paint is not None:
        for key, val in paint.items():
            v = np.broadcast_to(val, Z.shape + (3,) if key == 'rgb' else Z.shape)[used]
            if key == 'rgb': at = me.color_attributes.new(key, 'FLOAT_COLOR', 'POINT'); c = np.ones((len(co), 4), np.float32); c[:, :3] = v; at.data.foreach_set('color', c.ravel())
            else: at = me.attributes.new(key, 'FLOAT', 'POINT'); at.data.foreach_set('value', np.ascontiguousarray(v, np.float32))
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update(); return put(bpy.data.objects.new(name, me))
def wired(name, links, **v):
    m = material(name, **v); t = m.node_tree; b = t.nodes['Principled BSDF']
    for key, socket in links.items(): a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = key; t.links.new(a.outputs['Color' if key == 'rgb' else 'Fac'], b.inputs[socket])
    return m
def window(tint=(.62, .70, .68)):
    m = bpy.data.materials.new('window'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); n = t.nodes.new; tr, gl, fr, mx, o = n('ShaderNodeBsdfTransparent'), n('ShaderNodeBsdfGlossy'), n('ShaderNodeFresnel'), n('ShaderNodeMixShader'), n('ShaderNodeOutputMaterial')
    tr.inputs[0].default_value = (*tint, 1); gl.inputs['Roughness'].default_value = .012; fr.inputs[0].default_value = 1.95; t.links.new(fr.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(gl.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); return m
def box(x0, x1, y0, y1, z0, z1, m, r=.03, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 5; o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    o.data.materials.append(m); return o
def ball(at, size, m, parts=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=parts, ring_count=parts // 2, location=at); o = bpy.context.object; o.scale = size; o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); o.data.materials.append(m); return o

BLACK, TRIM, CHROME, RED = (.012, .012, .013), (.022, .022, .024), (.72, .73, .75), (.36, .006, .008)
def car(kind, paint, metal=.0, seats=(.045, .043, .042), sunroof=False, dirt=0., seed=0, coat_rough=.02, change=None, swing=0, extra=None):
    s = shape(kind, seed, sunroof); X, Y, Z, K, D = s['X'], s['Y'], s['Z'], s['kind'], s['D']; paint = np.array(paint, np.float32)
    rgb = np.broadcast_to(paint, X.shape + (3,)).copy(); rough = np.full(X.shape, .34, np.float32); met = np.full(X.shape, metal, np.float32); coat = np.ones(X.shape, np.float32); cr = np.full(X.shape, coat_rough, np.float32)
    def region(m, c, r, me_, co): rgb[m] = c; rough[m] = r; met[m] = me_; coat[m] = co
    region(K == 1, TRIM, .55, 0, .25); region(K == 2, (.30, .31, .33), .16, .85, 1); region(K == 3, RED, .25, 0, 1); region(K == 4, CHROME, .12, 1, 0); region(K == 5, (.010, .012, .014), .06, 0, 1); region(K == 6, (.030, .030, .032), .75, 0, 0)
    lampin = K == 2; a = np.abs(Y); f = s['k']['L'] / 2 - X; eye = np.minimum(hyp(f - .16, a - .66), hyp(f - .21, a - .79)); region(lampin & (eye < .045), (.85, .86, .88), .05, .9, 1); region(lampin & (np.abs(eye - .052) < .006), BLACK, .3, 0, 1); lens = lampin
    if dirt:
        n = noise(X.shape, 2.2, .10, 1.1, seed + 5) * .5 + noise(X.shape, .30, .02, .6, seed + 6) * .35; film = clip(dirt * (.62 + .30 * n) * step(.02, .20, D) + dirt * .5 * step(.20, .02, D), 0, .8); dust = np.array((.40, .345, .27), np.float32)
        rgb = rgb * (1 - film[..., None] * .55) + dust * film[..., None] * .55; cr = cr + film * .30; coat = coat * (1 - film * .5)
    if change: change(s, rgb, rough, met, coat, cr)
    on = (D > 0) & ~s['G']; wide = on.copy(); g = s['G']; panels = []
    if swing:
        edge = s['hb'] - s['k']['tumble'] - .004; ds = s['doors'] + ([s['doors'][0] - 1.0] if len(s['doors']) < 2 else [])
        for i in range(min(len(ds) - 1, 2 if kind != 'van' else 1)):
            for sy in (1, -1):
                m = (X < ds[i] - .004) & (X > ds[i + 1] + .004) & (Y * sy > edge) & (D > 0); panels.append((m, m & g, ds[i], ds[i + 1], sy))
        gone = np.zeros_like(on)
        for p in panels: gone |= p[0]
        on = on & ~gone; g = g & ~gone; wide = on.copy()
    for ax_ in (0, 1): wide |= (np.roll(on, 1, ax_) | np.roll(on, -1, ax_)) & g                        # the body runs a cell under the glass
    paintjob = wired('body', dict(rgb='Base Color', rough='Roughness', metal='Metallic', coat='Coat Weight', coatrough='Coat Roughness'), Coat_IOR=1.55)
    body = grid_mesh(X, Y, s['Z'], wide, dict(rgb=rgb, rough=rough, metal=met, coat=coat, coatrough=cr), 'body'); body.data.materials.append(paintjob)
    for m, mg, hinge, back, sy in panels:
        at = Vector((hinge, sy * (s['k']['W'] / 2 - .05), 0)); turn = -sy * math.radians(swing * (1 if hinge == s['doors'][0] else .92)); skin = m & ~mg
        for ax_ in (0, 1): skin |= (np.roll(m & ~mg, 1, ax_) | np.roll(m & ~mg, -1, ax_)) & mg
        parts = [grid_mesh(X - at.x, Y - at.y, s['Z'], skin, dict(rgb=rgb, rough=rough, metal=met, coat=coat, coatrough=cr), 'door')]; parts[0].data.materials.append(paintjob)
        pane = grid_mesh(X - at.x, Y - at.y, s['Z'] + .0004, mg, None, 'pane'); pane.data.materials.append(window()); parts.append(pane)
        lining = material('lining', Base_Color=(.035, .034, .034), Roughness=.65); y0 = sy * (s['hb'] - .035) - at.y; b_ = box(back - hinge + .05, -.06, min(y0, y0 + sy * .10), max(y0, y0 + sy * .10), .42, s['k']['belt'] - .02, lining, .02); arm = box(back - hinge + .22, -.34, min(y0, y0 - sy * .07), max(y0, y0 - sy * .07), .66, .72, lining, .02); parts += [b_, arm]
        for o_ in parts: o_.location.x += at.x; o_.location.y += at.y
        for o_ in parts:
            v = Vector((o_.location.x - at.x, o_.location.y - at.y, 0)); v.rotate(__import__('mathutils').Euler((0, 0, turn))); o_.location.x = at.x + v.x; o_.location.y = at.y + v.y; o_.rotation_euler.z = turn
    gw = g.copy()
    for ax_ in (0, 1): gw |= np.roll(g, 1, ax_) | np.roll(g, -1, ax_)
    glass = grid_mesh(X, Y, s['Z'] + .0004, gw & (D > 0), None, 'glass'); glass.data.materials.append(window())
    if extra: extra(s, wide | gw)
    if dirt:                                                                                           # a film of dust, clean where the wipers reach
        arc = np.zeros_like(D)
        for px, py, r0, r1 in ((s['xc'] - .02, .12, .16, .58), (s['xc'] - .02, -.42, .14, .56)): r_ = hyp(X - px, (Y - py)); arc = np.maximum(arc, step(r1 + .012, r1, r_) * step(r0 - .012, r0, r_))
        film = clip(dirt * (.80 + .10 * noise(X.shape, 1.4, .25, 1.4, seed + 9) + .05 * noise(X.shape, .05, .012, .2, seed + 8)), 0, 1) * (1 - .92 * arc * s['inF']); dusty = bpy.data.materials.new('dust'); dusty.use_nodes = True; t = dusty.node_tree; t.nodes.clear(); n_ = t.nodes.new; tr, df, mx, o, at = n_('ShaderNodeBsdfTransparent'), n_('ShaderNodeBsdfDiffuse'), n_('ShaderNodeMixShader'), n_('ShaderNodeOutputMaterial'), n_('ShaderNodeAttribute')
        at.attribute_name = 'film'; df.inputs[0].default_value = (.46, .41, .34, 1); t.links.new(at.outputs['Fac'], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(df.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])
        grid_mesh(X, Y, s['Z'] + .002, gw & (D > 0), dict(film=film * .34), 'dust').data.materials.append(dusty)
    w = s['wip']; wz = s['Z'] + .016 * w; ww = w.copy()
    for ax_ in (0, 1): ww |= np.roll(w, 1, ax_) | np.roll(w, -1, ax_)
    blk = material('rubber', Base_Color=BLACK, Roughness=.5); grey = material('wiper', Base_Color=(.035, .035, .037), Roughness=.45); grid_mesh(X, Y, np.where(w, wz, s['Z'] + .001), ww, None, 'wipers').data.materials.append(grey)
    # the cabin
    k = s['k']; trim = material('cabin', Base_Color=(.028, .028, .030), Roughness=.7); hide = material('seats', Base_Color=seats, Roughness=.55); xc, xt, xb, hb = s['xc'], s['xt'], s['xb'], s['hb']; up = min(k['belt'] - .97, k['roof'] - 1.44); wheelx = xc - .60
    box(s['xr'] - .02, xc + .25, -hb + .04, hb - .04, .22 + up, .30 + up, trim, 0); box(xc - .50, xc - .02, -hb + .06, hb - .06, .70 + up, .915 + up, trim, .05); box(wheelx - .02, xc - .30, .20, .54, .80 + up, .955 + up, trim, .05)
    bpy.ops.mesh.primitive_torus_add(major_radius=.185, minor_radius=.016, major_segments=64, location=(wheelx - .07, .37, .93 + up), rotation=(0, math.radians(-62), 0)); o = bpy.context.object; o.data.materials.append(trim); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); hub = ball((wheelx - .07, .37, .93 + up), (.03, .07, .06), trim); hub.rotation_euler.y = math.radians(28)
    rows = [xc - 1.30] + ([xc - 2.22] if kind in ('sedan', 'hatch', 'suv', 'pickup') and xc - 2.3 > s['xr'] else []) + ([xc - 2.1, xc - 3.0] if kind == 'van' else [])
    for i, sx in enumerate(rows):
        for sy in (.37, -.37):
            b = box(sx - .07, sx + .10, sy - .25, sy + .25, .50 + up, 1.10 + up, hide, .07); b.rotation_euler.y = math.radians(-14); box(sx + .06, sx + .56, sy - .25, sy + .25, .46 + up, .60 + up, hide, .06); h = box(sx - .17, sx - .06, sy - .13, sy + .13, 1.10 + up, 1.28 + up, hide, .045)
    if kind in ('sedan', 'coupe'): box(s['xr'] + .02, xb - .15, -hb + .10, hb - .10, .85, .955, trim, .03)
    # mirrors, tires
    shell = material('mirror', Base_Color=tuple(float(v) for v in (paint if dirt == 0 else paint * (1 - .4 * dirt) + np.array((.40, .345, .27)) * .4 * dirt)), Roughness=.34, Metallic=metal, Coat_Weight=1., Coat_Roughness=coat_rough)
    for sy in (1, -1): m = ball((xc - .40, sy * (k['W'] / 2 + .055), k['belt'] + .04), (.062, .108, .075), shell); m.rotation_euler.z = sy * math.radians(-9); box(xc - .43, xc - .37, min(sy * (k['W'] / 2 - .13), sy * (k['W'] / 2 + .02)), max(sy * (k['W'] / 2 - .13), sy * (k['W'] / 2 + .02)), k['belt'] - .03, k['belt'], blk, .008)
    tyre = material('tyre', Base_Color=(.016, .016, .017), Roughness=.8)
    for wx in (k['L'] / 2 - .88, -k['L'] / 2 + .92):
        for sy in (1, -1): bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.335, depth=.23, location=(wx, sy * (k['W'] / 2 - .135), .335), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(tyre)
    box(-k['L'] / 2 + .32, k['L'] / 2 - .50, -k['W'] / 2 + .16, k['W'] / 2 - .16, .20, .26, blk, 0); return s

SUN = Vector((.52, .50, 1.18)).normalized()                      # high in the upper right: shadows fall down and to the left
def sky(strength=.50, sun=2.7, soft=1.1, clouds=.75):
    """A blue sky with a few soft clouds, and the sun."""
    s = bpy.context.scene; w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes.new; bg = t.nodes['Background']; tc, sep, ramp, ns, cr, mx = n('ShaderNodeTexCoord'), n('ShaderNodeSeparateXYZ'), n('ShaderNodeValToRGB'), n('ShaderNodeTexNoise'), n('ShaderNodeValToRGB'), n('ShaderNodeMix')
    t.links.new(tc.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], ramp.inputs[0]); e = ramp.color_ramp.elements; e[0].position = 0; e[0].color = (.86, .88, .90, 1); e[1].position = 1; e[1].color = (.20, .40, .78, 1); m = e.new(.30); m.color = (.55, .70, .92, 1)
    ns.inputs['Scale'].default_value = 2.1; ns.inputs['Detail'].default_value = 7; ns.inputs['Roughness'].default_value = .55; t.links.new(tc.outputs['Generated'], ns.inputs['Vector']); c = cr.color_ramp.elements; c[0].position = .50; c[0].color = (0, 0, 0, 1); c[1].position = .68; c[1].color = (clouds,) * 3 + (1,); t.links.new(ns.outputs['Fac'], cr.inputs[0])
    mx.data_type = 'RGBA'; t.links.new(cr.outputs[0], mx.inputs['Factor']); t.links.new(ramp.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (1.5, 1.5, 1.5, 1); t.links.new(mx.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = strength
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = math.radians(soft); l.color = (1, .955, .88); o = put(bpy.data.objects.new('sun', l)); o.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); return o
def catcher(size=60): bpy.ops.mesh.primitive_plane_add(size=size); g = bpy.context.object; g.is_shadow_catcher = True; return g
def render(out, wide, tall, px, samples=48, threads=4, at=(0, 0), exposure=.0, clear_film=True, persp=None, denoise=True):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = put(bpy.data.objects.new('c', c)); s.camera = o
    if persp: loc, look, lens = persp; o.location = loc; c.lens = lens; o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    else: c.type = 'ORTHO'; c.ortho_scale = max(wide, tall); o.location = (at[0], at[1], 40)
    r = s.render; r.engine = 'CYCLES'; r.film_transparent = clear_film; r.resolution_x = px; r.resolution_y = round(px * tall / wide); r.threads_mode = 'FIXED'; r.threads = threads; k = s.cycles; k.device = 'CPU'; k.samples = samples; k.use_denoising = denoise; k.denoiser = 'OPENIMAGEDENOISE'; k.max_bounces = 8; k.transparent_max_bounces = 16; k.caustics_reflective = False; k.caustics_refractive = False; k.sample_clamp_indirect = 4
    v = s.view_settings; v.view_transform = 'Standard'; v.look = 'None'; v.exposure = exposure; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out)
