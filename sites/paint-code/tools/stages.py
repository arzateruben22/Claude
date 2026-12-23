"""Halide: one long panel under the lamp, taped into four, after each of the four stages.
   python stages.py <light|mask|mirror|hit> <out.exr|png> <pixels wide> <samples> [threads]
   light: the panel in plain white with everything that lies on it. mask: where there is paint. mirror: the panel as a mirror, so that it
   shows the undersides of those things. hit: where in that mirror they stand. What the paint itself reflects comes from the page's own
   program (tools/gloss.mjs stages), which uses the same top(), EYE and AIM. finish.py stages lays it all together."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from trade import *
EYE, AIM, TALL, WIDE = np.array([0, -2.2, 2.55]), np.array([0, 0, .80]), .49, 3.26; AWAY = float(np.linalg.norm(AIM - EYE)); PADS = ('#D9742B', '#EDE7D8')
def top(x, y): return .80 - .045 * x * x - .22 * y * y
def on_panel(u, v):
    """The point of the panel that shows at u, v of the picture (0 to 1, from the top left)."""
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); f = (AIM - EYE) / AWAY; up = np.cross([1, 0, 0], f); d = f + (u[..., None] - .5) * WIDE * TALL / AWAY * np.array([1, 0, 0]) + (.5 - v[..., None]) * TALL / AWAY * up; s = (.78 - EYE[2]) / d[..., 2]
    for _ in range(12): P = EYE + d * s[..., None]; s = s + (P[..., 2] - top(P[..., 0], P[..., 1])) / -d[..., 2]
    return EYE + d * s[..., None]
def lie(h, u, v, turn=0., size=1., up=0.):
    """Puts a thing on the panel, standing square on it."""
    P = on_panel(u, v); n = Vector((.09 * P[0], .44 * P[1], 1)).normalized(); h.rotation_mode = 'QUATERNION'; q = Vector((0, 0, 1)).rotation_difference(n); h.rotation_quaternion = q @ __import__('mathutils').Quaternion((0, 0, 1), R(turn)); h.scale = (size,) * 3; h.location = Vector(P) + n * up; return h

def things():
    m, t, b = principled('tape', hexa('#D9C48F'), .75, Specular_IOR_Level=.25); g = node(t, 'ShaderNodeMapping'); g.inputs['Scale'].default_value = (.08, 1, 1); t.links.new(node(t, 'ShaderNodeTexCoord').outputs['Window'], g.inputs['Vector']); f = noise(t, g.outputs[0], 260, 5, .6); w = noise(t, world_pos(t), 30, 4, .6); t.links.new(mix(t, w.outputs['Fac'], hexa('#CDB67C'), hexa('#E2D0A0')), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .6, .0012)
    r = np.random.default_rng(3); v = np.linspace(-.05, 1.05, 260)
    for u in (.25, .5, .75):
        rag = [np.interp(v, np.linspace(-.05, 1.05, 90), r.normal(0, .00016, 90)) for _ in (0, 1)]; k = np.linspace(-1, 1, 9); U = u + .0068 * k[None] + np.where(k[None] < 0, rag[0][:, None], rag[1][:, None]) * np.abs(k[None]); P = on_panel(U, np.repeat(v[:, None], 9, 1)); grid('tape', P[..., 0], P[..., 1], P[..., 2] + .0005 * (1 - k[None] ** 8), m)
    # 1. washed: foam running off, and the clay that takes out what the wash leaves
    lie(suds(3, [(-10, 60, 62, 40), (34, 96, 50, 30), (-58, 16, 48, 30), (26, 20, 40, 24), (-30, -44, 34, 18), (62, 58, 30, 16), (-74, 84, 44, 32), (74, 112, 26, 14), (8, -92, 18, 9), (-62, -84, 20, 10), (58, -8, 14, 8), (20, -128, 10, 6), (88, 20, 9, 5), (92, 78, 10, 6), (-34, -122, 9, 5)], 'suds', 1.6), .066, .42, 0, 1.12)
    lie(clay(), .188, .80, 24, 1.15)
    # 2. compound: a cutting pad, and the dots it still has to spread
    lie(polisher(PADS[0]), .335, .66, 52); cream = principled('cream', hexa('#EFE9DA'), .28, Specular_IOR_Level=.5, Subsurface_Weight=.4, Subsurface_Scale=.004)[0]
    for u, v, s in ((.272, .885, 6.5), (.294, .93, 5.2), (.262, .80, 4.6)): lie(group('dot', lambda: solid('dot', lambda P: both(ell(P, (0, 0, .6), (s, s, s * .55)), ell(P, (s * .2, 0, s * .4), (s * .42, s * .42, s * .5)), 2.), (-9, -9, -.2), (9, 9, 7), .35, cream)), u, v)
    # 3. polish: the soft pad, held from the other side
    lie(polisher(PADS[1]), .612, .50, -63)
    # 4. coat: thirty milliliters, wiped on by hand
    lie(bottle30(), .950, .66, 24, 1.5); lie(applicator(), .858, .72, -24, 1.4)

if __name__ == '__main__':
    kind, out, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    U, V = np.meshgrid(np.linspace(-.12, 1.12, 500), np.linspace(-.25, 1.25, 200)); P = on_panel(U, V); paint = principled('paint', (.8, .8, .8, 1), 1., Specular_IOR_Level=0.)[0]; panel = grid('panel', P[::-1, :, 0], P[::-1, :, 1], P[::-1, :, 2], paint); things()
    m = bpy.data.materials.new('sky'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (.96, .98, 1, 1); b.inputs['Emission Strength'].default_value = 1.25
    mesh('sky', [(-3, -3.6, 3.35), (3, -3.6, 3.35), (3, 4, 3.35), (-3, 4, 3.35)], [(0, 1, 2, 3)], m); lamp((-1.7, 1.5, 2.5), (.5, .5), 26, (0, 0, .8), (1, .97, .92)); lamp((1.6, 1.8, 2.3), (.7, .3), 9, (0, 0, .8), (.94, .97, 1))
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (.8, .82, .85, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = .22
    view(tuple(EYE), tuple(AIM), 2 * math.degrees(math.atan(WIDE * TALL / 2 / AWAY)), wide, round(wide / WIDE)); cycles(spp, 6); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4
    def glowing(m, c): t = m.node_tree; e = node(t, 'ShaderNodeEmission'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = 1.; t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
    if kind in ('mask', 'hit'):
        for m in bpy.data.materials:
            if m.use_nodes and m is not paint: glowing(m, (0, 0, 0) if kind == 'mask' or m.name == 'sky' else (1, 1, 1))
        bg.node_tree.nodes['Background'].inputs[1].default_value = 0.; sc.cycles.use_denoising = kind == 'hit'
        if kind == 'mask': glowing(paint, (1, 1, 1)); sc.cycles.max_bounces = 0
    if kind in ('mirror', 'hit'):
        for o in bpy.data.objects: o.visible_glossy = o.visible_glossy and o.type != 'LIGHT'
        b = paint.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Metallic'].default_value = 1.; b.inputs['Specular IOR Level'].default_value = .5; t = paint.node_tree; s = node(t, 'ShaderNodeSeparateXYZ'); t.links.new(node(t, 'ShaderNodeTexCoord').outputs['Window'], s.inputs[0]); t.links.new(ramp(t, s.outputs['X'], [(0, (.10, .10, .10, 1)), (.2499, (.10, .10, .10, 1)), (.2501, (.32, .32, .32, 1)), (.4999, (.32, .32, .32, 1)), (.5001, (.015, .015, .015, 1)), (1, (.015, .015, .015, 1))]).outputs['Color'], b.inputs['Roughness'])
        if kind == 'mirror': bpy.data.objects['sky'].visible_glossy = False; bg.node_tree.nodes['Background'].inputs[1].default_value = 0.
    sc.view_settings.view_transform = 'Raw' if kind in ('mask', 'hit') else 'Standard'; sc.render.image_settings.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    if out.endswith('.exr'): sc.render.image_settings.color_depth = '16'
    if os.environ.get('CROP'): a = [float(q) for q in os.environ['CROP'].split(',')]; sc.render.use_border = sc.render.use_crop_to_border = True; sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = a[0], a[2], 1 - a[3], 1 - a[1]
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
