"""Pinquito: what goes over the counter. Tri-tip, carved, with pinquito beans, salsa and garlic bread, on a board of red oak.
   python board.py <out.png> <samples> <threads>    The model as finish.py board wants it, clear where nothing stands"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pit import *
WIDE_, W_, H_, TILT_ = 560., 1100, 700, 42.
def board(w, d, h):
    m, t, b = principled('board', hexa('#B98A5E'), .52, Specular_IOR_Level=.35); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; q = node(t, 'ShaderNodeMapping'); q.inputs['Scale'].default_value = (.10, 1., 1.); t.links.new(p, q.inputs['Vector']); g = noise(t, q.outputs[0], 60, 6, .62); f = noise(t, q.outputs[0], 420, 4, .7)
    c = ramp(t, g.outputs['Fac'], [(.30, hexa('#80522F')), (.48, hexa('#A87449')), (.62, hexa('#C08D5F')), (.78, hexa('#D2A578'))]).outputs['Color']; t.links.new(mix(t, .55, c, ramp(t, f.outputs['Fac'], [(.35, (.42, .36, .32, 1)), (.60, (1, 1, 1, 1))]).outputs['Color'], 'MULTIPLY'), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .25, .0008)
    box('board', (w * MM, d * MM, h * MM), (0, 0, -h / 2 * MM), m, 9 * MM, seg=6); box('foot', ((w - 60) * MM, (d - 50) * MM, 8 * MM), (0, 0, -(h + 4) * MM), m, 3 * MM)
def enamel_():
    m = bpy.data.materials.get('ware')
    return (m, bpy.data.materials['rim']) if m else (principled('ware', hexa('#F3EAD6'), .16, Specular_IOR_Level=.55, Coat_Weight=.5, Coat_Roughness=.06)[0], principled('rim', hexa('#A3160F'), .2, Specular_IOR_Level=.5, Coat_Weight=.5)[0])
def bowl(x, y, r, h):
    ware, rim = enamel_(); prof = [(0, 0), (r * .56, 0), (r * .60, 1.5), (r * .80, h * .36), (r * .95, h * .80), (r, h), (r + 1.6, h + 1.2), (r + .4, h + 2.2), (r - 2, h + .4), (r * .92, h * .78), (r * .77, h * .38), (r * .56, 3), (0, 3)]; lathe('bowl', [(a * MM, b * MM) for a, b in prof], (x * MM, y * MM, 0), ware, 72); tube('lip', [((x + (r + .8) * math.cos(a)) * MM, (y + (r + .8) * math.sin(a)) * MM, (h + 1) * MM) for a in np.linspace(0, 2 * math.pi, 48, endpoint=False)], 1.9 * MM, rim, cyclic=True)
def fill(x, y, z, r, count, make, seed, dome=5.):
    """Pieces in a bowl, spread evenly by pushing them apart, the middle a little higher."""
    k = np.random.default_rng(seed); a = np.arange(count) + .5; rad = r * np.sqrt(a / count) * .97; ang = a * 2.39996; X = rad * np.cos(ang) + k.normal(0, r * .035, count); Y = rad * np.sin(ang) + k.normal(0, r * .035, count)
    for i in range(count): o = make(k); o.location = ((x + X[i]) * MM, (y + Y[i]) * MM, (z + dome * (1 - (rad[i] / r) ** 2) + k.uniform(-2.2, 1.8)) * MM); o.rotation_euler = (k.uniform(-.7, .7), k.uniform(-.7, .7), k.uniform(0, 6.28)); bpy.context.scene.collection.objects.link(o)
def beans(x, y):
    bowl(x, y, 64, 34); m, t, b = principled('bean', hexa('#9A5540'), .24, Specular_IOR_Level=.5, Coat_Weight=.45, Coat_Roughness=.08, Subsurface_Weight=.12, Subsurface_Scale=.002); i = node(t, 'ShaderNodeObjectInfo'); t.links.new(ramp(t, i.outputs['Random'], [(0., hexa('#6B3020')), (.5, hexa('#8E4A31')), (1., hexa('#A8654A'))]).outputs['Color'], b.inputs['Base Color'])
    sauce = principled('sauce', hexa('#6A2A12'), .10, Specular_IOR_Level=.5, Coat_Weight=.6, Coat_Roughness=.05)[0]; lathe('sauce', [(0, .5 * MM), (52 * MM, 0), (59.5 * MM, .6 * MM)], (x * MM, y * MM, 29.6 * MM), sauce, 60); lod = []
    for s in range(5):
        P, F, _ = lump(s + 70, 3); r = np.random.default_rng(s); u = P / np.linalg.norm(P, axis=1, keepdims=True); u = u * np.array([5.0, 3.5, 3.1]); u[:, 1] -= .055 * u[:, 0] ** 2 * (1 + .2 * r.normal()); o = skin('bean', u, F, m); lod.append(o.data); bpy.data.objects.remove(o)
    fill(x, y, 29.0, 57, 235, lambda k: bpy.data.objects.new('bean', lod[k.integers(5)]), 4, 4.5); ham = principled('ham', hexa('#A3453A'), .3, Coat_Weight=.4, Subsurface_Weight=.1)[0]; bits_ = []
    for s in range(3): P, F, _ = lump(s + 20, 3); o = skin('ham', P * 4.2, F, ham); bits_.append(o.data); bpy.data.objects.remove(o)
    fill(x, y, 31.6, 50, 13, lambda k: bpy.data.objects.new('ham', bits_[k.integers(3)]), 9, 4.5)
def salsa(x, y):
    bowl(x, y, 46, 28); juice = principled('juice', hexa('#9A1C0B'), .08, Specular_IOR_Level=.5, Coat_Weight=.6, Coat_Roughness=.05, Subsurface_Weight=.2, Subsurface_Scale=.004)[0]; lathe('juice', [(0, .3 * MM), (37 * MM, 0), (42 * MM, .5 * MM)], (x * MM, y * MM, 24.2 * MM), juice, 60)
    for name, h, size, count, seed, z in (('tomato', '#B01E0C', 5.8, 92, 1, 22.6), ('onion', '#E2C7A0', 2.6, 20, 2, 25.0), ('green', '#3F6A1C', 2.3, 40, 3, 25.4)):
        m = principled(name, hexa(h), .18, Specular_IOR_Level=.5, Coat_Weight=.5, Coat_Roughness=.06, Subsurface_Weight=.3, Subsurface_Scale=.003)[0]; lod = []
        for s in range(4): P, F, _ = lump(s + 30 + seed * 10, 2); o = skin(name, P * size * np.array([1, .9, .62 if name != 'green' else .32]), F, m); lod.append(o.data); bpy.data.objects.remove(o)
        fill(x, y, z, 40, count, lambda k: bpy.data.objects.new(name, lod[k.integers(4)]), seed + 5, 4.)
def bread():
    m, t, b = principled('bread', hexa('#E2B566'), .55, Specular_IOR_Level=.35, Coat_Weight=.18, Coat_Roughness=.25, Subsurface_Weight=.08, Subsurface_Scale=.004); p = node(t, 'ShaderNodeTexCoord').outputs['Object']; n = noise(t, p, 60, 5, .65); f = noise(t, p, 330, 4, .75)
    crumb = ramp(t, f.outputs['Fac'], [(.28, hexa('#B87B33')), (.46, hexa('#E3B866')), (.66, hexa('#F6DC9A'))]).outputs['Color']; toast = mix(t, ramp(t, n.outputs['Fac'], [(.42, (0, 0, 0, 1)), (.70, (.85, .85, .85, 1))]).outputs['Color'], crumb, hexa('#B06A26')); marked = mix(t, attr(t, 'mark'), toast, hexa('#3B1D0C')); t.links.new(mix(t, attr(t, 'crust'), marked, ramp(t, n.outputs['Fac'], [(.35, hexa('#7A3E15')), (.65, hexa('#B8702C'))]).outputs['Color']), b.inputs['Base Color']); bump(t, b, f.outputs['Fac'], .9, .0022); return m
def slice_(seed):
    r = np.random.default_rng(seed); k = r.uniform(.94, 1.06)
    def f(P):
        x, y, z = P[..., 0] / k, P[..., 1], P[..., 2]; e = ((np.abs(x) / 58) ** 2.5 + (np.abs(np.where(y > 0, y / 40, y / 27))) ** 2.5) ** (1 / 2.5) - 1; return np.maximum(e * 30, np.abs(z - 9.5) - 9.5) + 0
    def make():
        o = solid('bread', f, (-66, -34, -3), (66, 46, 23), 1.1, bread()); v, n = verts(o), normals(o); top = step(.5, .85, n[:, 2]); q = np.abs(((v[:, 0] * .82 + v[:, 1] * .57 + seed * 5) / 24.) % 1 - .5) * 24; mark = step(4.6, 2.4, q + .9 * rough(v, 10, seed, 2)) * top * step(-1.2, .1, rough(v, 40, seed + 3, 2)); e = ((np.abs(v[:, 0] / k) / 58) ** 2.5 + (np.abs(np.where(v[:, 1] > 0, v[:, 1] / 40, v[:, 1] / 27))) ** 2.5) ** (1 / 2.5)
        zone_(o, 'crust', np.maximum(step(.925, .985, e), step(.6, .2, np.abs(n[:, 2])))); zone_(o, 'mark', mark * .92); pores = step(.55, 1.2, rough(v, 5.5, seed + 1, 2)); put(o, v + n * (1.0 * rough(v, 16, seed, 3) - 1.7 * pores * top - .8 * mark)[:, None]); w = top * (e < .93); w = w / w.sum(); v = verts(o); i = r.choice(len(v), 150, p=w); s_ = r.uniform(.7, 1.7, 150)
        crumbs('parsley', v[i] + n[i] * .5, s_, bits('parsley', '#3F6A1E', .5), r, 1.7); i = r.choice(len(v), 60, p=w); crumbs('garlic', v[i] + n[i] * .5, r.uniform(.7, 1.5, 60), bits('garlic', '#C99A5B', .45, .2), r)
    return group('bread%d' % seed, make)
def scene():
    board(470, 262, 26); turn = -20.; ax = np.array([math.cos(R(turn)), math.sin(R(turn))]); o0 = np.array([-98., -2.])
    at(roast(1, 21, (-116, 4)), (o0[0] * MM, o0[1] * MM, 0), turn)
    r = np.random.default_rng(6); x = 4.
    for i in range(8):                                                             # carved slices, fallen over like a hand of cards
        a, b = 4 + i * 10.4, 4 + i * 10.4 + 9.2; h = roast(1, 21, (a, b)); lean = 58 + 3.2 * i + r.uniform(-2, 2); far = 22 + i * 19.5; q = R(lean); c = (a + b) / 2                       # turned about its own lower edge
        pos = o0 + ax * (4 + far) + np.array([-ax[1], ax[0]]) * r.uniform(-3, 3); h.rotation_mode = 'XYZ'; M = Matrix.Translation((pos[0] * MM, pos[1] * MM, (4.6 + .9 * min(i, 4)) * MM)) @ Matrix.Rotation(R(turn + r.uniform(-3, 3)), 4, 'Z') @ Matrix.Rotation(q, 4, 'Y') @ Matrix.Translation((-c * MM, 0, 0)); h.matrix_world = M
    beans(150, 62); salsa(178, -66)
    for s, x_, y_, z_, a, tx in ((2, -166, 82, 0, 14, 0), (3, -84, 88, 5, -16, 7)): at(slice_(s), (x_ * MM, y_ * MM, z_ * MM), a, (tx, 0))
if __name__ == '__main__':
    from mathutils import Matrix
    clear(); scene(); path, spp, threads = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); k = float(os.environ.get('SMALL', 1)); world((1, .93, .80, 1), (.86, .92, 1, 1), 1.0); sunlight(3.1, turn=-52., high=54., size=14.); flat_view((0, 8, 6), WIDE_, round(W_ * k), round(H_ * k), TILT_)
    floor = plate_ = mesh('floor', [(-2, -2, -.034), (2, -2, -.034), (2, 2, -.034), (-2, 2, -.034)], [(0, 1, 2, 3)], principled('floor', hexa('#FFF6E0'), .9)[0]); floor.is_shadow_catcher = True; out(path, spp, threads, alpha=True, png=True)
