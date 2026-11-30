#!/usr/bin/env python3
"""OC Chad: skeleton fit, skin weights and skinned-GLB writer for a TRELLIS single-surface mesh.

Pure numpy / scipy / Pillow (no Blender), so the rest pose rules are exact and nothing is re-encoded.
Design and review: ../05_Rig_Skinning_Runtime.md. The inputs are only read.

  # 1. fit the skeleton and build the bind field from the full-resolution source (once; cached in --work)
  python3 chad_visible.py ../../01_Source_GLB/OC_Chad_Base_V2.glb <scratch dir>/v2_visible.npy 128      # (128 rays: 32 leave pinholes in the hair)
  python3 chad_rig.py field --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible <scratch dir>/v2_visible.npy --work <scratch dir>
  # 1b. the visible surface as its own mesh (game frame, the source's UVs and images): what the tiers are made from
  python3 chad_rig.py cull --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible <scratch dir>/v2_visible.npy --out <scratch dir>/chad_visible.glb
  # 2. skin any mesh of the same character (the source itself, or a LOD in the game frame) with that field
  python3 chad_rig.py skin --mesh <in.glb> --frame raw|game --work <scratch dir> --out <skinned.glb> [--name chad_L1]
          [--attach head=<static.glb>]   a rigid mesh parented to a bone (the sunglasses on the head bone)
          [--max-texture 2048] [--max-texture-other 1024]   re-encode larger images as WebP at that size (the base
                                         colour, and the rest); default: bytes untouched
          [--vertex-colour]              no texture or UVs: a colour per vertex from the base colour (the HD and Low tiers)
  # 3. a fit proxy for the separate sunglasses (boxes over the baked eyewear; proves the head-bone attachment)
  python3 chad_rig.py sunglasses --work <scratch dir> --out <sunglasses.glb>

Frames. raw: the TRELLIS export (Y up, faces +Z, 1 unit tall, centred). game: the people builder's frame
(src/onfoot/people/body.ts): metres, Y up, faces +Z, +X is the person's LEFT, origin on the ground between the
feet. raw -> game is a uniform scale to 1.88 m and a lift so min y = 0 (no x or z shift).

The skeleton is the people builder's 26 bones, same names, same parents, and the same REST RULE: every joint
node has a translation only (identity rotation, unit scale), so a bone's local axes are the body's axes in the
rest pose and the builder's clips (rotations about +x left, +y up, +z forward) drive it unchanged.
"""
import argparse, io, json, os, struct, sys, time
import numpy as np

H_GAME = 1.88
BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head',
         'clavL', 'armL', 'foreL', 'handL', 'fingL', 'thumbL',
         'clavR', 'armR', 'foreR', 'handR', 'fingR', 'thumbR',
         'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 9, 3, 12, 13, 14, 15, 15, 1, 18, 19, 20, 1, 22, 23, 24]
B = {n: i for i, n in enumerate(BONES)}
VOX = 0.006            # voxel size of the bind field (m): the arm/torso gap is 38 mm, the leg gap 32 mm at the knee line


# ------------------------------------------------------------------------------------------------ GLB in / out
def read_glb(path):
    b = open(path, 'rb').read()
    magic, _ver, ln = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67, 'not a GLB'
    o, chunks = 12, []
    while o < ln:
        cl, _ct = struct.unpack('<II', b[o:o + 8]); chunks.append(b[o + 8:o + 8 + cl]); o += 8 + cl
    j = json.loads(chunks[0]); bin_ = chunks[1] if len(chunks) > 1 else b''

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        dt = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0)
        if st and st != np.dtype(dt).itemsize * n:
            raw = np.frombuffer(bin_, np.uint8, st * a['count'], off).reshape(a['count'], st)[:, :np.dtype(dt).itemsize * n]
            arr = np.frombuffer(raw.tobytes(), dt).reshape(-1, n)
        else:
            arr = np.frombuffer(bin_, dt, a['count'] * n, off).reshape(-1, n)
        if a.get('normalized'):
            arr = arr.astype(np.float32) / {np.uint8: 255, np.uint16: 65535, np.int8: 127, np.int16: 32767}[dt]
        return arr[:, 0] if n == 1 else arr

    def image(i):
        im = j['images'][i]; bv = j['bufferViews'][im['bufferView']]
        return bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']], im.get('mimeType', 'image/png')

    meshes = [n for n in j.get('nodes', []) if 'mesh' in n]
    assert len(meshes) >= 1, 'no mesh node'
    prims = [p for n in meshes for p in j['meshes'][n['mesh']]['primitives']]
    assert len(prims) == 1, f'expected one primitive, found {len(prims)} (merge the mesh first)'
    p = prims[0]; at = p['attributes']
    return {
        'json': j, 'P': acc(at['POSITION']).astype(np.float64), 'N': acc(at['NORMAL']).astype(np.float32) if 'NORMAL' in at else None,
        'UV': acc(at['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in at else None, 'I': acc(p['indices']).astype(np.uint32).reshape(-1, 3),
        'images': [image(i) for i in range(len(j.get('images', [])))], 'material': j['materials'][p['material']] if 'material' in p else None,
        'node_matrix_identity': all(k not in n for n in j.get('nodes', []) for k in ('matrix', 'rotation', 'scale', 'translation')),
    }


def _node_matrix(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n: M = M @ np.diag(list(n['scale']) + [1.0])
    if 'rotation' in n:
        x, y, z, w = n['rotation']
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        Rm = np.eye(4); Rm[:3, :3] = R; M = Rm @ M
    if 'translation' in n: T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
    return M


def read_scene(path):
    """every primitive of every mesh node of a GLB, in world space (node transforms applied), as a list of parts:
    {node, top (the scene-level ancestor's name), material (its json), P, N, UV, COL, I}. For files with several objects and
    materials (the P5 Chad: a body of seven materials, curls, sunglasses, ear studs); read_glb is the one-primitive case."""
    b = open(path, 'rb').read(); o, chunks = 12, []
    while o < len(b):
        cl, _ct = struct.unpack('<II', b[o:o + 8]); chunks.append(b[o + 8:o + 8 + cl]); o += 8 + cl
    j = json.loads(chunks[0]); bin_ = chunks[1]

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        dt = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; size = np.dtype(dt).itemsize * n
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0) or size
        raw = np.frombuffer(bin_, np.uint8, st * (a['count'] - 1) + size, off)
        arr = np.frombuffer(np.lib.stride_tricks.as_strided(raw, (a['count'], size), (st, 1)).tobytes(), dt).reshape(-1, n)
        if a.get('normalized'): arr = arr.astype(np.float32) / {np.uint8: 255, np.uint16: 65535, np.int8: 127, np.int16: 32767}[dt]
        return arr[:, 0] if n == 1 else arr
    images = []
    for im in j.get('images', []):
        bv = j['bufferViews'][im['bufferView']]; images.append((bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']], im.get('mimeType', 'image/png')))
    parts = []

    def walk(i, M, top):
        n = j['nodes'][i]; M = M @ _node_matrix(n); top = top or n.get('name', f'node{i}')
        if 'mesh' in n:
            Nm = np.linalg.inv(M[:3, :3]).T
            for pr in j['meshes'][n['mesh']]['primitives']:
                at = pr['attributes']; P = acc(at['POSITION']).astype(np.float64) @ M[:3, :3].T + M[:3, 3]
                N = None
                if 'NORMAL' in at: N = acc(at['NORMAL']).astype(np.float64) @ Nm.T; N = (N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-20)).astype(np.float32)
                I = acc(pr['indices']).astype(np.uint32).reshape(-1, 3) if 'indices' in pr else np.arange(len(P), dtype=np.uint32).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0: I = I[:, ::-1]
                parts.append({'node': n.get('name', f'node{i}'), 'top': top, 'material': j['materials'][pr['material']] if 'material' in pr else None, 'P': P, 'N': N,
                              'UV': acc(at['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in at else None, 'COL': acc(at['COLOR_0']).astype(np.float32)[:, :3] if 'COLOR_0' in at else None, 'I': I})
        for c in n.get('children', []): walk(c, M, top)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4), None)
    return {'json': j, 'parts': parts, 'images': images}


def to_game(P_raw):
    s = H_GAME / (P_raw[:, 1].max() - P_raw[:, 1].min())
    P = P_raw * s; P[:, 1] -= P[:, 1].min()
    return P, s


class GlbWriter:
    def __init__(self): self.j = {'asset': {'version': '2.0', 'generator': 'OC Chad chad_rig.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [{}]}; self.bin = bytearray()

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        self.bin += data; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, arr, ctype, typ, target=None, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        a = {'bufferView': self.view(arr.tobytes(), target), 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if normalized: a['normalized'] = True
        if minmax: a['min'] = arr.min(0).astype(float).tolist(); a['max'] = arr.max(0).astype(float).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1

    def node(self, **kw): self.j['nodes'].append(kw); return len(self.j['nodes']) - 1

    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'][0]['byteLength'] = len(self.bin)
        js = json.dumps(self.j, separators=(',', ':')).encode()
        while len(js) % 4: js += b' '
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942)); f.write(self.bin)


def copy_material(w, src, max_texture=0, max_other=0):
    """carry the source material and its images over byte for byte (no re-encode), or, with max_texture, re-encode
    as WebP the images whose longest edge is over it (max_other: the cap for every image but the base colour, which
    carries the detail; default the same); returns the material index"""
    sj = src['json']
    if src['material'] is None: return None
    for key in ('images', 'textures', 'samplers', 'materials'): w.j.setdefault(key, [])
    img0, tex0, smp0 = len(w.j['images']), len(w.j['textures']), len(w.j['samplers']); cap_base = max_texture
    base_img = -1
    bt = (src['material'] or {}).get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if bt:
        t = sj['textures'][bt['index']]; base_img = t.get('source', next((e['source'] for e in t.get('extensions', {}).values() if isinstance(e, dict) and 'source' in e), -1))
    for k, (data, mime) in enumerate(src['images']):
        max_texture = cap_base if k == base_img or not max_other else max_other
        if max_texture:
            from PIL import Image
            im = Image.open(io.BytesIO(data))
            if max(im.size) > max_texture:
                k = max_texture / max(im.size); im = im.convert('RGB').resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
                buf = io.BytesIO(); im.save(buf, 'WEBP', quality=90, method=6); data, mime = buf.getvalue(), 'image/webp'
        w.j['images'].append({'bufferView': w.view(data), 'mimeType': mime})
    for s in sj.get('samplers', []): w.j['samplers'].append(dict(s))
    for t in sj.get('textures', []):
        t2 = json.loads(json.dumps(t))
        if 'source' in t2: t2['source'] += img0
        if 'sampler' in t2: t2['sampler'] += smp0
        for e in t2.get('extensions', {}).values():
            if isinstance(e, dict) and 'source' in e: e['source'] += img0
        w.j['textures'].append(t2)
    m = json.loads(json.dumps(src['material']))

    def bump(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if isinstance(v, dict) and 'index' in v and k.endswith('Texture'): v['index'] += tex0
                else: bump(v)
    bump(m); w.j['materials'].append(m)
    used = set(sj.get('extensionsUsed', []))
    if used: w.j['extensionsUsed'] = sorted(set(w.j.get('extensionsUsed', [])) | used)
    req = set(sj.get('extensionsRequired', []))
    if req: w.j['extensionsRequired'] = sorted(set(w.j.get('extensionsRequired', [])) | req)
    if not w.j['samplers']: del w.j['samplers']
    return len(w.j['materials']) - 1


# ------------------------------------------------------------------------------------------------ texture classes
def vertex_classes(src, visible=None):
    """per vertex: 0 cloth, 1 skin, 2 dark gloss (hair, eyewear, shoes), 255 unknown; and its roughness.
    Sampled at the centroids of the VISIBLE triangles only (chad_visible.py): the TRELLIS export is a stack of nested
    shells whose hidden walls carry skin-coloured fill, and a vertex on a UV seam samples the atlas padding."""
    from PIL import Image
    UV = src['UV']; I = src['I']; mat = src['material'] or {}; pbr = mat.get('pbrMetallicRoughness', {}); tex = src['json'].get('textures', [])

    def load(ref):
        if not ref: return None
        t = tex[ref['index']]; s = t.get('source', next((e['source'] for e in t.get('extensions', {}).values() if isinstance(e, dict) and 'source' in e), None))
        return np.asarray(Image.open(io.BytesIO(src['images'][s][0])).convert('RGB')).astype(np.float32) / 255
    A = load(pbr.get('baseColorTexture')); M = load(pbr.get('metallicRoughnessTexture'))
    n = len(UV)
    if A is None: return np.full(n, 255, np.uint8), np.ones(n, np.float32)
    F = I if visible is None else I[visible]
    uvc = UV[F].mean(1)

    def samp(T):
        hh, ww = T.shape[:2]
        return T[np.clip((uvc[:, 1] * hh).astype(int), 0, hh - 1), np.clip((uvc[:, 0] * ww).astype(int), 0, ww - 1)]
    Cf = samp(A); Rf = samp(M)[:, 1] if M is not None else np.ones(len(F), np.float32)
    C = np.zeros((n, 3)); rough = np.zeros(n); cnt = np.zeros(n)
    for k in range(3): np.add.at(C, F[:, k], Cf); np.add.at(rough, F[:, k], Rf); np.add.at(cnt, F[:, k], 1)
    seen = cnt > 0; C[seen] /= cnt[seen, None]; rough[seen] /= cnt[seen]; rough[~seen] = 1
    L = C.mean(1)
    skin = (L > 0.3) & (L < 0.62) & (C[:, 0] - C[:, 2] > 0.12) & (C[:, 0] - C[:, 1] > 0.07) & (C[:, 0] > 0.4)
    gloss = (L < 0.3) & (rough < 0.45)
    cls = np.zeros(n, np.uint8); cls[skin] = 1; cls[gloss & ~skin] = 2; cls[~seen] = 255
    return cls, rough.astype(np.float32)


def vertex_colours(src):
    """a colour per vertex from the mesh's own base colour (sampled at triangle centroids, averaged over the
    triangles round each welded vertex), LINEAR as glTF's COLOR_0 wants, and the mean roughness. For the tiers whose
    triangle budget the source's fragmented atlas cannot survive (HD, Low): a simplifier that may not cross a UV seam
    stalls on it, and one that may tears the texture."""
    from PIL import Image
    UV, I, P = src['UV'], src['I'], src['P']; mat = src['material'] or {}; pbr = mat.get('pbrMetallicRoughness', {}); tex = src['json'].get('textures', [])

    def load(ref):
        t = tex[ref['index']]; s_ = t.get('source', next((e['source'] for e in t.get('extensions', {}).values() if isinstance(e, dict) and 'source' in e), None))
        return np.asarray(Image.open(io.BytesIO(src['images'][s_][0])).convert('RGB')).astype(np.float32) / 255
    A = load(pbr['baseColorTexture']); M = load(pbr['metallicRoughnessTexture']) if pbr.get('metallicRoughnessTexture') else None
    uvc = UV[I].mean(1)
    samp = lambda T: T[np.clip((uvc[:, 1] * T.shape[0]).astype(int), 0, T.shape[0] - 1), np.clip((uvc[:, 0] * T.shape[1]).astype(int), 0, T.shape[1] - 1)]
    Cf = samp(A); Cf = np.where(Cf <= 0.04045, Cf / 12.92, ((Cf + 0.055) / 1.055) ** 2.4)            # sRGB -> linear
    key = np.round(P / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); nu = len(first)
    C = np.zeros((nu, 3)); cnt = np.zeros(nu)
    for k in range(3): np.add.at(C, inv[I[:, k]], Cf); np.add.at(cnt, inv[I[:, k]], 1)
    C /= np.maximum(cnt, 1)[:, None]
    rough = float(samp(M)[:, 1].mean()) if M is not None else 0.8
    return C.astype(np.float32), inv, first, rough


# ------------------------------------------------------------------------------------------------ skeleton fit
def _intervals(xs, gap=0.012):
    xs = np.sort(xs); out = []; a = prev = xs[0]
    for x in xs[1:]:
        if x - prev > gap: out.append((a, prev)); a = x
        prev = x
    out.append((a, prev)); return out


def fit_skeleton(P, cls):
    """Joints (game frame, metres) measured on the mesh. Left side measured on both sides and averaged (the mesh
    mirrors to ~1.5 mm), then mirrored. Returns joints[26,3], the leaf bones' tails and the landmarks it used."""
    ax = np.abs(P[:, 0]); y = P[:, 1]; z = P[:, 2]
    sl = lambda yy, t=0.006: np.abs(y - yy) < t
    L = {}
    # armpit: the highest slice whose outermost x-interval (the arm) is separate from the torso
    armpit = 0
    for yy in np.arange(1.0, 1.45, 0.005):
        iv = _intervals(ax[sl(yy, 0.004)])
        if len(iv) >= 2 and iv[-1][0] > 0.16: armpit = yy
    # crotch: the highest slice with a gap at the centre
    crotch = 0
    for yy in np.arange(0.5, 1.0, 0.005):
        m = sl(yy, 0.004) & (ax < 0.25)
        if m.sum() > 20 and ax[m].min() > 0.006: crotch = yy
    L['armpit_y'], L['crotch_y'] = round(float(armpit), 3), round(float(crotch), 3)

    def arm_c(yy):      # centre of the arm's section (outermost interval)
        m = sl(yy); iv = _intervals(ax[m]); a, b_ = iv[-1]; mm = m & (ax >= a - 1e-6)
        return np.array([(a + b_) / 2, yy, (z[mm].min() + z[mm].max()) / 2])

    def leg_c(yy):
        m = sl(yy) & (ax < 0.26) & (ax > 0.004)
        return np.array([(ax[m].min() + ax[m].max()) / 2, yy, (z[m].min() + z[m].max()) / 2])
    # the hand: skin below the cuff
    hand = (cls == 1) & (ax > 0.24) & (y < 1.05) & (y > 0.6)
    # (the skin runs ~2 cm up inside the cuff: the wrist crease is that far below where it disappears)
    wrist_y = float(np.percentile(y[hand], 99.0)) - 0.02; tip_y = float(np.percentile(y[hand], 0.3))
    cuff = (ax > 0.24) & sl(wrist_y + 0.012, 0.01)
    wrist = np.array([(ax[cuff].min() + ax[cuff].max()) / 2, wrist_y, (z[cuff].min() + z[cuff].max()) / 2])
    L['wrist_y'], L['fingertip_y'] = round(wrist_y, 3), round(tip_y, 3)
    # the shoulder: the jacket's outer shoulder point, and the top surface above the joint
    out_x = float(np.percentile(ax[sl(armpit + 0.18, 0.02)], 99.5))
    sh_x = out_x - 0.065
    top = float(y[(np.abs(ax - sh_x) < 0.008) & (y > armpit) & (y < 1.62)].max())
    up = arm_c(armpit - 0.02)
    sh = np.array([sh_x, top - 0.05, up[2]])
    el_y = sh[1] - 0.54 * (sh[1] - wrist[1])           # upper arm : forearm = 0.54 : 0.46 (0.323 H : 0.274 H)
    el = arm_c(el_y)
    L.update(shoulder_out_x=round(out_x, 3), shoulder_top_y=round(top, 3))
    # the legs
    ankle_y = 0.053 * H_GAME; hip_y = wrist_y + 0.02    # the hip joint sits level with the wrist of a hanging arm
    an = leg_c(ankle_y + 0.05); an[1] = ankle_y
    hip = np.array([0.049 * H_GAME, hip_y, leg_c(crotch - 0.05)[2]])
    kn = leg_c(ankle_y + 0.5 * (hip_y - ankle_y))
    foot = (y < 0.07) & (ax > 0.05)
    toe_tip_z = float(np.percentile(z[foot], 99.0)); heel_z = float(np.percentile(z[foot], 0.5))
    ball = np.array([an[0] + 0.005, 0.035, an[2] + 0.42 * (toe_tip_z - heel_z)])
    L.update(heel_z=round(heel_z, 3), toe_tip_z=round(toe_tip_z, 3))
    # the trunk, neck and head
    front = lambda yy: float(z[sl(yy, 0.005) & (ax < 0.02)].max())
    neck_front = min(front(yy) for yy in np.arange(1.56, 1.63, 0.01))
    chin_y = next((float(yy) for yy in np.arange(1.58, 1.75, 0.004) if front(yy) > neck_front + 0.04), 1.64)
    nk = sl(chin_y - 0.015, 0.01) & (ax < 0.05)          # the neck column's whole section (its back is under the collar and hair)
    neck_cz = float((z[nk].min() + z[nk].max()) / 2) if nk.sum() > 10 else -0.05
    L.update(chin_y=round(chin_y, 3), neck_centre_z=round(neck_cz, 3))
    hips = np.array([0, hip_y + 0.02, hip[2] - 0.005])
    neck = np.array([0, top + 0.03, min(neck_cz, sh[2] + 0.015)])
    head = np.array([0, chin_y + 0.062, neck_cz + 0.01])
    spine = hips + (neck - hips) * 0.265; chest = hips + (neck - hips) * 0.582
    spine[2] -= 0.008; chest[2] -= 0.006
    clav = np.array([0.024, sh[1] + 0.015, sh[2] + 0.05])
    # the hand's joints
    hs = hand & (P[:, 0] > 0)
    kn_y = wrist_y - 0.50 * (wrist_y - tip_y)
    m = hs & sl(kn_y, 0.01)
    fing = np.array([float(np.median(ax[m])), kn_y, float(z[m].min() + 0.42 * (z[m].max() - z[m].min()))])      # the four knuckles' middle (the thumb is in front)
    tipm = hs & (y < tip_y + 0.02)
    fing_tail = np.array([float(np.median(ax[tipm])), tip_y + 0.008, float(np.median(z[tipm]))])
    fz = hs & (y < wrist_y - 0.03)
    k = np.argsort(z[fz])[-40:]
    thumb_tail = np.array([float(np.mean(ax[fz][k])), float(np.mean(y[fz][k])), float(np.mean(z[fz][k])) - 0.006])
    thumb = wrist + np.array([-0.004, -0.035, 0.034])
    J = np.zeros((26, 3))
    for n, p in (('hips', hips), ('spine', spine), ('chest', chest), ('neck', neck), ('head', head)): J[B[n]] = p
    for n, p in (('clav', clav), ('arm', sh), ('fore', el), ('hand', wrist), ('fing', fing), ('thumb', thumb), ('thigh', hip), ('shin', kn), ('foot', an), ('toe', ball)):
        J[B[n + 'L']] = p; J[B[n + 'R']] = p * [-1, 1, 1]
    # the baked eyewear (dark gloss across the eyes): where separate sunglasses go on the head bone, and the eye point
    ew = (cls == 2) & (y > chin_y + 0.07) & (y < chin_y + 0.16) & (z > head[2] + 0.105) & (ax > 0.015) & (ax < 0.075)      # the lenses' fronts
    eyewear = {'centre_y': round(float((np.percentile(y[ew], 2) + np.percentile(y[ew], 98)) / 2), 4), 'front_z': round(float(np.percentile(z[ew], 99)), 4), 'half_width': round(float(np.percentile(ax[ew], 99)) + 0.008, 4),
               'lens_height': round(float(np.percentile(y[ew], 98) - np.percentile(y[ew], 2)), 4)} if ew.sum() > 50 else None
    L['eyewear'] = eyewear
    skull_top = float(np.percentile(y[(cls == 1) & (y > chin_y)], 99.5)) + 0.04
    tails = {'head': [0, skull_top, head[2] + 0.02], 'fingL': fing_tail.tolist(), 'thumbL': thumb_tail.tolist(), 'toeL': [ball[0], 0.03, toe_tip_z - 0.015]}
    for n in ('fing', 'thumb', 'toe'): tails[n + 'R'] = (np.array(tails[n + 'L']) * [-1, 1, 1]).tolist()
    return J, tails, L


def bone_sources(J, tails):
    """each bone's source segments for the geodesic regions: its own line, plus cross bars for the wide trunk bones
    (a jacket's side is 17 cm from the spine line but must not go to the arm)"""
    S = {}
    seg = lambda a, b_: (np.asarray(a, float), np.asarray(b_, float))
    j = lambda n: J[B[n]]
    hipW = 0.13
    S['hips'] = [seg(j('hips'), j('spine')), seg([-hipW, j('hips')[1], j('hips')[2]], [hipW, j('hips')[1], j('hips')[2]])]
    mid = (j('spine') + j('chest')) / 2
    S['spine'] = [seg(j('spine'), j('chest')), seg(mid + [-0.10, 0, 0.01], mid + [0.10, 0, 0.01])]
    shL = j('armL'); yoke = np.array([0.72 * shL[0], shL[1] - 0.015, shL[2] + 0.012]); rib = (j('chest') * 0.6 + j('neck') * 0.4)
    S['chest'] = [seg(j('chest'), j('neck')), seg(yoke * [-1, 1, 1], yoke), seg(rib + [-0.13, 0, 0.02], rib + [0.13, 0, 0.02])]
    S['neck'] = [seg(j('neck'), j('head'))]
    S['head'] = [seg(j('head'), tails['head'])]
    for sd, sg in (('L', 1), ('R', -1)):
        m = np.array([sg, 1, 1.0])
        S['clav' + sd] = [seg(j('clav' + sd) * 0.18 + j('arm' + sd) * 0.82, j('arm' + sd))]
        S['arm' + sd] = [seg(j('arm' + sd), j('fore' + sd))]
        S['fore' + sd] = [seg(j('fore' + sd), j('hand' + sd))]
        S['hand' + sd] = [seg(j('hand' + sd), j('fing' + sd))]
        S['fing' + sd] = [seg(j('fing' + sd), tails['fing' + sd])]
        S['thumb' + sd] = [seg(j('thumb' + sd), tails['thumb' + sd])]
        S['thigh' + sd] = [seg(j('thigh' + sd), j('shin' + sd))]
        S['shin' + sd] = [seg(j('shin' + sd), j('foot' + sd))]
        S['foot' + sd] = [seg(j('foot' + sd), j('toe' + sd)), seg(j('foot' + sd), j('foot' + sd) + np.array([0, -0.07, -0.045]) * m)]
        S['toe' + sd] = [seg(j('toe' + sd), tails['toe' + sd])]
    return S


# ------------------------------------------------------------------------------------------------ the bind field
def sigma_table(scale=1.0):
    """the builder's own falloffs (body.ts `sigma`), in metres at this height"""
    s = H_GAME / 1.75
    sg = np.full(26, 0.024 * s)
    for n in ('handL', 'handR', 'thumbL', 'thumbR'): sg[B[n]] = 0.010 * s
    for n in ('fingL', 'fingR'): sg[B[n]] = 0.0075 * s
    for n in ('footL', 'footR', 'toeL', 'toeR'): sg[B[n]] = 0.014 * s
    sg[B['head']] = sg[B['neck']] = 0.020 * s
    for n in ('armL', 'armR', 'clavL', 'clavR'): sg[B[n]] = 0.034 * s
    for n in ('thighL', 'thighR', 'hips', 'spine'): sg[B[n]] = 0.033 * s
    return sg * scale


def build_field(P, I, cls, rough, J, tails, work, landmarks, log=print):
    from scipy import ndimage as ndi
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    h = VOX
    lo = P.min(0) - 3 * h; n = np.ceil((P.max(0) + 3 * h - lo) / h).astype(int)
    occ = np.zeros(n, bool)
    A, Bv, C = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    for wa, wb, wc in [(1, 0, 0), (0, 1, 0), (0, 0, 1), (.5, .5, 0), (.5, 0, .5), (0, .5, .5), (1 / 3, 1 / 3, 1 / 3), (.66, .17, .17), (.17, .66, .17), (.17, .17, .66)]:
        q = ((A * wa + Bv * wb + C * wc - lo) / h).astype(int); occ[q[:, 0], q[:, 1], q[:, 2]] = True
    # the solid: what an outside flood cannot reach once the shell is one voxel thicker (the mesh has ~5,000 open
    # edges and a one-voxel shell leaks), eroded back so the real gaps keep their width; the shell itself always stays
    lab, _ = ndi.label(~ndi.binary_dilation(occ, iterations=1))
    solid = occ | ndi.binary_erosion(lab != lab[0, 0, 0], iterations=1)
    lab2, k2 = ndi.label(solid, structure=np.ones((3, 3, 3)))
    sizes = ndi.sum(solid, lab2, range(1, k2 + 1)); main = 1 + int(np.argmax(sizes))
    solid_main = lab2 == main
    log(f'grid {n.tolist()} at {h * 1000:.0f} mm: shell {int(occ.sum())}, solid {int(solid.sum())}, main part {int(solid_main.sum())}, other parts {k2 - 1}')
    idx = -np.ones(n, np.int32); nz = np.argwhere(solid_main); idx[tuple(nz.T)] = np.arange(len(nz), dtype=np.int32); N = len(nz)
    centres = lo + (nz + 0.5) * h
    # the travel graph: 26-neighbourhood between solid voxels
    rows, cols, wts = [], [], []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if (dx, dy, dz) <= (0, 0, 0): continue
                q = nz + (dx, dy, dz); ok = ((q >= 0) & (q < n)).all(1); t = np.full(len(nz), -1, np.int32)
                t[ok] = idx[tuple(q[ok].T)]; m = t >= 0
                rows.append(np.nonzero(m)[0]); cols.append(t[m]); wts.append(np.full(int(m.sum()), h * np.sqrt(dx * dx + dy * dy + dz * dz)))
    r = np.concatenate(rows); c = np.concatenate(cols); w = np.concatenate(wts)
    G = coo_matrix((np.concatenate([w, w]), (np.concatenate([r, c]), np.concatenate([c, r]))), shape=(N + 1, N + 1)).tocsr()
    from scipy.spatial import cKDTree
    tree = cKDTree(centres)

    def from_seeds(seed_idx, limit=np.inf):
        """geodesic distance through the solid from a set of voxels (a virtual node tied to them)"""
        seed_idx = np.unique(seed_idx)
        tie = coo_matrix((np.full(len(seed_idx) * 2, 1e-7), (np.concatenate([np.full(len(seed_idx), N), seed_idx]), np.concatenate([seed_idx, np.full(len(seed_idx), N)]))), shape=(N + 1, N + 1)).tocsr()
        d = dijkstra(G + tie, directed=False, indices=N, limit=limit)
        return d[:N]

    # ---- pass 1: each bone's region = the voxels nearest its source lines, through the solid
    S = bone_sources(J, tails)
    names = [b for b in BONES if b != 'root']
    D1 = np.full((len(names), N), np.inf, np.float32)
    t0 = time.time()
    for bi, b in enumerate(names):
        pts = []
        for a, e in S[b]:
            k = max(2, int(np.linalg.norm(e - a) / (h * 0.5)) + 1); pts.append(a + (e - a) * np.linspace(0, 1, k)[:, None])
        pts = np.concatenate(pts)
        dd, ii = tree.query(pts)                       # a source point outside the solid snaps to the nearest solid voxel
        off = float(np.median(dd))
        d = from_seeds(ii)
        D1[bi] = d
        if off > 2 * h: log(f'  note: {b} source line is {off * 1000:.0f} mm (median) from the solid; snapped')
    label = np.argmin(D1, 0).astype(np.int16)          # index into names
    log(f'pass 1 (regions) {time.time() - t0:.0f} s')
    # ---- the rules a fused clothed surface needs (per shell voxel, from the vertices' texture classes)
    vq = ((P - lo) / h).astype(int); vi = idx[tuple(vq.T)]; ok = (vi >= 0) & (cls < 3)      # visible vertices only
    cnt = np.zeros((N, 3)); np.add.at(cnt, (vi[ok], cls[ok]), 1)
    has = cnt.sum(1) > 0
    vcls = np.where(has, np.argmax(cnt, 1), -1)        # -1: an interior voxel (no vertices)
    rsum = np.zeros(N); np.add.at(rsum, vi[ok], rough[ok]); vrough = np.where(has, rsum / np.maximum(cnt.sum(1), 1), 1)
    NI = {b: i for i, b in enumerate(names)}
    chin_y = J[B['head']][1] - 0.062
    cy = centres[:, 1]; cz = centres[:, 2]
    cut = chin_y + 0.004 + 0.03 * np.clip((J[B['head']][2] - cz) / 0.09, 0, 1)      # the jaw plane: 3 cm higher at the nape
    above = cy > cut
    rule = {}
    # R1 the head is everything above the jaw plane (the chin sits below the head joint, so the nearest-line region
    #    would hand it to the neck)
    m = above & (cy > J[B['neck']][1]) & (np.abs(centres[:, 0]) < 0.2) & np.isin(label, [NI['neck'], NI['head'], NI['chest'], NI['clavL'], NI['clavR']])
    rule['R1 head above the jaw plane'] = int((m & (label != NI['head'])).sum()); label[m] = NI['head']
    # R2 hair below the plane (the nape) stays with the head; the collar and lapels never follow the neck
    m = ~above & (vcls == 2) & np.isin(label, [NI['neck'], NI['chest']]) & (cy > chin_y - 0.03)
    rule['R2 nape hair to the head'] = int(m.sum()); label[m] = NI['head']
    m = ~above & (vcls == 0) & np.isin(label, [NI['neck'], NI['head']])
    rule['R2 collar (cloth at the neck) to the chest'] = int(m.sum()); label[m] = NI['chest']
    for sd in 'LR':
        # R3 the trouser hem (matt cloth) is not the shoe (glossy)
        m = np.isin(label, [NI['foot' + sd], NI['toe' + sd]]) & has & (vrough > 0.6) & (vcls != 2) & (cy > 0.06)
        rule[f'R3 trouser hem {sd} to the shin'] = int(m.sum()); label[m] = NI['shin' + sd]
        # R4 the cuffs are the forearm's, not the hand's
        m = np.isin(label, [NI['hand' + sd], NI['fing' + sd], NI['thumb' + sd]]) & (vcls == 0)
        rule[f'R4 cuff {sd} to the forearm'] = int(m.sum()); label[m] = NI['fore' + sd]
    # R5 the jacket's front skirt below the hip joints goes with the thighs (it hangs from the hips region, so the
    #    nearest-line pass gives it to the hips and a seated thigh comes straight through it); the back skirt stays
    hipj = J[B['thighL']]
    for sd, sg in (('L', 1), ('R', -1)):
        m = np.isin(label, [NI['hips'], NI['spine']]) & (cy < hipj[1] + 0.015) & (cz > hipj[2] + 0.02) & (centres[:, 0] * sg > 0)
        rule[f'R5 front skirt {sd} to the thigh'] = int(m.sum()); label[m] = NI['thigh' + sd]
    log('rules: ' + '; '.join(f'{k}: {v}' for k, v in rule.items()))
    # ---- pass 2: distance from each bone's region (0 inside it), through the solid
    sg = sigma_table()
    D2 = np.full((len(names), N), np.inf, np.float32)
    t0 = time.time()
    for bi, b in enumerate(names):
        seeds = np.nonzero(label == bi)[0]
        if len(seeds) == 0: log(f'  note: {b} has no region'); continue
        D2[bi] = from_seeds(seeds, limit=3.2 * sg[B[b]] * 1.6)
    log(f'pass 2 (falloff distances) {time.time() - t0:.0f} s')
    np.savez_compressed(os.path.join(work, 'field.npz'), lo=lo, h=h, n=n, nz=nz.astype(np.int16), D2=D2, label=label, cut_chin=chin_y, head_z=J[B['head']][2], J=J, armpit_y=landmarks['armpit_y'],
                        eyes=np.array([0, landmarks['eyewear']['centre_y'], landmarks['eyewear']['front_z'] - 0.012]) if landmarks.get('eyewear') else np.array([0, chin_y + 0.125, J[B['head']][2] + 0.12]))
    return {'regions': {b: int((label == i).sum()) for i, b in enumerate(names)}, 'rules': rule, 'grid': n.tolist(), 'solid_voxels': int(N)}


def load_field(work):
    f = np.load(os.path.join(work, 'field.npz'))
    return {k: f[k] for k in f.files}


def skin_weights(P, I, F, cls=None, sigma_scale=1.0, smooth_iters=3, log=print):
    """weights for the vertices P (game frame) from the cached field: exp(-(D/sigma)^2) of each bone's region
    distance (the builder's falloff), smoothed over the mesh, the head rigid, top four, normalised"""
    from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix
    lo, h, n, nz, D2 = F['lo'], float(F['h']), F['n'], F['nz'].astype(np.int64), F['D2']
    names = [b for b in BONES if b != 'root']; N = len(nz)
    idx = -np.ones(n, np.int32); idx[tuple(nz.T)] = np.arange(N, dtype=np.int32)
    g = (P - lo) / h - 0.5; g0 = np.floor(g).astype(int); fr = g - g0
    nv = len(P); acc = np.zeros((len(names), nv), np.float32); wsum = np.zeros(nv, np.float32)
    Df = np.where(np.isfinite(D2), D2, 1e3).astype(np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                q = g0 + (dx, dy, dz); ok = ((q >= 0) & (q < n)).all(1); vi = np.full(nv, -1, np.int32); vi[ok] = idx[tuple(q[ok].T)]
                wt = (np.where(dx, fr[:, 0], 1 - fr[:, 0]) * np.where(dy, fr[:, 1], 1 - fr[:, 1]) * np.where(dz, fr[:, 2], 1 - fr[:, 2])).astype(np.float32)
                m = vi >= 0; wt = wt * m
                acc[:, m] += Df[:, vi[m]] * wt[m]; wsum += wt
    lost = wsum < 1e-4
    if lost.any():      # a vertex with no solid voxel round it (debris, or a LOD vertex off the surface): the nearest voxel
        centres = lo + (nz + 0.5) * h
        _, ii = cKDTree(centres).query(P[lost]); acc[:, lost] = Df[:, ii]; wsum[lost] = 1
    D = acc / wsum
    sg = sigma_table(sigma_scale)[[B[b] for b in names]][:, None]
    W = np.exp(-np.minimum((D / sg) ** 2, 40.0)).astype(np.float32); W[D > 3.0 * sg] = 0
    dead = W.sum(0) < 1e-6
    if dead.any(): W[:, dead] = np.exp(-((D[:, dead] - D[:, dead].min(0)) / sg) ** 2)
    W /= W.sum(0)
    # R6 the armhole: below the armpit the sleeve is the arm's alone and the jacket's side the trunk's alone (they only
    #    meet through the armpit, and a blend across it webs the side of the jacket out with a raised arm); the blend
    #    comes back over the 5 cm above the armpit, where the sleeve head really joins the shoulder
    lab = F['label']; armpit = float(F['armpit_y'])
    centres = lo + (nz + 0.5) * h
    _, near = cKDTree(centres).query(P)
    vlab = lab[near]
    sup = np.clip((armpit + 0.05 - P[:, 1]) / 0.05, 0, 1); sup = (sup * sup * (3 - 2 * sup)).astype(np.float32)
    trunk = [names.index(b) for b in ('hips', 'spine', 'chest')]
    for sd in 'LR':
        limb = [names.index(b + sd) for b in ('arm', 'fore', 'hand')]
        on_limb = np.isin(vlab, limb); on_trunk = np.isin(vlab, trunk)
        for bi in trunk: W[bi, on_limb] *= 1 - sup[on_limb]
        for bi in limb: W[bi, on_trunk] *= 1 - sup[on_trunk]
    W /= W.sum(0)
    # the head is rigid above the jaw plane
    chin_y, head_z = float(F['cut_chin']), float(F['head_z'])
    cut = chin_y + 0.004 + 0.03 * np.clip((head_z - P[:, 2]) / 0.09, 0, 1)
    rigid = (P[:, 1] > cut) & (np.abs(P[:, 0]) < 0.2)
    hi = names.index('head')
    # smooth over the welded mesh graph (a vertex and its UV-seam twins share one weight)
    key = np.round(P / 2e-5).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); nu = inv.max() + 1
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); a, b_ = inv[e[:, 0]], inv[e[:, 1]]
    Adj = coo_matrix((np.ones(len(a) * 2, np.float32), (np.concatenate([a, b_]), np.concatenate([b_, a]))), shape=(nu, nu)).tocsr(); Adj.data[:] = 1
    deg = np.asarray(Adj.sum(1)).ravel(); deg[deg == 0] = 1
    Wu = np.zeros((len(names), nu), np.float32); cntu = np.zeros(nu, np.float32)
    np.add.at(Wu.T, inv, W.T); np.add.at(cntu, inv, 1); Wu /= cntu
    rig_u = np.zeros(nu, bool); rig_u[inv[rigid]] = True
    for _ in range(smooth_iters):
        Wu[:, rig_u] = 0; Wu[hi, rig_u] = 1
        Wu = 0.5 * Wu + 0.5 * (Adj @ Wu.T).T / deg
    Wu[:, rig_u] = 0; Wu[hi, rig_u] = 1
    W = Wu[:, inv]
    # top four, normalised
    order = np.argsort(-W, axis=0)[:4]
    w4 = np.take_along_axis(W, order, 0); w4 /= w4.sum(0)
    j4 = np.array([B[b] for b in names], np.uint8)[order]
    w4[w4 < 1e-4] = 0; j4[w4 == 0] = 0; w4 /= w4.sum(0)
    return j4.T.copy(), w4.T.astype(np.float32).copy(), {'vertices': int(nv), 'off_field': int(lost.sum()), 'rigid_head': int(rigid.sum()), 'max_influences': int((w4 > 0).sum(0).max()), 'mean_influences': round(float((w4 > 0).sum(0).mean()), 2)}


# ------------------------------------------------------------------------------------------------ the skinned GLB
def write_skinned(path, name, P, N, UV, I, j4, w4, J, src, attach=(), eyes=None, max_texture=0, max_other=0, colours=None, roughness=0.8):
    w = GlbWriter()
    if colours is not None:       # vertex colours, no texture, no UVs
        w.j['materials'] = [{'name': 'chad_vertex_colour', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': round(float(roughness), 3)}}]; mat = 0; UV = None
    else: mat = copy_material(w, src, max_texture, max_other)
    # joints: translation only (the rest rule)
    joint_nodes = []
    for i, b in enumerate(BONES):
        t = J[i] - (J[PARENT[i]] if PARENT[i] >= 0 else 0)
        joint_nodes.append(w.node(name=b, translation=[float(x) for x in t]))
    for i, p in enumerate(PARENT):
        if p >= 0: w.j['nodes'][joint_nodes[p]].setdefault('children', []).append(joint_nodes[i])
    ibm = np.tile(np.eye(4, dtype=np.float32), (26, 1, 1)); ibm[:, 3, :3] = -J          # column-major: translation in the last column
    skin = {'name': 'chad', 'joints': joint_nodes, 'skeleton': joint_nodes[0], 'inverseBindMatrices': w.acc(ibm.reshape(26, 16), 5126, 'MAT4')}
    w.j['skins'] = [skin]
    at = {'POSITION': w.acc(P.astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
    if N is not None: at['NORMAL'] = w.acc(N.astype(np.float32), 5126, 'VEC3', 34962)
    if UV is not None: at['TEXCOORD_0'] = w.acc(UV.astype(np.float32), 5126, 'VEC2', 34962)
    if colours is not None: at['COLOR_0'] = w.acc(np.concatenate([np.clip(colours, 0, 1), np.ones((len(colours), 1), np.float32)], 1).astype(np.float32), 5126, 'VEC4', 34962)
    at['JOINTS_0'] = w.acc(j4.astype(np.uint8), 5121, 'VEC4', 34962)
    at['WEIGHTS_0'] = w.acc(w4.astype(np.float32), 5126, 'VEC4', 34962)
    prim = {'attributes': at, 'indices': w.acc(I.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4}
    if mat is not None: prim['material'] = mat
    w.j['meshes'].append({'name': name, 'primitives': [prim]})
    mesh_node = w.node(name=name, mesh=0, skin=0)
    oc = {'character': 'chad', 'rig': 'people-26', 'height': H_GAME, 'rest': 'translation-only joints; +x left, +y up, +z forward'}
    if eyes is not None: oc['eyes'] = [round(float(x), 4) for x in eyes]
    top = w.node(name='chad', children=[joint_nodes[0], mesh_node], extras={'oc': oc})
    w.j['scenes'][0]['nodes'] = [top]
    # rigid attachments: a static mesh in the game frame, parented to a bone (offset by the bone's rest position)
    for bone, apath in attach:
        a = read_glb(apath); am = copy_material(w, a)
        aa = {'POSITION': w.acc(a['P'].astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
        if a['N'] is not None: aa['NORMAL'] = w.acc(a['N'], 5126, 'VEC3', 34962)
        if a['UV'] is not None: aa['TEXCOORD_0'] = w.acc(a['UV'], 5126, 'VEC2', 34962)
        ap = {'attributes': aa, 'indices': w.acc(a['I'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4}
        if am is not None: ap['material'] = am
        nm = 'acc_' + os.path.splitext(os.path.basename(apath))[0]
        w.j['meshes'].append({'name': nm, 'primitives': [ap]})
        an = w.node(name=nm, mesh=len(w.j['meshes']) - 1, translation=[float(-x) for x in J[B[bone]]])
        w.j['nodes'][joint_nodes[B[bone]]].setdefault('children', []).append(an)
    w.save(path)


# ------------------------------------------------------------------------------------------------ the visible surface
def cmd_cull(a):
    """the source's visible triangles only (chad_visible.py's mask), in the game frame, with the source's own UVs and
    images untouched: the mesh every tier is made from (the hidden walls are 3/4 of the file)"""
    src = read_glb(a.src); vis = np.load(a.visible); I = src['I'][vis]
    P, _ = to_game(src['P'])
    used = np.unique(I); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    w = GlbWriter(); mat = copy_material(w, src)
    at = {'POSITION': w.acc(P[used].astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
    if src['N'] is not None: at['NORMAL'] = w.acc(src['N'][used], 5126, 'VEC3', 34962)
    if src['UV'] is not None: at['TEXCOORD_0'] = w.acc(src['UV'][used], 5126, 'VEC2', 34962)
    prim = {'attributes': at, 'indices': w.acc(remap[I].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4}
    if mat is not None: prim['material'] = mat
    w.j['meshes'].append({'name': 'chad_visible', 'primitives': [prim]})
    w.j['scenes'][0]['nodes'] = [w.node(name='chad_visible', mesh=0)]; w.save(a.out)
    A, Bv, C = P[src['I'][:, 0]], P[src['I'][:, 1]], P[src['I'][:, 2]]; area = np.linalg.norm(np.cross(Bv - A, C - A), axis=1) / 2
    print(json.dumps({'out': a.out, 'triangles': int(len(I)), 'of': int(len(src['I'])), 'vertices': int(len(used)), 'area_m2': round(float(area[vis].sum()), 2), 'of_area_m2': round(float(area.sum()), 2)}))


# ------------------------------------------------------------------------------------------------ sunglasses (a fit proxy)
def cmd_sunglasses(a):
    """A plain box-built pair of sunglasses fitted over the baked eyewear: a PROXY that proves the attachment path
    (a rigid mesh on the head bone) and records the fit box. The modelled acetate frames are a separate task."""
    sk = json.load(open(os.path.join(a.work, 'chad_skeleton.json'))); e = sk['landmarks']['eyewear']
    cy, fz, hw, lh = e['centre_y'], e['front_z'] + 0.004, min(e['half_width'], 0.080), e['lens_height']       # (the measured width takes in hair at the temples)
    V, Fc, Nn = [], [], []

    def box(c, half, yaw=0.0):
        c = np.asarray(c, float); cs, sn = np.cos(yaw), np.sin(yaw); Rm = np.array([[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]])
        for ax_, sgn in ((0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)):
            n = np.zeros(3); n[ax_] = sgn; u = np.zeros(3); u[(ax_ + 1) % 3] = 1; v = np.cross(n, u)
            base = len(V)
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                V.append(c + Rm @ ((n + su * u + sv * v) * half)); Nn.append(Rm @ n)
            Fc.extend([[base, base + 1, base + 2], [base, base + 2, base + 3]])
    lw = hw * 0.80
    for sg in (1, -1):
        box([sg * (0.010 + lw / 2), cy, fz - 0.004 - 0.010 * (lw / 2) / 0.03 * 0.3], [lw / 2, lh / 2, 0.003], yaw=sg * 0.14)       # lens and rim, wrapped a little
        box([sg * (hw + 0.002), cy + 0.008, fz - 0.012 - 0.055], [0.002, 0.004, 0.055])                                         # temple arm
    box([0, cy + 0.008, fz - 0.004], [0.011, 0.004, 0.003])                                                                      # bridge
    w = GlbWriter()
    w.j['materials'] = [{'name': 'sunglasses', 'pbrMetallicRoughness': {'baseColorFactor': [0.015, 0.015, 0.018, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.22}}]
    at = {'POSITION': w.acc(np.array(V, np.float32), 5126, 'VEC3', 34962, minmax=True), 'NORMAL': w.acc(np.array(Nn, np.float32), 5126, 'VEC3', 34962)}
    w.j['meshes'].append({'name': 'sunglasses', 'primitives': [{'attributes': at, 'indices': w.acc(np.array(Fc, np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4, 'material': 0}]})
    w.j['scenes'][0]['nodes'] = [w.node(name='sunglasses', mesh=0)]; w.save(a.out)
    print(json.dumps({'out': a.out, 'tris': len(Fc), 'fit': e}))


# ------------------------------------------------------------------------------------------------ commands
def cmd_field(a):
    os.makedirs(a.work, exist_ok=True)
    src = read_glb(a.src)
    P, s = to_game(src['P'])
    vis = np.load(a.visible) if a.visible else None
    cls, rough = vertex_classes(src, vis)
    J, tails, L = fit_skeleton(P, cls)
    print(f'scale {s:.6f}; visible triangles {int(vis.sum()) if vis is not None else len(src["I"])} of {len(src["I"])}; vertex classes: cloth {int((cls == 0).sum())}, skin {int((cls == 1).sum())}, gloss {int((cls == 2).sum())}, hidden {int((cls == 255).sum())}')
    print('landmarks', json.dumps(L))
    for i, b in enumerate(BONES): print(f'  {b:7s} {J[i][0]:+.4f} {J[i][1]:.4f} {J[i][2]:+.4f}')
    info = build_field(P, src['I'], cls, rough, J, tails, a.work, L)
    arm = J[B['foreL']] - J[B['armL']]; leg = J[B['shinL']] - J[B['thighL']]
    sk = {'character': 'chad', 'source': os.path.basename(a.src), 'frame': 'game: metres, Y up, faces +Z, +X the person\'s left, feet on y=0', 'height': H_GAME, 'raw_to_game_scale': s,
          'bones': BONES, 'parents': PARENT, 'joints': {b: [round(float(x), 5) for x in J[i]] for i, b in enumerate(BONES)}, 'tails': {k: [round(float(x), 5) for x in v] for k, v in tails.items()},
          'rest': {'armAngleDeg': round(float(np.degrees(np.arctan2(arm[0], -arm[1]))), 2), 'legAngleDeg': round(float(np.degrees(np.arctan2(leg[0], -leg[1]))), 2), 'rule': 'joint nodes carry a translation only (identity rotation, unit scale)'},
          'landmarks': L, 'field': info, 'voxel_m': VOX}
    json.dump(sk, open(os.path.join(a.work, 'chad_skeleton.json'), 'w'), indent=1)
    if a.skeleton_out: json.dump(sk, open(a.skeleton_out, 'w'), indent=1)
    print('rest', sk['rest']); print('regions', info['regions'])


def cmd_skin(a):
    src = read_glb(a.mesh)
    F = load_field(a.work); J = F['J']
    if a.frame == 'raw': P, _ = to_game(src['P'])
    else: P = src['P'].copy(); assert abs(P[:, 1].min()) < 0.01 and abs(P[:, 1].max() - H_GAME) < 0.02, f'not in the game frame: y {P[:, 1].min():.3f}..{P[:, 1].max():.3f}'
    j4, w4, st = skin_weights(P, src['I'], F, sigma_scale=a.sigma, smooth_iters=a.smooth)
    attach = [tuple(x.split('=', 1)) for x in (a.attach or [])]
    N, I, col, rough = src['N'], src['I'], None, 0.8
    if a.vertex_colour:
        # weld the UV-seam twins (one vertex per place: without UVs nothing keeps them apart, and the simplifier needs a closed surface)
        Cu, inv, first, rough = vertex_colours(src)
        Nu = np.zeros((len(first), 3), np.float32); np.add.at(Nu, inv, N if N is not None else 0); Nu /= np.linalg.norm(Nu, axis=1, keepdims=True) + 1e-12
        P, N, col, j4, w4, I = P[first], Nu, Cu, j4[first], w4[first], inv[I].astype(np.uint32)
        I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
        st['welded_vertices'] = int(len(first)); st['source_mean_roughness'] = round(rough, 3)
        rough = 0.85        # one matt value: the suit is most of him, and the source's mean (pulled down by glossy hair and shoes) made the wool shine
    write_skinned(a.out, a.name, P, N, src['UV'], I, j4, w4, J, src, attach, eyes=F['eyes'], max_texture=a.max_texture, max_other=a.max_texture_other, colours=col, roughness=rough)
    dom = np.bincount(j4[np.arange(len(j4)), np.argmax(w4, 1)], minlength=26)
    st.update(tris=int(len(I)), out=a.out, bytes=os.path.getsize(a.out), dominant={BONES[i]: int(dom[i]) for i in range(26) if dom[i]})
    print(json.dumps(st))
    if a.stats: json.dump(st, open(a.stats, 'w'), indent=1)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest='cmd', required=True)
    f = sp.add_parser('field'); f.add_argument('--src', required=True); f.add_argument('--work', required=True); f.add_argument('--skeleton-out'); f.add_argument('--visible', help='chad_visible.py mask (.npy)')
    s = sp.add_parser('skin'); s.add_argument('--mesh', required=True); s.add_argument('--frame', choices=['raw', 'game'], required=True); s.add_argument('--work', required=True)
    s.add_argument('--out', required=True); s.add_argument('--name', default='chad_L0'); s.add_argument('--sigma', type=float, default=1.0); s.add_argument('--smooth', type=int, default=3)
    s.add_argument('--attach', action='append'); s.add_argument('--stats'); s.add_argument('--max-texture', type=int, default=0, help='re-encode larger images as WebP at this size'); s.add_argument('--max-texture-other', type=int, default=0, help='the cap for images other than the base colour')
    s.add_argument('--vertex-colour', action='store_true', help='no texture: a colour per vertex from the base colour, the UV-seam twins welded')
    g = sp.add_parser('sunglasses'); g.add_argument('--work', required=True); g.add_argument('--out', required=True)
    c = sp.add_parser('cull'); c.add_argument('--src', required=True); c.add_argument('--visible', required=True); c.add_argument('--out', required=True)
    a = ap.parse_args()
    {'field': cmd_field, 'skin': cmd_skin, 'sunglasses': cmd_sunglasses, 'cull': cmd_cull}[a.cmd](a)
