# Phase 4, revision 3 of the cockpit (cabin_rev 3): the seat's geometry brought to the original cockpit's, after the
# owner's verdict that the original cockpit and wheel look better (2026-11-30). In the game the wheel is now the game's
# own (src/preview/cabin-glb.ts gameWheel), so what was left was where it sits: in revision 2 the hub is 0.235 m under
# the eye and 0.43 m from it, and the wheel fills the frame; in the code-built hypercar it is 0.37 m under and 0.545 m
# away, and the road shows over it.
#   python3 build_p4r3.py -- <OC_Hypercar_P4r2.blend> <out.blend>        (bpy 5.3; the source is never written)
# - the column 7 cm lower (hub at 0.65 m, the code-built car's height), the eye 8 cm back: 0.305 m under, 0.535 m away
# - the cluster on the dash's face, in the wheel's upper opening as that eye sees it (5.5 cm lower)
# - the driver's swell on the dash's top gone (it was for the first pass's hood): 2 degrees more road over the dash
import bpy, bmesh, sys, math
from mathutils import Vector, Euler
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = a[0], a[1]
bpy.ops.wm.open_mainfile(filepath=SRC)
coll = bpy.context.collection; M = bpy.data.materials; O = bpy.data.objects
root = O['OC_Hypercar']; cab = O['cockpit']; DX = 0.30
EYE = Vector((DX, 0.06, 0.955))
def gone(*names):
    for n in names:
        o = O.get(n)
        if o: bpy.data.objects.remove(o, do_unlink=True)
def obj(name, me, mat, parent):
    o = bpy.data.objects.new(name, me); coll.objects.link(o); me.materials.append(mat); o.parent = parent; return o
def rbox(name, c, size, mat, bevel=0.01, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, mat, cab); o.location = c; o.rotation_euler = Euler([math.radians(r) for r in rot])
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = 2; bv.limit_method = 'NONE'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='bv')
    for p in o.data.polygons: p.use_smooth = True
    return o

# the column and the eye
O['steer_column'].location.z -= 0.07
O['eye'].location = EYE; O['eye']['note'] = 'driver eye; game axes (-0.30, 0.955, 0.06)'

# the cluster: corners as the driver reads them (left-bottom, right-bottom, right-top, left-top; his left is +X)
gone('display_cluster', 'cockpit_cluster_housing')
lb, rb, rt, lt = (DX + 0.15, -0.475, 0.67), (DX - 0.15, -0.475, 0.67), (DX - 0.15, -0.505, 0.75), (DX + 0.15, -0.505, 0.75)
me = bpy.data.meshes.new('display_cluster'); me.from_pydata([lb, rb, rt, lt], [], [(0, 1, 2, 3)]); me.update()
uv = me.uv_layers.new(name='UVMap')
for li, t in zip(me.polygons[0].loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[li].uv = t
cl = obj('display_cluster', me, M['OC_Display_Cluster'], cab); cl['slot'] = 'cluster'; cl['px'] = (1024, 320); cl['shows'] = 'speed, rpm, gear (live, game canvas)'
n = (Vector(rb) - Vector(lb)).cross(Vector(lt) - Vector(lb)).normalized(); assert n.dot(EYE - Vector(lb)) > 0
rbox('cockpit_cluster_housing', Vector((DX, -0.49, 0.71)) - n * 0.011, (0.318, 0.018, 0.099), M['OC_GlossBlack'], bevel=0.006, rot=(math.degrees(math.asin(0.03 / math.hypot(0.03, 0.08))), 0, 0))

# the dash's top: the swells taken off again (build_p4.py's hump, on the profile's points above 0.7 m)
hump = lambda x: 0.03 * math.exp(-((x - DX) / 0.16) ** 2) + 0.02 * math.exp(-((x + DX) / 0.2) ** 2)
for v in O['cockpit_dash'].data.vertices:
    if v.co.z > 0.72: v.co.z -= hump(v.co.x)
st = O.get('cockpit_dash_stitch_top')
if st:
    for p in st.data.splines[0].points: p.co.z -= 0.03 * math.exp(-((p.co.x - DX) / 0.16) ** 2)

# the headliner: a smooth sheet 25 mm under the glass hull, in place of the first pass's, which followed the TRELLIS
# leftovers under the roof (its front edge and its light line zig-zagged across the top of the seat view). The game
# does not draw the body's ring from the seat, so the hull alone is the roof to follow. Its front edge meets the
# header rail; the ice-blue line runs under the rail.
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get(); glass = BVHTree.FromObject(O['OC_Hypercar_Glass'], dg)
def gz(x, y):
    h = glass.ray_cast(Vector((x, y, 0.93)), Vector((0, 0, 1)), 0.5)[0]; return h.z if h else None
NX, NY = 24, 14
xs = [-0.54 + 1.08 * i / NX for i in range(NX + 1)]; ys = [-0.19 + 0.83 * j / NY for j in range(NY + 1)]
grid = []
for y in ys:
    row = [gz(x, y) for x in xs]; mid = NX // 2
    if row[mid] is None: row[mid] = 1.07
    for rng in (range(mid + 1, NX + 1), range(mid - 1, -1, -1)):        # beyond the hull's edge: down toward the door, 35 %
        prev = mid
        for i in rng:
            if row[i] is None: row[i] = row[prev] - 0.35 * abs(xs[i] - xs[prev])
            prev = i
    grid.append([z - 0.025 for z in row])
verts = [(xs[i], ys[j], grid[j][i]) for j in range(NY + 1) for i in range(NX + 1)]
faces = [(j * (NX + 1) + i, j * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i) for j in range(NY) for i in range(NX)]
gone('cockpit_headliner', 'cockpit_headliner_ambient')
hm = bpy.data.meshes.new('cockpit_headliner'); hm.from_pydata(verts, [], faces); hm.update()
for pl in hm.polygons: pl.use_smooth = True
obj('cockpit_headliner', hm, M['OC_Alcantara_Black'], cab)
cu = bpy.data.curves.new('cockpit_headliner_ambient', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0022; cu.bevel_resolution = 1; cu.use_fill_caps = True
pts = [(xs[i], -0.196, grid[0][i] - 0.031) for i in range(2, NX - 1)]
sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
for i, q in enumerate(pts): sp.points[i].co = (*q, 1)
ao = bpy.data.objects.new('cockpit_headliner_ambient', cu); coll.objects.link(ao); cu.materials.append(M['OC_Ambient_IceBlue']); ao.parent = cab
print('P4r3 headliner over the eye', round(grid[2][NX // 2 + round(DX / 1.08 * NX)], 3), 'm; front edge at the centre', round(grid[0][NX // 2], 3), flush=True)

root['cabin_rev'] = 3
hub = O['steer_column'].location
print('P4r3 hub', tuple(round(c, 3) for c in hub), 'eye', tuple(EYE), 'hub under the eye', round(EYE.z - hub.z, 3), 'm, from it', round((EYE - hub).length, 3), 'm', flush=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); print('P4r3 saved', OUT, flush=True)
