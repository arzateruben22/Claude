"""Water beads on the turquoise roof, for the part about rain.  python wet.py <out.png> <px wide> <samples> [threads]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from car import *
W, H = .46, .30; rg = np.random.default_rng(12); clear()
paint = material('paint', Base_Color=(.050, .585, .527), Roughness=.42, Coat_Weight=.5, Coat_Roughness=.15); bpy.ops.mesh.primitive_plane_add(size=2); bpy.context.object.data.materials.append(paint)
water = bpy.data.materials.new('water'); water.use_nodes = True; t = water.node_tree; t.nodes.clear(); n = t.nodes.new; g, tr, lp, mx, o = n('ShaderNodeBsdfGlass'), n('ShaderNodeBsdfTransparent'), n('ShaderNodeLightPath'), n('ShaderNodeMixShader'), n('ShaderNodeOutputMaterial'); g.inputs['IOR'].default_value = 1.33; g.inputs['Roughness'].default_value = 0; tr.inputs[0].default_value = (.80, .90, .90, 1); t.links.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); t.links.new(g.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])
shapes = []
for i in range(14):
    k, m = 40, 14; a = np.linspace(0, 2 * math.pi, k, endpoint=False); out = 1 + sum(rg.normal(0, .15 / (q ** 1.3)) * np.cos(q * a + rg.uniform(0, 6.3)) for q in (2, 3, 4, 5)); vs, fs = [(0, 0, .52)], []
    for j in range(1, m + 1):
        u = j / m; z = .52 * (1 - u ** 2.6) ** .62 if j < m else 0
        for c, s_, e in zip(np.cos(a), np.sin(a), out): vs.append((c * u * e, s_ * u * e, z))
    for q in range(k): fs.append((0, 1 + q, 1 + (q + 1) % k))
    for j in range(m - 1):
        for q in range(k): fs.append((1 + j * k + q, 1 + (j + 1) * k + q, 1 + (j + 1) * k + (q + 1) % k, 1 + j * k + (q + 1) % k))
    fs.append(tuple(1 + (m - 1) * k + q for q in range(k))[::-1]); me = bpy.data.meshes.new('drop'); me.from_pydata(vs, [], fs); me.polygons.foreach_set('use_smooth', [len(p) < 9 for p in fs]); me.materials.append(water); shapes.append(me)
spots = []
def free(x, y, r): return all((x - a) ** 2 + (y - b) ** 2 > (r + c) ** 2 * 1.12 for a, b, c in spots)
for r_, many in ((.0118, 9), (.0085, 22), (.0062, 52), (.0044, 120), (.0030, 260), (.0019, 620), (.0011, 1100)):
    for _ in range(many):
        for _ in range(12):
            x, y, r = rg.uniform(-W / 2 - .01, W / 2 + .01), rg.uniform(-H / 2 - .01, H / 2 + .01), r_ * rg.uniform(.78, 1.2)
            if free(x, y, r * 1.1): spots.append((x, y, r * 1.1)); d = put(bpy.data.objects.new('drop', shapes[rg.integers(0, 14)])); d.location = (x, y, .00002); d.scale = (r, r, r * rg.uniform(.78, 1.0)); d.rotation_euler.z = rg.uniform(0, 6.3); break
sky(sun=2.7, clouds=1.); bpy.context.scene.cycles.transparent_max_bounces = 16 if hasattr(bpy.context.scene, 'cycles') else 0; render(sys.argv[1], W, H, int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 2, clear_film=False)
