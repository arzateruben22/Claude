"""Pinquito: the whole pit after sundown, for the section further down. Its own coals are the only strong light.
   python night.py scene <out folder> <samples> <threads>    everything that stands still: scene.png by the last of the daylight, scene-fire.exr by the fire alone
   python night.py lift <out folder> <samples> <threads>     what the wheel lifts: the grate, its chains and the meat. lift.png and lift-fire.exr
   The page draws the wheel itself, and the two cables, because those are the parts that change shape."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import front as front_
from front import *
LOOK = 18.                                                             # how far the camera looks down, here
LEFT, RIGHT, LOW, HIGH_ = -2000., 780., -760., 1130.                   # what the picture shows, in millimetres on a plane that faces the camera
NIGHT_S = .62; NIGHT_W, NIGHT_H = round((RIGHT - LEFT) * NIGHT_S), round((HIGH_ - LOW) * NIGHT_S)
LONG_, DEEP_, TALL, LEGS = 1760., 600., 400., 240.                     # the box
POST, BAR, HUB = 1010., 56., (300., 190., 520.)                        # how high the bar is, how thick, where the wheel turns
LIFT_BOX = (-1760., 0., -60., 480.)                                    # what the picture of the grate shows, measured from the grate
EYES = (-1500., -260.)                                                 # where the cables pull
def seen(x, y, z): return x, z * math.cos(R(LOOK)) + y * math.sin(R(LOOK))      # a point, as the picture has it
def view(l, r, lo, hi, s):
    flat_view(((l + r) / 2, 0, (lo + hi) / 2 / math.cos(R(LOOK))), r - l, round((r - l) * s), round((hi - lo) * s), LOOK)
def bar(name, a, b, w, m, d=None): a, b = np.array(a, float), np.array(b, float); c = (a + b) / 2; s = np.abs(b - a) + np.where(np.abs(b - a) < 1, w, 0); return box(name, tuple(s * MM), tuple(c * MM), m, 2.5 * MM)

# ---------------------------------------------------------------- split oak
def oak():
    m, t, b = principled('oak', hexa('#A87850'), .8, Specular_IOR_Level=.25); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; far = attr(t, 'far'); n = noise(t, p, 26, 4, .6); f = noise(t, p, 240, 3, .7)
    q = math_(t, 'MULTIPLY_ADD', far, 330., math_(t, 'MULTIPLY', n.outputs['Fac'], 9.)); ring = math_(t, 'PINGPONG', q, 1.)
    face = ramp(t, math_(t, 'MULTIPLY_ADD', f.outputs['Fac'], .8, math_(t, 'MULTIPLY', ring, .22)), [(.28, hexa('#7A4B30')), (.52, hexa('#B07E57')), (.78, hexa('#D3A77C'))]).outputs['Color']
    skin_ = ramp(t, f.outputs['Fac'], [(.3, hexa('#17110D')), (.6, hexa('#3B2F27')), (.8, hexa('#5C4E43'))]).outputs['Color']; t.links.new(mix(t, attr(t, 'bark'), face, skin_), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .5, .002); return m
def log(seed, radius, wide, long=380.):
    """A split of oak: two cut faces that meet at the heart, bark on the round side. It lies along y, its cut end to the cook."""
    r = np.random.default_rng(seed); m = bpy.data.materials.get('oak') or oak(); a = np.linspace(-wide / 2, wide / 2, 30); arc = np.stack([np.cos(a), np.sin(a)], 1) * radius; k = np.linspace(.03, 1, 12)[:-1]; loop = np.concatenate([arc[:1] * k[:, None], arc, (arc[-1:] * k[:, None])[::-1]]); n = len(loop); bark = np.concatenate([np.zeros(11), np.ones(30), np.zeros(11)]); Y = np.concatenate([[0, 1.5, 4], np.linspace(12, long, 40)]); s = np.array([.965, .99, 1.] + [1.] * 40)
    P = np.stack([np.stack([loop[:, 0] * q, np.full(n, y), loop[:, 1] * q], 1) for y, q in zip(Y, s)]).reshape(-1, 3); g = P * np.array([1, .12, 1.]); wave = rough(g, 34, seed, 3) * np.where(np.tile(bark, len(Y)) > 0, 5.5, 2.2); d = np.tile(loop / np.maximum(np.linalg.norm(loop, axis=1, keepdims=True), 1e-6), (len(Y), 1)); P[:, 0] += d[:, 0] * wave; P[:, 2] += d[:, 1] * wave
    i = np.arange(n); j = (i + 1) % n; F = [np.stack([np.stack([i + n * y, j + n * y, j + n * (y + 1)], 1), np.stack([i + n * y, j + n * (y + 1), i + n * (y + 1)], 1)]).reshape(-1, 3) for y in range(len(Y) - 1)]
    rows = 14; cap = np.concatenate([P[:n] * np.array([1 - q, 1, 1 - q]) + P[:n].mean(0) * np.array([q, 0, q]) + np.array([0, -.4, 0]) for q in np.linspace(0, .999, rows)]); base = len(P); F += [np.stack([np.stack([base + i + n * y, base + i + n * (y + 1), base + j + n * (y + 1)], 1), np.stack([base + i + n * y, base + j + n * (y + 1), base + j + n * y], 1)]).reshape(-1, 3) for y in range(rows - 1)]
    V = np.concatenate([P, cap]); o = skin('log', V, np.concatenate(F), m); zone_(o, 'bark', np.concatenate([np.tile(bark, len(Y)), np.zeros(len(cap))])); zone_(o, 'far', np.hypot(V[:, 0], V[:, 2]) * MM); return o
def pile(x0, x1, ground, seed, rows):
    r = np.random.default_rng(seed); z = ground
    for k in range(rows):
        x = x0 + (k % 2) * 46
        while x < x1 - 60 - (k % 2) * 30:
            q = r.uniform(82, 104); w = r.uniform(1.5, 2.1); o = log(int(r.integers(9999)), q, w); up = (k + int(x)) % 2; turn = (90 if up else -90) + r.uniform(-42, 42); o.rotation_euler = (0, R(-turn), 0); o.location = ((x + q * .72) * MM, (120 + r.uniform(-46, 46)) * MM, (z + (4 if up else q * .84)) * MM); x += q * 1.34
        z += 78

# ---------------------------------------------------------------- what stands still
def earth(ground):
    """Packed dirt that is only there where some light falls on it: it fades into the page."""
    m, t, b = principled('earth', hexa('#5B4433'), .95, Specular_IOR_Level=.12); p = world_pos(t); n = noise(t, p, 9, 6, .65); f = noise(t, p, 120, 4, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.3, hexa('#3A2A1F')), (.7, hexa('#7C6048'))]).outputs['Color'], b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .5, .004)
    s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(p, s.inputs[0]); X = math_(t, 'MULTIPLY_ADD', s.outputs[0], 1 / 1.75, .72 / 1.75); Y = math_(t, 'MULTIPLY_ADD', s.outputs[1], 1 / .82, -.10 / .82); far = math_(t, 'SQRT', math_(t, 'MULTIPLY_ADD', X, X, math_(t, 'MULTIPLY', Y, Y))); a = ramp(t, math_(t, 'MULTIPLY_ADD', n.outputs['Fac'], .22, far), [(.45, (1, 1, 1, 1)), (1.08, (0, 0, 0, 1))]).outputs['Color']; t.links.new(a, b.inputs['Alpha'])
    return mesh('earth', [(-4, -2, ground * MM), (3, -2, ground * MM), (3, 3, ground * MM), (-4, 3, ground * MM)], [(0, 1, 2, 3)], m)
def wheel_seat(w):
    x, y, z = HUB; bar('stub', (BAR, 300, z), (x + 30, 300, z), 46., w); bar('brace', (BAR + 6, 300, z - 190), (BAR + 6, 300, z), 24., w); tube('brace2', [((BAR + 10) * MM, .3, (z - 200) * MM), ((x - 20) * MM, .3, (z - 20) * MM)], 12 * MM, w, kind='POLY')
    lathe('drum', [(0, -.036), (.098, -.036), (.098, -.030), (.080, -.028), (.080, .028), (.098, .030), (.098, .036), (0, .036)], (x * MM, (y + 52) * MM, z * MM), iron(), 48, rot=(R(90), 0, 0)); lathe('axle', [(0, -.11), (.017, -.11), (.017, .11), (0, .11)], (x * MM, (y + 50) * MM, z * MM), w, 24, rot=(R(90), 0, 0))
def pulley(x, y, z, w):
    lathe('pulley', [(0, -.012), (.050, -.012), (.052, -.010), (.040, 0), (.052, .010), (.050, .012), (0, .012)], (x * MM, y * MM, z * MM), iron(), 40, rot=(R(90), 0, 0)); bar('cheek', (x - 9, y - 17, z - 8), (x + 9, y - 17, z + 66), 5., w); lathe('pin', [(0, -.026), (.010, -.026), (.010, .026), (0, .026)], (x * MM, y * MM, z * MM), w, 16, rot=(R(90), 0, 0))
def still_scene():
    front_.FACE = TALL; red, w = enamel(), worn(); x0 = -LONG_; ground = -(TALL + LEGS); m = iron(); w2 = worn('posts', '#6A615B')
    n = 40; X, Z = np.meshgrid(np.linspace(x0, 0, 200), np.linspace(-TALL, -8, n)); Y = 6 + 1.4 * np.sin((X - x0) / LONG_ * 2 * math.pi * 3) * np.sin(-Z / TALL * math.pi); grid('face', X * MM, Y * MM, Z * MM, red)
    bar('side', (-3, 3, -TALL / 2 - 4), (-3, DEEP_, -TALL / 2 - 4), 8., red).scale = (1, 1, 1); box('right', (8 * MM, DEEP_ * MM, (TALL - 8) * MM), (-4 * MM, DEEP_ / 2 * MM, -TALL / 2 * MM), red, 1.5 * MM); box('left', (8 * MM, DEEP_ * MM, (TALL - 8) * MM), ((x0 + 4) * MM, DEEP_ / 2 * MM, -TALL / 2 * MM), red, 1.5 * MM)
    brick = principled('in', hexa('#4A2A1E'), .95)[0]; box('back', (LONG_ * MM, 8 * MM, (TALL - 8) * MM), (x0 / 2 * MM, (DEEP_ - 4) * MM, -TALL / 2 * MM), brick, 1.5 * MM); box('floor', (LONG_ * MM, DEEP_ * MM, 8 * MM), (x0 / 2 * MM, DEEP_ / 2 * MM, -(TALL - 12) * MM), brick, 1.5 * MM)
    for y in (22, DEEP_ - 22): box('lip', ((LONG_ + 20) * MM, 44 * MM, 6 * MM), (x0 / 2 * MM, y * MM, -3 * MM), w, 1.6 * MM)
    for x in (x0 + 12, -12): box('lip', (44 * MM, DEEP_ * MM, 6 * MM), (x * MM, DEEP_ / 2 * MM, -3.2 * MM), w, 1.6 * MM)
    box('turn', ((LONG_ + 20) * MM, 5 * MM, 34 * MM), (x0 / 2 * MM, 1 * MM, -17 * MM), w, 1.6 * MM); box('foot', ((LONG_ + 10) * MM, 7 * MM, 40 * MM), (x0 / 2 * MM, 1 * MM, -(TALL - 20) * MM), w, 1.6 * MM); dome = [(0, 6), (4, 5.4), (7.4, 3.8), (9.6, 1.6), (10.2, 0)]
    for i in range(14): lathe('rivet', [(r * MM, q * MM) for r, q in dome[::-1]], ((x0 + (i + .5) * LONG_ / 14) * MM, 5. * MM, -62 * MM), red, 18, rot=(R(90), 0, 0))
    for x in (x0 + 50, -50):
        for y in (40, DEEP_ - 40): box('leg', (46 * MM, 46 * MM, LEGS * MM), (x * MM, y * MM, (ground + LEGS / 2) * MM), w, 3 * MM); box('shoe', (110 * MM, 110 * MM, 8 * MM), (x * MM, y * MM, (ground + 4) * MM), w, 2 * MM)
    for x in (x0 - 28, 28): box('post', (BAR * MM, BAR * MM, (POST - ground) * MM), (x * MM, 300 * MM, (POST + ground) / 2 * MM), w2, 4 * MM)
    box('beam', ((LONG_ + 28 + 60 + HUB[0] + 110) * MM, BAR * MM, BAR * MM), ((x0 - 60 + HUB[0] + 138) / 2 * MM, 300 * MM, (POST + BAR / 2) * MM), w2, 4 * MM)
    for x in EYES: pulley(x, 300 - BAR / 2 - 20, POST - 34, w)
    tail = HUB[0] + 80 + 40; pulley(tail, HUB[1] + 52, POST - 34, w); tube('rope', [((HUB[0] + 80) * MM, (HUB[1] + 52) * MM, HUB[2] * MM), ((HUB[0] + 80) * MM, (HUB[1] + 52) * MM, (POST - 34) * MM)], 3.2 * MM, m, kind='POLY'); wheel_seat(w2); tube('rope', [(EYES[0] * MM, .25, (POST + 10) * MM), (tail * MM, .25, (POST + 10) * MM)], 3.2 * MM, m, kind='POLY')
    pile(120, 610, ground, 5, 5); earth(ground)
    coals(900., 500., 3, 640, under=70.); beds = [o for o in bpy.data.objects if o.name.startswith('coal')]
    for o in beds:
        x = o.location.x / MM; o.location.x = (x - 1755) * MM; o.location.y += .05; y = o.location.y / MM
        if not (14 < x < 868 and 62 < y < DEEP_ - 30): bpy.data.objects.remove(o); continue
        q = o.copy(); q.location.x += .858; bpy.context.scene.collection.objects.link(q)
    glow_ = bpy.data.materials['ember']
    for x, y, k, a, s in ((-1290, 470, 62, 8, 4), (-520, 500, 58, -6, 9), (-880, 430, 50, 14, 12)):
        P, F, check = lump(900 + s); o = skin('burnt', P * np.array([2.7, 1, 1]) * k, F, glow_); zone_(o, 'crack', step(.24, .02, check)); o.location = (x * MM, y * MM, -46 * MM); o.rotation_euler = (.2, .06, R(a))
    return glow_
def ember_light(power, z=-52.):
    """The coals as one soft lamp. They light nothing themselves, they are only looked at: that is much quicker and just as true."""
    l = bpy.data.lights.new('bed', 'AREA'); l.shape = 'RECTANGLE'; l.size = (LONG_ - 60) * MM; l.size_y = (DEEP_ - 110) * MM; l.energy = power; l.color = (1., .30, .05); o = bpy.data.objects.new('bed', l); o.location = (-LONG_ / 2 * MM, DEEP_ / 2 * MM, z * MM); o.rotation_euler = (R(180), 0, 0); o.visible_camera = False; bpy.context.scene.collection.objects.link(o); return o
def dusk():
    g = world((.62, .38, .28, 1), (.15, .27, .52, 1), .60); a = lamp((1.0, -2.1, 1.7), (.6, .6), 74, (-.35, 0, -.25), (1, .84, .66)); b = lamp((2.4, 2.8, 2.6), (1.4, 2.0), 170, (-.2, .1, .4), (.55, .72, 1)); c = lamp((-3.0, -3.0, 2.2), (2.0, 1.4), 52, (-1.3, 0, -.1), (.80, .86, 1)); return g, (a, b, c)
if __name__ == '__main__':
    what, folder, spp, threads = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); path = lambda n: os.path.join(folder, n); clear(); s = NIGHT_S * float(os.environ.get('SMALL', 1))
    if what == 'scene':
        glow_ = still_scene(); g, lights = dusk(); view(LEFT, RIGHT, LOW, HIGH_, s); e = glow_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; e.default_value = 0.
        out(path('scene.png'), spp, threads, alpha=True, png=True); night(g, *lights); e.default_value = 3.; ember_light(120); out(path('scene-fire.exr'), spp, threads, alpha=True)
    if what == 'lift':
        m = iron(); w = worn(); a, b = LIFT_BOX[0] + 60, LIFT_BOX[1] - 60
        for y in (60, 540): tube('frame', [(a * MM, y * MM, -9 * MM), (b * MM, y * MM, -9 * MM)], 9 * MM, m, kind='POLY')
        for x in (a, b): tube('frame', [(x * MM, .060, -9 * MM), (x * MM, .540, -9 * MM)], 9 * MM, m, kind='POLY')
        r = np.random.default_rng(3); n = round((b - a) / 30)
        for i in range(1, n): x = a + (b - a) * i / n + r.normal(0, 1.); tube('bar', [(x * MM, .055, -5 * MM), ((x + r.normal(0, 1.6)) * MM, .3, -5.6 * MM), (x * MM, .545, -5 * MM)], 5 * MM, m)
        for k, s_, x, y, t_ in ((0, 3, -1555, 330, 10), (2, 5, -1300, 200, 22), (1, 8, -1150, 420, -170), (3, 6, -930, 210, -12), (0, 9, -780, 410, 188), (1, 4, -560, 190, 8), (2, 12, -400, 400, -158), (3, 14, -205, 215, 172)): at(roast(k, s_), (x * MM, y * MM, 0), t_)
        for x in EYES:
            for y in (60, 540): tube('chain', [((x) * MM, y * MM, 0), (x * MM, .3, 330 * MM)], 4 * MM, m, kind='POLY')
            lathe('eye', [(.012, -.005), (.022, -.005), (.022, .005), (.012, .005), (.012, -.005)], (x * MM, .3, 342 * MM), w, 24, rot=(R(90), 0, 0))
        g, lights = dusk(); view(*LIFT_BOX, s); out(path('lift.png'), spp, threads, alpha=True, png=True); night(g, *lights); ember_light(120, -160.); out(path('lift-fire.exr'), spp, threads)
