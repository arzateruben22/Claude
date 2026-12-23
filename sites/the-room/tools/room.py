"""Damson: the dining room, modelled. One unit of the plan in shop.js is 1.75 cm. x right, y up the page (toward the street), z up, metres.
The small helpers (materials, boxes, turned shapes, tubes) come from Layover's tools next door."""
import os, sys, re
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../../timetable/tools'))
from scene import *
import numpy as np, warnings
warnings.filterwarnings('ignore', category=DeprecationWarning)
HERE = os.path.dirname(os.path.abspath(__file__))                # the helpers have a HERE of their own
U, CX, CY = .0175, 180, 250                                      # metres in a unit; the middle of the plan, under the eye
EYE, CUT = 14.0, 1.5                                             # how high the eye is; the walls are cut here, and the page is the cut
CLOTH = os.environ.get('DAMSON_CLOTH', 'cloth')
L, T, RT, B = 8, 8, 352, 492                                     # the walls' inner faces, in units
WINDOWS = [(78, 132), (158, 212), (238, 292)]; DOOR = (20, 62); DEEP = 18
X = lambda x: (x - CX) * U
Y = lambda y: (CY - y) * U

def plan():
    """The tables, from shop.js: id -> x, y, w, h, chairs."""
    t = open(os.path.join(HERE, '..', 'shop.js')).read()
    return {int(n): tuple(float(v) for v in xy.split(',')) + (c,) for n, xy, c in re.findall(r'table\((\d+), "[^"]*", \d+, \d+, ([\d., ]+), "(\w+)"\)', t)}

# ---------- materials ----------
def plain(name, h, rough=.5, metal=0., **v): return principled(name, hexa(h) if isinstance(h, str) else h, rough, metal, **v)[0]
def velvet(name, h):
    m, t, b = principled(name, hexa(h), .82, Sheen_Weight=.55, Sheen_Roughness=.35); b.inputs['Sheen Tint'].default_value = tuple(min(1, c * 2.2 + .12) for c in hexa(h)[:3]) + (1,)
    p = world_pos(t); n = noise(t, p, 9, 3, .6); f = noise(t, p, 420, 1); t.links.new(mix(t, ramp(t, n.outputs['Fac'], [(.3, (0, 0, 0, 1)), (.75, (1, 1, 1, 1))]).outputs['Color'], tuple(c * .72 for c in hexa(h)[:3]) + (1,), tuple(c * 1.18 for c in hexa(h)[:3]) + (1,)), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .25, .002); return m
def linen(name, h, crease=True):
    """Washed linen: a weave you only see up close, and the folds it was ironed into."""
    m, t, b = principled(name, hexa(h), .9, Sheen_Weight=.12); tc = node(t, 'ShaderNodeTexCoord'); o = tc.outputs['Object']; n = noise(t, o, 16, 4, .6); w = noise(t, o, 520, 1)
    t.links.new(mix(t, ramp(t, n.outputs['Fac'], [(.3, (0, 0, 0, 1)), (.7, (1, 1, 1, 1))]).outputs['Color'], tuple(c * .93 for c in hexa(h)[:3]) + (1,), hexa(h)), b.inputs['Base Color'])
    h_ = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(w.outputs['Fac'], h_.inputs[0]); h_.inputs[1].default_value = .10; t.links.new(n.outputs['Fac'], h_.inputs[2]); last = h_.outputs[0]
    if crease:
        sep = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(o, sep.inputs[0])
        for i in (0, 1):
            pp = node(t, 'ShaderNodeMath', operation='PINGPONG'); t.links.new(sep.outputs[i], pp.inputs[0]); pp.inputs[1].default_value = .19
            mr = node(t, 'ShaderNodeMapRange'); t.links.new(pp.outputs[0], mr.inputs[0]); mr.inputs[1].default_value = 0; mr.inputs[2].default_value = .006; mr.inputs[3].default_value = .55; mr.inputs[4].default_value = 0
            a = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(last, a.inputs[0]); t.links.new(mr.outputs[0], a.inputs[1]); last = a.outputs[0]
    bump(t, b, last, .5, .004); return m
def clear_glass(name, h='#FFFFFF', rough=0., thin=False):
    """Glass that lets light through to what stands under it, without the cost of real caustics."""
    m, t, b = principled(name, hexa(h), rough, Transmission_Weight=1., IOR=1.12 if thin else 1.45); out = t.nodes['Material Output']; lp = node(t, 'ShaderNodeLightPath'); tr = node(t, 'ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = tuple(.35 + .62 * c for c in hexa(h)[:3]) + (1,); mx = node(t, 'ShaderNodeMixShader')
    t.links.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0]); return m
def glow(name, color, k):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = k; o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
def marble(name, base, vein, scale=1.5, rough=.12):
    m, t, b = principled(name, hexa(base), rough, Coat_Weight=.3, Coat_Roughness=.04); p = world_pos(t); w = noise(t, p, scale, 9, .58); w.inputs['Distortion'].default_value = .9; d = node(t, 'ShaderNodeMath', operation='SUBTRACT'); t.links.new(w.outputs['Fac'], d.inputs[0]); d.inputs[1].default_value = .5; a = node(t, 'ShaderNodeMath', operation='ABSOLUTE'); t.links.new(d.outputs[0], a.inputs[0])
    cl = noise(t, p, scale * 2.1, 3); t.links.new(mix(t, ramp(t, a.outputs[0], [(.0, (.95,) * 3 + (1,)), (.010, (.42,) * 3 + (1,)), (.030, (.10,) * 3 + (1,)), (.11, (0, 0, 0, 1))]).outputs['Color'], mix(t, cl.outputs['Fac'], tuple(c * .55 for c in hexa(base)[:3]) + (1,), tuple(c * 1.5 for c in hexa(base)[:3]) + (1,)), hexa(vein)), b.inputs['Base Color']); return m
def parquet(name, tones):
    m, t, b = principled(name, (.1, .05, .03, 1), .34, Coat_Weight=.35, Coat_Roughness=.22); at = node(t, 'ShaderNodeAttribute'); at.attribute_name = 'tone'; uv = node(t, 'ShaderNodeUVMap'); mp = node(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3.2, 46, 1); t.links.new(uv.outputs[0], mp.inputs[0])
    g = noise(t, mp.outputs[0], 1.4, 6, .66); g.inputs['Distortion'].default_value = .9; f = noise(t, world_pos(t), 1.1, 3, .6)
    t.links.new(mix(t, ramp(t, g.outputs['Fac'], [(.28, (.38,) * 3 + (1,)), (.5, (.95,) * 3 + (1,)), (.74, (1.42,) * 3 + (1,))]).outputs['Color'], (0, 0, 0, 1), at.outputs['Color']), b.inputs['Base Color'])
    r = ramp(t, f.outputs['Fac'], [(.3, (.26,) * 3 + (1,)), (.72, (.46,) * 3 + (1,))]); t.links.new(r.outputs['Color'], b.inputs['Roughness']); bump(t, b, g.outputs['Fac'], .10, .0016); return m

def materials():
    M = dict(floor=parquet('floor', None), wall=m_plaster('wall', hexa('#6B1D2E')), dado=plain('dado', '#4A1220', .34, Coat_Weight=.25, Coat_Roughness=.15), base=plain('base', '#2B0A12', .4),
        cloth=linen('cloth', '#F2ECE1'), napkin=linen('napkin', '#C98E88', False), velvet=velvet('velvet', '#6C2149'), leather=m_leather('leather', hexa('#54162B')), walnut=m_wood('walnut', hexa('#5A3020')), bent=m_wood('bent', hexa('#3B1C12')), pale=m_wood('pale', hexa('#B98A5A')),
        brass=plain('brass', '#C9A055', .22, 1.), copper=plain('copper', '#C8703F', .24, 1.), steel=plain('steel', '#C9CCCD', .36, 1.), black=plain('black', '#141213', .42), iron=plain('iron', '#1B1A1B', .55, .6), china=plain('china', '#F4F1EA', .12, Coat_Weight=.6), sill=m_plaster('sill', hexa('#D9D2C4')),
        green=marble('green', '#1F4032', '#C9D8C0'), glass=clear_glass('glass', thin=False), wine=plain('wine', '#4A0716', .02, Transmission_Weight=.75, IOR=1.33), paper=plain('paper', '#EFE9DA', .8), mat=plain('mat', '#17110F', .9), coir=plain('coir', '#6A4A2C', .97), lemon=plain('lemon', '#E3B72C', .42),
        leaf=plain('leaf', '#3E5B32', .5, Coat_Weight=.15), leaf2=plain('leaf2', '#5C7842', .52, Coat_Weight=.1), stem=plain('stem', '#4B3A28', .8), clay=plain('clay', '#A6604A', .85), soil=plain('soil', '#1C130E', 1.), street=m_plaster('street', hexa('#6E6A66')), page=plain('page', '#6B1D2E', 1.), tile=m_tile('tile', hexa('#D8CFC0'), hexa('#C9BEAC'), hexa('#7C7266'), .11))
    for n, h in (('amber', '#7A3A0C'), ('olive', '#2C3A14'), ('ruby', '#4E0A16'), ('white', '#E9EEE8'), ('honey', '#B9741C')): M[n] = clear_glass(n, h)
    cane, t, b = principled('cane', hexa('#C39A5E'), .55); tc = node(t, 'ShaderNodeTexCoord'); ch = node(t, 'ShaderNodeTexChecker'); mp = node(t, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, R(45)); mp.inputs['Scale'].default_value = (72,) * 3; t.links.new(tc.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], ch.inputs[0]); ch.inputs[1].default_value = hexa('#D2AC70'); ch.inputs[2].default_value = hexa('#7E5526'); ch.inputs[3].default_value = 1; t.links.new(ch.outputs[0], b.inputs[0]); M['cane'] = cane
    sh = bpy.data.materials.new('shade'); sh.use_nodes = True; t = sh.node_tree; t.nodes.clear(); d, tr, mx, o = (t.nodes.new(k) for k in ('ShaderNodeBsdfDiffuse', 'ShaderNodeBsdfTranslucent', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial')); d.inputs[0].default_value = hexa('#EBD9BD'); tr.inputs[0].default_value = hexa('#F2C78C'); mx.inputs[0].default_value = .55; t.links.new(d.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); M['shade'] = sh
    return M

# ---------- the building ----------
def slab(name, x0, x1, y0, y1, z0, z1, m, r=0., seg=3):
    """A box given in units of the plan, and metres up."""
    a, b_, c, d = X(x0), X(x1), Y(y1), Y(y0); return box(name, (b_ - a, d - c, z1 - z0), ((a + b_) / 2, (c + d) / 2, (z0 + z1) / 2), m, r, seg)
def herringbone(m, x0, x1, y0, y1, seed=3):
    r = np.random.default_rng(seed); W, n = .072, 6; q = math.sqrt(.5); v, f, c, uv = [], [], [], []; tones = [np.array(hexa(h)[:3]) for h in ('#54351F', '#634226', '#452A1A', '#704C2C', '#5A3A28', '#7C5836')]
    N = int(12 / W / n) + 2
    for j in range(-N, N + 1):
        for i in range(-200, 201):
            for up in (0, 1):
                a0, b0 = i + j * n, i - j * n; s, e = ((a0, b0), (a0 + n, b0 + 1)) if not up else ((a0, b0 + 1), (a0 + 1, b0 + n + 1)); mx, my = (s[0] + e[0]) / 2 * W, (s[1] + e[1]) / 2 * W; wx, wy = q * (mx - my), q * (mx + my)
                if not (X(x0) - .3 < wx < X(x1) + .3 and Y(y1) - .3 < wy < Y(y0) + .3): continue
                g = .0011; z = r.normal(0, .00035, 4); k = len(v); t = tones[r.integers(6)] * r.uniform(.72, 1.25); off = r.uniform(0, 50, 2)
                for h, (a, b) in enumerate(((s[0] * W + g, s[1] * W + g), (e[0] * W - g, s[1] * W + g), (e[0] * W - g, e[1] * W - g), (s[0] * W + g, e[1] * W - g))): v.append((q * (a - b), q * (a + b), float(z[h]))); uv.append((a + off[0], b + off[1]) if not up else (b + off[0], a + off[1]))
                f.append((k, k + 1, k + 2, k + 3)); c += [(*t, 1.)] * 4
    o = mesh('floor', v, f, m); me = o.data; at = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array(c, np.float32).ravel()); lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', np.array(uv, np.float32).ravel()); return o

def shell(M):
    herringbone(M['floor'], L, RT, T - DEEP, B); slab('under', L - 4, RT + 4, T - DEEP, B + 4, -.05, -.004, M['black'])
    for n, a in (('left', (L - 3, L, T, B)), ('right', (RT, RT + 3, T, B)), ('foot', (L, RT, B, B + 3))): slab(n, *a, 0, CUT, M['wall'])
    edges = [L - 3, DOOR[0]] + [DOOR[1]] + [v for w in WINDOWS for v in w] + [RT + 3]
    for a, b in zip(edges[::2], edges[1::2]): slab('street', a, b, T - DEEP, T, 0, CUT, M['wall'])
    for a, b in WINDOWS:
        slab('under', a, b, T - DEEP, T, 0, .60, M['wall']); slab('sill', a - 1.5, b + 1.5, T - DEEP, T + 2.2, .60, .635, M['sill'], .006)
        for u in (a, (a + b) / 2 - .6, b - 1.2): slab('bar', u, u + 1.2, T - DEEP + 1, T - DEEP + 3, .635, CUT, M['black'])
        slab('rail', a, b, T - DEEP + 1, T - DEEP + 3, .635, .67, M['black']); slab('pane', a, b, T - DEEP + 1.8, T - DEEP + 2.1, .66, CUT, M['glass'])
        for k in range(3): pot(M, a + 9 + 18 * k + (k - 1) * 2, T - 7, .635, .055, k + int(a))
    for a, b, c, d in ((L, L + 1, T, B), (RT - 1, RT, T, B), (L, RT, B - 1, B), (DOOR[1], RT, T, T + 1)): slab('skirting', a, b, c, d, 0, .16, M['dado'])
    slab('step', DOOR[0], DOOR[1], T - DEEP, T, -.002, .012, M['sill']); slab('street', L - 60, RT + 60, T - DEEP - 70, T - DEEP, -.16, -.02, M['street']); slab('mat', DOOR[0] + 5, DOOR[1] - 3, T + 6, T + 31, 0, .018, M['coir'], .006)
    # the door stands open along the wall, glass in a wooden frame
    e = bpy.data.objects.new('leaf', None); bpy.context.scene.collection.objects.link(e); e.location = (X(DOOR[0]), Y(T), 0); e.rotation_euler.z = R(-84)
    for u, w in ((.04, .08), (.695, .08)): box('stile', (w, .045, CUT - .02), (u, 0, CUT / 2), M['walnut'], .004, parent=e)
    box('rail', (.6, .045, .3), (.36, 0, .16), M['walnut'], .004, parent=e); box('light', (.6, .008, 1.2), (.36, 0, .9), M['glass'], parent=e); lathe('knob', [(0, 0), (.02, 0), (.028, .02), (.028, .04), (0, .055)], (.69, .03, .98), M['brass'], 24, parent=e, rot=(R(-90), 0, 0))
    # the page itself: it hides everything outside, and lets the page's own colour through
    h = bpy.data.materials.new('hold'); h.use_nodes = True; t = h.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeHoldout'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs[0], o.inputs[0]); far = 260
    for q in ((L - far, L, T - far, B + far), (RT, RT + far, T - far, B + far), (L, RT, B, B + far), (L, RT, T - far, T - DEEP)): slab('page', *q, CUT, CUT + .002, h)
    for a, b in zip(edges[::2], edges[1::2]): slab('page', max(a, L), min(b, RT), T - DEEP, T, CUT, CUT + .002, h)

# ---------- what grows ----------
def leaves(M, x, y, z, n, size, spread, high, seed, mats=('leaf', 'leaf2')):
    r = np.random.default_rng(seed); v, f = {k: [] for k in mats}, {k: [] for k in mats}
    for i in range(n):
        a = i * 2.39996 + r.normal(0, .3); d = spread * math.sqrt((i + .5) / n) * r.uniform(.7, 1.1); h = high * (1 - .55 * (d / spread) ** 2) * r.uniform(.6, 1.05); w = size * r.uniform(.7, 1.25); k = mats[i % len(mats)]; V, F = v[k], f[k]
        c = Vector((x + d * math.cos(a), y + d * math.sin(a), z + h)); out = Vector((math.cos(a + r.normal(0, .5)), math.sin(a + r.normal(0, .5)), -r.uniform(.05, .8))).normalized(); s = out.cross(Vector((0, 0, 1))).normalized(); up = s.cross(out); i0 = len(V)
        for q, wide, sag in ((-.5, .02, 0), (-.25, .30, .03), (.05, .38, .02), (.3, .24, -.04), (.55, .01, -.14)): m = c + out * w * q + up * w * sag; V += [tuple(m - s * w * wide * .55 + up * w * wide * .16), tuple(m), tuple(m + s * w * wide * .55 + up * w * wide * .16)]
        F += [tuple(i0 + 3 * j + b for b in p) for j in range(4) for p in ((0, 1, 4, 3), (1, 2, 5, 4))]
    for k in mats: mesh('leaves', v[k], f[k], M[k], True)
def pot(M, x, y, z, r, seed):
    px, py = X(x), Y(y); lathe('pot', [(0, 0), (r * .74, 0), (r, r * 1.5), (r * .9, r * 1.5), (r * .84, r * 1.3), (0, r * 1.3)], (px, py, z), M['clay'], 28); leaves(M, px, py, z + r * 1.3, 26, .052, r * 1.25, .09, seed)
def big_plant(M, x, y, seed, r=.19, n=70, size=.24, spread=.40, high=.95):
    px, py = X(x), Y(y); lathe('pot', [(0, 0), (r * .8, 0), (r, .34), (r * .92, .345), (r * .88, .31), (0, .31)], (px, py, 0), M['china'], 40); lathe('soil', [(0, .312), (r * .89, .312)], (px, py, 0), M['soil'], 24); rr = random.Random(seed)
    for i in range(6): a = i * 1.05 + seed; tube('stem', [(px + .03 * math.cos(a), py + .03 * math.sin(a), .3), (px + .1 * math.cos(a), py + .1 * math.sin(a), .6), (px + .2 * math.cos(a), py + .2 * math.sin(a), .3 + high * .8)], .008, M['stem'])
    leaves(M, px, py, .32, n, size, spread, high, seed)

# ---------- seats and tables ----------
def bistro(M, x, y, turn, loc=None):
    """A bentwood chair with a cane seat. Its back is on the left, and it faces right."""
    e = bpy.data.objects.new('chair', None); e.location = (*((X(x), Y(y)) if loc is None else loc), 0); e.rotation_euler = (0, 0, R(turn)); bpy.context.scene.collection.objects.link(e); W = M['bent']
    lathe('ring', [(.162, .452), (.168, .444), (.196, .444), (.206, .455), (.206, .468), (.196, .479), (.170, .479), (.162, .470), (.162, .452)], (0, 0, 0), W, 64, parent=e); lathe('cane', [(0, .466), (.10, .467), (.166, .472)], (0, 0, 0), M['cane'], 48, parent=e)
    back = [(-.165, -.150, .462), (-.200, -.172, .66), (-.232, -.130, .85), (-.246, 0, .905), (-.232, .130, .85), (-.200, .172, .66), (-.165, .150, .462)]; tube('hoop', back, .0145, W, e); tube('inner', [(-.172, -.078, .465), (-.202, -.090, .62), (-.226, -.055, .765), (-.232, 0, .795), (-.226, .055, .765), (-.202, .090, .62), (-.172, .078, .465)], .0095, W, e)
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)): tube('leg', [(sx * .14, sy * .13, .455), (sx * .165, sy * .15, .22), (sx * .19, sy * .175, 0)], .0125, W, e)
    tube('hoop2', [(.150 * math.cos(a), .150 * math.sin(a), .235) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], .008, W, e, cyclic=True); return e
def stool(M, x, y):
    px, py = X(x), Y(y); lathe('top', [(0, .795), (.10, .795), (.155, .788), (.186, .770), (.196, .748), (.190, .728), (.17, .722), (0, .722)], (px, py, 0), M['leather'], 56); lathe('band', [(.190, .722), (.199, .726), (.199, .744), (.190, .746)], (px, py, 0), M['brass'], 56); lathe('button', [(0, .803), (.010, .801), (.014, .795)], (px, py, 0), M['leather'], 20)
    for i in range(8): a = math.pi * i / 4; tube('seam', [(px + .012 * math.cos(a), py + .012 * math.sin(a), .797), (px + .10 * math.cos(a), py + .10 * math.sin(a), .797), (px + .188 * math.cos(a), py + .188 * math.sin(a), .766)], .0028, M['leather'])
    lathe('post', [(0, 0), (.20, 0), (.205, .012), (.19, .022), (.035, .04), (.024, .07), (.024, .72)], (px, py, 0), M['brass'], 48); tube('foot', [(px + .165 * math.cos(a), py + .165 * math.sin(a), .27) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], .010, M['brass'], cyclic=True)
def channels(M, a, b, wall, side, high=.98):
    """The back of a bench: velvet sewn into upright channels. It runs from a to b along the wall."""
    long = abs(b - a) * U; n = max(1, round(long / .115)); per = 10; prof = [(.105, .43, 1), (.128, .56, 1), (.130, .74, 1), (.124, .85, 1), (.106, .92, .9), (.076, .955, .8), (.040, .965, .5), (0, .962, .1)]; v, f = [], []; m = n * per + 1
    for i in range(m):
        s = i / (m - 1); d = .030 * abs(math.sin(math.pi * s * n)) ** .55
        for off, z, k in prof:
            q = off + d * k; zz = z * high / .965 + (d * .55 if off < .1 else 0); u = a + (b - a) * s
            v.append((X(wall) + q * side[0], Y(u) , zz) if side[0] else (X(u), Y(wall) + q * side[1], zz))
    w = len(prof); f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(m - 1) for j in range(w - 1)]; mesh('channels', v, f, M['velvet'], True)
def bench(M, x0, x1, y0, y1, wall, side, parts):
    slab('plinth', x0, x1, y0, y1, 0, .12, M['base']); slab('box', x0, x1, y0, y1, .12, .34, M['dado'], .008)
    along = side[0] != 0; a, b = (y0, y1) if along else (x0, x1)
    for i in range(parts):
        p, q = a + (b - a) * i / parts, a + (b - a) * (i + 1) / parts; sx, sy = ((x1 - x0) * U, (q - p) * U - .008) if along else ((q - p) * U - .008, (y1 - y0) * U); cx, cy = ((X(x0) + X(x1)) / 2, Y((p + q) / 2)) if along else (X((p + q) / 2), (Y(y0) + Y(y1)) / 2)
        soft('cushion', (sx, sy, .16), (cx, cy, .405), M['velvet'], 9, 26)
    channels(M, a, b, wall, side)
CLOTHS = {}
def cloth(kind, x, y, m, turn=0):
    if kind not in CLOTHS:
        d = np.load(os.path.join(CLOTH, kind + '.npz')); me = bpy.data.meshes.new(kind); me.from_pydata(d['v'].tolist(), [], d['f'].tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update(); CLOTHS[kind] = me
    o = bpy.data.objects.new('cloth', CLOTHS[kind].copy()); o.location = (x, y, 0); o.rotation_euler.z = R(turn); link(o, m); s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1; q = o.modifiers.new('t', 'SOLIDIFY'); q.thickness = .0016; return o
def lamp(M, x, y, z=.745, who='house'):
    """A small brass lamp with a pleated shade."""
    lathe('foot', [(0, 0), (.046, 0), (.048, .006), (.040, .012), (.010, .018), (.006, .03), (.006, .20), (0, .20)], (x, y, z), M['brass'], 40); n = 44; v, f = [], []; seg = n * 4
    for (r, h) in ((.082, .128), (.066, .182), (.050, .236)):
        for i in range(seg): a = 2 * math.pi * i / seg; q = r + .0032 * math.cos(n * a); v.append((q * math.cos(a), q * math.sin(a), h))
    for j in range(2):
        for i in range(seg): k = (i + 1) % seg; f.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    mesh('shade', v, f, M['shade'], True, loc=(x, y, z)); lathe('bulb', [(0, .165), (.012, .168), (.018, .182), (.012, .196), (0, .199)], (x, y, z), BULB[who], 20)
    tube('ring', [(x + .050 * math.cos(a), y + .050 * math.sin(a), z + .236) for a in np.linspace(0, 2 * math.pi, 9)[:-1]], .0022, M['brass'], cyclic=True)
def wineglass(M, x, y, z=.745, wine=False):
    lathe('glass', [(0, 0), (.034, 0), (.034, .002), (.006, .007), (.0038, .02), (.0038, .085), (.012, .095), (.034, .118), (.041, .15), (.036, .20), (.0345, .20), (.0392, .15), (.0325, .1195), (.010, .098), (0, .096)], (x, y, z), M['glass'], 40)
    if wine: lathe('wine', [(0, .0985), (.010, .0995), (.0318, .1205), (.0372, .138), (0, .138)], (x, y, z), M['wine'], 32)
def setting(M, x, y, turn, z=.746):
    """Napkin, fork and knife. It faces the way the chair does."""
    e = bpy.data.objects.new('place', None); e.location = (x, y, z); e.rotation_euler.z = R(turn); bpy.context.scene.collection.objects.link(e); soft('napkin', (.075, .175, .014), (0, 0, .006), M['napkin'], 8, 10, parent=e); box('fold', (.004, .170, .003), (.018, 0, .0135), M['napkin'], .001, 1, parent=e)
    box('fork', (.012, .16, .003), (-.010, .004, .0148), M['steel'], .0012, 1, parent=e)
def dine(M, n, t, rnd):
    x, y, w, h, chairs = t; cx, cy = X(x + w / 2), Y(y + h / 2); hw, hh = w * U / 2, h * U / 2; is_round = chairs == 'lrtb'; big = w > 90; kind = 'round' if is_round else 'booth' if big else 'square'
    cloth(kind, cx, cy, M['cloth'], rnd.uniform(-1.4, 1.4) if not is_round else rnd.uniform(0, 360)); lathe('post', [(0, 0), (.20, 0), (.2, .02), (.03, .05), (.03, .70)], (cx, cy, 0), M['iron'], 32); seen = {}
    turn = dict(l=0, r=180, t=-90, b=90); d = .028
    for c in chairs:
        k = seen[c] = seen.get(c, 0) + 1; of = chairs.count(c); u = -hw + 2 * hw * k / (of + 1); p = dict(l=(-hw - d, 0), r=(hw + d, 0), t=(u, hh + d), b=(u, -hh - d))[c]; bistro(M, 0, 0, turn[c] + rnd.uniform(-5, 5), (cx + p[0] + rnd.uniform(-.008, .008), cy + p[1] + rnd.uniform(-.008, .008)))
    e = .052
    if big:
        for u in (-.6, 0, .6): setting(M, cx + u, cy - hh + e + .03, 90); wineglass(M, cx + u + .12, cy - hh + .19, wine=False)
        for k in (1, 2): u = -hw + 2 * hw * k / 3; setting(M, cx + u, cy + hh - e - .03, -90); wineglass(M, cx + u - .12, cy + hh - .19)
        setting(M, cx + hw - e - .03, cy, 180); wineglass(M, cx + hw - .19, cy + .12); LAMPS[n] = [(cx - .52, cy + .02), (cx + .52, cy + .02)]
    else:
        for c in ('lrtb' if is_round else 'lr'): p = dict(l=(-hw + e, 0), r=(hw - e, 0), t=(0, hh - e), b=(0, -hh + e))[c]; setting(M, cx + p[0], cy + p[1] - (.02 if c in 'lr' else 0), turn[c])
        for sx, sy in ((-1, .23), (1, .23)) + (((-1, -.24), (1, -.24)) if is_round else ()): wineglass(M, cx + sx * (.19 if sy > 0 or not is_round else .2) + rnd.uniform(-.01, .01), cy + sy * (1 if not is_round else .95) + rnd.uniform(-.01, .01))
        LAMPS[n] = [(cx, cy + (.235 if not is_round else .225))]
    for p in LAMPS[n]: lamp(M, *p, who=n)
LAMPS, BULB = {}, {}

# ---------- the bar and the kitchen ----------
def bottles(M, x, y0, y1, z, rnd, gap=4.9, r=(.031, .041), h=(.27, .335)):
    y = y0
    while y < y1:
        q = rnd.uniform(*r); m = M[rnd.choice(('amber', 'olive', 'ruby', 'white', 'honey', 'olive', 'amber', 'white'))]; bottle(M, X(x) + rnd.uniform(-.008, .008), Y(y), z, q, rnd.uniform(*h), m, M[rnd.choice(('black', 'brass', 'velvet', 'steel'))], neck=rnd.uniform(.32, .42)); y += gap * rnd.uniform(.92, 1.15)
def the_bar(M, rnd):
    a, b = 112, 388; slab('front', 277, 303, a + 2, b - 2, 0, 1.03, M['dado'], .006)
    for i in range(46): y = a + 5 + i * (b - a - 10) / 45; lathe('flute', [(.030, .10), (.030, .98)], (X(277), Y(y), 0), M['dado'], 14)
    slab('top', 272, 306, a - 2, b + 2, 1.03, 1.075, M['green'], .010, 4); tube('edge', [(X(271.4), Y(a), 1.05), (X(271.4), Y(b), 1.05)], .010, M['brass'], kind='POLY'); tube('rail', [(X(267), Y(a + 3), .20), (X(267), Y(b - 3), .20)], .018, M['brass'], kind='POLY')
    for y in (a + 6, (a + b) / 2, b - 6): tube('arm', [(X(267), Y(y), .20), (X(277), Y(y), .20)], .010, M['brass'], kind='POLY')
    for y in [140 + 44 * i for i in range(6)]:
        stool(M, 257, y); c = lathe('coaster', [(0, 0), (.046, 0), (.046, .004), (0, .004)], (X(281), Y(y), 1.075), M['paper'], 36); setting(M, X(287), Y(y + 11), 0, 1.076)
        wineglass(M, X(290), Y(y - 5), 1.075)
    for y in (150, 250, 350): lamp(M, X(299), Y(y), 1.075)
    slab('floor', 304, 334, a - 8, 404, 0, .012, M['mat'])
    for i in range(56): y = a - 5 + i * 5.1; slab('board', 308, 330.5, y, y + 4.1, .030, .052, M['pale'], .004, 2)
    for x in (312, 319, 326): slab('under', x, x + 2, a - 5, 400, .012, .030, M['walnut'])
    lathe('bowl', [(0, .012), (.05, .012), (.10, .055), (.108, .085), (.102, .085), (.09, .05), (0, .02)], (X(296), Y(178), 1.075), M['china'], 40)
    for i in range(6): lathe('lemon', [(0, -.04), (.012, -.034), (.026, -.016), (.029, 0), (.026, .016), (.012, .034), (0, .04)], (X(296) + .045 * math.cos(i * 1.05), Y(178) + .045 * math.sin(i * 1.05), 1.075 + .06 + (.03 if i % 2 else 0)), M['lemon'], 24, rot=(R(80), 0, i * 1.3))
    lathe('bucket', [(0, 0), (.075, 0), (.095, .20), (.10, .205), (.092, .20), (.074, .01), (0, .01)], (X(298), Y(228), 1.075), M['steel'], 44); bottle(M, X(298) + .02, Y(228), 1.10, .037, .30, M['olive'], M['brass'])
    for y in (312, 320, 328): bar_tap(M, 298, y)
    for i in range(5): lathe('tumbler', [(0, 0), (.032, 0), (.036, .09), (.0335, .09), (.03, .008), (0, .008)], (X(299) + (i % 2) * .045 - .02, Y(200 + i * 4.5), 1.075), M['glass'], 32)
    slab('cabinet', 332, RT, a - 8, 392, 0, .90, M['walnut'], .004); slab('ledge', 331, RT, a - 8, 392, .90, .925, M['green'], .004); slab('shelf', 342, RT, a - 4, 388, 1.185, 1.20, M['brass'], .003)
    slab('strip', 343, 351, a - 3, 387, 1.2005, 1.2015, STRIP[0]); slab('strip', 333.5, 341.5, a - 3, 387, .9255, .9265, STRIP[0])
    bottles(M, 347, a, 386, 1.202, rnd, 5.0, h=(.24, .29)); bottles(M, 337.4, a + 1, 384, .927, rnd, 5.6, h=(.22, .27))
STRIP = []
def bar_tap(M, x, y): lathe('tap', [(0, 0), (.028, 0), (.028, .01), (.014, .02), (.014, .24), (0, .25)], (X(x), Y(y), 1.075), M['brass'], 28); box('handle', (.09, .018, .018), (X(x) - .045, Y(y), 1.075 + .235), M['black'], .006); tube('spout', [(X(x), Y(y), 1.26), (X(x) - .05, Y(y), 1.27), (X(x) - .07, Y(y), 1.22)], .008, M['brass'])

def food(M, x, y, z, kind, rnd):
    lathe('plate', [(0, .010), (.085, .010), (.118, .020), (.134, .024), (.136, .021), (.118, .012), (.08, 0), (0, 0)], (x, y, z), M['china'], 64); z += .012; c = {k: plain('f' + k, h, r) for k, h, r in (('beet', '#6D0F2B', .25), ('orange', '#E8892B', .35), ('herb', '#5E7F33', .6), ('meat', '#6B3520', .45), ('sauce', '#4A0D14', .15), ('cream', '#EDE3CC', .6), ('gold', '#C98A35', .5), ('fish', '#E9D6BE', .5))} if 'fbeet' not in bpy.data.materials else {k: bpy.data.materials['f' + k] for k in ('beet', 'orange', 'herb', 'meat', 'sauce', 'cream', 'gold', 'fish')}
    disc = lambda r, h, m, q=0., t=(0, 0): lathe('slice', [(0, 0), (r, 0), (r, h), (0, h)], (x + t[0], y + t[1], z + q), c[m], 24, rot=(R(rnd.uniform(-9, 9)), R(rnd.uniform(-9, 9)), 0)); blob = lambda sx, sy, sz, m, t=(0, 0), a=0: soft('bit', (sx, sy, sz), (x + t[0], y + t[1], z + sz * .45), c[m], 2.8, 10, rot=(0, 0, R(a)))
    if kind == 0:
        for i in range(9): a = i * .7; disc(.024, .006, ('beet', 'orange', 'beet')[i % 3], .003 * (i % 3), (.045 * math.cos(a), .045 * math.sin(a)))
        for i in range(5): blob(.016, .016, .012, 'cream', (rnd.uniform(-.03, .03), rnd.uniform(-.03, .03)))
    elif kind == 1:
        blob(.12, .075, .034, 'gold', (-.01, .01), 25); disc(.05, .002, 'sauce', 0, (.02, -.03))
        for i in range(12): blob(.034, .015, .010, 'herb', (rnd.uniform(-.05, .07), rnd.uniform(-.06, -.01)), rnd.uniform(0, 180))
    elif kind == 2:
        blob(.105, .065, .03, 'meat', (0, .015), -15); disc(.055, .002, 'sauce', 0, (-.01, -.012))
        for i in range(7): blob(.022, .022, .018, 'gold', (.04 * math.cos(i), -.045 + .02 * math.sin(i * 2)))
    else:
        blob(.10, .05, .024, 'fish', (0, .01), 10)
        for i in range(9): blob(.016, .011, .010, 'cream', (rnd.uniform(-.06, .06), rnd.uniform(-.055, -.02)), i * 40)
        for i in range(5): blob(.03, .010, .008, 'herb', (rnd.uniform(-.04, .04), rnd.uniform(-.03, .04)), rnd.uniform(0, 180))
def the_kitchen(M, rnd):
    x0, y0 = 196, 404; slab('tiles', x0, RT, y0, B, 0, .010, M['tile']); slab('low', x0 - 3, x0 + 3, y0, B, 0, 1.08, M['wall']); slab('cap', x0 - 4.5, x0 + 4.5, y0 - 1, B, 1.08, 1.105, M['sill'], .005)
    slab('pass', x0, 330, y0 + 1, y0 + 21, 0, 1.03, M['dado'], .004); slab('steel', x0 - 3, 331, y0 - 1, y0 + 23, 1.03, 1.055, M['steel'], .004)
    for i, k in enumerate((1, 0, 3, 2)): food(M, X(218 + i * 27), Y(y0 + 9), 1.055, k, rnd)
    for i in range(3): lathe('stack', [(0, 0), (.11, 0), (.128, .010), (.128, .014), (0, .014)], (X(322), Y(y0 + 12), 1.055 + i * .014), M['china'], 48)
    slab('rail', x0 + 8, 322, y0 + 19.5, y0 + 21, 1.40, 1.415, M['steel'])
    for i in range(6): box('ticket', (.068, .002, .11), (X(214 + i * 16 + rnd.uniform(-2, 2)), Y(y0 + 20.9), 1.345), M['paper'], rot=(R(rnd.uniform(4, 14)), 0, 0))
    for x in (231, 264, 297): lathe('heat', [(.022, .17), (.030, .15), (.040, .10), (.078, .02), (.082, 0), (.078, .004), (.036, .10), (.02, .15)], (X(x), Y(y0 + 25), 1.28), M['copper'], 40); lathe('bulb', [(0, .012), (.02, .02), (.028, .045), (.02, .07), (0, .075)], (X(x), Y(y0 + 25), 1.285), HEAT[0], 20)
    slab('range', x0 + 6, 330, 470, B, .10, .90, M['iron'], .006); slab('hob', x0 + 6, 330, 470, B, .90, .915, M['black'], .003)
    for i in range(5):
        px, py = X(216 + i * 24), Y(481.5); lathe('burner', [(.030, .0), (.034, .006), (.030, .012), (0, .012)], (px, py, .915), M['iron'], 28)
        for k in range(4): a = k * math.pi / 2 + .785; box('grate', (.15, .010, .012), (px + .075 * math.cos(a), py + .075 * math.sin(a), .945), M['iron'], .003, 1, rot=(0, 0, a))
        if i != 3: lathe('flame', [(.036, .012), (.050, .020), (.062, .026)], (px, py, .915), FIRE[0], 40)
    pan = lambda x, y, r, m, h, turn: (lathe('pan', [(0, 0), (r * .86, 0), (r, h), (r * .965, h), (r * .84, .006), (0, .006)], (x, y, .955), m, 56), tube('handle', [(x + r * math.cos(turn), y + r * math.sin(turn), .955 + h * .8), (x + (r + .09) * math.cos(turn), y + (r + .09) * math.sin(turn), .99 + h), (x + (r + .19) * math.cos(turn), y + (r + .19) * math.sin(turn), 1.0 + h)], .009, M['iron']))
    pan(X(216), Y(481), .125, M['copper'], .055, 1.9); pan(X(240), Y(481), .115, M['iron'], .045, 1.2); lathe('pot', [(0, 0), (.125, 0), (.128, .17), (.134, .175), (.121, .17), (.118, .008), (0, .008)], (X(264), Y(481), .955), M['steel'], 56); lathe('stock', [(0, .13), (.119, .13)], (X(264), Y(481), .955), plain('stock', '#8A3B16', .08), 48); pan(X(312), Y(481), .12, M['copper'], .05, 2.4)
    for i in range(12): a = rnd.uniform(0, 6.28); d = rnd.uniform(0, .07); soft('m', (.034, .028, .018), (X(216) + d * math.cos(a), Y(481) + d * math.sin(a), .975), plain('fgold2', '#A4672B', .5) if i == 0 else bpy.data.materials['fgold2'], 2.6, 8, rot=(0, 0, a))
    for i in range(14): a = rnd.uniform(0, 6.28); d = rnd.uniform(0, .07); soft('g', (.05, .02, .012), (X(312) + d * math.cos(a), Y(481) + d * math.sin(a), .978), bpy.data.materials['fherb'], 2.6, 8, rot=(0, 0, a))
    soft('chop', (.13, .075, .03), (X(240), Y(481), .975), bpy.data.materials['fmeat'], 2.8, 12, rot=(0, 0, .6))
    slab('prep', 331, RT, y0 + 20, B, 0, .90, M['dado'], .004); slab('block', 331, RT, y0 + 20, B, .90, .94, M['pale'], .004); slab('board', 334, 349, y0 + 34, y0 + 60, .94, .962, M['walnut'], .006)
    for i in range(4): soft('onion', (.07, .07, .06), (X(337 + (i % 2) * 6), Y(y0 + 27 + (i // 2) * 5 - 2), .965), plain('onion', '#C79A72', .35) if i == 0 else bpy.data.materials['onion'], 2.2, 12)
    leaves(M, X(341), Y(y0 + 47), .965, 24, .045, .085, .03, 9); box('knife', (.03, .20, .003), (X(347), Y(y0 + 47), .965), M['steel'], .001, 1, rot=(0, 0, .15)); box('grip', (.024, .11, .018), (X(347) + .023, Y(y0 + 47) - .155, .97), M['black'], .005, 2, rot=(0, 0, .15))
    for i, h in enumerate(('#E8E0CF', '#7B2B1E')): lathe('tub', [(0, 0), (.05, 0), (.055, .06), (.05, .06), (.046, .04), (0, .04)], (X(341), Y(y0 + 68 + i * 8.5), .94), M['steel'], 32); lathe('in', [(0, .045), (.05, .045)], (X(341), Y(y0 + 68 + i * 8.5), .94), plain('tub%d' % i, h, .4), 24)
HEAT, FIRE = [], []

def build(seed=11):
    bpy.ops.wm.read_factory_settings(use_empty=True); rnd = random.Random(seed); np.random.seed(seed); M = materials(); BULB.clear(); BULB.update({k: glow('bulb%s' % k, (1., .80, .52), 0) for k in ['house', *range(1, 12)]}); STRIP[:] = [glow('strip', (1., .62, .28), 0)]; HEAT[:] = [glow('heat', (1., .42, .14), 0)]; FIRE[:] = [glow('fire', (.16, .36, 1.), 0)]
    CLOTHS.clear(); LAMPS.clear(); shell(M); tables = plan()
    bench(M, 8, 40, 116, 374, 8, (1, 0), 4); slab('divider', 8, 62, 377, 388, 0, .96, M['walnut'], .006); slab('soil', 10, 60, 379, 386, .90, .955, M['soil']); [leaves(M, X(14 + i * 7.2), Y(382.5), .95, 22, .15, .13, .20, 40 + i) for i in range(7)]
    bench(M, 8, 40, 393, 460, 8, (1, 0), 1); bench(M, 8, 152, 460, 492, 492, (0, 1), 3)
    for n, t in tables.items(): dine(M, n, t, rnd)
    the_bar(M, rnd); the_kitchen(M, rnd); big_plant(M, 24, 88, 3); big_plant(M, 332, 34, 8, .21, 84, .27, .44, 1.0)
    slab('buffet', 334, RT, 58, 98, 0, .86, M['walnut'], .006); lathe('vase', [(0, 0), (.05, 0), (.085, .09), (.075, .17), (.035, .23), (.042, .26), (.036, .26), (.028, .23), (0, .20)], (X(343), Y(70), .86), M['china'], 48); leaves(M, X(343), Y(70), 1.06, 30, .10, .16, .26, 21); [lathe('candle', [(0, 0), (.022, 0), (.022, .13), (0, .13)], (X(341 + k % 2 * 4), Y(84 + k * 5), .86), M['paper'], 24) for k in range(3)]
    return M, tables

# ---------- light, one kind at a time ----------
def area(at, size, power, color, down=True, look=None):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = color; o = bpy.data.objects.new('a', l); o.location = at; o.visible_glossy = False; bpy.context.scene.collection.objects.link(o)
    if look: o.rotation_euler = Vector(look).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False; return o
def spot(at, power, color, angle=60, blend=.8, soft_=.05, look=(0, 0, -1)):
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = power; l.color = color; l.spot_size = R(angle); l.spot_blend = blend; l.shadow_soft_size = soft_; o = bpy.data.objects.new('s', l); o.location = at; o.visible_glossy = False; o.rotation_euler = Vector(look).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o
def point(at, power, color, r=.02): l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); o.location = at; bpy.context.scene.collection.objects.link(o); return o
def strength(m, k): m.node_tree.nodes['Emission'].inputs[1].default_value = k
def world(c, k):
    s = bpy.context.scene; w = s.world or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (*c, 1); b.inputs[1].default_value = k
    o = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(b.outputs[0], o.inputs[0])
WARM, AMBER = (1., .66, .36), (1., .56, .26)
def lights(kind):
    """house: the bar, the kitchen and the faintest light everywhere. street: white light through the windows and the door, for the page to colour. A number: that table's lamp."""
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    for m in (*BULB.values(), STRIP[0], HEAT[0], FIRE[0]): strength(m, 0)
    world((0, 0, 0), 0)
    if kind in ('house', 'all'):
        world((1., .74, .58), .062); strength(STRIP[0], .42); strength(HEAT[0], 26); strength(FIRE[0], 9); strength(BULB['house'], 30)
        for y in (150, 250, 350): point((X(299), Y(y), 1.075 + .172), 3.4, WARM, .016); spot((X(284), Y(y), 3.1), 34, WARM, 62, 1., .22)
        for y in (170, 250, 330): spot((X(319), Y(y), 2.9), 7, WARM, 60, 1., .2)
        for x, y in ((112, 104), (222, 104), (112, 226), (222, 226), (112, 348), (222, 348)): spot((X(x), Y(y), 3.1), 9, WARM, 70, 1., .3)
        for x in (231, 264, 297): point((X(x), Y(429), 1.27), 2.2, (1., .50, .20), .03)
        area((X(270), Y(452), 2.6), (1.5, .8), 15, (1., .84, .66)); area((X(341), Y(456), 2.4), (.2, .7), 3.2, (1., .84, .66)); spot((X(343), Y(76), 2.5), 10, WARM, 44, .9)
    if kind in ('street', 'all'):
        for a, b in WINDOWS: area((X((a + b) / 2), Y(T - DEEP + 3.5), 1.45), ((b - a) * U * .94, 1.6), 30, (1, 1, 1), look=(0, -1, -.42))
        area((X(41), Y(T - DEEP + 1), 1.2), (.7, 1.9), 22, (1, 1, 1), look=(0, -1, -.35))
    for n in (LAMPS if kind == 'all' else [kind] if kind in LAMPS else []):
        strength(BULB[n], 38)
        for x, y in LAMPS[n]: point((x, y, .745 + .172), 9.5, WARM, .016)
        x = sum(p[0] for p in LAMPS[n]) / len(LAMPS[n]); y = sum(p[1] for p in LAMPS[n]) / len(LAMPS[n]) - (.0 if len(LAMPS[n]) > 1 else .235)
        for dx in ((-.5, .5) if len(LAMPS[n]) > 1 else (0,)): spot((x + dx, y, 2.9), 92, WARM, 78, 1., .12)

FRAME = (-16, -45, 392, 570)                                     # what the picture shows, in units on the floor
def picture(out, ppu, samples, crop=None, threads=4, exr=True, bounces=6):
    s = bpy.context.scene; r = s.render; c = bpy.data.cameras.new('eye'); o = bpy.data.objects.new('eye', c); bpy.context.scene.collection.objects.link(o); s.camera = o; x, y, w, h = FRAME; o.location = (0, 0, EYE); c.sensor_fit = 'VERTICAL'; c.angle_y = 2 * math.atan(h * U / 2 / EYE); c.clip_end = 60
    c.shift_x = (x + w / 2 - CX) / h; c.shift_y = (CY - y - h / 2) / h; r.resolution_x, r.resolution_y, r.resolution_percentage = round(w * ppu), round(h * ppu), 100; r.film_transparent = True
    r.use_border = bool(crop); r.use_crop_to_border = bool(crop)
    if crop: a, b, d, e = crop; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (a - x) / w, (d - x) / w, 1 - (e - y) / h, 1 - (b - y) / h
    cycles(samples, bounces); k = s.cycles; k.use_adaptive_sampling = True; k.adaptive_threshold = .012; k.use_light_tree = True; k.transparent_max_bounces = 16; k.filter_width = 1.35; r.threads_mode = 'FIXED'; r.threads = threads; i = r.image_settings
    if exr: i.file_format = 'OPEN_EXR'; i.color_mode = 'RGBA'; i.color_depth = '16'
    else: i.file_format = 'PNG'; i.color_mode = 'RGBA'
    r.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out, flush=True)

if __name__ == '__main__':                                       # python room.py <house|street|1..11|all> <out.exr|png> <pixels a unit> <samples> [threads]
    kind, out, ppu, n = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); th = int(sys.argv[5]) if len(sys.argv) > 5 else 4; kind = int(kind) if kind.isdigit() else kind; M, tables = build(); lights(kind); crop = os.environ.get('CROP'); picture(out, ppu, n, tuple(float(v) for v in crop.split(',')) if crop else None, th, out.endswith('.exr'))
