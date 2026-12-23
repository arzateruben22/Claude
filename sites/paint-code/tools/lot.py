"""Halide: the lot off Tolliver Avenue as an architect's model on the page. Doors 1 to 8 on the left, door 9 at the back, and the visitor's car in front of it.
   python lot.py <white|black> <open|closed> <out.exr> <pixels wide> <samples> [threads]
   white and black: the car in white and in black paint, for finish.py lot. Measures in metres, x to the right, y away from the street, z up. The car is Skylark's."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(1, os.path.join(HERE, '..', '..', 'lane-board', 'tools'))
from trade import *
import car as cars
import importlib.util as iu; at_kit = iu.spec_from_file_location('kit', os.path.join(HERE, '..', '..', 'route', 'tools', 'kit.py')); kit = iu.module_from_spec(at_kit); at_kit.loader.exec_module(kit)
FONTS = os.path.join(os.path.dirname(os.path.abspath(sys.modules['trade'].__file__)), '..', 'fonts')
UNIT, N = 4.3, 8; Y0 = 3.2; Y1 = Y0 + UNIT * N; BACK = Y1 + 3.4; H, H9 = 4.3, 5.2; SHAPE = 1.32
def slab(name, x0, x1, y0, y1, z0, z1, m, r=.03): o = mesh(name, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); (r and (lambda b: (setattr(b, 'width', r), setattr(b, 'segments', 3)))(o.modifiers.new('b', 'BEVEL'))); return o
FONT = None
def words(s, size, m, loc, rot, deep=.02, weight=800):
    global FONT
    if FONT is None:
        import tempfile; from fontTools.ttLib import TTFont; from fontTools.varLib.instancer import instantiateVariableFont
        f = TTFont(os.path.join(FONTS, 'schibsted-grotesk.woff2')); f = instantiateVariableFont(f, {'wght': weight}); f.flavor = None; p = os.path.join(tempfile.mkdtemp(), 'f.ttf'); f.save(p); FONT = bpy.data.fonts.load(p)
    c = bpy.data.curves.new(s, 'FONT'); c.body = s; c.font = FONT; c.size = size; c.extrude = deep; c.align_x = 'CENTER'; c.align_y = 'CENTER'; o = bpy.data.objects.new(s, c); bpy.context.scene.collection.objects.link(o); o.data.materials.append(m); o.location = loc; o.rotation_euler = [R(q) for q in rot]; return o
def slats(name, a, b, z0, z1, m, n=17, d=.035):
    """A roll-up door between two points of the ground, with its slats."""
    a, b = np.array(a, float), np.array(b, float); z = np.linspace(z0, z1, n * 8 + 1); t = b - a; out = np.array([t[1], -t[0]]) / np.linalg.norm(t); w = d * np.abs(np.sin(np.linspace(0, n * math.pi, len(z)))) ** .6; X = np.stack([a[0] + out[0] * w, b[0] + out[0] * w], 1); Y = np.stack([a[1] + out[1] * w, b[1] + out[1] * w], 1); return grid(name, X, Y, np.repeat(z[:, None], 2, 1), m)

def build(white, open_):
    wall, t, b = principled('wall', hexa('#ECEBE6'), .85, Specular_IOR_Level=.25); n = noise(t, world_pos(t), 9, 6, .7); t.links.new(mix(t, n.outputs['Fac'], hexa('#E3E2DC'), hexa('#F2F1EC')), b.inputs['Base Color']); n = noise(t, world_pos(t), 60, 3, .6); bump(t, b, n.outputs['Fac'], .25, .02)
    skirt = principled('skirt', hexa('#8D908F'), .8)[0]; roof, t, b = principled('roof', hexa('#CFCFCA'), .95, Specular_IOR_Level=.1); n = noise(t, world_pos(t), 40, 4, .7); t.links.new(mix(t, n.outputs['Fac'], hexa('#BDBDB8'), hexa('#DBDBD6')), b.inputs['Base Color'])
    steel = principled('steel', hexa('#C4C7C8'), .42, .55)[0]; ink = principled('ink', hexa('#141516'), .6)[0]; dark = principled('dark', hexa('#2A2C2E'), .6)[0]; line = principled('line', hexa('#FBFBF8'), .7, Specular_IOR_Level=.1)[0]; sky = principled('skylight', hexa('#9FB0B8'), .08, .0, Specular_IOR_Level=.7)[0]; tape = principled('tape', hexa('#D9C48F'), .75)[0]; warm = principled('warm', (0, 0, 0, 1), 1., Emission_Color=(1, .93, .80, 1), Emission_Strength=11.)[0]
    X = -5.2; XB = -14.2
    # doors 1 to 8
    slab('left', XB, X, Y0, Y1, 0, H - .4, wall); slab('leftroof', XB + .28, X - .28, Y0 + .28, Y1 - .28, H - .5, H - .36, roof, 0); r = np.random.default_rng(6)
    rim = lambda n, x0, x1, y0, y1, z0, z1, k=.28: mesh(n, [(*q, z) for z in (z0, z1) for q in ((x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0 + k, y0 + k), (x1 - k, y0 + k), (x1 - k, y1 - k), (x0 + k, y1 - k))], [f for i in range(4) for j in [(i + 1) % 4] for f in ((i, j, j + 8, i + 8), (j + 4, i + 4, i + 12, j + 12), (i + 8, j + 8, j + 12, i + 12))], wall)
    rim('parapet', XB, X, Y0, Y1, H - .4, H + .22)
    slab('skirt', X - .1, X + .035, Y0, Y1, 0, .55, skirt, .01)
    for i in range(N):
        y = Y0 + UNIT * (i + .5); slab('frame', X - .2, X + .07, y - 1.72, y + 1.72, 0, 3.36, dark, .02); slats('door', (X + .075, y - 1.6), (X + .075, y + 1.6), .02, 3.26, steel); words(str(i + 1), 2.55, ink, (X + .125, y, 1.72), (90, 0, 90), .012); slab('lampbox', X, X + .34, y - .24, y + .24, 3.72, 3.84, dark, .02)
        if i: slab('seam', X - .05, X + .012, y - UNIT / 2 - .02, y - UNIT / 2 + .02, .55, H + .2, skirt, 0); slab('party', XB + .28, X - .28, y - UNIT / 2 - .09, y - UNIT / 2 + .09, H - .4, H - .12, wall, .02)
        sx = -9.6 + r.uniform(-.7, .7); slab('curb', sx - .75, sx + .75, y - .6, y + .6, H - .4, H - .1, wall, .02); slab('skylight', sx - .66, sx + .66, y - .51, y + .51, H - .12, H - .02, sky, .03)
        if i in (0, 2, 3, 5, 7): ax = -12.4 + r.uniform(-.4, .5); slab('unit', ax - .55, ax + .55, y - .5, y + .5, H - .4, H + .42, steel, .04); slab('fan', ax - .34, ax + .34, y - .34, y + .34, H + .42, H + .45, dark, .1)
    # door 9: the studio
    a, b_ = -5.2, 9.2; y = BACK; D0, D1 = -.9, 4.5; back = y + 9
    for q in ((a, D0, y, y + .3, 0, H9 - .4), (D1, b_, y, y + .3, 0, H9 - .4), (D0, D1, y, y + .3, 3.75, H9 - .4), (a, a + .3, y + .3, back - .3, 0, H9 - .4), (b_ - .3, b_, y + .3, back - .3, 0, H9 - .4), (a, b_, back - .3, back, 0, H9 - .4)): slab('nine', *q, wall, 0)
    slab('nineroof', a + .28, b_ - .28, y + .28, back - .28, H9 - .52, H9 - .36, roof, 0); rim('parapet9', a, b_, y, back, H9 - .4, H9 + .22)
    for x0, x1 in ((a, D0 - .1), (D1 + .1, b_)): slab('skirt9', x0, x1, y - .035, y + .1, 0, .55, skirt, .01)
    slab('frame9l', D0 - .14, D0 + .02, y - .07, y + .3, 0, 3.86, dark, .02); slab('frame9r', D1 - .02, D1 + .14, y - .07, y + .3, 0, 3.86, dark, .02); slab('frame9t', D0 - .14, D1 + .14, y - .07, y + .3, 3.7, 3.92, dark, .02)
    for sx in (-2.6, 2.2, 6.4): slab('curb9', sx - 1., sx + 1., y + 4.6, y + 6.2, H9 - .4, H9 - .08, wall, .02); slab('skylight9', sx - .9, sx + .9, y + 4.7, y + 6.1, H9 - .1, H9 - .01, sky, .03)
    slab('unit9', 6.2, 7.6, y + 1.5, y + 2.7, H9 - .4, H9 + .55, steel, .04); words('9', 3.7, ink, (6.8, y - .02, 2.45), (90, 0, 0), .02); words('Halide', 1.25, ink, (1.8, y - .02, 4.62), (90, 0, 0), .02)
    if open_:
        epoxy, t, bb = principled('epoxy', hexa('#8B8D8C'), .05, Specular_IOR_Level=.75); slab('floor9', a + .3, b_ - .3, y - .02, back - .3, .004, .02, epoxy, 0); inner = principled('inner', hexa('#F4F4F1'), .8)[0]; slab('lining', a + .3, b_ - .3, back - .36, back - .3, 0, H9 - .55, inner, 0)
        e = .95; c = 0
        for i in range(-3, 6):
            for j in range(0, 5):
                cx, cy = 1.8 + i * e * 1.5, y + 1.2 + j * e * math.sqrt(3) + (i % 2) * e * math.sqrt(3) / 2; P = [Vector((cx + e * math.cos(R(60 * k)), cy + e * math.sin(R(60 * k)), 4.35)) for k in range(6)]
                for k in range(3):
                    p, q = P[k], P[k + 1]
                    if min(p.y, q.y) < y + .5 or max(p.y, q.y) > back - .5 or min(p.x, q.x) < a + .5 or max(p.x, q.x) > b_ - .5: continue
                    bar = mesh('bar', [(-.5, -.04, 0), (.5, -.04, 0), (.5, .04, 0), (-.5, .04, 0)], [(3, 2, 1, 0)], warm); d = q - p; bar.scale = (d.length * .93, 1, 1); bar.rotation_euler = (0, 0, math.atan2(d.y, d.x)); bar.location = (p + q) / 2; c += 1
        slats('rolled', (D0, y + .06), (D1, y + .06), 3.45, 3.75, steel, 2); lamp((1.8, y + 3.2, 4.3), (9, 5), 110, (1.8, y - 1, 0), (1, .93, .80))
    else: slats('door9', (D0, y + .05), (D1, y + .05), .02, 3.75, steel, 19)
    # what is painted on the ground, the kerb, and the wall on the right
    paintline = lambda x0, x1, y0, y1: slab('line', x0, x1, y0, y1, .002, .012, line, 0); S0, S1 = -.2, 3.8
    for x in (S0, S1): paintline(x - .07, x + .07, y - 7.4, y - 1.0)
    kerb = principled('kerb', hexa('#DEDED9'), .8)[0]; slab('kerb1', XB - 14, X - .2, .5, Y0 - .02, 0, .16, kerb, .05); slab('kerb2', 5.4, 34, .5, Y0 - .02, 0, .16, kerb, .05); slab('east', 9.0, 9.24, 3.2, BACK, 0, 1.5, wall, .03)
    words('Tolliver Avenue', 1.95, line, (-3.3, -1.75, .006), (0, 0, 0), .004)
    # two palms, cut out of the same white board as the rest
    leaf = principled('leaf', hexa('#DDDED8'), .8, Specular_IOR_Level=.2)[0]
    for x, y_, h_, s_ in ((15.6, 5.2, 9.0, 3), (15.2, 15.8, 7.8, 5)):
        r = np.random.default_rng(s_)
        for i in range(15): o = mesh('frond', *kit.fan(s_ * 31 + i, 2.1 * r.uniform(.86, 1.08)), leaf); o.location = (x, y_, h_); o.rotation_euler = (0, r.uniform(-.25, .30), i * 2.39996 + r.normal(0, .1))
        kit.bar((x, y_, 0), (x, y_, h_ + .1), .21, leaf, 10)
    way = [(2.6, .9), (2.6, 6), (2.55, 14), (2.3, 22), (1.95, BACK - 9.6)]; p = np.array(way, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); at_ = 0.
    while at_ < s[-1] - .9:
        q = np.array([[np.interp(k, s, p[:, 0]), np.interp(k, s, p[:, 1])] for k in (at_, at_ + 1.15)]); d = (q[1] - q[0]) / np.linalg.norm(q[1] - q[0]); o = np.array([-d[1], d[0]]) * .13; mesh('dash', [(*(q[0] - o), .008), (*(q[0] + o), .008), (*(q[1] + o), .008), (*(q[1] - o), .008)], [(3, 2, 1, 0)], ink); at_ += 2.0
    q = p[-1]; mesh('tip', [(q[0] - .62, q[1] - .1, .008), (q[0] + .62, q[1] - .1, .008), (q[0], q[1] + 1.05, .008)], [(0, 1, 2)], ink)
    before = set(bpy.data.objects); cars.car('sedan', (1, 1, 1) if white else (0, 0, 0), metal=0., seats=(.05, .045, .042)); mine = [o for o in bpy.data.objects if o not in before]; e = bpy.data.objects.new('car', None); bpy.context.scene.collection.objects.link(e)
    for o in mine:
        if o.parent is None: o.parent = e
    e.rotation_euler = (0, 0, R(90)); e.location = (1.8, BACK - 4.2, 0)

if __name__ == '__main__':
    kind, door, out, wide, spp = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    build(kind == 'white', door == 'open'); g = mesh('ground', [(-90, -80, 0), (90, -80, 0), (90, 120, 0), (-90, 120, 0)], [(0, 1, 2, 3)], principled('ground', hexa('#C9CAC6'), .9)[0]); g.is_shadow_catcher = True; g.visible_glossy = False
    az, el, far = R(33), R(36), 105.; aim = Vector((-.6, 21.4, .6)); eye = aim + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * far; view(tuple(eye), tuple(aim), 2 * math.degrees(math.atan(24.3 / far)), wide, round(wide / SHAPE))
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 2.3; l.angle = R(1.6); l.color = (1, .955, .88); o = bpy.data.objects.new('sun', l); sc.collection.objects.link(o); o.rotation_euler = Vector((-.62, -.50, .66)).to_track_quat('Z', 'Y').to_euler()
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (.80, .86, .95, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = .62
    cycles(spp, 8); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[6]) if len(sys.argv) > 6 else 4; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    if out.endswith('.exr'): sc.render.image_settings.color_depth = '16'
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
