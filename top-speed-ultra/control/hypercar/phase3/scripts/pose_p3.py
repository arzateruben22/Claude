# Phase 3 proof: check the rig, then pose it (steer 25°, spin, left door open, brake/signal/reverse on) and save a
# posed copy for rendering. python3 pose_p3.py -- <P3.blend> <posed.blend>
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=a[0]); O = bpy.data.objects
ok = True
def chk(cond, msg):
    global ok; print('CHECK', 'PASS' if cond else 'FAIL', msg, flush=True); ok = ok and cond
for c in ('FL', 'FR', 'RL', 'RR'):
    st, sp, ty, ca = O[f'wheel_{c}_steer'], O[f'wheel_{c}_spin'], O[f'wheel_{c}_tyre'], O[f'wheel_{c}_caliper']
    chk(sp.parent == st and ty.parent == sp and ca.parent == st, f'{c}: tyre < spin < steer, caliper < steer')
    hubw = st.matrix_world.translation; tyc = ty.matrix_world @ (sum((Vector(b) for b in ty.bound_box), Vector()) / 8)
    chk((tyc - hubw).length < 0.03, f'{c}: tyre centred on its pivot ({(tyc - hubw).length * 1000:.0f} mm)')
for n in ('headL', 'headR', 'tailL', 'tailR', 'brakeGlow', 'sigL', 'sigR', 'reverse', 'drl', 'eye', 'steer_column', 'door_L_hinge', 'door_R_hinge', 'collision_hull', 'collision_box'):
    chk(n in O, f'object {n} exists')
ch = O['collision_hull']; ch.data.calc_loop_triangles(); chk(len(ch.data.loop_triangles) <= 300, f'collision hull {len(ch.data.loop_triangles)} tris <= 300')
bb = [O['collision_box'].matrix_world @ Vector(c) for c in O['collision_box'].bound_box]
chk(abs(max(p.y for p in bb) - min(p.y for p in bb) - 4.72) < 1e-3 and abs(max(p.x for p in bb) - min(p.x for p in bb) - 2.04) < 1e-3, 'collision box 4.72 x 2.04 m (cars.ts)')
print('ALL', 'PASS' if ok else 'FAIL')
# pose
for c in ('FL', 'FR'): O[f'wheel_{c}_steer'].rotation_euler.z = math.radians(25)
for c in ('FL', 'FR', 'RL', 'RR'): O[f'wheel_{c}_spin'].rotation_euler.x = math.radians(18)
O['door_L_hinge'].rotation_euler.x = math.radians(60)
def lit(name, k):
    o = O[name]; objs = [o] + list(o.children)
    for x in objs:
        if x.type == 'CURVE':
            for m in x.data.materials: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = k
lit('brakeGlow', 30); lit('sigL', 25); lit('reverse', 20)
bpy.ops.wm.save_as_mainfile(filepath=a[1], compress=True)
