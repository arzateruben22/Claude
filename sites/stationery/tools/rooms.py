"""Marchbank: the four rooms, each seen through its own open door.
   python rooms.py <leaf|trellis|ripple|ticking> <on|off> <out.exr> <pixels wide> <samples> [threads]
   x = right, y = into the room, z = up, metres. The wall of the corridor is the plane y = 0 and the door is 1 m wide.
   MARCHBANK_TILES: the folder tiles.cjs wrote. MARCHBANK_CLOTH: the folder cloth.py wrote."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools'))
from scene import *
import numpy as np
TILES, LINEN = os.environ.get('MARCHBANK_TILES', 'tiles'), os.environ.get('MARCHBANK_CLOTH', 'cloth')
DOOR, HIGH, WALL = 1.0, 2.16, .14                                   # the opening, and how thick the wall is
W, D, H = 2.36, 3.30, 2.72                                          # the room
CELL, LOW, TOP = 1.50, -.27, 2.545                                  # what the picture shows of the plane of the wall
EYE = (0, -2.15, 1.40)
C = dict(wisteria='#CBBFE8', ink='#15392C', card='#FFFDF6', envelope='#EFEAF8', vermilion='#C93A1E', yellow='#EDC44B', violet='#7C63BE')
def plain(name, h, rough=.5, metal=0., **v): return principled(name, hexa(h) if isinstance(h, str) else h, rough, metal, **v)[0]

# ---------- what things are made of ----------
def paper(name, tile, wide, axis):
    """Wallpaper: the tile of style.css, `wide` metres wide, with the grain of paper and its joins."""
    m, t, b = principled(name, (1, 1, 1, 1), .72, Specular_IOR_Level=.3); p = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(world_pos(t), p.inputs[0]); im = bpy.data.images.load(os.path.join(TILES, tile + '.png'), check_existing=True); tall = wide * im.size[1] / im.size[0]
    c = node(t, 'ShaderNodeCombineXYZ'); a, z = node(t, 'ShaderNodeMath', operation='DIVIDE'), node(t, 'ShaderNodeMath', operation='DIVIDE'); t.links.new(p.outputs[axis], a.inputs[0]); a.inputs[1].default_value = wide; t.links.new(p.outputs[2], z.inputs[0]); z.inputs[1].default_value = tall; t.links.new(a.outputs[0], c.inputs[0]); t.links.new(z.outputs[0], c.inputs[1])
    x = node(t, 'ShaderNodeTexImage', interpolation='Cubic', extension='REPEAT'); x.image = im; t.links.new(c.outputs[0], x.inputs['Vector']); n = noise(t, world_pos(t), 5, 4, .6); t.links.new(mix(t, .16, x.outputs['Color'], ramp(t, n.outputs['Fac'], [(.3, (.72, .72, .72, 1)), (.7, (1, 1, 1, 1))]).outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    f = noise(t, world_pos(t), 420, 2, .5); bump(t, b, f.outputs['Fac'], .10, .0012); return m
def painted(name, h, rough=.42):
    m, t, b = principled(name, hexa(h), rough); q = node(t, 'ShaderNodeMapping'); q.inputs['Scale'].default_value = (60, 60, 7); t.links.new(world_pos(t), q.inputs['Vector']); n = noise(t, q.outputs[0], 1.6, 3, .55); bump(t, b, n.outputs['Fac'], .10, .0015); w = noise(t, world_pos(t), 2.3, 3); c = hexa(h); t.links.new(mix(t, w.outputs['Fac'], tuple(v * .90 for v in c[:3]) + (1,), c), b.inputs['Base Color']); return m
def oak(name, h, dark=.55):
    """Boards: every board is its own object, so its own colour."""
    m, t, b = principled(name, hexa(h), .34, Coat_Weight=.12, Coat_Roughness=.25); o = node(t, 'ShaderNodeObjectInfo'); g = node(t, 'ShaderNodeTexCoord').outputs['Object']; off = node(t, 'ShaderNodeVectorMath', operation='ADD'); s = node(t, 'ShaderNodeVectorMath', operation='SCALE'); t.links.new(o.outputs['Random'], s.inputs[0]); s.inputs['Scale'].default_value = 9.; k = node(t, 'ShaderNodeCombineXYZ')
    for i in range(3): t.links.new(o.outputs['Random'], k.inputs[i])
    t.links.new(k.outputs[0], s.inputs[0]); t.links.new(g, off.inputs[0]); t.links.new(s.outputs[0], off.inputs[1]); q = node(t, 'ShaderNodeMapping'); q.inputs['Scale'].default_value = (22, 1.6, 22); t.links.new(off.outputs[0], q.inputs['Vector']); n = noise(t, q.outputs[0], 2.4, 5, .62); n.inputs['Distortion'].default_value = .8
    c = hexa(h); lo, hi = tuple(v * dark for v in c[:3]) + (1,), tuple(min(1, v * 1.25) for v in c[:3]) + (1,); base = mix(t, n.outputs['Fac'], lo, hi); tone = ramp(t, o.outputs['Random'], [(0, (.74, .74, .74, 1)), (1, (1.1, 1.06, 1., 1))]); t.links.new(mix(t, 1., base, tone.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color']); bump(t, b, n.outputs['Fac'], .10, .0015); return m
def linen(name, h, deep=.35, scale=900):
    m, t, b = principled(name, hexa(h), .92, Sheen_Weight=.25, Sheen_Roughness=.5); g = node(t, 'ShaderNodeTexCoord').outputs['Object']; a = noise(t, g, scale, 2, .6); w = noise(t, g, 7, 4, .6); c = hexa(h); t.links.new(mix(t, w.outputs['Fac'], tuple(v * .93 for v in c[:3]) + (1,), c), b.inputs['Base Color']); bump(t, b, a.outputs['Fac'], deep, .0009); return m
def terry(name, h):
    m, t, b = principled(name, hexa(h), .97, Sheen_Weight=.6, Sheen_Roughness=.45); g = node(t, 'ShaderNodeTexCoord').outputs['Object']; a = node(t, 'ShaderNodeTexVoronoi', feature='F1'); a.inputs['Scale'].default_value = 330; t.links.new(g, a.inputs['Vector']); n = noise(t, g, 60, 3); s = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(a.outputs['Distance'], s.inputs[0]); t.links.new(n.outputs['Fac'], s.inputs[1]); bump(t, b, s.outputs[0], .8, .003); return m
def carpet(name, h):
    m, t, b = principled(name, hexa(h), .98, Sheen_Weight=.08, Sheen_Roughness=.6); n = noise(t, world_pos(t), 340, 3, .7); w = noise(t, world_pos(t), 4, 3); c = hexa(h); s = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(n.outputs['Fac'], s.inputs[0]); t.links.new(w.outputs['Fac'], s.inputs[1]); t.links.new(ramp(t, s.outputs[0], [(.12, tuple(v * .72 for v in c[:3]) + (1,)), (.42, tuple(v * 1.35 for v in c[:3]) + (1,))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, n.outputs['Fac'], .9, .004); return m
def cloth_shade(name, h, thin=.45):
    """The cloth of a lampshade: light comes through it."""
    m, t, b = principled(name, hexa(h), .85); out = t.nodes['Material Output']; tr = node(t, 'ShaderNodeBsdfTranslucent'); tr.inputs['Color'].default_value = hexa(h); mx = node(t, 'ShaderNodeMixShader'); mx.inputs[0].default_value = thin; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs['Surface']); return m
def glow(name, color, k):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = tuple(color) + (1,); e.inputs[1].default_value = k; o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
def glass(name, h='#FFFFFF', rough=0.): return principled(name, hexa(h), rough, 0., Transmission_Weight=1., IOR=1.47)[0]
def stone(name, h, speck, scale=60):
    m, t, b = principled(name, hexa(h), .55); n = noise(t, node(t, 'ShaderNodeTexCoord').outputs['Object'], scale, 4, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.42, hexa(h)), (.70, hexa(speck))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, n.outputs['Fac'], .15, .002); return m
def marbled(name, base, vein, scale=2.2, rough=.12):
    m, t, b = principled(name, hexa(base), rough, Coat_Weight=.3, Coat_Roughness=.05); n = noise(t, world_pos(t), scale, 6, .62); n.inputs['Distortion'].default_value = 2.2; a = node(t, 'ShaderNodeMath', operation='SUBTRACT'); t.links.new(n.outputs['Fac'], a.inputs[0]); a.inputs[1].default_value = .5; q = node(t, 'ShaderNodeMath', operation='ABSOLUTE'); t.links.new(a.outputs[0], q.inputs[0]); t.links.new(ramp(t, q.outputs[0], [(0, hexa(vein)), (.045, hexa(base))]).outputs['Color'], b.inputs['Base Color']); return m

def materials(kind):
    wide = dict(leaf=.320, trellis=.340, ripple=.480, ticking=.230)[kind]
    trim = dict(leaf='#E9E2F5', trellis='#1C4637', ripple='#F6F1E2', ticking='#EFEAF8')[kind]; panel = dict(leaf='#E2D9F2', trellis='#17402F', ripple='#F6F1E2', ticking='#8A72C8')[kind]
    return dict(px=paper('px', kind, wide, 0), py=paper('py', kind, wide, 1), trim=painted('trim', trim), panel=painted('panel', panel), wall=principled('wall', hexa(C['wisteria']), .9)[0], casing=painted('casing', '#F3EFFA'), door=painted('door', C['ink'], .30), ceil=plain('ceil', '#F4F1EA', .95), floor=oak('floor', '#A9794A'), carpet=carpet('carpet', C['ink']), walnut=oak('walnut', '#6A4327'), brass=plain('brass', '#C9A15A', .22, 1.), dull=plain('dull', '#A98A54', .34, 1.), sheet=linen('sheet', '#F6F2EA'), white=terry('white', '#F7F4EE'), china=plain('china', '#F6F3EC', .16, Coat_Weight=.6), black=plain('black', '#0A0A0A', .6),
        shade=cloth_shade('shade', '#F6E7C8'), curtain=cloth_shade('curtain', '#F7F3EA', .55), glass=glass('glass'), amber=glass('amber', '#C8842E'), green=plain('green', C['ink'], .4), red=plain('red', C['vermilion'], .4), yellow=plain('yellow', C['yellow'], .4), stone=stone('stone', '#24262A', '#4C5056'), salt=stone('salt', '#F3ECE6', '#D9B7AE', 160), marble=marbled('marble', '#EFEAE2', '#A8A29A'),
        leafa=principled('leafa', hexa('#3E6B43'), .45, Coat_Weight=.15, Subsurface_Weight=.05)[0], leafb=principled('leafb', hexa('#5C8A53'), .45, Coat_Weight=.15, Subsurface_Weight=.05)[0], clay=stone('clay', '#B4593A', '#C9775A', 40), bulb=glow('bulb', (1., .76, .46), 0), outside=glow('outside', (.80, .90, 1.), 0))

# ---------- the walls ----------
def quad(name, a, b, c, d, m): return mesh(name, [a, b, c, d], [(0, 1, 2, 3)], m)
def slab(name, x0, x1, y0, y1, z0, z1, m, r=0., seg=2): return box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, r, seg)
def boards(x0, x1, y0, y1, m, along='y', wide=.135, seed=2, z=0.):
    rnd = random.Random(seed); a, b, c, d = (x0, x1, y0, y1) if along == 'y' else (y0, y1, x0, x1); q = a
    while q < b:
        e = min(b, q + wide); s = c - rnd.uniform(0, 1.2)
        while s < d:
            f = min(d, s + rnd.uniform(1.1, 2.0)); lo = max(s, c); mid = ((q + e) / 2, (lo + f) / 2)
            if f - lo > .02: o = box('board', (e - q - .0014, f - lo - .0014, .02), (0, 0, 0), m, .0016, 2); o.location = (mid[0], mid[1], z - .01) if along == 'y' else (mid[1], mid[0], z - .01); o.rotation_euler.z = 0 if along == 'y' else R(90)
            s = f
        q = e
def tiles_floor(x0, x1, y0, y1, a, b, size=.20):
    nx, ny = math.ceil((x1 - x0) / size), math.ceil((y1 - y0) / size)
    for i in range(nx):
        for j in range(ny): box('tile', (size - .003, size - .003, .012), (x0 + (i + .5) * size, y0 + (j + .5) * size, -.006), a if (i + j) % 2 else b, .0014, 2)
    slab('grout', x0, x1, y0, y1, -.03, -.0035, plain('grout', '#B9B3A4', .9))
def panelling(M, a, b, axis, at, side, high=.94, n=None):
    """Wainscot: rails and stiles in front of a flat board, a cap on top, a skirting board below. side: which way it looks (+1 or -1)."""
    def piece(u0, u1, z0, z1, d0, d1, m, r=.004):
        lo, hi = sorted((at + side * d0, at + side * d1)); return slab('panel', *((u0, u1, lo, hi) if axis == 'x' else (lo, hi, u0, u1)), z0, z1, m, r)
    L = b - a; n = n or max(1, round(L / .52)); w = L / n; piece(a, b, 0, high, 0, .008, M['panel'], 0); piece(a, b, high - .09, high, .008, .024, M['panel']); piece(a, b, .10, .25, .008, .024, M['panel'])
    for i in range(n + 1): u = a + i * w; piece(max(a, u - .045), min(b, u + .045), .25, high - .09, .008, .024, M['panel'])
    for i in range(n): u = a + i * w; [piece(u + .045, u + w - .045, *z, .008, .015, M['panel'], .003) for z in ((.25, .262), (high - .102, high - .09))]
    piece(a, b, 0, .125, .008, .034, M['trim'], .006); piece(a, b, high, high + .026, 0, .048, M['trim'], .008); piece(a, b, high - .022, high, 0, .034, M['trim'], .006)
def cornice(M):
    y0, y1 = WALL, WALL + D
    for k, (d, z0, z1) in enumerate(((.030, H - .135, H - .115), (.022, H - .115, H - .06), (.060, H - .06, H - .03), (.085, H - .03, H))):
        slab('cornice', -W / 2, W / 2, y1 - d, y1, z0, z1, M['trim'], .006); slab('cornice', -W / 2, -W / 2 + d, y0, y1, z0, z1, M['trim'], .006); slab('cornice', W / 2 - d, W / 2, y0, y1, z0, z1, M['trim'], .006)
    for z in (2.24,): slab('rail', -W / 2, W / 2, y1 - .022, y1, z, z + .034, M['trim'], .006); slab('rail', -W / 2, -W / 2 + .022, y0, y1, z, z + .034, M['trim'], .006); slab('rail', W / 2 - .022, W / 2, y0, y1, z, z + .034, M['trim'], .006)
def window(M, axis, at, mid, wide, low, high, side, cols=2, rows=3, curtains=True, depth=.13):
    """The frame, the bars and the sill of a window that sits in a hole of the wall. side: which way the room is."""
    def bar(u0, u1, z0, z1, d0, d1, m=M['trim'], r=.004):
        lo, hi = sorted((at + side * d0, at + side * d1)); return slab('window', *((u0, u1, lo, hi) if axis == 'x' else (lo, hi, u0, u1)), z0, z1, m, r)
    a, b = mid - wide / 2, mid + wide / 2; c = M['casing']
    for u0, u1, z0, z1 in ((a - .09, a, low - .03, high + .09), (b, b + .09, low - .03, high + .09), (a - .09, b + .09, high, high + .09)): bar(u0, u1, z0, z1, 0, .024, c, .005)
    bar(a - .12, b + .12, low - .035, low, -.02, .075, c, .008); bar(a - .09, b + .09, low - .12, low - .035, 0, .02, c, .005)
    for u0, u1, z0, z1 in ((a, a + .045, low, high), (b - .045, b, low, high), (a, b, low, low + .055), (a, b, high - .045, high), (a, b, (low + high) / 2 - .022, (low + high) / 2 + .022)): bar(u0, u1, z0, z1, -.075, -.035, c, .004)
    for i in range(1, cols): u = a + wide * i / cols; bar(u - .011, u + .011, low, high, -.066, -.044, c, .003)
    for j in range(1, rows * 2):
        if j != rows: z = low + (high - low) * j / (rows * 2); bar(a, b, z - .010, z + .010, -.066, -.044, c, .003)
    for u0, u1, z0, z1 in ((a - .004, a, low, high), (b, b + .004, low, high), (a, b, high, high + .004), (a, b, low - .004, low)): bar(u0, u1, z0, z1, -depth, 0, c, 0)
    if curtains:
        for s in (-1, 1): curtain(M, axis, at + side * .075, (a - .10, a + wide * .17) if s < 0 else (b - wide * .17, b + .10), low - .30, high + .13)
        lo = (a - .2, at + side * .075, high + .135) if axis == 'x' else (at + side * .075, a - .2, high + .135); hi = (b + .2, at + side * .075, high + .135) if axis == 'x' else (at + side * .075, b + .2, high + .135); tube('rod', [lo, hi], .009, M['brass'], kind='POLY'); [lathe('end', [(0, -.016), (.012, -.012), (.016, 0), (.012, .012), (0, .016)], e, M['brass'], 24) for e in (lo, hi)]
def curtain(M, axis, at, across, z0, z1, m=None, folds=7, deep=.024):
    a, b = across; n, k = folds * 14, 22; v = []
    for j in range(k + 1):
        z = z0 + (z1 - z0) * j / k; q = 1 - .10 * math.sin(math.pi * j / k)
        for i in range(n + 1): s = i / n; u = (a + b) / 2 + (b - a) * (s - .5) * q; w = deep * math.sin(s * folds * 2 * math.pi + .5 * math.sin(z * 3 + s * 4)) * (.75 + .25 * math.cos(z * 2.1)); v.append((u, at + w, z) if axis == 'x' else (at + w, u, z))
    mesh('curtain', v, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(k) for i in range(n)], m or M['curtain'], True)
def wall_with_hole(axis, at, a, b, m, hole=None, z1=H):
    """A wall with or without a window in it."""
    q = (lambda u, z: (u, at, z)) if axis == 'x' else (lambda u, z: (at, u, z))
    if not hole: return quad('wall', q(a, 0), q(b, 0), q(b, z1), q(a, z1), m)
    u0, u1, h0, h1 = hole
    for x0, x1, y0, y1 in ((a, u0, 0, z1), (u1, b, 0, z1), (u0, u1, 0, h0), (u0, u1, h1, z1)): quad('wall', q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1), m)
def shell(M, kind, win):
    y0, y1 = WALL, WALL + D; w = win; hole = (w['mid'] - w['wide'] / 2, w['mid'] + w['wide'] / 2, w['low'], w['high'])
    wall_with_hole('x', y1, -W / 2, W / 2, M['px'], hole if w['on'] == 'back' else None); wall_with_hole('y', -W / 2, y0, y1, M['py'], hole if w['on'] == 'left' else None); wall_with_hole('y', W / 2, y0, y1, M['py'], hole if w['on'] == 'right' else None)
    quad('ceiling', (-W / 2, y0, H), (W / 2, y0, H), (W / 2, y1, H), (-W / 2, y1, H), M['ceil']); cornice(M)
    if w['on'] == 'back': window(M, 'x', y1, w['mid'], w['wide'], w['low'], w['high'], -1)
    else: window(M, 'y', -W / 2 if w['on'] == 'left' else W / 2, w['mid'], w['wide'], w['low'], w['high'], 1 if w['on'] == 'left' else -1)
    # the side of the wall that looks into the room, and the wall of the corridor with its door frame
    for x0, x1, z0, z1 in ((-3, -DOOR / 2, -.01, 3.4), (DOOR / 2, 3, -.01, 3.4), (-DOOR / 2, DOOR / 2, HIGH, 3.4)):
        quad('corridor', (x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1), M['wall']); quad('inside', (x0, WALL, z0), (x1, WALL, z0), (x1, WALL, z1), (x0, WALL, z1), M['py'] if kind != 'x' else M['px'])
    k = M['casing']; a = DOOR / 2
    for s in (-1, 1): lo, hi = sorted((s * a, s * (a + .105))); slab('casing', lo, hi, -.022, 0, 0, HIGH, k, .005); lo, hi = sorted((s * (a + .080), s * (a + .118))); slab('casing', lo, hi, -.036, 0, 0, HIGH + .080, k, .007); lo, hi = sorted((s * a, s * (a + .02))); slab('casing', lo, hi, -.028, 0, 0, HIGH, k, .006); lo, hi = sorted((s * (a - .022), s * (a + .001))); slab('jamb', lo, hi, -.004, WALL + .01, 0, HIGH, k, .003); lo, hi = sorted((s * (a - .036), s * (a - .02))); slab('stop', lo, hi, .055, .085, 0, HIGH - .02, k, .003)
    slab('casing', -a - .105, a + .105, -.0215, 0, HIGH, HIGH + .105, k, .005); slab('casing', -a - .1185, a + .1185, -.0365, 0, HIGH + .080, HIGH + .118, k, .007); slab('casing', -a - .0205, a + .0205, -.0285, 0, HIGH, HIGH + .02, k, .006); slab('jamb', -a + .0215, a - .0215, -.0035, WALL + .0095, HIGH - .022, HIGH + .001, k, .003); slab('stop', -a + .035, a - .035, .055, .085, HIGH - .036, HIGH - .02, k, .003); slab('cap', -a - .15, a + .15, -.058, 0, HIGH + .118, HIGH + .142, k, .008)
    slab('sill', -a, a, -.03, WALL + .02, -.004, .012, M['walnut'], .005)
    for s in (-1, 1): lo, hi = sorted((s * (a + .118), s * 3)); slab('skirting', lo, hi, -.020, 0, 0, .17, k, .005); slab('skirting', lo, hi, -.027, 0, .145, .162, k, .006)
    # the door itself, open into the room
    o = bpy.data.objects.new('door', None); o.location = (-a + .024, .088, 0); o.rotation_euler.z = R(96); bpy.context.scene.collection.objects.link(o); wd, hd = DOOR - .052, HIGH - .034; box('leaf', (wd, .040, hd), (wd / 2, -.020, hd / 2 + .012), M['door'], .003, 2, parent=o)
    for z0, z1 in ((.24, .92), (1.10, hd - .13)):
        for yy in (-.0405, .0005):
            for u0, u1, q0, q1 in ((.13, wd - .13, z0, z0 + .018), (.13, wd - .13, z1 - .018, z1), (.13, .148, z0, z1), (wd - .148, wd - .13, z0, z1)): box('bead', (u1 - u0, .012, q1 - q0), ((u0 + u1) / 2, yy, (q0 + q1) / 2), M['door'], .004, 2, parent=o)
    for s in (-1, 1): lathe('knob', [(0, 0), (.024, 0), (.024, .004), (.009, .008), (.009, .030), (.021, .038), (.027, .050), (.022, .062), (0, .066)], (wd - .062, -.020 + s * .020, 1.02), M['brass'], 36, o, (R(-90 * s), 0, 0))
    box('plate', (.045, .003, .16), (wd - .062, .0015, 1.02), M['brass'], .001, 2, parent=o); [box('hinge', (.018, .012, .09), (.004, .002, z), M['brass'], .002, 2, parent=o) for z in (.25, 1.1, 1.9)]

# ---------- the things in it ----------
def fallen(kind, x, y, m, turn=0.):
    q = np.load(os.path.join(LINEN, kind + '.npz')); o = mesh(kind, q['v'].tolist(), [tuple(int(k) for k in f) for f in q['f']], m, True, loc=(x, y, 0), rot=(0, 0, R(turn))); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .004 if kind == 'throw' else .0018; s.offset = 1; d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = 1; return o
def table(M, x, y, throw, turn=0., roll=True):
    """A massage table, its foot towards the door. y is its middle."""
    e = bpy.data.objects.new('table', None); e.location = (x, y, 0); e.rotation_euler.z = R(turn); bpy.context.scene.collection.objects.link(e); w, l = .74, 1.90
    soft('pad', (w, l, .09), (0, 0, .655), M['sheet'], 7., 26, parent=e); box('rim', (w - .03, l - .03, .055), (0, 0, .583), M['walnut'], .008, 3, parent=e)
    for sx in (-1, 1):
        for sy in (-1, 1): lathe('leg', [(0, 0), (.021, 0), (.024, .02), (.030, .30), (.034, .56), (0, .56)], (sx * (w / 2 - .06), sy * (l / 2 - .10), 0), M['walnut'], 28, e)
        box('stretcher', (.03, l - .22, .04), (sx * (w / 2 - .06), 0, .20), M['walnut'], .006, 2, parent=e)
    [box('stretcher', (w - .12, .03, .04), (0, sy * (l / 2 - .10), .26), M['walnut'], .006, 2, parent=e) for sy in (-1, 1)]
    for kind, m in (('sheet', M['sheet']), ('throw', throw)): fallen(kind, 0, 0, m).parent = e
    # the head rest, padded, and a rolled towel
    ring = [(.108 * math.cos(a) * (1 - .10 * math.sin(a)), .125 * math.sin(a), .0) for a in np.linspace(math.radians(-62), math.radians(242), 26)]; tube('rest', ring, .042, M['sheet'], e, loc=(0, l / 2 + .155, .735), rot=(R(-8), 0, 0)); box('arm', (.18, .16, .02), (0, l / 2 + .04, .66), M['dull'], .006, 2, parent=e)
    if roll: rolled(M, (0, -l / 2 + .40, .775), .30, .062, M['white'], e)
def rolled(M, at, long, r, m, parent=None, turn=0.):
    v = []; turns = 3.4; n = 150                                      # a towel, rolled up: a spiral with a thickness, drawn along x
    pts = [(r * (.16 + .84 * i / n) * math.cos(turns * 2 * math.pi * i / n), r * (.16 + .84 * i / n) * math.sin(turns * 2 * math.pi * i / n)) for i in range(n + 1)]
    for s in np.linspace(-.5, .5, 13): k = 1 - .05 * (abs(s) * 2) ** 6; v += [(s * long, p[0] * k, p[1] * k) for p in pts]
    f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(12) for i in range(n)]; o = mesh('roll', v, f, m, True, parent, at, (0, 0, R(turn))); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = r * .20; s.offset = 0; return o
def towels(M, x, y, z, n, m, w=.30, d=.22, turn=0., seed=1):
    rnd = random.Random(seed)
    for i in range(n): h = .036; e = bpy.data.objects.new('towel', None); e.location = (x + rnd.uniform(-.006, .006), y + rnd.uniform(-.006, .006), z + h * (i + .5)); e.rotation_euler.z = R(turn + rnd.uniform(-2.5, 2.5)); bpy.context.scene.collection.objects.link(e); [soft('fold', (w, d, h * .52), (0, 0, s * h * .235), m[i % len(m)] if isinstance(m, list) else m, 3.6, 20, parent=e) for s in (-1, 1)]; o = tube('edge', [(-w * .47, -d * .5 + .006, 0), (w * .47, -d * .5 + .006, 0)], h * .40, m[i % len(m)] if isinstance(m, list) else m, e, kind='POLY'); o.scale.y = .5
def cabinet(M, x, y, w, d, h, m, side=-1, drawers=3):
    """A small chest that looks to -x or +x (side) and stands with its back to the wall."""
    box('chest', (d, w, h - .10), (x, y, .10 + (h - .10) / 2), m, .005, 2); box('top', (d + .03, w + .04, .022), (x, y, h + .008), M['marble'], .005, 3); [box('foot', (.03, .03, .10), (x + a * (d / 2 - .03), y + b * (w / 2 - .03), .05), M['brass'], .003, 2) for a in (-1, 1) for b in (-1, 1)]; k = (h - .14) / drawers
    for i in range(drawers): z = .12 + k * (i + .5); box('drawer', (.014, w - .04, k - .018), (x + side * (d / 2 + .004), y, z), m, .003, 2); lathe('pull', [(0, 0), (.006, 0), (.006, .014), (.013, .02), (.012, .028), (0, .03)], (x + side * (d / 2 + .010), y, z), M['brass'], 24, None, (0, R(90 * side), 0))
def bottle(M, x, y, z, r, h, m, cap):
    lathe('bottle', [(0, 0), (r * .92, 0), (r, r * .1), (r, h * .62), (r * .86, h * .72), (r * .34, h * .80), (r * .34, h * .90), (r * .28, h * .90), (r * .28, h * .79), (r * .80, h * .70), (r * .93, h * .60), (r * .93, r * .16), (0, r * .14)], (x, y, z), m, 40); lathe('oil', [(0, r * .15), (r * .92, r * .17), (r * .92, h * .50), (0, h * .50)], (x, y, z), M['amber'], 32); lathe('cap', [(0, h * .86), (r * .44, h * .86), (r * .44, h), (0, h * 1.005)], (x, y, z), cap, 28)
def bowl(M, x, y, z, r, m, fill=None, high=.5):
    h = r * high; lathe('bowl', [(0, 0), (r * .45, 0), (r * .52, h * .12), (r * .86, h * .55), (r, h), (r * .95, h * 1.01), (r * .80, h * .58), (r * .45, h * .18), (0, h * .14)], (x, y, z), m, 64)
    if fill: lathe('fill', [(0, h * .92), (r * .35, h * .90), (r * .70, h * .76), (r * .86, h * .66), (0, h * .4)], (x, y, z), fill, 48)
def table_lamp(M, x, y, z, base, k=1.):
    lathe('base', [(0, 0), (.060 * k, 0), (.062 * k, .008 * k), (.050 * k, .016 * k), (.062 * k, .07 * k), (.070 * k, .11 * k), (.052 * k, .16 * k), (.018 * k, .185 * k), (.012 * k, .23 * k), (0, .23 * k)], (x, y, z), base, 56); pleats(M, x, y, z + .235 * k, .072 * k, .125 * k, .155 * k); lathe('bulb', [(0, .25 * k), (.020 * k, .265 * k), (.026 * k, .295 * k), (.018 * k, .322 * k), (0, .33 * k)], (x, y, z), M['bulb'], 24); return (x, y, z + .295 * k)
def pleats(M, x, y, z, r0, r1, h, n=54, m=None):
    k = n * 4; v = [((r1 + (r0 - r1) * j) * (1 + .020 * (1 if i % 4 in (1, 2) else -1)) * math.cos(2 * math.pi * i / k) + x, (r1 + (r0 - r1) * j) * (1 + .020 * (1 if i % 4 in (1, 2) else -1)) * math.sin(2 * math.pi * i / k) + y, z + h * j) for j in (0, 1) for i in range(k)]; mesh('shade', v, [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], m or M['shade']); [tube('band', [(x + r * 1.012 * math.cos(a), y + r * 1.012 * math.sin(a), q) for a in np.linspace(0, 2 * math.pi, 49)[:-1]], .0028, M['dull'], cyclic=True, kind='POLY') for r, q in ((r1, z), (r0, z + h))]
def pendant(M, x, y, z, r=.26, h=.20):
    tube('cord', [(x, y, H), (x, y, z + h)], .003, M['black'], kind='POLY'); lathe('rose', [(0, 0), (.05, 0), (.05, -.012), (.012, -.03), (0, -.03)], (x, y, H), M['brass'], 32); pleats(M, x, y, z, r * .62, r, h, 84); lathe('bulb', [(0, h * .30), (.030, h * .38), (.040, h * .55), (.028, h * .74), (0, h * .8)], (x, y, z), M['bulb'], 28); [tube('spider', [(x, y, z + h * .97), (x + r * .62 * math.cos(a), y + r * .62 * math.sin(a), z + h * .99)], .0018, M['brass'], kind='POLY') for a in (0, 2.09, 4.19)]; return (x, y, z + h * .55)
def sconce(M, x, y, z, k=1.):
    """A lamp on the back wall."""
    lathe('rose', [(0, 0), (.040 * k, 0), (.040 * k, .008), (.016 * k, .020), (0, .020)], (x, y, z), M['brass'], 36, None, (R(90), 0, 0)); tube('arm', [(x, y, z), (x, y - .07 * k, z - .02), (x, y - .115 * k, z + .035), (x, y - .115 * k, z + .09 * k)], .006, M['brass']); pleats(M, x, y - .115 * k, z + .085 * k, .046 * k, .083 * k, .12 * k, 40); lathe('bulb', [(0, .10 * k), (.014 * k, .11 * k), (.018 * k, .14 * k), (.012 * k, .165 * k), (0, .17 * k)], (x, y - .115 * k, z), M['bulb'], 20); return (x, y - .115 * k, z + .14 * k)
def stool(M, x, y, m, h=.47):
    soft('seat', (.34, .34, .07), (x, y, h), m, 5., 24); lathe('under', [(0, 0), (.13, 0), (.13, .02), (0, .02)], (x, y, h - .055), M['walnut'], 40)
    for i in range(3): a = R(30 + 120 * i); tube('leg', [(x + .08 * math.cos(a), y + .08 * math.sin(a), h - .05), (x + .17 * math.cos(a), y + .17 * math.sin(a), .012)], .013, M['walnut'], kind='POLY')
    tube('ring', [(x + .135 * math.cos(a), y + .135 * math.sin(a), .16) for a in np.linspace(0, 2 * math.pi, 41)[:-1]], .006, M['brass'], cyclic=True, kind='POLY')
def leaves(M, x, y, z, n, size, spread, high, seed):
    rnd = random.Random(seed)
    for i in range(n):
        a, e = rnd.uniform(0, 6.283), rnd.uniform(.25, 1.) ** .8; s = size * rnd.uniform(.7, 1.15); r = spread * math.sqrt(rnd.random()) * e; q = z + high * e; p = (x + r * math.cos(a), y + r * math.sin(a), q); tube('stem', [(x, y, z), (x + r * .35 * math.cos(a), y + r * .35 * math.sin(a), z + (q - z) * .7), p], .0022, M['leafa'])
        v, f, k, w = [], [], 10, 5
        for g in range(k + 1):
            t = g / k; b = .24 * math.sin(math.pi * t ** .8) ** .9
            for j in range(-w, w + 1): c = j / w; v.append((s * t, s * b * c, s * (-.42 * t * t + .20 * b * abs(c) ** 1.4)))
        q2 = 2 * w + 1; f = [(g * q2 + j, (g + 1) * q2 + j, (g + 1) * q2 + j + 1, g * q2 + j + 1) for g in range(k) for j in range(2 * w)]; mesh('leaf', v, f, M['leafa'] if rnd.random() < .6 else M['leafb'], True, loc=p, rot=(R(rnd.uniform(-25, 25)), R(rnd.uniform(-35, 20)), a + rnd.uniform(-.5, .5)))
def pot(M, x, y, z, r, m): lathe('pot', [(0, 0), (r * .70, 0), (r * .98, r * 1.5), (r * 1.08, r * 1.52), (r * 1.08, r * 1.78), (r * .96, r * 1.78), (r * .92, r * 1.55), (0, r * 1.5)], (x, y, z), m, 56)
def mirror(M, x, y, z, r):
    lathe('rim', [(r - .012, 0), (r + .012, 0), (r + .016, .012), (r + .004, .026), (r - .010, .020), (r - .012, 0)], (x, y, z), M['brass'], 96, None, (R(90), 0, 0)); lathe('mirror', [(0, .008), (r - .010, .008)], (x, y, z), plain('mirror', '#F4F4F2', .015, 1.), 96, None, (R(90), 0, 0))
def shelf(M, x0, x1, y, z, d=.17, m=None):
    slab('shelf', x0, x1, y - d, y, z - .022, z, m or M['walnut'], .004); [tube('bracket', [(x, y, z - .14), (x, y - d * .75, z - .025), (x, y, z - .025)], .006, M['brass'], kind='POLY') for x in (x0 + .07, x1 - .07)]
def rug(M, x, y, w, l, a, b):
    m, t, bs = principled('rug', hexa(a), .97, Sheen_Weight=.4); p = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(world_pos(t), p.inputs[0]); q = node(t, 'ShaderNodeMath', operation='PINGPONG'); t.links.new(p.outputs[1], q.inputs[0]); q.inputs[1].default_value = .11; s = ramp(t, q.outputs[0], [(.0, hexa(a)), (.074, hexa(b))]); s.color_ramp.interpolation = 'CONSTANT'; t.links.new(s.outputs['Color'], bs.inputs['Base Color']); g = noise(t, world_pos(t), 260, 3, .7); bump(t, bs, g.outputs['Fac'], .8, .006); box('rug', (w, l, .012), (x, y, .007), m, .004, 2)
    rnd = random.Random(4); [tube('fringe', [(x - w / 2 + (i + .5) * w / 70, y + s * l / 2, .008), (x - w / 2 + (i + .5) * w / 70 + rnd.uniform(-.006, .006), y + s * (l / 2 + .045), .004)], .0022, M['sheet'], kind='POLY') for i in range(70) for s in (-1, 1)]

# ---------- light ----------
def area(at, size, power, color, look, camera=False, glossy=False):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = color; o = bpy.data.objects.new('a', l); o.location = at; o.rotation_euler = Vector(look).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = camera; o.visible_glossy = glossy; bpy.context.scene.collection.objects.link(o); return o
def point(at, power, color, r=.03): l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); o.location = at; o.visible_glossy = False; bpy.context.scene.collection.objects.link(o); return o
def world(c, k):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = tuple(c) + (1,); b.inputs[1].default_value = k
def daylight(M, win, sun, power=46, beam=3.2):
    """The sky in the window, and the sun through it. sun: the way it goes."""
    y1 = WALL + D; u, z = win['mid'], (win['low'] + win['high']) / 2; size = (win['wide'], win['high'] - win['low'])
    if win['on'] == 'back': at, look, card = (u, y1 + .16, z), (0, -1, -.15), [(-3, y1 + 1.2, -1), (3, y1 + 1.2, -1), (3, y1 + 1.2, 4), (-3, y1 + 1.2, 4)]
    else: s = -1 if win['on'] == 'left' else 1; at, look, card = (s * (W / 2 + .16), u, z), (-s, 0, -.15), [(s * (W / 2 + 1.2), -1, -1), (s * (W / 2 + 1.2), 5, -1), (s * (W / 2 + 1.2), 5, 4), (s * (W / 2 + 1.2), -1, 4)]
    area(at, size, power, (.86, .93, 1.), look); mesh('outside', card, [(0, 1, 2, 3)], M['outside']); M['outside'].node_tree.nodes['Emission'].inputs[1].default_value = 3.2
    for o in bpy.data.objects:
        if o.name.startswith('outside'): o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = beam; l.angle = R(1.1); l.color = (1., .90, .76); o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(sun).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)

ROOMS = {
    'leaf': dict(win=dict(on='left', mid=1.92, wide=.95, low=.92, high=2.12), sun=(.78, -.26, -.55)), 'trellis': dict(win=dict(on='right', mid=2.05, wide=.85, low=.92, high=2.12), sun=(-.80, -.30, -.55)),
    'ripple': dict(win=dict(on='left', mid=2.25, wide=.80, low=1.10, high=2.12), sun=(.78, -.12, -.60)), 'ticking': dict(win=dict(on='back', mid=0, wide=.86, low=.98, high=2.12), sun=(.30, -.72, -.62)) }
def build(kind, on):
    bpy.ops.wm.read_factory_settings(use_empty=True); M = materials(kind); q = ROOMS[kind]; y1 = WALL + D; x1 = W / 2; bulbs = []
    shell(M, kind, q['win']); slab('carpet', -3, 3, -2.6, -.012, -.02, .006, M['carpet'], 0)
    if kind == 'ripple': tiles_floor(-x1, x1, WALL, y1, plain('ta', '#F2EDE0', .22, Coat_Weight=.3), plain('tb', C['ink'], .22, Coat_Weight=.3), .1967)
    else: boards(-x1, x1, WALL, y1, M['floor'] if kind != 'trellis' else M['walnut'], 'y', .118, 7)
    if kind == 'ripple':                                             # tiles as high as the hand, a brass shower on the back wall, salt, towels
        tl = m_tile('tl', hexa('#F4EFE1'), hexa('#EDE7D6'), hexa('#C9C2B0'), .10)
        for a in ((-x1, x1, y1 - .012, y1), (-x1, -x1 + .012, WALL, y1), (x1 - .012, x1, WALL, y1)): slab('tiles', *a, 0, 1.10, tl); 
        slab('cap', -x1, x1, y1 - .026, y1, 1.10, 1.135, M['green'], .006); slab('cap', -x1, -x1 + .026, WALL, y1, 1.10, 1.135, M['green'], .006); slab('cap', x1 - .026, x1, WALL, y1, 1.10, 1.135, M['green'], .006)
        fallen_m = terry('tw', '#CBBFE8'); table(M, -.04, 1.98, fallen_m); tube('rail', [(-.62, y1 - .05, 1.62), (-.62, y1 - .05, 2.02), (-.62, y1 - .12, 2.10), (-.62, y1 - .34, 2.10)], .010, M['brass']); lathe('rose', [(0, 0), (.105, 0), (.108, .008), (.03, .022), (.012, .05), (0, .05)], (-.62, y1 - .34, 2.045), M['brass'], 56); [lathe('tap', [(0, 0), (.030, 0), (.030, .010), (.012, .016), (.012, .045), (.030, .050), (.030, .062), (0, .064)], (x, y1 - .012, 1.60), M['brass'], 32, None, (R(90), 0, 0)) for x in (-.70, -.54)]; box('bar', (.24, .02, .02), (-.62, y1 - .05, 1.60), M['brass'], .006, 2)
        shelf(M, .22, 1.02, y1 - .01, 1.52); bowl(M, .37, y1 - .10, 1.52, .070, M['china'], M['salt'], .62); bowl(M, .55, y1 - .10, 1.52, .055, M['green'], M['salt'], .62); [bottle(M, x, y1 - .09, 1.52, r, h, M['glass'], M['brass']) for x, r, h in ((.70, .030, .17), (.79, .026, .21), (.885, .032, .15))]
        cabinet(M, x1 - .22, 1.55, .52, .34, .72, painted('cab', C['ink']), -1); towels(M, x1 - .24, 1.62, .741, 4, [M['white'], fallen_m], .26, .30, 90); bulbs = [table_lamp(M, x1 - .24, 1.36, .741, M['china'], .82)]; stool(M, -.74, 1.10, linen('st', C['vermilion']))
        bulbs.append(sconce(M, .62, y1 - .002, 1.86, 1.1))
    else:
        panelling(M, -x1, x1, 'x', y1, -1); panelling(M, WALL, y1, 'y', -x1, 1); panelling(M, WALL, y1, 'y', x1, -1)
    if kind == 'leaf':
        table(M, .10, 2.02, linen('throw', C['ink'], .6, 420)); bulbs = [pendant(M, .10, 1.95, 1.86, .27, .20)]; rug(M, .05, .98, 1.10, .62, '#EFE7D6', '#15392C')
        cabinet(M, x1 - .24, 2.62, .52, .34, .70, painted('cab', '#E9E2F5'), -1); towels(M, x1 - .25, 2.72, .721, 4, M['white'], .26, .28, 90); bottle(M, x1 - .25, 2.47, .721, .030, .17, M['glass'], M['brass']); bowl(M, x1 - .30, 2.40, .721, .05, M['china'], M['stone'])
        stool(M, -.62, 1.36, linen('st', '#CBBFE8')); pot(M, -.90, 3.08, 0, .15, M['clay']); leaves(M, -.90, 3.08, .24, 30, .26, .30, .85, 6)
    if kind == 'trellis':
        table(M, -.10, 2.02, linen('throw', C['yellow'], .6, 420)); mirror(M, -.10, y1 - .003, 1.60, .24); bulbs = [sconce(M, -.52, y1 - .002, 1.52, 1.15), sconce(M, .32, y1 - .002, 1.52, 1.15)]
        cabinet(M, x1 - .24, 1.30, .50, .34, .70, painted('cab', '#1C4637'), -1); bulbs.append(table_lamp(M, x1 - .26, 1.18, .721, M['yellow'], .9)); towels(M, x1 - .25, 1.40, .721, 3, linen('tv', '#CBBFE8'), .24, .24, 90)
        stool(M, .52, 1.02, linen('st', C['vermilion'])); pot(M, .86, 3.08, 0, .15, M['china']); leaves(M, .86, 3.08, .24, 34, .24, .30, .95, 9)
    if kind == 'ticking':
        for s in (-1, 1): table(M, s * .60, 2.06, linen('throw%d' % s, C['vermilion'], .6, 420), roll=True); bulbs.append(sconce(M, s * .72, y1 - .002, 1.62, 1.15))
        rug(M, 0, 1.55, .42, 1.9, '#EDC44B', '#FFFDF6'); lathe('side', [(0, 0), (.10, 0), (.10, .012), (.014, .03), (.014, .50), (.15, .512), (.15, .53), (0, .53)], (0, 3.18, 0), M['walnut'], 56); pot(M, 0, 3.18, .53, .062, M['china']); leaves(M, 0, 3.18, .62, 22, .15, .15, .32, 12)
    daylight(M, q['win'], q['sun'], 30 if kind != 'ticking' else 26, 2.2 if kind != 'ticking' else 1.2); warm = (1., .71, .40)
    if on: M['bulb'].node_tree.nodes['Emission'].inputs[1].default_value = 34.; [point((a[0], a[1], a[2]), 30 if len(bulbs) == 1 else 20, warm, .02) for a in bulbs]
    for o in bpy.data.objects:
        if o.name.startswith('bulb'): o.visible_shadow = False       # the lamp stands inside its bulb
    quad('opposite', (-6, -4.6, -.1), (6, -4.6, -.1), (6, -4.6, 3.4), (-6, -4.6, 3.4), M['wall'])             # what the mirror sees
    area((0, -3.2, 2.7), (3.0, 1.6), 58, (1., .985, .97), (0, 2.6, -1.35)); world((.92, .94, 1.), .06)
    return M

def picture(out, wide, spp, threads=4):
    s = bpy.context.scene; c = bpy.data.cameras.new('eye'); o = bpy.data.objects.new('eye', c); s.collection.objects.link(o); s.camera = o; o.location = EYE; o.rotation_euler = (R(90), 0, 0); c.sensor_fit = 'HORIZONTAL'; c.angle_x = 2 * math.atan(CELL / 2 / -EYE[1]); tall = TOP - LOW; c.shift_y = ((LOW + TOP) / 2 - EYE[2]) / CELL; c.clip_end = 60
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = wide, round(wide * tall / CELL), 100; cycles(spp, 9); k = s.cycles; k.use_adaptive_sampling = True; k.adaptive_threshold = .012; k.use_light_tree = True; k.transparent_max_bounces = 16; k.sample_clamp_indirect = 8; s.render.threads_mode = 'FIXED'; s.render.threads = threads; s.view_settings.exposure = .72; i = s.render.image_settings
    i.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'
    if out.endswith('.exr'): i.color_depth = '16'; i.exr_codec = 'DWAA'
    s.render.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out, flush=True)
if __name__ == '__main__':
    kind, on, out, wide, spp = sys.argv[1], sys.argv[2] == 'on', os.path.abspath(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); build(kind, on); picture(out, wide, spp, int(sys.argv[6]) if len(sys.argv) > 6 else 4)
