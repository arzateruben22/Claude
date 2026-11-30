# Phase 4: cockpit to owner-ref-2026-11-15/interior.png and owner-ref-2026-11-23/wheel.png.
# Displays are blank emissive slots with 0..1 UVs (the game draws speed/RPM/gear live); nothing is baked.
# python3 build_p4.py -- <P3.blend> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix, Euler
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
def P(*s): print('P4', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
coll = bpy.context.collection; M = bpy.data.materials; O = bpy.data.objects
root = O['OC_Hypercar']; body = O['OC_Hypercar_Body']
DX = 0.30   # driver's centreline (+X is the driver's, left-hand-drive side)

# ---------- clear the TRELLIS interior inside the cabin box ----------
bm = bmesh.new(); bm.from_mesh(body.data)
kill = [f for f in bm.faces if (lambda c: abs(c.x) < 0.53 and -0.80 < c.y < 0.62 and 0.15 < c.z < 1.0)(f.calc_center_median())]
bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(body.data); bm.free()
P('TRELLIS interior faces removed', len(kill))

# ---------- materials ----------
def pr(name, base, metal=0.0, rough=0.5, coat=0.0, emit=None):
    m = M.get(name) or M.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m
ALC = pr('OC_Alcantara_Black', (0.022, 0.022, 0.025), rough=0.95)
nt = ALC.node_tree; nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 2
bmp = nt.nodes.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.15
nt.links.new(nz.outputs['Fac'], bmp.inputs['Height']); nt.links.new(bmp.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
WHITE = pr('OC_Leather_White', (0.80, 0.80, 0.82), rough=0.45, coat=0.2)
STITCH = pr('OC_Stitch_Blue', (0.02, 0.18, 0.9), rough=0.6, emit=((0.1, 0.4, 1.0), 0.6))
AMB = pr('OC_Ambient_IceBlue', (0.02, 0.05, 0.08), rough=0.3, emit=((0.2, 0.65, 1.0), 6.0))
CARBON = M['OC_Carbon']; GLOSS = M['OC_GlossBlack']; CHROME = M['OC_Chrome']
ALU = pr('OC_Aluminium_Brushed', (0.75, 0.76, 0.78), metal=1.0, rough=0.28)
LEATHER = pr('OC_Leather_Black_Perf', (0.02, 0.02, 0.022), rough=0.55)
def screen_mat(name):
    m = pr(name, (0.0, 0.0, 0.0), rough=0.15, coat=1.0, emit=((1, 1, 1), 0.0))
    m['display_slot'] = True; m['note'] = 'blank: the game assigns a live canvas texture as emissive map'
    return m
SCR_CL, SCR_CE = screen_mat('OC_Display_Cluster'), screen_mat('OC_Display_Centre')

def obj(name, me, mat, parent=None, smooth=False):
    o = bpy.data.objects.new(name, me); coll.objects.link(o); me.materials.append(mat); o.parent = parent or root
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o
def rbox(name, c, size, mat, bevel=0.02, rot=(0, 0, 0), parent=None, seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, mat, parent); o.location = c; o.rotation_euler = Euler([math.radians(r) for r in rot])
    if bevel:
        bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = seg; bv.limit_method = 'NONE'
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.modifier_apply(modifier='bv')
        for p in o.data.polygons: p.use_smooth = True
    return o
def tube(name, pts, mat, r, parent=None, res=2):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); coll.objects.link(o); cu.materials.append(mat); o.parent = parent or root; return o
def quad(name, corners, mat, parent=None):
    me = bpy.data.meshes.new(name); me.from_pydata(corners, [], [(0, 1, 2, 3)]); me.update()
    uv = me.uv_layers.new(name='UVMap')
    for li, t in zip(me.polygons[0].loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[li].uv = t
    return obj(name, me, mat, parent)

cab = bpy.data.objects.new('cockpit', None); coll.objects.link(cab); cab.parent = root

# ---------- tub, bulkhead ----------
rbox('cockpit_floor', (0, -0.15, 0.17), (1.08, 1.6, 0.03), CARBON, bevel=0.01, parent=cab)
rbox('cockpit_bulkhead', (0, 0.66, 0.55), (1.06, 0.04, 0.80), ALC, bevel=0.01, parent=cab)
rbox('cockpit_sill_L', (0.53, -0.15, 0.30), (0.06, 1.5, 0.26), CARBON, bevel=0.015, parent=cab)
rbox('cockpit_sill_R', (-0.53, -0.15, 0.30), (0.06, 1.5, 0.26), CARBON, bevel=0.015, parent=cab)

# ---------- dashboard: a swept Alcantara profile lofted across the cabin ----------
prof = [(-0.84, 0.88), (-0.70, 0.86), (-0.56, 0.80), (-0.50, 0.74), (-0.50, 0.66), (-0.56, 0.56), (-0.66, 0.44), (-0.84, 0.40)]   # (y, z) round the dash
xs = np.linspace(-0.54, 0.54, 33); v, f = [], []
for x in xs:
    hump = 0.03 * math.exp(-((x - DX) / 0.16) ** 2) + 0.02 * math.exp(-((x + DX) / 0.2) ** 2)   # driver's binnacle swell
    for (y, z) in prof: v.append((x, y + (0.04 * math.exp(-(x / 0.12) ** 2) if z < 0.7 else 0), z + (hump if z > 0.7 else 0)))
n = len(prof)
for i in range(len(xs) - 1):
    for k in range(n - 1): f.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k))
me = bpy.data.meshes.new('cockpit_dash'); me.from_pydata(v, [], f); me.update()
dash = obj('cockpit_dash', me, ALC, cab, smooth=True)
# blue stitching along the dash top edge and lower edge; ice-blue ambient strip under the top roll
tube('cockpit_dash_stitch_top', [(x, -0.505, 0.745 + 0.03 * math.exp(-((x - DX) / 0.16) ** 2)) for x in np.linspace(-0.53, 0.53, 40)], STITCH, 0.0018, cab)
tube('cockpit_dash_ambient', [(x, -0.51, 0.655) for x in np.linspace(-0.53, 0.53, 30)], AMB, 0.004, cab)
rbox('cockpit_dash_carbon_trim', (0, -0.505, 0.70), (1.06, 0.012, 0.035), CARBON, bevel=0.004, parent=cab)

# ---------- cluster binnacle + blank display slots ----------
rbox('cockpit_binnacle_hood', (DX, -0.545, 0.892), (0.36, 0.13, 0.022), CARBON, bevel=0.01, rot=(-8, 0, 0), parent=cab)
cl = quad('display_cluster', [(DX - 0.15, -0.492, 0.795), (DX + 0.15, -0.492, 0.795), (DX + 0.15, -0.522, 0.875), (DX - 0.15, -0.522, 0.875)], SCR_CL, cab)
cl['slot'] = 'cluster'; cl['px'] = (1024, 320); cl['shows'] = 'speed, rpm, gear (live, game canvas)'
# portrait centre screen on the console face, tilted toward the driver
ce = quad('display_centre', [(-0.09, -0.555, 0.50), (0.09, -0.555, 0.50), (0.09, -0.51, 0.69), (-0.09, -0.51, 0.69)], SCR_CE, cab)
ce['slot'] = 'centre'; ce['px'] = (512, 768); ce['shows'] = 'map / media / car (live, game canvas)'
rbox('cockpit_centre_bezel', (0, -0.537, 0.595), (0.21, 0.012, 0.22), GLOSS, bevel=0.006, rot=(-14, 0, 0), parent=cab)
ce.location.y -= 0.004
# three round vents with blue rings across the dash centre (as in the reference)
for x in (-0.14, 0.0, 0.14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.032, depth=0.02, location=(x, -0.505, 0.715), rotation=(math.radians(90), 0, 0))
    vo = bpy.context.active_object; vo.name = 'cockpit_vent'; vo.data.materials.append(ALU); vo.parent = cab
    tube('cockpit_vent_ring', [(x + 0.034 * math.cos(t), -0.494, 0.715 + 0.034 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 25)], AMB, 0.0025, cab)

# ---------- centre console with toggles and selector ----------
rbox('cockpit_console', (0, -0.12, 0.30), (0.20, 0.80, 0.26), CARBON, bevel=0.02, parent=cab)
rbox('cockpit_console_top', (0, -0.12, 0.435), (0.18, 0.76, 0.012), ALC, bevel=0.004, parent=cab)
for side in (-1, 1):
    tube(f'cockpit_console_ambient_{side}', [(side * 0.101, y, 0.40) for y in np.linspace(-0.50, 0.26, 20)], AMB, 0.003, cab)
for k, y in enumerate(np.linspace(-0.40, -0.24, 5)):
    rbox(f'cockpit_toggle_{k + 1}', (0.0, y, 0.455), (0.012, 0.012, 0.03), ALU, bevel=0.003, rot=(-20, 0, 0), parent=cab)
rbox('cockpit_selector', (0.0, -0.05, 0.47), (0.05, 0.08, 0.05), ALU, bevel=0.012, parent=cab)
rbox('cockpit_start_button', (0.0, -0.47, 0.455), (0.03, 0.03, 0.012), STITCH, bevel=0.006, parent=cab)

# ---------- bucket seats: black Alcantara centres, white bolsters, blue stitching ----------
for sx, nm in ((DX, 'L'), (-DX, 'R')):
    s = bpy.data.objects.new(f'seat_{nm}', None); coll.objects.link(s); s.parent = cab; s.location = (sx, 0.12, 0.20)
    rbox(f'seat_{nm}_cushion', (0, 0, 0.07), (0.40, 0.46, 0.09), ALC, bevel=0.03, parent=s)
    for side in (-1, 1):
        rbox(f'seat_{nm}_cushion_bolster', (side * 0.20, 0.0, 0.11), (0.07, 0.46, 0.13), WHITE, bevel=0.03, parent=s)
    back = bpy.data.objects.new(f'seat_{nm}_back', None); coll.objects.link(back); back.parent = s; back.location = (0, 0.22, 0.10)
    back.rotation_euler = (math.radians(-17), 0, 0)
    rbox(f'seat_{nm}_back_centre', (0, 0.03, 0.33), (0.36, 0.08, 0.62), ALC, bevel=0.03, parent=back)
    for side in (-1, 1):
        rbox(f'seat_{nm}_back_wing', (side * 0.20, -0.01, 0.30), (0.08, 0.14, 0.56), WHITE, bevel=0.035, parent=back)
        tube(f'seat_{nm}_stitch', [(side * 0.165, -0.012, z) for z in np.linspace(0.06, 0.60, 12)], STITCH, 0.0016, back)
    rbox(f'seat_{nm}_headrest', (0, 0.03, 0.70), (0.26, 0.09, 0.16), ALC, bevel=0.04, parent=back)
    rbox(f'seat_{nm}_shell', (0, 0.09, 0.36), (0.44, 0.03, 0.74), CARBON, bevel=0.015, parent=back)
    tube(f'seat_{nm}_stitch_cushion', [(x, -0.23, 0.12) for x in np.linspace(-0.16, 0.16, 8)], STITCH, 0.0016, s)

# ---------- pedals (driver's footwell) ----------
for k, x in enumerate((DX - 0.10, DX + 0.0, DX + 0.08)):
    rbox(f'pedal_{("clutch", "brake", "throttle")[k]}', (x, -0.95, 0.27 if k < 2 else 0.25), (0.06 if k < 2 else 0.05, 0.012, 0.09 if k < 2 else 0.16), ALU, bevel=0.004, rot=(-25, 0, 0), parent=cab)

# ---------- rear-view mirror ----------
rbox('cockpit_mirror', (0, -0.60, 0.965), (0.22, 0.025, 0.055), GLOSS, bevel=0.012, parent=cab)

# ---------- door cards: ride on the door hinges, so the door opens with its inner skin ----------
for sgn, sd in ((1, 'L'), (-1, 'R')):
    hinge = O[f'door_{sd}_hinge']
    card = rbox(f'door_{sd}_card', (sgn * 0.565, -0.45, 0.58), (0.03, 0.82, 0.50), CARBON, bevel=0.015, parent=cab)
    pad = rbox(f'door_{sd}_card_pad', (sgn * 0.548, -0.38, 0.62), (0.012, 0.55, 0.20), ALC, bevel=0.006, parent=cab)
    amb = tube(f'door_{sd}_ambient', [(sgn * 0.546, y, 0.72) for y in np.linspace(-0.80, -0.08, 20)], AMB, 0.0035, cab)
    pull = rbox(f'door_{sd}_pull', (sgn * 0.54, -0.30, 0.52), (0.02, 0.16, 0.02), ALU, bevel=0.006, parent=cab)
    bpy.context.view_layer.update()
    for o in (card, pad, amb, pull):
        mw = o.matrix_world.copy(); o.parent = hinge; o.matrix_parent_inverse = hinge.matrix_world.inverted(); o.matrix_world = mw

# ---------- steering wheel (owner-ref-2026-11-23/wheel.png), a separate steerable object ----------
col = O['steer_column']; col.location = (DX, -0.38, 0.72); col.rotation_mode = 'ZXY'; col.rotation_euler = (math.radians(-68), 0, math.radians(180))   # local Z = the column axis, toward the driver
col['axis'] = 'local Z (column)'; col['note'] = 'the game turns this about its local Z by the drawn wheel angle'
sw = bpy.data.objects.new('steering_wheel', None); coll.objects.link(sw); sw.parent = col
def squircle(t, ax, ay, p=3.2):
    c, s_ = math.cos(t), math.sin(t)
    return ax * math.copysign(abs(c) ** (2 / p), c), ay * math.copysign(abs(s_) ** (2 / p), s_)
ts = np.linspace(0, 2 * math.pi, 97)
rim = [(*squircle(t, 0.190, 0.142), 0.0) for t in ts]
top = [p for p, t in zip(rim, ts) if math.radians(55) < t < math.radians(125)]
bot = [p for p, t in zip(rim, ts) if math.radians(245) < t < math.radians(295)]
leather = [p for p, t in zip(rim, ts) if not (math.radians(55) < t < math.radians(125) or math.radians(245) < t < math.radians(295))]
# leather arcs (two pieces around the carbon sections)
L1 = [p for p, t in zip(rim, ts) if math.radians(125) <= t <= math.radians(245)]
R1 = [p for p, t in zip(rim, ts) if t >= math.radians(295) or t <= math.radians(55)]
R1 = [p for p, t in zip(rim, ts) if t >= math.radians(295)] + [p for p, t in zip(rim, ts) if t <= math.radians(55)]
tube('steering_rim_leather_L', L1, LEATHER, 0.019, sw); tube('steering_rim_leather_R', R1, LEATHER, 0.019, sw)
tube('steering_rim_carbon_top', top, CARBON, 0.0195, sw); tube('steering_rim_carbon_bottom', bot, CARBON, 0.0195, sw)
tube('steering_stripe_12', [(0, 0.142 - 0.004, 0.012), (0, 0.142 + 0.004, 0.012)], AMB, 0.0075, sw)
for k in range(6):   # shift-light dashes on the carbon top
    t = math.radians(70 + k * 8 if k < 3 else 86 + (k - 2) * 8); x, y = squircle(t, 0.190, 0.142)
    if abs(x) > 0.01: tube(f'steering_shiftlight_{k}', [(x * 0.97, y * 0.97, 0.018), (x * 1.0, y * 1.0, 0.018)], AMB, 0.003, sw)
tube('steering_stitch_L', [(p[0] * 0.995, p[1] * 0.995, 0.0185) for p in L1[::2]], STITCH, 0.0012, sw)
tube('steering_stitch_R', [(p[0] * 0.995, p[1] * 0.995, 0.0185) for p in R1[::2]], STITCH, 0.0012, sw)
# hexagonal hub and three gloss spokes with chrome edges
hx = [(0.050 * math.cos(math.radians(30 + 60 * i)) * 1.25, 0.046 * math.sin(math.radians(30 + 60 * i)), 0) for i in range(6)]
bmh = bmesh.new(); vs = [bmh.verts.new(p) for p in hx]; fc = bmh.faces.new(vs)
ext = bmesh.ops.extrude_face_region(bmh, geom=[fc]); bmesh.ops.translate(bmh, verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, 0.035))
meh = bpy.data.meshes.new('steering_hub'); bmh.to_mesh(meh); bmh.free()
hub = obj('steering_hub', meh, LEATHER, sw); hub.location.z = -0.01
for ang in (0, 180, 270):
    t = math.radians(ang); x0, y0 = 0.058 * math.cos(t), 0.044 * math.sin(t); x1, y1 = squircle(t, 0.176, 0.130)
    tube(f'steering_spoke_{ang}', [(x0, y0, 0.01), (x1, y1, 0.0)], GLOSS, 0.014, sw, res=1)
    tube(f'steering_spoke_{ang}_chrome', [(x0, y0 + 0.012, 0.022), (x1, y1 + 0.010, 0.012)], CHROME, 0.0025, sw)
# the owner's emblem: a chrome three-pointed blade (tall centre spike, two swept side points)
em = [(0, 0.045), (0.008, 0.0), (0.030, -0.018), (0.006, -0.010), (0, -0.030), (-0.006, -0.010), (-0.030, -0.018), (-0.008, 0.0)]
bme = bmesh.new(); vs = [bme.verts.new((x, y, 0.0275)) for x, y in em]; fc = bme.faces.new(vs)
ext = bmesh.ops.extrude_face_region(bme, geom=[fc]); bmesh.ops.translate(bme, verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, 0.004))
mee = bpy.data.meshes.new('steering_emblem'); bme.to_mesh(mee); bme.free()
obj('steering_emblem', mee, CHROME, sw)
tube('steering_hub_lightring', [(0.060 * math.cos(t) * 1.2, 0.052 * math.sin(t), -0.012) for t in np.linspace(0, 2 * math.pi, 37)], AMB, 0.0025, sw)
for side in (-1, 1):   # button pads and blue-ringed knobs
    rbox(f'steering_pad_{side}', (side * 0.100, 0.010, 0.022), (0.045, 0.032, 0.008), GLOSS, bevel=0.004, parent=sw)
    tube(f'steering_knob_ring_{side}', [(side * 0.085 + 0.012 * math.cos(t), -0.050 + 0.012 * math.sin(t), 0.024) for t in np.linspace(0, 2 * math.pi, 17)], AMB, 0.002, sw)
    rbox(f'steering_paddle_{side}', (side * 0.14, 0.04, -0.035), (0.09, 0.05, 0.006), ALU, bevel=0.003, rot=(0, 0, side * -18), parent=sw)
rbox('steering_column_shroud', (0, 0, -0.12), (0.06, 0.06, 0.20), CARBON, bevel=0.015, parent=col)

# ---------- headliner: follows the roof's underside, behind the windscreen header ----------
from mathutils.bvhtree import BVHTree
dg_ = bpy.context.evaluated_depsgraph_get(); tb_ = BVHTree.FromObject(body, dg_); tg_ = BVHTree.FromObject(O['OC_Hypercar_Glass'], dg_)
nx_, ny_ = 22, 16; hv, hf = [], []
for i in range(nx_ + 1):
    for j in range(ny_ + 1):
        x = -0.54 + 1.08 * i / nx_; y = -0.18 + 0.82 * j / ny_
        zs = [t.ray_cast(Vector((x, y, 0.85)), Vector((0, 0, 1)), 1.0)[0] for t in (tb_, tg_)]
        zs = [h.z for h in zs if h is not None and h.z > 0.9]
        hv.append((x, y, (min(zs) if zs else 1.05) - 0.02))
for i in range(nx_):
    for j in range(ny_):
        a_ = i * (ny_ + 1) + j; hf.append((a_, a_ + 1, a_ + ny_ + 2, a_ + ny_ + 1))
hz = np.array([v[2] for v in hv]).reshape(nx_ + 1, ny_ + 1)
for _ in range(3): hz[1:-1, 1:-1] = (hz[:-2, 1:-1] + hz[2:, 1:-1] + hz[1:-1, :-2] + hz[1:-1, 2:] + hz[1:-1, 1:-1]) / 5
hv = [(v[0], v[1], float(hz.ravel()[k])) for k, v in enumerate(hv)]
hme = bpy.data.meshes.new('cockpit_headliner'); hme.from_pydata(hv, [], hf); hme.update()
obj('cockpit_headliner', hme, ALC, cab, smooth=True)
tube('cockpit_headliner_ambient', [(x, -0.17, hz[int(round((x + 0.54) / 1.08 * nx_)), 0] - 0.004) for x in np.linspace(-0.5, 0.5, 24)], AMB, 0.003, cab)

# ---------- eye at the seat ----------
eye = O['eye']; eye.location = (DX, -0.02, 0.955); eye['note'] = 'driver eye; game axes (-0.30, 0.955, -0.02)'
# glass: dark from outside, nearly clear from inside (backfacing)
gm = M['OC_Glass_Smoked']; gt = gm.node_tree; gbs = gt.nodes['Principled BSDF']
geo = gt.nodes.new('ShaderNodeNewGeometry'); mixa = gt.nodes.new('ShaderNodeMapRange')
mixa.inputs['To Min'].default_value = 0.97; mixa.inputs['To Max'].default_value = 0.12
gt.links.new(geo.outputs['Backfacing'], mixa.inputs['Value']); gt.links.new(mixa.outputs['Result'], gbs.inputs['Alpha'])

for o in coll.objects:
    if o.type == 'CURVE': o.data.use_fill_caps = True
dg = bpy.context.evaluated_depsgraph_get(); tot = 0; ck = 0
for o in coll.objects:
    if o.type in ('MESH', 'CURVE') and not o.hide_render:
        mm = o.evaluated_get(dg).to_mesh(); mm.calc_loop_triangles(); n_ = len(mm.loop_triangles); tot += n_
        p_ = o
        while p_ and p_.name not in ('cockpit', 'steer_column') and not p_.name.startswith('door_'): p_ = p_.parent
        if p_ is not None and (p_.name in ('cockpit', 'steer_column') or o.name.startswith('door_') and 'card' in o.name or 'ambient' in o.name or 'pull' in o.name):
            ck += n_
        o.evaluated_get(dg).to_mesh_clear()
P('cockpit tris ~', ck, '; total', tot)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
