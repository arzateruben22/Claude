"""Halide: two small things the page is laid out with.
   python props.py tape <out.png> <pixels wide> <samples>      a strip of masking tape, torn at both ends, with its shadow (clear background)
   python props.py shapes <out.png> <pixels wide> <samples>    the eight little cars the paint colors are shown on, in shop.js's order (clear background)"""
import os, sys, re
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from trade import *
HERE = os.path.dirname(os.path.abspath(__file__))
def glow(name, c, k): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = k; return m
def board(name, loc, turn, w, d, k, c=(1, .985, .96, 1), hide=False):
    o = mesh(name, [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(3, 2, 1, 0)], glow(name, c, k)); o.location = loc; o.rotation_euler = turn; o.visible_camera = False; return o
def floor(size=20.): m, t, b = principled('ground', (.6, .6, .6, 1), .8); o = mesh('ground', [(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)], m); o.is_shadow_catcher = True; return o

def tape_strip():
    """2 m of crepe tape seen from straight above, 48 mm wide as it comes off the roll, here one unit to the metre."""
    W, H = 2.0, .072; nx, ny = 2400, 96; r = np.random.default_rng(8); u, v = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny))
    def rough(s, n=7): q = np.linspace(0, 1, ny); return sum(np.interp(q, np.linspace(0, 1, 4 * 2 ** k + 1), r.normal(0, s / 1.75 ** k, 4 * 2 ** k + 1)) for k in range(n - 2))
    a, b = .010 + rough(.0032) + .010 * np.linspace(-1, 1, ny), W - .010 + rough(.0032) + .008 * np.linspace(1, -1, ny); x = a[:, None] + (b - a)[:, None] * u; wav = .0007 * np.sin(x * 9 + 1) + .0005 * np.sin(x * 23)
    y = (v - .5) * H + wav * (v - .5) * 2; z = .0010 + .0008 * np.sin(x * 14 + 3 * v) * np.sin(x * 5.1) + .0040 * np.exp(-(np.minimum(x - a[:, None], b[:, None] - x) / .012)) ** 2 * (.4 + .6 * np.sin(v * 5 + 1) ** 2)
    m, t, p = principled('crepe', hexa('#D9C48F'), .72, Specular_IOR_Level=.35); w = world_pos(t); g = node(t, 'ShaderNodeMapping'); g.inputs['Scale'].default_value = (1, .10, 1); t.links.new(w, g.inputs['Vector']); f = noise(t, g.outputs[0], 230, 5, .6); c = noise(t, w, 26, 4, .6); e = noise(t, g.outputs[0], 130, 3, .5)
    q = mix(t, c.outputs['Fac'], hexa('#D3BE86'), hexa('#DECB99')); t.links.new(q, p.inputs['Base Color']); k = node(t, 'ShaderNodeMath', operation='ADD'); t.links.new(f.outputs['Fac'], k.inputs[0]); t.links.new(e.outputs['Fac'], k.inputs[1]); bump(t, p, k.outputs[0], .8, .0034)
    grid('strip', x - W / 2, y, z, m); floor()
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = (0, 0, 5); c.type = 'ORTHO'; c.ortho_scale = 2.04; bpy.context.scene.camera = o
    board('key', (0, 2.0, 1.0), (R(-62), 0, 0), 9, 1.4, 5.); board('fill', (0, 0, 4), (0, 0, 0), 9, 5, .8)
    return 2.04, .11

def shapes():
    """Paint shops keep these on a shelf: a smooth little form, curved like a car, sprayed in every color they mix."""
    src = open(os.path.join(HERE, '..', 'shop.js')).read(); colors = re.findall(r'\{\s*id:\s*"(\w+)",\s*name:\s*"[^"]*",\s*hex:\s*"(#[0-9A-Fa-f]{6})"[^}]*?flake:\s*([\d.]+)', src); print(colors); assert len(colors) == 8
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; low = both(ell(P, (0, 0, 7), (79, 34.5, 15.5)), ell(P, (30, 0, 7), (44, 31, 18)), 8.); cab = ell(P, (-13, 0, 15), (47, 21.5, 23)); return np.maximum(both(low, cab, 6.5), 1.6 - z)
    first = None; out = []
    for i, (name, code, flake) in enumerate(colors):
        m, t, b = principled('lacquer-' + name, hexa(code), .32, Coat_Weight=1., Coat_Roughness=.012, Coat_IOR=1.6); fl = float(flake)
        if fl: b.inputs['Metallic'].default_value = .55 * fl; n = noise(t, world_pos(t), 900, 2, .5); t.links.new(mix(t, ramp(t, n.outputs['Fac'], [(.45, (0, 0, 0, 1)), (.75, (1, 1, 1, 1))]).outputs['Color'], hexa(code), tuple(min(1, 1.5 * c + .05) for c in hexa(code)[:3]) + (1,)), b.inputs['Base Color'])
        if first is None: first = solid('body', f, (-90, -44, 0), (90, 44, 46), 1.1, [m]); o = first
        else: o = first.copy(); o.data = first.data.copy(); o.data.materials.clear(); o.data.materials.append(m); bpy.context.scene.collection.objects.link(o)
        o.location = (i * .20, 0, 0); o.rotation_euler = (0, 0, R(24)); out.append(o)
    floor(); e = R(40); mid = 3.5 * .20; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = (mid, -6 * math.cos(e), 6 * math.sin(e) + .018); o.rotation_euler = (Vector((mid, 0, .018)) - o.location).to_track_quat('-Z', 'Y').to_euler(); c.type = 'ORTHO'; c.ortho_scale = 8 * .20; bpy.context.scene.camera = o
    board('sky', (mid, 1.1, 2.4), (R(20), 0, 0), 9, 2.2, .34)
    for i in range(8): board('window', (i * .20 - .22, -.12, .95), (R(-6), R(-14), 0), .15, .26, 9.); board('low', (i * .20 + .17, .55, .30), (R(62), 0, R(-18)), .07, .20, 5.)
    return 8 * .20, .13

if __name__ == '__main__':
    kind, out, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    w, h = {'tape': tape_strip, 'shapes': shapes}[kind](); sc.render.resolution_x = wide; sc.render.resolution_y = round(wide * h / w); sc.render.resolution_percentage = 100; cycles(spp, 6); sc.render.film_transparent = True; bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (.92, .95, 1, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = .25
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
