"""Halide: the paint cut through, as thick as a cake: steel, primer, color and clear coat, with the four things polishing can't fix.
   python limits.py <white|black|empty> <out.exr> <pixels wide> <samples> [threads]
   white and black: the same picture with the color layer in white and in black. finish.py limits takes one from the other, so that the page can
   put the visitor's own color there. One unit is roughly 50 microns across and up; nothing is to scale."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from trade import *
L, D, SHOWN, SHAPE = 15.5, 4.6, 16., 2.72          # length and depth of the piece, how much the picture shows, and its shape
STEEL, PRIMER, COLOR, CLEAR = 0., .44, .84, 1.86   # the top of each layer where nothing is wrong
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Bumps:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.w = [(s.r.uniform(.6, 9), s.r.uniform(0, 6.28), s.r.uniform(0, 6.28)) for _ in range(26)]
    def __call__(s, x, y): return sum(np.sin((x * math.cos(a) + y * math.sin(a)) * f + p) / f ** .8 for f, a, p in s.w) / 5
def surfaces(x, y):
    n1, n2, n3 = Bumps(1)(x, y), Bumps(2)(x, y), Bumps(3)(x * 1.7, y * 1.7); inf = np.full_like(x, 9.)
    # a scratch, right through the clear coat and into the color
    line = -6.42 + .16 * y + .05 * np.sin(y * 1.7); d = np.abs(x - line + .035 * n3); cut = np.where(d < .8, .66 + 3.6 * np.maximum(0, d - .035) + .03 * n3, inf); burr = .10 * np.exp(-((d - .40) / .10) ** 2)
    # a rock chip: every layer breaks off a little further out than the one under it
    r = np.hypot(x + 2.05, (y - .10) * 1.0) + .15 * n1 + .08 * n3; chip = np.where(r < .34, .06 + .05 * n3, np.where(r < .56, .30 + .05 * n3, np.where(r < .80, PRIMER + .20 + .05 * n3, np.where(r < 1.14, COLOR + .22 + (r - .80) * 2.2 + .06 * n3, inf)))); K = np.minimum(cut, chip)
    # clear coat that has let go: it is gone in the middle, white and lifting round the edge
    p = np.hypot((x - 2.05) * .82, (y - .55) * .80) + .22 * n1 + .15 * n3 - 1.02; lift = .62 * np.exp(-(np.maximum(p, 0) / .30) ** 1.3) * (.55 + .45 * np.sin(np.arctan2(y - .55, x - 2.05) * 3 + 1)); cloudy = np.clip(np.exp(-np.maximum(p, 0) / .42) * 1.15 + .10 * n2 - .05, 0, 1); gone = p < 0
    # polished once too often: hardly any clear coat left
    thin = (CLEAR - COLOR - .17) * smooth(4.05, 4.9, x)
    clear = np.minimum(CLEAR + burr - thin + .0011 * n2, K); cloudy = np.maximum(cloudy, .62 * (K < CLEAR - thin)); under = np.full_like(x, COLOR) + np.where(gone, 0, lift); clear = np.where(p < 1.6, clear + np.where(gone, 0, lift), clear); clear = np.where(gone, COLOR - .02, clear)
    clear = np.where(clear > COLOR + .02, np.maximum(clear - .055 * np.clip(1 - y / .055, 0, 1) ** 2, COLOR), clear)      # the saw leaves an edge that catches the light
    return {'steel': np.minimum(STEEL + .004 * n3, K), 'primer': np.minimum(PRIMER, K), 'color': np.minimum(COLOR, K), 'clear': clear, 'under': under, 'cloudy': cloudy}
def slab(name, x, y, lo, hi, mat, attr=None, eps=.012, stuck=None):
    """A solid between two skins, open where it has no thickness, and without a floor where it is stuck to what is under it: light then goes straight into that."""
    ny, nx = x.shape; T = np.stack([x, y, hi], -1).reshape(-1, 3); B = np.stack([x, y, np.minimum(lo, hi)], -1).reshape(-1, 3); there = (hi - lo > eps); i = np.arange(nx * ny).reshape(ny, nx); quad = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1); ok = there[:-1, :-1] & there[:-1, 1:] & there[1:, 1:] & there[1:, :-1]
    q = quad[ok]; n = nx * ny; free = q if stuck is None else quad[ok & ~(stuck[:-1, :-1] & stuck[1:, 1:])]; faces = [q, free[:, ::-1] + n]; P = np.pad(ok, 1)
    for (dy, dx), (a, b) in {(-1, 0): (0, 1), (1, 0): (2, 3), (0, -1): (3, 0), (0, 1): (1, 2)}.items():
        e = ok & ~P[1 + dy:P.shape[0] - 1 + dy, 1 + dx:P.shape[1] - 1 + dx]; k = quad[e]; faces.append(np.stack([k[:, b], k[:, a], k[:, a] + n, k[:, b] + n], -1))
    f = np.concatenate(faces); v = np.concatenate([T, B]); me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.update(calc_edges=True)
    s = np.zeros(len(f), bool); s[:len(q) + len(free)] = True; me.polygons.foreach_set('use_smooth', s); me.materials.append(mat)
    if attr is not None: a = me.attributes.new('cloudy', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.concatenate([attr.ravel()] * 2).astype(np.float32))
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def build(kind):
    x1 = np.linspace(-L / 2, L / 2, 1900); y1 = D * np.linspace(0, 1, 330) ** 1.5; x, y = np.meshgrid(x1, y1); S = surfaces(x, y); low = np.full_like(x, -1.25)
    st, t, b = principled('steel', hexa('#D3D6D8'), .3, 1.); p = world_pos(t); g = node(t, 'ShaderNodeMapping'); g.inputs['Scale'].default_value = (.35, 1, 9); t.links.new(p, g.inputs['Vector']); n = noise(t, g.outputs[0], 7, 6, .7); t.links.new(ramp(t, n.outputs['Fac'], [(.3, (.20, .20, .20, 1)), (.7, (.50, .50, .50, 1))]).outputs['Color'], b.inputs['Roughness']); bump(t, b, n.outputs['Fac'], .25, .02)
    pr, t, b = principled('primer', hexa('#7F8386'), .85, Specular_IOR_Level=.2); n = noise(t, world_pos(t), 26, 5, .7); bump(t, b, n.outputs['Fac'], .35, .02); t.links.new(mix(t, n.outputs['Fac'], hexa('#74787B'), hexa('#8C9093')), b.inputs['Base Color'])
    co = principled('color', (1, 1, 1, 1) if kind == 'white' else (0, 0, 0, 1), .75, Specular_IOR_Level=.0)[0]
    cl = bpy.data.materials.new('clear'); cl.use_nodes = True; t = cl.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); gl = node(t, 'ShaderNodeBsdfGlass'); gl.inputs['IOR'].default_value = 1.32; gl.inputs['Color'].default_value = (.985, .992, .99, 1); gl.inputs['Roughness'].default_value = 0.
    wh = node(t, 'ShaderNodeBsdfPrincipled'); wh.inputs['Base Color'].default_value = (.93, .93, .91, 1); wh.inputs['Roughness'].default_value = .55; wh.inputs['Subsurface Weight'].default_value = .3; wh.inputs['Subsurface Radius'].default_value = (.3, .3, .3)
    a = node(t, 'ShaderNodeAttribute', attribute_name='cloudy'); q = noise(t, world_pos(t), 5, 5, .7); k = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); k.inputs[1].default_value = 1.25; k.inputs[2].default_value = -.20; t.links.new(a.outputs['Fac'], k.inputs[0]); k2 = node(t, 'ShaderNodeMath', operation='ADD'); k2.use_clamp = True; h = node(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); h.inputs[1].default_value = .55; h.inputs[2].default_value = -.27; t.links.new(q.outputs['Fac'], h.inputs[0]); hh = node(t, 'ShaderNodeMath', operation='MULTIPLY'); t.links.new(h.outputs[0], hh.inputs[0]); t.links.new(a.outputs['Fac'], hh.inputs[1]); t.links.new(k.outputs[0], k2.inputs[0]); t.links.new(hh.outputs[0], k2.inputs[1])
    m = node(t, 'ShaderNodeMixShader'); t.links.new(k2.outputs[0], m.inputs[0]); t.links.new(gl.outputs[0], m.inputs[1]); t.links.new(wh.outputs[0], m.inputs[2]); path = node(t, 'ShaderNodeLightPath'); thru = node(t, 'ShaderNodeBsdfTransparent'); thru.inputs[0].default_value = (.94, .95, .95, 1); m2 = node(t, 'ShaderNodeMixShader'); any_ = node(t, 'ShaderNodeMath', operation='MAXIMUM'); t.links.new(path.outputs['Is Shadow Ray'], any_.inputs[0]); t.links.new(path.outputs['Is Diffuse Ray'], any_.inputs[1]); t.links.new(any_.outputs[0], m2.inputs[0]); t.links.new(m.outputs[0], m2.inputs[1]); t.links.new(thru.outputs[0], m2.inputs[2]); t.links.new(m2.outputs[0], t.nodes['Material Output'].inputs[0])
    slab('steel', x, y, low, S['steel'], st); slab('primer', x, y, S['steel'] * 0 + STEEL, S['primer'], pr); slab('color', x, y, S['primer'] * 0 + PRIMER, S['color'], co); slab('clear', x, y, np.maximum(S['under'], S['color']) + .006, S['clear'], cl, S['cloudy'], stuck=S['under'] - COLOR < .02)

def reach():
    """How deep polishing goes, dashed on the cut face: white with a dark edge, so that it shows on every color."""
    ink, lamp_ = principled('ink', (0, 0, 0, 1), 1.), principled('white', (0, 0, 0, 1), 1.); V, F, M = [], [], []
    for (m, t, b), c in ((ink, '#141516'), (lamp_, '#F4F4F1')): b.inputs['Emission Color'].default_value = hexa(c); b.inputs['Emission Strength'].default_value = 1.; b.inputs['Specular IOR Level'].default_value = 0.
    x = np.linspace(-L / 2 + .06, L / 2 - .06, 4000); S = surfaces(x[None], np.full((1, 4000), .06)); top = S['clear'][0]; whole = (top > COLOR + .05) & (S['cloudy'][0] < .3); at = -L / 2 + .16
    while at < L / 2 - .3:
        q = np.linspace(at, at + .25, 7); at += .42
        if not np.interp(q, x, whole.astype(float)).min() > .99: continue
        z = np.interp(q, x, top) - .20
        for grow, y, w in ((.020, -.004, 0), (0., -.008, 1)):
            i = len(V); qq = q.copy(); qq[0] -= grow; qq[-1] += grow; V += [(a, y, b - .024 - grow) for a, b in zip(qq, z)] + [(a, y, b + .024 + grow) for a, b in zip(qq, z)]; F += [(i + k, i + k + 1, i + k + 8, i + k + 7) for k in range(6)]; M += [w] * 6
    o = mesh('reach', V, F, ink[0]); o.data.materials.append(lamp_[0]); o.data.polygons.foreach_set('material_index', M); o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False

if __name__ == '__main__':
    kind, out, wide, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    build(kind); reach(); e = R(27); far = 30.; aim = Vector((0, 0, 1.02)); eye = aim + Vector((0, -math.cos(e), math.sin(e))) * far; view(tuple(eye), tuple(aim), 2 * math.degrees(math.atan(SHOWN / 2 / far)), wide, round(wide / SHAPE)); floor = mesh('floor', [(-30, -20, -1.25), (30, -20, -1.25), (30, 24, -1.25), (-30, 24, -1.25)], [(0, 1, 2, 3)], principled('floor', (.6, .6, .6, 1), .9)[0]); floor.is_shadow_catcher = True; floor.visible_glossy = False
    def board(loc, look, w, h, k, c=(1, .99, .97)):
        o = lamp(loc, (w, h), 1., look, c); o.data.energy = k * w * h; o.visible_camera = False; return o
    board((0, -9, 13), (0, 0, 0), 20, 7, 8.2); board((-15, -5, 7), (-2, 0, .5), 5, 6, 9, (.95, .98, 1)); board((0, -14, 1.6), (0, 0, 0), 22, 1.1, 9)
    board((0, 20, 10.62), (0, 2.4, 1.86), 60, .26, 30); board((0, 20, 11.35), (0, 1.1, 1.86), 60, .10, 14); board((0, -14, -5.45), (0, 0, 1.6), 60, .36, 38); board((0, -14, -7.85), (0, 0, -.6), 60, 1.9, 3.4)      # two tubes, to see how flat the clear coat is
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (.85, .87, .9, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = .15
    cycles(spp, 12); sc.cycles.transmission_bounces = 10; sc.cycles.caustics_refractive = sc.cycles.caustics_reflective = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[5]) if len(sys.argv) > 5 else 4; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'OPEN_EXR' if out.endswith('.exr') else 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    if out.endswith('.exr'): sc.render.image_settings.color_depth = '16'
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
