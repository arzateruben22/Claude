#!/usr/bin/env python3
"""OC Chad: the cleaned-up P5 model (the other pass's corrected texture, per-part materials, curls, ear studs) through
the rig and into the game's three tier files, with the head work of the likeness passes on top.

  python3 chad_visible.py ../exports/OC_Chad_V2_P5.glb <work>/p5_visible.npy 128 --part=Chad_Body      # 4 minutes
  python3 chad_p5.py --src ../exports/OC_Chad_V2_P5.glb --v2 ../../01_Source_GLB/OC_Chad_Base_V2.glb \\
          --visible <work>/p5_visible.npy --work <work> [--face 0.35] [--glasses wayfarer|p5] [--stubble 0.4]
          [--ringlets locks|keep|none] [--only 0] [--dest <dir>]

<work> holds field.npz from `chad_rig.py field` (P5's body is V2's body in the same frame, so V2's skeleton and bind
field fit it; the head is rigid anyway). What each tier gets:

  Ultra  chad_L0.glb  the body's whole visible surface, P5's 4096 texture (repaired, below), its materials (skin, hair, wool,
                      cotton, polished shoes) as separate draws, the face on its own 2048 texture; 135 curl locks;
                      sunglasses; studs
  HD     chad_L1.glb  the body at ~25,000 triangles, vertex-coloured from the same texture (the atlas does not survive
                      simplification: 05_Rig_Skinning_Runtime.md) with the face on its texture; 50 curl locks; sunglasses; studs
  Low    chad_L2.glb  the body at ~7,000, the same way, the face's texture at 1024; 24 curl locks; sunglasses; studs

The head work (each is a number on the command line, so a pass can be compared and undone):
  --face      how much of P5's head reshaping to keep (1 as P5, 0 the original V2 head). The owner judged P5's jaw and
              facial structure unlike the photo; P5's vertices are matched back to V2's by their UVs and blended.
  --glasses   wayfarer: sunglasses built here to the photos (rounded lenses in separate rims, a bridge with the nose
              showing under it, wings, thick temples); p5: the other pass's chunky frames. With wayfarer the BAKED pair
              in the body is painted skin-coloured, so nothing dark shows round the new frames.
  --stubble   a day's growth painted into the texture on the jaw, chin and upper lip (0 none).
  --mouth     the mouth redrawn in paint at the photos' size (the model's lips are about 28 mm tall with next to no upper
              lip above them): the band from under the nose to the chin's crease brought to the skin's colour, then an
              upper lip, a fuller lower lip and the line between them at the model's own mouth line (0 leaves P5's).
  --face-texture  the face unrolled into its own texture (pixels square; 0 none), worn by every tier: see face_chart.
  --fair      rounds of smoothing on the face's surface. OFF (0): at 8 the Ultra cheeks are cleaner, but HD's simplified
              face creases from the mouth's corner to the jaw (open edges stay pinned and the simplifier folds there).
  --brows     eyebrows painted over the frames, in the hair's dark brown (0 none: the model has no brows, the baked
              sunglasses covered them).
  --ringlets  locks: curl locks built here (coiled tubes rooted in the hair, a fringe of them down the forehead to above
              the sunglasses), the same locks thinned for the lower tiers; keep: P5's ringlet ribbons (at the game's
              triangle counts they read as zigzags); none.
The texture repairs that always apply: the hair the player can SEE lifted from near black to the photos' dark brown, and
every texel no visible triangle uses filled from its nearest used one (no pale specks at chart edges).

The curls, the sunglasses and the studs are rigid meshes on the head bone. Simplification is gltfpack's, on the static
parts before they are skinned; the final files are quantised, and Ultra meshopt-compressed as well. The inputs are only
read; nothing is uploaded.
"""
import argparse, io, json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chad_rig as R

HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..', '..'))
B = R.B
smooth = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b_ - a), 0, 1))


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


def subset(p, mask):
    """a piece's faces under a mask, as a piece of its own (every per-vertex array cut down to the vertices they use)"""
    used = np.unique(p['I'][mask]); remap = -np.ones(len(p['P']), np.int64); remap[used] = np.arange(len(used)); q = dict(p)
    for k in ('P', 'N', 'UV', 'UVc', 'j4', 'w4'):
        if p.get(k) is not None: q[k] = p[k][used]
    q['I'] = remap[p['I'][mask]].astype(np.uint32); return q


def compact(P, N, UV, COL, I):
    used = np.unique(I); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    return P[used], (N[used] if N is not None else None), (UV[used] if UV is not None else None), (COL[used] if COL is not None else None), remap[I].astype(np.uint32)


# ------------------------------------------------------------------------------------------------ the texture
HAIR_TINT = np.array([1.02, 0.70, 0.53]); NOSTRIL = np.array([92, 52, 42], np.uint8)


def raster_mask(UV, I, W, H):
    from PIL import Image, ImageDraw
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    for t in (UV[I] * [W, H]).reshape(-1, 6): d.polygon([(t[0], t[1]), (t[2], t[3]), (t[4], t[5])], fill=255, outline=255)
    return np.asarray(m) > 0


def raster_weights(UV, I, wv, W, H):
    """a per-vertex weight drawn into the atlas, interpolated across each triangle (the stubble's soft edge)"""
    out = np.zeros((H, W), np.float32)
    for tri in I:
        w3 = wv[tri]
        if w3.max() <= 0: continue
        p = UV[tri] * [W, H]; x0, y0 = np.floor(p.min(0)).astype(int) - 1; x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = p
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den; l2 = 1 - l0 - l1
        inside = (l0 >= -0.35) & (l1 >= -0.35) & (l2 >= -0.35)          # a texel of slack: the charts are tiny
        v = np.clip(l0, 0, 1) * w3[0] + np.clip(l1, 0, 1) * w3[1] + np.clip(l2, 0, 1) * w3[2]
        blk = out[y0:y1 + 1, x0:x1 + 1]; blk[inside] = np.maximum(blk[inside], v[inside])
    return out


def raster_colour(A, UV, I, colv, depth=None):
    """a value per vertex drawn into the image, interpolated across each triangle. With `depth` (a number per vertex) the
    image keeps, texel by texel, the triangle with the GREATEST depth: where two sheets of a surface land on the same
    texels (lips folding into the mouth, a nostril's rim) the outer one wins instead of a patchwork of both"""
    H, W = A.shape[:2]; zb = np.full((H, W), -np.inf, np.float32) if depth is not None else None
    for tri in I:
        p = UV[tri] * [W, H]; x0, y0 = np.floor(p.min(0)).astype(int) - 1; x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = p
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: l0 = l1 = l2 = np.full(xs.shape, 1 / 3)
        else: l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den; l2 = 1 - l0 - l1
        inside = (l0 >= -0.35) & (l1 >= -0.35) & (l2 >= -0.35)
        w = np.stack([np.clip(l0, 0, 1), np.clip(l1, 0, 1), np.clip(l2, 0, 1)], -1); w /= w.sum(-1, keepdims=True) + 1e-9
        if zb is not None:
            zv = (w @ depth[tri]).astype(np.float32); zk = zb[y0:y1 + 1, x0:x1 + 1]; inside &= zv > zk; zk[inside] = zv[inside]
        A[y0:y1 + 1, x0:x1 + 1][inside] = (w @ colv[tri])[inside]


def texel_places(UV, faces, P, W, H):
    """each texel's place on the head (metres), for paint finer than the mesh. A texel on a triangle's very edge that the
    interpolation did not reach, and every texel outside the triangles, takes its nearest neighbour's place: left out,
    the paint has a sawtooth gap along every triangle's edge"""
    from scipy import ndimage as ndi
    pos = np.full((H, W, 3), np.nan, np.float32); raster_colour(pos, UV, faces, P.astype(np.float32)); hole = np.isnan(pos[..., 0])
    if hole.all(): return np.zeros((H, W, 3), np.float32)
    ys, xs = np.where(~hole); y0, y1, x0, x1 = max(ys.min() - 4, 0), ys.max() + 5, max(xs.min() - 4, 0), xs.max() + 5
    _d, idx = ndi.distance_transform_edt(hole[y0:y1, x0:x1], return_indices=True); pos[y0:y1, x0:x1] = pos[y0:y1, x0:x1][idx[0], idx[1]]
    return np.nan_to_num(pos)


def face_paint(A, pos, m_skin, m_brow, skin_col, notes, chin_y, head_z, line, brow_y, stubble, brows, mouth, pores=0.0, jaw=0.0, nostrils=()):
    """The head's paint, by each texel's own place on the head (`pos`, metres): the lower hairline, the mouth, the brows,
    the stubble. The atlas (about a texel a millimetre) and the face's own texture (six or seven) get the same marks, each
    at its own sharpness. `m_skin`: the texels on skin; `m_brow`: those the brows may cross. In place."""
    sel = np.where(m_skin | m_brow)
    if not len(sel[0]): return
    p = pos[sel].astype(np.float64); x, y, z = p[:, 0], p[:, 1], p[:, 2]; X = np.abs(x); Y = y - chin_y
    sk = m_skin[sel].astype(np.float32); bw = m_brow[sel].astype(np.float32); col = A[sel].astype(np.float32)

    def noise(scale, seed):                     # a value per cell of the head's own space: the same grain on any texture
        c = np.floor(p / scale); h = np.sin(c[:, 0] * 127.1 + c[:, 1] * 311.7 + c[:, 2] * 74.7 + seed) * 43758.5453; return (h - np.floor(h)).astype(np.float32)
    if pores > 0: col = col * (1 + pores * (noise(0.0005, 11.0) - 0.5) * sk)[:, None]
    if line is not None and 'hair_lum' in notes:
        # the hairline painted lower: the top of the forehead in the hair's colour under the fringe's locks, its edge
        # uneven and soft
        edge = hairline_at(line, x) - hairline_drop(x) + 0.003 * np.sin(x * 310 + 1) + 0.0015 * np.sin(x * 730 + 2)
        hw = (sk * smooth(-0.007, 0.007, y - edge) * (z > head_z + 0.03) * (hairline_drop(x) > 1e-4))[:, None]
        hc = (notes['hair_lum'] * 0.9 + 0.05 * (noise(0.0012, 1.0) - 0.5))[:, None] * HAIR_TINT * 255
        col = col * (1 - hw) + hc * hw
        # the temples: the hair's colour down to the sunglasses' arm (128 mm above the chin) between the brow's tail and the ear,
        # as on the profile photo
        tw = (sk * smooth(0.054, 0.064, X) * smooth(0.0, 0.012, z - head_z) * (1 - smooth(0.072, 0.086, z - head_z)) * smooth(127, 133, Y * 1000))[:, None]
        col = col * (1 - tw) + hc * tw
        # the sideburn in front of the ear, down to 96 mm above the chin, and the nape: the hair's colour on the back of the
        # neck down to 30 mm above the chin behind the ears (the profile photo's hair covers both)
        # (the sideburn itself comes from the profile photo, in photo_project)
        nw = (sk * (1 - smooth(-0.050, -0.038, z - head_z)) * smooth(26, 36, Y * 1000) * (1 - smooth(0.070, 0.082, X)))[:, None]
        tc = (sk * smooth(0.044, 0.054, X) * smooth(136, 142, Y * 1000) * smooth(0.0, 0.012, z - head_z))[:, None]      # (the temple above the frame's top corner)
        col = col * (1 - nw) + hc * nw; col = col * (1 - tc) + hc * tc
    if mouth > 0:
        # The mouth redrawn smaller. The model's lips are about 28 mm tall with next to no upper lip above them (the
        # photos' are about 18 with a clear philtrum): the whole band from the nose's base (red-brown in the source) to the chin's crease is
        # brought to the skin's colour (its own shading kept), and a mouth of the photos' size painted at the model's
        # own mouth line: an upper lip with a cupid's bow, a fuller lower lip, a dark line between them
        mz = sk * (X < 0.05) * (Y > 0.02) * (Y < 0.095) * (z > head_z + 0.06); lum = col.mean(1)
        if 'mouth_line_mm' not in notes:        # (found once, on the atlas: the darkest 2 mm row at the middle)
            rows = np.arange(0.040, 0.062, 0.002); dark = []
            for r in rows:
                q = (mz > 0) & (X < 0.018) & (Y >= r) & (Y < r + 0.002); dark.append(lum[q].mean() if q.any() else 255)
            notes['mouth_line_mm'] = round(float(rows[int(np.argmin(dark))] + 0.001) * 1000, 1)
        ml = notes['mouth_line_mm'] / 1000; half = 0.0262; e = np.clip(1 - (X / half) ** 2, 0, 1); d = Y - ml + 0.0010 * (X / half) ** 2
        up = 0.0068 * e ** 0.55 * (1 - 0.16 * (1 - smooth(0.0, 0.006, X))); lo = 0.0120 * e ** 0.7
        lip_u = smooth(-0.0004, 0.0009, d) * (1 - smooth(up - 0.0009, up + 0.0009, d)) * (e > 0)
        lip_l = (1 - smooth(-0.0009, 0.0004, d)) * smooth(-lo - 0.0011, -lo + 0.0011, d) * (e > 0)
        seam = np.exp(-(d / 0.0008) ** 2) * (1 - smooth(half - 0.005, half + 0.0005, X))      # (the line thins out inside the corners)
        band = (mz * smooth(-0.024, -0.016, Y - ml) * (1 - smooth(0.082, 0.090, Y)) * (1 - smooth(0.040, 0.048, X)) * mouth)[:, None]
        shade = np.clip((0.3 * lum + 0.7 * skin_col.mean()) / skin_col.mean(), 0.7, 1.1)[:, None]      # (a third of its own shading: more leaves the source's wider mouth line showing past the new mouth's corners)
        col = col * (1 - band) + skin_col * shade * band; lipc = skin_col * np.array([0.93, 0.72, 0.78])      # (the photo's lips: 193, 109, 105 beside a cheek of 203, 137, 120)
        for wgt, c_ in ((lip_l, lipc), (lip_u, lipc * 0.88), (seam, lipc * 0.45)):
            k = (mz * wgt * mouth)[:, None]; col = col * (1 - k) + c_ * shade * k
        lip = np.clip(mz * np.maximum(np.maximum(lip_u, lip_l), seam), 0, 1)
    else: lip = (1 - smooth(0.022, 0.034, X)) * smooth(0.027, 0.033, Y) * (1 - smooth(0.048, 0.054, Y)) * smooth(head_z + 0.11, head_z + 0.125, z)
    if brows > 0 and brow_y is not None:
        # eyebrows over the frames (the model has none: the baked pair covered them): thick at the nose, a low arch,
        # the tail thinner and dropping, in the hair's dark brown with a little grain
        bz = bw * (X < 0.07) * (y > brow_y - 0.008) * (y < brow_y + 0.018) * (z > head_z + 0.06); u = np.clip((X - 0.011) / 0.048, 0, 1)
        centre = brow_y + 0.0006 + 0.0030 * np.sin(u * np.pi * 0.7) - 0.0040 * smooth(0.72, 1.0, u); half = 0.0042 * (1 - 0.45 * u)      # (on the sunglasses photos the frames' top covers most of the brow: 2 to 4 mm of it shows)
        wgt = bz * (1 - smooth(half * 0.35, half * 1.4, np.abs(y - centre))) * smooth(0.009, 0.014, X) * (1 - smooth(0.055, 0.061, X))
        k = (wgt * brows * (0.72 + 0.28 * noise(0.0007, 3.0)))[:, None]; col = col * (1 - k) + (0.10 * HAIR_TINT * 255) * k
    if stubble > 0:
        # a day's growth: the jaw, the chin and the upper lip, soft at its edges, the lips left clear; a cool dark tint
        # with a fine grain
        w = smooth(chin_y - 0.022, chin_y - 0.004, y) * (1 - smooth(chin_y + 0.058, chin_y + 0.074, y)) * smooth(head_z + 0.005, head_z + 0.05, z) * (1 - smooth(0.062, 0.082, X))
        side = smooth(0.04, 0.07, X) * smooth(chin_y - 0.01, chin_y + 0.02, y) * (1 - smooth(chin_y + 0.075, chin_y + 0.10, y)) * smooth(head_z + 0.0, head_z + 0.03, z)     # along the jaw toward the ear
        # lighter on the chin's middle only; and a moustache: on the photos the upper lip, from the mouth to the nose's base,
        # is the darkest of the stubble, which is also what keeps that stretch from reading as a long blank lip
        ml_ = notes.get('mouth_line_mm', 47.0) / 1000; mous = (1 - smooth(0.024, 0.034, X)) * smooth(ml_ + 0.004, ml_ + 0.009, Y) * (1 - smooth(0.066, 0.074, Y))
        sm = sk * np.clip(np.maximum(w * (1 - 0.4 * (1 - smooth(0.014, 0.036, X)) * (1 - smooth(0.022, 0.036, Y))), 0.8 * side) * (1 + 0.9 * mous), 0, 1.9) * (1 - lip)
        grain = 0.5 * noise(0.0035, 7.0) + 0.5 * noise(0.0009, 8.0)
        k = (sm * stubble * (0.7 + 0.6 * grain))[:, None]; col = col * (1 - k) + (col * np.array([0.40, 0.39, 0.42]) + np.array([10, 9, 11])) * k
    for c_, r_ in nostrils:
        # a nostril: dark at its middle, gone by its rim (the photo's are ovals about 7 mm across)
        d_ = np.linalg.norm(p - c_, axis=1); r2 = min(r_, 0.0058); w = (sk * 0.8 * (1 - smooth(0.25 * r2, 0.8 * r2, d_)))[:, None]; col = col * (1 - w) + NOSTRIL.astype(np.float32) * w
    if jaw > 0:
        # The jawline. On the front photo the skin just under the jaw is about half as bright as the cheek (107, 74, 56
        # beside the chin and 91, 55, 41 under it, against 201, 134, 117) and back to nine tenths 4 cm down the neck: that
        # shadow, with a hard top edge on the jaw's line and a faint light along the jaw above it, is most of what makes
        # the jaw read. The game does not cast it (no shadows on a face), so it is painted: from the chin to the jaw's
        # corner, fading out past it
        t = jaw_below(X, Y, z - head_z); along = jaw_along(z - head_z) * (Y > -0.05)
        w = (sk * smooth(-1.5, 2.5, t) * (1 - smooth(8, 42, t)) * along * jaw)[:, None]
        col = col * (1 - w * (1 - np.array([0.54, 0.50, 0.45])))
        col = col * (1 + 0.07 * jaw * sk * smooth(-9, -4, t) * (1 - smooth(-4, -0.5, t)) * along * smooth(0.012, 0.03, X))[:, None]
    A[sel] = np.clip(col, 0, 255).astype(A.dtype)


# The jaw's lower border as the photos have it: its height above the chin's bottom (mm) by DEPTH, the distance forward of
# the head's axis (mm; the chin's front is at 140). From the profile photo under a millimetre grid: the border is 5 mm up
# 60 mm behind the nose's tip, 18 up at 90 behind, and the jaw's corner is 34 up and 120 behind, where it turns up toward
# the ear. By depth and not by angle round the head: the model's jaw is narrower than the photo's at its corners, and a line
# set by angle landed a centimetre inside the photo's.
JAW_ZF = [0, 20, 36, 43, 63, 83, 98, 131, 200]; JAW_Y = [90, 72, 32, 28, 19, 10, 5.5, 2, 2]      # (3 mm under the profile's reading at the corner: the front photo puts the turn at 30)
jaw_below = lambda X, Y, zf: np.interp(zf * 1000, JAW_ZF, JAW_Y) - Y * 1000      # mm below the jaw's line (negative: above it)
jaw_along = lambda zf: smooth(0.022, 0.036, zf)                                 # 1 from the chin to the corner, 0 behind it


def photo_warp(P, chin_y, head_z, k, outline=None):
    """The head reshaped toward the reference photos by MEASUREMENT (the photos' landmarks read off a pixel grid and scaled
    by the eye-line-to-chin distance, 112 mm on the model and taken as the same on the photos; the model's read from its
    geometry; 05_Rig_Skinning_Runtime.md has the table). Five smooth moves, each a function of a point's place on the
    head only, so every part that shares a position moves alike; `k` scales them all (1: the measured difference, as
    softened below; 0: none):
      1 the head above the brow squashed down to 72 %: the model's forehead is 79 mm from brow to hairline and its hair
        tops out 164 mm above the eye line; the photos' hair tops out 130 to 148 mm above it and a real forehead is ~60
      2 the hair's overhang past the skull's side (78 mm) pulled in a little (to 92 %): the photos' hair is 1.67
        face-widths wide, and the face below it is being narrowed
      3 the mouth lowered 7 mm (55 mm above the chin on the model, 47 on both photos), the nose's base and chin staying
      4 the front view's outline, measured on shots with no perspective (tests/chad-glb-shoot.mjs --cams): half-widths on
        the photo of 43 mm at 10 mm above the chin (the model's 72), 46 at 22 (67), 57 at 33 (68), 61 at the mouth
        (68.5), 66 at the cheeks (74). The face narrows a tenth and the flesh outside the photo's jawline is pulled in to
        it (the comment at the code)
      5 the profile below the nose: on the profile photo the lips are 7 to 9 mm behind the nose's tip, the fold under the
        lower lip 18 and the chin 15; on the model 19, 25 and 25. Three quarters of that is taken up, across the whole front
        of the lower face (the full difference on the lips alone made a muzzle): the lips come forward 9.5 mm, the chin
        8.5, the fold between them 5 (so the chin has a front of its own), the nose's base staying
    """
    P = P.astype(np.float64).copy(); x, y, z = P[:, 0].copy(), P[:, 1].copy(), P[:, 2].copy(); X = np.abs(x); Y = y - chin_y; zf = z - head_z
    y0 = chin_y + 0.146; kk = 1 - 0.28 * k                                   # 1: the slope eases from 1 to kk over 2 cm (no crease)
    tt = np.linspace(0, 0.3, 601); slope = 1 - (1 - kk) * smooth(0.0, 0.02, tt); f = np.concatenate([[0], np.cumsum((slope[1:] + slope[:-1]) / 2 * np.diff(tt))])
    y_new = np.where(y > y0, y0 + np.interp(np.clip(y - y0, 0, None), tt, f), y)
    over = np.clip(X - 0.078, 0, None) * 0.20 * k * smooth(0.12, 0.15, Y)    # 2
    dy = -0.007 * k * smooth(0.012, 0.055, Y) * (1 - smooth(0.055, 0.072, Y)) * smooth(0.03, 0.07, zf) * (1 - smooth(0.036, 0.056, X))    # 3
    # 4: the front view's width. On the photo (a millimetre grid over it, tests' jawgrid) the face is 61.5 mm from the
    # middle 60 mm above the chin, 59.5 at 40, 57 at 30, and the NECK is 58 under the jaw: nearly the jaw's own width.
    # The model was 70, 68, 68 and 62 to 72. So the head and the neck narrow by a plain factor at each height (not the
    # shoulders); the jaw's own line is move 6's
    Xn = X
    if outline:
        sf = np.interp(Y * 1000, [-85, -45, 0, 20, 33, 47, 63, 80, 100], [1.0, 0.88, 0.86, 0.87, 0.87, 0.89, 0.93, 0.91, 0.92])
        wx = 1 + ((1 - smooth(0.075, 0.12, X)) - 1) * (1 - smooth(-0.01, 0.01, Y)); Xn = X * (1 - (1 - sf) * k * wx)
    dz = np.interp(Y * 1000, [-8, 0, 13, 27, 34, 40, 48, 56, 64, 72], [0, 5, 8.5, 5, 7, 9, 9.5, 9.5, 5, 0]) / 1000 * k * (1 - smooth(0.030, 0.066, X)) * smooth(0.03, 0.06, zf)               # 5
    head = Y > -0.09
    P[:, 0] = np.where(head, np.sign(x) * (Xn - over), x); P[:, 1] = np.where(head, y_new + dy, y); P[:, 2] = np.where(head, z + dz, z)
    if outline:
        # 6: the jaw itself. On the front photo's grid the jaw's edge is 57 mm from the middle 30 mm above the chin, 50 at
        # 20, 37 at 10: it stays wide and then turns to the chin. The model's was 46, 40 and 33, cutting in early, with no
        # corner under the ear and no edge against the neck. So, along the photos' line (JAW_Y):
        #   the 2 cm of jaw above the line come OUT sideways to the photo's half-width at each depth (58 mm at the corner,
        #   50 a third of the way to the chin, 37, 27, 14 at the chin's bottom): the model's side wall tucks in up to 18 mm
        #   over its last 15 mm, which is why its jaw cut in early; only the wall is moved, not the face's front,
        #   and what is just under the line goes IN toward the head's axis (up to 4 mm, eased out over 4 cm of neck),
        # which leaves the jaw standing over the neck with an edge from the chin to a corner
        X2 = np.abs(P[:, 0]); zf2 = P[:, 2] - head_z; t = jaw_below(X2, P[:, 1] - chin_y, zf2); zm = zf2 * 1000
        Xt = np.interp(zm, [36, 43, 63, 83, 98, 131, 145], [58, 57, 51, 38.5, 27, 14, 8]) / 1000      # the photo's half-width along the line, by depth
        bulge = 1000 * np.clip(Xt - X2, 0, None) * (1 - smooth(-5, 3, t)) * smooth(-28, -8, t) * smooth(0.006, 0.040, zf2) * smooth(0.40 * Xt, 0.80 * Xt, X2)
        cut = np.interp(zm, [26, 40, 63, 98, 131, 145], [0, 2, 3, 4, 2, 0]) * smooth(-3, 8, t) * (1 - smooth(16, 42, t))
        live = k * (zf2 > -0.005) * head / 1000; r_ = np.hypot(X2, zf2) + 1e-9; sg = np.sign(P[:, 0])
        P[:, 0] += sg * (bulge - cut * X2 / r_) * live; P[:, 2] -= cut * zf2 / r_ * live
        # 7: the profile, row by row. The front edge of the face seen from the side (an orthographic camera, against the profile
        # photo, both from the nose's tip): the model was 2 to 7 mm behind the photo from the nose's base to the chin (the
        # upper lip 6 to 7, the lips 2 to 5, the chin 3 to 5) and its chin's front stopped 3 mm short of the photo's, turning
        # under at 2 mm above the chin's bottom (it rendered as a black band: a slope facing down); the throat 13 to 21 mm
        # behind. Brought forward by the measured amounts (the throat by half), over the width of each feature
        Y3 = (P[:, 1] - chin_y) * 1000; X3 = np.abs(P[:, 0]); zf3 = P[:, 2] - head_z
        fwd = np.interp(Y3, [-45, -20, -4, 0, 3, 6, 9, 12, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 88],
                        [0, 8, 8, 10, 9, 6.5, 4.5, 2.8, 2.4, 3.6, 4.3, 5.6, 7.2, 3.6, 2.2, 3.0, 4.8, 5.6, 1.4, 1.9, 3.6, 4.8, 6.4, 6.0, 6.6, 7.0, 6.9, 7.2, 3.0, 1.9, 1.7, 0])
        wd = np.interp(Y3, [-45, 0, 30, 40, 55, 62, 80], [30, 26, 30, 34, 34, 24, 18]) / 1000
        P[:, 2] += fwd / 1000 * (1 - smooth(0.6 * wd, 1.4 * wd, X3)) * smooth(0.03, 0.07, zf3) * k * head
        # 8: the ear. On the profile photo's grid the ear runs from 122 mm above the chin down to its lobe at 75, and from 130
        # to 170 mm behind the nose's tip; the model's ran down only to 87 and was 35 mm across. Stretched down from its top
        # by 1.34 and a tenth wider front to back, in a soft region round the ear (the side of the head under it goes too)
        Y4 = (P[:, 1] - chin_y) * 1000; X4 = np.abs(P[:, 0]); zf4 = (P[:, 2] - head_z) * 1000
        w8 = smooth(0.052, 0.064, X4) * (1 - smooth(26, 40, np.abs(zf4 - 0))) * smooth(55, 72, Y4) * (1 - smooth(124, 138, Y4)) * k * head
        P[:, 1] += np.minimum(Y4 - 122, 0) * 0.34 / 1000 * w8; P[:, 2] += (zf4 - 0) * 0.10 / 1000 * w8
    return P


def fair_face(P, N, I, skinF, chin_y, head_z, rounds, nose_rounds=6):
    """The face's surface faired. TRELLIS left it lumpy at the scale of its triangles (2 to 3 mm), which the game's lights
    show as a faceted cheek, and the nostrils ragged. Every vertex that only skin faces use, on the front of the head (not
    the ears), is smoothed without shrinking (Taubin: half-way to its neighbours' mean, then 0.53 back, `rounds` times),
    which takes out lumps of that size and leaves the nose, lips and jaw where they are; the nose's underside gets six
    plain rounds more. New normals for what moved. Vertices are matched by position, so the texture's seams stay shut.
    Returns (P, N, the largest move in metres, how many vertices moved)."""
    _u, uid = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_inverse=True); uid = uid.ravel(); F = uid[I]; sF, oF = F[skinF], F[~skinF]
    pos = np.zeros((uid.max() + 1, 3)); pos[uid] = P; start = pos.copy()
    free = np.zeros(len(pos), bool); free[np.setdiff1d(np.unique(sF), np.unique(oF))] = True
    # (the visible surface has open edges where hidden triangles were culled: nostrils, the mouth's slit, round the baked
    # sunglasses. A vertex on one, or next to one, stays: smoothing slides an open edge along itself, 15 mm in one place)
    ed = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1); ue, ec = np.unique(ed, axis=0, return_counts=True)
    rim = np.zeros(len(pos), bool); rim[ue[ec == 1].ravel()] = True; near = rim.copy(); near[ue[rim[ue].any(1)].ravel()] = True; free &= ~near
    X = np.abs(pos[:, 0]); Y = pos[:, 1] - chin_y; z = pos[:, 2]
    w = free * smooth(head_z + 0.02, head_z + 0.055, z) * smooth(-0.02, 0.0, Y) * (1 - smooth(0.066, 0.078, X) * (z < head_z + 0.05))
    f0 = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]]); v0 = np.zeros_like(pos)
    for k in range(3): np.add.at(v0, F[:, k], f0)
    v0 /= np.linalg.norm(v0, axis=1, keepdims=True) + 1e-20
    # (the nose's UNDERSIDE only, where the ragged nostrils are: plain smoothing pulls a surface in, and on the whole nose
    # it shortened the nose by 15 mm)
    wn = w * (v0[:, 1] < -0.15) * (X < 0.027) * smooth(0.062, 0.068, Y) * (1 - smooth(0.086, 0.092, Y)) * (z > head_z + 0.09)
    e = np.concatenate([sF[:, [0, 1]], sF[:, [1, 2]], sF[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); e = e[w[e[:, 0]] > 0]
    cnt = np.zeros(len(pos)); np.add.at(cnt, e[:, 0], 1); cnt = np.maximum(cnt, 1)[:, None]

    def lap():
        acc = np.zeros_like(pos); np.add.at(acc, e[:, 0], pos[e[:, 1]]); return acc / cnt - pos
    for _ in range(rounds):
        pos += 0.5 * w[:, None] * lap(); pos -= 0.53 * w[:, None] * lap()
    for _ in range(nose_rounds):                # (the same non-shrinking pair of steps: plain smoothing pulled the nose's base up 5 mm)
        pos += 0.5 * wn[:, None] * lap(); pos -= 0.53 * wn[:, None] * lap()
    fn = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]]); vn = np.zeros_like(pos)
    for k in range(3): np.add.at(vn, F[:, k], fn)
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20; m = (w > 0)[uid]
    m &= (np.linalg.norm(pos - start, axis=1) > 1e-5)[uid] | (rounds > 0)
    P2 = P.copy(); N2 = N.copy(); P2[m] = pos[uid[m]]; N2[m] = vn[uid[m]]; d = np.linalg.norm(pos - start, axis=1)
    return P2.astype(P.dtype), N2.astype(N.dtype), float(d.max()), int((d > 1e-4).sum())


# The face's own texture. P5's atlas is thousands of tiny charts at about a texel a millimetre: it cannot hold a lip line or
# a brow, and it does not survive simplification, so HD and Low had only a colour per vertex and no face to speak of. The
# face (forehead to chin, 66 degrees each way from straight ahead) is unrolled here from a cylinder about the head's
# vertical axis into one clean chart; its colours are carried over from the healed atlas and the paint goes on at the new
# resolution. One chart survives simplification, so every tier wears it.
FACE_TH = 1.15; WHITE_UV = (0.025, 0.975)


def face_chart(P, N, I, skinF, chin_y, head_z, top_y):
    """which faces go on the face's texture: skin, inside the chart's angle and height, facing outward from the axis (not
    the undersides of the chin and the nose, which a cylinder cannot unroll)"""
    v = P[I]; t = np.arctan2(v[..., 0], v[..., 2] - head_z); c = v.mean(1); fn = N[I].sum(1); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    tc = np.arctan2(c[:, 0], c[:, 2] - head_z); rad = np.stack([np.sin(tc), np.zeros(len(tc)), np.cos(tc)], 1)
    return skinF & (np.abs(t) < FACE_TH).all(1) & (v[..., 1] > chin_y - 0.012).all(1) & (v[..., 1] < top_y).all(1) & (c[:, 2] > head_z + 0.03) & ((fn * rad).sum(1) > 0.18)


def chart_uv(P, chin_y, head_z, top_y):
    """a point on the head to the face's texture (u across the face, v down from above the hairline to under the chin)"""
    t = np.arctan2(P[:, 0], P[:, 2] - head_z)
    return np.stack([0.5 + 0.47 * t / FACE_TH, 0.02 + 0.90 * (top_y - P[:, 1]) / (top_y - (chin_y - 0.012))], 1).astype(np.float32)


# The owner's photos projected onto the head. The head's shape is fitted to the photos by measurement (photo_warp), so a
# point of the face lands where it is on the photo, within a couple of millimetres: each texel of the face's own texture
# takes its colour from the front photo where it faces the front, from the profile photo where it faces the side (mirrored
# for the left side: the face is near enough symmetric), blended by how squarely it faces each, where the photo saw it
# (a depth test against the head itself) and where the photo shows skin (not hair, not the profile's sunglasses, not the
# stud). The photos' own scale and place: the front photo's eye line to chin is 242 px for the model's 112 mm, its chin at
# row 572, the face's middle at column 335; the profile's is 340 px, its chin at row 830, the nose's tip at column 898.
PHOTO_FRONT = ('Chad_Original_Front.png', 112 / 242, 335, 572)
PHOTO_SIDE = ('Chad_Profile_Sunglasses.png', 112 / 340, 898, 830)


def photo_project(img, pos, nrm, P, I, chin_y, head_z, refs, strength=0.92, gain=0.935, nose_z=0.1144, top_mm=148, notes=None, mask=None, fade=True, detail_from=None):
    """the photos onto `img` (texels at `pos` with normals `nrm`), in place. Every weight is soft, so nothing has an edge:
    how squarely a texel faces each camera, whether the camera saw it (a depth test, eased over 2.5 mm), whether the photo
    shows skin there (the photo's skin mask blurred over a millimetre), the ear left out softly. In the middle of the face
    (up to 35 degrees each way) the photo's own colour goes on; toward the sides (from 55 degrees) only its fine detail,
    its colour divided by its own 8 mm average, multiplied onto the model's skin, so the projected cheek meets the rest of
    the head's skin with no step. `fade`: the face's own chart (whose edge then blends to the atlas); off for the atlas"""
    from PIL import Image
    from scipy import ndimage as ndi
    skinlike = lambda c: (c.mean(-1) > 62) & (c.mean(-1) < 238) & (c[..., 0] > c[..., 1] + 12) & (c[..., 0] > c[..., 2] + 22)      # (not the shirt's white, the jacket, the hair, the stud)

    def load(name, mm, delight, fill_box=None):
        """the photo with its broad shading taken out in part (divided by a 20 mm blur of its brightness against the skin's
        median, to the power `delight`: the game lights the head itself; at 6 mm it took the lips' own colour for shade and
        paled them), its skin mask softened, and its 8 mm average"""
        A = np.asarray(Image.open(os.path.join(refs, name)).convert('RGB')).astype(np.float32); L = A.mean(-1); sk = skinlike(A); skf = sk.astype(np.float32)
        sg = 20.0 / mm; num = ndi.gaussian_filter(L * skf, sg); den = ndi.gaussian_filter(skf, sg)
        shade = np.where(den > 0.2, num / np.maximum(den, 1e-3), np.median(L[sk])) / np.median(L[sk]); A = A / np.clip(shade, 0.45, 1.6)[..., None] ** delight
        s8 = 8.0 / mm; d8 = ndi.gaussian_filter(skf, s8); lp = np.stack([ndi.gaussian_filter(A[..., k] * skf, s8) for k in range(3)], -1) / np.maximum(d8, 1e-3)[..., None]
        if fill_box is not None:
            # the profile's sunglasses' arm: in its band the non-skin pixels are filled from the skin round them (a 4 mm
            # normalized blur), so the model's skin under its own arm takes the skin's colour, not a hole
            (r0, r1), (c0, c1) = fill_box; box = np.zeros_like(skf); box[max(int(r0), 0):int(r1), max(int(c0), 0):int(c1)] = 1; s4 = 4.0 / mm
            d4 = ndi.gaussian_filter(skf, s4); fillc = np.stack([ndi.gaussian_filter(A[..., k] * skf, s4) for k in range(3)], -1) / np.maximum(d4, 1e-3)[..., None]
            m = (box > 0) & ~sk & (d4 > 0.08); A[m] = fillc[m]; lp[m] = fillc[m]; skf = np.maximum(skf, m.astype(np.float32))
        return A, ndi.gaussian_filter(skf, 1.0 / mm), lp
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; Ymm = (y - chin_y) * 1000; nx, nz = nrm[..., 0], nrm[..., 2]; zr = (z - nose_z) * 1000
    head = I[P[I].mean(1)[:, 1] > chin_y - 0.06]
    acc = {k: (np.zeros_like(img), np.zeros_like(img), np.zeros(img.shape[:2], np.float32)) for k in ('f', 's')}      # colour, detail, weight

    def zbuf(u, v, depth, W, H):
        zb = np.full((H, W, 1), -np.inf, np.float32); raster_colour(zb, np.stack([u / W, v / H], 1), head, depth[:, None].astype(np.float32), depth=depth.astype(np.float32)); return zb[..., 0]

    def sample(A, u, v):
        A = A if A.ndim == 3 else A[..., None]
        return np.stack([ndi.map_coordinates(A[..., k], [v - 0.5, u - 0.5], order=1, mode='nearest') for k in range(A.shape[-1])], -1)

    def add(key, A, skw, lp, u, v, dz, facing, extra=1.0, any_w=None):
        H, W = A.shape[:2]; c = sample(A, u, v); sk_ = sample(skw, u, v)[..., 0]
        if any_w is not None: sk_ = np.maximum(sk_, any_w)          # (where any of the photo is taken, hair included)
        w = facing * smooth(-0.0040, -0.0015, dz) * sk_ * extra * (u > 0) * (u < W) * (v > 0) * (v < H)
        det = np.clip(c / np.maximum(sample(lp, u, v), 1.0), 0.72, 1.32); cc, dd, ww = acc[key]; cc += w[..., None] * c; dd += w[..., None] * det; ww += w
    # front
    name, mm, cx, cy = PHOTO_FRONT; A, skw, lp = load(name, mm, 0.5); H, W = A.shape[:2]
    u = cx + x * 1000 / mm; v = cy - Ymm / mm; zb = zbuf(cx + P[:, 0] * 1000 / mm, cy - (P[:, 1] - chin_y) * 1000 / mm, P[:, 2], W, H)
    temple_f = smooth(0.050, 0.060, np.abs(x)) * smooth(-0.004, 0.010, z - head_z) * (1 - smooth(0.070, 0.086, z - head_z)) * smooth(124, 131, Ymm)
    add('f', A, skw, lp, u, v, z - ndi.map_coordinates(zb, [v - 0.5, u - 0.5], order=0, mode='nearest'), smooth(0.25, 0.7, nz), 1 - temple_f)
    # the profile, for the right side and mirrored for the left; not the ear (the photo's folds do not land on the model's ear
    # well: it keeps its own colour), and the hair where the model's skin should carry it (the temple above the arm)
    name, mm, cx, cy = PHOTO_SIDE; A, skw, lp = load(name, mm, 0.75, ((cy - 141 / mm, cy - 108 / mm), (cx - 150 / mm, cx - 44 / mm))); H, W = A.shape[:2]
    ear = smooth(-182, -174, zr) * (1 - smooth(-128, -118, zr)) * smooth(68, 76, Ymm) * (1 - smooth(126, 134, Ymm)) * smooth(0.050, 0.058, np.abs(x))      # (down to the lobe, 72 mm up: lower, the neck under the ear kept the base's colour, a light seam)
    # (and the temples, which face_paint gives the hair's colour down to the sunglasses' arm, as the profile photo has them)
    temple = smooth(0.050, 0.060, np.abs(x)) * smooth(-0.004, 0.010, z - head_z) * (1 - smooth(0.070, 0.086, z - head_z)) * smooth(124, 131, Ymm)
    temple = np.maximum(temple, smooth(0.044, 0.054, np.abs(x)) * smooth(136, 142, Ymm) * smooth(0.0, 0.012, z - head_z))      # (above the frame's top corner)
    # the sideburn: in front of the ear the profile photo's hair is taken as it is (its own shape and fading edge), not
    # rejected as not skin
    sideburn = smooth(0.050, 0.058, np.abs(x)) * smooth(-136, -128, zr) * (1 - smooth(-112, -102, zr)) * smooth(86, 98, Ymm) * (1 - smooth(122, 128, Ymm))
    temple = np.maximum(temple, (1 - smooth(-0.052, -0.036, z - head_z)) * smooth(24, 34, Ymm) * (1 - smooth(0.068, 0.084, np.abs(x))))      # (the nape)
    for sg in (-1.0, 1.0):
        u = cx + (z - nose_z) * 1000 / mm; v = cy - Ymm / mm; zb = zbuf(cx + (P[:, 2] - nose_z) * 1000 / mm, cy - (P[:, 1] - chin_y) * 1000 / mm, sg * P[:, 0], W, H)
        add('s', A, np.maximum(skw, 0.0), lp, u, v, sg * x - ndi.map_coordinates(zb, [v - 0.5, u - 0.5], order=0, mode='nearest'), smooth(0.3, 0.75, sg * nx), (1 - ear) * (1 - temple), any_w=sideburn)
    (cf, df, wf), (cs, ds, ws) = acc['f'], acc['s']
    # the profile photo's colour brought to the front's, from the texels both see well (the cheeks): per channel
    both = (wf > 0.3) & (ws > 0.3); g_side = np.ones(3, np.float32)
    if both.sum() > 200:
        g_side = np.clip((cf[both] / wf[both][:, None]).mean(0) / np.maximum((cs[both] / ws[both][:, None]).mean(0), 1), 0.8, 1.25)
        if notes is not None: notes['photo_side_gain' if fade else 'photo_side_gain_atlas'] = [round(float(g), 3) for g in g_side]
    wt = wf + ws; colour = (cf + cs * g_side) / np.maximum(wt, 1e-6)[..., None] * gain; detail = (df + ds) / np.maximum(wt, 1e-6)[..., None]
    th = np.abs(np.arctan2(x, z - head_z)); full = (1 - smooth(np.radians(detail_from), np.radians(detail_from + 20), th))[..., None] if detail_from else np.ones_like(th)[..., None]
    a = np.clip(wt, 0, 1) * ((1 - smooth(np.radians(60), np.radians(66), th)) if fade else 1.0) * (1 - smooth(top_mm - 10, top_mm, Ymm)) * smooth(-26, -16, Ymm) * strength
    if mask is not None: a = a * mask
    img0 = img.copy(); img[...] = img * (1 - a[..., None]) + (full * colour + (1 - full) * img * detail) * a[..., None]
    if notes is not None: notes['photo_texels' if fade else 'photo_texels_atlas'] = int((a > 0.5).sum())
    # what the projection did to the skin's colour where it took (its own colour against the model's), for the skin it did
    # not reach to be brought to the same tone
    m = a > 0.6
    return np.clip(img[m].mean(0) / np.maximum(img0[m].mean(0), 1), 0.75, 1.3) if m.sum() > 500 else np.ones(3)


def face_texture(T, P, UVold, UVnew, I, base, paint, chin_y, head_z, top_y, N=None):
    """the face's texture, T pixels square: each texel takes its colour from where its point on the head was in the healed
    atlas, then `paint(image, places)` puts the marks on. A white block in the bottom left corner is where the rest of a
    vertex-coloured body points its UVs (texture times vertex colour, in one material). With `N`, `paint` is given each
    texel's normal too: paint(image, places, normals). Returns the RGB image."""
    from scipy import ndimage as ndi
    both = np.full((T, T, 8), np.nan, np.float32); far = np.hypot(P[:, 0], P[:, 2] - P[I].reshape(-1, 3)[:, 2].min())       # (distance out from the head's axis, near enough)
    raster_colour(both, UVnew, I, np.concatenate([P, UVold, N if N is not None else np.zeros_like(P)], 1).astype(np.float32), depth=far.astype(np.float32)); pos, uvo, nrm = both[..., :3], both[..., 3:5], both[..., 5:]
    on = ~np.isnan(pos[..., 0]); _d, idx = ndi.distance_transform_edt(~on, return_indices=True); pos = pos[idx[0], idx[1]]; uvo = uvo[idx[0], idx[1]]; nrm = nrm[idx[0], idx[1]]
    nrm = np.stack([ndi.gaussian_filter(nrm[..., k], T / 2048 * 3) for k in range(3)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True) + 1e-9
    # Each texel's place for the paint. Its height and its angle round the head are the chart's own (chart_uv, inverted): exact
    # everywhere, the gaps between the chart's pieces included. Taken from the triangles instead, the texels in those gaps
    # (the mouth's slit, the nostrils) copy a neighbour's place, and a line painted by height, like the mouth's, zigzags
    # across them. Only the distance out from the axis comes from the triangles, smoothed
    vv, uu = np.mgrid[0:T, 0:T]; yy = top_y - ((vv + 0.5) / T - 0.02) / 0.90 * (top_y - (chin_y - 0.012)); th = ((uu + 0.5) / T - 0.5) / 0.47 * FACE_TH
    rr = ndi.gaussian_filter(np.hypot(pos[..., 0], pos[..., 2] - head_z), T / 2048 * 4)
    pos = np.stack([rr * np.sin(th), yy, head_z + rr * np.cos(th)], -1).astype(np.float32)
    Hb, Wb = base.shape[:2]; co = [uvo[..., 1] * Hb - 0.5, uvo[..., 0] * Wb - 0.5]
    img = np.stack([ndi.map_coordinates(base[..., k].astype(np.float32), co, order=1, mode='nearest') for k in range(3)], -1)
    # (the atlas gives every triangle its own slightly different tone, a mosaic at this size: blurred over about a
    # millimetre, which the chart's one continuous surface allows, before the paint goes on sharp)
    # (only the chart's own texels go into the blur; the texels between its pieces then take their nearest neighbour's)
    sg = T / 2048 * 7; den = ndi.gaussian_filter(on.astype(np.float32), sg)
    img = np.stack([ndi.gaussian_filter(img[..., k] * on, sg) for k in range(3)], -1) / np.maximum(den, 1e-4)[..., None]; img = img[idx[0], idx[1]]
    paint(img, pos) if N is None else paint(img, pos, nrm)
    img[int(0.95 * T):, :int(0.05 * T)] = 255
    return np.clip(img, 0, 255).astype(np.uint8)


def repair_texture(img_bytes, UV, I, P, hair_I, glasses_I, skin_I, stubble, chin_y, head_z, line=None, brows=0.0, brow_y=None, mouth=0.0, skin_to=None, jaw=0.0, nostrils=(), uv_dark=None, N=None, photo=0.0, refs=None):
    """P5's atlas made fit for the game. Returns (WebP bytes, the share of texels in use, notes, the healed atlas before
    the paint with its unused texels filled, the cheek's colour): the last two are what the face's own texture is made from."""
    from PIL import Image
    from scipy import ndimage as ndi
    im = Image.open(io.BytesIO(img_bytes)).convert('RGB'); W, H = im.size
    A = np.asarray(im).copy(); notes = {}; base = A; skin_col = np.array([170, 115, 90], np.float32)
    cov = raster_mask(UV, I, W, H)
    if len(hair_I):
        # the hair that can be SEEN is near black in P5's texture (sRGB mean 15, 9, 9: its colour pass averaged over the
        # hidden walls too), which the game draws as a black cap. Lifted to the photos' dark brown with lighter curls:
        # lightness to the power 0.51, tinted (the darkest stay dark, the top tenth reaches about 110, 75, 57)
        hm = raster_mask(UV, hair_I, W, H)
        L = (A[hm].astype(np.float32).mean(1) / 255) ** 0.51
        # (and its contrast halved about the median: lifted whole, the texture's dark and light patches read as camouflage)
        Lm = float(np.median(L)); L = (Lm + (L - Lm) * 0.5) * 0.92; notes['hair_lum'] = round(Lm * 0.92, 3)
        A[hm] = np.clip(L[:, None] * HAIR_TINT * 255, 0, 255).astype(np.uint8)
    if len(skin_I):
        c = P[skin_I].mean(1); uvc = UV[skin_I].mean(1)
        cheek = (c[:, 1] > chin_y + 0.035) & (c[:, 1] < chin_y + 0.085) & (c[:, 2] > head_z + 0.08) & (np.abs(c[:, 0]) > 0.025) & (np.abs(c[:, 0]) < 0.06)
        px = A[np.clip((uvc[cheek, 1] * H).astype(int), 0, H - 1), np.clip((uvc[cheek, 0] * W).astype(int), 0, W - 1)].astype(np.float32)
        skin_col = np.median(px, 0) if len(px) else np.array([170, 115, 90], np.float32); notes['cheek_srgb'] = [int(x) for x in skin_col]
        if len(glasses_I):
            # The baked sunglasses painted as skin, each point in the colour of the clean skin nearest it on the head (the
            # dozen nearest faces that are not dark): with separate frames worn over them nothing dark shows round the new
            # pair, and what is left of the baked temple arms reads as the head's own surface
            from scipy.spatial import cKDTree
            pxa = A[np.clip((uvc[:, 1] * H).astype(int), 0, H - 1), np.clip((uvc[:, 0] * W).astype(int), 0, W - 1)].astype(np.float32)
            good = pxa.mean(1) > 0.72 * skin_col.mean(); tree = cKDTree(c[good]); gv = np.unique(glasses_I)
            _d, ii = tree.query(P[gv], k=12); colv = np.zeros((len(P), 3), np.float32); colv[gv] = pxa[good][ii].mean(1)
            healed = A.astype(np.float32); raster_colour(healed, UV, glasses_I, colv)
            gm = raster_mask(UV, glasses_I, W, H); A[gm] = np.clip(healed[gm], 0, 255).astype(np.uint8)
            # and the dark texels the pair left on the skin beside it (the nose pads on the bridge of the nose, the arms'
            # edges along the temples), the same way
            near = skin_I[((np.abs(c[:, 0]) < 0.024) & (c[:, 1] > chin_y + 0.08) & (c[:, 1] < chin_y + 0.14) & (c[:, 2] > head_z + 0.10)) |
                          ((np.abs(c[:, 0]) > 0.058) & (c[:, 1] > chin_y + 0.092) & (c[:, 1] < chin_y + 0.145) & (c[:, 2] > head_z - 0.002) & (c[:, 2] < head_z + 0.112))]
            if len(near):
                nv = np.unique(near); _d, ii = tree.query(P[nv], k=12); colv[nv] = pxa[good][ii].mean(1)
                healed = A.astype(np.float32); raster_colour(healed, UV, near, colv)
                dark = raster_mask(UV, near, W, H) & (A.astype(np.float32).mean(2) < 0.66 * skin_col.mean())
                A[dark] = np.clip(healed[dark], 0, 255).astype(np.uint8); notes['healed_texels'] = int(dark.sum())
        if skin_to is not None:
            # the skin's tone brought to the photo's (its cheek: 203, 137, 120; the model's was darker and less pink): one
            # gain a channel over every skin texel, so the neck, ears and hands go with the face
            gain = np.asarray(skin_to, np.float32) / skin_col; sm_ = raster_mask(UV, np.concatenate([skin_I, glasses_I]), W, H)
            A[sm_] = np.clip(A[sm_] * gain, 0, 255).astype(np.uint8); notes['skin_gain'] = [round(float(g), 3) for g in gain]; skin_col = np.asarray(skin_to, np.float32)
        # the paint (hairline, mouth, brows, stubble), by each texel's own place on the head
        head = np.concatenate([skin_I, glasses_I]); head = head[P[head].mean(1)[:, 1] > chin_y - 0.06]; ca = P[I].mean(1)
        browF = I[(np.abs(ca[:, 0]) < 0.07) & (ca[:, 1] > brow_y - 0.008) & (ca[:, 1] < brow_y + 0.018) & (ca[:, 2] > head_z + 0.06)] if brow_y is not None else I[:0]
        base = A.copy(); pos = texel_places(UV, np.concatenate([head, browF]), P, W, H)
        face_paint(A, pos, raster_mask(UV, head, W, H), raster_mask(UV, browF, W, H), skin_col, notes, chin_y, head_z, line, brow_y, stubble, brows, mouth, jaw=jaw, nostrils=nostrils)
        if photo > 0 and N is not None:
            # the photos on the atlas too, where the face's own chart does not reach: the sides of the head, the ears, the neck.
            # (The atlas is what the Ultra body draws there, and what HD and Low take their vertex colours from)
            # (only texels that are skin-coloured now: the other pass classed a few of the collar's faces as skin by mistake, and
            # the photo's neck would land on them)
            Af0 = A.astype(np.int32); hm_ = raster_mask(UV, head, W, H) & (Af0.mean(-1) > 70) & (Af0[..., 0] > Af0[..., 2] + 18); nr = np.full((H, W, 3), np.nan, np.float32); raster_colour(nr, UV, head, N.astype(np.float32)); nr = np.nan_to_num(nr)
            nr /= np.linalg.norm(nr, axis=-1, keepdims=True) + 1e-9; Af = A.astype(np.float32)
            ys_, xs_ = np.where(hm_); y0, y1, x0, x1 = ys_.min(), ys_.max() + 1, xs_.min(), xs_.max() + 1; sub = Af[y0:y1, x0:x1]
            sub0 = sub.copy(); tone = photo_project(sub, pos[y0:y1, x0:x1], nr[y0:y1, x0:x1], P, I, chin_y, head_z, refs, strength=photo, notes=notes, mask=hm_[y0:y1, x0:x1], fade=False)
            Af[y0:y1, x0:x1] = sub
            # the skin the photos did not reach (the ears, the back of the neck, the hands) to the projected skin's tone
            took = np.zeros(Af.shape[:2], bool); took[y0:y1, x0:x1] = np.abs(sub - sub0).sum(-1) > 6
            rest = raster_mask(UV, skin_I, W, H) & ~took & (Af.mean(-1) > 60); Af[rest] = Af[rest] * tone; notes['photo_tone'] = [round(float(t_), 3) for t_ in tone]
            A = np.clip(Af, 0, 255).astype(np.uint8)
            face_paint(A, pos, hm_, raster_mask(UV, browF, W, H), skin_col, notes, chin_y, head_z, None, brow_y, 0.0, brows, 0.0)
    # every texel that no visible triangle covers, from the nearest covered one: the atlas is thousands of tiny charts on a
    # background of other colours, which bleeds onto the suit as pale specks at the charts' edges and in the mip levels
    _, idx = ndi.distance_transform_edt(~cov, return_indices=True)
    out = A[idx[0], idx[1]]; base = base[idx[0], idx[1]]
    if uv_dark is not None:
        # the nostril caps' patch: dark inside to shadowed skin at 20 px (and on out to 40, for the mip levels)
        cx_, cy_ = int(uv_dark[0] * W), int(uv_dark[1] * H); yy_, xx_ = np.mgrid[-40:41, -40:41]; g_ = smooth(5.0, 15.0, np.hypot(xx_, yy_))[..., None]
        patch = np.clip(NOSTRIL * (1 - g_) + skin_col * 0.8 * g_, 0, 255).astype(np.uint8); out[cy_ - 40:cy_ + 41, cx_ - 40:cx_ + 41] = patch; base[cy_ - 40:cy_ + 41, cx_ - 40:cx_ + 41] = patch
    buf = io.BytesIO(); Image.fromarray(out).save(buf, 'WEBP', quality=92, method=6)
    return buf.getvalue(), float(cov.mean()), notes, base, skin_col


# ------------------------------------------------------------------------------------------------ sunglasses
def nostril_caps(pieces, chin_y, head_z, uv_dark, uv_r):
    """The nostrils closed. In the visible surface each nostril is a HOLE with a ragged rim (what was inside it was culled as
    hidden), and through it the game shows the dark inside of the head as jagged triangles. The rim of every hole under
    the nose is smoothed along itself (three rounds: each rim vertex half-way to its two rim neighbours' mean) and capped
    2 mm inside with a fan of triangles. The caps join the skin (so the face's chart takes them like any skin). Their atlas
    UVs are a spare patch at `uv_dark`, `uv_r` in radius, which the texture's repair fills with a nostril: dark at its
    middle, shadowed skin at its edge. A real nostril (a hole to one side of the middle, over 2.5 mm in radius) has its
    cap's middle on the patch's middle; any other hole (the gap under the nose's tip, slivers) sits wholly on the patch's
    edge and is shadowed skin. Returns the real nostrils' centres and radii, for the paint."""
    offs = np.cumsum([0] + [len(p['P']) for p in pieces]); allP = np.concatenate([p['P'] for p in pieces]).astype(np.float64)
    _u, uid = np.unique(np.round(allP / 2e-5).astype(np.int64), axis=0, return_inverse=True); uid = uid.ravel()
    F = np.concatenate([uid[p['I'].astype(np.int64) + offs[k]] for k, p in enumerate(pieces)]); pos = np.zeros((uid.max() + 1, 3)); pos[uid] = allP
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); _k, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True); be = e[cnt[inv.ravel()] == 1]
    Y = (pos[:, 1] - chin_y) * 1000; X = np.abs(pos[:, 0]) * 1000; zf = (pos[:, 2] - head_z) * 1000
    zone = (X < 24) & (Y > 64) & (Y < 92) & (zf > 100); be = be[zone[be[:, 0]] & zone[be[:, 1]]]
    nxt = {}
    for a_, b_ in be: nxt.setdefault(int(a_), []).append(int(b_))
    fnrm = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]]); vn = np.zeros_like(pos)
    for k in range(3): np.add.at(vn, F[:, k], fnrm)
    used, loops = set(), []
    for a_, b_ in be:
        a_, b_ = int(a_), int(b_)
        if (a_, b_) in used: continue
        loop, cur, closed = [a_], a_, False
        for _ in range(200):
            cand = [n for n in nxt.get(cur, []) if (cur, n) not in used]
            if not cand: break
            used.add((cur, cand[0]))
            if cand[0] == a_: closed = True; break
            loop.append(cand[0]); cur = cand[0]
        if closed and len(loop) >= 3:
            per = float(np.linalg.norm(pos[loop] - pos[np.roll(loop, -1)], axis=1).sum())
            if 0.008 < per < 0.09: loops.append(loop)
    caps, moved = [], np.zeros(len(pos), bool); P2, I2, U2 = [], [], []
    for loop in loops:
        L = np.array(loop)
        for _ in range(3): pos[L] = 0.5 * pos[L] + 0.25 * (pos[np.roll(L, 1)] + pos[np.roll(L, -1)])
        moved[L] = True; n_out = vn[L].sum(0); n_out /= np.linalg.norm(n_out) + 1e-20; c = pos[L].mean(0) - n_out * 0.002
        base = sum(len(q) for q in P2); P2.append(np.concatenate([pos[L], c[None]])); m = len(L)
        I2.append(np.array([[base + (k + 1) % m, base + k, base + m] for k in range(m)]))        # (the rim edge runs a to b in its face: the cap takes it b to a)
        rad = float(np.linalg.norm(pos[L] - pos[L].mean(0), axis=1).max()); real = abs(c[0]) > 0.005 and rad > 0.0025
        ang = np.linspace(0, 2 * np.pi, m, endpoint=False); ring = np.asarray(uv_dark) + uv_r * 0.92 * np.stack([np.cos(ang), np.sin(ang)], 1)
        U2.append(np.concatenate([ring, [np.asarray(uv_dark) if real else ring[0]]]))
        if real: caps.append((c + n_out * 0.002, rad))
    if not P2: return []
    for k, p in enumerate(pieces):                              # the smoothed rims, back into every piece that holds a copy
        u = uid[offs[k]:offs[k + 1]]; m_ = moved[u]
        if m_.any(): p['P'] = p['P'].copy(); p['P'][m_] = pos[u[m_]].astype(p['P'].dtype)
    skin = max((p for p in pieces if p['src_material']['name'] == 'Chad_Skin' and not p.get('baked_glasses')), key=lambda p: len(p['I']))
    Pc = np.concatenate(P2); Ic = np.concatenate(I2); nc = np.cross(Pc[Ic[:, 1]] - Pc[Ic[:, 0]], Pc[Ic[:, 2]] - Pc[Ic[:, 0]]); Nc = np.zeros_like(Pc)
    for k in range(3): np.add.at(Nc, Ic[:, k], nc)
    Nc /= np.linalg.norm(Nc, axis=1, keepdims=True) + 1e-20; o = len(skin['P'])
    skin['P'] = np.concatenate([skin['P'], Pc.astype(skin['P'].dtype)]); skin['N'] = np.concatenate([skin['N'], Nc.astype(skin['N'].dtype)])
    skin['UV'] = np.concatenate([skin['UV'], np.concatenate(U2).astype(skin['UV'].dtype)]); skin['I'] = np.concatenate([skin['I'], (Ic + o).astype(skin['I'].dtype)])
    return caps


def behind_x(o, tris, reach=0.04):
    """for each point: is one of the triangles between it and the head's middle plane (straight along x), within reach"""
    a, b_, c = tris[:, 0], tris[:, 1], tris[:, 2]; out = np.zeros(len(o), bool)
    v0, v1 = (b_ - a)[None, :, 1:], (c - a)[None, :, 1:]; den = v0[..., 0] * v1[..., 1] - v1[..., 0] * v0[..., 1]; den = np.where(np.abs(den) < 1e-14, 1e-14, den)
    for s_ in range(0, len(o), 256):
        q = o[s_:s_ + 256]; v2 = q[:, None, 1:] - a[None, :, 1:]
        u = (v2[..., 0] * v1[..., 1] - v1[..., 0] * v2[..., 1]) / den; v = (v0[..., 0] * v2[..., 1] - v2[..., 0] * v0[..., 1]) / den
        x = a[None, :, 0] + u * (b_ - a)[None, :, 0] + v * (c - a)[None, :, 0]; gap = (q[:, None, 0] - x) * np.sign(q[:, 0])[:, None]
        out[s_:s_ + 256] = ((u >= 0) & (v >= 0) & (u + v <= 1) & (gap > 0.0015) & (gap < reach)).any(1)
    return out


def wayfarer(cy, front_z, scale=1.0, side=None, back_z=None):
    """Black acetate wayfarers to the owner's photos, in the game frame (metres; +x his left, +z his front): two rounded,
    slightly top-heavy lenses each in its own rim, a bridge high between them with the nose showing under it, wings at
    the outer top corners with a silver rivet, thick temples back to the ears. `cy` the lenses' centre height,
    `front_z` the rims' front face. `side` = (z, x): how far out the head's surface is along the temples' line, so the
    arms run just outside it (over what is left of the baked arms) and end at `back_z`, at the top of the ear.
    Returns [{P, N, I, material}] (frame, lenses, rivets)."""
    s = scale
    lw, lh, rim, top, depth = 0.053 * s, 0.037 * s, 0.0042 * s, 0.0078 * s, 0.008 * s
    gap = 0.021 * s; cx = gap / 2 + rim + lw / 2                  # the lens's centre off the nose
    tilt, wrap = np.radians(10), np.radians(7)

    def loop(w, h, n=40, grow=0.0, grow_top=0.0):
        """a rounded shape, wider at the top (a superellipse whose half-width grows with height)"""
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        c, sn = np.cos(t), np.sin(t); ex = np.where(sn > 0, 6.0, 3.4)       # a straight top edge with square corners, a flat bottom with round ones
        x = np.sign(c) * np.abs(c) ** (2 / ex) * (w / 2 + grow); y = np.sign(sn) * np.abs(sn) ** (2 / ex) * (h / 2 + grow + np.where(sn > 0, grow_top, 0))
        x = x * (1 + 0.12 * (y / (h / 2)))                          # a trapezoid: wider at the brow than at the cheek
        return np.stack([x, y], 1)
    V, F = [], []

    def add(verts, faces):
        base = len(V); V.extend(verts); F.extend([[base + a, base + b_, base + c] for a, b_, c in faces])

    def rim_mesh(sign):
        inner, outer = loop(lw, lh), loop(lw, lh, grow=rim, grow_top=top - rim); n = len(inner)
        ring = lambda L, z: [[p[0], p[1], z] for p in L]
        vs = ring(outer, 0) + ring(inner, 0) + ring(outer, -depth) + ring(inner, -depth); fs = []
        for i in range(n):
            j = (i + 1) % n; o0, o1, i0, i1 = i, j, n + i, n + j; bo0, bo1, bi0, bi1 = 2 * n + i, 2 * n + j, 3 * n + i, 3 * n + j
            fs += [[o0, o1, i1], [o0, i1, i0], [bo0, bi1, bo1], [bo0, bi0, bi1], [o0, bo1, o1], [o0, bo0, bo1], [i0, i1, bi1], [i0, bi1, bi0]]
        return np.array(vs), fs, inner

    def place(v, sign):
        """a rim's own frame to the head: mirrored for his right, wrapped back at the outer side, tilted, moved out"""
        v = np.array(v, float).copy(); v[:, 0] *= sign
        cw, sw = np.cos(sign * wrap), np.sin(sign * wrap)
        x = v[:, 0] * cw + v[:, 2] * sw; z = -v[:, 0] * sw + v[:, 2] * cw; v[:, 0], v[:, 2] = x, z
        ct, st = np.cos(tilt), np.sin(tilt)
        y = v[:, 1] * ct - v[:, 2] * st; z = v[:, 1] * st + v[:, 2] * ct; v[:, 1], v[:, 2] = y, z
        return v + [sign * cx, cy, front_z - abs(cx) * np.sin(wrap) * 0.0]

    def box(c, half, yaw=0.0, taper=1.0):
        c = np.asarray(c, float); vs, fs = [], []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1): vs.append([sx * half[0], sy * half[1] * (taper if sz < 0 else 1), sz * half[2]])
        vs = np.array(vs); cs, sn = np.cos(yaw), np.sin(yaw)
        x = vs[:, 0] * cs + vs[:, 2] * sn; z = -vs[:, 0] * sn + vs[:, 2] * cs; vs[:, 0], vs[:, 2] = x, z
        q = lambda a, b_, c2, d: [[a, b_, c2], [a, c2, d]]
        fs = q(0, 1, 3, 2) + q(4, 6, 7, 5) + q(0, 4, 5, 1) + q(2, 3, 7, 6) + q(0, 2, 6, 4) + q(1, 5, 7, 3)
        return (vs + c).tolist(), fs
    frame_V, frame_F, lens_V, lens_F, riv_V, riv_F = [], [], [], [], [], []

    def into(Vl, Fl, vs, fs, flip=False):
        base = len(Vl); Vl.extend(np.asarray(vs).tolist()); Fl.extend([[base + (c if flip else a), base + b_, base + (a if flip else c)] for a, b_, c in fs])
    for sign in (1, -1):
        vs, fs, inner = rim_mesh(sign)
        into(frame_V, frame_F, place(vs, sign), fs, flip=sign < 0)
        n = len(inner); lv = [[0, 0, -depth * 0.45]] + [[p[0], p[1], -depth * 0.45] for p in inner]
        into(lens_V, lens_F, place(lv, sign), [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)], flip=sign < 0)
        # the wing at the outer top corner, the hinge block behind it, the temple back to the ear, the rivet
        ox = sign * (cx + lw / 2 + rim); wy = cy + lh * 0.30
        v, f = box([ox + sign * 0.0035 * s, wy, front_z - 0.012 * s], [0.0045 * s, 0.0075 * s, 0.006 * s]); into(frame_V, frame_F, v, f)
        tx0 = ox + sign * 0.005 * s; tz0 = front_z - 0.016 * s
        if side is None:
            tz1 = front_z - 0.118 * s; tx1 = tx0 - sign * 0.004 * s
            mid = [(tx0 + tx1) / 2, wy - 0.002 * s, (tz0 + tz1) / 2]; ln = (tz0 - tz1) / 2
            v, f = box(mid, [0.0022 * s, 0.0065 * s, ln], yaw=np.arctan2(tx0 - tx1, tz0 - tz1) * 1.0, taper=0.6); into(frame_V, frame_F, v, f)
        else:
            # swept: eight stations from the hinge to the ear, a 3.6 mm slab 13.6 mm tall at the hinge and 8.8 at the ear,
            # its inner face 0.8 mm off the head's side (never inside the hinge's own line)
            zs = np.linspace(tz0, back_z, 8); u = (tz0 - zs) / (tz0 - back_z)
            xc = np.maximum(np.interp(zs, side[0], side[1]) + 0.0026, abs(tx0) - 0.003 * u); xc[0] = abs(tx0)
            hh = (0.0068 - 0.0024 * u) * s; yc = wy - 0.002 * s - 0.010 * u      # (down 10 mm toward the ear, as on the profile photo)
            vs = []
            for k in range(8): vs += [[sign * (xc[k] - 0.0018), yc[k] - hh[k], zs[k]], [sign * (xc[k] + 0.0018), yc[k] - hh[k], zs[k]], [sign * (xc[k] + 0.0018), yc[k] + hh[k], zs[k]], [sign * (xc[k] - 0.0018), yc[k] + hh[k], zs[k]]]
            fs = [[0, 1, 2], [0, 2, 3], [28, 30, 29], [28, 31, 30]]
            for k in range(7):
                for j in range(4):
                    a0, a1, b0, b1 = 4 * k + j, 4 * k + (j + 1) % 4, 4 * k + 4 + j, 4 * k + 4 + (j + 1) % 4
                    fs += [[a0, b0, b1], [a0, b1, a1]]
            into(frame_V, frame_F, vs, fs, flip=sign < 0)
        v, f = box([ox - sign * 0.004 * s, wy + 0.001 * s, front_z + 0.0006], [0.0022 * s, 0.0011 * s, 0.0008]); into(riv_V, riv_F, v, f)
    # the bridge: high between the rims, the nose showing under it
    v, f = box([0, cy + lh * 0.22, front_z - depth * 0.55], [gap / 2 + rim * 0.6, 0.0052 * s, depth * 0.42]); into(frame_V, frame_F, v, f)

    def prim(Vl, Fl, mat):
        Pm = np.array(Vl, float); Im = np.array(Fl, np.uint32)
        # flat normals (hard acetate edges): one vertex a corner
        Pf = Pm[Im].reshape(-1, 3); n = np.cross(Pm[Im[:, 1]] - Pm[Im[:, 0]], Pm[Im[:, 2]] - Pm[Im[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
        return {'P': Pf, 'N': np.repeat(n, 3, 0).astype(np.float32), 'COL': None, 'I': np.arange(len(Pf), dtype=np.uint32).reshape(-1, 3), 'material': mat}
    acetate = {'name': 'Chad_Glasses_BlackAcetate', 'pbrMetallicRoughness': {'baseColorFactor': [0.012, 0.012, 0.014, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.22}, 'doubleSided': True}
    lens = {'name': 'Chad_Glasses_SmokeLens', 'pbrMetallicRoughness': {'baseColorFactor': [0.02, 0.022, 0.027, 1], 'metallicFactor': 0.55, 'roughnessFactor': 0.1}, 'doubleSided': True}
    rivet = {'name': 'Chad_Glasses_BrassRivet', 'pbrMetallicRoughness': {'baseColorFactor': [0.86, 0.70, 0.38, 1], 'metallicFactor': 1.0, 'roughnessFactor': 0.3}, 'doubleSided': True}      # (the photos' are brass)
    return [prim(frame_V, frame_F, acetate), prim(lens_V, lens_F, lens), prim(riv_V, riv_F, rivet)]


# ------------------------------------------------------------------------------------------------ curl locks


def front_hairline(P, N, I, hairv, head_z):
    """the front hairline: the lowest hair in each 8 mm column across the forehead (22 columns from x = -0.088)"""
    hf = I[hairv[I].all(1)]; c = P[hf].mean(1); fn = N[hf].sum(1); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    front = (c[:, 2] > head_z + 0.045) & (fn[:, 2] > 0.15) & (np.abs(c[:, 0]) < 0.088)
    cols = np.floor((c[:, 0] + 0.088) / 0.008).astype(int); line = np.full(22, np.nan)
    for k in range(22):
        m = front & (cols == k)
        if m.sum() > 8: line[k] = np.percentile(c[m, 1], 6)
    ok = ~np.isnan(line); return np.interp(np.arange(22), np.arange(22)[ok], line[ok])


hairline_at = lambda line, x: np.interp(x, -0.088 + (np.arange(22) + 0.5) * 0.008, line)
# how far the PAINTED hairline comes down the forehead below the mesh's (the model's forehead is some 75 mm from the
# sunglasses to the hair at its middle, the photos' about 60), nothing at the temples
hairline_drop = lambda x: 0.024 * (1 - smooth(0.045, 0.07, np.abs(x)))


def lock_guides(P, N, I, hairv, line, chin_y, head_z, brow_y, count, seed=11):
    """Where the curls go. Each lock is a GUIDE: a path that leaves the hair's surface at a root, runs along the head
    (away from the crown, sagging with gravity, wandering a little) and stays on the surface it crosses. A quarter of
    them are the fringe: rooted along the front hairline and hanging down the forehead, stopping above the sunglasses.
    A guide that runs onto skin anywhere but the forehead ends there. Returns the locks' specs, fringe and the rest
    interleaved, so the first n of them are a fair thinner head of curls (the lower tiers)."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    head = np.where(P[:, 1] > chin_y + 0.02)[0]; tree = cKDTree(P[head]); Ph, Nh, Hh = P[head], N[head], hairv[head].astype(np.float64)

    def surf(q):
        d, ii = tree.query(q, k=6); w = 1 / (d + 1e-4); w /= w.sum(1, keepdims=True)
        p0 = (Ph[ii] * w[..., None]).sum(1); n0 = (Nh[ii] * w[..., None]).sum(1); n0 /= np.linalg.norm(n0, axis=1, keepdims=True) + 1e-12
        return p0, n0, ((q - p0) * n0).sum(1), (Hh[ii] * w).sum(1)
    unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
    hf = I[hairv[I].all(1)]; c = P[hf].mean(1); fn = unit(N[hf].sum(1))
    area = np.linalg.norm(np.cross(P[hf[:, 1]] - P[hf[:, 0]], P[hf[:, 2]] - P[hf[:, 0]]), axis=1) / 2
    top_y = float(np.percentile(c[:, 1], 99.5)); crown = np.array([0.0, top_y, head_z - 0.03]); down = np.array([0.0, -1.0, 0.0])
    # the fringe's roots: the band of hair just above the front hairline, more of them over the middle of the forehead
    front = (c[:, 2] > head_z + 0.045) & (fn[:, 2] > 0.15) & (np.abs(c[:, 0]) < 0.088)
    fringe_w = np.where(front & (c[:, 1] < hairline_at(line, c[:, 0]) + 0.018), area * (1 + 1.5 * (1 - smooth(0.03, 0.07, np.abs(c[:, 0])))), 0.0)
    rest_w = area * smooth(chin_y + 0.10, chin_y + 0.14, c[:, 1])
    # and the sides: the hair's lower edge over each ear, whose locks hang down over the ear's top and the sunglasses' arms
    # as the photos' do
    side_w = np.where((np.abs(c[:, 0]) > 0.068) & (c[:, 1] < chin_y + 0.17) & (c[:, 2] > head_z - 0.07) & (c[:, 2] < head_z + 0.06), area, 0.0)
    # and the nape: the back's lower edge, whose locks hang down the back of the neck to 30 mm above the chin, as on the
    # profile photo
    nape_w = np.where((c[:, 2] < head_z - 0.045) & (c[:, 1] < chin_y + 0.125) & (c[:, 1] > chin_y + 0.05) & (np.abs(c[:, 0]) < 0.08), area, 0.0)
    n_try = count * 3; n_fr = int(n_try * 0.30); n_sd = int(n_try * 0.20) if side_w.sum() > 0 else 0; n_np = int(n_try * 0.10) if nape_w.sum() > 0 else 0
    pick = np.concatenate([rng.choice(len(hf), n_fr, p=fringe_w / fringe_w.sum())] + ([rng.choice(len(hf), n_sd, p=side_w / side_w.sum())] if n_sd else []) + ([rng.choice(len(hf), n_np, p=nape_w / nape_w.sum())] if n_np else [])
                           + [rng.choice(len(hf), n_try - n_fr - n_sd - n_np, p=rest_w / rest_w.sum())])
    ix = np.arange(n_try); kind = np.where(ix < n_fr, 0, np.where(ix < n_fr + n_sd, 1, np.where(ix < n_fr + n_sd + n_np, 3, 2))); is_fr = (kind < 2) | (kind == 3)        # 0 the fringe, 1 the sides, 3 the nape, 2 the rest
    root, n_root = c[pick], fn[pick]
    # The photos' curls are big and LOOSE: a C or an S of one to two turns, 2 to 3 cm across, the strand a band about a
    # centimetre wide (lock_mesh draws it as a ribbon). Tight springs of 2 to 3 turns, 1.5 cm across, read as coils.
    R_ = rng.uniform(0.0095, 0.0150, n_try) * (1 - 0.3 * smooth(0.55, 0.85, np.abs(n_root[:, 0]))); rho = rng.uniform(0.0030, 0.0042, n_try); pitch = rng.uniform(0.024, 0.034, n_try)      # (smaller on the sides: the photo's hair lies close over the temples)
    turns = np.where(kind == 0, rng.uniform(0.9, 1.6, n_try), np.where(kind == 1, rng.uniform(1.2, 1.9, n_try), rng.uniform(0.8, 1.4, n_try))); L = turns * pitch
    sit = np.where(kind == 0, 0.55, np.where(kind == 1, -0.2, np.where(kind == 3, 0.15, rng.uniform(-0.15, 0.2, n_try) - 0.35 * smooth(0.55, 0.85, np.abs(n_root[:, 0]))))); lift = rng.uniform(0.0, 0.002, n_try)       # how far the coil's axis rides off the surface (of its radius): the fringe's on the forehead's skin; the rest half sunk into the shell, which is the photos' outline
    tang = lambda v, n: v - (v * n).sum(1, keepdims=True) * n
    flow = unit(tang(root - crown, n_root)); rnd = unit(tang(rng.normal(size=(n_try, 3)), n_root))
    d = np.where(is_fr[:, None], unit(tang(down + 0.22 * rng.normal(size=(n_try, 3)), n_root)), unit(tang(0.8 * flow + 0.6 * down + 0.75 * rnd, n_root)))
    ds = 0.0015; g = root - n_root * 0.002; path = [g.copy()]; alive = np.ones(n_try, bool); steps = np.zeros(n_try, int)
    for k in range(int(L.max() / ds) + 1):
        d = unit(d + 0.05 * down + 0.10 * rng.normal(size=(n_try, 3)))
        q = g + d * ds; p0, n0, sd, hair = surf(q); t = np.clip((k + 1) * ds / L, 0, 1)
        h = -0.002 + (sit * R_ + rho * 0.5 + 0.002) * smooth(0.0, 0.22, t) + lift * t
        q = q + n0 * np.maximum(h - sd, 0)[:, None] - n0 * (np.maximum(sd - h - 0.004, 0) * 0.5)[:, None]
        d = unit(d - n0 * np.minimum((d * n0).sum(1), 0)[:, None])
        forehead = (q[:, 2] > head_z + 0.05) & (np.abs(q[:, 0]) < 0.075); ears = (np.abs(q[:, 0]) > 0.055) & (q[:, 2] <= head_z + 0.085) & (q[:, 2] > head_z - 0.05)
        nape = (q[:, 2] < head_z - 0.035) & (np.abs(q[:, 0]) < 0.08) & (kind == 3)      # (ears and temples: on the profile photo the hair comes down to the sunglasses' arm in front of the ear)
        stop = ((k + 1) * ds >= L) | ((hair < 0.5) & ~forehead & ~ears & ~nape) | (forehead & (q[:, 1] < brow_y + 0.6 * R_ + 0.002)) | (q[:, 1] < chin_y + np.where(nape, 0.030, np.where(ears, 0.126, np.where(q[:, 2] > head_z - 0.04, 0.105, 0.075))))      # (over the ears the locks stop at the ear's top, 126 mm above the chin: on the profile photo the whole ear shows, the hair ending above and behind it)
        alive &= ~stop; g = np.where(alive[:, None], q, g); steps += alive; path.append(g.copy())
    path = np.stack(path, 1)
    specs = {0: [], 1: [], 2: [], 3: []}
    for i in range(n_try):
        if steps[i] * ds < 0.6 * L[i]: continue                     # cut short by an ear, the neck or the sunglasses: not a curl
        gp = path[i, :steps[i] + 1].copy()
        for _ in range(2): gp[1:-1] = (gp[:-2] + 2 * gp[1:-1] + gp[2:]) / 4
        lum = rng.uniform(0.20, 0.27) if rng.random() < 0.14 else rng.uniform(0.085, 0.17)     # (the photos' curls: near black, one lock in seven a lighter brown; lighter still, or more of them, read as ginger)
        specs[int(kind[i])].append({'guide': gp, 'n0': n_root[i], 'turns': float(turns[i] * steps[i] * ds / L[i]), 'R': float(R_[i]), 'rho': float(rho[i]),
                                      'hand': 1 if rng.random() < 0.5 else -1, 'phase': float(rng.uniform(0, 2 * np.pi)), 'lum': float(lum), 'fringe': bool(is_fr[i])})
    out, order = [], {0: 0, 3: 0, 6: 0, 1: 1, 5: 1, 8: 3}            # of every ten: three of the fringe, two of the sides, one of the nape, four of the rest
    while len(out) < count and any(specs.values()):
        want = order.get(len(out) % 10, 2); k_ = want if specs[want] else max(specs, key=lambda q_: len(specs[q_])); out.append(specs[k_].pop(0))
    return out, {'hairline_y': [round(float(line.min()), 3), round(float(line.max()), 3)], 'crown_y': round(top_y, 3), 'brow_y': round(float(brow_y), 3), 'fringe, sides and nape': sum(s_['fringe'] for s_ in out), 'locks': len(out)}


def hair_texture(W=256, H=1024, n=120, seed=3):
    """A strip of hair for the curl cards: about eighty strands running its length, each a thin wavy line (periodic along
    its length), denser in the middle so the card's edges are wisps; most a neutral brown-grey that the lock's vertex
    colour darkens, one in six a lighter, warmer highlight. RGBA, the alpha the strands' coverage. Returns uint8 (H, W, 4)."""
    rng = np.random.default_rng(seed); vv, uu = np.mgrid[0:H, 0:W].astype(np.float32); keep = np.ones((H, W), np.float32); col = np.zeros((H, W, 3), np.float32); wsum = np.zeros((H, W), np.float32)
    for _ in range(n):
        x0 = np.clip(0.5 + 0.22 * rng.normal(), 0.05, 0.95) * W; amp = rng.uniform(1.5, 7.0); f = rng.integers(1, 4); ph = rng.uniform(0, 2 * np.pi); wd = rng.uniform(1.0, 2.4)
        xc = x0 + amp * np.sin(2 * np.pi * f * vv / H + ph) + 2.0 * np.sin(2 * np.pi * (f + 2) * vv / H + 2 * ph)
        al = np.exp(-((uu - xc) / wd) ** 2) * rng.uniform(0.75, 1.0)
        hi = rng.random() < 0.22; c = np.array([1.14, 1.0, 0.88]) * rng.uniform(1.05, 1.32) if hi else np.array([1.0, 1.0, 1.0]) * rng.uniform(0.55, 0.95)      # (warmer than the rest but not orange)
        keep *= 1 - al; col += al[..., None] * c; wsum += al
    rgb = col / np.maximum(wsum, 1e-4)[..., None]; a = 1 - keep
    rgb = rgb * (0.35 + 0.65 * np.clip(a * 1.15, 0, 1))[..., None]      # (between the strands: shadow, for a card drawn solid)
    out = np.concatenate([np.clip(rgb * 0.95, 0, 1) * 255, np.clip(a * 1.15, 0, 1)[..., None] * 255], -1)
    return out.astype(np.uint8)


def lock_cards(specs, seg_turn, fat, tex_index, v_len=0.25, seed=5, center=None, opaque=True):
    """The curl locks as cards of hair: each lock's coil (as in lock_mesh) carries two crossed strips, the main one lying
    across the coil like a ribbon's turns and a narrower one at right angles for volume, textured with hair_texture (alpha
    tested: the strands' gaps are holes, the edges wisps), narrowing to the tip. A curl reads as a bundle of strands, not
    a tube, and costs four triangles a step where the tube cost eight. The cards' normals point out from `center` (the
    head's middle), three quarters of the way: lit by their own facing, the strips read as shavings; lit as one volume,
    the hair reads as a head of hair, the strands' texture carrying the detail."""
    rng = np.random.default_rng(seed); Ps, Ns, Us, Cs, Is = [], [], [], [], []; base = 0
    unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)

    def transport(T, u0):
        out = np.zeros_like(T); u = u0
        for k in range(len(T)): u = unit(u - (u @ T[k]) * T[k]); out[k] = u
        return out
    for s in specs:
        g = s['guide']; arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))])
        K = max(4, int(np.ceil(s['turns'] * seg_turn))) + 1; t = np.linspace(0, 1, K)
        gi = np.stack([np.interp(t * arc[-1], arc, g[:, a]) for a in range(3)], 1)
        T = unit(np.gradient(gi, axis=0)); U = transport(T, s['n0'] + 1e-3); V = np.cross(T, U)
        r = s['R'] * fat * smooth(0.0, 0.18, t) * (1 - 0.2 * t); th = s['phase'] + 2 * np.pi * s['turns'] * t * s['hand']
        c = gi + r[:, None] * (np.cos(th)[:, None] * U + np.sin(th)[:, None] * V)
        Tc = unit(np.gradient(c, axis=0)); out_ = np.cos(th)[:, None] * U + np.sin(th)[:, None] * V; A = unit(out_ - (out_ * Tc).sum(1, keepdims=True) * Tc); Bv = np.cross(Tc, A)
        hw = s['rho'] * fat * 3.0 * (0.65 + 0.35 * smooth(0.0, 0.12, t)) * (1 - 0.7 * smooth(0.45, 1.0, t))
        arcc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); v = rng.uniform(0, 0.5) + arcc / v_len
        lum = s['lum'] * 1.35 * (0.82 + 0.26 * t); col = np.clip(lum[:, None] * HAIR_TINT, 0, 1); col = np.where(col <= 0.04045, col / 12.92, ((col + 0.055) / 1.055) ** 2.4)
        for axis, nrm, k_w, u0 in ((Bv, A, 1.0, 0.0), (A, Bv, 0.55, 0.25)):
            L_ = c - axis * (hw * k_w)[:, None]; R_ = c + axis * (hw * k_w)[:, None]
            if center is not None:
                nrm = unit(0.75 * unit(c - center) + 0.25 * nrm * np.sign((nrm * (c - center)).sum(1, keepdims=True) + 1e-9))
            Ps.append(np.concatenate([L_, R_])); Ns.append(np.concatenate([nrm, nrm])); Cs.append(np.concatenate([col, col]))
            Us.append(np.concatenate([np.stack([np.full(K, u0), v], 1), np.stack([np.full(K, 1 - u0), v], 1)]))
            f = []
            for k in range(K - 1): f += [[k, K + k, K + k + 1], [k, K + k + 1, k + 1]]
            Is.append(np.array(f, np.uint32) + base); base += 2 * K
    # (opaque: cut out by the strands' alpha, the strips' ragged edges read as wood shavings; solid, each lock reads as a lock,
    # the texture's strands as its strands)
    mat = {'name': 'Chad_Hair_Cards', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.72, 'baseColorTexture': {'index': tex_index}}, 'doubleSided': True}
    if not opaque: mat.update(alphaMode='MASK', alphaCutoff=0.42)
    return [{'P': np.concatenate(Ps), 'N': np.concatenate(Ns).astype(np.float32), 'UV': np.concatenate(Us).astype(np.float32), 'COL': np.concatenate(Cs).astype(np.float32), 'I': np.concatenate(Is), 'material': mat}]


def lock_mesh(specs, sides, seg_turn, fat=1.0, tex_index=None, center=None, v_len=0.25, seed=5):
    """the locks as tubes: each a coil round its guide (the radius grown from nothing at the root), the strand thinning to
    a closed tip; smooth normals; a dark brown per lock, lighter toward the tip, one lock in six sun-lightened. With
    `tex_index` the tubes carry hair_texture (u round the strand, v along it: the strands' detail) and with `center` their
    normals point mostly out from the head's middle (lit as one volume of hair, not as separate noodles)"""
    Ps, Ns, Cs, Is, Us = [], [], [], [], []; base = 0; rng = np.random.default_rng(seed)
    unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)

    def transport(T, u0):
        out = np.zeros_like(T); u = u0
        for k in range(len(T)): u = unit(u - (u @ T[k]) * T[k]); out[k] = u
        return out
    al = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    for s in specs:
        g = s['guide']; arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))])
        K = max(4, int(np.ceil(s['turns'] * seg_turn))) + 1; t = np.linspace(0, 1, K)
        gi = np.stack([np.interp(t * arc[-1], arc, g[:, a]) for a in range(3)], 1)
        T = unit(np.gradient(gi, axis=0)); U = transport(T, s['n0'] + 1e-3); V = np.cross(T, U)
        r = s['R'] * fat * smooth(0.0, 0.18, t) * (1 - 0.2 * t); th = s['phase'] + 2 * np.pi * s['turns'] * t * s['hand']
        c = gi + r[:, None] * (np.cos(th)[:, None] * U + np.sin(th)[:, None] * V)
        # the strand's section is a flat oval, a band of hair: thin along the line out from the coil's axis, wide across it
        # (so the band lies on the coil like the turns of a ribbon)
        Tc = unit(np.gradient(c, axis=0)); out_ = np.cos(th)[:, None] * U + np.sin(th)[:, None] * V; A = unit(out_ - (out_ * Tc).sum(1, keepdims=True) * Tc); Bv = np.cross(Tc, A)
        rho = s['rho'] * fat * (0.7 + 0.3 * smooth(0.0, 0.12, t)) * (1 - 0.62 * smooth(0.55, 1.0, t)); thin, wide = (0.55, 1.55) if tex_index is None else (0.75, 1.9)
        ca, sa = np.cos(al)[None, :, None], np.sin(al)[None, :, None]
        ring = c[:, None, :] + rho[:, None, None] * (thin * ca * A[:, None, :] + wide * sa * Bv[:, None, :]); rad = unit(wide * ca * A[:, None, :] + thin * sa * Bv[:, None, :])
        P = np.concatenate([ring.reshape(-1, 3), [c[-1] + Tc[-1] * rho[-1] * 1.3]]); Nn = np.concatenate([rad.reshape(-1, 3), [Tc[-1]]])
        if center is not None: Nn = unit(0.45 * unit(P - center) + 0.55 * Nn)
        arcc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); v = rng.uniform(0, 0.5) + arcc / v_len
        Us.append(np.concatenate([np.stack([np.tile(np.arange(sides) / sides, K), np.repeat(v, sides)], 1), [[0.5, v[-1]]]]))
        # (the photos' curls catch the light on the outside of each turn, a caramel brown, and are near black inside: the
        # band's outer face lighter, its inner face darker)
        lum = s['lum'] * (0.82 + 0.26 * t) * (1.3 if tex_index is not None else 1.0); face_k = 0.78 + 0.62 * np.clip(np.cos(al), 0, None) ** 1.5
        col = np.clip(lum[:, None, None] * face_k[None, :, None] * HAIR_TINT[None, None, :], 0, 1).reshape(-1, 3); col = np.where(col <= 0.04045, col / 12.92, ((col + 0.055) / 1.055) ** 2.4)
        tipc = np.clip(lum[-1] * HAIR_TINT, 0, 1); tipc = np.where(tipc <= 0.04045, tipc / 12.92, ((tipc + 0.055) / 1.055) ** 2.4)
        C = np.concatenate([col, tipc[None]])
        f = []
        for k in range(K - 1):
            for j in range(sides):
                a0, a1, b0, b1 = k * sides + j, k * sides + (j + 1) % sides, (k + 1) * sides + j, (k + 1) * sides + (j + 1) % sides
                f += [[a0, a1, b1], [a0, b1, b0]]
        tip = K * sides
        for j in range(sides): f.append([(K - 1) * sides + j, (K - 1) * sides + (j + 1) % sides, tip])
        Ps.append(P); Ns.append(Nn); Cs.append(C); Is.append(np.array(f, np.uint32) + base); base += len(P)
    mat = {'name': 'Chad_Hair_Curls', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.6 if tex_index is None else 0.82}, 'doubleSided': False}
    out = {'P': np.concatenate(Ps), 'N': np.concatenate(Ns).astype(np.float32), 'COL': np.concatenate(Cs).astype(np.float32), 'I': np.concatenate(Is), 'material': mat}
    if tex_index is not None: mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': tex_index}; out['UV'] = np.concatenate(Us).astype(np.float32)
    return [out]


# ------------------------------------------------------------------------------------------------ parts and files
def write_static(path, prims):
    """static parts (P, N, optional COL, I) as one GLB, one node a primitive, for gltfpack to simplify"""
    w = R.GlbWriter(); nodes = []
    for k, pr in enumerate(prims):
        at = {'POSITION': w.acc(pr['P'].astype(np.float32), 5126, 'VEC3', 34962, minmax=True)}
        if pr.get('N') is not None: at['NORMAL'] = w.acc(pr['N'].astype(np.float32), 5126, 'VEC3', 34962)
        if pr.get('UV') is not None: at['TEXCOORD_0'] = w.acc(pr['UV'].astype(np.float32), 5126, 'VEC2', 34962)
        if pr.get('COL') is not None: at['COLOR_0'] = w.acc(np.concatenate([np.clip(pr['COL'], 0, 1), np.ones((len(pr['COL']), 1))], 1).astype(np.float32), 5126, 'VEC4', 34962)
        w.j['meshes'].append({'name': f'part{k}', 'primitives': [{'attributes': at, 'indices': w.acc(pr['I'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'mode': 4}]})
        nodes.append(w.node(name=f'part{k}', mesh=k))
    w.j['scenes'][0]['nodes'] = nodes; w.save(path)


def simplify(prim, ratio, work, tag, aggressive=False, lock_border=False):
    """one static part through gltfpack's simplifier (no quantisation, so it reads straight back)"""
    if ratio >= 1: return prim
    a, b_ = os.path.join(work, f'_{tag}_in.glb'), os.path.join(work, f'_{tag}_out.glb')
    write_static(a, [prim])
    gltfpack(['-i', a, '-o', b_, '-noq', '-kv', '-si', str(ratio)] + (['-sa'] if aggressive else []) + (['-slb'] if lock_border else []))
    ps = R.read_scene(b_)['parts']
    off = np.cumsum([0] + [len(p['P']) for p in ps])
    out = {'P': np.concatenate([p['P'] for p in ps]), 'N': np.concatenate([p['N'] for p in ps]) if ps[0]['N'] is not None else None,
           'COL': np.concatenate([p['COL'] for p in ps]) if ps[0]['COL'] is not None else None, 'I': np.concatenate([p['I'] + off[k] for k, p in enumerate(ps)]).astype(np.uint32)}
    if prim.get('UV') is not None: out['UV'] = np.concatenate([p['UV'] for p in ps])
    return {**prim, **out}


# ------------------------------------------------------------------------------------------------ the body to the photo
# The full-body photo against the model at one scale (chin and soles level; tests/chad-glb-shoot.mjs --cams, an orthographic
# camera): the model is 6 to 10 % wider almost everywhere (the torso 337 mm across against 317 at the waist, the deltoids'
# outer edge 310 from the middle against 288, the legs' outer edge 230 against 212), only the hands agree; and its shoulder
# line sits 3 cm higher from the neck to the deltoid (31 to 38 mm across x = 90 to 230), which shortens the neck and
# bulks the build. The fit is a displacement field PER BONE FAMILY, blended by the skin weights, and the joints move by
# the same fields, so the rig stays consistent with the mesh it drives:
#   torso (root, hips, spine, chest, neck, head, clavicles): across to 0.94 (0.92 at the shoulders), front to back 0.97;
#     the shoulders down 30 mm, eased in from the waist up and fading out at the neck, which lengthens 30 mm; nothing
#     above the chin moves
#   arms: down 25 mm; in 18 mm at the shoulder, 15 at the elbow, 6 at the wrist, 2 at the fingers (the hands stay where
#     the photo's are); their girth about the bone 0.88 to 0.92 above the wrist
#   legs: in 5.5 mm at the hip to 11 at the ankle; their girth about the bone 0.89 (the shoes keep theirs)
TORSO_BONES = ('root', 'hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR')


def _chain_project(P, pts):
    """each point's nearest place on a polyline: its parameter u (k + t on segment k) and the axis point"""
    best = np.full(len(P), np.inf); u = np.zeros(len(P)); Q = np.zeros_like(P)
    for k in range(len(pts) - 1):
        a_, b_ = pts[k], pts[k + 1]; ab = b_ - a_; t = np.clip(((P - a_) @ ab) / (ab @ ab), 0, 1); q = a_ + t[:, None] * ab; d = np.linalg.norm(P - q, axis=1)
        m = d < best; best[m] = d[m]; u[m] = k + t[m]; Q[m] = q[m]
    return u, Q


def body_fields(P, J):
    """the five displacement fields at P: torso, left arm, right arm, left leg, right leg"""
    B_ = R.B; x, y, z = P[:, 0], P[:, 1], P[:, 2]; X = np.abs(x)
    s_t = np.interp(y, [0.80, 0.95, 1.25, 1.33, 1.50], [0.94, 0.94, 0.94, 0.92, 0.92])
    neck = np.clip((1 - smooth(0.06, 0.09, X)) * smooth(1.50, 1.56, y) + smooth(1.585, 1.61, y), 0, 1)
    torso = np.stack([(s_t - 1) * x * (1 - neck), -0.030 * smooth(1.20, 1.40, y) * (1 - neck), -0.03 * (z + 0.045) * (1 - neck) * smooth(0.85, 0.95, y)], 1)
    out = [torso]
    for side, sg in (('L', 1.0), ('R', -1.0)):
        pts = np.array([J[B_['arm' + side]], J[B_['fore' + side]], J[B_['hand' + side]], J[B_['fing' + side]]], float); u, Q = _chain_project(P, pts)
        g = np.interp(u, [0, 0.4, 1, 2, 2.3], [0.90, 0.88, 0.92, 0.97, 1.0])[:, None]; shift = np.stack([sg * np.interp(u, [0, 1, 2, 3], [-0.018, -0.015, -0.006, -0.002]), np.full(len(P), -0.025), np.zeros(len(P))], 1)
        out.append(Q + shift + (P - Q) * g - P)
    for side, sg in (('L', 1.0), ('R', -1.0)):
        pts = np.array([J[B_['thigh' + side]], J[B_['shin' + side]], J[B_['foot' + side]], J[B_['toe' + side]]], float); u, Q = _chain_project(P, pts)
        g = np.interp(u, [0, 0.15, 1, 1.8, 2.0, 3], [0.92, 0.89, 0.89, 0.92, 1.0, 1.0])[:, None]; shift = np.stack([sg * np.interp(u, [0, 1, 2, 3], [-0.0055, -0.008, -0.011, -0.011]), np.zeros(len(P)), np.zeros(len(P))], 1)
        out.append(Q + shift + (P - Q) * g - P)
    return out


def _family():
    """the field each bone follows (0 torso, 1 left arm, 2 right arm, 3 left leg, 4 right leg)"""
    fam = np.zeros(len(R.BONES), int)
    for i, n in enumerate(R.BONES):
        if n in TORSO_BONES: fam[i] = 0
        elif n[-1] in 'LR' and n[:-1] in ('arm', 'fore', 'hand', 'fing', 'thumb'): fam[i] = 1 if n[-1] == 'L' else 2
        elif n[-1] in 'LR' and n[:-1] in ('thigh', 'shin', 'foot', 'toe'): fam[i] = 3 if n[-1] == 'L' else 4
    return fam


def body_fit_joints(J):
    J = np.asarray(J, float); fam = _family(); out = J.copy()
    for i in range(len(J)): out[i] = J[i] + body_fields(J[i:i + 1], J)[fam[i]][0]
    return out


def body_fit_prim(pr, J):
    """a skinned primitive moved by the fields, blended by its own weights; its normals by the inverse transpose of the
    displacement's Jacobian (taken with the weights held)"""
    P = pr['P'].astype(np.float64); fam = _family()[pr['j4'].astype(int)]; w = pr['w4'].astype(np.float64); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)

    def disp(Q):
        f = body_fields(Q, J); d = np.zeros_like(Q)
        for k in range(4):
            for fi in range(5):
                m = fam[:, k] == fi
                if m.any(): d[m] += w[m, k:k + 1] * f[fi][m]
        return d
    d0 = disp(P); out = {**pr, 'P': (P + d0).astype(pr['P'].dtype)}
    if pr.get('N') is not None:
        h = 1e-4; Jd = np.stack([(disp(P + h * e) - d0) / h for e in np.eye(3)], 2); M = np.eye(3)[None] + Jd
        n = np.linalg.solve(np.transpose(M, (0, 2, 1)), pr['N'].astype(np.float64)[..., None])[..., 0]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
        out['N'] = n.astype(pr['N'].dtype)
    return out


def write_character(path, name, body, J, attachments, eyes, images=None):
    """a skinned body of one or more primitives ({P, N, UV?, COL?, I, j4, w4, material}) on the 26 translation-only
    joints, and rigid attachments [(bone, node name, [prims])] parented to their bones"""
    w = R.GlbWriter(); w.j['materials'] = []
    if images:                                  # a material's baseColorTexture index is its place in this list
        w.j['images'] = [{'bufferView': w.view(d), 'mimeType': mt} for d, mt in images]
        w.j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
        w.j['textures'] = [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': k}}} if mt == 'image/webp' else {'sampler': 0, 'source': k} for k, (d, mt) in enumerate(images)]
        if any(mt == 'image/webp' for d, mt in images): w.j['extensionsUsed'] = ['EXT_texture_webp']; w.j['extensionsRequired'] = ['EXT_texture_webp']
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
        if not prims: continue
        w.j['meshes'].append({'name': nm, 'primitives': [prim(pr, False) for pr in prims]})
        an = w.node(name=nm, mesh=len(w.j['meshes']) - 1, translation=[float(-x) for x in J[B[bone]]])
        w.j['nodes'][joints[B[bone]]].setdefault('children', []).append(an)
    oc = {'character': 'chad', 'rig': 'people-26', 'height': round(max(float(pr['P'][:, 1].max()) for pr in body), 4), 'rest': 'translation-only joints; +x left, +y up, +z forward', 'eyes': [round(float(x), 4) for x in eyes], 'source': 'OC_Chad_V2_P5'}
    w.j['scenes'][0]['nodes'] = [w.node(name='chad', children=[joints[0], mesh_node], extras={'oc': oc})]
    w.save(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--src', required=True); ap.add_argument('--visible', required=True); ap.add_argument('--work', required=True); ap.add_argument('--v2', help='the original V2 GLB (for --face under 1)')
    ap.add_argument('--dest', default=os.path.join(GAME, 'src', 'onfoot', 'assets', 'cast', 'chad')); ap.add_argument('--report', default=os.path.join(HERE, '..', 'rig', 'export.json'))
    ap.add_argument('--curls', default='0.5,0.07,0.016', help='the curls\' triangle ratio at Ultra, HD, Low'); ap.add_argument('--body', default='1,0.33,0.092', help='the body\'s ratio at Ultra, HD, Low')
    ap.add_argument('--face', type=float, default=0.25); ap.add_argument('--glasses', choices=['wayfarer', 'p5'], default='wayfarer'); ap.add_argument('--stubble', type=float, default=0.26); ap.add_argument('--skin', default='190,128,111', help='the cheek\'s colour to bring the skin to: the front photo\'s 203, 137, 120 taken down 6 % (the game\'s lights are brighter than the photo\'s and washed it pink); keep: as P5'); ap.add_argument('--face-texture', type=int, default=2048, help='the face\'s own texture, pixels square at Ultra and HD (half at Low); 0: none, HD and Low vertex-coloured only'); ap.add_argument('--warp', type=float, default=1.0, help='the head reshaped toward the photos\' measurements (photo_warp); 0 none'); ap.add_argument('--outline', choices=['fit', 'none'], default='fit', help='the front outline fitted to the photo\'s (photo_warp, move 4); none: left as it is'); ap.add_argument('--fair', type=int, default=0, help='rounds of smoothing on the face\'s surface (0 none)'); ap.add_argument('--lip-tint', type=float, default=0.6, help='the lips tinted to the front photo\'s colour after the projection; 0 none'); ap.add_argument('--photo', type=float, default=0.92, help='how much of the owner\'s photos is projected onto the face\'s texture (photo_project); 0 none'); ap.add_argument('--body-fit', type=int, default=1, help='1: the body slimmed and its shoulders lowered to the full-body photo (body_fields); 0: as P5'); ap.add_argument('--nose-smooth', type=int, default=5, help='rounds of smoothing on the nose\'s underside alone (its base is spiky triangles); 0 none'); ap.add_argument('--nostrils', type=int, default=1, help='1: the nostrils\' ragged holes capped and painted (nostril_caps); 0: left open'); ap.add_argument('--jaw', type=float, default=0.75, help='the shadow painted under the jaw\'s line (face_paint); 0 none'); ap.add_argument('--brows', type=float, default=0.85); ap.add_argument('--mouth', type=float, default=0.85)
    ap.add_argument('--ringlets', choices=['keep', 'none', 'locks'], default='locks'); ap.add_argument('--hair-in', type=float, default=1.0, help='the hair shell drawn in 9 mm (photo_warp move 9), times this'); ap.add_argument('--hair', choices=['cards', 'tubes', 'plain'], default='tubes', help='the curl locks as textured cards of strands (lock_cards) or as tubes (lock_mesh)'); ap.add_argument('--locks', default='300:3:8:1,120:3:6:1.1,48:3:4:1.2', help='the curl locks at Ultra, HD, Low: count:sides:segments a turn:thickness'); ap.add_argument('--only', default='0,1,2', help='which tiers to write')
    ap.add_argument('--glasses-y', type=float, default=0.003, help='raise the wayfarers by this (m)'); ap.add_argument('--glasses-z', type=float, default=0.0); ap.add_argument('--glasses-scale', type=float, default=1.0)
    a = ap.parse_args()
    from PIL import Image
    from scipy.spatial import cKDTree
    sc = R.read_scene(a.src); F = R.load_field(a.work); J = F['J']; vis = np.load(a.visible)
    body = [p for p in sc['parts'] if p['top'] == 'Chad_Body']
    assert sum(len(p['I']) for p in body) == len(vis), 'the visibility mask is for another mesh'
    chin_y, head_z = float(F['cut_chin']), float(F['head_z'])
    # ---- the head between P5's reshaping and the original V2 (the same vertices, found again by their UVs)
    delta_tree = None; before = np.concatenate([p['P'] for p in body]).astype(np.float64)
    if a.face < 1:
        assert a.v2, '--face under 1 needs --v2'
        v2 = R.read_glb(a.v2); Pv, _ = R.to_game(v2['P']); tu = cKDTree(v2['UV'].astype(np.float64)); moved = 0
        allP, allD = [], []
        for p in body:
            d, I6 = tu.query(p['UV'].astype(np.float64), k=6); cand = Pv[I6]; pd = np.linalg.norm(cand - p['P'][:, None, :], axis=2); pd[d > 2e-5] = 9
            best = np.argmin(pd, 1); dist = pd[np.arange(len(best)), best]; src = cand[np.arange(len(best)), best]
            ok = (dist < 0.025) & (p['P'][:, 1] > 1.45)                    # P5 moved head and neck vertices by at most 18.6 mm
            dl = np.where(ok[:, None], (src - p['P']) * (1 - a.face), 0.0); moved += int((np.linalg.norm(dl, axis=1) > 2e-4).sum())
            allP.append(p['P'].copy()); allD.append(dl); p['P'] = p['P'] + dl
        allP, allD = np.concatenate(allP), np.concatenate(allD)
        print(f'head: {a.face:.2f} of P5\'s reshaping kept ({moved} vertices moved back toward V2, at most {np.linalg.norm(allD, axis=1).max() * 1000:.1f} mm)')
    if a.warp > 0:
        outline = a.outline != 'none'
        for p in body: p['P'] = photo_warp(p['P'], chin_y, head_z, a.warp, outline).astype(p['P'].dtype)
        # 9: the hair's shell 19 mm in toward the head's middle over the top, the back and the sides (not at the front hairline,
        # where it meets the forehead): on the front photo the hair's outline is the curls' outer edge, and the model's
        # shell alone already reached it; the curl cards, which half sink into it, then make the outline
        hc = np.array([0.0, chin_y + 0.12, head_z - 0.01])
        for p in body:
            if (p['material'] or {}).get('name') != 'Chad_Hair': continue
            Q = p['P'].astype(np.float64); d = Q - hc; rr_ = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; Yh = (Q[:, 1] - chin_y) * 1000
            # (the sides in the most, the crown a third as much: the photo's hair is a dome, not a cap)
            w9 = smooth(115, 140, Yh) * (1 - smooth(0.045, 0.075, Q[:, 2] - head_z) * (1 - smooth(200, 225, Yh))) * a.hair_in * (1 - 0.6 * smooth(0.78, 0.97, d[:, 1] / rr_[:, 0]))
            p['P'] = (Q - d / rr_ * (0.019 * w9)[:, None]).astype(p['P'].dtype)
    after = np.concatenate([p['P'] for p in body]).astype(np.float64); moved_by = np.linalg.norm(after - before, axis=1)
    if moved_by.max() > 1e-5: delta_tree = (cKDTree(before), after - before)        # (what rides the head follows it: the ear studs)
    if a.warp > 0: print(f'photo warp {a.warp}: {int((moved_by > 5e-4).sum())} vertices moved, at most {moved_by.max() * 1000:.1f} mm (with the head blend)')
    img = sc['images'][0]
    # ---- the visible body, one piece per material; the weights from the shared field, once, over the whole surface
    pieces, o = [], 0
    for p in body:
        m = vis[o:o + len(p['I'])]; o += len(p['I'])
        if not m.any(): continue
        P, N, UV, _c, I = compact(p['P'], p['N'], p['UV'], None, p['I'][m]); pieces.append({'P': P, 'N': N, 'UV': UV, 'I': I, 'src_material': p['material']})
    skin_mat = next(p['src_material'] for p in pieces if p['src_material']['name'] == 'Chad_Skin')
    if a.glasses == 'wayfarer':
        # The baked pair's temple arms. Their faces are spread over three of the other pass's materials (it classed by
        # colour: eyewear, and dark "hair" and dark "skin" along the arm). Where an arm stands off the head as a thin blade
        # (the head's own surface is behind it) its faces are dropped: painted skin they read as horns. Where it is fused
        # into the head (nothing behind: it IS the surface there) they stay, painted skin, under the new temples: dropping
        # those opens a hole in front of the ear. The baked front stays, painted skin, behind the new frames
        raw = np.asarray(Image.open(io.BytesIO(sc['images'][0][0])).convert('RGB')).astype(np.float32).mean(2)
        arm_y = float(np.mean([np.percentile(p['P'][p['I']].mean(1)[:, 1], 80) for p in pieces if 'Sunglasses_Acetate' in p['src_material']['name']]))
        marks = []
        for p in pieces:
            c = p['P'][p['I']].mean(1); uvc = p['UV'][p['I']].mean(1); nm = p['src_material']['name']
            lum = raw[np.clip((uvc[:, 1] * raw.shape[0]).astype(int), 0, raw.shape[0] - 1), np.clip((uvc[:, 0] * raw.shape[1]).astype(int), 0, raw.shape[1] - 1)]
            zone = (np.abs(c[:, 0]) > 0.060) & (c[:, 1] > arm_y - 0.034) & (c[:, 1] < arm_y + 0.012) & (c[:, 2] < head_z + 0.105)
            if 'Sunglasses' in nm: arm = c[:, 2] <= head_z + 0.105
            elif nm == 'Chad_Skin': arm = zone & (lum < 70) & (c[:, 2] > head_z + 0.0)
            elif 'Hair' in nm: arm = zone & (lum < 70) & (c[:, 2] > head_z + 0.02)
            else: arm = np.zeros(len(c), bool)
            marks.append(arm)
        solid = np.concatenate([p['P'][p['I'][~m]] for p, m in zip(pieces, marks)]); sc_ = solid.mean(1)
        solid = solid[(np.abs(sc_[:, 0]) > 0.03) & (sc_[:, 1] > arm_y - 0.06) & (sc_[:, 1] < arm_y + 0.04)]
        blades = [np.zeros(len(m), bool) for m in marks]
        for p, arm, bl in zip(pieces, marks, blades):
            if arm.any(): bl[arm] = behind_x(p['P'][p['I'][arm]].mean(1), solid)
        # the fused part is a ridge on the temple: flattened to the membrane between its edges (every vertex only the kept
        # arm faces use moves to the mean of its neighbours, 40 times; the vertices shared with the head stay), with new
        # normals, so under the new temple the head's side is smooth
        offs = np.cumsum([0] + [len(p['P']) for p in pieces]); allP = np.concatenate([p['P'] for p in pieces])
        _u, uid = np.unique(np.round(allP / 2e-5).astype(np.int64), axis=0, return_inverse=True); uid = uid.ravel()
        stayF = np.concatenate([uid[p['I'][m & ~b_].astype(np.int64) + offs[k]] for k, (p, m, b_) in enumerate(zip(pieces, marks, blades))])
        otherF = np.concatenate([uid[p['I'][~m].astype(np.int64) + offs[k]] for k, (p, m) in enumerate(zip(pieces, marks))])
        pos = np.zeros((uid.max() + 1, 3)); pos[uid] = allP
        isfree = np.zeros(len(pos), bool); isfree[np.setdiff1d(np.unique(stayF), np.unique(otherF))] = True
        e = np.concatenate([stayF[:, [0, 1]], stayF[:, [1, 2]], stayF[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); e = e[isfree[e[:, 0]]]
        for _ in range(40):
            acc = np.zeros_like(pos); cnt = np.zeros(len(pos)); np.add.at(acc, e[:, 0], pos[e[:, 1]]); np.add.at(cnt, e[:, 0], 1)
            pos[isfree] = acc[isfree] / np.maximum(cnt[isfree], 1)[:, None]
        allF = np.concatenate([stayF, otherF]); fnrm = np.cross(pos[allF[:, 1]] - pos[allF[:, 0]], pos[allF[:, 2]] - pos[allF[:, 0]]); vn = np.zeros_like(pos)
        for k in range(3): np.add.at(vn, allF[:, k], fnrm)
        touched = np.zeros(len(pos), bool); touched[np.unique(stayF)] = True
        for k, p in enumerate(pieces):
            u = uid[offs[k]:offs[k + 1]]; m = touched[u]
            if m.any(): p['P'] = p['P'].copy(); p['N'] = p['N'].copy(); p['P'][m] = pos[u[m]]; p['N'][m] = vn[u[m]] / (np.linalg.norm(vn[u[m]], axis=1, keepdims=True) + 1e-12)
        extra, dropped, fused = [], 0, 0
        for p, arm, blade in zip(pieces, marks, blades):
            glasses_piece = 'Sunglasses' in p['src_material']['name']
            if arm.any():
                stay = arm & ~blade; dropped += int(blade.sum()); fused += int(stay.sum())
                if not glasses_piece and stay.any():
                    P2, N2, UV2, _c, I2 = compact(p['P'], p['N'], p['UV'], None, p['I'][stay]); extra.append({'P': P2, 'N': N2, 'UV': UV2, 'I': I2, 'src_material': skin_mat, 'baked_glasses': True})
                p['P'], p['N'], p['UV'], _c, p['I'] = compact(p['P'], p['N'], p['UV'], None, p['I'][~blade if glasses_piece else ~arm])
            if glasses_piece: p['baked_glasses'] = True; p['src_material'] = skin_mat
        pieces = pieces + extra
        print(f'baked temple arms (y about {arm_y:.3f}): {dropped} blade faces dropped, {fused} fused into the head kept, flattened ({int(isfree.sum())} vertices) and painted skin')
        # and the few dark faces the other pass's classing left on the nose's bridge between the lenses (hair or suit by
        # colour): skin too
        extra = []
        for p in pieces:
            if p.get('baked_glasses') or p['src_material']['name'] in ('Chad_Skin', 'Chad_Shirt_Cotton'): continue
            c = p['P'][p['I']].mean(1); zone = (np.abs(c[:, 0]) < 0.022) & (c[:, 1] > chin_y + 0.085) & (c[:, 1] < chin_y + 0.135) & (c[:, 2] > head_z + 0.11)
            if zone.any():
                P2, N2, UV2, _c, I2 = compact(p['P'], p['N'], p['UV'], None, p['I'][zone]); extra.append({'P': P2, 'N': N2, 'UV': UV2, 'I': I2, 'src_material': skin_mat, 'baked_glasses': True})
                p['P'], p['N'], p['UV'], _c, p['I'] = compact(p['P'], p['N'], p['UV'], None, p['I'][~zone])
        pieces = [p for p in pieces + extra if len(p['I'])]
    nostrils, uv_dark = [], None
    if a.nostrils:
        # (a spot in the atlas no visible triangle comes within 24 texels of: every vertex's UV is checked)
        aw = Image.open(io.BytesIO(sc['images'][0][0])).size[0]; tuv = cKDTree(np.concatenate([p['UV'] for p in pieces]).astype(np.float64) * aw)
        grid_ = np.stack(np.meshgrid(np.arange(40, aw - 40, 16.0), np.arange(40, aw - 40, 16.0)), -1).reshape(-1, 2); dfree, _ = tuv.query(grid_)
        uv_dark = (grid_[int(np.argmax(dfree))] + 0.5) / aw; nostrils = nostril_caps(pieces, chin_y, head_z, uv_dark, 20.0 / aw)
        print(f'nostrils: {len(nostrils)} real ones capped, at {[(round(float(c[0]) * 1000), round(float(c[1] - chin_y) * 1000), round(r * 1000, 1)) for c, r in nostrils]} (mm from the middle, above the chin, radius); their atlas patch is {dfree.max():.0f} px from any triangle')
    off = np.cumsum([0] + [len(p['P']) for p in pieces])
    Pall = np.concatenate([p['P'] for p in pieces]); Iall = np.concatenate([p['I'] + off[k] for k, p in enumerate(pieces)]); Nall = np.concatenate([p['N'] for p in pieces]); UVall = np.concatenate([p['UV'] for p in pieces])
    assert abs(Pall[:, 1].min()) < 0.01 and abs(Pall[:, 1].max() - R.H_GAME) < (0.02 if a.warp == 0 else 0.07), 'P5 is not in the game frame'      # (the warp lowers the top of the hair)
    if a.warp > 0:
        # (the warp bends the surface; the head's normals are taken again from the faces, vertices matched by position)
        _u, uid = np.unique(np.round(Pall / 2e-5).astype(np.int64), axis=0, return_inverse=True); uid = uid.ravel(); Fw = uid[Iall]
        fnw = np.cross(Pall[Iall[:, 1]] - Pall[Iall[:, 0]], Pall[Iall[:, 2]] - Pall[Iall[:, 0]]); vnw = np.zeros((uid.max() + 1, 3))
        for k in range(3): np.add.at(vnw, Fw[:, k], fnw)
        vnw /= np.linalg.norm(vnw, axis=1, keepdims=True) + 1e-20; hm_ = (Pall[:, 1] > chin_y - 0.03) & (np.linalg.norm(vnw[uid], axis=1) > 0.5)
        Nall = Nall.copy(); Nall[hm_] = vnw[uid[hm_]].astype(Nall.dtype)
        for k, p in enumerate(pieces): p['N'] = Nall[off[k]:off[k + 1]]
    foff = np.cumsum([0] + [len(p['I']) for p in pieces]); skinF = np.zeros(len(Iall), bool)
    for k, p in enumerate(pieces):
        if p['src_material']['name'] == 'Chad_Skin': skinF[foff[k]:foff[k + 1]] = True
    if a.fair > 0 or a.nose_smooth > 0:
        Pall, Nall, far, nmoved = fair_face(Pall, Nall, Iall, skinF, chin_y, head_z, a.fair, a.nose_smooth)
        for k, p in enumerate(pieces): p['P'], p['N'] = Pall[off[k]:off[k + 1]], Nall[off[k]:off[k + 1]]
        print(f'face faired: {nmoved} vertices moved, at most {far * 1000:.1f} mm')
    j4, w4, st = R.skin_weights(Pall, Iall, F)
    for k, p in enumerate(pieces): p['j4'], p['w4'], p['material'] = j4[off[k]:off[k + 1]], w4[off[k]:off[k + 1]], clean_material(p['src_material'], True)
    print(f'visible body: {len(Iall)} of {len(vis)} triangles in {len(pieces)} pieces; skin {st}')
    sel = lambda test: np.concatenate([p['I'] + off[k] for k, p in enumerate(pieces) if test(p)] or [np.zeros((0, 3), np.int64)]).astype(np.int64)
    hairv = np.zeros(len(Pall), bool)
    for k, p in enumerate(pieces):
        if 'Hair' in p['src_material']['name']: hairv[off[k]:off[k + 1]] = True
    line = front_hairline(Pall, Nall, Iall, hairv, head_z) if a.ringlets == 'locks' else None
    gy = gz = brow_y = None
    if a.glasses == 'wayfarer':
        baked = Pall[np.unique(sel(lambda p: p.get('baked_glasses')))]
        lens_front = baked[(np.abs(baked[:, 0]) > 0.02) & (np.abs(baked[:, 0]) < 0.055)]
        gy = float((np.percentile(lens_front[:, 1], 3) + np.percentile(lens_front[:, 1], 97)) / 2); gz = float(np.percentile(lens_front[:, 2], 98))
        brow_y = gy + a.glasses_y + 0.026 * a.glasses_scale
    data, covered, notes, base, skin_col = repair_texture(img[0], UVall, Iall, Pall, sel(lambda p: 'Hair' in p['src_material']['name']), sel(lambda p: p.get('baked_glasses')),
                                          sel(lambda p: p['src_material']['name'] == 'Chad_Skin' and not p.get('baked_glasses')), a.stubble, chin_y, head_z, line, a.brows, brow_y, a.mouth, None if a.skin == 'keep' else [float(v) for v in a.skin.split(',')], a.jaw, nostrils, uv_dark, Nall, a.photo, os.path.join(HERE, '..', '..', '02_Original_References'))
    img = (data, 'image/webp'); tex = np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(np.float32) / 255
    print(f'atlas: {covered * 100:.1f} % of its texels are on visible triangles; repaired ({len(data)} bytes) {notes}')
    # ---- a colour per welded vertex from the repaired texture (the HD and Low bodies)
    uvc = UVall[Iall].mean(1); Cf = tex[np.clip((uvc[:, 1] * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((uvc[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)]
    Cf = np.where(Cf <= 0.04045, Cf / 12.92, ((Cf + 0.055) / 1.055) ** 2.4)
    key = np.round(Pall / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    C = np.zeros((len(first), 3)); cnt = np.zeros(len(first))
    for k in range(3): np.add.at(C, inv[Iall[:, k]], Cf); np.add.at(cnt, inv[Iall[:, k]], 1)
    C /= np.maximum(cnt, 1)[:, None]
    Nu = np.zeros((len(first), 3)); np.add.at(Nu, inv, Nall); Nu /= np.linalg.norm(Nu, axis=1, keepdims=True) + 1e-12
    Iw = inv[Iall].astype(np.uint32); Iw = Iw[(Iw[:, 0] != Iw[:, 1]) & (Iw[:, 1] != Iw[:, 2]) & (Iw[:, 0] != Iw[:, 2])]
    welded = {'P': Pall[first], 'N': Nu.astype(np.float32), 'COL': C.astype(np.float32), 'I': Iw}
    # ---- the face's own texture (the comment above face_chart): its faces, their new UVs, the image at each tier's size, and
    # for HD and Low one mesh that wears it: the face's vertices carry the chart's UVs and white, every other vertex its
    # colour and a UV in the texture's white corner, so one material (texture times vertex colour) draws both. The two sets
    # meet along a UV seam, which the simplifier keeps closed
    face = None
    if a.face_texture:
        T = a.face_texture
        top_y = (float(line.max()) if line is not None else chin_y + 0.225) + 0.012
        chartF = face_chart(Pall, Nall, Iall, skinF, chin_y, head_z, top_y); UVc = chart_uv(Pall, chin_y, head_z, top_y)
        for k, p in enumerate(pieces): p['UVc'] = UVc[off[k]:off[k + 1]]
        full = lambda im: np.ones(im.shape[:2], bool)
        def paint_face(im, pos, nrm):
            face_paint(im, pos, full(im), full(im), skin_col, notes, chin_y, head_z, line, brow_y, a.stubble, a.brows, a.mouth, pores=0.05, jaw=a.jaw, nostrils=nostrils)
            if a.photo > 0:
                # the photos over the paint (their stubble, lips, nostrils and shading are the real ones), then the brows
                # again: on the sunglasses photos the frames cover the photo's own brows
                photo_project(im, pos, nrm, Pall, Iall, chin_y, head_z, os.path.join(HERE, '..', '..', '02_Original_References'), strength=a.photo, notes=notes, fade=True)
                face_paint(im, pos, full(im), full(im), skin_col, notes, chin_y, head_z, None, brow_y, 0.0, a.brows, 0.0)
                if a.lip_tint > 0:
                    # the lips to the front photo's colour (193, 109, 105, taken down as the skin is): projected, they came out
                    # pale (their own darkness partly read as shade, and the game lights their top), so they are tinted
                    # toward it, over the photo's own lips (same place: 47 mm above the chin, 52 mm across)
                    X_ = np.abs(pos[..., 0]) * 1000; Y_ = (pos[..., 1] - chin_y) * 1000; ml_ = notes.get('mouth_line_mm', 47.0); e_ = np.clip(1 - (X_ / 26.5) ** 2, 0, 1)
                    d_ = Y_ - ml_ + 1.0 * (X_ / 26.5) ** 2; up_ = 7.0 * e_ ** 0.55; lo_ = 11.0 * e_ ** 0.7
                    lipw = (smooth(-0.6, 0.8, d_) * (1 - smooth(up_ - 1.2, up_ + 1.0, d_)) + (1 - smooth(-0.8, 0.6, d_)) * smooth(-lo_ - 1.2, -lo_ + 1.2, d_)) * (e_ > 0) * smooth(0.06, 0.08, pos[..., 2] - head_z)
                    target = np.array([193, 109, 105], np.float32) * 0.935; cur = im.mean(-1, keepdims=True); tint = target * (cur / target.mean())      # (the target's hue at the texel's own brightness, a little darker)
                    k_ = (np.clip(lipw, 0, 1) * a.lip_tint)[..., None]; im[...] = im * (1 - k_) + tint * 0.92 * k_
        fimg = face_texture(T, Pall, UVall, UVc, Iall[chartF], base, paint_face, chin_y, head_z, top_y, N=Nall)

        def webp(size):
            buf = io.BytesIO(); (Image.fromarray(fimg) if size == T else Image.fromarray(fimg).resize((size, size), Image.LANCZOS)).save(buf, 'WEBP', quality=90, method=6); return (buf.getvalue(), 'image/webp')
        ok = lambda t: t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        Pw = Pall[first]; fw, rw = ok(inv[Iall[chartF]]), ok(inv[Iall[~chartF]]); ids = np.unique(fw); to = np.zeros(len(first), np.int64); to[ids] = len(first) + np.arange(len(ids))
        P2, N2, UV2, C2, I2 = compact(np.concatenate([Pw, Pw[ids]]), np.concatenate([Nu, Nu[ids]]), np.concatenate([np.tile(np.array(WHITE_UV, np.float32), (len(first), 1)), chart_uv(Pw[ids], chin_y, head_z, top_y)]),
                                      np.concatenate([C, np.ones((len(ids), 3))]), np.concatenate([rw, to[fw]]))
        face = {'F': chartF, 'foff': foff, 'images': [webp(T), webp(T), webp(T // 2)], 'size': [T, T, T // 2], 'mesh': {'P': P2, 'N': N2.astype(np.float32), 'UV': UV2.astype(np.float32), 'COL': C2.astype(np.float32), 'I': I2}}
        fimg_path = os.path.join(a.work, 'chad_face_texture.png'); Image.fromarray(fimg).save(fimg_path)
        print(f'face texture: {int(chartF.sum())} faces on a {T}x{T} chart ({len(face["images"][0][0])} bytes; {len(face["images"][2][0])} at {T // 2}); kept as {fimg_path}')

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
    curls = merged('Chad_Hair_Curls', True) if a.ringlets == 'keep' else []
    lock_specs = None
    studs = merged('Chad_EarStud_L', False) + merged('Chad_EarStud_R', False)
    if delta_tree is not None:                # the studs follow the ears they sit on
        for s_ in studs:
            _, ii = delta_tree[0].query(s_['P']); s_['P'] = s_['P'] + delta_tree[1][ii]
    if a.warp > 0:
        # each stud onto its lobe where the profile photo has it: 75 mm above the chin, 140 mm behind the nose's tip, on the
        # lobe's outer face (the lobe's surface found among the skin there); after the ear's stretch the nearest vertex's
        # move left it in front of the ear
        zt = 0.1144 - 0.140; yt = chin_y + 0.075
        for s_ in studs:
            sg = np.sign(s_['P'][:, 0].mean()); near = (np.abs(Pall[:, 2] - zt) < 0.005) & (np.abs(Pall[:, 1] - yt) < 0.005) & (Pall[:, 0] * sg > 0.03)
            if near.sum() < 3: continue
            xt = sg * (np.abs(Pall[near, 0]).max() + 0.0016); c0 = s_['P'].mean(0); s_['P'] = (s_['P'] - c0) * 1.6 + np.array([xt, yt, zt])      # (and 1.6 times the size: the photo's diamond is about 6 mm across)
        print('studs: on the lobes at', [tuple(np.round(s_['P'].mean(0) * 1000).astype(int)) for s_ in studs], '(mm)')
    if a.glasses == 'wayfarer':
        # the head's side along the temples' line (the widest of the two sides, so the pair is symmetric; held from just
        # ahead of the ear back, where the ear itself flares out)
        ty = gy + a.glasses_y + 0.0091 * a.glasses_scale; zs = np.linspace(head_z - 0.03, gz + 0.01, 18); xs = np.zeros(18)
        for k, z in enumerate(zs):
            m = (np.abs(Pall[:, 2] - max(z, head_z + 0.03)) < 0.006) & (np.abs(Pall[:, 1] - ty) < 0.009) & (np.abs(Pall[:, 0]) > 0.04)
            xs[k] = max([np.percentile(np.abs(Pall[m & (Pall[:, 0] * sg > 0), 0]), 96) for sg in (1, -1) if (m & (Pall[:, 0] * sg > 0)).sum() > 3] or [0.07])
        xs = np.convolve(np.pad(xs, 1, mode='edge'), [0.25, 0.5, 0.25], mode='valid')
        glasses = wayfarer(gy + a.glasses_y, gz + 0.0085 + a.glasses_z, a.glasses_scale, (zs, xs), head_z + 0.018)
        print('temples: the head\'s side along them', ' '.join(f'{x * 1000:.0f}' for x in xs), 'mm from z', round(float(zs[0]), 3), 'to', round(float(zs[-1]), 3))
        print(f'wayfarers: lenses centred at y {gy + a.glasses_y:.4f}, front at z {gz + 0.0085 + a.glasses_z:.4f} (the baked pair: y {baked[:, 1].min():.3f}-{baked[:, 1].max():.3f}, x +-{np.abs(baked[:, 0]).max():.3f}, front z {baked[:, 2].max():.3f}); {sum(len(g["I"]) for g in glasses)} triangles')
    else: glasses = merged('Chad_Sunglasses', True); brow_y = float(max(g['P'][:, 1].max() for g in glasses))
    lk = [x.split(':') for x in a.locks.split(',')]
    if a.ringlets == 'locks':
        lock_specs, ln = lock_guides(Pall, Nall, Iall, hairv, line, chin_y, head_z, brow_y, int(lk[0][0])); print(f'curl locks: {ln}')
    cr = [float(x) for x in a.curls.split(',')]; br = [float(x) for x in a.body.split(',')]
    os.makedirs(a.dest, exist_ok=True); rows = []; hd_mesh = None
    J_fit = body_fit_joints(J) if a.body_fit else J
    if a.body_fit: print('body fit: joints moved (mm) ' + ', '.join(f'{nm} {np.linalg.norm(J_fit[i] - J[i]) * 1000:.0f}' for i, nm in enumerate(R.BONES) if np.linalg.norm(J_fit[i] - J[i]) > 5e-4))
    for n, tier in enumerate(('ultra', 'hd', 'low')):
        if str(n) not in a.only.split(','): continue
        if n == 0 and face:
            # Ultra: each skin piece's face part comes off it and they are drawn as one more part, on the face's texture
            bprims, fparts = [], []
            for k, p in enumerate(pieces):
                ck = face['F'][face['foff'][k]:face['foff'][k + 1]]
                if ck.any(): fparts.append(subset(p, ck))
                if not ck.all(): bprims.append(subset(p, ~ck) if ck.any() else p)
            fo = np.cumsum([0] + [len(q['P']) for q in fparts]); fm = clean_material(skin_mat, True); fm['name'] = 'Chad_Skin_Face'; fm['pbrMetallicRoughness']['baseColorTexture'] = {'index': 1}
            bprims.append({'P': np.concatenate([q['P'] for q in fparts]), 'N': np.concatenate([q['N'] for q in fparts]), 'UV': np.concatenate([q['UVc'] for q in fparts]), 'j4': np.concatenate([q['j4'] for q in fparts]),
                           'w4': np.concatenate([q['w4'] for q in fparts]), 'I': np.concatenate([q['I'] + fo[k] for k, q in enumerate(fparts)]).astype(np.uint32), 'material': fm})
            image = [img, face['images'][0]]
        elif n == 0: bprims, image = pieces, [img]
        else:
            if face and n == 2:
                # Low keeps HD's FACE as it is and thins only the rest of HD's body. Thinned whole to 7,000 triangles the
                # face creased from nose to jaw: at that count the simplifier folds the chart. The face's triangles are
                # the ones on the chart's UVs; the rest is simplified with its border vertices locked, so the seam the two
                # share stays stitched
                if hd_mesh is None: hd_mesh = simplify(face['mesh'], br[1], a.work, 'body1')
                M = hd_mesh; onface = (np.abs(M['UV'] - np.array(WHITE_UV, np.float32)).sum(1) > 1e-4)[M['I']].all(1); parts = []
                for mask, tag in ((onface, 'lowface'), (~onface, 'lowrest')):
                    P2, N2, UV2, C2, I2 = compact(M['P'], M['N'], M['UV'], M['COL'], M['I'][mask]); parts.append({'P': P2, 'N': N2, 'UV': UV2, 'COL': C2, 'I': I2})
                want = max(br[2] * len(welded['I']) - len(parts[0]['I']), 1500) / len(parts[1]['I'])
                parts[1] = simplify(parts[1], want, a.work, 'lowrest', aggressive=True, lock_border=True); o2 = len(parts[0]['P'])
                s = {k: np.concatenate([parts[0][k], parts[1][k]]) for k in ('P', 'N', 'UV', 'COL')}; s['I'] = np.concatenate([parts[0]['I'], parts[1]['I'] + o2]).astype(np.uint32)
                print(f'low: the face {len(parts[0]["I"])} triangles (HD\'s), the rest {len(parts[1]["I"])}')
            else:
                s = simplify(face['mesh'] if face else welded, br[n], a.work, f'body{n}', aggressive=n == 2)
                if n == 1: hd_mesh = s
            bj, bw, _ = R.skin_weights(s['P'], s['I'], F)
            pbr = {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.8}
            if face: pbr['baseColorTexture'] = {'index': 0}
            bprims, image = [{**s, 'j4': bj, 'w4': bw, 'material': {'name': 'chad_face_texture_and_vertex_colour' if face else 'chad_vertex_colour', 'pbrMetallicRoughness': pbr, 'doubleSided': False}}], ([face['images'][n]] if face else None)
        low_glasses = a.glasses == 'p5' and n == 2
        if lock_specs and a.hair in ('cards', 'tubes'):
            hsz = (256, 1024) if n < 2 else (128, 512); himg = hair_texture(*hsz); buf = io.BytesIO(); Image.fromarray(himg[..., :3] if a.hair == 'tubes' else himg, 'RGB' if a.hair == 'tubes' else 'RGBA').save(buf, 'WEBP', quality=92, method=6)
            image = list(image or []); hc_ = np.array([0.0, chin_y + 0.13, head_z])
            tier_curls = (lock_cards(lock_specs[:int(lk[n][0])], float(lk[n][2]), float(lk[n][3]), len(image), center=hc_) if a.hair == 'cards'
                          else lock_mesh(lock_specs[:int(lk[n][0])], int(lk[n][1]), float(lk[n][2]), float(lk[n][3]), tex_index=len(image), center=hc_))
            image.append((buf.getvalue(), 'image/webp'))
        else:
            tier_curls = lock_mesh(lock_specs[:int(lk[n][0])], int(lk[n][1]), float(lk[n][2]), float(lk[n][3])) if lock_specs else [simplify(c, cr[n], a.work, f'curls{n}', aggressive=n >= 1) for c in curls]
        att = [('head', 'acc_curls', tier_curls),
               ('head', 'acc_sunglasses', [simplify(g, 0.3, a.work, f'glasses{k}', aggressive=True) for k, g in enumerate(glasses)] if low_glasses else glasses), ('head', 'acc_studs', studs)]
        raw = os.path.join(a.work, f'chad_p5_L{n}.glb'); out = os.path.join(a.dest, f'chad_L{n}.glb')
        if a.body_fit:
            bprims = [body_fit_prim(pr, J) for pr in bprims]
        write_character(raw, f'chad_L{n}', bprims, J_fit, att, F['eyes'], image)
        # (Ultra is meshopt-compressed: it is fetched on a desktop. HD and Low are only quantised: they are the files folded
        # into the single-file page for phones and the artifact host, where the meshopt decoder's WebAssembly may be refused;
        # without it they need no decoder at all)
        gltfpack(['-i', raw, '-o', out, '-kn', '-ke', '-km', '-vp', '15', '-vt', '13'] + (['-cc', '-ce', 'ext'] if n == 0 else []))
        tb = sum(len(p['I']) for p in bprims); ta = {nm: sum(len(p['I']) for p in ps) for _b, nm, ps in att}
        rows.append({'tier': tier, 'file': f'chad_L{n}.glb', 'bytes': os.path.getsize(out), 'triangles': tb + sum(ta.values()), 'body': tb, **ta, 'body_draws': len({json.dumps(p['material'], sort_keys=True) for p in bprims}), 'texture': ' + '.join(([f'{tex.shape[1]}x{tex.shape[0]} atlas'] if n == 0 else ['vertex colours']) + ([f'{face["size"][n]}x{face["size"][n]} face'] if face else []))})
        print(json.dumps(rows[-1]))
    if len(rows) == 3:
        json.dump({'source': os.path.basename(a.src), 'visible_body_triangles': int(len(Iall)), 'head': {'face': a.face, 'glasses': a.glasses, 'stubble': a.stubble, 'brows': a.brows, 'mouth': a.mouth, 'jaw': a.jaw, 'nostrils': a.nostrils, 'nose_smooth': a.nose_smooth, 'body_fit': a.body_fit, 'photo': a.photo, 'lip_tint': a.lip_tint, 'face_texture': a.face_texture, 'fair': a.fair, 'warp': a.warp, 'ringlets': a.ringlets, 'locks': a.locks if lock_specs else None, 'hair': a.hair}, 'tiers': rows}, open(a.report, 'w'), indent=1)


if __name__ == '__main__':
    main()
