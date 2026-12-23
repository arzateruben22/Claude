"""Pinquito: the red front of the pit, and the steel numbers that stand behind it. Same light and camera as pit.py.
   python front.py front <out.exr> <samples> <threads>                 a strip that repeats from side to side
   python front.py digit <0 to 9 ...> <out folder> <samples> <threads>  one number each, cut from inch-thick plate. <digit>.png and <digit>-shade.exr"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shoot import *
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts', 'dela-gothic-one.woff2')
# ---------------------------------------------------------------- the front
TILE, TILE_W, FACE, LIP = 1060., 1200, 640., 46.; TILE_S = TILE_W / TILE; GROUND = 40.; TILE_H = round((LIP * math.sin(R(TILT)) + FACE * math.cos(R(TILT)) + GROUND) * TILE_S)
def around(t, period=TILE, long=1.):
    """Coordinates that close on themselves after one tile, for noise that has to repeat. long: drawn out along the pit, as steel is when it is rolled."""
    s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(world_pos(t), s.inputs[0]); k = 2 * math.pi / (period * MM); r = period * MM / 2 / math.pi / long; c = node(t, 'ShaderNodeCombineXYZ')
    a = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(s.outputs[0], a.inputs[0]); a.inputs[1].default_value = k
    for op, i in (('COSINE', 0), ('SINE', 1)): q = node(t, 'ShaderNodeMath', operation=op); t.links.new(a.outputs[0], q.inputs[0]); m = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(q.outputs[0], m.inputs[0]); m.inputs[1].default_value = r; t.links.new(m.outputs[0], c.inputs[i])
    t.links.new(math_(t, 'MULTIPLY_ADD', s.outputs[1], 1.3, s.outputs[2]), c.inputs[2]); return c.outputs[0], s
def math_(t, op, a, b_=0., c=0.):
    n = node(t, 'ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b_, c)):
        if i < len(n.inputs): (n.inputs.__getitem__(i).__setattr__('default_value', v) if isinstance(v, (int, float)) else t.links.new(v, n.inputs[i]))
    return n.outputs[0]
def enamel():
    m, t, b = principled('enamel', hexa('#A3160F'), .34, Specular_IOR_Level=.42, Coat_Weight=.35, Coat_Roughness=.12); p, s = around(t); big, mid, fine = noise(t, p, 5.5, 4, .6), noise(t, p, 19, 5, .65), noise(t, p, 170, 4, .7)
    z = s.outputs[2]; top = node(t, 'ShaderNodeMapRange'); top.inputs['From Min'].default_value = -.20; top.inputs['From Max'].default_value = -.028; t.links.new(z, top.inputs['Value']); heat = math_(t, 'MULTIPLY_ADD', big.outputs['Fac'], .9, math_(t, 'MULTIPLY_ADD', top.outputs[0], .85, -.62))
    red = mix(t, ramp(t, mid.outputs['Fac'], [(.35, (0, 0, 0, 1)), (.7, (1, 1, 1, 1))]).outputs['Color'], hexa('#AE160E'), hexa('#B91A11')); red = mix(t, ramp(t, heat, [(.10, (0, 0, 0, 1)), (.75, (1, 1, 1, 1))]).outputs['Color'], red, hexa('#4A0F09'))
    edge = node(t, 'ShaderNodeMapRange'); edge.inputs['From Min'].default_value = -(FACE - 90) * MM; edge.inputs['From Max'].default_value = -(FACE - 24) * MM; t.links.new(z, edge.inputs['Value']); chip = math_(t, 'MULTIPLY_ADD', edge.outputs[0], .16, math_(t, 'MULTIPLY_ADD', fine.outputs['Fac'], .5, math_(t, 'MULTIPLY', mid.outputs['Fac'], .55))); c = ramp(t, chip, [(.735, (0, 0, 0, 1)), (.75, (1, 1, 1, 1))]).outputs['Color']
    t.links.new(mix(t, c, red, hexa('#24140E')), b.inputs['Base Color']); t.links.new(math_(t, 'MULTIPLY_ADD', c, .4, math_(t, 'MULTIPLY_ADD', mid.outputs['Fac'], .22, .16)), b.inputs['Roughness']); bump(t, b, math_(t, 'MULTIPLY_ADD', big.outputs['Fac'], 1.1, math_(t, 'MULTIPLY_ADD', c, -.10, math_(t, 'MULTIPLY', fine.outputs['Fac'], .03))), .5, .006); return m
def worn(name='worn', h='#2A2320'):
    """Steel that hands and tongs have rubbed."""
    m, t, b = principled(name, hexa(h), .42, .85, Specular_IOR_Level=.5); p, s = around(t, long=9.); n, f = noise(t, p, 40, 6, .62), noise(t, p, 260, 3, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.30, hexa('#1C1714')), (.52, hexa(h)), (.74, hexa('#47392F'))]).outputs['Color'], b.inputs['Base Color']); t.links.new(ramp(t, n.outputs['Fac'], [(.35, (.60,) * 3 + (1,)), (.72, (.30,) * 3 + (1,))]).outputs['Color'], b.inputs['Roughness']); bump(t, b, f.outputs['Fac'], .22, .0006); return m
def front():
    m, w = enamel(), worn(); long = 3 * TILE; mid = TILE / 2
    box('lip', (long * MM, LIP * MM, 5 * MM), (mid * MM, LIP / 2 * MM, -2.5 * MM), w, 1.6 * MM); box('turn', (long * MM, 5 * MM, 32 * MM), (mid * MM, 2.5 * MM, -16 * MM), w, 1.6 * MM)
    n = 60; X, Z = np.meshgrid(np.linspace(-TILE, 2 * TILE, 260), np.linspace(-FACE, -8, n)); Y = np.full_like(X, 7.) + 1.1 * np.sin(X / TILE * 2 * math.pi * 2) * np.sin(-Z / FACE * math.pi) + .9 * np.sin(X / TILE * 2 * math.pi * 3 + 1.) * np.sin(-Z / FACE * math.pi * 2); grid('face', X * MM, Y * MM, Z * MM, m)
    box('foot', (long * MM, 6 * MM, 34 * MM), (mid * MM, 4 * MM, -(FACE - 17) * MM), w, 1.6 * MM); box('sill', (long * MM, 60 * MM, 5 * MM), (mid * MM, 32 * MM, -(FACE - 2.5) * MM), w, 1.6 * MM)
    dome = [(0, 5.2), (3.4, 4.8), (6.4, 3.4), (8.2, 1.5), (8.8, 0)]
    for i in range(-8, 16):
        for z, y in ((-58, 7.), (-(FACE - 17), 1.)): lathe('rivet', [(r * MM, q * MM) for r, q in dome[::-1]], ((i + .5) * TILE / 8 * MM, y * MM, z * MM), m if z == -58 else w, 20, rot=(R(90), 0, 0))
def shoot_front(path_, spp, threads):
    front(); wall = principled('in', (.01, .01, .01, 1), 1.)[0]; box('body', (3 * TILE * MM, 700 * MM, (FACE - 10) * MM), (TILE / 2 * MM, 365 * MM, -FACE / 2 * MM), wall); plate(-FACE, principled('floor', hexa('#C98A3A'), .9)[0]); world((.80, .70, .58, 1), (.92, .96, 1, 1), .80); sunlight(4.2, turn=-66., high=60.)
    lamp((-2.2, -3.4, 2.6), (2.4, 1.2), 150, (.5, 0, -.25), (1, .96, .90)); lamp((2.9, -2.6, .4), (.5, 2.2), 34, (.6, 0, -.3), (1, .92, .82))
    v = (LIP * math.sin(R(TILT)) + (-FACE * math.cos(R(TILT)) - GROUND)) / 2; flat_view((TILE / 2, 0, v / math.cos(R(TILT))), TILE, TILE_W, TILE_H); out(path_, spp, threads, alpha=True)

# ---------------------------------------------------------------- the numbers
EM, EM_PX, THICK, SIDE, UNDER, OVER = 632., int(os.environ.get('EM_PX', 660)), 34., .07, .075, .82
def outline(char, n=9):
    f = TTFont(FONT); g = f.getGlyphSet(); name = f.getBestCmap()[ord(char)]; pen = DecomposingRecordingPen(g); g[name].draw(pen); loops, cur = [], []
    for op, a in pen.value:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a); start = cur[-1]
            for i in range(len(pts) - 1):
                c = pts[i]; e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                cur += [((1 - u) ** 2 * start[0] + 2 * u * (1 - u) * c[0] + u * u * e[0], (1 - u) ** 2 * start[1] + 2 * u * (1 - u) * c[1] + u * u * e[1]) for u in np.linspace(0, 1, n)[1:]]; start = e
        elif op == 'curveTo':
            p0, (p1, p2, p3) = cur[-1], a; cur += [tuple((1 - u) ** 3 * p0[k] + 3 * u * (1 - u) ** 2 * p1[k] + 3 * u * u * (1 - u) * p2[k] + u ** 3 * p3[k] for k in (0, 1)) for u in np.linspace(0, 1, 14)[1:]]
        elif op in ('closePath', 'endPath'):
            if cur[0] == cur[-1]: cur.pop()
            loops.append(cur)
    return loops, g[name].width
def steel():
    """Plate as it comes from the mill, oiled, and blued by the heat where it stands closest to the fire."""
    m, t, b = principled('steel', hexa('#2A221E'), .46, .30, Specular_IOR_Level=.5, Coat_Weight=.12, Coat_Roughness=.25); p = world_pos(t); s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(p, s.inputs[0]); roll = node(t, 'ShaderNodeMapping'); roll.inputs['Scale'].default_value = (1., 1., 2.6); t.links.new(p, roll.inputs['Vector']); n, f = noise(t, roll.outputs[0], 11, 9, .70), noise(t, p, 120, 4, .7)
    base = ramp(t, n.outputs['Fac'], [(.34, hexa('#1D1815')), (.50, hexa('#2A2420')), (.62, hexa('#372F2A')), (.76, hexa('#4A4039'))]).outputs['Color']; z = node(t, 'ShaderNodeMapRange'); z.inputs['From Min'].default_value = 0.; z.inputs['From Max'].default_value = .17; t.links.new(s.outputs[2], z.inputs['Value']); h = math_(t, 'MULTIPLY_ADD', n.outputs['Fac'], 1.1, math_(t, 'ADD', z.outputs[0], -.55))
    tint = ramp(t, h, [(.02, hexa('#2C2624')), (.20, hexa('#303D58')), (.40, hexa('#4C3450')), (.62, hexa('#7A532F')), (.95, hexa('#372F2A'))]).outputs['Color']; amount = ramp(t, h, [(.0, (.62,) * 3 + (1,)), (.45, (.62,) * 3 + (1,)), (.95, (0, 0, 0, 1))]).outputs['Color']; t.links.new(mix(t, amount, base, tint), b.inputs['Base Color'])
    t.links.new(ramp(t, n.outputs['Fac'], [(.35, (.30,) * 3 + (1,)), (.7, (.52,) * 3 + (1,))]).outputs['Color'], b.inputs['Roughness']); bump(t, b, f.outputs['Fac'], .16, .0009); return m
def digit(char, m):
    loops, wide = outline(char); k = EM / 1000. * MM; up = 1 / math.cos(R(TILT)); c = bpy.data.curves.new('digit', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = (THICK / 2 - 2.2) * MM; c.bevel_depth = 2.2 * MM; c.bevel_resolution = 3
    for l in loops:
        q = c.splines.new('POLY'); q.points.add(len(l) - 1); q.use_cyclic_u = True
        for a, (x, y) in zip(q.points, l): a.co = (x * k, y * k * up, 0, 1)
    c.offset = -2.2 * MM; c.materials.append(m); o = bpy.data.objects.new('digit', c); o.rotation_euler = (R(90), 0, 0); o.location = (0, THICK / 2 * MM, 0); bpy.context.scene.collection.objects.link(o); return o, wide
def shoot_digit(char, folder, spp, threads):
    clear(); o, wide = digit(char, bpy.data.materials.get('steel') or steel()); w = (wide / 1000 + 2 * SIDE) * EM; h = (UNDER + OVER) * EM; W, H = round(w / EM * EM_PX), round(h / EM * EM_PX); ledge = plate(-.5, dark()); g, l = day(); back = lamp((-1.7, -2.6, 2.2), (1.5, 1.), 170, (.25, 0, .22), (1, .95, .88)); front_ = lamp((1.9, -1.5, .5), (.4, 1.2), 22, (.3, 0, .2), (1, .86, .66))
    v = (OVER - UNDER) / 2 * EM; flat_view((wide / 2000 * EM, 0, v / math.cos(R(TILT))), w, W, H); out(os.path.join(folder, char + '.png'), spp, threads, alpha=True, png=True); bpy.data.objects.remove(ledge)
    catch = mesh('catch', [(-2, -(LIP + 4) * MM, -.0004), (3, -(LIP + 4) * MM, -.0004), (3, .3, -.0004), (-2, .3, -.0004)], [(0, 1, 2, 3)], dark()); catch.is_shadow_catcher = True; o.visible_camera = False; out(os.path.join(folder, char + '-shade.exr'), max(16, spp // 3), threads, alpha=True); print('size', char, W, H, wide)
if __name__ == '__main__':
    clear()
    if sys.argv[1] == 'front': shoot_front(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
    if sys.argv[1] == 'digit': [shoot_digit(c, sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])) for c in sys.argv[2:-3]]
