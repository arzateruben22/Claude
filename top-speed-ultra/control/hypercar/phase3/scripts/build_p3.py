# Phase 3: functional rig matching the game's PlayerCar conventions.
#  wheel_XX_steer (empty at the hub; steers about Z for fronts) > wheel_XX_spin (spins about X) > tyre, rim, disc
#  caliper under the steer group (steers, never spins); lights named as PlayerCar looks them up
#  (sigL, sigR, reverse, brakeGlow) plus headL/headR, tailL/tailR, drl; door hinges; eye anchor; collision.
# python3 build_p3.py -- <P2b.blend> <out.blend>
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
def P(*s): print('P3', *s, flush=True)
bpy.ops.wm.open_mainfile(filepath=SRC)
coll = bpy.context.collection; M = bpy.data.materials; body = bpy.data.objects['OC_Hypercar_Body']
root = bpy.data.objects.new('OC_Hypercar', None); coll.objects.link(root); root.empty_display_size = 0.5
def empty(name, loc, parent=None, size=0.12, kind='PLAIN_AXES'):
    e = bpy.data.objects.new(name, None); coll.objects.link(e); e.empty_display_type = kind; e.empty_display_size = size
    e.location = loc; e.parent = parent or root; return e
def reparent(o, parent):
    mw = o.matrix_world.copy(); o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted(); o.matrix_world = mw

# ---------- wheels ----------
for code in ('FL', 'FR', 'RL', 'RR'):
    tyre = bpy.data.objects[f'OC_Wheel_{code}']; cal = bpy.data.objects[f'OC_Caliper_{code}']
    hub = Vector(tyre['hub_m'])
    steer = empty(f'wheel_{code}_steer', hub, size=0.25, kind='ARROWS'); steer['steers'] = code.startswith('F'); steer['axis'] = 'Z'
    spin = empty(f'wheel_{code}_spin', (0, 0, 0), parent=steer, size=0.2, kind='CIRCLE'); spin['axis'] = 'X'
    spin['radius_m'] = round(max(tyre.dimensions.y, tyre.dimensions.z) / 2, 4)
    bpy.context.view_layer.update()
    reparent(tyre, spin); reparent(cal, steer)
    tyre.name = f'wheel_{code}_tyre'
    for ch in list(tyre.children): ch.name = f'wheel_{code}_' + ch.name.split('_')[-1].lower()
    cal.name = f'wheel_{code}_caliper'
P('wheels rigged')

# ---------- lights: names PlayerCar looks up ----------
def rn(old, new):
    o = bpy.data.objects.get(old)
    if o: o.name = new
    return o
rn('OC_Headlamp_L', 'headL'); rn('OC_Headlamp_R', 'headR')
rn('OC_TailBlade_L', 'tailL'); rn('OC_TailBlade_R', 'tailR')
def strip(name, pts, mat, r):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); coll.objects.link(o); cu.materials.append(mat); o.parent = root; return o
def em(name, col, k):
    m = M.get(name) or M.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c * 0.3 for c in col], 1); b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = k
    return m
AMBER = em('OC_Signal_Amber', (1.0, 0.45, 0.02), 0.0)       # off by default; the game blinks it
REV = em('OC_Reverse_White', (1.0, 1.0, 1.0), 0.0)
BRAKE = em('OC_BrakeGlow_Red', (1.0, 0.03, 0.02), 0.0)
tl, tr = bpy.data.objects['tailL'], bpy.data.objects['tailR']
def curve_pts(o): return [Vector(p.co[:3]) for p in o.data.splines[0].points]
pl = curve_pts(tl); prr = curve_pts(tr)
glow = strip('brakeGlow', [p + Vector((0, 0.006, -0.018)) for p in prr[::-1]] + [p + Vector((0, 0.006, -0.018)) for p in pl], BRAKE, 0.006)
for sgn, nm in ((1, 'sigL'), (-1, 'sigR')):
    g = bpy.data.objects.new(nm, None); coll.objects.link(g); g.parent = root
    hd = bpy.data.objects['headL' if sgn > 0 else 'headR']; hp = curve_pts(hd)
    f = strip(nm + '_front', [p + Vector((0, -0.004, -0.022)) for p in hp[-8:]], AMBER, 0.006)
    r_ = strip(nm + '_rear', [p + Vector((0, 0.008, 0.02)) for p in (pl if sgn > 0 else prr)[-7:]], AMBER, 0.005)
    f.parent = g; r_.parent = g
fy = max(p.y for p in pl)
strip('reverse', [(-0.08, fy + 0.01, 0.36), (0.08, fy + 0.01, 0.36)], REV, 0.008)
drl = bpy.data.objects.new('drl', None); coll.objects.link(drl); drl.parent = root
for o in list(bpy.data.objects):
    if o.name.startswith(('OC_DRL_V', 'OC_Splitter_Light', 'OC_SillLight', 'OC_SkirtLight', 'OC_Diffuser_FinLight')): reparent(o, drl)
P('lights named: headL headR tailL tailR brakeGlow sigL sigR reverse drl')

# ---------- doors: separate the door skins, hinge empties (dihedral, at the A-pillar base) ----------
bm = bmesh.new(); bm.from_mesh(body.data)
door_faces = {1: [], -1: []}
for f in bm.faces:
    c = f.calc_center_median()
    if -0.95 < c.y < -0.10 and 0.32 < c.z < 0.86 and abs(c.x) > 0.62 and f.normal.x * (1 if c.x > 0 else -1) > 0.2:
        if not (c.y > -0.30 and c.z < 0.45):   # leave the side intake's tip alone
            door_faces[1 if c.x > 0 else -1].append(f.index)
bm.faces.ensure_lookup_table()
for sgn, sd in ((1, 'L'), (-1, 'R')):
    keep = set(door_faces[sgn]); db = bm.copy(); db.faces.ensure_lookup_table()
    bmesh.ops.delete(db, geom=[f for f in db.faces if f.index not in keep], context='FACES')
    me = bpy.data.meshes.new(f'door_{sd}'); db.to_mesh(me); db.free()
    me.materials.append(body.data.materials[0])
    d = bpy.data.objects.new(f'door_{sd}', me); coll.objects.link(d)
    hinge = empty(f'door_{sd}_hinge', (sgn * 0.80, -0.95, 0.80), size=0.15, kind='SINGLE_ARROW')
    hinge.rotation_euler = (0, math.radians(-25 * sgn), 0)   # dihedral axis, tilted outward; the game opens it about its local X (positive = up)
    hinge['opens'] = 'dihedral, local X, positive up'; hinge['max_deg'] = 75
    bpy.context.view_layer.update(); reparent(d, hinge)
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in door_faces[1] + door_faces[-1]], context='FACES')
bm.to_mesh(body.data); bm.free()
P('doors', len(door_faces[1]), len(door_faces[-1]), 'faces (inner door skin: manual modeling)')

# ---------- anchors: eye (provisional until Phase 4), steering column ----------
empty('eye', (0.36, -0.10, 0.95), size=0.08, kind='SPHERE')['note'] = 'provisional; Phase 4 sets it from the cockpit'
empty('steer_column', (0.36, -0.55, 0.78), size=0.1, kind='SINGLE_ARROW')['note'] = 'Phase 4 hangs the rebuilt wheel here'

# ---------- collision ----------
pts = [body.matrix_world @ v.co for v in body.data.vertices]
cb = bmesh.new()
for p in pts[::3]: cb.verts.new(p)
bmesh.ops.convex_hull(cb, input=cb.verts[:])
bmesh.ops.delete(cb, geom=[v for v in cb.verts if not v.link_faces], context='VERTS')
cme = bpy.data.meshes.new('collision_hull'); cb.to_mesh(cme); cb.free()
co = bpy.data.objects.new('collision_hull', cme); coll.objects.link(co); co.parent = root
bpy.context.view_layer.objects.active = co; bpy.ops.object.select_all(action='DESELECT'); co.select_set(True)
dm = co.modifiers.new('d', 'DECIMATE'); dm.decimate_type = 'COLLAPSE'; dm.ratio = 0.5
bpy.ops.object.modifier_apply(modifier='d')
for _ in range(8):
    co.data.calc_loop_triangles()
    if len(co.data.loop_triangles) <= 300: break
    dm = co.modifiers.new('d', 'DECIMATE'); dm.ratio = 0.6; bpy.ops.object.modifier_apply(modifier='d')
co.display_type = 'WIRE'; co.hide_render = True; co['collision'] = 'convex'
co.data.calc_loop_triangles()
bx = bpy.data.meshes.new('collision_box')
hl, hw, hh = 2.36, 1.02, 0.55
bx.from_pydata([(dx * hw, dy * hl, 0.05 + hh + dz * hh) for dx in (-1, 1) for dy in (-1, 1) for dz in (-1, 1)], [],
               [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
cbo = bpy.data.objects.new('collision_box', bx); coll.objects.link(cbo); cbo.parent = root; cbo.display_type = 'WIRE'; cbo.hide_render = True
cbo['collision'] = 'box'; cbo['note'] = 'matches cars.ts halfL 2.36, halfW 1.02'
P('collision hull tris', len(co.data.loop_triangles), '; box 12 tris')

for o in list(coll.objects):
    if o.parent is None and o is not root and o.type in ('MESH', 'CURVE', 'EMPTY') and not o.name.startswith('neckprof'):
        reparent(o, root)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); P('saved')
