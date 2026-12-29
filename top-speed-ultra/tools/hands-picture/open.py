# The open push hand out of the owner's picture of it (owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png: "the look for the push hand"):
#   python3 tools/hands-picture/open.py <driver id: chad | luna> <work dir>
# The hand is cut out of that picture above the watch, laid straight (the middle finger up), given the picture's outline and a rounded depth, closed at the
# back, and written as src/onfoot/blocky/picture/<id>-open.ts (mesh, in the hand's own frame: mm, the wrist at 0, x to the thumb, y out of the back, z up the
# arm) and <id>-open.jpg (its skin). Chad's is the picture's own skin, brought to the tone of his hands on the wheel. Luna's is the same hand slimmer and
# shorter, in her tone, smoother, with her nails and her two rings painted in. Under the watch and the cuff the wrist is drawn on from the skin above it.
# <work dir>/<id>-open-look.jpg shows the cut, the texture and the mesh. Needs numpy, scipy and opencv-python-headless.
import sys, os, json, base64
import numpy as np, cv2
from scipy.spatial import Delaunay
ID, WORK = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = ROOT + '/src/onfoot/blocky/picture/'
SRC = ROOT + '/owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png'
CFG = {
  # L: wrist to the middle fingertip (mm); wide: across, against the picture's own; thick: the depth's share; cut: mm above the wrist where the picture's skin ends (the watch)
  'chad': dict(L=188, wide=1.0, thick=1.0, soft=0.0, wheel=(190, 150, 300, 280), wrist=56),
  'luna': dict(L=170, wide=0.9, thick=0.86, soft=0.55, wheel=(85, 150, 200, 290), wrist=47, nails=(0.80, 0.62, 0.60), grow=3.0,
               rings=[dict(at=(347, 372), wide=66, turn=2, stone=13), dict(at=(455, 470), wide=78, turn=-38, stone=0)]),
}[ID]
PX = 3.2                                           # texture px a mm (Chad's)
img = cv2.imread(SRC)
# (in the picture, px: the wrist's middle and the middle fingertip; the nails' middles, half sizes and turn, read off a crop twice the size from (60, 200))
c2 = lambda x, y: np.array([60 + x / 2, 200 + y / 2])
WR, TIP = c2(215, 702), c2(288, 73)
NAILS = [(168, 224, 19, 23, -4), (228, 142, 21, 25, -2), (288, 102, 23, 27, 0), (347, 144, 21, 25, 3), (503, 418, 22, 25, 32)]   # little, ring, middle, first, thumb
u = (TIP - WR); Lpx = np.hypot(*u); u /= Lpx; r = np.array([-u[1], u[0]]); S = 188 / Lpx            # mm a picture px (the picture's hand as Chad's)
X0, X1, Z0, Z1 = -62, 92, -196, 50                 # the canvas, mm: across (the thumb to the right) and along (the fingers up)
TW, TH = int((X1 - X0) * PX), int((Z1 - Z0) * PX)
# canvas px (c, r) -> picture px: WR + r * x / S - u * z / S ... as an affine map for warpAffine (dst -> src)
A = np.zeros((2, 3)); A[:, 0] = r / S / PX; A[:, 1] = -u / S / PX; A[:, 2] = WR + r * X0 / S - u * Z0 / S
flat = cv2.warpAffine(img, A, (TW, TH), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
to_canvas = lambda p: np.array([((p - WR) @ r * S - X0) * PX, (-(p - WR) @ u * S - Z0) * PX])
# ---- the skin: by colour, the piece the palm is in, its edge settled by GrabCut
hsv = cv2.cvtColor(flat, cv2.COLOR_BGR2HSV); lab = cv2.cvtColor(flat, cv2.COLOR_BGR2LAB)
m = (((hsv[..., 0] <= 22) | (hsv[..., 0] >= 172)) & (hsv[..., 1] > 45) & (hsv[..., 2] > 95) & (lab[..., 1] > 131)).astype(np.uint8)
n, lbl = cv2.connectedComponents(m); palm = to_canvas(c2(250, 520)).astype(int); m = (lbl == lbl[palm[1], palm[0]]).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
gc = np.where(cv2.erode(m, np.ones((9, 9), np.uint8)) > 0, cv2.GC_FGD, np.where(cv2.dilate(m, np.ones((13, 13), np.uint8)) > 0, cv2.GC_PR_FGD, cv2.GC_BGD)).astype(np.uint8)
gc[(m == 0) & (gc == cv2.GC_PR_FGD)] = cv2.GC_PR_BGD
cv2.grabCut(flat, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
m = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
n, lbl = cv2.connectedComponents(m); m = (lbl == lbl[palm[1], palm[0]]).astype(np.uint8)
ff = m.copy(); cv2.floodFill(ff, np.zeros((TH + 2, TW + 2), np.uint8), (0, 0), 1); m = m | (1 - ff)
m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
# ---- the wrist: the picture's skin ends at its watch. From a little above it the wrist is drawn on, each row the last good one, narrowing to the arm's width
zr = lambda z: int(round((z - Z0) * PX)); xc = lambda x: (x - X0) * PX
rcut = zr(-15); row = np.nonzero(m[rcut])[0]; a0, a1 = row.min(), row.max(); mid0 = (a0 + a1) / 2; w0 = a1 - a0
tex = flat.astype(np.float32); soft_ = cv2.GaussianBlur(tex, (0, 0), 3)
for rr in range(rcut, TH):
    t = min(1.0, (rr - rcut) / (zr(22) - rcut)); t = t * t * (3 - 2 * t); w = w0 + (CFG['wrist'] / CFG['wide'] * PX - w0) * t; mid = mid0 + (xc(1) - mid0) * t
    # (the skin above the cut, turned over at it: a row as far above as this one is below, never from higher than the back of the hand; its fine grain kept, its broad light and shade evened out with distance)
    k = rr - rcut; sr = rcut - 1 - (k % int(22 * PX) if (k // int(22 * PX)) % 2 == 0 else int(22 * PX) - 1 - k % int(22 * PX)); rowm = np.nonzero(m[sr])[0]; b0, b1 = rowm.min() + 3, rowm.max() - 3
    cols = np.arange(TW); src = np.clip((b0 + b1) / 2 + (cols - mid) * (b1 - b0) / w, b0, b1); lo = np.floor(src).astype(int); f = (src - lo)[:, None]
    line = tex[sr][lo] * (1 - f) + tex[sr][np.minimum(lo + 1, TW - 1)] * f; even = soft_[sr][lo]; flatc = soft_[rcut - 4][np.clip((mid0 + (cols - mid) * w0 / w).astype(int), a0 + 3, a1 - 3)]
    tex[rr] = (line - even + flatc) * (1 - 0.06 * t)
    m[rr] = 0; m[rr, int(round(mid - w / 2)):int(round(mid + w / 2)) + 1] = 1
# ---- outside the skin: the nearest skin's colour, so the outline never shows the picture's sky
_, lab_ = cv2.distanceTransformWithLabels(1 - m, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(m); look_up = np.zeros((lab_.max() + 1, 2), int); look_up[lab_[ys, xs]] = np.stack([ys, xs], 1); near = look_up[lab_]
inner = cv2.erode(m, np.ones((3, 3), np.uint8)); _, lab2 = cv2.distanceTransformWithLabels(1 - inner, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(inner); lu2 = np.zeros((lab2.max() + 1, 2), int); lu2[lab2[ys, xs]] = np.stack([ys, xs], 1); near2 = lu2[lab2]
filled = tex[near2[..., 0], near2[..., 1]]; tex = np.where(inner[..., None] > 0, tex, cv2.GaussianBlur(filled, (0, 0), 1.2))
if ID == 'luna':
    # (her nails are longer: each fingertip's outline goes on a little past the picture's, and the nail with it)
    for (x, y, a, b, turn) in NAILS:
        c = to_canvas(c2(x, y)); d = np.array([np.sin(np.radians(turn)), -np.cos(np.radians(turn))])
        cv2.ellipse(m, tuple(int(v) for v in c + d * CFG['grow'] * PX), (int(a * 0.5 * S * PX * 0.92), int(b * 0.5 * S * PX * 1.05)), turn, 0, 360, 1, -1)
# ---- the tone: as that driver's hands on the wheel (their texture's back of the hand), in linear light
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
wh = cv2.imread(OUT + ID + '.jpg'); x0, y0, x1, y1 = CFG['wheel']; want = lin(wh[y0:y1, x0:x1].reshape(-1, 3) / 255).mean(0)
back = (slice(zr(-80), zr(-28)), slice(int(xc(-24)), int(xc(26)))); T = lin(tex / 255)
if CFG['soft']:
    # (a man's hand in the picture: for her the veins, tendons and hairs go soft, the folds over the joints stay)
    smooth = cv2.bilateralFilter(T.astype(np.float32), 0, 0.06, 9); smooth = cv2.GaussianBlur(smooth, (0, 0), 5); fine = T - cv2.GaussianBlur(T, (0, 0), 2.2)
    T = T + (smooth + fine * 0.9 - T) * CFG['soft']
T *= want / T[back].reshape(-1, 3).mean(0)
if ID == 'luna':
    # her nails: a pale polish with one soft light down each, a little longer than the picture's
    P = np.array(CFG['nails'])[::-1]
    yy, xx = np.mgrid[0:TH, 0:TW].astype(np.float32)
    for (x, y, a, b, turn) in NAILS:
        c = to_canvas(c2(x, y)); q = np.radians(turn); d = np.array([np.sin(q), -np.cos(q)]); s = np.array([np.cos(q), np.sin(q)]); g = CFG['grow'] * PX
        px = (xx - c[0]) * s[0] + (yy - c[1]) * s[1]; py = (xx - c[0]) * d[0] + (yy - c[1]) * d[1]
        ra, rb = a * 0.5 * S * PX * 0.9, b * 0.5 * S * PX; e = (px / ra) ** 2 + ((py - g / 2) / (rb + g / 2)) ** 2
        k = np.clip((1.0 - e) / 0.22, 0, 1)[..., None]; shine = np.exp(-((px + ra * 0.25) / (ra * 0.3)) ** 2 - ((py - g * 0.4) / (rb * 0.9)) ** 2)[..., None]
        T = T * (1 - k) + (lin(P) * (0.82 + 0.16 * np.clip(1 - e, 0, 1)[..., None]) + 0.2 * shine) * k
        T *= 1 - 0.28 * (np.clip((1.18 - e) / 0.18, 0, 1) * np.clip((e - 0.9) / 0.12, 0, 1))[..., None] * (py < rb * 0.5)[..., None]
    # her rings, as her hands on the wheel wear them: gold bands, one with a stone
    for R in CFG['rings']:
        c = to_canvas(c2(*R['at'])); q = np.radians(R['turn']); s = np.array([np.cos(q), np.sin(q)]); d = np.array([-np.sin(q), np.cos(q)])
        px = (xx - c[0]) * s[0] + (yy - c[1]) * s[1]; py = (xx - c[0]) * d[0] + (yy - c[1]) * d[1]; half = R['wide'] * 0.25 * S * PX; hb = 1.3 * PX
        bow = py - 0.9 * PX * (1 - (px / half) ** 2)
        k = (np.clip((hb - np.abs(bow)) / 1.2, 0, 1) * (np.abs(px) < half + 1) * m)[..., None]
        gold = lin(np.array([0.36, 0.62, 0.85])) * (0.55 + 0.9 * np.exp(-((px - half * 0.15) / (half * 0.45)) ** 2) * (0.6 + 0.4 * np.cos(bow / hb * 1.4)))[..., None] + 0.5 * np.exp(-((px + half * 0.3) / (half * 0.12)) ** 2 - (bow / (hb * 0.5)) ** 2)[..., None]
        T = T * (1 - 0.3 * np.clip((hb + 2.5 - np.abs(bow - 1.5)) / 2.5, 0, 1)[..., None] * (np.abs(px) < half)[..., None] * (1 - k)) ; T = T * (1 - k) + gold * k
        if R['stone']:
            rs = R['stone'] * 0.5 * S * PX; rad = np.hypot(px, bow); ang = np.arctan2(bow, px)
            ks = np.clip((rs + 2.2 - rad) / 1.2, 0, 1)[..., None]; T = T * (1 - ks) + gold * 0 + lin(np.array([0.36, 0.62, 0.85])) * 0.9 * ks
            kd = np.clip((rs - rad) / 1.0, 0, 1)[..., None]; facet = 0.55 + 0.45 * np.cos(ang * 8 + rad * 0.9) * np.cos(rad / rs * 3.1)
            T = T * (1 - kd) + (np.array([0.95, 0.9, 0.86]) * (0.5 + 0.6 * facet)[..., None] + 0.5 * np.exp(-(rad / (rs * 0.35)) ** 2)[..., None]) * kd
tex8 = np.clip(srgb(np.clip(T, 0, 4)) * 255, 0, 255).astype(np.uint8)
cv2.imwrite(OUT + ID + '-open.jpg', tex8, [cv2.IMWRITE_JPEG_QUALITY, 88])
# ---- the mesh: the outline, two rings just inside it where the round is steep, a grid within; the same points for the back and the palm
dt = cv2.distanceTransform(m, cv2.DIST_L2, 5) / PX                          # mm from the outline
def ring(level, step):
    cs, _ = cv2.findContours((dt > level).astype(np.uint8) if level else m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); out = []
    for c in cs:
        c = c[:, 0].astype(np.float64); seg = np.hypot(*np.diff(np.vstack([c, c[:1]]), axis=0).T); L = seg.sum()
        if L < 30: continue
        k = max(8, int(L / (step * PX))); at = np.linspace(0, L, k, endpoint=False); cum = np.concatenate([[0], np.cumsum(seg)]); i = np.searchsorted(cum, at, side='right') - 1
        out.append(c[np.clip(i, 0, len(c) - 1)])
    return np.vstack(out)
edge = ring(0, 2.6); pts = [edge, ring(1.4, 3.2), ring(3.8, 4.2), ring(7, 5.5)]
gx, gy = np.meshgrid(np.arange(0, TW, 6.5 * PX), np.arange(0, TH, 5.6 * PX)); gx[1::2] += 3.25 * PX; g = np.stack([gx.ravel(), gy.ravel()], 1); gi = g.astype(int)
ok = (gi[:, 0] < TW) & (gi[:, 1] < TH); g = g[ok]; gi = gi[ok]; pts.append(g[dt[gi[:, 1], gi[:, 0]] > 9.5])
P2 = np.vstack(pts); nE = len(edge); tri = Delaunay(P2).simplices
cen = P2[tri].mean(1).astype(int); tri = tri[m[np.clip(cen[:, 1], 0, TH - 1), np.clip(cen[:, 0], 0, TW - 1)] > 0]
# (the rim of what is left: every point on an edge that only one triangle has. The back and the palm meet there, at no thickness, whether or not the point was one of the outline's:
# between the fingers the triangles that bridged the gap are gone and a grid point is on the rim. A triangle with all three points on the rim would be a flat double skin: split at its middle)
def rim_of(t):
    e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); r = np.zeros(len(P2), bool); r[u[c == 1].ravel()] = True; return r
rim = rim_of(tri); flat3 = rim[tri].all(1)
if flat3.any():
    add = P2[tri[flat3]].mean(1); k0 = len(P2); P2 = np.vstack([P2, add]); new = []
    for j, t in enumerate(tri[flat3]): new += [[t[0], t[1], k0 + j], [t[1], t[2], k0 + j], [t[2], t[0], k0 + j]]
    tri = np.vstack([tri[~flat3], np.array(new)]); rim = rim_of(tri)
# (the same for an edge inside the hand with both its ends on the rim, across the neck of a web: a point at its middle, off the rim)
for _ in range(4):
    e = np.sort(np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); pinch = u[(c == 2) & rim[u].all(1)]
    if not len(pinch): break
    for a_, b_ in pinch:
        has = (tri == a_).any(1) & (tri == b_).any(1); k0 = len(P2); P2 = np.vstack([P2, (P2[a_] + P2[b_]) / 2]); new = []
        for t in tri[has]: c_ = [v for v in t if v != a_ and v != b_][0]; new += [[a_, k0, c_], [k0, b_, c_]]
        tri = np.vstack([tri[~has], np.array(new)])
    rim = rim_of(tri)
d_ = dt[np.clip(P2[:, 1].astype(int), 0, TH - 1), np.clip(P2[:, 0].astype(int), 0, TW - 1)].astype(np.float64); d_[rim] = 0; d_[~rim] = np.maximum(d_[~rim], 0.6)
x = (P2[:, 0] / PX + X0) * CFG['wide'] + 2.0; z = (P2[:, 1] / PX + Z0) * CFG['L'] / 188
sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
# (how thick: a finger 8 mm either side of its middle, the palm 13, the wrist 16; round at the outline)
cap = (8.2 + 5.3 * sm(-104, -78, z) + 3.0 * sm(-14, 16, z)) * CFG['thick']; hgt = cap * np.sqrt(np.clip(1 - (1 - np.minimum(d_ / cap, 1)) ** 2, 0, 1))
mid = 1.0 + 3.0 * sm(-100, -185, z) - 1.0 * sm(-10, 20, z)
back = np.stack([x, mid + hgt, z], 1); front = np.stack([x, mid - 0.86 * hgt, z], 1)
inner_i = np.nonzero(~rim)[0]; remap = np.arange(len(P2)); remap[inner_i] = len(P2) + np.arange(len(inner_i))
pos = np.vstack([back, front[inner_i]]); uv = np.vstack([P2 / [TW, TH], (P2 / [TW, TH])[inner_i]])
# (the back as the picture is seen, so with x to the thumb and z down the picture its triangles turn this way round; the palm the other way)
tb = tri.copy(); n0 = np.cross(back[tb[:, 1]] - back[tb[:, 0]], back[tb[:, 2]] - back[tb[:, 0]]); flip = n0[:, 1] < 0; tb[flip] = tb[flip][:, ::-1]
tf = remap[tb][:, ::-1]; idx = np.vstack([tb, tf])
nrm = np.zeros_like(pos); fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])
for k in range(3): np.add.at(nrm, idx[:, k], fn)
nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
lo_ = pos.min(0); sz = pos.max(0) - lo_; b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
data = dict(id=ID, size=[TW, TH], verts=len(pos), tris=len(idx), lo=lo_.round(3).tolist(), span=sz.round(3).tolist(), pos=b64(np.round((pos - lo_) / sz * 65535).astype('<u2')),
            nrm=b64(np.round(nrm * 127).astype('i1')), uv=b64(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), idx=b64(idx.astype('<u2')))
open(OUT + ID + '-open.ts', 'w').write(f"// {ID}'s open push hand out of the owner's picture of it: made by tools/hands-picture/open.py, not by hand\nimport type {{ OpenData }} from '../picture-hands';\nconst data: Omit<OpenData, 'tex'> = {json.dumps(data)};\nexport default data;\n")
json.dump(dict(data, tex='data:image/jpeg;base64,' + base64.b64encode(open(OUT + ID + '-open.jpg', 'rb').read()).decode()), open(f'{WORK}/{ID}-open.json', 'w'))
print(ID, 'open hand: texture', TW, 'x', TH, os.path.getsize(OUT + ID + '-open.jpg'), 'bytes; verts', len(pos), 'tris', len(idx), 'module', os.path.getsize(OUT + ID + '-open.ts'), 'bytes; x', x.min().round(1), x.max().round(1), 'z', z.min().round(1), z.max().round(1), 'thick', hgt.max().round(1))
# ---- to look at: the cut on the picture, the texture, and the mesh from the back and from the thumb's side
vis = flat.copy(); vis[m == 0] = (vis[m == 0] * 0.3).astype(np.uint8); wire = tex8.copy()
for t in tb: cv2.polylines(wire, [P2[t].astype(np.int32)], True, (40, 255, 40), 1)
side = np.full((TH, 160, 3), 30, np.uint8)
for t in idx: cv2.polylines(side, [np.stack([80 + pos[t][:, 1] * PX, (pos[t][:, 2] * 188 / CFG['L'] - Z0) * PX], 1).astype(np.int32)], True, (200, 200, 200), 1)
cv2.imwrite(f'{WORK}/{ID}-open-look.jpg', np.hstack([vis, tex8, wire, side]))
