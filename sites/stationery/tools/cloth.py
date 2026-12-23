"""Marchbank: the linen on the tables. A sheet and a throw fall on a massage table and stay there.
   python cloth.py <folder>   writes sheet.npz and throw.npz, in metres. The table stands along y, its middle at 0, 0; its top is at .70."""
import bpy, sys, os, time
import numpy as np
OUT = sys.argv[1]; only = sys.argv[2:]; os.makedirs(OUT, exist_ok=True); Z = .70

def fall(name, w, d, cw, cd, at=0., step=.0155, frames=80, stiff=.30, seed=5, mass=.30):
    """w, d the table; cw, cd the cloth; at: how far along the table the middle of the cloth is."""
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.frame_start = 1; s.frame_end = frames
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, Z - .045)); t = bpy.context.object; t.scale = (w, d, .09); bpy.ops.object.transform_apply(scale=True)
    b = t.modifiers.new('b', 'BEVEL'); b.width = .038; b.segments = 6; b.limit_method = 'ANGLE'; t.modifiers.new('c', 'COLLISION'); t.collision.thickness_outer = .004; t.collision.cloth_friction = 26
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .32)); u = bpy.context.object; u.scale = (w - .10, d - .10, .60); bpy.ops.object.transform_apply(scale=True); u.modifiers.new('c', 'COLLISION'); u.collision.thickness_outer = .004
    nx, ny = round(cw / step), round(cd / step); X, Y = np.meshgrid(np.linspace(-cw / 2, cw / 2, nx + 1), np.linspace(-cd / 2, cd / 2, ny + 1) + at, indexing='ij'); r = np.random.default_rng(seed)
    v = np.c_[X.ravel(), Y.ravel(), np.full(X.size, Z + .014) + r.normal(0, .0009, X.size)]; f = [(i * (ny + 1) + j, (i + 1) * (ny + 1) + j, (i + 1) * (ny + 1) + j + 1, i * (ny + 1) + j + 1) for i in range(nx) for j in range(ny)]
    me = bpy.data.meshes.new('cloth'); me.from_pydata(v.tolist(), [], f); me.update(); o = bpy.data.objects.new('cloth', me); s.collection.objects.link(o)
    m = o.modifiers.new('cloth', 'CLOTH'); k = m.settings; k.quality = 8; k.mass = mass; k.tension_stiffness = k.compression_stiffness = 24; k.shear_stiffness = 9; k.bending_stiffness = stiff; k.tension_damping = k.compression_damping = 12; k.bending_damping = .8; k.air_damping = 2.
    m.collision_settings.collision_quality = 4; m.collision_settings.distance_min = .004; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .004; m.point_cache.frame_end = frames; t0 = time.time()
    for n in range(1, frames + 1): s.frame_set(n)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); p = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', p); p = p.reshape(-1, 3)
    np.savez_compressed(os.path.join(OUT, name + '.npz'), v=p, f=np.array(f, np.int32)); print('CLOTH', name, p.shape, 'reaches', p.min(0).round(2), p.max(0).round(2), '%.0fs' % (time.time() - t0), flush=True)

if not only or 'sheet' in only: fall('sheet', .74, 1.90, 1.34, 2.34)
if not only or 'throw' in only: fall('throw', .765, 1.925, 1.18, .62, -.62, stiff=2.2, seed=8, mass=.6)
