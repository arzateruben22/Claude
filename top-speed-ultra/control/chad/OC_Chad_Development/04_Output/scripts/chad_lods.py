"""OC Chad: static (unrigged) LOD meshes with re-baked textures.  STATUS: UNFINISHED (parked 2026-11-30).

    python3 chad_lods.py -- --src <OC_Chad_Base_V2.glb> --out <dir> [--basecolor <image>] [--only L0,L1,L2]
                            [--work <scratch dir>] [--fast]

STATUS (what was actually run; see ../lods/README.md for the numbers):
  WORKS   load + frame transform (s = 1.882837406286188, bbox matches the frame rule).
  WORKS   weld + visibility cull (128 hemisphere rays per face, any escape keeps it): 293,378 -> 78,947 visible
          triangles in ~31-39 s on 4 cores; tiny floating parts dropped -> 78,593.
  WORKS   close_cracks (boundary-vertex weld + small hole fill), region-weighted collapse decimation to an exact
          triangle count (L1 28,000 and L2 8,000 reached), L2 hair cap (radial height-field shell replacing the
          hair, which collapse decimation cannot reduce below ~12k).
  WORKS   xatlas charting, Cycles selected-to-active bakes (emission base colour / metal-rough, AO, tangent normal),
          sentinel miss count + nearest fill, direct GLB writer (WebP, EXT_texture_webp, one material 'chad').
          These ran end to end in earlier --fast test runs, but on UV layouts that were later found broken.
  BROKEN  UV packing. Blender pack_islands left the UVs mostly empty (coverage 0.006 on L1); the current xatlas
          UV-mesh repack cannot fit the ~1,800 (L2) / ~6,000 (L1) charts into one atlas with an 8 px margin, so
          unwrap() raises AssertionError at "xatlas packed into N atlases". The last change (padding = half the
          margin) was never run. Next step: far fewer charts (remaining cracks split charts; hair fragments).
  NOT RUN L0 at full settings, any full-sample bake, the README numbers per LOD, chad_lod_previews.py.
No finished LOD file exists. Do not treat output of this script as verified.

Writes <out>/chad_L0.glb, chad_L1.glb, chad_L2.glb and <out>/lod_stats.json.
The source GLB is only read. --basecolor swaps in a corrected base-colour image (same UV layout as the source's)
before baking. --fast lowers bake samples (for testing only).

Frame: raw glTF POSITION is scaled uniformly by s = 1.88 / (ymax - ymin) and lifted so min y = 0 (no x/z shift);
exported with an identity node, +Y up, facing +Z.

Pipeline: weld (1e-6 raw units) -> visibility cull (removes the source's hidden inner shells and all the old
floating debris; the pocket-square part is entirely hidden, the visible pocket square is part of the jacket shell)
-> drop floating parts under 0.5 cm2 -> close cracks -> L0: visible surface as is (within 60-100k); L1/L2: crack
weld (2.5 / 4 mm) + vertex-group-weighted collapse decimation ignoring old UVs (L2 also replaces the hair by a
radial shell) -> xatlas charts, head/hand charts scaled 1.75x, xatlas repack -> Cycles bakes from the culled
full-res source -> GLB.
"""
import bpy, bmesh, sys, os, json, time, struct, argparse, hashlib
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

LODS = {
    #       tris    bc    nrm   orm   cage extrusion / max ray (m)
    'L0': dict(tris=80000, keep_max=100000, bc=4096, nrm=2048, orm=1024, cage=0.003, ray=0.008),
    'L1': dict(tris=28000, weld=0.0025, bc=2048, nrm=2048, orm=1024, cage=0.005, ray=0.0125),
    'L2': dict(tris=8000, hair_cap=True, weld=0.004, bc=1024, nrm=None, orm=512, cage=0.008, ray=0.02),
}
WEIGHTS = {'A': 0.25, 'B': 0.6, 'C': 1.0}  # decimate vertex-group weights (lower = kept denser): head/hands/pocket, shoes/jacket front, rest
CRACK_WELD = 0.0015                       # metres; boundary-vertex weld that closes hairline cracks
UV_HEADHAND_SCALE = 1.75                  # linear texel-density multiplier for head/hand charts
UV_MARGIN_PX = 10                         # target gap between charts at the base-colour size (xatlas pads each chart by half; >= 8 required, verified)
SENTINEL = (1.0, 0.0, 1.0)                # pre-fill colour: pixels still equal to it after a bake were not hit


def log(*a):
    print('[chad_lods]', *a, flush=True)


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--src', required=True)
    p.add_argument('--out', required=True)
    p.add_argument('--basecolor')
    p.add_argument('--only', default='L0,L1,L2')
    p.add_argument('--work', default=os.path.join(os.environ.get('TMPDIR', '/tmp'), 'chad_lods_work'))
    p.add_argument('--fast', action='store_true')
    return p.parse_args(argv)


# ---------------------------------------------------------------- source
def load_source(src, basecolor):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    obj = [o for o in bpy.data.objects if o.type == 'MESH']
    assert len(obj) == 1, obj
    obj = obj[0]
    mw = obj.matrix_world.copy()
    for o in list(bpy.data.objects):
        if o is not obj:
            bpy.data.objects.remove(o)
    assert all(abs(mw[i][j] - (i == j)) < 1e-9 for i in range(4) for j in range(4)), mw
    me = obj.data
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    # Blender (x, y, z) = glTF (x, -z, y): the glTF Y range is Blender's Z range (float64 of the float32 data)
    zmin, zmax = float(co[:, 2].astype(np.float64).min()), float(co[:, 2].astype(np.float64).max())
    s = 1.88 / (zmax - zmin)
    co64 = co.astype(np.float64) * s; co64[:, 2] -= zmin * s
    me.vertices.foreach_set('co', co64.astype(np.float32).ravel()); me.update()
    obj.name = 'SRC'
    mat = me.materials[0]
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    bc_node = bsdf.inputs['Base Color'].links[0].from_node
    mr_node = next(n for n in nodes if n.type == 'TEX_IMAGE' and n is not bc_node)
    if basecolor:
        img = bpy.data.images.load(os.path.abspath(basecolor)); img.colorspace_settings.name = 'sRGB'
        if tuple(img.size) != tuple(bc_node.image.size):
            log('WARNING: --basecolor size', tuple(img.size), '!= source', tuple(bc_node.image.size), '(UVs are 0..1, so it still maps)')
        bc_node.image = img
        log('base colour replaced by', basecolor)
    mr_node.image.colorspace_settings.name = 'Non-Color'
    log(f'source: {len(me.vertices)} verts, {len(me.polygons)} faces, s = {s!r}')
    return obj, s, bc_node.image, mr_node.image


_CULL = {}


def _hemisphere(n, min_elev_deg=8.0):
    """n directions (z-up local frame) spread over the hemisphere, elevation >= min_elev (Fibonacci spiral)."""
    i = np.arange(n) + 0.5
    zmin = np.sin(np.radians(min_elev_deg))
    z = 1.0 - (1.0 - zmin) * i / n
    r = np.sqrt(1 - z * z); ph = i * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(ph), r * np.sin(ph), z], 1)


def _cull_chunk(rng_):
    bvh = _CULL['bvh']; cen = _CULL['cen']; nrm = _CULL['nrm']; dirs = _CULL['dirs']; off = _CULL['off']
    out = np.zeros(rng_[1] - rng_[0], np.int16)
    for k, f in enumerate(range(*rng_)):
        n = nrm[f]
        a = np.array([1.0, 0, 0]) if abs(n[0]) < 0.9 else np.array([0, 1.0, 0])
        u = np.cross(n, a); u /= np.linalg.norm(u); v = np.cross(n, u)
        D = dirs[:, 0:1] * u + dirs[:, 1:2] * v + dirs[:, 2:3] * n
        o = Vector(cen[f] + n * off)
        esc = 0
        for d in D:
            if bvh.ray_cast(o, Vector(d))[0] is None:
                esc += 1
                if esc >= 1:
                    break
        out[k] = esc
    return out


def visibility_cull(bm, nrays=32, offset=0.0005):
    """True for faces whose FRONT side can see outside (any of nrays hemisphere rays escapes). Single-sided rule:
    faces only visible from behind are dropped. Uses the original winding (no normal recalculation)."""
    import multiprocessing as mp
    bm.faces.ensure_lookup_table()
    cen = np.array([f.calc_center_median()[:] for f in bm.faces])
    nrm = np.array([f.normal[:] for f in bm.faces])
    ok = np.linalg.norm(nrm, axis=1) > 0.5
    nrm[~ok] = (0, 0, 1)
    _CULL.update(bvh=BVHTree.FromBMesh(bm), cen=cen, nrm=nrm, dirs=_hemisphere(nrays), off=offset)
    nf = len(cen); step = 4000
    chunks = [(i, min(i + step, nf)) for i in range(0, nf, step)]
    with mp.get_context('fork').Pool(os.cpu_count() or 4) as pool:
        res = pool.map(_cull_chunk, chunks)
    esc = np.concatenate(res)
    keep = (esc > 0) & ok
    _CULL.clear()
    return keep, esc


def close_cracks(bm, dist, min_part_cm2, hole_sides=12):
    """Weld open-boundary vertices within dist (twice), fill holes up to hole_sides edges, drop floating parts
    smaller than min_part_cm2. Returns (holes filled, triangles dropped)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    for _ in range(2):
        bv = list({v for ed in bm.edges if len(ed.link_faces) == 1 for v in ed.verts})
        bmesh.ops.remove_doubles(bm, verts=bv, dist=dist)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    filled = bmesh.ops.holes_fill(bm, edges=bm.edges, sides=hole_sides)['faces']
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.ensure_lookup_table(); bm.verts.index_update(); bm.faces.ensure_lookup_table()
    nv = len(bm.verts)
    e = np.array([(ed.verts[0].index, ed.verts[1].index) for ed in bm.edges])
    nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)), directed=False)
    fl = np.array([lab[f.verts[0].index] for f in bm.faces]); fa = np.array([f.calc_area() for f in bm.faces])
    small = (np.bincount(fl, weights=fa, minlength=nc) < min_part_cm2 * 1e-4)[fl]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if small[f.index]], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    return len(filled), int(small.sum())


def build_clean(src, s, nrays=128, min_part_cm2=0.5):
    """Weld, then keep only faces whose front can be seen from outside (visibility cull), then drop tiny floating
    parts. Returns (bake source with original UVs, clean mesh without UVs, info). The source is a stack of nested
    shells (outer suit wall, inward-facing walls, a skin shell under the clothes); the cull keeps the outer surface
    and what is visible through openings (hem underside, cuffs). Winding is kept as authored: every kept face
    sees outside from its front side, so it already faces outward."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    bm = bmesh.new(); bm.from_mesh(src.data)
    nv0, nf0 = len(bm.verts), len(bm.faces)
    area0 = sum(f.calc_area() for f in bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6 * s)
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); bm.verts.index_update()
    nvw = len(bm.verts)
    e = np.array([(ed.verts[0].index, ed.verts[1].index) for ed in bm.edges])
    ncomp0 = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nvw, nvw)), directed=False)[0]
    t = time.time()
    keep, _ = visibility_cull(bm, nrays=nrays)
    tc = time.time() - t
    nvis = int(keep.sum())
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); bm.verts.index_update(); bm.faces.index_update()
    nv = len(bm.verts)
    e = np.array([(ed.verts[0].index, ed.verts[1].index) for ed in bm.edges])
    ncomp, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)), directed=False)
    fl = np.array([lab[f.verts[0].index] for f in bm.faces]); fa = np.array([f.calc_area() for f in bm.faces])
    parea = np.bincount(fl, weights=fa, minlength=ncomp)
    small = parea < min_part_cm2 * 1e-4
    drop_f = small[fl]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if drop_f[f.index]], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    me_b = bpy.data.meshes.new('SRCB'); bm.to_mesh(me_b)   # bake source: culled surface, original UVs
    # Crack closing for the game mesh: the visible surface is a patchwork with hairline cracks (where the outer
    # wall met the culled inner walls). Weld open-boundary vertices within CRACK_WELD and fill small holes, then
    # drop tiny floating bits. Moves geometry by at most CRACK_WELD.
    nb0 = sum(1 for ed in bm.edges if len(ed.link_faces) == 1)
    filled, ndrop2 = close_cracks(bm, CRACK_WELD, 2 * min_part_cm2)
    nb = sum(1 for ed in bm.edges if len(ed.link_faces) == 1)
    area1 = sum(f.calc_area() for f in bm.faces)
    for l in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(l)
    for l in list(bm.loops.layers.color.values()):
        bm.loops.layers.color.remove(l)
    me_c = bpy.data.meshes.new('CLEAN'); bm.to_mesh(me_c); bm.free()
    for me in (me_b, me_c):
        if 'custom_normal' in me.attributes:
            me.attributes.remove(me.attributes['custom_normal'])
        me.shade_smooth()
    me_b.materials.append(src.data.materials[0])
    srcb = bpy.data.objects.new('SRCB', me_b); bpy.context.scene.collection.objects.link(srcb)
    clean = bpy.data.objects.new('CLEAN', me_c)  # not linked; only copied
    info = dict(verts_raw=nv0, tris_raw=nf0, area_raw_m2=round(area0, 3), verts_welded=nvw, parts_welded=int(ncomp0),
                cull_rays=nrays, cull_time_s=round(tc, 1), tris_visible=nvis, parts_after_cull=int(ncomp),
                parts_dropped=int(small.sum()), tris_dropped=int(drop_f.sum()), min_part_cm2=min_part_cm2,
                clean_verts=len(me_c.vertices), clean_tris=len(me_c.polygons), clean_area_m2=round(area1, 3),
                srcb_tris=len(me_b.polygons), srcb_open_edges=nb0, crack_weld_m=CRACK_WELD, holes_filled=filled,
                tris_dropped_after_weld=ndrop2, clean_open_edges=nb)
    log('clean:', info)
    return srcb, clean, info


def region_classes(co):
    """Per-vertex class: A = head, hands, pocket square; B = shoes + jacket front/lapels/buttons; C = rest.
    Blender coords in game metres: Z up, front = -Y, character's left = +X."""
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    head = z > 1.585
    hands = (np.abs(x) > 0.235) & (z < 0.955)
    pocket = (x > 0.10) & (x < 0.19) & (y < -0.03) & (z > 1.05) & (z < 1.12)
    shoes = z < 0.13
    front = (y < -0.03) & (z > 0.93) & (z < 1.62) & (np.abs(x) < 0.21)
    cls = np.full(len(co), 'C')
    cls[shoes | front] = 'B'
    cls[head | hands | pocket] = 'A'
    return cls


# ---------------------------------------------------------------- decimation
def ftris(me):
    return len(me.polygons)


def make_obj(name, me):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def apply_decimate(obj, ratio, group):
    m = obj.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = ratio
    m.use_collapse_triangulate = True
    if group:
        m.vertex_group = group
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    obj.modifiers.remove(m)
    return me


def decimate_to(obj, group, want_total):
    """Collapse-decimate only the vertices of `group` until the whole mesh has ~want_total triangles."""
    cur = ftris(obj.data)
    if want_total >= cur:
        return
    lo, hi = 0.0, 1.0
    r = want_total / cur
    best = None
    for it in range(8):
        me = apply_decimate(obj, r, group)
        n = ftris(me)
        if best is None or abs(n - want_total) < abs(ftris(best) - want_total):
            if best is not None: bpy.data.meshes.remove(best)
            best = me
        else:
            bpy.data.meshes.remove(me)
        if abs(n - want_total) <= max(50, 0.005 * want_total):
            break
        if n > want_total: hi = r
        else: lo = r
        r = (lo + hi) / 2 if it > 0 else r * want_total / max(n, 1)
        r = min(max(r, 1e-4), 1.0)
        if not (lo < r < hi): r = (lo + hi) / 2
    old = obj.data; obj.data = best; bpy.data.meshes.remove(old)


def hair_mask(srcb, bc_img):
    """Per face of SRCB: True for hair. Hair = dark base colour above the jaw,
    minus the sunglasses (front lenses and the temple arms)."""
    me = srcb.data; nf = len(me.polygons)
    W, H = bc_img.size
    px = np.empty(W * H * 4, np.float32); bc_img.pixels.foreach_get(px); px = px.reshape(H, W, 4)
    uv = np.empty(nf * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(nf, 3, 2).mean(1)
    ix = np.clip((uv[:, 0] % 1) * W, 0, W - 1).astype(int); iy = np.clip((uv[:, 1] % 1) * H, 0, H - 1).astype(int)
    lum = px[iy, ix, :3] @ np.array([0.2126, 0.7152, 0.0722])
    del px
    co, tri = obj_arrays(srcb); cen = co[tri].mean(1)
    fn = np.empty(nf * 3, np.float32); me.polygons.foreach_get('normal', fn); fn = fn.reshape(-1, 3)
    z = cen[:, 2]
    lenses = (fn[:, 1] < -0.3) & (z > 1.705) & (z < 1.795) & (cen[:, 1] < -0.06)
    arms = (z > 1.728) & (z < 1.772) & (cen[:, 1] < 0.03) & (np.abs(cen[:, 0]) > 0.055)
    return (lum < 0.17) & (z > 1.66) & ~lenses & ~arms


def hair_cap(srcb, clean, hair, subdiv=6, close_rings=2, grow_rings=2):
    """Replace the hair (a noisy tangle of open curl fragments that collapse decimation cannot reduce) by a
    radial height-field shell: icosphere rays shot at the head centre, kept where the first front-facing hit is
    hair (closed and grown by a few rings on the sphere), vertices placed at the hit. Returns a new mesh with the
    original hair faces removed and the shell added. Used for L2 only."""
    co, tri = obj_arrays(srcb); cen = co[tri].mean(1)
    hc = Vector((0.0, float(cen[hair, 1].mean()), 1.75))
    from scipy.spatial import cKDTree
    cco, ctri = obj_arrays(clean)
    _, nn = cKDTree(cen).query(cco[ctri].mean(1))
    hair_clean = hair[nn]
    bvh = BVHTree.FromPolygons([Vector(v) for v in co], tri.tolist())
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    bm.verts.ensure_lookup_table()
    nv = len(bm.verts)
    hit = np.zeros(nv, bool); ishair = np.zeros(nv, bool); pos = np.zeros((nv, 3))
    for v in bm.verts:
        d = v.co.normalized(); loc, n, fi, dist = bvh.ray_cast(hc + d * 0.5, -d)
        if loc is not None and n.dot(d) > 0:
            hit[v.index] = True; ishair[v.index] = hair[fi]; pos[v.index] = loc
    nb = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
    def grow(m):
        out = m.copy()
        for i in np.nonzero(m)[0]:
            out[nb[i]] = True
        return out
    def shrink(m):
        return ~grow(~m)
    keep = ishair.copy()
    for _ in range(close_rings): keep = grow(keep)
    for _ in range(close_rings): keep = shrink(keep)
    for _ in range(grow_rings): keep = grow(keep)
    # vertices without a usable hit: average of placed neighbours, repeated
    placed = hit & keep
    for _ in range(20):
        todo = keep & ~placed
        if not todo.any(): break
        for i in np.nonzero(todo)[0]:
            js = [j for j in nb[i] if placed[j]]
            if js: pos[i] = pos[js].mean(0); placed[i] = True
    keep &= placed
    for v in bm.verts:
        v.co = pos[v.index]
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context='VERTS')
    capme = bpy.data.meshes.new('cap'); bm.to_mesh(capme); ncap = len(bm.faces); bm.free()
    bm = bmesh.new(); bm.from_mesh(clean.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if hair_clean[f.index]], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.from_mesh(capme); bpy.data.meshes.remove(capme)
    me = bpy.data.meshes.new('CLEAN_CAP'); bm.to_mesh(me); bm.free(); me.shade_smooth()
    info = dict(hair_faces_removed=int(hair_clean.sum()), cap_tris=ncap, cap_centre=[round(x, 4) for x in hc])
    log('hair cap:', info)
    return me, info


def decimate_lod(base_me, name, target, keep_max, weld=0.0):
    me = base_me.copy(); me.name = name
    if weld > 0:
        bm = bmesh.new(); bm.from_mesh(me)
        nb0 = sum(1 for ed in bm.edges if len(ed.link_faces) == 1)
        f, d = close_cracks(bm, weld, 1.0)
        nb1 = sum(1 for ed in bm.edges if len(ed.link_faces) == 1)
        bm.to_mesh(me); bm.free()
        log(f'  {name}: crack weld {weld*1000:.1f} mm: open edges {nb0} -> {nb1}, holes filled {f}, tris dropped {d}')
    obj = make_obj(name, me)
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    if len(me.polygons) <= keep_max:
        # the visible surface already fits this LOD's budget: keep it as is (light cleanup only)
        log(name, f'clean mesh ({len(me.polygons)} tris) is within budget; no decimation')
        return obj, region_classes(co)
    cls = region_classes(co)
    # Blender collapse with a vertex group: weight scales how freely a vertex may collapse (0 = locked).
    vg = obj.vertex_groups.new(name='w')
    for c, w in WEIGHTS.items():
        vg.add([int(i) for i in np.nonzero(cls == c)[0]], w, 'REPLACE')
    decimate_to(obj, 'w', target)
    log(f'  {name}: {ftris(obj.data)} tris')
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    close_cracks(bm, 1e-5, 1.0, hole_sides=4)   # only drops decimation leftovers smaller than 1 cm2
    bm.to_mesh(obj.data); bm.free()
    obj.data.shade_smooth()
    for g in list(obj.vertex_groups):
        obj.vertex_groups.remove(g)
    co = np.empty(len(obj.data.vertices) * 3); obj.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    return obj, region_classes(co)


# ---------------------------------------------------------------- UVs
def unwrap(obj, cls, bc_size):
    import xatlas
    me = obj.data
    nf = len(me.polygons)
    tri = np.empty(nf * 3, np.int64); me.polygons.foreach_get('vertices', tri); tri = tri.reshape(-1, 3)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    t = time.time()
    atlas = xatlas.Atlas(); atlas.add_mesh(co, tri.astype(np.uint32))
    copt = xatlas.ChartOptions(); copt.max_iterations = 2; copt.max_cost = 8.0; copt.normal_deviation_weight = 1.0
    popt = xatlas.PackOptions(); popt.padding = 2; popt.resolution = 1024
    atlas.generate(copt, popt)
    vmap, ind, uv = atlas[0]
    assert len(ind) == nf and np.all(vmap[ind] == tri), 'xatlas changed face order'
    # charts = connected components of faces through xatlas output vertices
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nv = len(vmap)
    rows = np.repeat(np.arange(nf), 3); g = coo_matrix((np.ones(nf * 3), (rows, ind.ravel() + nf)), shape=(nf + nv, nf + nv))
    _, lab = connected_components(g, directed=False)
    flab = lab[:nf]; _, flab = np.unique(flab, return_inverse=True)
    nch = flab.max() + 1
    uv = uv.astype(np.float64).copy()
    # scale head/hand charts (majority of class-A corners) about their own centres
    fa = (cls[tri] == 'A').mean(1)
    chA = np.bincount(flab, weights=fa, minlength=nch) / np.bincount(flab, minlength=nch) > 0.5
    vch = np.zeros(nv, np.int64); vch[ind.ravel()] = np.repeat(flab, 3)
    for c in np.nonzero(chA)[0]:
        vs = np.unique(ind[flab == c])
        cen = uv[vs].mean(0); uv[vs] = cen + (uv[vs] - cen) * UV_HEADHAND_SCALE
    # pack the (scaled) charts with xatlas as a UV mesh: keeps relative chart scale, rotates, pads in texels
    e1, e2 = uv[ind[:, 1]] - uv[ind[:, 0]], uv[ind[:, 2]] - uv[ind[:, 0]]
    a_uv = float(0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum())
    fill = 0.74
    while True:
        pa = xatlas.Atlas()
        pa.add_uv_mesh(uv.astype(np.float32), ind.astype(np.uint32))
        po = xatlas.PackOptions(); po.resolution = bc_size; po.padding = (UV_MARGIN_PX + 1) // 2
        po.texels_per_unit = float(np.sqrt(fill * bc_size * bc_size / a_uv))
        po.bilinear = True; po.rotate_charts = True; po.bruteForce = False
        pa.generate(xatlas.ChartOptions(), po)
        if pa.atlas_count == 1 and pa.width <= bc_size and pa.height <= bc_size:
            break
        log(f'  xatlas ({nch} charts): fill {fill:.2f} -> {pa.atlas_count} atlases {pa.width}x{pa.height}; retry smaller')
        fill -= 0.04
        assert fill > 0.2
    pvm, pind, puv = pa[0]
    assert len(pind) == nf
    # map packed UV-mesh vertices back to our corners (face order is kept)
    out = puv[pind].astype(np.float64) * (np.array([pa.width, pa.height]) / bc_size)   # into the bc_size square
    # sanity: the packed corner must come from the same UV vertex
    assert np.all(pvm[pind] == ind)
    if me.uv_layers:
        for l in list(me.uv_layers): me.uv_layers.remove(l)
    ul = me.uv_layers.new(name='UVMap')
    ls = np.empty(nf, np.int64); me.polygons.foreach_get('loop_start', ls)
    assert np.all(ls == np.arange(nf) * 3)
    ul.data.foreach_set('uv', out.astype(np.float32).ravel())
    out = out.astype(np.float32)
    log(f'  xatlas pack: {pa.width}x{pa.height}, utilization {pa.utilization:.3f}')
    lo_, hi_ = out.min(), out.max()
    if lo_ < 0 or hi_ > 1:   # packer overshoot: fit back into 0..1 (uniform), the margin check below verifies
        log('  uv range', lo_, hi_, '-> refit')
        mn = out.reshape(-1, 2).min(0); out = (out - mn) / float((out.reshape(-1, 2).max(0) - mn).max()) * 0.999
        ul.data.foreach_set('uv', out.astype(np.float32).ravel())
        out = out.astype(np.float32)
    dt = time.time() - t
    # texel density per class (sqrt(uv area / 3d area)), normalised by class C
    p = co[tri]
    a3 = 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    e1, e2 = out[:, 1] - out[:, 0], out[:, 2] - out[:, 0]
    a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
    fA = fa > 0.5
    den = lambda m: np.sqrt(a2[m].sum() / a3[m].sum()) if m.any() else 0.0
    rest = ~fA
    info = dict(charts=int(nch), charts_headhand=int(chA.sum()), uv_time_s=round(dt, 1),
                texel_density_headhand_vs_rest=round(float(den(fA) / den(rest)), 2),
                texels_per_m_rest=round(float(den(rest) * bc_size), 1),
                uv_coverage=round(float(a2.sum()), 3),
                uv_in_0_1=bool(out.min() >= 0 and out.max() <= 1))
    log(obj.name, 'uv', info)
    return out, info


def uv_check(uvs, size, margin_px):
    """Rasterise each island dilated by margin/2; any pixel claimed by two islands -> gap < margin. Also counts islands."""
    from PIL import Image, ImageDraw
    from scipy import ndimage
    nf = len(uvs)
    # islands in UV space: faces sharing a UV corner (quantised)
    q = np.round(uvs.reshape(-1, 2) * (1 << 20)).astype(np.int64)
    key = q[:, 0] * (1 << 22) + q[:, 1]
    _, cid = np.unique(key, return_inverse=True)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nc = cid.max() + 1
    rows = np.repeat(np.arange(nf), 3)
    g = coo_matrix((np.ones(nf * 3), (rows, cid + nf)), shape=(nf + nc, nf + nc))
    _, lab = connected_components(g, directed=False)
    flab = np.unique(lab[:nf], return_inverse=True)[1]
    nis = int(flab.max() + 1)
    r = margin_px / 2.0
    cnt = np.zeros((size, size), np.uint8)
    disk = np.hypot(*np.mgrid[-4:5, -4:5]) <= r
    px = uvs * size
    order = np.argsort(flab)
    bounds = np.searchsorted(flab[order], np.arange(nis + 1))
    for i in range(nis):
        fs = order[bounds[i]:bounds[i + 1]]
        P = px[fs]
        x0, y0 = np.floor(P.reshape(-1, 2).min(0)).astype(int) - 6
        x1, y1 = np.ceil(P.reshape(-1, 2).max(0)).astype(int) + 6
        w, h = x1 - x0, y1 - y0
        im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
        for t in P:
            d.polygon([(float(a - x0), float(b - y0)) for a, b in t], fill=1, outline=1)
        m = ndimage.binary_dilation(np.array(im, bool), structure=disk)
        xa, ya = max(x0, 0), max(y0, 0); xb, yb = min(x1, size), min(y1, size)
        cnt[ya:yb, xa:xb] += m[ya - y0:yb - y0, xa - x0:xb - x0]
    viol = int((cnt > 1).sum())
    return nis, viol


# ---------------------------------------------------------------- baking
def emission_material(name, img, colorspace):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Linear'
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.0
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tex.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def bake_pass(lod, srcb, kind, size, colorspace, samples, cage, ray, margin):
    sc = bpy.context.scene
    img = bpy.data.images.new(f'{lod.name}_{kind}', size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.generated_color = (*SENTINEL, 1.0)
    mat = lod.data.materials[0]
    nt = mat.node_tree
    for n in nt.nodes: n.select = False
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; tn.select = True; nt.nodes.active = tn
    sc.cycles.samples = samples
    b = sc.render.bake
    b.use_selected_to_active = True; b.cage_extrusion = cage; b.max_ray_distance = ray
    b.margin = margin; b.margin_type = 'EXTEND'; b.target = 'IMAGE_TEXTURES'; b.use_clear = False
    for o in sc.objects: o.select_set(o in (lod, srcb))
    bpy.context.view_layer.objects.active = lod
    t = time.time()
    if kind == 'normal':
        b.normal_space = 'TANGENT'; b.normal_r, b.normal_g, b.normal_b = 'POS_X', 'POS_Y', 'POS_Z'
        bpy.ops.object.bake(type='NORMAL')
    elif kind == 'ao':
        bpy.ops.object.bake(type='AO')
    else:
        bpy.ops.object.bake(type='EMIT')
    dt = time.time() - t
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)[::-1, :, :3]  # top row first
    nt.nodes.remove(tn); bpy.data.images.remove(img)
    log(f'  bake {lod.name} {kind} {size}px {samples} spp: {dt:.1f}s')
    return a, dt


def coverage_mask(uvs, size):
    from PIL import Image, ImageDraw
    im = Image.new('L', (size, size), 0); d = ImageDraw.Draw(im)
    P = uvs * size
    for t in P:
        d.polygon([(float(x), float(size - y)) for x, y in t], fill=1, outline=1)
    return np.array(im, bool)


def finish_image(a, uvs, name):
    """Count misses inside the UV islands and fill every unbaked pixel from the nearest baked one."""
    from scipy import ndimage
    size = a.shape[0]
    un = np.all(np.abs(a - np.array(SENTINEL, np.float32)) < 1.5 / 255, axis=2)
    cov = coverage_mask(uvs, size)
    cov_in = ndimage.binary_erosion(cov, iterations=1)  # strictly inside islands
    miss = int((un & cov_in).sum()); inside = int(cov_in.sum())
    if un.any():
        _, (iy, ix) = ndimage.distance_transform_edt(un, return_indices=True)
        a = a[iy, ix]
    return a, dict(miss_px=miss, miss_pct=round(100.0 * miss / max(inside, 1), 4))


def to_u8(a):
    return np.clip(np.round(a * 255.0), 0, 255).astype(np.uint8)


def bake_lod(lod, srcb, cfg, uvs, bc_img, mr_img, fast, work):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.threads_mode = 'AUTO'
    sc.cycles.use_denoising = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new('W')
    sc.world.light_settings.distance = 0.12   # AO distance, metres
    # the low-poly must not occlude the source in the AO pass
    for attr in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
        setattr(lod, attr, False)
    srcmat = srcb.data.materials[0]
    m_bc = bpy.data.materials.get('bake_bc') or emission_material('bake_bc', bc_img, 'sRGB')
    m_mr = bpy.data.materials.get('bake_mr') or emission_material('bake_mr', mr_img, 'Non-Color')
    res, info = {}, {}
    sp = (lambda n: 1) if fast else (lambda n: n)
    bm_bc = max(8, cfg['bc'] // 128);
    srcb.data.materials[0] = m_bc
    a, dt = bake_pass(lod, srcb, 'basecolor', cfg['bc'], 'sRGB', sp(4), cfg['cage'], cfg['ray'], bm_bc)
    res['basecolor'], info['basecolor'] = finish_image(a, uvs, 'basecolor'); info['basecolor'].update(size=cfg['bc'], spp=sp(4), time_s=round(dt, 1), margin_px=bm_bc)
    srcb.data.materials[0] = m_mr
    a, dt = bake_pass(lod, srcb, 'metalrough', cfg['orm'], 'Non-Color', sp(4), cfg['cage'], cfg['ray'], max(8, cfg['orm'] // 128))
    mr, info['metalrough'] = finish_image(a, uvs, 'mr'); info['metalrough'].update(size=cfg['orm'], spp=sp(4), time_s=round(dt, 1))
    srcb.data.materials[0] = srcmat
    a, dt = bake_pass(lod, srcb, 'ao', cfg['orm'], 'Non-Color', 8 if fast else 64, cfg['cage'], cfg['ray'], max(8, cfg['orm'] // 128))
    ao, info['ao'] = finish_image(a, uvs, 'ao'); info['ao'].update(size=cfg['orm'], spp=8 if fast else 64, time_s=round(dt, 1), ao_distance_m=0.12)
    res['orm'] = np.dstack([ao[:, :, 0], mr[:, :, 1], mr[:, :, 2]])
    if cfg['nrm']:
        a, dt = bake_pass(lod, srcb, 'normal', cfg['nrm'], 'Non-Color', sp(4), cfg['cage'], cfg['ray'], max(8, cfg['nrm'] // 128))
        res['normal'], info['normal'] = finish_image(a, uvs, 'normal'); info['normal'].update(size=cfg['nrm'], spp=sp(4), time_s=round(dt, 1))
    for attr in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
        setattr(lod, attr, True)
    return res, info


# ---------------------------------------------------------------- GLB writer
def webp_bytes(a, quality, lossless=False):
    from PIL import Image
    import io
    buf = io.BytesIO()
    Image.fromarray(to_u8(a), 'RGB').save(buf, 'WEBP', quality=quality, lossless=lossless, method=6)
    return buf.getvalue()


def mesh_arrays(obj):
    me = obj.data
    nf = len(me.polygons)
    tri = np.empty(nf * 3, np.int64); me.polygons.foreach_get('vertices', tri)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cn = np.empty(nf * 9, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    uv = np.empty(nf * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    # unique (vertex, normal, uv) corners
    key = np.hstack([tri[:, None].astype(np.float64), np.round(cn * 1e5), np.round(uv.astype(np.float64) * 1e7)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    P = co[tri[first]]
    pos = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32)        # Blender Z-up -> glTF Y-up
    N = cn[first]; nrm = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    ln = np.linalg.norm(nrm, axis=1, keepdims=True)
    bad = (ln[:, 0] < 1e-8) | ~np.isfinite(ln[:, 0])
    if bad.any():   # corners of zero-area faces: fall back to the vertex normal
        vn = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', vn); vn = vn.reshape(-1, 3)
        V = vn[tri[first][bad]]; nrm[bad] = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); ln = np.linalg.norm(nrm, axis=1, keepdims=True)
        log('  normals: fixed', int(bad.sum()), 'zero-length corner normals')
    nrm = (nrm / np.maximum(ln, 1e-12)).astype(np.float32)
    U = uv[first]; tex = np.stack([U[:, 0], 1.0 - U[:, 1]], 1).astype(np.float32)
    idx = inv.astype(np.uint32)
    return pos, nrm, tex, idx


def write_glb(path, name, pos, nrm, tex, idx, images):
    """images: list of (role, webp bytes). Roles: basecolor, normal, orm."""
    bin_ = bytearray(); views = []; accs = []

    def add_view(data, target=None):
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); bin_.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1

    def add_acc(arr, ctype, typ, target, minmax=False):
        vi = add_view(arr.tobytes(), target)
        a = {'bufferView': vi, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if minmax:
            a['min'] = [float(x) for x in arr.min(0)]; a['max'] = [float(x) for x in arr.max(0)]
        accs.append(a); return len(accs) - 1

    a_pos = add_acc(pos, 5126, 'VEC3', 34962, True)
    a_nrm = add_acc(nrm, 5126, 'VEC3', 34962)
    a_uv = add_acc(tex, 5126, 'VEC2', 34962)
    if len(pos) < 65536:
        a_idx = add_acc(idx.astype(np.uint16), 5123, 'SCALAR', 34963)
    else:
        a_idx = add_acc(idx.astype(np.uint32), 5125, 'SCALAR', 34963)
    imgs, texs, ti = [], [], {}
    for role, data in images:
        vi = add_view(data)
        imgs.append({'name': f'{name}_{role}', 'bufferView': vi, 'mimeType': 'image/webp'})
        texs.append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(imgs) - 1}}})
        ti[role] = len(texs) - 1
    mat = {'name': 'chad', 'pbrMetallicRoughness': {
        'baseColorTexture': {'index': ti['basecolor']}, 'metallicRoughnessTexture': {'index': ti['orm']},
        'metallicFactor': 1.0, 'roughnessFactor': 1.0},
        'occlusionTexture': {'index': ti['orm']}, 'doubleSided': False, 'alphaMode': 'OPAQUE'}
    if 'normal' in ti:
        mat['normalTexture'] = {'index': ti['normal']}
    while len(bin_) % 4: bin_.append(0)
    gl = {'asset': {'version': '2.0', 'generator': 'OC chad_lods.py'},
          'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
          'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
          'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': a_pos, 'NORMAL': a_nrm, 'TEXCOORD_0': a_uv},
                                                   'indices': a_idx, 'material': 0, 'mode': 4}]}],
          'materials': [mat], 'textures': texs, 'images': imgs,
          'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    js = json.dumps(gl, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
    return total


# ---------------------------------------------------------------- metrics
def surface_samples(co, tri, n, rng):
    p = co[tri]
    a = 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    f = rng.choice(len(tri), n, p=a / a.sum())
    r1, r2 = rng.random(n), rng.random(n)
    s = np.sqrt(r1)
    return p[f, 0] * (1 - s)[:, None] + p[f, 1] * (s * (1 - r2))[:, None] + p[f, 2] * (s * r2)[:, None]


def obj_arrays(obj):
    me = obj.data
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    tri = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('vertices', tri)
    return co, tri.reshape(-1, 3)


def surface_distance(a_co, a_tri, b_co, b_tri, n=100000, seed=1):
    bvh = BVHTree.FromPolygons([Vector(v) for v in b_co], b_tri.tolist())
    pts = surface_samples(a_co, a_tri, n, np.random.default_rng(seed))
    d = np.array([bvh.find_nearest(Vector(p))[3] for p in pts]) * 1000.0
    return dict(mean_mm=round(float(d.mean()), 3), p95_mm=round(float(np.percentile(d, 95)), 3), max_mm=round(float(d.max()), 2))


# ---------------------------------------------------------------- main
def main():
    A = parse()
    T0 = time.time()
    os.makedirs(A.out, exist_ok=True); os.makedirs(A.work, exist_ok=True)
    only = [x.strip() for x in A.only.split(',') if x.strip()]
    src, s, bc_img, mr_img = load_source(A.src, A.basecolor)
    sco, stri = obj_arrays(src)
    sbb = (sco.min(0), sco.max(0))
    srcb, clean, cinfo = build_clean(src, s)
    vco, vtri = obj_arrays(srcb)   # visible source surface: reference for the distance metrics
    bpy.data.objects.remove(src)   # bake from the welded, visibility-culled copy (same UVs and textures)
    stats_path = os.path.join(A.out, 'lod_stats.json')
    stats = json.load(open(stats_path)) if os.path.exists(stats_path) else {}
    stats['source'] = dict(file=os.path.basename(A.src), sha256=hashlib.sha256(open(A.src, 'rb').read()).hexdigest(),
                           scale=s, tris=int(len(stri)), bbox_gltf_min=[float(sbb[0][0]), float(sbb[0][2]), float(-sbb[1][1])],
                           bbox_gltf_max=[float(sbb[1][0]), float(sbb[1][2]), float(-sbb[0][1])],
                           basecolor_override=os.path.abspath(A.basecolor) if A.basecolor else None, **cinfo)
    cap_me = cap_info = None
    for L in only:
        cfg = LODS[L]; t0 = time.time(); name = f'chad_{L}'
        log('====', name, cfg)
        base, hinfo = clean.data, None
        if cfg.get('hair_cap'):
            if cap_me is None:
                cap_me, cap_info = hair_cap(srcb, clean, hair_mask(srcb, bc_img))
            base, hinfo = cap_me, cap_info
        lod, cls = decimate_lod(base, name, cfg['tris'], cfg.get('keep_max', 0), cfg.get('weld', 0.0))
        td = time.time() - t0
        uvs, uinfo = unwrap(lod, cls, cfg['bc'])
        nis, viol = uv_check(uvs, cfg['bc'], 8)
        uinfo.update(islands=nis, margin8_violation_px=viol)
        log(name, 'islands', nis, 'pixels with gap < 8 px:', viol)
        mat = bpy.data.materials.new('chad'); mat.use_nodes = True
        lod.data.materials.clear(); lod.data.materials.append(mat)
        tb = time.time()
        res, binfo = bake_lod(lod, srcb, cfg, uvs, bc_img, mr_img, A.fast, A.work)
        tb = time.time() - tb
        images = [('basecolor', webp_bytes(res['basecolor'], 90))]
        if 'normal' in res:
            images.append(('normal', webp_bytes(res['normal'], 95)))
        images.append(('orm', webp_bytes(res['orm'], 90)))
        for role, arr in res.items():   # PNG copies for inspection (scratch only)
            from PIL import Image
            Image.fromarray(to_u8(arr)).save(os.path.join(A.work, f'{name}_{role}.png'))
        pos, nrm, tex, idx = mesh_arrays(lod)
        path = os.path.join(A.out, f'{name}.glb')
        nbytes = write_glb(path, name, pos, nrm, tex, idx, images)
        lco, ltri = obj_arrays(lod)
        d_ls = surface_distance(lco, ltri, vco, vtri)
        d_sl = surface_distance(vco, vtri, lco, ltri)
        st = dict(tris=int(len(idx) // 3), verts_glb=int(len(pos)), verts_mesh=len(lod.data.vertices),
                  bytes=nbytes, image_bytes={r: len(b) for r, b in images},
                  bbox_min=[float(x) for x in pos.min(0)], bbox_max=[float(x) for x in pos.max(0)],
                  lod_to_source=d_ls, source_to_lod=d_sl, uv=uinfo, bake=binfo,
                  hair_cap=hinfo, cage_extrusion_m=cfg['cage'], max_ray_m=cfg['ray'],
                  time_decimate_s=round(td, 1), time_bake_s=round(tb, 1), time_total_s=round(time.time() - t0, 1),
                  fast=A.fast)
        stats[L] = st
        log(name, json.dumps({k: st[k] for k in ('tris', 'verts_glb', 'bytes', 'lod_to_source', 'source_to_lod', 'time_total_s')}))
        bpy.data.objects.remove(lod)
        json.dump(stats, open(stats_path, 'w'), indent=1)
    stats['last_run_s'] = round(time.time() - T0, 1)
    json.dump(stats, open(stats_path, 'w'), indent=1)
    log('done in', round(time.time() - T0, 1), 's')


if __name__ == '__main__':
    main()
