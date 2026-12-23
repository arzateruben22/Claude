"""Back by One: the four chairs, one for each person, from above and a little from the foot end. Nobody is in them.
   A chair is made up on the days its person works, in a cloth of their own, and bare on the others.
   python chairs.py <out folder> <pixels wide per chair> <samples> [threads] [names ...]     <name>-day.exr and <name>-lamp.exr, and floor.exr
   -day is daylight from the upper left, as on the clock. -lamp is only what the magnifier lamp gives. finish.py chairs adds them up.
   Measures in metres. The chair lies along y with the head end away from us; group(...) turns all of it at the end."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools')); sys.path.insert(1, os.path.join(HERE, '..', '..', 'paint-code', 'tools'))
from trade import *
PEOPLE = dict(bare=(None, ()), noor=('#9FD3DB', ('extract', 'steam', 'mask')), beatriz=('#F4557C', ('peel', 'wash', 'spf')), cass=('#FFC23D', ('massage', 'massage', 'wash')), tomas=('#9DB87F', ('wash', 'steam', 'extract', 'peel', 'mask', 'massage', 'spf')))
STUFF = dict(wash='#F7F8FA', steam='#A9D8DF', extract='#EFE6D8', peel='#F4557C', mask='#93B071', massage='#FFB82E', spf='#FFFFFF')
WIDE, HIGH, TILT, TURN = 2.50, 2.95, 50., -33.                    # the picture in metres, how far the camera looks down, how far the chair is turned
M = {}
def materials(cloth):
    M['cream'], t, b = principled('cream', hexa('#FBEBD8'), .42, Specular_IOR_Level=.45, Subsurface_Weight=.08, Subsurface_Scale=.02, Subsurface_Radius=(1, .8, .6)); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; bump(t, b, noise(t, p, 34, 4, .6).outputs['Fac'], .10, .006)
    M['plum'] = principled('plum', hexa('#4B1A3F'), .32, Specular_IOR_Level=.5, Coat_Weight=.35, Coat_Roughness=.12)[0]
    M['steel'] = principled('steel', hexa('#D9CFCB'), .24, Metallic=1.)[0]; M['rubber'] = principled('rubber', hexa('#2A0D24'), .6)[0]; M['apricot'] = principled('apricot', hexa('#FF9E5C'), .42, Specular_IOR_Level=.4)[0]
    M['cloth'] = weave('cloth', cloth or '#FFFFFF'); M['white'] = weave('white', '#FFFBF4'); M['opal'] = principled('opal', hexa('#FFF6E8'), .35)[0]; M['tube'] = principled('tube', hexa('#CDBDB3'), .30)[0]; M['glass'] = principled('glass', (.85, .95, 1, 1), .04, Alpha=.16, Specular_IOR_Level=.6)[0]
    for k, c in STUFF.items(): M[k] = principled(k, hexa(c), .3 if k in ('peel', 'massage', 'spf', 'steam') else .8)[0]
def weave(name, h):
    m, t, b = principled(name, hexa(h), .95, Specular_IOR_Level=.08, Sheen_Weight=.35, Sheen_Roughness=.5); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; v = node(t, 'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 170; t.links.new(p, v.inputs['Vector']); bump(t, b, v.outputs['Distance'], .55, .004); return m
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def power(x, e): return np.sign(x) * np.abs(x) ** e
def roll(name, wide, deep, thick, loc, mat, lean=0., n=2.7, end=7., crease=.004):
    """One padded bolster of the upholstery: flat along its length, round at the ends."""
    u = np.sin(np.linspace(-1, 1, 61) * math.pi / 2) ** 1.; u = np.concatenate([[-1.], u[1:-1], [1.]]); a = np.linspace(0, 2 * math.pi, 49); U, A = np.meshgrid(u, a, indexing='ij'); s = np.clip(1 - np.abs(U) ** end, 0, 1) ** (1 / end); r = np.random.default_rng(abs(hash(name)) % 999 + 3); w = sum(r.uniform(.3, 1) * np.sin(U * r.uniform(8, 26) + r.uniform(0, 6)) for _ in range(4)) / 2
    X = U * wide / 2; Y = s * deep / 2 * power(np.cos(A), 2 / n); Z = s * (thick / 2) * power(np.sin(A), 2 / n) + crease * w * np.abs(np.cos(A)) ** 3 * s; o = grid(name, X, Y, Z, mat); o.location = loc; o.rotation_euler = (R(lean), 0, 0); return o
PART = (('leg', .60, -13., 4), ('seat', .50, 3., 3), ('back', .74, 27., 5), ('head', .27, 12., 2)); THICK = .125; WD = .62; FRAME = {}
def upholstery():
    y, z = -1.02, .50                                          # where the foot end starts, underside of the padding
    for name, long, lean, n in PART:
        a = R(lean); d, up = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)]); FRAME[name] = (np.array([y, z]), d, up, long, lean); w = WD if name != 'head' else .36
        for i in range(n):
            q = np.array([y, z]) + d * (i + .5) * long / n + up * THICK / 2; roll('%s%d' % (name, i), w, long / n * 1.13, THICK if name != 'head' else .105, (0, q[0], q[1]), M['cream'], lean)
        q = np.array([y, z]) + d * long / 2 - up * .012; box('shell-' + name, (w + .035, long - .012, .034), (0, q[0], q[1]), M['plum'], .014, rot=(a, 0, 0)); y, z = y + d[0] * long, z + d[1] * long
    for s in (-1, 1): roll('arm%d' % s, .47, .085, .062, (s * .372, -.12, .752), M['cream'], n=3.2).rotation_euler = (0, 0, R(90)); tube('hold%d' % s, [(s * .28, -.12, .505), (s * .375, -.12, .53), (s * .375, -.12, .73)], .016, M['plum'])
    lathe('post', [(0, .045), (.17, .045), (.17, .06), (.085, .085), (.072, .12), (.072, .30), (.10, .36), (.17, .43), (.19, .475), (0, .475)], (0, -.08, 0), M['plum'], 72); box('plate', (.46, .92, .046), (0, -.08, .024), M['plum'], .02, 5)
    for s in (-1, 1): tube('pedal%d' % s, [(s * .20, .30, .05), (s * .27, .36, .055)], .013, M['steel'])
def drape(part, a, b, mat, drop=.17, wide=WD, name='throw', wave=.0065, seed=1):
    """A cloth over the padding, from a to b along one part of the chair, hanging down at both sides."""
    o, d, up, long, lean = FRAME[part]; r = np.random.default_rng(seed); half = wide / 2 + .008; bend = .035; s = np.linspace(-(half + drop), half + drop, 181); t = np.linspace(a, b, 60); S, T = np.meshgrid(s, t, indexing='ij'); q = np.abs(S); over = np.clip(q - (half - bend), 0, None); arc = np.clip(over / (bend * math.pi / 2), 0, 1) * math.pi / 2; down = np.clip(over - bend * math.pi / 2, 0, None)
    n = dict((p[0], p[3]) for p in PART)[part]; dip = .012 * np.cos(T / long * n * 2 * math.pi); hang = np.clip(down / drop, 0, 1); ripple = sum(r.uniform(.5, 1) * np.sin(T * f + r.uniform(0, 6) + np.sign(S)) for f in (26, 41, 63)) * wave
    x = np.sign(S) * (np.minimum(q, half - bend) + bend * np.sin(arc) + .034 * step(0, .35, hang) + ripple * hang); z = THICK + .011 - dip * (1 - hang) - bend * (1 - np.cos(arc)); soft_ = .0025 * np.sin(S * 23 + T * 9 + seed) * (1 - hang); Y = o[0] + d[0] * T + up[0] * (z + soft_); Z = o[1] + d[1] * T + up[1] * (z + soft_) - down; g = grid(name, x, Y, Z, mat); k = g.modifiers.new('thick', 'SOLIDIFY'); k.thickness = .009; k.offset = 1; return g
def star(x, y, reach, turn, post, top):
    for i in range(5): a = R(turn + 72 * i); e = (x + reach * math.cos(a), y + reach * math.sin(a)); tube('leg', [(x, y, .085), (x + reach * .5 * math.cos(a), y + reach * .5 * math.sin(a), .078), (*e, .062)], .0125, M['plum']); lathe('wheel', [(0, 0), (.020, 0), (.027, .010), (.027, .034), (.020, .044), (0, .044)], (*e, 0), M['rubber'], 24)
    tube('stem', [(x, y, .07), (x, y, (top + .07) / 2), (x, y, top)], post, M['steel'], kind='POLY'); lathe('hub', [(0, .05), (.036, .05), (.036, .105), (.022, .125), (0, .125)], (x, y, 0), M['plum'], 32)
LENS = (0, .87, 1.50)                                             # where the lamp hangs: over the headrest
def magnifier():
    x, y = -.60, .98; star(x, y, .24, 20, .012, 1.12); lathe('collar', [(0, 0), (.024, 0), (.028, .02), (.028, .07), (.02, .085), (0, .085)], (x, y, 1.08), M['plum'], 32); elbow = (-.47, 1.06, 1.60); near = (LENS[0] - .10, LENS[1] + .135, LENS[2] + .02)
    for a, b in (((x, y, 1.14), elbow), (elbow, near)):
        for s in (-.012, .012): tube('rod', [(a[0] + s, a[1], a[2]), (b[0] + s, b[1], b[2])], .0065, M['steel'], kind='POLY')
    for p in ((x, y, 1.15), elbow, near): o = lathe('joint', [(0, -.022), (.022, -.022), (.026, -.014), (.026, .014), (.022, .022), (0, .022)], p, M['plum'], 28); o.rotation_euler = (0, R(90), 0)
    a = np.linspace(0, 2 * math.pi, 97); c = np.linspace(0, 2 * math.pi, 25); A, C = np.meshgrid(a, c, indexing='ij'); k = .137 + .024 * np.cos(C); o = grid('ring', k * np.cos(A), k * np.sin(A), .017 * np.sin(C), M['tube']); o.location = LENS; o.rotation_euler = (R(-14), 0, 0); M['ring'] = o
    o = lathe('rim', [(.156, -.012), (.166, -.010), (.169, 0), (.166, .010), (.156, .012), (.156, -.012)], LENS, M['plum'], 72, rot=(R(-14), 0, 0)); o = lathe('lens', [(0, .010), (.06, .009), (.113, .003), (.113, -.003), (.06, -.009), (0, -.010)], LENS, M['glass'], 72, rot=(R(-14), 0, 0))
def stool(): star(-.02, 1.52, .22, 5, .016, .47); lathe('seat', [(0, .455), (.15, .455), (.172, .468), (.180, .492), (.176, .520), (.150, .540), (.09, .545), (0, .543)], (-.02, 1.52, 0), M['plum'], 72)
def cart(things):
    x, y = .74, .47; W, D = .46, .34
    for z in (.24, .74): box('tray', (W, D, .022), (x, y, z), M['apricot' if z < .5 else 'cream'], .010, 4); tube('edge', [(x + sx * (W / 2 - .03 * (i in (1, 2, 5, 6))), y + sy * (D / 2 - .03 * (i in (0, 3, 4, 7))), z + .034) for i, (sx, sy) in enumerate(((1, -1), (1, -1), (-1, -1), (-1, -1), (-1, 1), (-1, 1), (1, 1), (1, 1)))], .0065, M['steel'], cyclic=True, kind='POLY')
    for sx in (-1, 1):
        for sy in (-1, 1): e = (x + sx * (W / 2 - .02), y + sy * (D / 2 - .02)); tube('leg', [(*e, .05), (*e, .77)], .0085, M['steel'], kind='POLY'); lathe('wheel', [(0, 0), (.018, 0), (.024, .010), (.024, .034), (.018, .044), (0, .044)], (*e, .004), M['rubber'], 24)
    for i in range(4): o = soft('towel%d' % i, (.26, .20, .036), (x - .05, y, .268 + i * .034), M['white'], 7., 12, rot=(0, 0, R((3, -2, 1, -3)[i])))
    if not things: return
    if len(things) == 7: spots = [(-.15, -.085, .046), (-.05, -.085, .046), (.05, -.085, .046), (.15, -.085, .046), (-.10, .035, .046), (.0, .035, .046), (.10, .035, .046)]
    else: spots = [(-.13, -.055, .068), (.035, -.055, .068), (-.05, .085, .055)]
    for (a, b, r), k in zip(spots, things): lathe('dish', [(0, 0), (r * .8, 0), (r * .97, .010), (r, .024), (r * .95, .030), (r * .86, .026), (r * .80, .012), (0, .010)], (x + a, y + b, .751), M['apricot'], 48); lathe('in', [(0, .024), (r * .5, .0235), (r * .84, .021), (r * .84, .010)], (x + a, y + b, .751), M[k], 48)
    for i, (a, b, h, k) in enumerate(((.155, .095, .15, 'white'), (.10, .115, .11, 'apricot')) if len(things) < 7 else ((.175, .115, .14, 'white'),)): lathe('flask', [(0, 0), (.026, 0), (.029, .006), (.029, h * .68), (.022, h * .78), (.011, h * .82), (.011, h * .86), (0, h * .86)], (x + a, y + b, .751), M['opal'] if k == 'white' else M['apricot'], 40); lathe('cap', [(0, 0), (.014, 0), (.014, h * .2), (.012, h * .215), (0, h * .215)], (x + a, y + b, .751 + h * .86), M['plum'], 32)
def scene(name):
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; cloth, things = PEOPLE[name]; materials(cloth)
    def all_():
        upholstery(); magnifier(); stool(); cart(things)
        if not cloth: return
        drape('leg', .06, .50, M['cloth'], .19, seed=len(name)); drape('head', .03, .25, M['white'], .045, .36, 'cover', .004, 3); o, d, up, long, lean = FRAME['back']; q = o + d * (long - .045) + up * (THICK + .046); roll('neck', .40, .105, .098, (0, q[0], q[1]), M['cloth'], lean, 2.2, 12., .002)
    g = group('all', all_); g.rotation_euler = (0, 0, R(TURN)); return g
def shoot(name, folder, wide, spp, threads):
    sc = bpy.context.scene; g = scene('bare' if name == 'floor' else name); m = principled('floor', hexa('#FFAE73'), .85, Specular_IOR_Level=.15)[0]; mesh('floor', [(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [(0, 1, 2, 3)], m)
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.type = 'ORTHO'; c.ortho_scale = max(WIDE, HIGH); a = R(TILT); look = Vector((.09, .30, .625)); o.location = look + Vector((0, -math.cos(a), math.sin(a))) * 14; o.rotation_euler = (R(90 - TILT), 0, 0); sc.render.resolution_x = wide; sc.render.resolution_y = round(wide * HIGH / WIDE)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; back = w.node_tree.nodes['Background']; back.inputs[0].default_value = (.97, .98, 1, 1); key = lamp((-2.5, 2.9, 8.8), (2.4, 2.4), 900, (0, 0, .4), (1, .985, .96)); key.data.shape = 'SQUARE'
    glow = M['opal'].copy(); glow.name = 'glow'; b = glow.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .93, .80, 1); b.inputs['Emission Strength'].default_value = 9.; at_ = g.matrix_world @ Vector(LENS) if False else Vector((LENS[0] * math.cos(R(TURN)) - LENS[1] * math.sin(R(TURN)), LENS[0] * math.sin(R(TURN)) + LENS[1] * math.cos(R(TURN)), LENS[2])); spot = bpy.data.lights.new('spot', 'SPOT'); so = bpy.data.objects.new('spot', spot); sc.collection.objects.link(so); so.location = at_ - Vector((0, 0, .03)); so.rotation_euler = (R(-6), 0, 0); spot.spot_size = R(86); spot.spot_blend = .85; spot.shadow_soft_size = .11; spot.color = (1, .93, .80); spot.energy = 140
    sc.render.threads_mode = 'FIXED'; sc.render.threads = threads; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '16'
    if name == 'floor': [setattr(o, 'hide_render', True) for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and o.name != 'floor']
    for kind in ('day',) if name in ('bare', 'floor') else ('day', 'lamp'):
        day = kind == 'day'; back.inputs[1].default_value = .62 if day else 0.; key.hide_render = not day; so.hide_render = day; M['ring'].data.materials[0] = M['tube'] if day else glow; cycles(spp, 10); sc.render.filepath = os.path.join(folder, 'floor.exr' if name == 'floor' else name + '-' + kind + '.exr'); bpy.ops.render.render(write_still=True); print('done', name, kind, flush=True)
if __name__ == '__main__':
    names = sys.argv[5:] or ['floor', *PEOPLE]
    [shoot(n, sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 4) for n in names]
