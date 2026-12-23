"""Halide: the front of a small coupe in the studio, taped down the middle, under the ceiling's light tubes.
   python hood.py <car|marks|clay> <out.png|exr> <pixels wide> <samples> [threads]
   x across, y towards the windshield (0 at its foot), z up, metres. body() is the same formula as in panel.js: the page works out every
   reflection in the paint itself, live, so here the paint is plain grey and only catches the light.
   car: the picture under the paint. marks: where there is paint, red for the body and green for all of it, the window posts too. clay: to look at the shape."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from trade import *
HERE = os.path.dirname(os.path.abspath(__file__))
EYE, AIM, TALL, AWAY, WIDE = (0, -3.414, 2.47), (0, -.47, .825), 1.40, 3.4, 2.4
CEIL, CELL, TUBE = 3.35, .78, .016
def floor_at(u, v):
    """The point of the floor that shows at u, v of the picture (0 to 1, from the top left)."""
    e, f = Vector(EYE), (Vector(AIM) - Vector(EYE)).normalized(); d = f + Vector((1, 0, 0)) * ((u - .5) * WIDE * TALL / AWAY) + Vector((1, 0, 0)).cross(f) * ((.5 - v) * TALL / AWAY); return e - d * (e.z / d.z)

# ---------- the body, as in panel.js ----------
def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def softplus(x, k): return np.where(x > 30 * k, x, k * np.log1p(np.exp(np.clip(x / k, -40, 30))))
def smax(a, b, k): m = np.maximum(a, b); return m + k * np.log(np.exp((a - m) / k) + np.exp((b - m) / k))
def crest_at(t): return .735 - .05 * smoothstep(.2, 1.2, t) - .012 * t
def half_at(t): return .905 + .012 * np.exp(-((t - .62) / .34) ** 2) - .115 * (np.maximum(0, t - .35) / .95) ** 2.4
def hood_at(t): return .862 - .135 * t - .115 * t * t
def fender_at(t): return .897 - .012 * t - .052 * t * t - 1.10 * softplus(t - 1.075, .034)
LAMP, FACE = np.array([.655, -1.115, .778]), np.array([.07, -.72, .69]) / np.linalg.norm([.07, -.72, .69])
def lamp_at(x, y):
    qx, qy = np.abs(x) - LAMP[0], y - LAMP[1]; dz = -(FACE[0] * qx + FACE[1] * qy) / FACE[2]; return LAMP[2] + dz - 2.6 * softplus(np.sqrt(qx * qx + qy * qy + dz * dz) - .119, .010)
def body(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); a, t = np.sqrt(x * x + 1e-6), -y; xc, hw, h, c = crest_at(t), half_at(t), hood_at(t), fender_at(t); g = np.maximum(.012, c - h); r = .27; k = r / (hw - xc) ** 2; wi = np.sqrt(2 * g / k)
    inn = h - .045 * a * a + (g + .045 * a * a) * np.exp(-((a - xc) / wi) ** 2); q = np.clip((a - xc) / (hw - xc), 0, .9995); z = np.where(a < xc, inn, c - r * (1 - np.sqrt(1 - q * q))); return smax(z, lamp_at(x, y), .022)
def lid(x, y):
    """Metres from the line round the lid: less than nothing inside it."""
    a, t = np.abs(x), -y; d1 = (a - (.600 - .135 * smoothstep(0, 1.15, t))) * .985; d2 = (t - 1.225 + .16 * a * a) * .97; d3 = .058 - t; r = .10
    def corner(p, q, r): return np.hypot(np.maximum(p + r, 0), np.maximum(q + r, 0)) + np.minimum(np.maximum(p + r, q + r), 0) - r
    return np.maximum(corner(d1, d2, r), corner(d1, d3, .035))

# ---------- materials ----------
def clear_glass(name, tint=(.72, .78, .76, 1), ior=1.5, k=1.9):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); g, s, x, f = node(t, 'ShaderNodeBsdfGlossy'), node(t, 'ShaderNodeBsdfTransparent'), node(t, 'ShaderNodeMixShader'), node(t, 'ShaderNodeFresnel')
    g.inputs['Roughness'].default_value = 0.; s.inputs[0].default_value = tint; f.inputs['IOR'].default_value = ior; q = node(t, 'ShaderNodeMath', operation='MULTIPLY'); q.inputs[1].default_value = k; t.links.new(f.outputs[0], q.inputs[0]); q.use_clamp = True
    t.links.new(q.outputs[0], x.inputs[0]); t.links.new(s.outputs[0], x.inputs[1]); t.links.new(g.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], t.nodes['Material Output'].inputs[0]); return m
def glow(name, c, k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = k; return m
def grid(name, X, Y, Z, mat, smooth=True):
    n, w = X.shape; v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange((n - 1) * w).reshape(n - 1, w)[:, :-1].ravel(); f = np.stack([i, i + 1, i + w + 1, i + w], -1)
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.materials.append(mat); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def lines_picture(w=3072, span=2.4):
    """The gaps between panels, as a picture laid over the car from above: 1 where the gap is."""
    s = np.linspace(-span / 2, span / 2, w); X, Y = np.meshgrid(s, s - .45); d = np.abs(lid(X, Y)); a = np.clip((.0030 - d) / .0012 + .5, 0, 1); im = bpy.data.images.new('gaps', w, w, float_buffer=True, is_data=True); px = np.ones((w, w, 4), np.float32); px[..., :3] = a[..., None]; im.pixels.foreach_set(px.ravel()); im.pack(); return im, span

def studio(M):
    """A grey bay with a black ceiling and a honeycomb of light tubes."""
    mesh('floor', [(-4.4, -5, 0), (4.4, -5, 0), (4.4, 4.6, 0), (-4.4, 4.6, 0)], [(0, 1, 2, 3)], M['floor'])
    for x in (-4.4, 4.4): mesh('wall', [(x, -5, 0), (x, 4.6, 0), (x, 4.6, 2.3), (x, -5, 2.3)], [(0, 1, 2, 3)], M['wall']); mesh('wall2', [(x, -5, 2.3), (x, 4.6, 2.3), (x, 4.6, CEIL), (x, -5, CEIL)], [(0, 1, 2, 3)], M['black'])
    for y in (-5, 4.6): mesh('wall', [(-4.4, y, 0), (4.4, y, 0), (4.4, y, 2.3), (-4.4, y, 2.3)], [(0, 1, 2, 3)], M['wall']); mesh('wall2', [(-4.4, y, 2.3), (4.4, y, 2.3), (4.4, y, CEIL), (-4.4, y, CEIL)], [(0, 1, 2, 3)], M['black'])
    mesh('ceiling', [(-4.4, -5, CEIL + .1), (4.4, -5, CEIL + .1), (4.4, 4.6, CEIL + .1), (-4.4, 4.6, CEIL + .1)], [(0, 1, 2, 3)], M['black'])
    k, r3 = CELL, math.sqrt(3); seen = set()
    for i in range(-6, 7):
        for j in range(-5, 6):
            for cx, cy in (((i + .5) * k, (j + .5) * r3 * k), (i * k, j * r3 * k)):
                cy -= .2; q = [(cx + dx * k, cy + dy * k / r3) for dx, dy in ((0, 1), (.5, .5), (.5, -.5), (0, -1), (-.5, -.5), (-.5, .5))]
                for a, b in zip(q, q[1:] + q[:1]):
                    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; key = (round(mx, 3), round(my, 3))
                    if key in seen or abs(mx) > 2.9 or abs(my) > 4.0: continue
                    seen.add(key); d = Vector((b[0] - a[0], b[1] - a[1], 0)); n = d.normalized(); p, e = Vector((*a, CEIL)) + n * .012, Vector((*b, CEIL)) - n * .012; s = Vector((-n.y, n.x, 0)) * TUBE; u = Vector((0, 0, TUBE)); c = 8
                    ring = [s * math.cos(2 * math.pi * z / c) + u * math.sin(2 * math.pi * z / c) for z in range(c)]; mesh('tube', [tuple(p + z) for z in ring] + [tuple(e + z) for z in ring], [(z, (z + 1) % c, (z + 1) % c + c, z + c) for z in range(c)], M['tube'], True)

def coat(M):
    """The painted shell: lid, fenders and shoulders, with the gap round the lid drawn into the material."""
    t = np.concatenate([np.linspace(-.95, 1.0, 420), np.linspace(1.0, 1.34, 170)[1:]]); parts = []
    na, nb = 260, 70; T = t[:, None]; xc, hw = crest_at(T), half_at(T); s = np.linspace(0, 1, na)[None]; ph = np.linspace(0, math.pi / 2 * .992, nb)[None][:, 1:]; X = np.concatenate([xc * s, xc + (hw - xc) * np.sin(ph)], 1); Y = -np.broadcast_to(T, X.shape)
    for side in (-1, 1):
        x = X * side; z = body(x, Y); low = np.stack([z[:, -1] - k for k in (.05, .12, .25)], -1); x2 = np.concatenate([x, np.repeat(x[:, -1:], 3, 1) + side * np.array([[.002, .003, .002]])], 1); y2 = np.concatenate([Y, np.repeat(Y[:, -1:], 3, 1)], 1); z2 = np.concatenate([z, low], 1)
        if side < 0: x2, y2, z2 = x2[:, ::-1], y2[:, ::-1], z2[:, ::-1]
        o = grid('shell', x2, y2, z2, M['paint']); me = o.data; c = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3); d = np.linalg.norm(c - LAMP * np.array([side, 1, 1]), axis=1); import bmesh; b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in np.where(d < .094)[0]], context='FACES'); b.to_mesh(me); b.free()

def headlight(M, side):
    """Glass over a chrome bowl in a chrome ring."""
    n = Vector((FACE[0] * side, FACE[1], FACE[2])); at = Vector((LAMP[0] * side, LAMP[1], LAMP[2])); q = n.to_track_quat('Z', 'Y').to_euler()
    lathe('ring', [(.092, -.012), (.092, .010), (.095, .0165), (.101, .0185), (.107, .0165), (.111, .008), (.112, -.012)], at, M['chrome'], 96, rot=q); lathe('seal', [(.110, -.02), (.1155, .004), (.118, .003), (.120, -.02)], at, M['rubber'], 96, rot=q)
    lathe('bowl', [(.0905, .004), (.089, -.010), (.080, -.036), (.062, -.060), (.036, -.076), (.020, -.080), (0, -.080)], at, M['mirror'], 96, rot=q); lathe('bulb', [(.0, -.030), (.012, -.032), (.016, -.040), (.015, -.058), (.018, -.062), (.018, -.080)], at, M['frost'], 40, rot=q); lathe('cap', [(0, -.024), (.017, -.026), (.021, -.032), (.021, -.040), (.018, -.040), (.018, -.034), (0, -.032)], at, M['chrome'], 40, rot=q)
    prof = [(.0915 * math.sin(a), .006 + .030 * (math.cos(a) - math.cos(1.25)) / (1 - math.cos(1.25))) for a in np.linspace(1.25, 0, 22)]; k = .0915 / prof[0][0]; lathe('dome', [(r * k, z) for r, z in prof], at, M['lens'], 96, rot=q)

GLASS_LOW = lambda x: (.028 + .16 * (np.abs(x) / .66) ** 2.2, .905 + .012 * (1 - (np.abs(x) / .66) ** 2))
def windshield(M):
    s = np.linspace(-1, 1, 81)[None]; v = np.linspace(0, 1, 40)[:, None]; x0 = .655 * s; x1 = .565 * s; y0, z0 = GLASS_LOW(x0); y1 = .64 + .10 * np.abs(s) ** 2.2; z1 = 1.285 - .012 * s * s
    X, Y, Z = x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v + .022 * np.sin(v * math.pi); grid('glass', X, Y, Z, M['glass'])
    e = [(float(X[0, i]), float(Y[0, i]), float(Z[0, i])) for i in range(0, 81, 4)] + [(float(X[i, -1]), float(Y[i, -1]), float(Z[i, -1])) for i in range(4, 40, 5)] + [(float(X[-1, i]), float(Y[-1, i]), float(Z[-1, i])) for i in range(80, -1, -4)] + [(float(X[i, 0]), float(Y[i, 0]), float(Z[i, 0])) for i in range(34, 3, -5)]
    tube('gasket', e, .013, M['rubber'], cyclic=True, kind='POLY'); tube('bright', [(a, b - .006, c + .006) for a, b, c in e[:21]], .0045, M['chrome'], kind='POLY')
    mesh('frit', [(x, y - .001, z - .004) for x, y, z in [(float(X[0, i]), float(Y[0, i]), float(Z[0, i])) for i in range(0, 81, 4)]] + [(x, y + .001, z - .004) for x, y, z in [(float(X[4, i]), float(Y[4, i]), float(Z[4, i])) for i in range(0, 81, 4)]], [(i, i + 1, i + 22, i + 21) for i in range(20)], M['black'])
    for side in (-1, 1): p = [(side * a, b, c) for a, b, c in ((.795, -.26, .800), (.760, -.10, .851), (.722, .10, .892), (.676, .36, 1.035), (.60, .76, 1.30))]; o = tube('pillar', p, .031, M['post']); o.data.splines[0].bezier_points[0].radius = .9; o.data.splines[0].bezier_points[1].radius = 1.25; o.data.splines[0].bezier_points[2].radius = 1.15
    for i, (piv, tip) in enumerate(((-.05, -.55), (.49, -.01))):                                    # the wipers lie along the foot of the glass
        g = lambda x, up, off: (x, float(GLASS_LOW(np.array(x))[0]) + up * .80, float(GLASS_LOW(np.array(x))[1]) + up * .52 + off); tube('blade', [g(x, .040 + .020 * (x - tip) / (piv - tip), .016) for x in np.linspace(tip, piv - .03, 9)], .0042, M['rubber'], kind='POLY'); tube('back', [g(x, .040 + .020 * (x - tip) / (piv - tip), .025) for x in np.linspace(tip + .05, piv - .08, 7)], .0036, M['satin'], kind='POLY')
        mid = (tip + piv) / 2; tube('arm', [g(piv + .03, -.030, .018), g(piv - .02, -.012, .034), g((piv + mid) / 2, .022, .038), g(mid, .049, .030)], .0058, M['satin']); lathe('pivot', [(0, .022), (.013, .021), (.016, .014), (.016, -.02)], g(piv + .03, -.030, .012), M['satin'], 24)
def cabin(M):
    """What can be seen through the glass: the top of the dashboard, the wheel, two seats."""
    x = np.linspace(-.64, .64, 33)[None]; v = np.linspace(0, 1, 14)[:, None]; y = .06 + .16 * (np.abs(x) / .66) ** 2.2 + .42 * v; z = .875 + .055 * np.sin(np.clip(v * 1.25, 0, 1) * math.pi * .5) - .16 * np.maximum(0, v - .82) / .18; grid('dash', np.broadcast_to(x, y.shape), y, np.broadcast_to(z, y.shape), M['dash'])
    o = bpy.ops.mesh.primitive_torus_add(major_radius=.19, minor_radius=.013, major_segments=64, minor_segments=14, location=(-.36, .60, .93), rotation=(R(68), 0, 0)); link(bpy.context.object, M['rubber'])
    for x in (-.36, .36): soft('seat', (.44, .16, .62), (x, 1.14, .83), M['tan'], 3.6, rot=(R(-14), 0, 0)); soft('rest', (.25, .10, .17), (x, 1.23, 1.17), M['tan'], 3.2, rot=(R(-10), 0, 0))
    mesh('inside', [(-.7, 1.6, .2), (.7, 1.6, .2), (.7, 1.6, 1.3), (-.7, 1.6, 1.3)], [(0, 1, 2, 3)], M['black']); mesh('under', [(-.7, .4, .55), (.7, .4, .55), (.7, 1.7, .55), (-.7, 1.7, .55)], [(0, 1, 2, 3)], M['black']); mesh('roof', [(-.58, .74, 1.30), (.58, .74, 1.30), (.55, 2.2, 1.31), (-.55, 2.2, 1.31)], [(0, 1, 2, 3)], M['post'])
    for s in (-1, 1): mesh('side', [(s * .69, .2, .88), (s * .69, 1.8, .88), (s * .58, 1.8, 1.29), (s * .60, .74, 1.29)], [(0, 1, 2, 3)], M['black'])
def cowl(M):
    """A black slatted vent in front of the glass, and the two washer jets."""
    for i in range(23):
        x = -.33 + i * .03; box('slat', (.0065, .040, .010), (x, -.018 + .16 * (abs(x) / .66) ** 2.2, float(body(x, -.018)) + .004), M['satin'], .002, rot=(R(6), 0, 0))
    X = np.linspace(-.345, .345, 40)[None]; V = np.linspace(-1, 1, 5)[:, None]; Y = -.018 + .16 * (np.abs(X) / .66) ** 2.2 + .023 * V; X = np.broadcast_to(X, Y.shape); grid('vent', X, Y, body(X, Y) + .0012, M['black'])
def tape(M):
    """Masking tape, 48 mm, from the foot of the glass over the nose, pressed down by a thumb here and there."""
    r = np.random.default_rng(4); t = np.linspace(.062, 1.30, 520)[:, None]; s = np.linspace(-1, 1, 21)[None]; wob = np.interp(t, np.linspace(0, 1.3, 9), r.uniform(-.0012, .0012, 9)); f = r.uniform(0, 6.28, 14); crinkle = sum(np.sin(t * (60 + 37 * i) + f[i] + s * (1.1 + .5 * i)) for i in range(14)) / 14
    X = .024 * s + wob; Y = -np.broadcast_to(t, X.shape); Z = body(X, Y) + .0006 + .0007 * crinkle * (1 - .5 * np.abs(s)); Z = np.where(np.abs(np.abs(s)) > .97, Z - .0004, Z); grid('tape', np.broadcast_to(X, Y.shape), Y, Z, M['tape'])
def mirrors(M):
    for s in (-1, 1):
        tube('stem', [(s * .808, .105, .868), (s * .822, .098, .905), (s * .848, .100, .948)], .0075, M['chrome']); lathe('foot', [(0, .012), (.012, .011), (.021, .005), (.024, -.004)], (s * .806, .106, .866), M['chrome'], 40, rot=(R(6), R(s * 22), 0))
        prof = [(.052 * math.sqrt(max(0, 1 - (1 - q) ** 2.2)), -.108 * (1 - q)) for q in np.linspace(0, 1, 26)] + [(.0535, .002), (.053, .006), (.049, .006)]; lathe('bullet', prof[::-1], (s * .856, .118, .968), M['chrome'], 72, rot=(R(-90), 0, R(s * -7)))
def bay_things(M):
    """What stands about: the wash bucket, and the polisher on a folded towel."""
    a = floor_at(.092, .925); lathe('bucket', [(0, .01), (.118, .01), (.123, .03), (.142, .30), (.150, .305), (.150, .325), (.139, .325), (.135, .30), (.118, .05), (0, .05)], a, M['white'], 80); h = suds(9, [(24, 20, 74, 62), (-44, -18, 56, 50), (30, -58, 48, 40), (-30, 58, 50, 38), (74, 6, 40, 34)], 'suds', .8, bed=(126, 26)); h.location = (a.x, a.y, .270); lathe('under', [(0, .276), (.134, .276)], a, M['white'], 48)
    tube('bail', [(a.x + .152 * math.cos(q), a.y + .152 * math.sin(q) - .02, .30 - .15 * math.sin(q) ** 2 * .9) for q in np.linspace(math.pi, 2 * math.pi, 41)], .0035, M['satin'], kind='POLY')
    b = floor_at(.905, .845); g = Vector((b.x, b.y, 0)); turn = R(-14); c, s = math.cos(turn), math.sin(turn); n = 70; r = np.random.default_rng(2)
    for k, (w, d, z) in enumerate(((.40, .27, .007), (.385, .255, .016))):
        u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n)); x, y = u * w / 2 * (1 + .012 * np.sin(v * 5 + k)), v * d / 2 * (1 + .015 * np.sin(u * 6 + 1.7 * k)); e = np.minimum(1 - np.abs(u) ** 9, 1 - np.abs(v) ** 9); q = z * np.clip(e, 0, 1) ** .5 + .0016 * np.sin(u * 7 + 2 * np.sin(v * 3 + k)) * np.clip(e, 0, 1); grid('towel', g.x + x * c - y * s, g.y + x * s + y * c, q + .0005, terry('towel', '#D9C48F'))
    at(polisher('#E9E4D6', cable=[(326, 0, 98), (392, 3, 74), (468, 26, 24), (545, 92, 5), (610, 180, 5), (730, 235, 5), (980, 190, 5)]), (g.x - .075, g.y - .035, .018), 22)

def materials(kind):
    M = {}; P = lambda n, *a, **k: principled(n, *a, **k)[0]; M['black'] = P('black', (.012, .012, .013, 1), .7); M['wall'] = P('wall', hexa('#C4C5C1'), .8); M['chrome'] = P('chrome', (.82, .83, .84, 1), .05, 1.); M['mirror'] = P('mirror', (.9, .91, .92, 1), .10, 1.); M['rubber'] = P('rubber', (.018, .018, .019, 1), .55); M['satin'] = P('satin', (.022, .022, .024, 1), .34)
    M['dash'] = P('dash', (.020, .019, .018, 1), .75); M['tan'] = P('tan', hexa('#8A5632'), .45); M['white'] = P('white', hexa('#EDEDE8'), .35); M['orange'] = P('orange', hexa('#D9601F'), .45); M['water'] = P('water', (.03, .05, .06, 1), .02); M['frost'] = glow('frost', (1., .93, .8, 1), .6); M['tube'] = glow('tube', (.94, .97, 1., 1), 17.)
    M['glass'] = clear_glass('glass'); M['lens'] = clear_glass('lens', (.96, .97, .97, 1), 1.5, 1.3)
    m, t, b = principled('floor', hexa('#C6C7C3'), .5, Specular_IOR_Level=.3); p = world_pos(t); n = noise(t, p, 1.3, 5, .6); t.links.new(mix(t, n.outputs['Fac'], hexa('#BFC0BC'), hexa('#CDCEC9')), b.inputs['Base Color']); q = noise(t, p, 14, 4, .6); r = ramp(t, q.outputs['Fac'], [(.3, (.40, .40, .40, 1)), (.75, (.56, .56, .56, 1))]); t.links.new(r.outputs['Color'], b.inputs['Roughness']); M['floor'] = m
    m, t, b = principled('tape', hexa('#D9C48F'), .75, Specular_IOR_Level=.25); p = world_pos(t); g = node(t, 'ShaderNodeMapping'); g.inputs['Scale'].default_value = (1, .06, 1); t.links.new(p, g.inputs['Vector']); f = noise(t, g.outputs[0], 900, 4, .6); w = noise(t, p, 38, 4, .6); t.links.new(mix(t, w.outputs['Fac'], hexa('#CDB67C'), hexa('#E2D0A0')), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .5, .0006); M['tape'] = m
    # the paint itself: grey, dull and even. The gap round the lid is black and sinks in.
    im, span = lines_picture(); m, t, b = principled('paint', (.5, .5, .5, 1), 1., Specular_IOR_Level=0.); g = node(t, 'ShaderNodeMapping'); g.inputs['Location'].default_value = (.5, .5 + .45 / span, 0); g.inputs['Scale'].default_value = (1 / span, 1 / span, 1); t.links.new(world_pos(t), g.inputs['Vector']); x = node(t, 'ShaderNodeTexImage', interpolation='Cubic', extension='CLIP'); x.image = im; t.links.new(g.outputs[0], x.inputs['Vector']); t.links.new(mix(t, x.outputs['Color'], (.5, .5, .5, 1), (.004, .004, .004, 1)), b.inputs['Base Color']); M['paint'] = m; M['gaps'] = x
    M['post'] = principled('post', (.5, .5, .5, 1), .6, Specular_IOR_Level=0., Coat_Weight=1., Coat_Roughness=.015)[0]
    if kind == 'clay':
        for k in ('paint',): b.inputs['Specular IOR Level'].default_value = .5; b.inputs['Roughness'].default_value = .30; b.inputs['Coat Weight'].default_value = 1.; b.inputs['Coat Roughness'].default_value = .02
    return M
def view(wide):
    sc = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); o.location = EYE; o.rotation_euler = (Vector(AIM) - Vector(EYE)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL'; c.angle_y = 2 * math.atan(TALL / 2 / AWAY); c.clip_start = .1; sc.camera = o; sc.render.resolution_x = wide; sc.render.resolution_y = round(wide / WIDE); sc.render.resolution_percentage = 100

if __name__ == '__main__':
    kind, out, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    M = materials(kind); studio(M); coat(M); windshield(M); cabin(M); cowl(M); tape(M); mirrors(M); bay_things(M)
    for s in (-1, 1): headlight(M, s)
    view(wide); cycles(spp, 6); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.
    if kind == 'marks':
        for m in bpy.data.materials:
            if not m.use_nodes or m.name in ('glass', 'lens'): continue
            t = m.node_tree; e = node(t, 'ShaderNodeEmission'); e.inputs[1].default_value = 1.; e.inputs[0].default_value = (0, 0, 0, 1); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
            if m is M['post']: e.inputs[0].default_value = (0, 1, 0, 1)
            if m is M['paint']: t.links.new(mix(t, M['gaps'].outputs['Color'], (1, 1, 0, 1), (0, 0, 0, 1)), e.inputs[0])
        for q in ('glass', 'lens'): t = M[q].node_tree; e = node(t, 'ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
        sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0
    sc.view_settings.view_transform = 'Standard' if kind != 'marks' else 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    if out.endswith('.exr'): sc.render.image_settings.color_depth = '16'
    if os.environ.get('CROP'): a = [float(q) for q in os.environ['CROP'].split(',')]; sc.render.use_border = sc.render.use_crop_to_border = True; sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = a[0], a[2], 1 - a[3], 1 - a[1]
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
