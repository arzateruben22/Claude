#!/usr/bin/env python3
"""OC Chad: which triangles of the TRELLIS source can be seen from outside with backface culling on.

The V2 export is a stack of nested thin shells (an outer wall, its inner twin 2-3 mm under it, then a skin-coloured
shell under the clothes). A face is kept if any of N rays cast from just above it, over the hemisphere round its own
normal, escapes without a hit. Needs Blender's mathutils (the `bpy` wheel). The input is only read.

  python3 chad_visible.py <source.glb> <out.npy> [rays=32] [--part=<object>]   -> a bool per triangle (file order), True = visible

Use 128 rays for the mesh that ships: with 32, curls and collar crevices that only a narrow cone of directions can see
are dropped and leave pinholes.
"""
import sys, json, struct, time
import numpy as np
import bpy  # noqa: F401  (the wheel bundles mathutils)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = [a for a in sys.argv[1:] if not a.startswith('--')]; part = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--part=')), None)
src, out = args[0], args[1]; K = int(args[2]) if len(args) > 2 else 32
if part:
    # (--part=<top-level object>: a file of several objects and materials, e.g. the P5 Chad's Chad_Body; the mask is in the
    # order chad_rig.read_scene gives that object's triangles, primitive after primitive)
    import os
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import chad_rig
    ps = [p for p in chad_rig.read_scene(src)['parts'] if p['top'] == part]; off = np.cumsum([0] + [len(p['P']) for p in ps])
    P = np.concatenate([p['P'] for p in ps]); I = np.concatenate([p['I'].astype(np.int64) + off[k] for k, p in enumerate(ps)])
else:
    b = open(src, 'rb').read(); o = 12; ch = []
    while o < len(b):
        cl, _ = struct.unpack('<II', b[o:o + 8]); ch.append(b[o + 8:o + 8 + cl]); o += 8 + cl
    j = json.loads(ch[0]); prim = j['meshes'][0]['primitives'][0]

    def acc(i, dt, n):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        return np.frombuffer(ch[1], dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    P = acc(prim['attributes']['POSITION'], np.float32, 3).astype(np.float64)
    ia = j['accessors'][prim['indices']]
    I = acc(prim['indices'], {5125: np.uint32, 5123: np.uint16}[ia['componentType']], 1).reshape(-1, 3).astype(np.int64)
size = P[:, 1].max() - P[:, 1].min()
A, B, C = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
n = np.cross(B - A, C - A); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
c = (A + B + C) / 3 + n * (0.0005 / 1.88 * size)
tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(int(x) for x in t) for t in I], all_triangles=True)
# K directions over the hemisphere (cosine-weighted Fibonacci), expressed in each face's own frame
k = np.arange(K) + 0.5; r = np.sqrt(k / K); th = np.pi * (1 + 5 ** 0.5) * k
H = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(np.maximum(0, 1 - r * r))], 1); H[:, 2] = np.maximum(H[:, 2], 0.08); H /= np.linalg.norm(H, axis=1, keepdims=True)
t1 = np.cross(n, np.where(np.abs(n[:, [1]]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])); t1 /= np.linalg.norm(t1, axis=1, keepdims=True) + 1e-20; t2 = np.cross(n, t1)
vis = np.zeros(len(I), bool); esc = np.zeros(len(I), np.int16); t0 = time.time(); far = size * 3
for f in range(len(I)):
    o_ = Vector(c[f]); cnt = 0
    for h in H:
        d = t1[f] * h[0] + t2[f] * h[1] + n[f] * h[2]
        if tree.ray_cast(o_, Vector(d), far)[0] is None: cnt += 1
    esc[f] = cnt
vis = esc > 0
np.save(out, vis); np.save(out.replace('.npy', '_escapes.npy'), esc)
print(f'{len(I)} triangles, {int(vis.sum())} visible ({vis.mean() * 100:.1f} %), {K} rays each, {time.time() - t0:.0f} s; seen by 1-2 rays only: {int(((esc > 0) & (esc < 3)).sum())}')
