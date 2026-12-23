"""Damson: the other pictures, all from above and all by lamplight, with the things of the same room.
   python still.py <bar|long|cloth|gift|wall> <out.png> <pixels wide> <samples> [threads]"""
import sys
from room import *
kind, out, wide, spp = sys.argv[1], os.path.abspath(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); th = int(sys.argv[5]) if len(sys.argv) > 5 else 4

def shot(at, look, up, view, w, h, clear=False):
    """view: how many metres the picture is wide at the depth of `look`."""
    s = bpy.context.scene; c = bpy.data.cameras.new('eye'); o = bpy.data.objects.new('eye', c); s.collection.objects.link(o); s.camera = o; o.location = at; f = (Vector(look) - Vector(at)).normalized(); r = f.cross(Vector(up)).normalized(); u = r.cross(f); o.rotation_euler = Matrix((r, u, -f)).transposed().to_euler(); c.sensor_fit = 'HORIZONTAL'; c.angle_x = 2 * math.atan(view / 2 / (Vector(look) - Vector(at)).length); c.clip_end = 80
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.render.film_transparent = clear; return o, c
def render(ev=0., look='AgX - Medium High Contrast'):
    s = bpy.context.scene; cycles(spp, 8); k = s.cycles; k.use_adaptive_sampling = True; k.adaptive_threshold = .01; k.use_light_tree = True; k.transparent_max_bounces = 16; k.filter_width = 1.3; s.render.threads_mode = 'FIXED'; s.render.threads = th; s.view_settings.exposure = ev
    if os.environ.get('CROP'): s.render.use_border = s.render.use_crop_to_border = True; r = s.render; r.border_min_x, r.border_min_y, r.border_max_x, r.border_max_y = (float(q) for q in os.environ['CROP'].split(','))      # only this part: left, bottom, right, top, from 0 to 1
    i = s.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGBA'; s.render.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out, flush=True)
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); np.random.seed(4); M = materials(); BULB.clear(); BULB.update({k: glow('bulb%s' % k, (1., .80, .52), 0) for k in ['house', *range(1, 12)]}); STRIP[:] = [glow('strip', (1., .62, .28), 0)]; HEAT[:] = [glow('heat', (1., .42, .14), 0)]; FIRE[:] = [glow('fire', (.16, .36, 1.), 0)]; CLOTHS.clear(); LAMPS.clear(); world((1., .74, .58), .03); return M

# ---------- the fruit ----------
def damson_skin():
    m, t, b = principled('damson', hexa('#2A1030'), .36, Coat_Weight=.25, Coat_Roughness=.35, Subsurface_Weight=.12); b.inputs['Subsurface Radius'].default_value = (.012, .004, .006); g = node(t, 'ShaderNodeTexCoord').outputs['Object']; oi = node(t, 'ShaderNodeObjectInfo'); off = node(t, 'ShaderNodeVectorMath', operation='ADD'); t.links.new(g, off.inputs[0]); t.links.new(oi.outputs['Location'], off.inputs[1])
    a = noise(t, off.outputs[0], 55, 5, .68); c = noise(t, off.outputs[0], 14, 3, .6); k = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(ramp(t, a.outputs['Fac'], [(.40, (0, 0, 0, 1)), (.66, (1, 1, 1, 1))]).outputs['Color'], k.inputs[0]); t.links.new(ramp(t, c.outputs['Fac'], [(.38, (.12,) * 3 + (1,)), (.62, (.92,) * 3 + (1,))]).outputs['Color'], k.inputs[1])
    skin = mix(t, c.outputs['Fac'], hexa('#1C0B2A'), hexa('#4A1838')); t.links.new(mix(t, k.outputs[0], skin, hexa('#7D86B4')), b.inputs['Base Color']); r = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(k.outputs[0], r.inputs[0]); r.inputs[1].default_value = .42; r.inputs[2].default_value = .30; t.links.new(r.outputs[0], b.inputs['Roughness']); return m
def damson(m, stem, at, size=.0155, long=1.22, rot=(0, 0, 0), tail=True):
    n, k = 40, 26; v, f = [], []
    for j in range(k + 1):
        a = math.pi * j / k
        for i in range(n):
            q = 2 * math.pi * i / n; r = math.sin(a) * (1 + .05 * math.cos(a)); groove = 1 - .055 * math.exp(-(min(q, 2 * math.pi - q) / .22) ** 2) * math.sin(a); z = math.cos(a) * long - .16 * math.exp(-(a / .28) ** 2); v.append((size * r * groove * math.cos(q), size * r * groove * math.sin(q), size * z))
    for j in range(k):
        for i in range(n): e = (i + 1) % n; f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + e, j * n + e))
    o = mesh('damson', v, f, m, True, loc=at, rot=rot)
    if tail: tube('tail', [(0, 0, size * (long - .18)), (size * .10, 0, size * (long + .35)), (size * .42, size * .1, size * (long + .85))], .0011, stem, o)
    return o
def leaf(M, at, long, turn, tilt=0., curl=.25, mat='leaf', roll=0.):
    n, k = 18, 8; v, f = [], []
    for i in range(n + 1):
        s = i / n; w = .30 * math.sin(math.pi * s ** .82) ** .85 * (1 + .035 * math.sin(s * 95)); lift = curl * (s - .4) ** 2 - .02
        for j in range(-k, k + 1): q = j / k; v.append((long * (s - .1), long * w * q, long * (lift + .16 * w * abs(q) ** 1.3 + .012 * math.sin(s * 44 + abs(q) * 5) * (abs(q) > .1))))
    m = 2 * k + 1; f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n) for j in range(2 * k)]; o = mesh('leaf', v, f, M[mat], True, loc=at, rot=(R(roll), R(tilt), R(turn))); tube('rib', [(0 - long * .22, 0, long * .02), (long * .3, 0, long * (curl * .01 - .005)), (long * .86, 0, long * (curl * .21 - .02))], .0008, M['leaf2'], o); return o
def leaf_skin(name, a, b_):
    m, t, b = principled(name, hexa(a), .42, Coat_Weight=.12, Subsurface_Weight=.08); o = node(t, 'ShaderNodeTexCoord').outputs['Object']; sep = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(o, sep.inputs[0]); ab = node(t, 'ShaderNodeMath', operation='ABSOLUTE'); t.links.new(sep.outputs[1], ab.inputs[0]); d = node(t, 'ShaderNodeMath', operation='SUBTRACT'); t.links.new(sep.outputs[0], d.inputs[0]); sc = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(ab.outputs[0], sc.inputs[0]); sc.inputs[1].default_value = .8; t.links.new(sc.outputs[0], d.inputs[1])
    w = node(t, 'ShaderNodeMath', operation='PINGPONG'); t.links.new(d.outputs[0], w.inputs[0]); w.inputs[1].default_value = .0036; v = ramp(t, w.outputs[0], [(0., (1, 1, 1, 1)), (.16, (0, 0, 0, 1))]); mr = node(t, 'ShaderNodeMath', operation='DIVIDE'); t.links.new(w.outputs[0], mr.inputs[0]); mr.inputs[1].default_value = .0036; t.links.new(mr.outputs[0], v.inputs['Fac']); n = noise(t, o, 60, 3)
    t.links.new(mix(t, v.outputs['Color'], mix(t, n.outputs['Fac'], tuple(c * .7 for c in hexa(a)[:3]) + (1,), hexa(b_)), tuple(min(1, c * 1.25) for c in hexa(b_)[:3]) + (1,)), b.inputs['Base Color']); bump(t, b, v.outputs['Color'], -.3, .0006); return m
def heap(M, m, at, r, n, seed, z=0.):
    """Fruit that lies in a bowl or on the cloth: dropped one by one where there is room."""
    rnd = random.Random(seed); put = []
    for i in range(n * 60):
        if len(put) >= n: break
        a, d = rnd.uniform(0, 6.283), r * math.sqrt(rnd.random()); x, y = at[0] + d * math.cos(a), at[1] + d * math.sin(a); s = rnd.uniform(.0142, .0170); low = at[2] + s + z * (d / r) ** 2
        for (px, py, pz, ps) in put:
            q = math.hypot(px - x, py - y)
            if q < (ps + s) * .98: low = max(low, pz + math.sqrt(max(0, ((ps + s) * .98) ** 2 - q * q)))
        if low > at[2] + .062: continue
        put.append((x, y, low, s)); damson(m, M['stem'], (x, y, low), s, rnd.uniform(1.12, 1.28), (R(rnd.uniform(50, 125)), R(rnd.uniform(-25, 25)), rnd.uniform(0, 6.283)), tail=rnd.random() < .55)

# ---------- the pictures ----------
if kind == 'bar':                                                # the bar, bottles at the top, six stools at the bottom
    os.environ.setdefault('DAMSON_CLOTH', 'cloth'); M, tables = build(); lights('house'); world((1., .74, .58), .10); [spot((X(246), Y(y), 3.0), 30, WARM, 58, 1., .2) for y in (150, 206, 262, 318, 372)]; y0, y1, x0, x1 = 104, 396, 229, 370
    cx, cy = X((x0 + x1) / 2), Y((y0 + y1) / 2); w = (y1 - y0) * U; o, c = shot((cx, cy, 7.5), (cx, cy, .9), (1, 0, 0), w * .985, wide, round(wide * (x1 - x0) / (y1 - y0) * 1.0), True); render(.55)
elif kind == 'long':                                             # the long table, laid for fourteen
    M = start(); rnd = random.Random(8); herringbone(M['floor'], CX - 230, CX + 230, CY - 120, CY + 120, 9); slab('under', CX - 240, CX + 240, CY - 130, CY + 130, -.05, -.004, M['black']); cloth('long', 0, 0, M['cloth']); skin = damson_skin(); lf = [leaf_skin('la', '#33522F', '#4F6F3C'), leaf_skin('lb', '#2A4630', '#456540')]; M['leaf'], M['leaf2x'] = lf; Z = .746
    for i in range(7):
        x = (i - 3) * .675
        for s in (-1, 1):
            bistro(M, 0, 0, 90 * -s + rnd.uniform(-5, 5), (x + rnd.uniform(-.015, .015), s * (.5 + .045) + rnd.uniform(-.01, .01))); lathe('plate', [(0, .008), (.095, .008), (.125, .018), (.138, .022), (.14, .019), (.122, .010), (.085, 0), (0, 0)], (x, s * .335, Z), M['china'], 72); soft('napkin', (.17, .068, .014), (x, s * .335, Z + .017), M['napkin'], 8, 10, rot=(0, 0, R(rnd.uniform(-4, 4))))
            for k, q in ((-.168, .010), (.168, .013), (.190, .011)): box('silver', (q, .185, .003), (x + k, s * .335, Z + .003), M['steel'], .0014, 1)
            wineglass(M, x + s * .16, s * .185, Z, rnd.random() < .55); wineglass(M, x + s * .085, s * .165, Z)
    for x in (-1.69, 0, 1.69): lamp(M, x, .0, Z, 'house'); point((x, 0, Z + .172), 11, WARM, .016); spot((x, .1, 2.9), 120, WARM, 84, 1., .15)
    for i in range(62):                                          # a branch of the tree down the middle
        x = rnd.uniform(-2.2, 2.2)
        if min(abs(x - q) for q in (-1.69, 0, 1.69)) < .11: continue
        leaf(M, (x, rnd.uniform(-.055, .055), Z + .012 + rnd.random() * .02), rnd.uniform(.055, .085), rnd.uniform(0, 360), rnd.uniform(-14, 14), rnd.uniform(.1, .5), rnd.choice(('leaf', 'leaf2x')), rnd.uniform(-20, 20))
    for i in range(46):
        x = rnd.uniform(-2.2, 2.2)
        if min(abs(x - q) for q in (-1.69, 0, 1.69)) < .12: continue
        damson(skin, M['stem'], (x, rnd.uniform(-.06, .06), Z + .017), .0165, 1.2, (R(rnd.uniform(70, 110)), 0, rnd.uniform(0, 6.283)))
    strength(BULB['house'], 34); world((1., .74, .58), .10); shot((0, 0, 9), (0, 0, .7), (0, 1, 0), 5.95, wide, round(wide * .40)); render(.35)
elif kind == 'wall':                                             # the wall of the page
    M = start(); m, t, b = principled('page wall', hexa('#6B1D2E'), .82); p = world_pos(t); big = noise(t, p, 1.1, 4, .55); big.inputs['Distortion'].default_value = 1.2; mid = noise(t, p, 5.5, 4, .6); fine = noise(t, p, 60, 2, .6); t.links.new(mix(t, big.outputs['Fac'], hexa('#5F1727'), hexa('#772437')), b.inputs['Base Color']); s = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(mid.outputs['Fac'], s.inputs[0]); s.inputs[1].default_value = .5; t.links.new(big.outputs['Fac'], s.inputs[2]); q = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(fine.outputs['Fac'], q.inputs[0]); q.inputs[1].default_value = .05; t.links.new(s.outputs[0], q.inputs[2]); bump(t, b, q.outputs[0], .9, .035)
    mesh('wall', [(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [(0, 1, 2, 3)], m); area((-2.4, 2.6, 1.1), (.9, .9), 60, (1., .86, .74), look=(2.2, -2.2, -1.0)); world((1., .93, .9), .55); shot((0, 0, 6), (0, 0, 0), (0, 1, 0), 3.6, wide, round(wide * .75)); render(0)
elif kind == 'cloth':                                            # the cloth the menu lies on, with the tart and the fruit in its corner
    M = start(); rnd = random.Random(12); skin = damson_skin(); M['leaf'], M['leaf2x'] = leaf_skin('la', '#33522F', '#4F6F3C'), leaf_skin('lb', '#2A4630', '#456540'); W, H = 1.90, 1.12; n = 180; r = np.random.default_rng(3); v, f = [], []
    for i in range(n + 1):
        for j in range(n + 1): x, y = -1.3 + 2.6 * i / n, -.9 + 1.8 * j / n; v.append((x, y, .0022 * math.sin(x * 7 + 1.3 * math.sin(y * 5)) * math.sin(y * 6 + .8 * math.sin(x * 4)) + .0016 * math.exp(-((x - .12) / .008) ** 2) + .0016 * math.exp(-((y - .16) / .008) ** 2) - .0012 * math.exp(-((x + .62) / .008) ** 2)))
    f = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)]; mesh('cloth', v, f, linen('table', '#F2ECE1'), True); px, py = .60, .235
    glaze, t, b = principled('glaze', hexa('#A9BC7E'), .16, Coat_Weight=.5, Coat_Roughness=.06); q = noise(t, world_pos(t), 26, 4, .6); t.links.new(mix(t, q.outputs['Fac'], hexa('#92A768'), hexa('#C2D099')), b.inputs['Base Color'])
    lathe('plate', [(0, .008), (.105, .008), (.135, .018), (.150, .023), (.152, .020), (.132, .010), (.09, 0), (0, 0)], (px, py, 0), glaze, 110); crust, t, b = principled('crust', hexa('#C28A4B'), .62); q = noise(t, world_pos(t), 60, 5, .65); t.links.new(ramp(t, q.outputs['Fac'], [(.3, hexa('#8E5526')), (.55, hexa('#C78F4E')), (.8, hexa('#E0B476'))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, q.outputs['Fac'], .5, .002)
    jam, t, b = principled('jam', hexa('#4A0A1E'), .16, Coat_Weight=1., Coat_Roughness=.12); q = noise(t, world_pos(t), 74, 4, .55); t.links.new(mix(t, ramp(t, q.outputs['Fac'], [(.32, (0, 0, 0, 1)), (.70, (1, 1, 1, 1))]).outputs['Color'], hexa('#1C020D'), hexa('#5E0B28')), b.inputs['Base Color']); bump(t, b, q.outputs['Fac'], .9, .006); cut = (R(-62), R(-18)); seg, z0 = 260, .009      # the tart, one slice gone
    ang = np.linspace(cut[1], cut[0] + 2 * math.pi, seg); ring = lambda rr, z, amp: [(px + (rr + amp * math.cos(30 * a)) * math.cos(a), py + (rr + amp * math.cos(30 * a)) * math.sin(a), z0 + z) for a in ang]; rows = [ring(.0, .0, 0), ring(.090, 0, .0016), ring(.103, .024, .0024), ring(.1035, .0265, .0024), ring(.0965, .0262, .0014), ring(.093, .017, .0006), ring(0, .017, 0)]; v = [p for r_ in rows for p in r_]; f = [(i * seg + j, i * seg + j + 1, (i + 1) * seg + j + 1, (i + 1) * seg + j) for i in range(len(rows) - 1) for j in range(seg - 1)]; mesh('crust', v, f, crust, True)
    rows = [ring(.0945, .0185, 0), ring(.084, .0214, 0), ring(.070, .0220, 0), ring(0, .0220, 0), ring(0, .012, 0)]; v = [p for r_ in rows for p in r_]; f = [(i * seg + j, i * seg + j + 1, (i + 1) * seg + j + 1, (i + 1) * seg + j) for i in range(3) for j in range(seg - 1)]; mesh('jam', v, f, jam, True)
    for a in cut: d = Vector((math.cos(a), math.sin(a), 0)); p0 = Vector((px, py, z0)); mesh('side', [tuple(p0), tuple(p0 + d * .092), tuple(p0 + d * .100 + Vector((0, 0, .025))), tuple(p0 + Vector((0, 0, .021)))], [(0, 1, 2, 3)], jam)
    for i in range(46): a = rnd.uniform(cut[0] - .1, cut[1] + .1) if i < 30 else rnd.uniform(0, 6.28); d = rnd.uniform(.02, .125); s = rnd.uniform(.0012, .004); soft('crumb', (s, s * .8, s * .7), (px + d * math.cos(a), py + d * math.sin(a), .0095 + (.0 if i < 30 else .014 if d < .09 else .006)), crust, 2.6, 4, rot=(0, 0, a))
    e = bpy.data.objects.new('fork', None); e.location = (px + .215, py - .02, .002); e.rotation_euler.z = R(-7); bpy.context.scene.collection.objects.link(e); tube('handle', [(0, -.10, .002), (0, -.02, .004), (0, .035, .003)], .0033, M['steel'], e); box('neck', (.017, .032, .0022), (0, .050, .004), M['steel'], .001, 2, parent=e); [box('tine', (.0026, .042, .0020), ((k - 1.5) * .0046, .086, .0045), M['steel'], .0009, 2, parent=e) for k in range(4)]
    bx, by = .30, .385; lathe('bowl', [(0, .006), (.045, .006), (.082, .030), (.094, .052), (.0975, .0525), (.0985, .050), (.086, .026), (.050, 0), (0, 0)], (bx, by, 0), M['china'], 110); heap(M, skin, (bx, by, .008), .070, 26, 5, .034)
    for x, y, a in ((.395, .245, 20), (.425, .215, 140), (.365, .205, 260), (.815, .455, 70)): damson(skin, M['stem'], (x, y, .0168), .0165, 1.22, (R(88), 0, R(a)))
    for x, y, l, a, tl in ((.44, .262, .085, 200, -6), (.352, .248, .075, 95, 4), (.205, .305, .080, 230, -5), (.845, .43, .085, 15, 5), (.40, .43, .07, 40, -20)): leaf(M, (x, y, .007 if y < .4 else .05 if x < .5 else .007), l, a, tl, .35, rnd.choice(('leaf', 'leaf2x')))
    wineglass(M, .86, .20, 0, True); [setattr(q_, 'visible_shadow', False) for q_ in bpy.data.objects if q_.location.x > .855 and abs(q_.location.y - .20) < .001]; area((1.75, 1.25, 1.15), (.34, .34), 62, (1., .84, .66), look=(-1.25, -1.05, -1.1)); area((-.9, 1.3, 2.4), (1.8, 1.8), 30, (1., .92, .84), look=(.9, -1.2, -2.2)); world((1., .93, .85), .40)
    g = area((1.30, .57, 4.1), (.085, .15), .42, (1., .93, .84)); g.visible_glossy = True; g.visible_diffuse = False; g.visible_transmission = False; shot((0, 0, 4.2), (0, 0, 0), (0, 1, 0), W, wide, round(wide * H / W)); render(.55)
elif kind == 'gift':                                             # the card, on the bar
    M = start(); rnd = random.Random(3); skin = damson_skin(); M['leaf'], M['leaf2x'] = leaf_skin('la', '#33522F', '#4F6F3C'), leaf_skin('lb', '#2A4630', '#456540'); mesh('bar', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [(0, 1, 2, 3)], marble('close', '#1B3A2E', '#C2D2BC', 7.5)); W, H = .30, .215
    env, t, b = principled('envelope', hexa('#6B1D2E'), .75); q = noise(t, world_pos(t), 700, 2); bump(t, b, q.outputs['Fac'], .18, .0006); card, t, b = principled('card', hexa('#F3ECDD'), .82); q = noise(t, world_pos(t), 520, 3); bump(t, b, q.outputs['Fac'], .30, .0008)
    box('envelope', (.200, .138, .0022), (.010, -.010, .0012), env, .0006, 2, rot=(0, 0, R(-6))); box('card', (.190, .124, .0016), (0, 0, .0034), card, .0004, 2); ink, t, b = principled('ink', hexa('#6B1D2E'), .7); k = .124 * .74 / 484; ox, oy = .045 - 344 * k / 2 - 8 * k, .0 + 484 * k / 2 + 8 * k; P = lambda x, y: (ox + x * k, oy - y * k, .00425)
    def line(pts, r=.00042): tube('line', [P(*p) for p in pts], r, ink, kind='POLY')
    line([(62, 8), (352, 8), (352, 492), (8, 492), (8, 8), (20, 8)], .0006); line([(272, 112), (306, 112), (306, 388), (272, 388), (272, 112)]); line([(196, 492), (196, 404), (352, 404)])
    for n, (x, y, w, h, c) in plan().items():
        if c == 'lrtb': line([(x + w / 2 + w / 2 * math.cos(a), y + h / 2 + h / 2 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40)])
        elif n == 2: p, q_ = P(x, y), P(x + w, y + h); box('mine', (q_[0] - p[0], p[1] - q_[1], .0005), ((p[0] + q_[0]) / 2, (p[1] + q_[1]) / 2, .0043), ink)
        else: line([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)])
    for x, y, s, a in ((-.126, .078, .0165, 30), (-.108, .092, .0155, 130), (-.141, .055, .0150, 250)): damson(skin, M['stem'], (x, y, s * 1.02), s, 1.22, (R(86), 0, R(a)))
    for x, y, l, a in ((-.120, .066, .062, 205), (-.098, .078, .066, -20), (-.135, .088, .055, 100)): leaf(M, (x, y, .006), l, a, -5, .35, 'leaf')
    lathe('coupe', [(0, 0), (.032, 0), (.032, .002), (.005, .007), (.0036, .02), (.0036, .10), (.014, .108), (.044, .125), (.050, .150), (.0485, .150), (.0425, .127), (.012, .111), (0, .1105)], (.128, .085, 0), M['glass'], 64); lathe('drink', [(0, .112), (.013, .1125), (.0415, .1275), (.0455, .139), (0, .139)], (.128, .085, 0), M['wine'], 48)
    area((-.62, .72, .62), (.22, .22), 9, (1., .80, .58), look=(.7, -.8, -.7)); spot((.1, .3, 1.4), 7, (1., .82, .62), 50, 1., .10, look=(-.05, -.25, -1.4)); world((1., .86, .74), .22); shot((0, 0, 1.15), (0, 0, 0), (0, 1, 0), W, wide, round(wide * H / W)); render(.75)
