# Phase 4, revision 2 of the cockpit (cabin_rev 2): what the game's binder was correcting at load time, done in the
# model, and the seat view brought nearer owner-ref-2026-11-15/interior.png and owner-ref-2026-11-23/wheel.png.
# The numbers come from PROJECT_OC_HYPERCAR.md section 14 (measured from the eye by tools/cabin-probe.mjs).
#   python3 build_p4r2.py -- <OC_Hypercar_P4.blend> <out.blend>        (bpy 5.3; the source is never written)
# Blender axes: +X is the driver's side (his left hand is at larger X), the front is -Y, Z is up.
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
def P(*s): print('P4r2', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
coll = bpy.context.collection; M = bpy.data.materials; O = bpy.data.objects
root = O['OC_Hypercar']; cab = O['cockpit']; sw = O['steering_wheel']
DX = 0.30; EYE = Vector((0.30, -0.02, 0.955))
ALC, WHITE, CARBON, GLOSS, ALU, AMB, STITCH = (M[n] for n in ('OC_Alcantara_Black', 'OC_Leather_White', 'OC_Carbon', 'OC_GlossBlack', 'OC_Aluminium_Brushed', 'OC_Ambient_IceBlue', 'OC_Stitch_Blue'))

def gone(*names):
    for n in names:
        o = O.get(n)
        if o: bpy.data.objects.remove(o, do_unlink=True)
def obj(name, me, mat, parent):
    o = bpy.data.objects.new(name, me); coll.objects.link(o); me.materials.append(mat); o.parent = parent; return o
def rbox(name, c, size, mat, bevel=0.01, rot=(0, 0, 0), parent=None, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, mat, parent or cab); o.location = c; o.rotation_euler = Euler([math.radians(r) for r in rot])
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
    o = bpy.data.objects.new(name, cu); coll.objects.link(o); cu.materials.append(mat); o.parent = parent or cab; return o
# a display: its corners as the driver reads them (left-bottom, right-bottom, right-top, left-top), so the face is
# toward him and the UVs run left to right, bottom to top
def display(name, lb, rb, rt, lt, mat, slot, px, shows):
    me = bpy.data.meshes.new(name); me.from_pydata([lb, rb, rt, lt], [], [(0, 1, 2, 3)]); me.update()
    uv = me.uv_layers.new(name='UVMap')
    for li, t in zip(me.polygons[0].loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[li].uv = t
    o = obj(name, me, mat, cab); o['slot'] = slot; o['px'] = px; o['shows'] = shows
    n = (Vector(rb) - Vector(lb)).cross(Vector(lt) - Vector(lb)).normalized()
    assert n.dot(EYE - Vector(lb)) > 0, name + ' faces away from the driver'
    return o, n

# ---------- 1. the cluster: in the wheel's upper opening, facing the driver; no hood ----------
gone('display_cluster', 'cockpit_binnacle_hood')
cl, n_cl = display('display_cluster', (DX + 0.15, -0.475, 0.725), (DX - 0.15, -0.475, 0.725), (DX - 0.15, -0.505, 0.805), (DX + 0.15, -0.505, 0.805),
                   M['OC_Display_Cluster'], 'cluster', (1024, 320), 'speed, rpm, gear (live, game canvas)')
c_cl = Vector((DX, -0.49, 0.765)) - n_cl * 0.011
tilt_cl = math.degrees(math.asin(0.03 / math.hypot(0.03, 0.08)))
rbox('cockpit_cluster_housing', c_cl, (0.318, 0.018, 0.099), GLOSS, bevel=0.006, rot=(tilt_cl, 0, 0))

# ---------- 2. the centre screen: 2:3, leaning on the console's front, proud of the dash ----------
gone('display_centre', 'cockpit_centre_bezel')
ce, n_ce = display('display_centre', (0.065, -0.405, 0.455), (-0.065, -0.405, 0.455), (-0.065, -0.455, 0.6435), (0.065, -0.455, 0.6435),
                   M['OC_Display_Centre'], 'centre', (512, 768), 'car, graphs, Go To (live, game canvas)')
tilt_ce = math.degrees(math.asin(0.05 / math.hypot(0.05, 0.1885)))
c_ce = Vector((0, -0.43, 0.54925))
rbox('cockpit_centre_bezel', c_ce - n_ce * 0.008, (0.146, 0.012, 0.211), GLOSS, bevel=0.005, rot=(tilt_ce, 0, 0))
rbox('cockpit_centre_spine', c_ce - n_ce * 0.05, (0.15, 0.075, 0.20), CARBON, bevel=0.012, rot=(tilt_ce, 0, 0))
# the toggles and the start button clear of the screen's foot (the reference: toggles, then the start button nearer the driver)
for k, y in enumerate(np.linspace(-0.365, -0.225, 5)):
    t = O.get(f'cockpit_toggle_{k + 1}')
    if t: t.location.y = y
if O.get('cockpit_start_button'): O['cockpit_start_button'].location.y = -0.165

# ---------- 3. no mirror: under this roof it hangs on the horizon (the code-built hypercar has none either) ----------
gone('cockpit_mirror')

# ---------- 4. the footwell's front: a wall behind the pedals and a lid up to the dash's lower edge ----------
rbox('cockpit_firewall', (0, -1.02, 0.315), (1.12, 0.02, 0.31), ALC, bevel=0.004)
rbox('cockpit_firewall_lid', (0, -0.925, 0.43), (1.12, 0.20, 0.012), ALC, bevel=0.004, rot=(math.degrees(math.atan2(-0.06, 0.19)), 0, 0))

# ---------- 5. the windscreen's trim: a header rail inside the glass hull, and an A-pillar each side ----------
# The glass hull is a narrow teardrop: at the cowl its edge is 0.31 m out, straight ahead of the driver (who sits at
# 0.30), and it widens to 0.48 m at the header. A pillar along that edge would run from dead ahead at the cowl up and
# out to 40 degrees left: across the road. The game does not draw the body's ring from the seat, so the pillars need
# not follow it: they stand at the cabin's own corners, where the reference has them (17 to 50 degrees off the
# driver's line ahead on his side), and carry seat_only so the game draws them from the seat alone (from outside
# they would stand through the body's shoulder beside the canopy).
dg = bpy.context.evaluated_depsgraph_get(); glass = BVHTree.FromObject(O['OC_Hypercar_Glass'], dg)
def glass_x(y, z):          # the hull's inside at this station, going out along +X from the centreline
    h = glass.ray_cast(Vector((0, y, z)), Vector((1, 0, 0)), 1.2)[0]; return h.x if h else None
def glass_z(x, y):          # the hull's inside overhead
    h = glass.ray_cast(Vector((x, y, 0.92)), Vector((0, 0, 1)), 0.6)[0]; return h.z if h else None
R_PIL, R_HEAD = 0.017, 0.02
zh_end = (glass_z(0.44, -0.18) or 1.05) - R_HEAD - 0.012
x_head = (glass_x(-0.19, zh_end) or 0.50) - R_PIL - 0.004
P('glass hull half-width: at the cowl', round(glass_x(-0.84, 0.885) or 0, 3), ', at the header', round(glass_x(-0.19, zh_end) or 0, 3))
pil = [(0.555 + t * (x_head - 0.555) + 0.012 * math.sin(math.pi * t), -0.86 + t * 0.67, 0.875 + t * (zh_end - 0.875)) for t in np.linspace(0, 1, 9)]
# (both in one object: one draw call in the game, where the packed tiers keep seat-only parts as their own nodes)
cu = bpy.data.curves.new('cockpit_pillars', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = R_PIL; cu.bevel_resolution = 1; cu.use_fill_caps = True
for sgn in (1, -1):
    sp = cu.splines.new('POLY'); sp.points.add(len(pil) - 1)
    for i, (x, y, z) in enumerate(pil): sp.points[i].co = (sgn * x, y, z, 1)
o = bpy.data.objects.new('cockpit_pillars', cu); coll.objects.link(o); cu.materials.append(ALC); o.parent = cab; o['seat_only'] = 1
head = []
for x in np.linspace(-0.50, 0.50, 17):
    z = glass_z(x, -0.18)
    if z is not None: head.append((x, -0.19, z - R_HEAD - 0.012))
tube('cockpit_header', head, ALC, R_HEAD, res=1)
az = lambda p: math.degrees(math.atan2(p[0] - EYE.x, -(p[1] - EYE.y)))          # + toward the driver's left
el = lambda p: math.degrees(math.atan2(p[2] - EYE.z, math.hypot(p[0] - EYE.x, p[1] - EYE.y)))
P('pillar L from the eye, foot to head: azimuth', [round(az(p), 1) for p in pil[::2]], 'elevation', [round(el(p), 1) for p in pil[::2]])
P('pillar R azimuth', [round(az((-p[0], p[1], p[2])), 1) for p in pil[::2]], '; header elevation ahead', round(el(head[len(head) // 2 + 4]), 1))

# ---------- 6. white leather: the door cards' pads, and a wing each end of the dash's face (the reference's swoosh) ----------
for sd in ('L', 'R'):
    o = O.get(f'door_{sd}_card_pad')
    if o: o.data.materials[0] = WHITE
rbox('cockpit_dash_wing_L', (0.50, -0.497, 0.70), (0.075, 0.008, 0.062), WHITE, bevel=0.003)
rbox('cockpit_dash_wing_R', (-0.36, -0.497, 0.70), (0.355, 0.008, 0.062), WHITE, bevel=0.003)
tube('cockpit_dash_wing_stitch', [(x, -0.4925, 0.7345) for x in np.linspace(-0.535, -0.185, 16)], STITCH, 0.0012)

# ---------- 7. the wheel: the hands' section at the rim, slimmer paddles, twin lower spokes, finer light lines ----------
for n in ('steering_rim_leather_L', 'steering_rim_leather_R', 'steering_rim_carbon_top', 'steering_rim_carbon_bottom'):
    o = O[n]; o.data.bevel_depth = 0.02; o.scale.z = 1.25            # 40 mm across, 50 mm along the column (spec.ts rimA, rimB)
for o in list(O):
    if o.parent == sw and (o.name.startswith('steering_stitch') or o.name.startswith('steering_shiftlight') or o.name == 'steering_stripe_12'):
        o.location.z += 0.0072                                         # back up onto the thicker rim's face
for s in (-1, 1):
    o = O.get(f'steering_paddle_{s}')
    if o: o.scale = (0.72, 0.62, 1.0); o.location = (s * 0.132, 0.046, -0.034)
gone('steering_spoke_270', 'steering_spoke_270_chrome')
def squircle(t, ax, ay, p=3.2):
    c, s_ = math.cos(t), math.sin(t); return ax * math.copysign(abs(c) ** (2 / p), c), ay * math.copysign(abs(s_) ** (2 / p), s_)
for ang in (247, 293):
    t = math.radians(ang); x0, y0 = 0.05 * math.cos(t), 0.042 * math.sin(t); x1, y1 = squircle(t, 0.176, 0.130)
    tube(f'steering_spoke_{ang}', [(x0, y0, 0.008), (x1, y1, 0.0)], GLOSS, 0.011, sw, res=1)
for n, r in (('steering_hub_lightring', 0.0015), ('steering_knob_ring_-1', 0.0014), ('steering_knob_ring_1', 0.0014)):
    if O.get(n): O[n].data.bevel_depth = r

# ---------- 8. the ambient lines: finer (they read thick and bright from the seat) ----------
for o in O:
    if o.type == 'CURVE' and o.data.materials and o.data.materials[0] == AMB and o.parent != sw:
        o.data.bevel_depth = min(o.data.bevel_depth, 0.0022)

root['cabin_rev'] = 2
for o in coll.objects:
    if o.type == 'CURVE': o.data.use_fill_caps = True
dg = bpy.context.evaluated_depsgraph_get(); ck = 0
for o in coll.objects:
    if o.type in ('MESH', 'CURVE') and not o.hide_render:
        p_ = o
        while p_ and p_.name not in ('cockpit', 'steer_column') and not p_.name.endswith('_hinge'): p_ = p_.parent
        if p_ is not None and (p_.name in ('cockpit', 'steer_column') or 'card' in o.name or 'ambient' in o.name or 'pull' in o.name):
            mm = o.evaluated_get(dg).to_mesh(); mm.calc_loop_triangles(); ck += len(mm.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
P('cockpit triangles', ck)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved', OUT)
