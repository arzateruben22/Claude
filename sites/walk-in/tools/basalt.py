"""Basalt: the walk in from the street to the chair. x = right, y = into the shop, z = up, metres; the front is y = 0.
python basalt.py <tall|wide> <first> <step> <w> <spp> <threads> [frames...]   Frames go to walk/<kind>/NNN.png and stay there."""
import sys, os, time
from scene import *
kind, first, step, w, spp, th = sys.argv[1], *[int(v) for v in sys.argv[2:7]]; only = [int(v) for v in sys.argv[7:]]
N = 84; rnd = random.Random(5); DEEP, HALF, HIGH = 15.0, 3.3, 3.25; OPEN = 1.95; TOP = 2.75
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene

def concrete(name, tone, rough=.82, marks=True, scale=1.0):
    m, t, b = principled(name, (tone,) * 3 + (1,), rough); p = world_pos(t)
    big = noise(t, p, .55 * scale, 6, .62); mid = noise(t, p, 2.6 * scale, 8, .7); fine = noise(t, p, 38, 5, .6)
    c1 = ramp(t, big.outputs['Fac'], [(.3, (tone * .55, tone * .53, tone * .5, 1)), (.72, (tone * 1.3, tone * 1.26, tone * 1.18, 1))])
    c2 = ramp(t, mid.outputs['Fac'], [(.32, (.55, .54, .52, 1)), (.6, (1, 1, 1, 1))])
    c = mix(t, .8, c1.outputs[0], c2.outputs[0], 'MULTIPLY')
    c3 = ramp(t, fine.outputs['Fac'], [(.3, (.72, .72, .72, 1)), (.5, (1, 1, 1, 1))]); c = mix(t, .6, c, c3.outputs[0], 'MULTIPLY')
    t.links.new(c, b.inputs['Base Color']); bump(t, b, fine.outputs['Fac'], .35, .004); return m

M = {}
M['wall'] = concrete('wall', .23); M['front'] = concrete('front', .27); M['pave'] = concrete('pave', .11, .55)
m, t, b = principled('polished', (.1, .095, .09, 1), .16); n = noise(t, world_pos(t), .7, 7, .65); t.links.new(ramp(t, n.outputs['Fac'], [(.32, (.05, .046, .042, 1)), (.68, (.2, .185, .165, 1))]).outputs[0], b.inputs['Base Color'])
n2 = noise(t, world_pos(t), 1.7, 6, .7); t.links.new(ramp(t, n2.outputs['Fac'], [(.3, (.08, .08, .08, 1)), (.7, (.34, .34, .34, 1))]).outputs[0], b.inputs['Roughness']); M['floor'] = m
M['steel'] = principled('steel', (.012, .012, .013, 1), .34, .5)[0]; M['black'] = principled('black', (.01, .01, .011, 1), .4)[0]; M['leather'] = m_leather('leather', hexa('#17171A'))
M['chrome'] = principled('chrome', (.8, .8, .82, 1), .1, 1.0)[0]; M['enamel'] = principled('enamel', (.03, .03, .032, 1), .25, Coat_Weight=.5)[0]; M['white'] = principled('white', (.8, .79, .76, 1), .4)[0]
M['mirror'] = principled('mirror', (.86, .88, .88, 1), .004, 1.0)[0]; M['amber'] = principled('amber', (.16, .05, .01, 1), .08, Coat_Weight=.6)[0]; M['towel'] = principled('towel', (.05, .05, .053, 1), .95)[0]
g = bpy.data.materials.new('glass'); g.use_nodes = True; gt = g.node_tree; gt.nodes.clear(); o_ = gt.nodes.new('ShaderNodeOutputMaterial'); mx = gt.nodes.new('ShaderNodeMixShader'); fr = gt.nodes.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.35
tr = gt.nodes.new('ShaderNodeBsdfTransparent'); gl = gt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0; gt.links.new(fr.outputs[0], mx.inputs[0]); gt.links.new(tr.outputs[0], mx.inputs[1]); gt.links.new(gl.outputs[0], mx.inputs[2]); gt.links.new(mx.outputs[0], o_.inputs[0]); M['glass'] = g
def glowing(name, color, k):
    m, t, b = principled(name, (0, 0, 0, 1), .6); b.inputs['Emission Color'].default_value = color; b.inputs['Emission Strength'].default_value = k; return m
M['sky'] = glowing('ceil', (1, .95, .86, 1), 2.1); M['strip'] = glowing('strip', (1, .84, .62, 1), 9)

# the street and the front, a wall thick enough to walk through
D = .45
box('pave', (30, 12, .1), (0, -6, -.05), M['pave'])
for x in range(-7, 8): box('joint', (.012, 12, .004), (x * 1.5, -6, .001), M['black'])
for y in range(1, 8): box('joint', (30, .012, .004), (0, -y * 1.5, .001), M['black'])
for k in (-1, 1): box('front', (12 - OPEN, D, 9), (k * (OPEN + 12) / 2, -D / 2, 4.5), M['front'], .012, 2)
box('lintel', (2 * OPEN, D, 9 - TOP), (0, -D / 2, (9 + TOP) / 2), M['front'], .012, 2)
for x in (-7.3, -4.9, 4.9, 7.3): box('joint', (.014, .012, 9), (x, -D, 4.5), M['black'])
for z in (TOP + 1.35, TOP + 3.4): box('joint', (18, .012, .014), (0, -D, z), M['black'])
for x in [k * v for k in (-1, 1) for v in (2.6, 4.2, 5.6)]:
    for z in (.7, 2.05, 3.4, 4.75): lathe('tie', [(0, .004), (.022, .004), (.026, 0)], (x, -D, z), M['black'], 20, rot=(R(90), 0, 0))
text('sign', 'BASALT', 'archivo.ttf', .62, (0, -D - .07, 3.13), M['steel'], .06, spacing=1.12)
# folding doors, pushed back to both sides; the frame
for k in (-1, 1): box('post', (.09, .14, TOP), (k * (OPEN - .045), -.2, TOP / 2), M['steel'], .004, 2)
box('head', (2 * OPEN, .14, .12), (0, -.2, TOP - .06), M['steel'], .004, 2); box('sill', (2 * OPEN, .3, .012), (0, -.2, .004), M['steel'])
def leaf(x0, y0, x1, y1):
    c = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); e = bpy.data.objects.new('leaf', None); e.location = ((x0 + x1) / 2, (y0 + y1) / 2, 0); e.rotation_euler = (0, 0, a); s.collection.objects.link(e); H = TOP - .14
    for k in (-1, 1): box('stile', (.055, .05, H), (k * (c / 2 - .028), 0, H / 2 + .02), M['steel'], .004, 2, parent=e)
    for z in (.1, H - .02): box('rail', (c, .05, .16 if z < 1 else .06), (0, 0, z), M['steel'], .004, 2, parent=e)
    box('mid', (c, .04, .03), (0, 0, 1.02), M['steel'], .003, 2, parent=e); q = mesh('pane', [(-c / 2, 0, .1), (c / 2, 0, .1), (c / 2, 0, H), (-c / 2, 0, H)], [(0, 1, 2, 3)], M['glass']); q.parent = e; q.visible_shadow = False
    tube('handle', [(c * .36, -.05, .9), (c * .36, -.05, 1.35)], .012, M['chrome'], e, kind='POLY')
for k in (-1, 1): leaf(k * 1.86, -.2, k * 1.62, -.92); leaf(k * 1.62, -.92, k * 1.30, -.24)

# the pole
def stripes():
    m, t, b = principled('stripes', (1, 1, 1, 1), .2, Coat_Weight=1.0); tc = node(t, 'ShaderNodeTexCoord'); sp = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Object'], sp.inputs[0]); at = node(t, 'ShaderNodeMath', operation='ARCTAN2'); t.links.new(sp.outputs[1], at.inputs[0]); t.links.new(sp.outputs[0], at.inputs[1])
    a = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); t.links.new(at.outputs[0], a.inputs[0]); a.inputs[1].default_value = 1 / 6.2832; z = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(sp.outputs[2], z.inputs[0]); z.inputs[1].default_value = 2.1; t.links.new(z.outputs[0], a.inputs[2])
    f = node(t, 'ShaderNodeMath', operation='FRACT'); t.links.new(a.outputs[0], f.inputs[0]); r = node(t, 'ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements; e[0].position = 0; e[0].color = hexa('#F4F1E8'); e[1].position = .28; e[1].color = hexa('#B5261C')
    for p, c in ((.5, '#F4F1E8'), (.78, '#1E4FA0')): x = e.new(p); x.color = hexa(c)
    t.links.new(f.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color']); t.links.new(r.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.1; return m
px, py, pz = -2.36, -D - .2, 1.95
pole = lathe('pole', [(.1, -.46), (.1, .46)], (px, py, pz), stripes(), 56)
for k in (-1, 1): lathe('cap', [(0, 0), (.118, 0), (.124, .02), (.124, .07), (.095, .11), (.06, .15), (0, .165)], (px, py, pz + k * .46), M['steel'], 48, rot=(0 if k > 0 else R(180), 0, 0)); tube('pa', [(px, -D, pz + k * .5), (px, py, pz + k * .5)], .022, M['steel'], kind='POLY')
# a bench under it
box('seat', (1.25, .36, .06), (-3.35, -D - .3, .44), M['steel'], .008, 2)
for x in (-3.85, -2.85): box('leg', (.05, .32, .42), (x, -D - .3, .21), M['steel'], .004, 2)

# the room
box('floor', (2 * HALF, DEEP + .5, .1), (0, DEEP / 2 - .25, -.048), M['floor'])
for y in range(1, 6): box('cut', (2 * HALF, .006, .003), (0, y * 2.5, .0025), M['black'])
box('back', (2 * HALF, .1, HIGH + .4), (0, DEEP + .05, HIGH / 2), M['wall']); box('bdoor', (.95, .04, 2.2), (-1.7, DEEP - .01, 1.1), M['steel'], .004, 2)
for k in (-1, 1): box('side', (.1, DEEP, HIGH + .4), (k * (HALF + .05), DEEP / 2, HIGH / 2), M['wall'])
box('roof', (2 * HALF, DEEP, .1), (0, DEEP / 2, HIGH + .3), M['black'])
CW = 2.05                                                   # half the glowing part of the ceiling
q = mesh('glow', [(-CW, .5, HIGH), (CW, .5, HIGH), (CW, DEEP - .8, HIGH), (-CW, DEEP - .8, HIGH)], [(3, 2, 1, 0)], M['sky'])
for i in range(5): box('grid', (.045 if i in (0, 4) else .03, DEEP - 1.3, .05), (-CW + i * CW / 2, DEEP / 2 - .15, HIGH - .02), M['steel'])
ny = 13
for i in range(ny + 1): box('grid', (2 * CW, .03, .05), (0, .5 + i * (DEEP - 1.3) / ny, HIGH - .02), M['steel'])
for k in (-1, 1): box('soffit', (HALF - CW, DEEP, .12), (k * (HALF + CW) / 2, DEEP / 2, HIGH + .03), M['wall'])
A = bpy.data.lights.new('down', 'AREA'); A.shape = 'RECTANGLE'; A.size = 2 * CW; A.size_y = DEEP - 1.3; A.energy = 215; A.color = (1, .92, .8); q = bpy.data.objects.new('down', A); q.location = (0, DEEP / 2 - .15, HIGH - .06); s.collection.objects.link(q); q.visible_camera = q.visible_glossy = False
# along both walls: a counter, mirrors between steel, and the light over them
for k in (-1, 1):
    x = k * HALF
    box('shelf', (.42, DEEP - 2.4, .05), (x - k * .21, DEEP / 2 + .3, .9), M['steel'], .006, 2); box('under', (.3, DEEP - 2.4, .3), (x - k * .15, DEEP / 2 + .3, .72), M['black'], .004, 2)
    box('mirror', (.012, DEEP - 2.4, 1.15), (x - k * .02, DEEP / 2 + .3, 1.62), M['mirror']); box('strip', (.03, DEEP - 2.4, .035), (x - k * .07, DEEP / 2 + .3, 2.24), M['strip']); box('cap', (.09, DEEP - 2.4, .04), (x - k * .045, DEEP / 2 + .3, 2.28), M['steel'])
    y = 1.5
    while y < DEEP - .8:
        box('mull', (.05, .05, 1.36), (x - k * .035, y, 1.6), M['steel'], .003, 2); y += 1.02
    y = 1.7
    while y < DEEP - 1.1:
        for _ in range(rnd.randint(2, 5)): bottle(M, x - k * rnd.uniform(.1, .28), y + rnd.uniform(-.25, .3), .925, rnd.uniform(.026, .038), rnd.uniform(.15, .27), rnd.choice([M['black'], M['white'], M['amber'], M['black']]), rnd.choice([M['black'], M['chrome'], M['white']]))
        if rnd.random() < .6: soft('tw', (.2, .15, .07), (x - k * .2, y + .42, .96), M['towel'], 7, 12)
        y += 1.02
    for i in range(6 if k < 0 else 5): chair(M, k * 2.12, 3.0 + i * 2.05 + (.5 if k > 0 else 0), k * (90 + rnd.uniform(-9, 9)))
MINE = (.62, 5.1); mine = chair(M, *MINE, 0)
for o in bpy.data.objects:
    if o.name.startswith('plate'): o.data.materials.clear(); o.data.materials.append(M['steel'])
sky((.30, .36, .46), (.05, .08, .15)); s.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .5
for loc, e, col, size in (((-3.4, -3.4, 4.6), 150, (1, .76, .52), .5), ((3.6, -4.2, 5.2), 80, (1, .8, .6), .6)):
    L = bpy.data.lights.new('street', 'AREA'); L.energy = e; L.size = size; L.color = col; q = bpy.data.objects.new('street', L); q.location = loc; q.rotation_euler = (Vector((loc[0] * .8, 0, 1.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(q)
KEY = bpy.data.lights.new('key', 'AREA'); KEY.energy = 34; KEY.size = .9; KEY.color = (1, .93, .84); q = bpy.data.objects.new('key', KEY); q.location = (-.9, 3.4, 2.9); q.rotation_euler = (Vector((MINE[0], MINE[1], .8)) - Vector(q.location)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(q); q.visible_glossy = False

tall = kind == 'tall'; h = round(w * 16 / 9) if tall else round(w * 9 / 16)
cycles(spp, 6); s.render.threads_mode = 'FIXED'; s.render.threads = th; s.render.image_settings.file_format = 'PNG'
if kind == 'still':                                          # the picture under the prices: along the counter
    cycles(spp, 6); s.render.threads_mode = 'FIXED'; s.render.threads = th; s.render.image_settings.file_format = 'PNG'
    c = camera((HALF - .62, 2.1, 1.24), (HALF - .2, 6.2, 1.12), 48, w, round(w * 9 / 16)); c.data.clip_start = .03; c.data.dof.use_dof = True; c.data.dof.focus_distance = 2.0; c.data.dof.aperture_fstop = 2.8
    s.view_settings.exposure = .5; s.render.filepath = os.path.join(HERE, 'walk', 'counter.png'); bpy.ops.render.render(write_still=True); sys.exit()
A0, A1 = ((-.45, -8.3, 1.62), (.14, 2.92, 1.2)) if tall else ((-.35, -6.2, 1.6), (.02, 3.02, 1.24))
F0, F1 = (39, 40) if tall else (68, 60)
out = os.path.join(HERE, 'walk', kind); os.makedirs(out, exist_ok=True); smooth = lambda v: v * v * (3 - 2 * v)
for n in only or range(first, N, step):
    f = os.path.join(out, '%03d.png' % n)
    if os.path.exists(f) and not only: continue
    v = n / (N - 1); a = v * .5 + smooth(v) * .5; k = smooth(clamp((v - .5) / .5)); y = A0[1] + (A1[1] - A0[1]) * a; x = A0[0] + (A1[0] - A0[0]) * smooth(v); z = A0[2] + (A1[2] - A0[2]) * k
    aim = Vector((0, y + 6, 1.72 if tall else 1.66)).lerp(Vector((MINE[0], MINE[1], .70 if tall else .86)), k)
    mine.rotation_euler = (0, 0, R(-118 + 100 * smooth(clamp((v - .42) / .56)))); pole.rotation_euler = (0, 0, R(-v * 300))
    c = camera((x, y, z), tuple(aim), F0 + (F1 - F0) * v, w, h); c.data.clip_start = .03; s.view_settings.exposure = .35 + .1 * k
    b0 = time.time(); s.render.filepath = f + '.part.png'; bpy.ops.render.render(write_still=True); os.rename(f + '.part.png', f); print('DONE', kind, n, '%.1fs' % (time.time() - b0), flush=True)
