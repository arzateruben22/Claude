"""Marchbank: what lies on the desk, each thing photographed from straight above in the same window light.
   python desk.py <flap|card|pocket|front|lid|post|seal|pen|wisteria> <out.exr> <pixels per unit> <samples> [threads]
   One unit is one unit of the drawing in fold.js and style.css (the envelope is 366 wide), half a millimetre. The model is 100 units
   to one of Blender's. Everything is drawn alone, with its shadow, on nothing: finish.py brings the colours to those of the page."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools'))
from scene import *
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
U = .01
C = dict(wisteria='#CBBFE8', ink='#15392C', card='#FFFDF6', envelope='#EFEAF8', vermilion='#C93A1E', yellow='#EDC44B', violet='#7C63BE')
FRAME = dict(flap=(-16, -14, 382, 560), card=(-14, -14, 344, 560), pocket=(-16, -8, 382, 420), front=(-16, -10, 382, 254), lid=(-14, -8, 380, 172), post=(-16, -14, 382, 254), seal=(-32, -32, 32, 32), pen=(-14, -96, 300, 40), wisteria=(-24, -112, 392, 176))
FLAP = [(2, 900), (2, 44), (34, 2), (332, 2), (364, 44), (364, 900)]; LINER = [(12, 900), (12, 47.5), (39, 12), (327, 12), (354, 47.5), (354, 900)]
LID = [(1, 0), (4, 106), (36, 148), (330, 148), (362, 106), (365, 0)]; THROAT = 46

# ---------- shapes ----------
def rounded(poly, r, n=10):
    """The corners of an open or closed line, cut round. The first and the last point stay."""
    out = [poly[0]]
    for i in range(1, len(poly) - 1):
        p, a, b = (np.array(q, float) for q in (poly[i], poly[i - 1], poly[i + 1])); u, v = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p); k = r * min(1, .6 / max(.2, math.tan(math.acos(np.clip(np.dot(u, v), -1, 1)) / 2))); k = min(k, np.linalg.norm(a - p) * .45, np.linalg.norm(b - p) * .45)
        for j in range(n + 1): t = j / n; q = (1 - t) ** 2 * (p + u * k) + 2 * t * (1 - t) * p + t * t * (p + v * k); out.append((float(q[0]), float(q[1])))
    return out + [poly[-1]]
def across(poly, axis, a):
    """Where the line at `a` on this axis enters and leaves the outline."""
    hit = []
    for (p, q) in zip(poly, poly[1:] + poly[:1]):
        x0, x1 = p[axis], q[axis]
        if (x0 <= a) != (x1 <= a): t = (a - x0) / (x1 - x0); hit.append(p[1 - axis] + (q[1 - axis] - p[1 - axis]) * t)
    return (min(hit), max(hit)) if hit else (0, 0)
NEAR = [0, .18, .45, .9, 1.6, 3, 5.5]
def steps(a, b, n):
    """Close together at both ends, so that the edge of the paper can be round."""
    d = [k for k in NEAR if k < (b - a) * .3]; return [a + k for k in d] + list(np.linspace(a + d[-1], b - d[-1], n + 2)[1:-1]) + [b - k for k in reversed(d)]
def sheet(name, poly, axis, a0, a1, z, m, thick=.6, n=90, k=60, drop=.32, edge=1.0, wobble=None, long=None):
    """A sheet of paper with this outline. axis: 0 when it is laid out column by column (u), 1 when row by row (v)."""
    A = [a for a in steps(a0, a1, n)]; v = []; f = []; wide = len(steps(0, 100, k))
    for a in A:
        lo, hi = across(poly, axis, min(max(a, a0 + .01), a1 - .01)); lo, hi = (max(lo, long[0]), min(hi, long[1])) if long else (lo, hi)
        if wobble: lo += wobble(a, 0); hi += wobble(a, 1)
        q = steps(lo, hi, k) if hi - lo > 20 else list(np.linspace(lo, hi, wide)); q = q if len(q) == wide else list(np.linspace(lo, hi, wide))
        for c in q: d = max(0., min(a - a0, a1 - a, c - lo, hi - c)); u, w = (a, c) if axis == 0 else (c, a); v.append((u * U, -w * U, (z(u, w) - drop * max(0, 1 - d / edge) ** 2) * U))
    f = [(i * wide + j, i * wide + j + 1, (i + 1) * wide + j + 1, (i + 1) * wide + j) for i in range(len(A) - 1) for j in range(wide - 1)]
    if axis == 0: f = [tuple(reversed(q)) for q in f]
    o = mesh(name, v, [tuple(reversed(q)) for q in f], m, True); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick * U; s.offset = -1; return o
def hum(seed, long):
    r = np.random.default_rng(seed); p, q = r.uniform(0, 6.28, 7), r.uniform(.6, 1.6, 7); return lambda x, k=0: float(sum(math.sin(x / long * 6.283 * (.35 + i * .37) * q[i] + p[i] + k * 2.1) for i in range(7)) / 7)
def smooth(a, b, x): t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t)

# ---------- paper and the rest ----------
def stock(name, h, grain=1., rough=.85, fibre=.0):
    m, t, b = principled(name, hexa(h), rough, Specular_IOR_Level=.25, Sheen_Weight=.05); p = world_pos(t); big = noise(t, p, 1.6, 4, .55); fine = noise(t, p, 46, 5, .62); c = hexa(h); s = ramp(t, big.outputs['Fac'], [(.30, tuple(q * .965 for q in c[:3]) + (1,)), (.70, c)]); g = ramp(t, fine.outputs['Fac'], [(.30, (.955, .955, .96, 1)), (.62, (1, 1, 1, 1))]); t.links.new(mix(t, 1., s.outputs['Color'], g.outputs['Color'], 'MULTIPLY'), b.inputs['Base Color'])
    q = noise(t, p, 74, 4, .66); a = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(fine.outputs['Fac'], a.inputs[0]); t.links.new(q.outputs['Fac'], a.inputs[1]); bump(t, b, a.outputs[0], .42 * grain, .0060); return m
def petal_skin(name, base, tip, spot=None, thin=.35):
    """Petals carry their own place in the flower in the attribute `far` (0 at the root, 1 at the rim)."""
    m, t, b = principled(name, hexa(base), .55, Sheen_Weight=.15); at = node(t, 'ShaderNodeAttribute', attribute_name='far'); o = node(t, 'ShaderNodeObjectInfo'); stops = [(0., hexa(spot or base)), (.22, hexa(base)), (1., hexa(tip))]; c = ramp(t, at.outputs['Fac'], stops); v = ramp(t, o.outputs['Random'], [(0, (.80, .80, .88, 1)), (1, (1.08, 1.05, 1.04, 1))]); n = noise(t, node(t, 'ShaderNodeTexCoord').outputs['Object'], 60, 3); col = mix(t, 1., c.outputs['Color'], v.outputs['Color'], 'MULTIPLY'); t.links.new(col, b.inputs['Base Color']); bump(t, b, n.outputs['Fac'], .15, .003)
    out = t.nodes['Material Output']; tr = node(t, 'ShaderNodeBsdfTranslucent'); t.links.new(col, tr.inputs['Color']); x = node(t, 'ShaderNodeMixShader'); x.inputs[0].default_value = thin; t.links.new(b.outputs[0], x.inputs[1]); t.links.new(tr.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], out.inputs['Surface']); return m
def leafy(name, a, b_):
    m, t, b = principled(name, hexa(a), .42, Coat_Weight=.15, Subsurface_Weight=.05); o = node(t, 'ShaderNodeTexCoord').outputs['Object']; s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(o, s.inputs[0]); y = node(t, 'ShaderNodeMath', operation='ABSOLUTE'); t.links.new(s.outputs[1], y.inputs[0]); d = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(y.outputs[0], d.inputs[0]); d.inputs[1].default_value = -1.1; t.links.new(s.outputs[0], d.inputs[2]); w = node(t, 'ShaderNodeMath', operation='PINGPONG'); t.links.new(d.outputs[0], w.inputs[0]); w.inputs[1].default_value = .050
    v = ramp(t, w.outputs[0], [(0., (.34, .34, .34, 1)), (.009, (0, 0, 0, 1))]); n = noise(t, o, 14, 3); t.links.new(mix(t, v.outputs['Color'], mix(t, n.outputs['Fac'], tuple(q * .62 for q in hexa(a)[:3]) + (1,), hexa(b_)), tuple(min(1, q * 1.35) for q in hexa(b_)[:3]) + (1,)), b.inputs['Base Color']); bump(t, b, v.outputs['Color'], -.55, .004); return m
def catch(z=0.): o = mesh('catch', [(-9, -14, z * U), (9, -14, z * U), (9, 6, z * U), (-9, 6, z * U)], [(0, 1, 2, 3)], principled('catch', (.62, .58, .72, 1), .9)[0]); o.is_shadow_catcher = True; return o
def window_light(k=1., angle=4.2, dome=.62):
    """Late morning, from the upper left."""
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.0 * k; l.angle = R(angle); l.color = (1., .965, .90); o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector((.60, -.56, -.575)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.84, .89, 1., 1); b.inputs[1].default_value = dome
def pane(at, size, power, look):
    """A window to be seen in things that shine."""
    l = bpy.data.lights.new('pane', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = (.95, .98, 1.); o = bpy.data.objects.new('pane', l); o.location = at; o.rotation_euler = Vector(look).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; bpy.context.scene.collection.objects.link(o); return o

# ---------- the pieces ----------
def flap():
    a = hum(3, 260); z = lambda u, v: 1.2 + 7.5 * math.exp(-max(0, v) / 85) * (1 + .22 * (u / 366 - .5)) + .5 * a(u + v * .4); p = stock('paper', C['envelope'], 1.); sheet('flap', rounded(FLAP, 8), 1, 2, 899, z, p, .7, 150, 60)
    sheet('liner', rounded(LINER, 5), 1, 12, 899, lambda u, v: z(u, v) + .55, stock('liner', '#F4F2F2', .8), .3, 150, 60, .2, .7); catch()
def card():
    r = np.random.default_rng(8); n = [hum(i, 26) for i in (11, 12)]; e = [hum(i, 7) for i in (13, 14)]; w = lambda a, side: (-1 if side == 0 else 1) * (.45 + .55 * n[side](a) + .30 * e[side](a))
    sheet('card', [(0, 0), (330, 0), (330, 900), (0, 900)], 1, -.3, 899, lambda u, v: 3.6 + 4.6 * math.exp(-max(0, v) / 100) * (.72 + .28 * math.cos((u - 150) / 170)) + .5 * math.cos((u - 165) / 70), stock('card', C['card'], 1.25), 1.7, 190, 70, .75, 1.9, w); catch(1.2)
def front(bottom=900., plain=False):
    p = stock('paper', C['envelope'], 1.); a = hum(5, 300); top = [(0, 0), (183, 0 if plain else THROAT), (366, 0)]; body = rounded(top, 9) if not plain else [(0, 0), (366, 0)]; base = [(366, bottom), (0, bottom)]
    z = lambda u, v: 1.4 + 4.2 * smooth(0, 34, u) * smooth(366, 332, u) * (1 if bottom > 500 else smooth(bottom, bottom - 34, v)) + .45 * a(u + v * .3)
    if plain: return sheet('body', rounded([(0, 118), (0, 0), (366, 0), (366, bottom), (0, bottom), (0, 118)], 5)[:-1], 0, 0, 366, z, p, .7, 120, 60, .5, 1.4)
    sheet('body', body + base, 0, 0, 366, z, p, .7, 150, 70, .4, 1.2); foot = 262 if bottom > 500 else bottom - 3; s = lambda x: THROAT * x / 183
    over = [(20, s(20)), (183, THROAT), (346, s(20)), (364, foot), (364, bottom - (0 if bottom > 500 else 1)), (2, bottom - (0 if bottom > 500 else 1)), (2, foot), (20, s(20))]; sheet('over', rounded(over, 9)[:-1], 0, 2.02, 363.98, lambda u, v: z(u, v) + .48, p, .5, 230, 70, .4, 1.1)
def lid(): a = hum(6, 300); sheet('lid', rounded([(183, 0), *LID, (183, 0)], 7)[:-1], 1, 0, 148, lambda u, v: 3.2 + 1.8 * math.sin(math.pi * clamp(v / 150)) + .4 * a(u), stock('paper', C['envelope'], 1.), .7, 90, 70, .4, 1.2)
def letter(ch, size, font):
    """A letter as a grid of heights, 0 to 1, soft at the edge."""
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    S = 900; im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype(font, int(size * S)); b = d.textbbox((0, 0), ch, font=f); d.text(((S - b[2] - b[0]) / 2, (S - b[3] - b[1]) / 2), ch, 255, font=f); return np.asarray(im.filter(ImageFilter.GaussianBlur(S * .006)), float) / 255
def seal():
    g = letter('M', .56, os.environ.get('MARCHBANK_FONT', os.path.join(HERE, 'rosarivo.ttf'))); S = g.shape[0]; n1, n2 = hum(21, 6.283), hum(22, 1.9); A, K = 420, 150; v, f = [], []
    for j in range(K + 1):
        for i in range(A):
            th = 2 * math.pi * i / A; out = 23.2 + 1.9 * math.sin(th * 2 + .8) + 1.3 * math.sin(th * 3 + 2.) + .7 * math.sin(th * 5 + .4) + .35 * math.sin(th * 9 + 1.); r = out * (j / K); x, y = r * math.cos(th), r * math.sin(th)
            lip = 2.9 + 2.9 * math.exp(-((r - 18.3) / 2.2) ** 2) if r > 15.9 else 2.5; lip = lip if r > 16.6 else 2.5 + (lip - 2.5) * smooth(15.5, 16.6, r); q = clamp((out - r) / 4.4); h = lip * math.sqrt(max(0, 1 - (1 - q) ** 2.4)); px, py = (x / 32 + .5) * S, (y / 32 + .5) * S
            if r < 15.5: h += 1.35 * g[int(clamp(py / S, 0, .999) * S), int(clamp(px / S, 0, .999) * S)]
            h += .55 * math.exp(-((r - 13.9) / .42) ** 2) + .16 * math.sin(x * 1.1 + 2) * math.sin(y * .9 + 1) * smooth(3, 9, out - r + 3); v.append((x * U, -y * U, h * U))
    for j in range(K):
        for i in range(A): f.append((j * A + i, j * A + (i + 1) % A, (j + 1) * A + (i + 1) % A, (j + 1) * A + i))
    m, t, b = principled('wax', hexa('#BE2C14'), .33, Subsurface_Weight=.22, Coat_Weight=.35, Coat_Roughness=.18); b.inputs['Subsurface Radius'].default_value = (.05, .012, .006); q = noise(t, world_pos(t), 9, 4); t.links.new(mix(t, q.outputs['Fac'], hexa('#A92A15'), hexa('#D8401F')), b.inputs['Base Color']); bump(t, b, noise(t, world_pos(t), 60, 3).outputs['Fac'], .05, .003); mesh('seal', v, [tuple(q) for q in f], m, True); catch(); pane((-1.4, 1.3, 1.6), (1.0, 1.2), 14, (1.4, -1.3, -1.6))
def pen(turn=17.):
    e = bpy.data.objects.new('pen', None); e.location = (0, 0, .131); e.rotation_euler.z = R(turn); bpy.context.scene.collection.objects.link(e); ax = (0, R(90), 0)
    lac, t, b = principled('lacquer', hexa('#123A2B'), .10, Coat_Weight=1., Coat_Roughness=.03); n = noise(t, node(t, 'ShaderNodeTexCoord').outputs['Object'], 9, 5, .65); n.inputs['Distortion'].default_value = 1.6; t.links.new(ramp(t, n.outputs['Fac'], [(.35, hexa('#0B251B')), (.60, hexa('#1C5540')), (.72, hexa('#2F7A5E'))]).outputs['Color'], b.inputs['Base Color']); brass, black = principled('brass', hexa('#D9B267'), .16, 1.)[0], principled('black', hexa('#0B0D0C'), .16, 0., Coat_Weight=.6)[0]
    def turn_(name, prof, m): return lathe(name, [(r * U, x * U) for r, x in prof], (0, 0, 0), m, 96, e, ax)
    turn_('grip', [(0, 44), (7.0, 44), (8.6, 46), (8.0, 52), (7.9, 62), (8.8, 74), (9.6, 80), (0, 80)], black); turn_('ring', [(0, 79.6), (10.3, 79.6), (10.9, 80.6), (10.9, 83.4), (10.3, 84.4), (0, 84.4)], brass); turn_('barrel', [(0, 84.2), (10.6, 84.2), (12.1, 96), (13.0, 130), (13.1, 170), (12.4, 215), (11.2, 246), (0, 246)], lac); turn_('ring2', [(0, 245.6), (11.5, 245.6), (11.9, 246.6), (11.6, 249.4), (11.0, 250.4), (0, 250.4)], brass); turn_('end', [(0, 250.2), (10.7, 250.2), (10.0, 264), (8.2, 274), (5.2, 280), (0, 282.5)], lac); turn_('feed', [(0, 14), (1.2, 16), (3.4, 26), (4.6, 44), (0, 44)], black)
    v, f = [], []; K, J = 44, 14
    for i in range(K + 1):
        s = i / K; x = 6 + 41 * s; half = .35 + 6.9 * math.sin(math.pi / 2 * clamp((s - .02) / .62)) ** 1.25 if s < .64 else 7.25 - 1.7 * smooth(.64, .80, s); rad = 6.6 + 3 * (1 - s) ** 2
        for j in range(-J, J + 1): a = half / rad * j / J; v.append((rad * math.sin(a) * U, x * U, (rad * math.cos(a) - rad + 6.4 - 2.4 * (1 - s) ** 1.6) * U))
    q = 2 * J + 1; f = [(i * q + j, i * q + j + 1, (i + 1) * q + j + 1, (i + 1) * q + j) for i in range(K) for j in range(2 * J)]; gold = principled('gold', hexa('#E8C06A'), .13, 1.)[0]; o = mesh('nib', v, f, gold, True, e, rot=(0, 0, R(-90))); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .5 * U; s.offset = -1
    slit = [(x * U, 0, (6.75 - 2.4 * (1 - (x - 6) / 41) ** 1.6) * U) for x in np.linspace(7, 30, 14)]; tube('slit', slit, .16 * U, black, e, kind='POLY'); lathe('hole', [(0, 0), (1.15 * U, 0)], (30.6 * U, 0, 6.62 * U), black, 24, e); catch(); pane((-1.9, 2.4, 2.2), (1.6, 2.6), 60, (1.2, -1.8, -2.0)); pane((3.5, 1.6, 2.4), (.5, 2.2), 14, (-1.2, -1.2, -2.0))

def petal(long, wide, m, cup, back, e, at, rot, notch=0., rings=6, seg=30, ruffle=.0, seed=0):
    """A round petal: it grows from its root at 0, `long` far and `wide` to each side, hollow along the middle and bent back at the rim."""
    v, f, far = [], [], []; a0 = seed * 1.7
    for i in range(rings + 1):
        for j in range(seg):
            r, a = i / rings, 2 * math.pi * j / seg; c, s = math.cos(a), math.sin(a); k = r * (1 - notch * math.exp(-(min(a, 2 * math.pi - a) / .34) ** 2) * r) ; x = .52 + .48 * k * c; y = k * s * (.62 + .38 * smooth(0, .62, x)) * (1 if c > -.2 else .92)
            z = cup * y * y - .10 * cup + back * x * x + ruffle * r ** 3 * math.sin(a * 5 + a0) + ruffle * .6 * r ** 3 * math.sin(a * 8 + a0 * 2); v.append((x * long * U, y * wide * U, z * long * U)); far.append(clamp(x * .7 + .3 * r))
    f = [(i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for i in range(rings) for j in range(seg)]; o = mesh('petal', v, f, m, True, e, tuple(c * U for c in at), rot); a = o.data.attributes.new('far', 'FLOAT', 'POINT'); a.data.foreach_set('value', far); return o
def wisteria():
    rnd = random.Random(12); banner, wing, cal, stem = petal_skin('banner', '#CDBDF6', '#EDE6FF', '#F6E58A', .42), petal_skin('wing', '#AF96EA', '#7A5BCB'), principled('calyx', hexa('#4A3A7A'), .6)[0], principled('stem', hexa('#5E7A4A'), .55)[0]; g1, g2 = leafy('g1', '#2B5530', '#3F6F3E'), leafy('g2', '#34623A', '#527F48')
    def way(t): return np.array([318 - 300 * t, -14 + 118 * t + 46 * math.sin(t * 2.4) - 10 * t * t, 9 + 3 * math.sin(t * 5)])
    bark = principled('bark', hexa('#6B5A48'), .85)[0]; bump(bark.node_tree, bark.node_tree.nodes['Principled BSDF'], noise(bark.node_tree, world_pos(bark.node_tree), 26, 5).outputs['Fac'], .7, .01); r = np.array
    twig = [r((372, -74, 9)), r((356, -52, 10)), r((341, -34, 10.5)), r((330, -20, 10))]; tube('twig', [tuple(np.array((q[0], -q[1], q[2])) * U) for q in twig], .030, bark); lathe('cut', [(0, 0), (2.9 * U, 0)], tuple(np.array((372.6, 75, 9)) * U), principled('wood', hexa('#D8C49C'), .8)[0], 24, None, (0, R(90), R(54))); ball = lambda q, s: lathe('knot', [(0, -s * U), (s * .8 * U, -s * .55 * U), (s * U, 0), (s * .8 * U, s * .55 * U), (0, s * U)], tuple(np.array((q[0], -q[1], q[2])) * U), bark, 20); ball((329, -19, 10), 4.4); ball((345, -39, 11), 3.8)
    pts = [r((330, -20, 10))] + [way(t) for t in np.linspace(-.02, .985, 26)]; tube('stem', [tuple(np.array((p[0], -p[1], p[2])) * U) for p in pts], .010, stem); N = 150
    for i in range(N):
        t = .10 + .875 * (i / (N - 1)) ** .92; p, q = way(t), way(t + .01); d = q - p; d /= np.linalg.norm(d); size = 1.16 - .84 * smooth(.22, 1.0, t); roll = i * 2.39996 + rnd.uniform(-.25, .25); s = np.array([-d[1], d[0], 0.]); up = np.array([0, 0, 1.]); out = s * math.cos(roll) + up * (math.sin(roll) * .80 + .34); out /= np.linalg.norm(out); aim = out * .90 + d * .42; aim /= np.linalg.norm(aim); long = (12.5 + rnd.uniform(-3.5, 5)) * (.45 + .55 * size); tip = p + aim * long; tip[2] = max(tip[2], 2.6 + 3 * size)
        A, B = np.array((p[0], -p[1], p[2])), np.array((tip[0], -tip[1], tip[2])); tube('pedicel', [tuple(A * U), tuple((A * .5 + B * .5 + np.array((0, 0, 1.4))) * U), tuple(B * U)], .0045, stem); x = Vector((aim[0], -aim[1], aim[2])); rot = x.to_track_quat('X', 'Z').to_euler(); e = bpy.data.objects.new('floret', None); e.location = tuple(B * U); e.rotation_euler = rot; k = size * rnd.uniform(.92, 1.08); e.scale = (k, k, k); bpy.context.scene.collection.objects.link(e); lathe('calyx', [(0, -2.2 * U), (1.5 * U, -1.4 * U), (2.5 * U, .8 * U), (1.7 * U, 2.0 * U), (0, 2.2 * U)], (0, 0, 0), cal, 14, e, (0, R(90), 0))
        if t < .80:                                                                        # open: the banner stands up behind, the wings lie forward
            wide = rnd.uniform(.9, 1.1); petal(16.5, 10.4 * wide, banner, .24, -.26, e, (1.2, 0, .8), (R(rnd.uniform(-16, 16)), R(-60 + rnd.uniform(-24, 14)), 0), .16, 7, 34, .06, i)
            for s_ in (-1, 1): petal(12, 4.8, wing, .9, -.16, e, (1.4, s_ * .9, .1), (R(s_ * -58), R(-4), R(s_ * 11)), 0, 5, 20, .02, i + s_)
            petal(10, 3.2, wing, 1.3, .10, e, (1.4, 0, -1.4), (0, R(6), 0), 0, 4, 16)
        else: b = 1 - smooth(.80, 1., t) * .35; petal(12 * b, 4.6 * b, wing, 1.3, .05, e, (.6, 0, 0), (R(rnd.uniform(-30, 30)), R(-8), 0), 0, 5, 18); petal(11.5 * b, 4.4 * b, wing, -1.3, -.05, e, (.6, 0, 0), (R(rnd.uniform(-30, 30)), R(6), 0), 0, 5, 18)
    def leaflet(at, long, turn, tilt, m, curl=.18):
        v, f = [], []; n, k = 22, 7
        for i in range(n + 1):
            s = i / n; w = .21 * math.sin(math.pi * s ** .74) ** .9 * (1 + .03 * math.sin(s * 60)); lift = -curl * (s - .2) ** 2 + .03
            for j in range(-k, k + 1): q = j / k; v.append((long * s * U, long * w * q * U, long * (lift + .20 * w * abs(q) ** 1.3 + .010 * math.sin(s * 38 + abs(q) * 5) * (abs(q) > .1)) * U))
        q = 2 * k + 1; o = mesh('leaflet', v, [(i * q + j, (i + 1) * q + j, (i + 1) * q + j + 1, i * q + j + 1) for i in range(n) for j in range(2 * k)], m, True, loc=(at[0] * U, -at[1] * U, at[2] * U), rot=(R(rnd.uniform(-14, 14)), R(tilt), R(turn))); return o
    rib = [np.array((330 - 130 * t, -19 - 30 * math.sin(t * 2.0), 11 + 9 * math.sin(t * 2.6))) for t in np.linspace(0, 1, 14)]; tube('rib', [tuple(np.array((p[0], -p[1], p[2])) * U) for p in rib], .0085, stem)
    for i, t in enumerate((.18, .42, .66, .86)):
        p = rib[int(t * 13)]
        for s_ in (-1, 1): leaflet(p, 58 - 20 * t, 180 - s_ * (58 - 18 * t) + 8, rnd.uniform(-4, 12), g1 if (i + (s_ > 0)) % 2 else g2)
    leaflet(rib[-1], 46, 172, 2, g2); catch()

def picture(piece, out, ppu, spp, threads=4):
    s = bpy.context.scene; u0, v0, u1, v1 = FRAME[piece]; w, h = u1 - u0, v1 - v0; c = bpy.data.cameras.new('eye'); c.type = 'ORTHO'; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = w * U; c.clip_end = 40; o = bpy.data.objects.new('eye', c); o.location = ((u0 + u1) / 2 * U, -(v0 + v1) / 2 * U, 12); s.collection.objects.link(o); s.camera = o
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = round(w * ppu), round(h * ppu), 100; s.render.film_transparent = True; cycles(spp, 7); k = s.cycles; k.use_adaptive_sampling = True; k.adaptive_threshold = .008; k.use_light_tree = True; k.filter_width = 1.35; k.transparent_max_bounces = 16; s.render.threads_mode = 'FIXED'; s.render.threads = threads; i = s.render.image_settings; i.file_format = 'OPEN_EXR'; i.color_mode = 'RGBA'; i.color_depth = '16'; i.exr_codec = 'ZIP'; s.render.filepath = out; bpy.ops.render.render(write_still=True); print('SAVED', out, flush=True)
if __name__ == '__main__':
    piece, out, ppu, spp = sys.argv[1], os.path.abspath(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]); bpy.ops.wm.read_factory_settings(use_empty=True)
    dict(flap=flap, card=card, pocket=lambda: (front(), catch()), front=lambda: (front(236.), catch()), lid=lambda: (lid(), catch(2.4)), post=lambda: (front(236., True), catch()), seal=seal, pen=pen, wisteria=wisteria)[piece](); window_light(); picture(piece, out, ppu, spp, int(sys.argv[5]) if len(sys.argv) > 5 else 4)
