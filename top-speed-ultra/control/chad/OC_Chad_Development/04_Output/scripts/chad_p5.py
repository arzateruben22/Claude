#!/usr/bin/env python3
"""OC Chad: the cleaned-up P5 model (the other pass's corrected texture, per-part materials, curls, chunky sunglasses,
ear studs) through the rig and into the game's three tier files.

  python3 chad_visible.py ../exports/OC_Chad_V2_P5.glb <work>/p5_visible.npy 128 --part=Chad_Body      # 4 minutes
  python3 chad_p5.py --src ../exports/OC_Chad_V2_P5.glb --visible <work>/p5_visible.npy --work <work> [--dest <dir>]

<work> holds field.npz from `chad_rig.py field` (P5's body is V2's body in the same frame, so V2's skeleton and bind
field fit it; the head it reshaped is rigid anyway). What each tier gets:

  Ultra  chad_L0.glb  the body's whole visible surface, P5's 4096 texture (its unused texels filled, so nothing bleeds at
                      the charts' edges), its materials (skin, hair, wool, cotton, polished shoes) as separate draws; the
                      curls at half their triangles; the sunglasses and studs
  HD     chad_L1.glb  the body at ~28,000 triangles, vertex-coloured from P5's texture (the atlas does not survive
                      simplification: 05_Rig_Skinning_Runtime.md); curls ~6,000; sunglasses; studs
  Low    chad_L2.glb  the body at ~7,000, vertex-coloured; curls ~1,300; the sunglasses simplified; studs

The curls, the sunglasses and the studs are rigid meshes on the head bone. Simplification is gltfpack's, on the static
parts before they are skinned; the final files are quantised, and Ultra meshopt-compressed as well. The inputs are only read; nothing is uploaded.
"""
import argparse, io, json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chad_rig as R

HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..'))
B = R.B


def gltfpack(args):
    subprocess.run(['npx', 'gltfpack'] + args, cwd=GAME, check=True, stdout=subprocess.DEVNULL)


def clean_material(m, textured, double_sided=False):
    """a source material without the look-dev extensions (sheen, clearcoat: the game draws MeshStandardMaterial) and
    single-sided: the hidden walls are gone, so nothing needs its back faces"""
    p = (m or {}).get('pbrMetallicRoughness', {})
    o = {'name': (m or {}).get('name', 'material'), 'pbrMetallicRoughness': {'roughnessFactor': float(p.get('roughnessFactor', 1.0)), 'metallicFactor': float(p.get('metallicFactor', 1.0))}, 'doubleSided': bool(double_sided)}
    if 'baseColorFactor' in p: o['pbrMetallicRoughness']['baseColorFactor'] = [float(x) for x in p['baseColorFactor']]
    if textured and 'baseColorTexture' in p: o['pbrMetallicRoughness']['baseColorTexture'] = {'index': 0}
    # (in the game's lights: hair at the source's 0.45-0.5 roughness is black vinyl, so it goes matt; the studs' perfect
    # mirror reflects the dark room and reads as a black dot, so they are a bright bead)
    if 'Hair' in o['name']: o['pbrMetallicRoughness']['roughnessFactor'] = 0.85
    if 'EarStud' in o['name']: o['pbrMetallicRoughness'].update(baseColorFactor=[0.95, 0.96, 1.0, 1.0], metallicFactor=0.0, roughnessFactor=0.12)
    return o


def dilate_texture(img_bytes, UV, I, hair_I=None):
    """the atlas with every texel that no visible triangle covers filled from the nearest covered one. The source atlas
    is thousands of tiny charts on a background of other colours; at the charts' edges and in the mip levels that
    background bleeds onto the suit as pale specks. Returns WebP bytes."""
    from PIL import Image, ImageDraw
    from scipy import ndimage as ndi
    im = Image.open(io.BytesIO(img_bytes)).convert('RGB'); W, H = im.size
    mask = Image.new('L', (W, H), 0); d = ImageDraw.Draw(mask)
    tri = (UV[I] * [W, H]).reshape(-1, 6)
    for t in tri: d.polygon([(t[0], t[1]), (t[2], t[3]), (t[4], t[5])], fill=255, outline=255)
    cov = np.asarray(mask) > 0
    A = np.asarray(im).copy()
    if hair_I is not None and len(hair_I):
        # the hair that can be SEEN is near black in P5's texture (sRGB mean 15, 9, 9: its colour pass averaged over the
        # hidden walls too), which the game draws as a black cap. Lifted to the photos' dark brown with lighter curls:
        # lightness to the power 0.51, tinted (the darkest stay dark, the top tenth reaches about 110, 75, 57)
        hm = Image.new('L', (W, H), 0); hd = ImageDraw.Draw(hm)
        for t in (UV[hair_I] * [W, H]).reshape(-1, 6): hd.polygon([(t[0], t[1]), (t[2], t[3]), (t[4], t[5])], fill=255, outline=255)
        hm = np.asarray(hm) > 0
        L = (A[hm].astype(np.float32).mean(1) / 255) ** 0.51
        A[hm] = np.clip(L[:, None] * np.array([1.02, 0.70, 0.53]) * 255, 0, 255).astype(np.uint8)
    _, idx = ndi.distance_transform_edt(~cov, return_indices=True)
    out = A[idx[0], idx[1]]
    buf = io.BytesIO(); Image.fromarray(out).save(buf, 'WEBP', quality=92, method=6)
    return buf.getvalue(), float(cov.mean())


def compact(P, N, UV, COL, I):
    used = np.unique(I); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    return P[used], (N[used] if N is not None else None), (UV[used] if UV is not None else None), (COL[used] if COL is not None else None), remap[I].astype(np.uint32)


def write_static(path, prims):
    """static parts (P, N, optional COL, I) as one GLB, one node a primitive, for gltfpack to simplify"""
    w = R.GlbWriter(); nodes = []
    for k, pr in enumerate(prims):
        at = {'POSITION': w.acc(pr['P'].astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
        if pr.get('N') is not None: at['NORMAL'] = w.acc(pr['N'].astype(np.float32), 5126, 'VEC3', 34962)
        if pr.get('COL') is not None: at['COLOR_0'] = w.acc(np.concatenate([np.clip(pr['COL'], 0, 1), np.ones((len(pr['COL']), 1))], 1).astype(np.float32), 5126, 'VEC4', 34962)
        w.j['meshes'].append({'name': f'part{k}', 'primitives': [{'attributes': at, 'indices': w.acc(pr['I'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4}]})
        nodes.append(w.node(name=f'part{k}', mesh=k))
    w.j['scenes'][0]['nodes'] = nodes; w.save(path)


def simplify(prim, ratio, work, tag, aggressive=False):
    """one static part through gltfpack's simplifier (no quantisation, so it reads straight back)"""
    if ratio >= 1: return prim
    a, b_ = os.path.join(work, f'_{tag}_in.glb'), os.path.join(work, f'_{tag}_out.glb')
    write_static(a, [prim])
    gltfpack(['-i', a, '-o', b_, '-noq', '-si', str(ratio)] + (['-sa'] if aggressive else []))
    ps = R.read_scene(b_)['parts']
    off = np.cumsum([0] + [len(p['P']) for p in ps])
    out = {'P': np.concatenate([p['P'] for p in ps]), 'N': np.concatenate([p['N'] for p in ps]) if ps[0]['N'] is not None else None,
           'COL': np.concatenate([p['COL'] for p in ps]) if ps[0]['COL'] is not None else None, 'I': np.concatenate([p['I'] + off[k] for k, p in enumerate(ps)]).astype(np.uint32)}
    return {**prim, **out}


def write_character(path, name, body, J, attachments, eyes, image=None):
    """a skinned body of one or more primitives ({P, N, UV?, COL?, I, j4, w4, material}) on the 26 translation-only
    joints, and rigid attachments [(bone, node name, [prims])] parented to their bones"""
    w = R.GlbWriter(); w.j['materials'] = []
    if image is not None:
        w.j['images'] = [{'bufferView': w.view(image[0]), 'mimeType': image[1]}]
        w.j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
        if image[1] == 'image/webp':
            w.j['textures'] = [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}]; w.j['extensionsUsed'] = ['EXT_texture_webp']; w.j['extensionsRequired'] = ['EXT_texture_webp']
        else: w.j['textures'] = [{'sampler': 0, 'source': 0}]
    mats = {}

    def mat(m):
        k = json.dumps(m, sort_keys=True)
        if k not in mats: mats[k] = len(w.j['materials']); w.j['materials'].append(m)
        return mats[k]

    def prim(pr, skinned):
        at = {'POSITION': w.acc(pr['P'].astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
        if pr.get('N') is not None: at['NORMAL'] = w.acc(pr['N'].astype(np.float32), 5126, 'VEC3', 34962)
        if pr.get('UV') is not None: at['TEXCOORD_0'] = w.acc(pr['UV'].astype(np.float32), 5126, 'VEC2', 34962)
        if pr.get('COL') is not None: at['COLOR_0'] = w.acc(np.concatenate([np.clip(pr['COL'], 0, 1), np.ones((len(pr['COL']), 1))], 1).astype(np.float32), 5126, 'VEC4', 34962)
        if skinned: at['JOINTS_0'] = w.acc(pr['j4'].astype(np.uint8), 5121, 'VEC4', 34962); at['WEIGHTS_0'] = w.acc(pr['w4'].astype(np.float32), 5126, 'VEC4', 34962)
        return {'attributes': at, 'indices': w.acc(pr['I'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4, 'material': mat(pr['material'])}
    joints = []
    for i, b_ in enumerate(R.BONES):
        t = J[i] - (J[R.PARENT[i]] if R.PARENT[i] >= 0 else 0); joints.append(w.node(name=b_, translation=[float(x) for x in t]))
    for i, p in enumerate(R.PARENT):
        if p >= 0: w.j['nodes'][joints[p]].setdefault('children', []).append(joints[i])
    ibm = np.tile(np.eye(4, dtype=np.float32), (26, 1, 1)); ibm[:, 3, :3] = -J
    w.j['skins'] = [{'name': 'chad', 'joints': joints, 'skeleton': joints[0], 'inverseBindMatrices': w.acc(ibm.reshape(26, 16), 5126, 'MAT4')}]
    w.j['meshes'].append({'name': name, 'primitives': [prim(pr, True) for pr in body]})
    mesh_node = w.node(name=name, mesh=0, skin=0)
    for bone, nm, prims in attachments:
        w.j['meshes'].append({'name': nm, 'primitives': [prim(pr, False) for pr in prims]})
        an = w.node(name=nm, mesh=len(w.j['meshes']) - 1, translation=[float(-x) for x in J[B[bone]]])
        w.j['nodes'][joints[B[bone]]].setdefault('children', []).append(an)
    oc = {'character': 'chad', 'rig': 'people-26', 'height': R.H_GAME, 'rest': 'translation-only joints; +x left, +y up, +z forward', 'eyes': [round(float(x), 4) for x in eyes], 'source': 'OC_Chad_V2_P5'}
    w.j['scenes'][0]['nodes'] = [w.node(name='chad', children=[joints[0], mesh_node], extras={'oc': oc})]
    w.save(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--src', required=True); ap.add_argument('--visible', required=True); ap.add_argument('--work', required=True)
    ap.add_argument('--dest', default=os.path.join(GAME, 'src', 'onfoot', 'assets', 'cast', 'chad')); ap.add_argument('--report', default=os.path.join(HERE, '..', 'rig', 'export.json'))
    ap.add_argument('--curls', default='0.5,0.07,0.016', help='the curls\' triangle ratio at Ultra, HD, Low'); ap.add_argument('--body', default='1,0.36,0.092', help='the body\'s ratio at Ultra, HD, Low')
    a = ap.parse_args()
    from PIL import Image
    sc = R.read_scene(a.src); F = R.load_field(a.work); J = F['J']; vis = np.load(a.visible)
    body = [p for p in sc['parts'] if p['top'] == 'Chad_Body']
    assert sum(len(p['I']) for p in body) == len(vis), 'the visibility mask is for another mesh'
    img = sc['images'][0]; tex = np.asarray(Image.open(io.BytesIO(img[0])).convert('RGB')).astype(np.float32) / 255
    # ---- the visible body, one piece per material; the weights from the shared field, once, over the whole surface
    pieces, o = [], 0
    for p in body:
        m = vis[o:o + len(p['I'])]; o += len(p['I'])
        if not m.any(): continue
        P, N, UV, _c, I = compact(p['P'], p['N'], p['UV'], None, p['I'][m]); pieces.append({'P': P, 'N': N, 'UV': UV, 'I': I, 'src_material': p['material']})
    off = np.cumsum([0] + [len(p['P']) for p in pieces])
    Pall = np.concatenate([p['P'] for p in pieces]); Iall = np.concatenate([p['I'] + off[k] for k, p in enumerate(pieces)]); Nall = np.concatenate([p['N'] for p in pieces]); UVall = np.concatenate([p['UV'] for p in pieces])
    assert abs(Pall[:, 1].min()) < 0.01 and abs(Pall[:, 1].max() - R.H_GAME) < 0.02, 'P5 is not in the game frame'
    j4, w4, st = R.skin_weights(Pall, Iall, F)
    for k, p in enumerate(pieces): p['j4'], p['w4'], p['material'] = j4[off[k]:off[k + 1]], w4[off[k]:off[k + 1]], clean_material(p['src_material'], True)
    print(f'visible body: {len(Iall)} of {len(vis)} triangles in {len(pieces)} materials; skin {st}')
    hair_I = np.concatenate([p['I'] + off[k] for k, p in enumerate(pieces) if 'Hair' in p['src_material']['name']] or [np.zeros((0, 3), np.int64)])
    data, covered = dilate_texture(img[0], UVall, Iall, hair_I); img = (data, 'image/webp')
    tex = np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(np.float32) / 255
    print(f'atlas: {covered * 100:.1f} % of its texels are on visible triangles; the rest filled from their nearest neighbours ({len(data)} bytes)')
    # ---- a colour per welded vertex from P5's texture (the HD and Low bodies)
    uvc = UVall[Iall].mean(1); Cf = tex[np.clip((uvc[:, 1] * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((uvc[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)]
    Cf = np.where(Cf <= 0.04045, Cf / 12.92, ((Cf + 0.055) / 1.055) ** 2.4)
    key = np.round(Pall / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    C = np.zeros((len(first), 3)); cnt = np.zeros(len(first))
    for k in range(3): np.add.at(C, inv[Iall[:, k]], Cf); np.add.at(cnt, inv[Iall[:, k]], 1)
    C /= np.maximum(cnt, 1)[:, None]
    Nu = np.zeros((len(first), 3)); np.add.at(Nu, inv, Nall); Nu /= np.linalg.norm(Nu, axis=1, keepdims=True) + 1e-12
    Iw = inv[Iall].astype(np.uint32); Iw = Iw[(Iw[:, 0] != Iw[:, 1]) & (Iw[:, 1] != Iw[:, 2]) & (Iw[:, 0] != Iw[:, 2])]
    welded = {'P': Pall[first], 'N': Nu.astype(np.float32), 'COL': C.astype(np.float32), 'I': Iw}
    # ---- what rides on the head bone
    def merged(top, double_sided):
        by = {}
        for p in [p for p in sc['parts'] if p['top'] == top]: by.setdefault(json.dumps(clean_material(p['material'], False, double_sided), sort_keys=True), []).append(p)
        out = []
        for mk, ps in by.items():
            o2 = np.cumsum([0] + [len(p['P']) for p in ps])
            out.append({'P': np.concatenate([p['P'] for p in ps]), 'N': np.concatenate([p['N'] for p in ps]), 'COL': np.concatenate([p['COL'] for p in ps]) if ps[0]['COL'] is not None else None,
                        'I': np.concatenate([p['I'] + o2[k] for k, p in enumerate(ps)]).astype(np.uint32), 'material': json.loads(mk)})
        return out
    curls = merged('Chad_Hair_Curls', True); glasses = merged('Chad_Sunglasses', True); studs = merged('Chad_EarStud_L', False) + merged('Chad_EarStud_R', False)
    cr = [float(x) for x in a.curls.split(',')]; br = [float(x) for x in a.body.split(',')]
    os.makedirs(a.dest, exist_ok=True); rows = []
    for n, tier in enumerate(('ultra', 'hd', 'low')):
        if n == 0: bprims, image = pieces, img
        else:
            s = simplify(welded, br[n], a.work, f'body{n}', aggressive=n == 2)
            bj, bw, _ = R.skin_weights(s['P'], s['I'], F)
            bprims, image = [{**s, 'j4': bj, 'w4': bw, 'material': {'name': 'chad_vertex_colour', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.8}, 'doubleSided': False}}], None
        att = [('head', 'acc_curls', [simplify(c, cr[n], a.work, f'curls{n}', aggressive=n >= 1) for c in curls]),
               ('head', 'acc_sunglasses', [simplify(g, 0.3, a.work, f'glasses{k}', aggressive=True) for k, g in enumerate(glasses)] if n == 2 else glasses), ('head', 'acc_studs', studs)]
        raw = os.path.join(a.work, f'chad_p5_L{n}.glb'); out = os.path.join(a.dest, f'chad_L{n}.glb')
        write_character(raw, f'chad_L{n}', bprims, J, att, F['eyes'], image)
        # (Ultra is meshopt-compressed: it is fetched on a desktop. HD and Low are only quantised: they are the files folded
        # into the single-file page for phones and the artifact host, where the meshopt decoder's WebAssembly may be refused;
        # without it they need no decoder at all)
        gltfpack(['-i', raw, '-o', out, '-kn', '-ke', '-km', '-vp', '15', '-vt', '13'] + (['-cc', '-ce', 'ext'] if n == 0 else []))
        tb = sum(len(p['I']) for p in bprims); ta = {nm: sum(len(p['I']) for p in ps) for _b, nm, ps in att}
        rows.append({'tier': tier, 'file': f'chad_L{n}.glb', 'bytes': os.path.getsize(out), 'triangles': tb + sum(ta.values()), 'body': tb, **ta, 'body_draws': len(bprims), 'texture': f'{tex.shape[1]}x{tex.shape[0]}' if image else 'vertex colours'})
        print(json.dumps(rows[-1]))
    json.dump({'source': os.path.basename(a.src), 'visible_body_triangles': int(len(Iall)), 'tiers': rows}, open(a.report, 'w'), indent=1)


if __name__ == '__main__':
    main()
