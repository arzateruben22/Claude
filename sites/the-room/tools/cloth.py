"""Damson: the linen. A cloth falls on a table and stays there, once for each shape of table.
   python cloth.py <folder>   writes square.npz, round.npz, booth.npz and long.npz: the points and faces of each cloth, in metres."""
import bpy, bmesh, sys, os, math, time
import numpy as np
OUT = sys.argv[1]; only = sys.argv[2:]; os.makedirs(OUT, exist_ok=True)
Z = .74                                                          # the top of a table
SHAPES = {'square': (.77, .77, 1.16, 1.16, False), 'round': (.875, .875, 1.30, 1.30, True), 'booth': (1.82, .80, 2.26, 1.22, False), 'long': (4.9, 1.0, 5.4, 1.46, False)}   # table, cloth, is it round

def fall(name, w, d, cw, cd, is_round):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.frame_start = 1; s.frame_end = 90
    if is_round: bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=w / 2, depth=.04, location=(0, 0, Z - .02))
    else: bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, Z - .02)); bpy.context.object.scale = (w, d, .04)
    t = bpy.context.object; bpy.ops.object.transform_apply(scale=True); b = t.modifiers.new('b', 'BEVEL'); b.width = .008; b.segments = 3; b.limit_method = 'ANGLE'
    c = t.modifiers.new('c', 'COLLISION'); t.collision.thickness_outer = .004; t.collision.cloth_friction = 22
    step = .0145 if cw < 2 else .02; nx, ny = round(cw / step), round(cd / step); xs, ys = np.linspace(-cw / 2, cw / 2, nx + 1), np.linspace(-cd / 2, cd / 2, ny + 1)
    X, Y = np.meshgrid(xs, ys, indexing='ij'); r = np.random.default_rng(5); v = np.c_[X.ravel(), Y.ravel(), np.full(X.size, Z + .012) + r.normal(0, .0006, X.size)]
    f = [(i * (ny + 1) + j, (i + 1) * (ny + 1) + j, (i + 1) * (ny + 1) + j + 1, i * (ny + 1) + j + 1) for i in range(nx) for j in range(ny)]
    if is_round:                                                 # a round cloth: leave out what lies outside the circle, pull the edge onto it
        q = np.hypot(v[:, 0], v[:, 1]); keep = q <= cw / 2 + step * .5; far = q > cw / 2; v[far, :2] *= (cw / 2 / q[far])[:, None]; new = np.cumsum(keep) - 1
        f = [tuple(int(new[k]) for k in p) for p in f if all(keep[k] for k in p)]; v = v[keep]
    me = bpy.data.meshes.new('cloth'); me.from_pydata(v.tolist(), [], f); me.update(); o = bpy.data.objects.new('cloth', me); s.collection.objects.link(o)
    m = o.modifiers.new('cloth', 'CLOTH'); k = m.settings; k.quality = 9; k.mass = .28; k.tension_stiffness = k.compression_stiffness = 22; k.shear_stiffness = 9; k.bending_stiffness = .28; k.tension_damping = k.compression_damping = 12; k.bending_damping = .8; k.air_damping = 2.2
    m.collision_settings.collision_quality = 4; m.collision_settings.distance_min = .004; m.point_cache.frame_end = 90
    t0 = time.time()
    for n in range(1, 91): s.frame_set(n)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); p = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', p); p = p.reshape(-1, 3)
    np.savez_compressed(os.path.join(OUT, name + '.npz'), v=p, f=np.array(f, np.int32)); print('CLOTH', name, p.shape, 'reaches', p[:, :2].min(0).round(3), p[:, :2].max(0).round(3), 'hangs to', round(float(p[:, 2].min()), 3), '%.0fs' % (time.time() - t0), flush=True)

for name, q in SHAPES.items():
    if not only or name in only: fall(name, *q)
