"""What stands on the roof and round the lot.   python things.py <ac|turbine|pipe|disc|palm> <out.png> <px per metre> <samples> [threads] [frame]
   turbine: frame 0 to 7 turns it by one vane, so the eight pictures run in a loop."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from car import *
from mathutils import Euler, Matrix
def cyl(x, y, z0, z1, r, m, soft=.0, parts=96, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=parts, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    else: bpy.ops.mesh.primitive_cone_add(vertices=parts, radius1=r, radius2=r2, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.object; o.data.materials.append(m)
    if soft: b = o.modifiers.new('b', 'BEVEL'); b.width = soft; b.segments = 4; b.limit_method = 'ANGLE'
    o.data.polygons.foreach_set('use_smooth', [abs(p.normal.z) < .9 for p in o.data.polygons]); return o
def ring(x, y, z, r, t, m, parts=128): bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=parts, minor_segments=8, location=(x, y, z)); o = bpy.context.object; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); return o
def rod(a, b, r, m):
    a, b = Vector(a), Vector(b); d = b - a; bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=r, depth=d.length, location=(a + b) / 2); o = bpy.context.object; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(m); return o
def pipe(points, r, m):
    c = bpy.data.curves.new('pipe', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; sp = c.splines.new('POLY'); sp.points.add(len(points) - 1)
    for p, q in zip(sp.points, points): p.co = (*q, 1)
    o = put(bpy.data.objects.new('pipe', c)); c.materials.append(m); return o
def ac(x=0, y=0):
    """A packaged roof unit: a sheet steel box with a fan at one end and an intake hood at the other."""
    shell = material('shell', Base_Color=(.60, .60, .565), Roughness=.42, Metallic=.12); dark = material('dark', Base_Color=(.018, .019, .020), Roughness=.6); wire = material('wire', Base_Color=(.24, .24, .235), Roughness=.35, Metallic=.6); lead = material('lead', Base_Color=(.32, .33, .34), Roughness=.5, Metallic=.5)
    box(x - 1.12, x + 1.12, y - .72, y + .72, 0, .16, lead, .02); box(x - 1.06, x + 1.06, y - .64, y + .64, .16, 1.02, shell, .022); box(x - 1.075, x + 1.075, y - .655, y + .655, 1.00, 1.045, shell, .012)
    for sx in (-.10, .42): box(x + sx - .004, x + sx + .004, y - .655, y + .655, 1.043, 1.0465, dark, 0)
    fx, fy = x - .58, y; cyl(fx, fy, 1.03, 1.10, .475, shell, .012); cyl(fx, fy, 1.06, 1.104, .435, dark)
    for i in range(5):
        a = math.radians(72 * i + 11); k = 24; u = np.linspace(.10, .40, k); v = np.linspace(-1, 1, 12); U, V = np.meshgrid(u, v); w = .10 + .22 * U; t = a + .35 * (U - .1) + V * w / np.maximum(U, .12) * .42; grid_mesh(fx + U * np.cos(t), fy + U * np.sin(t), 1.106 + .022 * V, np.ones_like(U, bool), None, 'blade').data.materials.append(wire)
    cyl(fx, fy, 1.09, 1.155, .085, shell, .02)
    for i in range(11): ring(fx, fy, 1.165 + .012 * math.cos(i / 10 * 1.5), .075 + .037 * i, .0035, wire)
    for i in range(12): a = math.radians(30 * i); rod((fx + .07 * math.cos(a), fy + .07 * math.sin(a), 1.185), (fx + .47 * math.cos(a), fy + .47 * math.sin(a), 1.150), .005, wire)
    for sx in (-1, 1):
        for sy in (-1, 1): cyl(x + sx * 1.02, y + sy * .60, 1.04, 1.053, .014, lead)
    for i in range(7): sx = x + .52 + i * .072; box(sx, sx + .012, y - .50, y + .50, 1.044, 1.052, lead, 0)
    box(x + 1.05, x + 1.42, y - .50, y + .50, .42, .88, shell, .03); pipe([(x - .3, y - .70, .25), (x - .3, y - .95, .06), (x + 1.7, y - .95, .06), (x + 1.7, y - 1.35, .06)], .028, lead); pipe([(x + .7, y + .66, .40), (x + .7, y + .92, .05), (x - 1.8, y + .92, .05)], .018, dark)
    for q in (-.1, .8, 1.5): box(x + q - .05, x + q + .05, y - 1.03, y - .87, 0, .035, material('block', Base_Color=(.30, .19, .10), Roughness=.9), .005)
def turbine(x=0, y=0, turn=0.):
    """A roof ventilator that the wind turns: 24 curved vanes between a neck and a cap."""
    tin = material('tin', Base_Color=(.66, .67, .68), Roughness=.30, Metallic=.92); dull = material('dull', Base_Color=(.40, .41, .42), Roughness=.55, Metallic=.6); hole = material('hole', Base_Color=(.012, .013, .014), Roughness=.8)
    box(x - .34, x + .34, y - .34, y + .34, 0, .012, dull, .004); cyl(x, y, .01, .20, .205, dull); cyl(x, y, .20, .46, .150, hole); ring(x, y, .20, .222, .012, tin)
    n = 24; k = 26; u = np.linspace(0, 1, k); v = np.linspace(0, 1, 9)
    for i in range(n):
        a0 = 2 * math.pi * i / n + turn; U, V = np.meshgrid(u, v); r = .19 + .105 * np.sin(math.pi * (U * .86 + .07)) ** .8 * 1.0; z = .21 + .30 * U; t = a0 + .55 * V * .62 + .16 * U; rr = r - .060 * V * np.sin(math.pi * np.clip(U, .04, .96)) - .13 * np.clip(U - .75, 0, 1) * 1.6
        grid_mesh(x + rr * np.cos(t), y + rr * np.sin(t), z, np.ones_like(U, bool), None, 'vane').data.materials.append(tin)
    cyl(x, y, .505, .525, .165, tin, .006); cyl(x, y, .525, .555, .150, tin, .01, r2=.06); ball((x, y, .555), (.032, .032, .022), dull)
def stack(x=0, y=0):
    lead = material('lead', Base_Color=(.38, .39, .40), Roughness=.5, Metallic=.6); hole = material('hole', Base_Color=(.012, .013, .014), Roughness=.8); box(x - .20, x + .20, y - .20, y + .20, 0, .010, lead, .004); cyl(x, y, 0, .10, .125, lead, .02, r2=.075); cyl(x, y, .08, .42, .055, lead); cyl(x, y, .415, .4225, .047, hole); ring(x, y, .42, .052, .005, lead)
def disc(x=0, y=0):
    """A frisbee somebody lost up here, bleached by the sun."""
    m = material('disc', Base_Color=(.80, .16, .095), Roughness=.42); k = 420; g = np.linspace(-.15, .15, k); X, Y = np.meshgrid(g, g); r = hyp(X, Y); z = .030 * np.sqrt(np.clip(1 - np.clip((r - .098) / .038, 0, 1) ** 2, 0, 1)) + .0012 * np.sin(r * 900) * step(.060, .066, r) * step(.100, .094, r) + .0010 * step(.040, .038, r); o = grid_mesh(X + x, Y + y, z, r < .1365, None, 'disc'); o.data.materials.append(m); o.rotation_euler = Euler((math.radians(3), math.radians(-2), 0))
def leaf(size, seed, droop):
    """One fan of a fan palm on its stalk, along +x from the crown."""
    r = np.random.default_rng(seed); verts, faces, col = [], [], []; stalk = .82 * size; n = 34; blade = .86 * size
    def strip(p, w, tint):
        i0 = len(verts)
        for (x, y, z), (nx, ny), ww in zip(p, w[0], w[1]): verts.extend([(x + nx * ww, y + ny * ww, z), (x, y, z + ww * .55), (x - nx * ww, y - ny * ww, z)]); col.extend([tint] * 3)
        for j in range(len(p) - 1):
            for q in (0, 1): a = i0 + j * 3 + q; faces.append((a, a + 1, a + 4, a + 3))
    t = np.linspace(0, 1, 7); bend = lambda d: -droop * (d / size) ** 2 * size * .42
    strip([(stalk * u, 0, bend(stalk * u)) for u in t], ([(0, 1)] * 7, [.016 - .006 * u for u in t]), (.20, .24, .05))
    for i in range(n):
        a = (i / (n - 1) - .5) * math.radians(248); long = blade * (.60 + .40 * math.cos(a / 2.1) ** 1.2) * r.uniform(.93, 1.05); a2 = a + r.normal(0, .02); fold = r.uniform(.0, .16) * size; g = r.uniform(.82, 1.14); ps, ns, ws = [], [], []
        for u in np.linspace(0, 1, 9):
            d = long * u; x = stalk + d * math.cos(a2); y = d * math.sin(a2); z = bend(math.hypot(x, y)) - fold * u ** 2.6 - .10 * abs(math.sin(a2)) * d * .8; ps.append((x, y, z)); ns.append((-math.sin(a2), math.cos(a2))); ws.append(max(.0012, (.050 * size) * (u * 2.3 if u < .43 else 1 - ((u - .43) / .57) ** 1.25)))
        strip(ps, (ns, ws), (.075 * g, .150 * g, .028 * g))
    return verts, faces, col
def palm(x=0, y=0, high=12., size=1.12, seed=1, shadow_only=False):
    r = np.random.default_rng(seed); green = bpy.data.materials.new('leaf'); green.use_nodes = True; t = green.node_tree; t.nodes.clear(); n = t.nodes.new; at, df, tl, gl, m1, m2, o = n('ShaderNodeAttribute'), n('ShaderNodeBsdfDiffuse'), n('ShaderNodeBsdfTranslucent'), n('ShaderNodeBsdfGlossy'), n('ShaderNodeMixShader'), n('ShaderNodeMixShader'), n('ShaderNodeOutputMaterial'); at.attribute_name = 'rgb'; m1.inputs[0].default_value = .28; m2.inputs[0].default_value = .06; gl.inputs['Roughness'].default_value = .38
    t.links.new(at.outputs['Color'], df.inputs[0]); t.links.new(at.outputs['Color'], tl.inputs[0]); t.links.new(df.outputs[0], m1.inputs[1]); t.links.new(tl.outputs[0], m1.inputs[2]); t.links.new(m1.outputs[0], m2.inputs[1]); t.links.new(gl.outputs[0], m2.inputs[2]); t.links.new(m2.outputs[0], o.inputs[0]); kinds = []
    for i in range(6):
        v, f, c = leaf(size, seed * 10 + i, .55 + .16 * i); me = bpy.data.meshes.new('leaf'); me.from_pydata(v, [], f); a = me.color_attributes.new('rgb', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.array(c, np.float32), np.ones(len(c), np.float32)].ravel()); me.materials.append(green); kinds.append(me)
    dry = bpy.data.materials.new('dry'); dry.use_nodes = True; dry.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.22, .14, .06, 1); count = 54
    for i in range(count):
        u = i / (count - 1); up_ = math.radians(58 - 92 * u ** .85 + r.normal(0, 6)); o = put(bpy.data.objects.new('leaf', kinds[r.integers(0, 6)])); o.location = (x, y, high - .25 * u); o.rotation_euler = Euler((r.normal(0, .22), -up_, i * 2.39996 + r.normal(0, .12)), 'XYZ'); k = .50 + .56 * min(1, u * 2.6); o.scale = (k, k, k); o.visible_camera = not shadow_only
    tr = material('trunk', Base_Color=(.14, .10, .07), Roughness=.9); c = cyl(x, y, 0, high - .2, .19, tr, r2=.15); c.visible_camera = not shadow_only
if __name__ == '__main__':
    what, out, ppm, n = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); th = int(sys.argv[5]) if len(sys.argv) > 5 else 2; clear(); at = (0, 0)
    if what == 'ac': ac(); W, H, at = 4.6, 3.2, (0, -.15)
    if what == 'turbine': turbine(turn=2 * math.pi / 24 * (int(sys.argv[6]) if len(sys.argv) > 6 else 0) / 8); W, H, at = 1.3, 1.1, (-.12, -.10)
    if what == 'pipe': stack(); W, H, at = .9, .8, (-.12, -.12)
    if what == 'disc': disc(); W, H, at = .42, .40, (0, 0)
    if what == 'palm': palm(); W, H, at = 10.6, 10.4, (-2.75, -2.65)
    catcher(); sky(); render(out, W, H, round(W * ppm), n, th, at=at)
