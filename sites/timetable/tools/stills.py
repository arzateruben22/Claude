"""Layover's other pictures. venv/bin/python stills.py <wall|counter|card|front> <w> [spp] [threads] [hour]"""
import sys, time; from scene import *
what, w = sys.argv[1], int(sys.argv[2]); spp = int(sys.argv[3]) if len(sys.argv) > 3 else 24; th = int(sys.argv[4]) if len(sys.argv) > 4 else 4; hour = float(sys.argv[5]) if len(sys.argv) > 5 else None
LF = 'franklin.ttf'

def teeth(name, n, pitch, thick, long, high, mat, parent, at=(0, 0, 0), taper=.5):
    """A row of teeth along x, pointing to -y."""
    v = []; f = []
    for i in range(n):
        x = (i - (n - 1) / 2) * pitch; a = thick / 2; b = a * taper; k = len(v)
        v += [(x - a, 0, 0), (x + a, 0, 0), (x + b, -long, 0), (x - b, -long, 0), (x - a, 0, high), (x + a, 0, high), (x + b, -long, high * .6), (x - b, -long, high * .6)]
        f += [(k, k + 3, k + 2, k + 1), (k + 4, k + 5, k + 6, k + 7), (k, k + 1, k + 5, k + 4), (k + 1, k + 2, k + 6, k + 5), (k + 2, k + 3, k + 7, k + 6), (k + 3, k, k + 4, k + 7)]
    return mesh(name, v, f, mat, parent=parent, loc=at)

def empty(name, loc, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); e.location = loc; e.rotation_euler = rot; bpy.context.scene.collection.objects.link(e); return e

def plate(name, pts, h, mat, parent, at=(0, 0, 0), rot=(0, 0, 0), bevel=.0006):
    """A flat outline with a thickness and a soft edge."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = h / 2; c.bevel_depth = bevel; c.bevel_resolution = 2; c.resolution_u = 16
    s = c.splines.new('BEZIER'); s.use_cyclic_u = True; s.bezier_points.add(len(pts) - 1)
    for p, q in zip(s.bezier_points, pts): p.co = (q[0], q[1], 0); p.handle_left_type = p.handle_right_type = 'VECTOR' if len(q) > 2 else 'AUTO'
    o = bpy.data.objects.new(name, c); o.location = at; o.rotation_euler = rot; link(o, mat, parent); return o

def clippers(M, loc, turn):
    e = empty('clippers', loc, (0, 0, R(turn))); red = M['shell']
    soft('body', (.05, .150, .037), (0, .012, .0205), red, 3.4, 44, parent=e); soft('under', (.046, .148, .02), (0, .012, .011), M['black'], 3.6, 36, parent=e)
    soft('neck', (.047, .05, .03), (0, -.058, .018), M['chrome'], 4.2, 32, parent=e)
    box('blade', (.049, .03, .0035), (0, -.086, .0135), M['steel'], .0006, 2, parent=e); teeth('t', 27, .00178, .0010, .0075, .003, M['steel'], e, (0, -.101, .012)); box('cutter', (.041, .024, .003), (0, -.083, .0172), M['steel'], .0006, 2, parent=e); teeth('t2', 21, .00195, .0011, .0055, .0024, M['steel'], e, (0, -.095, .0158))
    for x in (-.012, .012): lathe('screw', [(0, .003), (.0032, .003), (.0036, .0018), (.0036, 0)], (x, -.079, .0186), M['steel'], 20, parent=e)
    tube('lever', [(.027, -.052, .0195), (.03, -.03, .021), (.0305, .004, .021)], .0021, M['chrome'], parent=e); soft('tip', (.008, .016, .006), (.0305, .01, .021), M['black'], 3, 14, parent=e)
    box('switch', (.0075, .022, .01), (-.0262, -.012, .023), M['black'], .002, 3, parent=e)
    plate('badge', [(-.0135, -.0075), (.0135, -.0075), (.0135, .0075), (-.0135, .0075)], .0006, M['steel'], e, (0, .022, .0392), bevel=.0004); text('b', 'Layover', 'oldenglish.ttf', .0085, (0, .0197, .0399), M['black'], rot=(0, 0, 0)).parent = e
    lathe('boot', [(0, 0), (.0066, 0), (.006, .004), (.0068, .006), (.0056, .012), (.006, .015), (.0046, .026), (0, .026)], (0, .084, .02), M['black'], 24, parent=e, rot=(R(-90), 0, 0))
    return e

def cord(M, pts): tube('cord', pts, .0033, M['black'])

def shears(M, loc, turn, open_=11):
    e = empty('shears', loc, (0, 0, R(turn)))
    for k in (-1, 1):
        a = empty('half', (0, 0, .0035 + .0032 * (k > 0)), (0, 0, R(k * open_ / 2))); a.parent = e
        plate('b', [(-k * .0065, .004, 1), (-k * .0052, -.04), (-k * .0008, -.092, 1), (k * .0036, -.045), (k * .0068, .004, 1), (k * .0045, .02), (-k * .003, .02)], .0022, M['steel'], a)
        tube('arm', [(k * .002, .012, 0), (k * .0065, .034, 0), (k * .015, .058, 0)], .0031, M['steel'], parent=a)
        q = [(k * .0265 + .0125 * math.cos(t * math.pi / 8), .072 + .0165 * math.sin(t * math.pi / 8), 0) for t in range(16)]; tube('ring', q, .0029, M['steel'], parent=a, cyclic=True)
        if k > 0: tube('rest', [(k * .0335, .0865, 0), (k * .041, .1, .001), (k * .0395, .114, .002)], .0021, M['steel'], parent=a)
    lathe('pin', [(0, .0032), (.0036, .0032), (.0044, .0018), (.0044, 0)], (0, 0, .0078), M['brass'], 28, parent=e); return e

def comb(M, loc, turn, tilt=0):
    e = empty('comb', loc, (R(tilt), 0, R(turn))); soft('spine', (.182, .0125, .0044), (0, 0, .0026), M['bakelite'], 5, 26, parent=e)
    teeth('c1', 26, .0033, .0021, .0235, .0036, M['bakelite'], e, (-.045, -.004, .0008), .42); teeth('c2', 46, .00188, .0011, .0235, .0036, M['bakelite'], e, (.0446, -.004, .0008), .42)
    for x in (-.0885, .0885): box('end', (.0036, .027, .004), (x, -.0155, .0026), M['bakelite'], .001, 2, parent=e)
    return e

def brush(M, loc, turn, rnd):
    e = empty('brush', loc, (R(90), 0, R(turn)))
    lathe('handle', [(0, 0), (.011, .002), (.0145, .012), (.0125, .03), (.0085, .045), (.0095, .058), (.0175, .074), (.0185, .088), (0, .088)], (0, 0, 0), M['turned'], 48, parent=e); lathe('band', [(.0186, .083), (.0194, .084), (.0194, .0925), (.0186, .0935)], (0, 0, 0), M['brass'], 48, parent=e)
    v = []; f = []
    for i in range(2600):
        q = math.sqrt(rnd.random()); a = rnd.uniform(0, 6.283); r0 = .0172 * q; sp = 1 + .75 * q; L = .062 - .012 * q * q + rnd.uniform(-.003, .003); x, y = r0 * math.cos(a), r0 * math.sin(a); X, Y = x * sp + rnd.gauss(0, .0012), y * sp + rnd.gauss(0, .0012); k = len(v); t = .00022; ca, sa = math.cos(a + 1.57) * t, math.sin(a + 1.57) * t
        v += [(x - ca, y - sa, .09), (x + ca, y + sa, .09), ((x + X) / 2 * 1.04 + ca, (y + Y) / 2 * 1.04 + sa, .09 + L * .55), ((x + X) / 2 * 1.04 - ca, (y + Y) / 2 * 1.04 - sa, .09 + L * .55), (X, Y, .09 + L)]; f += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 4)]
    mesh('hair', v, f, M['bristle'], parent=e); return e

def jar(M, loc):
    x, y, z = loc
    lathe('jar', [(0, 0), (.04, 0), (.0445, .004), (.0445, .165), (.0455, .17), (.0415, .17), (.0405, .165), (.0405, .01), (.036, .007), (0, .007)], loc, M['clear'], 72); lathe('blue', [(0, .008), (.036, .008), (.0402, .012), (.0402, .118), (0, .118)], loc, M['liquid'], 64)
    for k, (dx, t, tn) in enumerate([(-.014, 5, 20), (.004, -4, -30), (.017, -8, 70)]):
        e = empty('cc', (x + dx, y + .004 * k, z + .1), (0, R(t), R(tn))); box('cs', (.0125, .004, .18), (0, 0, 0), M['bakelite'], .001, 2, parent=e); teeth('ct', 60, .0026, .0014, .019, .003, M['bakelite'], e, (.0, .0, 0), .5).rotation_euler = (0, R(90), R(90))

def towel(M, loc, turn, n=2):
    """Folded in thirds: each towel is three thin layers that meet in a round fold at the front."""
    e = empty('towel', loc, (0, 0, R(turn))); z = 0
    for k in range(n):
        for j in range(3):
            o = soft('fold', (.2 - .003 * j - .004 * k, .125 - .004 * j, .0105), (.0012 * (j % 2) - .002 * k, .001 * j, z + .0052), M['terry'], 7, 70, parent=e); z += .0088
        z += .001
    return e

def card(M, loc, turn, punched=2):
    e = empty('card', loc, (0, 0, R(turn))); W, H = .095, .058
    paper = M['stock']; outer = [(-W / 2, -H / 2, 1), (W / 2, -H / 2, 1), (W / 2, H / 2, 1), (-W / 2, H / 2, 1)]
    c = bpy.data.curves.new('card', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = .00032; c.resolution_u = 24
    def loop(pts, kind):
        s = c.splines.new('BEZIER'); s.use_cyclic_u = True; s.bezier_points.add(len(pts) - 1)
        for p, q in zip(s.bezier_points, pts): p.co = (q[0], q[1], 0); p.handle_left_type = p.handle_right_type = kind
    loop(outer, 'VECTOR'); xs = [-.032 + i * .016 for i in range(5)]; r = .0052; y = -.0135
    for i in range(punched): loop([(xs[i] + r * math.cos(t * math.pi / 2), y + r * math.sin(t * math.pi / 2)) for t in range(4)], 'AUTO')
    o = bpy.data.objects.new('card', c); o.location = (0, 0, .0009); link(o, paper, e)
    text('n', 'Layover', 'oldenglish.ttf', .0265, (0, .0045, .00126), M['print'], rot=(0, 0, 0)).parent = e
    for i in range(punched, 5): tube('o', [(xs[i] + r * math.cos(t * math.pi / 8), y + r * math.sin(t * math.pi / 8), .00126) for t in range(16)], .00022, M['print'], parent=e, cyclic=True)
    text('n3', '118 Sample Street, Fullerton', LF, .0034, (0, -.0245, .00126), M['print'], rot=(0, 0, 0)).parent = e
    return e

def more(M):
    M['shell'] = principled('shell', hexa('#7A1F17'), .22, Coat_Weight=.8)[0]; M['steel'] = principled('steel', (.72, .73, .75, 1), .17, 1.0)[0]; M['bakelite'] = principled('bakelite', (.018, .013, .011, 1), .2, Coat_Weight=.4)[0]
    M['turned'] = principled('turned', hexa('#2A1510'), .16, Coat_Weight=.9)[0]; M['bristle'] = principled('bristle', hexa('#E9DFCB'), .6)[0]; M['liquid'] = principled('liquid', (.03, .22, .72, 1), .02, Transmission_Weight=.9, IOR=1.33)[0]
    m, t, b = principled('terry', hexa('#EFEBDF'), .98); n1 = noise(t, world_pos(t), 900, 2); n2 = noise(t, world_pos(t), 60, 3); bump(t, b, n1.outputs['Fac'], .9, .0022); M['terry'] = m
    m, t, b = principled('stock', hexa('#E8DDBF'), .85); bump(t, b, noise(t, world_pos(t), 1400, 3).outputs['Fac'], .35, .0004); M['stock'] = m; M['print'] = principled('print', hexa('#123B32'), .6)[0]

def grain(M):
    """Oiled walnut for a close view: long fibres, pores, a little wear."""
    m, t, b = principled('grain', (.3, .15, .07, 1), .42, Coat_Weight=.25, Coat_Roughness=.25); g = node(t, 'ShaderNodeMapping'); t.links.new(world_pos(t), g.inputs[0]); g.inputs['Scale'].default_value = (1, 13, 13)
    n1 = noise(t, g.outputs[0], 3.2, 6, .62); n1.inputs['Distortion'].default_value = .7; h = node(t, 'ShaderNodeMapping'); t.links.new(world_pos(t), h.inputs[0]); h.inputs['Scale'].default_value = (1, 46, 46); n2 = noise(t, h.outputs[0], 11, 4, .7)
    c1 = ramp(t, n1.outputs['Fac'], [(.3, hexa('#2E1B12')), (.47, hexa('#55361F')), (.6, hexa('#6B472B')), (.74, hexa('#3B2417'))]).outputs[0]; c2 = ramp(t, n2.outputs['Fac'], [(.36, (.32, .32, .32, 1)), (.5, (1, 1, 1, 1))]).outputs[0]
    t.links.new(mix(t, 1.0, c1, c2, 'MULTIPLY'), b.inputs['Base Color']); bump(t, b, n2.outputs['Fac'], .25, .0006); M['grain'] = m

def hands(h):
    """The clock on the wall, for a picture that has no page to draw them."""
    for name, turn, ln, wd in (('hh', h / 12 * 360, .125, .013), ('mm', (h % 1) * 360, .2, .009)):
        a = R(turn); box(name, (wd, .003, ln), (math.sin(a) * ln * .42, ROOM_Y - .058, 1.76 + math.cos(a) * ln * .42), bpy.data.materials['black'], rot=(0, a, 0))
    lathe('hub', [(0, .062), (.011, .062), (.011, .05)], (0, ROOM_Y, 1.76), bpy.data.materials['black'], 24, rot=(R(90), 0, 0))

def street(M):
    """The front as the street sees it."""
    X = ROOM_X; x0, x1, z0, z1, zt = -2.3, 2.05, .5, 2.52, 3.2; dx0, dx1 = 2.42, 3.4; F = -.1
    green = principled('joinery', hexa('#123B31'), .38, Coat_Weight=.3)[0]; dark = m_tile('ftile', hexa('#0F3A31'), hexa('#14493C'), hexa('#0A1E19'), .15); gold = principled('gold', hexa('#C99A3F'), .35, .75)[0]
    m, t, b = principled('brick', (.4, .2, .14, 1), .9); br = node(t, 'ShaderNodeTexBrick'); mp = node(t, 'ShaderNodeCombineXYZ'); sp = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(world_pos(t), sp.inputs[0]); t.links.new(sp.outputs[0], mp.inputs[0]); t.links.new(sp.outputs[2], mp.inputs[1]); t.links.new(mp.outputs[0], br.inputs['Vector'])
    for k, v in (('Scale', 1.0), ('Brick Width', .215), ('Row Height', .072), ('Mortar Size', .006), ('Mortar Smooth', .2), ('Bias', -.1)): br.inputs[k].default_value = v
    br.inputs['Color1'].default_value = hexa('#8A4A34'); br.inputs['Color2'].default_value = hexa('#6E3527'); br.inputs['Mortar'].default_value = hexa('#B7A590'); n = noise(t, world_pos(t), 2.2, 4)
    t.links.new(mix(t, .45, br.outputs['Color'], ramp(t, n.outputs['Fac'], [(.3, (.45, .42, .4, 1)), (.7, (1, 1, 1, 1))]).outputs[0], 'MULTIPLY'), b.inputs['Base Color']); bump(t, b, br.outputs['Fac'], -.6, .008); brick = m
    def c(size, loc, m, r=.006): return box('clad', size, loc, m, r, 2)
    c((x1 - x0 + .1, .05, z0), ((x0 + x1) / 2, F - .02, z0 / 2), dark, .002); c((x1 - x0 + .22, .12, .06), ((x0 + x1) / 2, F - .05, z0 + .02), green)
    for a, z in ((-X - .12, x0 - .06), (x1 + .06, dx0 - .04), (dx1 + .04, X + .12)):
        w_ = z - a; c((w_, .06, 3.3), ((a + z) / 2, F - .025, 1.65), green)
        if w_ > .3: c((w_ - .22, .02, 2.2), ((a + z) / 2, F - .062, 1.75), green, .01); c((w_ - .3, .02, 2.1), ((a + z) / 2, F - .066, 1.75), green, .01)
    c((2 * X + .24, .12, .5), (0, F - .05, 3.5), green); c((2 * X + .42, .24, .09), (0, F - .1, 3.79), green, .02); c((2 * X + .3, .16, .05), (0, F - .07, 3.24), green, .01)
    text('fas', 'BARBERS', 'franklin.ttf', .24, (0, F - .118, 3.5), gold, .006, spacing=1.35); text('no', '118', 'franklin.ttf', .15, ((dx0 + dx1) / 2, F - .012, 2.86), gold, .002)
    c((40, .3, 6), (0, .06, 6.84), brick, 0)
    for s_ in (-1, 1):
        c((12, .3, 3.84), (s_ * (X + .12 + 6), .06, 1.92), brick, 0); c((.34, .2, 3.84), (s_ * (X + .3), F - .06, 1.92), M['stucco'], .02)
    # the neighbours: a shutter that is down, a window with its light off
    for k in range(26): c((3.0, .05, .1), (-X - 2.5, F - .04, .1 + k * .104), M['walk'], .02)
    c((3.2, .12, .22), (-X - 2.5, F - .06, 2.86), M['black']); c((2.4, .05, 1.9), (X + 2.6, F - .08, 1.75), M['black'], .01); c((2.24, .02, 1.74), (X + 2.6, F - .1, 1.75), principled('pane2', (.015, .02, .03, 1), .06)[0], 0)
    # door: handle, letter plate. The pole turns beside it
    tube('handle', [(dx0 + .13, F - .02, .92), (dx0 + .13, F - .07, .95), (dx0 + .13, F - .07, 1.27), (dx0 + .13, F - .02, 1.3)], .012, M['brass'])
    px, pz = (x1 + dx0) / 2, 1.95; m, t, b = principled('stripes', (1, 1, 1, 1), .25, Coat_Weight=1.0); tc = node(t, 'ShaderNodeTexCoord'); sp = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Object'], sp.inputs[0]); at = node(t, 'ShaderNodeMath', operation='ARCTAN2'); t.links.new(sp.outputs[1], at.inputs[0]); t.links.new(sp.outputs[0], at.inputs[1])
    q = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(at.outputs[0], q.inputs[0]); q.inputs[1].default_value = 1 / 6.2832; z_ = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(sp.outputs[2], z_.inputs[0]); z_.inputs[1].default_value = 3.6; t.links.new(z_.outputs[0], q.inputs[2]); fr = node(t, 'ShaderNodeMath', operation='FRACT'); t.links.new(q.outputs[0], fr.inputs[0])
    r_ = node(t, 'ShaderNodeValToRGB'); r_.color_ramp.interpolation = 'CONSTANT'; e_ = r_.color_ramp.elements; e_[0].position = 0; e_[0].color = hexa('#F2EEE2'); e_[1].position = .28; e_[1].color = hexa('#A3271C')
    for p_, c_ in ((.5, '#F2EEE2'), (.78, '#1F4E86')): x_ = e_.new(p_); x_.color = hexa(c_)
    t.links.new(fr.outputs[0], r_.inputs[0]); t.links.new(r_.outputs[0], b.inputs['Base Color']); t.links.new(r_.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .55
    lathe('pole', [(.062, -.36), (.062, .36)], (px, F - .17, pz), m, 48)
    for k in (-1, 1): lathe('cap', [(0, 0), (.075, 0), (.08, .02), (.08, .05), (.06, .08), (.045, .11), (0, .13)], (px, F - .17, pz + k * .36), M['chrome'], 40, rot=(0 if k > 0 else R(180), 0, 0)); tube('pa', [(px, F - .02, pz + k * .4), (px, F - .17, pz + k * .4)], .016, M['chrome'], kind='POLY')
    # pavement and road, still damp
    m, t, b = principled('damp', (.05, .05, .055, 1), .5); n = noise(t, world_pos(t), .8, 5, .6); r1 = ramp(t, n.outputs['Fac'], [(.38, (.07, .07, .07, 1)), (.62, (.5, .5, .5, 1))]); t.links.new(r1.outputs[0], b.inputs['Roughness']); bump(t, b, noise(t, world_pos(t), 240, 2).outputs['Fac'], .25, .003)
    m2, t, b = principled('slab', (.2, .19, .175, 1), .7); n = noise(t, world_pos(t), 1.3, 5, .6); t.links.new(ramp(t, n.outputs['Fac'], [(.35, (.22, .22, .22, 1)), (.65, (.8, .8, .8, 1))]).outputs[0], b.inputs['Roughness'])
    for o in list(bpy.data.objects):
        if o.name.startswith(('walk', 'road')): bpy.data.objects.remove(o)
    for i in range(-9, 10): box('slab', (1.44, 2.6, .14), (i * 1.45, -1.42, -.08), m2, .008, 2)
    box('curb', (40, .16, .16), (0, -2.82, -.09), M['stucco'], .02, 3); mesh('road', [(-30, -12, -.15), (30, -12, -.15), (30, -2.9, -.15), (-30, -2.9, -.15)], [(0, 1, 2, 3)], m)

def bench(M, rnd):
    """The counter on its own, seen from close by, with the sun through the window bars."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    grain(M); box('top', (2.4, .9, .045), (0, .12, -.0225), M['grain'], .006, 3); mesh('wall', [(-2, .56, -.1), (2, .56, -.1), (2, .56, 1.6), (-2, .56, 1.6)], [(0, 1, 2, 3)], M['tile'])
    for x in (-.62, .1, .78): box('bar', (.05, .05, 3), (x - 2.0, -2.6, 1.6), M['black'])
    S = bpy.data.lights.new('sun', 'SUN'); S.energy = 6.2; S.angle = R(.55); S.color = (1, .87, .68); o = bpy.data.objects.new('sun', S); o.rotation_euler = (R(57), 0, R(-37)); bpy.context.scene.collection.objects.link(o)
    sky((.62, .66, .70), (.34, .46, .62))

M = build('sea', 'oldenglish.ttf', 1.42); rnd = random.Random(4); s = bpy.context.scene; t = time.time()
if what == 'wall':
    d = light(hour or 9.3); shot(w); hands(hour or 9.3); s.render.resolution_y = round(w * .44); c = s.camera; c.location = (0, -30, 1.42); c.rotation_euler = (R(90), 0, 0); c.data.shift_y = 0; c.data.angle_x = 2 * math.atan(3.4 / 36.2); c.data.clip_start = 30.15; s.view_settings.exposure = d['ev'] + .3
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 2.2
elif what in ('counter', 'card'):
    more(M); bench(M, rnd)
    if what == 'counter':
        clippers(M, (.02, -.02, 0), 28); cord(M, [(-.021, .058, .02), (-.05, .13, .007), (-.105, .165, .004), (-.15, .1, .004), (-.195, .085, .004), (-.27, .16, .004), (-.5, .2, .004)])
        shears(M, (.118, -.055, 0), 203, 16); comb(M, (-.045, -.165, 0), 7); jar(M, (.122, .13, 0)); brush(M, (-.155, -.02, .0195), 24, rnd)
        cam = camera((-.02, -.44, .47), (.006, -.002, .026), 40, w, round(w * 1.2)); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = .60; cam.data.dof.aperture_fstop = 5.6
    else:
        card(M, (0, 0, 0), -9); shears(M, (.112, .03, 0), 236, 9); comb(M, (-.085, .075, 0), 32)
        cam = camera((.0, -.2, .235), (.008, .004, 0), 40, w, round(w / 1.5)); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = .305; cam.data.dof.aperture_fstop = 9
    s.view_settings.exposure = .1
else:
    hour = hour or 17.3; no_lights(); street(M); hands(hour); sky((.42, .34, .34), (.10, .17, .33)); globes(2.6); s.view_settings.exposure = .55
    for o in bpy.data.objects:
        if o.name.split('.')[0] in ('front', 'sign'): o.visible_camera = True
    # the lamp over the street, warm, from the left; and the light the room throws out
    L = bpy.data.lights.new('street', 'AREA'); L.energy = 300; L.size = .5; L.color = (1, .72, .44); q = bpy.data.objects.new('street', L); q.location = (-5.2, -4.2, 6.2); q.rotation_euler = (R(38), 0, R(-52)); bpy.context.scene.collection.objects.link(q)
    A = bpy.data.lights.new('room', 'AREA'); A.shape = 'RECTANGLE'; A.size = 6; A.size_y = 2.6; A.energy = 190; A.color = (1, .78, .5); q = bpy.data.objects.new('room', A); q.location = (0, 2.6, 3.3); bpy.context.scene.collection.objects.link(q); q.visible_camera = False
    cam = camera((.05, -26, 1.75), (.05, 0, 1.75), 2 * math.degrees(math.atan(5.6 / 26)), w, round(w * .45)); cam.data.clip_start = 13.5
cycles(spp, 7); s.render.threads_mode = 'FIXED'; s.render.threads = th; s.render.image_settings.file_format = 'PNG'; s.render.filepath = os.path.join(HERE, 'out', 'still-%s-%d.png' % (what, w)); bpy.ops.render.render(write_still=True); print('DONE', what, '%.1fs' % (time.time() - t), flush=True)
