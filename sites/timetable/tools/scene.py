"""Layover: the shop, modelled. x = east (right), y = into the shop (north), z = up, metres. The front window is the plane y = 0."""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sun import sun
HERE = os.path.dirname(os.path.abspath(__file__))
R = math.radians
ROOM_X, ROOM_Y, ROOM_Z = 4.3, 6.2, 3.55
CHAIRS = [(-2.55, 4.45, -14, "Manny"), (-0.85, 4.5, 9, "Dre"), (0.85, 4.45, -6, "Marisol"), (2.55, 4.5, 17, "Jun")]

def hexa(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (a,)

SCHEMES = {
    'sea':  dict(tile='#1E5142', tile2='#2A6650', grout='#93A096', wall='#E4E8DF', floor='#D2CBBB', chips=['#8E9A8C', '#EDE8DC', '#B58A5C', '#4E6A5C'], seat='#7A211C', wood='#6B3F22', frame='#6B3F22', ceil='#DAD9CF'),
    'rosa': dict(tile='#A8432F', tile2='#BD5A40', grout='#C98B73', wall='#C8755D', floor='#C39A83', chips=['#A5614A', '#E9D2BE', '#8C4632', '#D9B08E'], seat='#16302A', wood='#4A2718', frame='#2A1711', ceil='#D59A82'),
    'blue': dict(tile='#1D4580', tile2='#2B5A9A', grout='#9FB2C6', wall='#CBD5DA', floor='#CDCCC6', chips=['#8794A0', '#F0EEE8', '#6C7F96', '#B9A98C'], seat='#8F4B1F', wood='#7A4A28', frame='#7A4A28', ceil='#DDE1E1'),
}

# ---------- materials ----------
def principled(name, color=(0.8, 0.8, 0.8, 1), rough=0.5, metal=0.0, **more):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, m.node_tree, b

def node(t, kind, **p):
    n = t.nodes.new(kind)
    for k, v in p.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n

def world_pos(t): return node(t, 'ShaderNodeNewGeometry').outputs['Position']

def noise(t, vec, scale, detail=4, rough=0.55):
    n = node(t, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    t.links.new(vec, n.inputs['Vector']); return n

def ramp(t, fac, stops):
    n = node(t, 'ShaderNodeValToRGB'); e = n.color_ramp.elements
    while len(e) < len(stops): e.new(0.5)
    for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = c
    t.links.new(fac, n.inputs['Fac']); return n

def bump(t, b, height, strength, dist=0.01):
    n = node(t, 'ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist
    t.links.new(height, n.inputs['Height']); t.links.new(n.outputs['Normal'], b.inputs['Normal']); return n

def mix(t, fac, a, c, mode='MIX'):
    n = node(t, 'ShaderNodeMix', data_type='RGBA', blend_type=mode)
    for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], c)):
        if isinstance(v, (int, float, tuple)): sock.default_value = v
        else: t.links.new(v, sock)
    return n.outputs[2]

def m_plaster(name, color):
    m, t, b = principled(name, color, 0.88)
    p = world_pos(t); big = noise(t, p, 0.9, 3); fine = noise(t, p, 24, 2, 0.6)
    dark = tuple(c * 0.86 for c in color[:3]) + (1,)
    t.links.new(mix(t, ramp(t, big.outputs['Fac'], [(0.32, (0, 0, 0, 1)), (0.72, (1, 1, 1, 1))]).outputs['Color'], dark, color), b.inputs['Base Color'])
    s = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(big.outputs['Fac'], s.inputs[0])
    k = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(fine.outputs['Fac'], k.inputs[0]); k.inputs[1].default_value = 0.12; t.links.new(k.outputs[0], s.inputs[1])
    bump(t, b, s.outputs[0], 0.5, 0.012); return m

def m_tile(name, c1, c2, grout, size=0.1):
    m, t, b = principled(name, c1, 0.1, Coat_Weight=0.4, Coat_Roughness=0.05)
    p = world_pos(t); sep = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(p, sep.inputs[0])
    add = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(sep.outputs[0], add.inputs[0]); t.links.new(sep.outputs[1], add.inputs[1])
    com = node(t, 'ShaderNodeCombineXYZ'); t.links.new(add.outputs[0], com.inputs[0]); t.links.new(sep.outputs[2], com.inputs[1])
    br = node(t, 'ShaderNodeTexBrick', offset=0.0, squash=1.0)
    for k, v in (('Color1', c1), ('Color2', c2), ('Mortar', grout), ('Scale', 1.0), ('Mortar Size', 0.0022), ('Mortar Smooth', 0.35), ('Bias', 0.0), ('Brick Width', size), ('Row Height', size)): br.inputs[k].default_value = v
    t.links.new(com.outputs[0], br.inputs['Vector']); t.links.new(br.outputs['Color'], b.inputs['Base Color'])
    r = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(br.outputs['Fac'], r.inputs[0]); r.inputs[1].default_value = 0.6; r.inputs[2].default_value = 0.09; t.links.new(r.outputs[0], b.inputs['Roughness'])
    wob = noise(t, p, 13, 2)                                   # glaze is never flat
    inv = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(br.outputs['Fac'], inv.inputs[0]); inv.inputs[1].default_value = -1.0; t.links.new(wob.outputs['Fac'], inv.inputs[2])
    bump(t, b, inv.outputs[0], 0.35, 0.004); return m

def m_terrazzo(name, base, chips):
    m, t, b = principled(name, base, 0.16)
    p = world_pos(t); col = base
    for scale, cut, seed in ((38, 0.30, 0.0), (85, 0.34, 7.3)):
        v = node(t, 'ShaderNodeTexVoronoi', feature='F1'); v.inputs['Scale'].default_value = scale; v.inputs['Randomness'].default_value = 1.0
        off = node(t, 'ShaderNodeVectorMath', operation='ADD'); t.links.new(p, off.inputs[0]); off.inputs[1].default_value = (seed, seed * 1.7, 0); t.links.new(off.outputs[0], v.inputs['Vector'])
        sep = node(t, 'ShaderNodeSeparateColor'); t.links.new(v.outputs['Color'], sep.inputs[0])
        rc = ramp(t, sep.outputs[0], [(0.0, chips[0]), (0.3, chips[1]), (0.62, chips[2]), (0.8, chips[3])]); rc.color_ramp.interpolation = 'CONSTANT'
        lt = node(t, 'ShaderNodeMath', operation='LESS_THAN'); t.links.new(v.outputs['Distance'], lt.inputs[0]); lt.inputs[1].default_value = cut
        some = node(t, 'ShaderNodeMath', operation='LESS_THAN'); t.links.new(sep.outputs[1], some.inputs[0]); some.inputs[1].default_value = 0.62
        both = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(lt.outputs[0], both.inputs[0]); t.links.new(some.outputs[0], both.inputs[1])
        k = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(both.outputs[0], k.inputs[0]); k.inputs[1].default_value = 0.75
        col = mix(t, k.outputs[0], col, rc.outputs['Color'])
    wear = noise(t, p, 1.3, 3, 0.6); scuff = noise(t, p, 7, 3, 0.7)
    col = mix(t, 0.35, col, mix(t, ramp(t, wear.outputs['Fac'], [(0.35, (0.72, 0.7, 0.66, 1)), (0.65, (1, 1, 1, 1))]).outputs['Color'], (0, 0, 0, 1), (1, 1, 1, 1)), 'MULTIPLY')
    t.links.new(col, b.inputs['Base Color'])
    rr = ramp(t, scuff.outputs['Fac'], [(0.3, (0.13,) * 3 + (1,)), (0.75, (0.3,) * 3 + (1,))]); t.links.new(rr.outputs['Color'], b.inputs['Roughness'])
    bump(t, b, wear.outputs['Fac'], 0.06, 0.01); return m

def m_wood(name, color):
    m, t, b = principled(name, color, 0.38, Coat_Weight=0.15, Coat_Roughness=0.2)
    tc = node(t, 'ShaderNodeTexCoord'); mp = node(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 14, 14); t.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    n = noise(t, mp.outputs[0], 2.6, 4, 0.6); n.inputs['Distortion'].default_value = 0.6
    r = ramp(t, n.outputs['Fac'], [(0.3, tuple(c * 0.45 for c in color[:3]) + (1,)), (0.7, tuple(min(1, c * 1.35) for c in color[:3]) + (1,))])
    t.links.new(r.outputs['Color'], b.inputs['Base Color']); bump(t, b, n.outputs['Fac'], 0.12, 0.002); return m

def m_leather(name, color):
    m, t, b = principled(name, color, 0.36, Specular_IOR_Level=0.55)
    tc = node(t, 'ShaderNodeTexCoord'); v = node(t, 'ShaderNodeTexVoronoi', feature='F1'); v.inputs['Scale'].default_value = 260; t.links.new(tc.outputs['Object'], v.inputs['Vector'])
    n = noise(t, tc.outputs['Object'], 7, 3, 0.6)
    t.links.new(mix(t, ramp(t, n.outputs['Fac'], [(0.3, (0, 0, 0, 1)), (0.75, (1, 1, 1, 1))]).outputs['Color'], tuple(c * 0.6 for c in color[:3]) + (1,), tuple(min(1, c * 1.2) for c in color[:3]) + (1,)), b.inputs['Base Color'])
    rr = ramp(t, n.outputs['Fac'], [(0.3, (0.27,) * 3 + (1,)), (0.7, (0.46,) * 3 + (1,))]); t.links.new(rr.outputs['Color'], b.inputs['Roughness'])
    s = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(v.outputs['Distance'], s.inputs[0]); s.inputs[1].default_value = 0.25; t.links.new(n.outputs['Fac'], s.inputs[2])
    bump(t, b, s.outputs[0], 0.16, 0.004); return m

# ---------- shapes ----------
def link(o, mat=None, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if mat: o.data.materials.append(mat)
    if parent: o.parent = parent
    return o

def mesh(name, v, f, mat=None, smooth=False, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; return link(o, mat, parent)

def box(name, size, loc, mat, r=0.0, seg=3, rot=(0, 0, 0), parent=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if r: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect='EDGES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if r: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; link(o, mat, parent)
    if r: w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.weight = 100; w.keep_sharp = False
    return o

def soft(name, size, loc, mat, n=5.0, div=22, rot=(0, 0, 0), parent=None):
    """An upholstered shape: a box whose faces swell a little."""
    a, b, c = (s / 2 for s in size); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=div, use_grid_fill=True)
    for v in bm.verts:
        d = v.co.normalized(); k = (abs(d.x) ** n + abs(d.y) ** n + abs(d.z) ** n) ** (-1 / n); v.co = Vector((d.x * k * a, d.y * k * b, d.z * k * c))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; return link(o, mat, parent)

def lathe(name, prof, loc, mat, seg=56, parent=None, rot=(0, 0, 0), smooth=True):
    v, f = [], []
    for r, z in prof:
        for i in range(seg): a = 2 * math.pi * i / seg; v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(seg): k = (i + 1) % seg; f.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    o = mesh(name, v, f, mat, smooth, parent, loc, rot)
    if smooth: o.modifiers.new('es', 'EDGE_SPLIT').split_angle = R(38)
    return o

def tube(name, pts, r, mat, parent=None, cyclic=False, loc=(0, 0, 0), rot=(0, 0, 0), kind='BEZIER'):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = 10; c.use_fill_caps = True
    s = c.splines.new(kind); s.use_cyclic_u = cyclic
    if kind == 'BEZIER':
        s.bezier_points.add(len(pts) - 1)
        for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    else:
        s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new(name, c); o.location = loc; o.rotation_euler = rot; return link(o, mat, parent)

def text(name, words, font, size, loc, mat, depth=0.0, align='CENTER', rot=(R(90), 0, 0), spacing=1.0):
    c = bpy.data.curves.new(name, 'FONT'); c.body = words; c.font = bpy.data.fonts.load(os.path.join(HERE, 'fonts', font), check_existing=True)
    c.size = size; c.align_x = align; c.align_y = 'CENTER'; c.extrude = depth; c.space_character = spacing; c.resolution_u = 8
    o = bpy.data.objects.new(name, c); o.location = loc; o.rotation_euler = rot; return link(o, mat)

# ---------- the barber chair, facing -y ----------
def chair(M, x, y, turn):
    e = bpy.data.objects.new('chair', None); e.location = (x, y, 0); e.rotation_euler = (0, 0, R(turn)); bpy.context.scene.collection.objects.link(e)
    L, C, E, K = M['leather'], M['chrome'], M['enamel'], M['black']
    lathe('base', [(0, .092), (.07, .092), (.1, .078), (.2, .052), (.315, .034), (.345, .022), (.35, 0), (0, 0)], (0, 0, 0), C, parent=e)
    lathe('post', [(.078, .07), (.078, .27), (.1, .275), (.1, .315), (.062, .32), (.062, .42), (0, .42)], (0, 0, 0), C, parent=e)
    box('under', (.36, .38, .1), (0, 0, .415), E, .03, 4, parent=e)
    box('tray', (.56, .56, .035), (0, 0, .478), C, .012, 3, parent=e)
    soft('seat', (.56, .57, .15), (0, -.005, .565), L, 6, 26, parent=e)
    for k in (-1, 1): tube('welt', [(k * .262, -.25, .60), (k * .268, 0, .612), (k * .262, .24, .60)], .0045, L, e)
    tube('weltf', [(-.24, -.283, .595), (0, -.292, .605), (.24, -.283, .595)], .0045, L, e)
    back = bpy.data.objects.new('back', None); back.parent = e; back.location = (0, .235, .6); back.rotation_euler = (R(-13), 0, 0); bpy.context.scene.collection.objects.link(back)
    box('shell', (.55, .045, .6), (0, .062, .33), E, .02, 4, parent=back)
    n = 6; w = .54 / n
    for i in range(n): soft('roll', (w * 1.1, .125, .6 - .012 * abs(i - 2.5) ** 1.5), (-.27 + w * (i + .5), 0, .33), L, 4.2, 18, parent=back)
    for k in (-1, 1): tube('rod', [(k * .07, .05, .6), (k * .07, .055, .72), (k * .07, .04, .8)], .008, C, back)
    soft('head', (.29, .1, .16), (0, .005, .775), L, 4, 18, parent=back)
    for k in (-1, 1):
        tube('arm', [(k * .325, -.21, .47), (k * .33, -.235, .6), (k * .33, -.215, .735), (k * .33, -.05, .765), (k * .33, .16, .765), (k * .325, .235, .7), (k * .318, .245, .5)], .0145, C, e)
        soft('pad', (.082, .36, .05), (k * .33, -.02, .795), L, 5, 14, parent=e)
        tube('leg', [(k * .15, -.2, .43), (k * .15, -.31, .38), (k * .15, -.46, .24), (k * .15, -.53, .17)], .013, C, e)
    soft('calf', (.4, .07, .2), (0, -.315, .4), L, 5, 16, rot=(R(-14), 0, 0), parent=e)
    box('plate', (.4, .17, .018), (0, -.56, .155), C, .008, 3, rot=(R(24), 0, 0), parent=e)
    for i in range(5): box('rib', (.36, .012, .008), (0, -.505 - i * .028, .172 - i * .0125 + .006), K, .003, 2, rot=(R(24), 0, 0), parent=e)
    tube('lever', [(.05, .05, .33), (.2, .1, .33), (.4, .13, .36), (.46, .135, .41)], .009, C, e)
    lathe('ball', [(0, -.022), (.015, -.016), (.022, 0), (.015, .016), (0, .022)], (.46, .135, .425), K, 20, parent=e)
    return e

def bottle(M, x, y, z, r, h, mat, cap, neck=.38):
    lathe('bottle', [(0, 0), (r * .96, 0), (r, .006), (r, h * .66), (r * .9, h * .74), (r * neck, h * .82), (r * neck, h * .9), (0, h * .9)], (x, y, z), mat, 28)
    lathe('cap', [(0, h * .88), (r * neck * 1.25, h * .88), (r * neck * 1.25, h), (0, h)], (x, y, z), cap, 24)

def station(M, x, name, rnd, i):
    yb = ROOM_Y
    # cabinet, mirror and the barber's name painted on the wall
    box('cab', (1.2, .42, .5), (x, yb - .215, .575), M['wood'], .006, 2)
    for k in (-1, 0, 1):
        box('front', (.385, .02, .44), (x + k * .396, yb - .433, .575), M['wood'], .006, 2)
        tube('pull', [(x + k * .396 - .05, yb - .462, .72), (x + k * .396 + .05, yb - .462, .72)], .006, M['chrome'], kind='POLY')
    box('frame', (.98, .035, 1.2), (x, yb - .02, 1.64), M['frame'], .006, 2)
    box('mirror', (.9, .012, 1.12), (x, yb - .036, 1.64), M['mirror'], .002, 1)
    text('name', name, 'oldenglish.ttf', .235, (x, yb - .004, 2.35), M['paint'])
    z = .885; f = yb - .2
    # what each of them keeps on the counter
    lathe('jar', [(0, 0), (.042, 0), (.045, .01), (.045, .17), (.041, .17), (.041, .012), (0, .012)], (x - .66, f, z), M['clear'], 36)
    lathe('blue', [(0, .013), (.0405, .013), (.0405, .125), (0, .125)], (x - .66, f, z), M['blue'], 32)
    lathe('lid', [(0, .172), (.047, .172), (.047, .187), (.018, .195), (.018, .21), (0, .213)], (x - .66, f, z), M['chrome'], 32)
    for k in range(3): box('comb', (.006, .024, .17), (x - .675 + k * .014, f + .004 * k, z + .1), M['black'], 0, rot=(0, R(rnd.uniform(-7, 7)), 0))
    glass = [M['amber'], M['greeng'], M['enamel'], M['black'], M['amber']]
    for k in range(rnd.randint(4, 6)):
        bottle(M, x + .46 + k * .088 + rnd.uniform(-.012, .012), f + rnd.uniform(-.06, .1), z, rnd.uniform(.028, .038), rnd.uniform(.16, .27), rnd.choice(glass), rnd.choice([M['black'], M['chrome'], M['enamel']]))
    for k in range(rnd.randint(2, 4)): soft('towel', (.21, .15, .036), (x - .42 + rnd.uniform(-.008, .008), f + .01, z + .02 + k * .034), M['towel'], 7, 12, rot=(0, 0, R(rnd.uniform(-5, 5))))
    # clipper on its hook, cord hanging
    box('clip', (.05, .035, .16), (x + .18, f - .13, z + .02), M['black'], .012, 3, rot=(R(82), 0, R(rnd.uniform(-30, 30))))
    tube('cord', [(x + .2, f - .06, z + .01), (x + .27, f - .17, z + .005), (x + .3, f - .235, z - .1), (x + .27, f - .235, z - .28), (x + .33, f - .232, z - .38)], .0035, M['black'])

def printed(name, file):
    m, t, b = principled(name, (1, 1, 1, 1), .45); im = node(t, 'ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(HERE, 'tex', file)); im.extension = 'EXTEND'
    g = node(t, 'ShaderNodeTexCoord'); sep = node(t, 'ShaderNodeSeparateXYZ'); com = node(t, 'ShaderNodeCombineXYZ'); t.links.new(g.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs[1], com.inputs[0]); t.links.new(sep.outputs[2], com.inputs[1])
    t.links.new(com.outputs[0], im.inputs[0]); t.links.new(im.outputs[0], b.inputs['Base Color']); return m

def life(M, rnd):
    X, Y = ROOM_X, ROOM_Y
    # jacket and cap on the hooks by the bench, a paper calendar, three framed photos, a switch and sockets
    box('rail', (.03, 1.5, .09), (-X + .02, 3.5, 1.78), M['wood'], .006, 2)
    for i in range(5): tube('hook', [(-X + .035, 2.95 + i * .28, 1.79), (-X + .1, 2.95 + i * .28, 1.77), (-X + .115, 2.95 + i * .28, 1.82)], .006, M['brass'])
    denim, t, b = principled('denim', hexa('#2B3E57'), .95); bump(t, b, noise(t, world_pos(t), 9, 3).outputs['Fac'], .8, .03)
    soft('jacket', (.15, .46, .74), (-X + .13, 3.23, 1.42), denim, 3.2, 20); soft('sleeve', (.11, .13, .66), (-X + .2, 3.02, 1.34), denim, 3, 14, rot=(R(6), R(4), 0)); soft('sleeve', (.11, .13, .64), (-X + .2, 3.45, 1.35), denim, 3, 14, rot=(R(-5), R(3), 0))
    soft('cap', (.15, .2, .12), (-X + .13, 4.07, 1.76), M['black'], 2.6, 12)
    for i, (y, z, w, h) in enumerate([(4.95, 1.86, .34, .44), (5.42, 1.95, .3, .3), (5.4, 1.58, .3, .24)]):
        box('pf', (.02, w, h), (-X + .012, y, z), M['black'], .004, 2); box('pm', (.006, w - .04, h - .04), (-X + .023, y, z), M['enamel']); box('pp', (.006, w - .14, h - .14), (-X + .025, y, z), printed('ph%d' % i, 'p%d.png' % i))
    for x in (-3.55, 0.0, 3.55): box('socket', (.075, .01, .115), (x, Y - .03, .74 if x else 1.13), M['enamel'], .004, 2)
    box('cal', (.3, .006, .42), (3.72, Y - .006, 1.95), M['towel'], .002, 1); box('calp', (.27, .004, .2), (3.72, Y - .011, 2.04), principled('calp', hexa('#B9502F'), .6)[0])
    for r in range(5):
        for c in range(7): box('d', (.012, .002, .012), (3.615 + c * .035, Y - .011, 1.905 - r * .03), M['black'])
    # a radio on the counter, and what was cut this morning on the floor by the first chair
    box('radio', (.3, .1, .17), (3.3, Y - .24, .97), M['frame'], .014, 3); box('grille', (.17, .004, .12), (3.255, Y - .292, .965), M['towel'], .004, 2); lathe('dial', [(0, .0), (.024, .0), (.022, .016), (0, .016)], (3.395, Y - .29, 1.0), M['brass'], 28, rot=(R(90), 0, 0)); tube('aerial', [(3.43, Y - .22, 1.05), (3.56, Y - .2, 1.42)], .0025, M['chrome'], kind='POLY')
    hair = principled('hair', (.02, .013, .009, 1), .55)[0]
    for i in range(70):
        a, q = rnd.uniform(0, 6.28), abs(rnd.gauss(0, .3)) + .32; x, y = -2.55 + math.cos(a) * q, 4.35 + math.sin(a) * q * .7; u, l = rnd.uniform(0, 6.28), rnd.uniform(.012, .035)
        for j in range(3): d = rnd.uniform(-.012, .012); tube('h', [(x + d, y + d, .004), (x + d + math.cos(u) * l * .5, y + d + math.sin(u) * l * .5, .008), (x + d + math.cos(u + .7) * l, y + d + math.sin(u + .7) * l, .004)], .0011, hair)

def build(scheme='sea', sign='oldenglish.ttf', sign_size=1.0, night=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = SCHEMES[scheme]; H = {k: hexa(v) if isinstance(v, str) else [hexa(c) for c in v] for k, v in s.items()}; rnd = random.Random(7)
    M = dict(plaster=m_plaster('plaster', H['wall']), ceil=m_plaster('ceil', H['ceil']), tile=m_tile('tile', H['tile'], H['tile2'], H['grout']), floor=m_terrazzo('floor', H['floor'], H['chips']),
             wood=m_wood('wood', H['wood']), frame=m_wood('frame', H['frame']), leather=m_leather('leather', H['seat']))
    M['chrome'] = principled('chrome', (.82, .82, .84, 1), .09, 1.0)[0]; M['mirror'] = principled('mirror', (.9, .92, .91, 1), .003, 1.0)[0]
    M['enamel'] = principled('enamel', (.86, .85, .8, 1), .18, Coat_Weight=.5)[0]; M['black'] = principled('black', (.012, .012, .014, 1), .32)[0]
    M['paint'] = principled('paint', hexa('#15201C'), .5)[0]; M['towel'] = principled('towel', (.82, .8, .75, 1), .95)[0]; M['brass'] = principled('brass', (.62, .42, .18, 1), .25, 1.0)[0]
    M['clear'] = principled('clear', (.95, .98, 1, 1), .02, Transmission_Weight=1.0, IOR=1.45)[0]; M['blue'] = principled('blue', (.02, .16, .62, 1), .05, Transmission_Weight=.55)[0]
    M['amber'] = principled('amber', (.23, .075, .015, 1), .06, Coat_Weight=.6)[0]; M['greeng'] = principled('greeng', (.03, .11, .06, 1), .06, Coat_Weight=.6)[0]
    M['walk'] = principled('walk', (.2, .19, .175, 1), .9)[0]; M['road'] = principled('road', (.07, .07, .075, 1), .9)[0]; M['stucco'] = principled('stucco', (.74, .55, .36, 1), .9)[0]; M['roof'] = principled('roof', (.3, .09, .045, 1), .9)[0]
    X, Y, Z = ROOM_X, ROOM_Y, ROOM_Z; TILE = 1.0
    # floor, walls, ceiling
    mesh('floor', [(-X, -.25, 0), (X, -.25, 0), (X, Y, 0), (-X, Y, 0)], [(0, 1, 2, 3)], M['floor'])
    for i in range(-3, 4): box('strip', (.005, Y, .002), (i * 1.22, Y / 2, 0), M['brass'])
    for i in range(1, 6): box('strip', (2 * X, .005, .002), (0, i * 1.22 - .3, 0), M['brass'])
    mesh('ceil', [(-X, 0, Z), (X, 0, Z), (X, Y, Z), (-X, Y, Z)], [(3, 2, 1, 0)], M['ceil'])
    mesh('back', [(-X, Y, 0), (X, Y, 0), (X, Y, Z), (-X, Y, Z)], [(0, 1, 2, 3)], M['plaster'])
    box('dado', (2 * X, .024, TILE), (0, Y - .012, TILE / 2), M['tile']); box('cap', (2 * X, .045, .035), (0, Y - .022, TILE + .012), M['tile'], .012, 3)
    for k in (-1, 1):
        mesh('side', [(k * X, 0, 0), (k * X, Y, 0), (k * X, Y, Z), (k * X, 0, Z)], [(0, 1, 2, 3) if k < 0 else (3, 2, 1, 0)], M['plaster'])
        box('dado', (.024, Y, TILE), (k * (X - .012), Y / 2, TILE / 2), M['tile']); box('cap', (.045, Y, .035), (k * (X - .022), Y / 2, TILE + .012), M['tile'], .012, 3)
    # counter along the back, four stations, four chairs
    box('top', (7.3, .47, .045), (0, Y - .235, .86), M['wood'], .008, 3)
    for i, (x, y, turn, name) in enumerate(CHAIRS): station(M, x, name, rnd, i); chair(M, x, y, turn)
    # station clock, hands are drawn per frame later
    lathe('rim', [(0, .0), (.27, .0), (.275, .03), (.262, .062), (.25, .062), (.246, .05), (0, .05)], (0, Y, 1.76), M['black'], 72, rot=(R(90), 0, 0))
    lathe('face', [(0, .052), (.245, .052)], (0, Y, 1.76), M['enamel'], 72, rot=(R(90), 0, 0))
    for k in range(60):
        a = 2 * math.pi * k / 60; big = k % 5 == 0; ln = .05 if big else .016; rr = .225 - ln / 2
        box('tick', (.013 if big else .005, .002, ln), (rr * math.sin(a), Y - .054, 1.76 + rr * math.cos(a)), M['black'], rot=(0, a, 0))
    # an opal globe on a brass arm over each name
    for gi, (x, _, _, _) in enumerate(CHAIRS):
        glow, gt, gb = principled('globe%d' % gi, (.92, .9, .84, 1), .22, Subsurface_Weight=.0); gb.inputs['Emission Color'].default_value = (1, .73, .42, 1); gb.inputs['Emission Strength'].default_value = night
        yl = ROOM_Y - .27; tube('arm', [(x, ROOM_Y, 2.985), (x, ROOM_Y - .1, 3.0), (x, yl + .02, 2.985), (x, yl, 2.93), (x, yl, 2.83)], .009, M['brass']); lathe('plate', [(0, .016), (.045, .016), (.055, .006), (.055, 0)], (x, ROOM_Y, 2.985), M['brass'], 40, rot=(R(90), 0, 0)); lathe('fit', [(0, 2.865), (.02, 2.865), (.048, 2.84), (.05, 2.81), (0, 2.81)], (x, yl, 0), M['brass'], 40)
        lathe('globe', [(.125 * math.sin(a * math.pi / 24), 2.715 + .125 * math.cos(a * math.pi / 24)) for a in range(25)], (x, yl, 0), glow, 48)
    # left: the bench people wait on. right: towels, and the broom that is always in that corner
    box('bench', (.42, 2.2, .05), (-X + .25, 3.6, .46), M['wood'], .01, 3)
    for y in (2.7, 4.5): box('leg', (.36, .05, .44), (-X + .25, y, .22), M['black'], .006, 2)
    soft('cush', (.4, 2.12, .08), (-X + .25, 3.6, .52), M['leather'], 8, 20)
    tube('broom', [(X - .14, 5.95, .1), (X - .06, 6.08, 1.42)], .012, M['wood'], kind='POLY'); box('brush', (.1, .34, .07), (X - .16, 5.93, .05), M['black'], .01, 2)
    life(M, rnd)
    # front wall: the window, the transom lights over it, the door. Not seen by the camera, but it throws every shadow
    W = []
    def bar(size, loc, m=M['wood']): o = box('front', size, loc, m); W.append(o)
    T = .1; x0, x1, z0, z1, zt = -2.3, 2.05, .5, 2.52, 3.2
    bar((X + x0, T, Z), (-(X - x0) / 2 - 0, -T / 2, Z / 2), M['plaster'])
    bar((x1 - x0, T, z0), ((x0 + x1) / 2, -T / 2, z0 / 2), M['plaster']); bar((x1 - x0, T, Z - zt), ((x0 + x1) / 2, -T / 2, (Z + zt) / 2), M['plaster'])
    bar((x1 - x0, T, .09), ((x0 + x1) / 2, -T / 2, z1 + .045))
    for i in range(1, 6): bar((.045, T, zt - z1), (x0 + (x1 - x0) * i / 6, -T / 2, (zt + z1) / 2))
    dx0, dx1 = 2.42, 3.4
    bar((dx0 - x1, T, Z), ((dx0 + x1) / 2, -T / 2, Z / 2), M['plaster']); bar((X - dx1, T, Z), ((X + dx1) / 2, -T / 2, Z / 2), M['plaster']); bar((dx1 - dx0, T, Z - zt), ((dx0 + dx1) / 2, -T / 2, (Z + zt) / 2), M['plaster'])
    bar((dx1 - dx0, T, .3), ((dx0 + dx1) / 2, -T / 2, .15)); bar((dx1 - dx0, T, .09), ((dx0 + dx1) / 2, -T / 2, z1 + .045)); bar((dx1 - dx0, T, .1), ((dx0 + dx1) / 2, -T / 2, z1 - .05))
    for k in (dx0 + .055, dx1 - .055): bar((.11, T, z1), (k, -T / 2, z1 / 2))
    sg = text('sign', 'Layover', sign, sign_size, ((x0 + x1) / 2, -.04, 1.72), M['black'], spacing=1.02); W.append(sg)
    for o in W: o.visible_camera = False
    # across the street: what the mirrors see
    mesh('walk', [(-40, -4, -.02), (40, -4, -.02), (40, -.25, -.02), (-40, -.25, -.02)], [(0, 1, 2, 3)], M['walk']); mesh('road', [(-60, -60, -.05), (60, -60, -.05), (60, -4, -.05), (-60, -4, -.05)], [(0, 1, 2, 3)], M['road'])
    silver = principled('silver', (.62, .64, .66, 1), .35, .6)[0]; band = principled('band', (.015, .02, .03, 1), .08)[0]; stripe = principled('stripe', hexa('#1F6E8C'), .4)[0]
    far = [box('platform', (70, 5, .5), (0, -15.5, .25), M['walk']), box('edge', (70, .35, .02), (0, -13.2, .51), principled('edge', hexa('#D9A520'), .6)[0])]
    for i in range(-2, 3):
        cx = i * 13.2 + 2.0
        far += [box('car', (12.9, 2.6, 2.75), (cx, -19.6, 2.0), silver, .22, 4), box('win', (11.6, .03, .72), (cx, -18.29, 2.45), band, .012, 2), box('str', (12.7, .025, .26), (cx, -18.295, 1.55), stripe), box('low', (12.4, 2.3, .5), (cx, -19.6, .45), M['black'])]
        for d in (-3.6, 3.6): far.append(box('door', (1.25, .035, 2.05), (cx + d, -18.285, 1.95), stripe, .01, 2)); far.append(box('dwin', (.42, .02, .95), (cx + d - .29, -18.262, 2.4), band)); far.append(box('dwin', (.42, .02, .95), (cx + d + .29, -18.262, 2.4), band))
    for x in range(-24, 25, 6): far.append(tube('pole', [(x, -13.9, .5), (x, -13.9, 3.6)], .06, M['black'], kind='POLY'))
    far.append(box('shade', (60, 2.8, .12), (0, -14.4, 3.65), M['stucco'])); far.append(box('town', (80, 3, 7), (0, -34, 3.5), M['stucco']))
    for o in far: o.visible_shadow = False
    return M

# ---------- light ----------
# ---------- light. Every light is rendered once in white; its colour and strength through the day are set afterwards ----------
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def ease(v): v = clamp(v); return v * v * (3 - 2 * v)

def day(h):
    """What each light does at this hour: colours are linear RGB multipliers."""
    az, el = sun(2026, 12, 22, h); air = 1 / max(.06, math.sin(R(max(el, .01))) + .04); up = ease((el + .3) / 1.6)
    s = 17 * math.exp(-.105 * air) * up; sunc = (s, s * .93 * math.exp(-.028 * air), s * .80 * math.exp(-.085 * air))
    k = clamp((el + 2) / 24); a, z = k ** .6, k ** .5; g = .05 + 2.35 * clamp((el + 7) / 30) ** 1.1
    low = [g * (p + (q - p) * a) for p, q in zip((1.0, .62, .36), (.80, .86, .95))]; top = [g * (p + (q - p) * z) for p, q in zip((.15, .21, .42), (.26, .46, .84))]
    globes = ease((10.5 - el) / 9); lamp = ease((1.2 - el) / 4.5)
    ev = .30 + .62 * ease((21 - el) / 17) - .42 * ease((2 - el) / 8)
    return dict(az=az, el=el, sun=sunc, low=low, top=top, globes=globes, lamp=lamp, ev=ev)

def no_lights():
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    globes(0)

def sky(low, top):
    """The sky as two bands: near the horizon, and above."""
    sc = bpy.context.scene; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputWorld'); bg = t.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = 1.0
    tc = t.nodes.new('ShaderNodeTexCoord'); sep = t.nodes.new('ShaderNodeSeparateXYZ'); mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs['From Max'].default_value = .55
    t.links.new(tc.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs[2], mr.inputs['Value'])
    t.links.new(mix(t, mr.outputs[0], (*low, 1), (*top, 1)), bg.inputs['Color']); t.links.new(bg.outputs[0], out.inputs[0])
    if max(low) + max(top) > 0:
        for (px, pw, pz, ph) in ((-.125, 4.35, 1.85, 2.7), (2.91, .98, 1.5, 2.9)):
            A = bpy.data.lights.new('portal', 'AREA'); A.shape = 'RECTANGLE'; A.size = pw; A.size_y = ph; A.cycles.is_portal = True
            p = bpy.data.objects.new('portal', A); p.location = (px, -.12, pz); p.rotation_euler = (R(90), 0, R(180)); bpy.context.scene.collection.objects.link(p)

def sunlamp(h, color=(1, 1, 1), only=None):
    """only='first': light that reaches the eye without a diffuse bounce. only='bounce': the rest."""
    az, el = sun(2026, 12, 22, h); L = bpy.data.lights.new('sun', 'SUN'); L.angle = R(.53); L.energy = 1.0; L.color = color
    if only:
        L.use_nodes = True; t = L.node_tree; em = t.nodes.get('Emission') or t.nodes.new('ShaderNodeEmission'); lp = t.nodes.new('ShaderNodeLightPath'); m = t.nodes.new('ShaderNodeMath')
        m.operation = 'LESS_THAN' if only == 'first' else 'GREATER_THAN'; m.inputs[1].default_value = .5; t.links.new(lp.outputs['Diffuse Depth'], m.inputs[0]); t.links.new(m.outputs[0], em.inputs['Strength'])
    o = bpy.data.objects.new('sun', L); bpy.context.scene.collection.objects.link(o)
    v = Vector((math.sin(R(az)) * math.cos(R(el)), math.cos(R(az)) * math.cos(R(el)), math.sin(R(el)))); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = v.to_track_quat('Z', 'Y')

def globes(k, only=None):
    for i in range(4): bpy.data.materials['globe%d' % i].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5.0 * k if only in (None, i) else 0
def streetlamp(k):
    S = bpy.data.lights.new('lamp', 'POINT'); S.shadow_soft_size = .045; S.energy = 5600 * k; S.color = (1.0, .66, .36)
    q = bpy.data.objects.new('lamp', S); q.location = (1.75, -6.4, 5.35); bpy.context.scene.collection.objects.link(q)

def light(h):
    d = day(h); no_lights(); sky(d['low'], d['top'])
    if max(d['sun']) > 0: sunlamp(h, d['sun'])
    if d['globes'] > 0: globes(d['globes'])
    if d['lamp'] > 0: streetlamp(d['lamp'])
    return d

def camera(loc, look, hfov, w, h, shift=(0, 0)):
    c = bpy.data.cameras.new('cam'); c.angle_x = R(hfov); c.sensor_fit = 'HORIZONTAL'; c.shift_x, c.shift_y = shift; c.clip_start = .05
    o = bpy.data.objects.new('cam', c); o.location = loc; o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    s = bpy.context.scene; s.camera = o; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; return o

def shot(w):
    """The view the page uses: 15 to 8, wide enough for a big screen."""
    return camera((.1, -2.2, 2.0), (.1, 4.2, 2.0), math.degrees(2 * math.atan(math.tan(R(32)) * 1.25)), w, round(w * 8 / 15), shift=(0, -.0832))

def cycles(spp, bounces=7, seed=1, denoise=True):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = False; c.use_denoising = denoise
    if denoise: c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = bounces; c.diffuse_bounces = min(5, bounces); c.glossy_bounces = 4; c.transmission_bounces = 6; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.seed = seed; c.blur_glossy = .5
    c.use_light_tree = False; s.render.use_persistent_data = True; s.render.threads_mode = 'AUTO'
    v = s.view_settings; v.view_transform = 'AgX'
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try: v.look = look; break
        except TypeError: pass
