# One driver's hands out of the owner's picture, for the game: the mesh (closed, skinned to the hand's and forearm's bones), its
# texture, and where the game's own sleeve, cuff and watch go on that arm.
#   python3 tools/hands-picture/make.py <driver id> <work dir>           (needs <work dir>/<id>-rig.json from rig.mjs)
# reads  owner-refs/images/hands-target-2026-12-28/all-hands-target.png and cut/<id>-mask.png, -skin.png, -cuff.png or -sleeve.png,
#        tools/hands-picture/drivers.json (what differs per driver), data/A2.npy (panel px to the game's 1920 x 1350 frame)
# writes src/onfoot/blocky/picture/<id>.ts + <id>.jpg, and that driver's line in src/onfoot/blocky/picture/fit.json
# Needs numpy, scipy, opencv-python-headless (PYTHONPATH may point at a folder they were installed to with pip --target).
import sys, os, json, base64
import cv2, numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import map_coordinates
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import spsolve

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
REF = ROOT + '/owner-refs/images/hands-target-2026-12-28/'; OUT = ROOT + '/src/onfoot/blocky/picture/'
ID, WORK = sys.argv[1], sys.argv[2]
ALL = json.load(open(HERE + '/drivers.json')); O = {**ALL['default'], **ALL.get(ID, {})}
K = 4; PW, PH = 557, 280                                   # (the cut-outs are four times the panel's own pixels)
sheet = cv2.imread(REF + 'all-hands-target.png'); px, py = O['panel']; panel = sheet[py:py + PH, px:px + PW]
big = cv2.resize(panel, (PW * K, PH * K), interpolation=cv2.INTER_CUBIC)
CUT = O.get('cut', ID)                                     # (whose cut-out: the panel named Chadaline is the game's driver-f)
rd = lambda n, f=0: cv2.imread(REF + 'cut/' + CUT + '-' + n + '.png', f) if os.path.exists(REF + 'cut/' + CUT + '-' + n + '.png') else None
mask_all = rd('mask'); skin_img = rd('skin', 1); cloth = rd('cuff'); cloth = rd('sleeve') if cloth is None else cloth
if cloth is None: cloth = np.zeros_like(mask_all)
for sd_, px_ in O.get('crop', {}).items(): mask_all[int((PH - px_) * K):, (slice(PW * K // 2, None) if sd_ == 'R' else slice(0, PW * K // 2))] = 0     # (`crop`, by side: the last panel px of that arm left out, where a bare forearm would come nearer the driver than the mesh may: tests/picture-hands.mjs)

# ---- the camera: the seat's settled view, the arms' frame to the 1920 x 1350 frame; panel px to that frame
rig = json.load(open(f'{WORK}/{ID}-rig.json')); MM = lambda e: np.array(e, float).reshape(4, 4).T
# (the camera is the seat's settled one, the same for every driver: data/seat.json. A driver's own rig gives the arm's bones only: its camera may have been read in a bend of the road, a hand's breadth off)
C = np.array(json.load(open(HERE + '/data/seat.json'))['C']).reshape(4, 4); Ci = np.linalg.inv(C); Wi = np.linalg.inv(MM(rig['world']))
A = np.load(HERE + '/data/A2.npy'); Ai = np.linalg.inv(np.r_[A, [[0, 0, 1]]]); SH = np.zeros(2)
f = np.linalg.norm(C[0, :3]) * 960; PXM = np.hypot(A[0, 0], A[1, 0]) / f      # (a panel px is this many metres wide per metre of depth)
B0 = {b['name']: (Wi @ MM(b['m']))[:3, 3] for b in rig['bones']}
# (the elbows with the picture's hands on, from elbow.mjs once this has run a first time: the rig's own are for the hands with fingers, whose wrist is somewhere else)
ELBOW = np.array(json.load(open(f'{WORK}/{ID}-elbow.json'))['elbow']) if os.path.exists(f'{WORK}/{ID}-elbow.json') else None
if ELBOW is None: print('no elbow.json yet: the forearm is aimed at the rig\'s elbow. Run elbow.mjs, then this again')
def to_sheet(p): return np.c_[np.asarray(p, float) + SH, np.ones(len(p))] @ A.T
def ray(p):                                                 # panel points -> a function of camera depth (m) giving points in the arms' frame
    s = to_sheet(p); x = s[:, 0] / 960 - 1; y = 1 - s[:, 1] / 675
    a = [(np.c_[x, y, np.full(len(x), z), np.ones(len(x))] @ Ci.T) for z in (-.5, .9)]; a = [q[:, :3] / q[:, 3:] for q in a]; u = a[1] - a[0]
    w = C[3]; c0 = a[0] @ w[:3] + w[3]; c1 = a[1] @ w[:3] + w[3]; return lambda D: a[0] + u * ((np.asarray(D) - c0) / (c1 - c0))[:, None]
def proj(p):
    q = np.c_[p, np.ones(len(p))] @ C.T; s = np.c_[(q[:, 0] / q[:, 3] + 1) * 960, (1 - q[:, 1] / q[:, 3]) * 675]; return (np.c_[s, np.ones(len(s))] @ Ai.T)[:, :2] - SH, q[:, 3]
EYE = ray(np.array([[0., 0.]]))(np.array([0.]))[0]

# ---- our rim (the shared one: spec.ts rimAt), in the wheel's own frame
TILT = -.38; Rt = np.array([[1, 0, 0], [0, np.cos(TILT), -np.sin(TILT)], [0, np.sin(TILT), np.cos(TILT)]]); HUB = np.array([-.37, .8, -.42])
c2w = lambda p: (np.asarray(p) - HUB) @ Rt; w2c = lambda p: np.asarray(p) @ Rt.T + HUB
aa = np.linspace(0, 2 * np.pi, 721)[:-1]; rx = np.cos(aa) * .178; ry = np.sin(aa) * .178; fb, ft = -.178 * .74, .178 * .93; lo = ry < fb; hi = ry > ft
rx = np.where(lo, rx * 1.04, rx); ry = np.where(lo, fb + (ry - fb) * .16, np.where(hi, ft + (ry - ft) * .45, ry))
bul = lambda a: np.exp(-(np.arctan2(np.sin(a), np.cos(a)) ** 2) / .22) + np.exp(-(np.arctan2(np.sin(a - np.pi), np.cos(a - np.pi)) ** 2) / .22)
def rim_front(p):                                           # how deep the rim's near face lies on each panel point's line of sight (inf: beside it)
    r = ray(p); best = np.full(len(p), np.inf)
    for D in np.arange(.40, .64, .0015):
        q = c2w(r(np.full(len(p), D))); a = np.arctan2(q[:, 1], q[:, 0]); i = np.round(a / (2 * np.pi) * 720).astype(int) % 720
        rr = np.hypot(q[:, 0], q[:, 1]) - np.hypot(rx[i], ry[i]); A1 = .0185 + .006 * bul(a); B1 = .0235 + .006 * bul(a)
        best = np.where(((rr / A1) ** 2 + (q[:, 2] / B1) ** 2 < 1) & np.isinf(best), D, best)
    return best
def inflate(m):                                             # the height of a rounded body over an outline: the root of a Poisson sheet (panel px)
    h, w = m.shape; idx = -np.ones(m.shape, int); ys, xs = np.nonzero(m); idx[ys, xs] = range(len(ys)); n = len(ys); R = []; Q = []; V = []
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        j = idx[np.clip(ys + dy, 0, h - 1), np.clip(xs + dx, 0, w - 1)]; ok = j >= 0; R.append(np.nonzero(ok)[0]); Q.append(j[ok]); V.append(-np.ones(ok.sum()))
    R.append(np.arange(n)); Q.append(np.arange(n)); V.append(np.full(n, 4.)); M = csr_matrix((np.concatenate(V), (np.concatenate(R), np.concatenate(Q))), shape=(n, n))
    u = spsolve(M.tocsc(), np.full(n, 2.)); o = np.zeros(m.shape); o[ys, xs] = np.sqrt(np.maximum(u, 0)); return o
samp = lambda img, p, k=K: map_coordinates(img, [p[:, 1] * k, p[:, 0] * k], order=1)

# ---- each arm's cut-out: the skin (hand, wrist, a bare forearm), a little of it on under the cloth; left of the panel is the left hand
k3 = np.ones((3, 3), np.uint8); whole = (mask_all > 127).astype(np.uint8); cl = (cloth > 40).astype(np.uint8)
skin0 = whole & (1 - cv2.dilate(cl, k3, iterations=2))
def side_of(m, left):
    n, l, st, ce = cv2.connectedComponentsWithStats(m); best = max([i for i in range(1, n) if (ce[i][0] < PW * K / 2) == left], key=lambda i: st[i, 4]); return (l == best).astype(np.uint8)
FOUND = {}
def arm(side):
    left = side == 'L'; SH[:] = O['slide'][side]
    skin = side_of(skin0, left); mine = cv2.dilate(skin, k3, iterations=40) & cl                    # (this arm's cloth)
    under = cv2.dilate(skin, k3, iterations=int(O['under'] * K / 2 + 1)) & cv2.dilate(mine, k3, iterations=3) & whole if mine.any() else 0 * skin
    m = side_of(cv2.morphologyEx(skin | under, cv2.MORPH_CLOSE, k3, iterations=3), left) * 255
    # ---- the knuckles over the rim and the wrist: given, or found (the rim's middle line through the hand; then a hand's length down the arm)
    ys, xs = np.nonzero(m); cen = np.array([xs.mean(), ys.mean()]) / K
    # (found: with a sleeve or cuff, the wrist is just before where the cloth begins, and the knuckles a hand's length from it toward the far end of the skin: where the rim's
    # middle line crosses the hand if that is about that far, else straight along. With a bare arm: the rim's crossing, then a hand's length toward the arm's far end.
    # Both are a first guess: look at <work>/<id>-points.jpg, and type better ones into drivers.json as `kn` and `wr` when they are off)
    th = np.linspace(0, np.pi, 400); rimp, _ = proj(w2c(np.c_[np.cos(th) * .178, np.sin(th) * .178, np.zeros(400)])); on = samp(m.astype(float), rimp) > 127; cross = rimp[on].mean(0) if on.any() else cen
    P = np.array([xs, ys]).T / K
    if mine.any():
        cy, cx = np.nonzero(mine & cv2.dilate(skin, k3, iterations=5)); edge = np.array([cx.mean(), cy.mean()]) / K; tip = P[np.argmax(np.hypot(*(P - edge).T))]; u = (tip - edge) / np.linalg.norm(tip - edge)
        wr0 = edge + u * 5; kn0 = cross if 0.6 * O['hand'] < np.linalg.norm(cross - wr0) < 1.3 * O['hand'] else wr0 + u * min(O['hand'], 0.85 * np.linalg.norm(tip - wr0))
    else:
        kn0 = cross; far0 = P[np.argmax(np.hypot(*(P - kn0).T))]; wr0 = kn0 + (far0 - kn0) / np.linalg.norm(far0 - kn0) * O['hand']
    kn = np.array(O['kn'][side], float) if O.get('kn', {}).get(side) else kn0; wr = np.array(O['wr'][side], float) if O.get('wr', {}).get(side) else wr0
    FOUND[side] = (kn0, wr0, kn, wr); print(side, 'found kn', kn0.round(1), 'wr', wr0.round(1), '; used kn', kn.round(1), 'wr', wr.round(1))
    far = P[np.argmax(np.hypot(*(P - kn).T))]; d = (far - kn) / np.linalg.norm(far - kn)
    # (where the cloth begins on the arm's middle line, and a point further along it)
    if mine.any(): cy, cx = np.nonzero(mine & cv2.dilate(skin, k3, iterations=5)); c0 = np.array([cx.mean(), cy.mean()]) / K; d = (c0 - wr) / np.linalg.norm(c0 - wr)
    else: c0 = far
    Dk, Dw = O['Dk'], O['Dw']; E = ELBOW[1 if left else 0] if ELBOW is not None else B0['fore1' if left else 'fore0']
    W = ray(wr[None])([Dw])[0]; Kn = ray(kn[None])([Dk])[0]
    ax = np.concatenate([Kn + (Kn - W) * np.linspace(.8, 0, 9)[:-1, None], Kn + (W - Kn) * np.linspace(0, 1, 20)[:-1, None], W + (E - W) * np.linspace(0, .96, 40)[:, None]]); ap, aD = proj(ax); aD[:9] = Dk
    sm = np.convolve(np.pad(aD, 4, 'edge'), np.ones(9) / 9, 'valid'); aD = np.where(np.arange(len(aD)) < 34, sm, aD); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ap, axis=0), axis=1))]
    def along(p):                                             # the middle line's depth beside each panel point, and how far along it that is (panel px)
        b = np.full(len(p), 1e9); o = np.zeros(len(p)); t0 = np.zeros(len(p))
        for i in range(len(ap) - 1):
            v = ap[i + 1] - ap[i]; t = ((p - ap[i]) @ v) / (v @ v); t = np.clip(t, -9 if i == 0 else 0, 9 if i == len(ap) - 2 else 1); e = np.linalg.norm(p - ap[i] - t[:, None] * v, axis=1); q = e < b; b[q] = e[q]
            tt = np.clip(t, 0, 1); o[q] = (aD[i] + (aD[i + 1] - aD[i]) * tt)[q]; t0[q] = (s[i] + (s[i + 1] - s[i]) * tt)[q]
        return o, t0
    # ---- points: along the outline, a ring just inside it (the side turns quickly there), and a lattice inside
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(cs, key=len)[:, 0].astype(float); sg = 5.5 * K / 3; r = int(3.3 * sg)
    ker = np.exp(-.5 * (np.arange(-r, r + 1) / sg) ** 2); ker /= ker.sum(); c = np.stack([np.convolve(np.r_[c[-r:, i], c[:, i], c[:r, i]], ker, 'valid') for i in (0, 1)], 1)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[c, c[:1]], axis=0), axis=1))]; N = int(L[-1] / (O['edge'] * K)); u = np.arange(N) / N * L[-1]; cc = np.r_[c, c[:1]]; B = np.stack([np.interp(u, L, cc[:, i]) for i in (0, 1)], 1) / K
    st = O['grid']; dist = cv2.distanceTransform(m, cv2.DIST_L2, 5) / K; rows = np.arange(0, PH, st * .866)
    I = np.concatenate([np.stack([np.arange(0, PW, st) + (st / 2 if j % 2 else 0), np.full(len(np.arange(0, PW, st)), y)], 1) for j, y in enumerate(rows)]); I = I[(samp(dist, I) > 3.2) & (I[:, 0] > 3) & (I[:, 0] < PW - 4) & (I[:, 1] < PH - 4)]   # (not on the panel's own edge either, where an arm that runs out of the picture has its outline: a lattice point on that line leaves the mesh open)
    nr = np.roll(B, -1, 0) - np.roll(B, 1, 0); nr = np.stack([-nr[:, 1], nr[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1)[:, None]; r1 = B + nr * 1.6
    if samp(dist, r1).mean() < .6: r1 = B - nr * 1.6
    pts = np.r_[B, r1, I]; nb = len(B); tri = Delaunay(pts).simplices; poly = B.astype(np.float32).reshape(-1, 1, 2); tri = tri[[cv2.pointPolygonTest(poly, (float(x), float(y)), False) > 0 for x, y in pts[tri].mean(1)]]
    # ---- depth: the middle line's, less a rounded height, held in front of our rim
    hm = inflate(cv2.resize(m, None, fx=1 / K, fy=1 / K, interpolation=cv2.INTER_AREA) > 127); hh = samp(cv2.GaussianBlur(hm, (0, 0), 1.0), pts, 1); hh[:nb] = 0
    base, t0 = along(pts); mm = base * PXM; sw = float(along(wr[None])[1][0]); sk = float(along(kn[None])[1][0])
    q = np.clip((t0 - sk) / (sw - sk), 0, 1.6); cap = np.interp(q, [0, .35, 1, 1.3], O['cap']); h = hh * mm * np.interp(q, [0, .8, 1, 1.35], [.62, .62, .76, 1.]); h = np.where(q > 1.35, h, cap * np.tanh(h / cap))
    D = base - h; rf = rim_front(pts); near = np.where(np.isinf(rf), 9, rf); over = np.interp(hh, [0, 2, 6, 14], [.0015, .006, .012, .016]); want = np.where(near < 9, near - over, 9); D1 = np.minimum(D, want)
    ed = np.unique(np.sort(np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [0, 2]]], 1), axis=0); G = csr_matrix((np.ones(2 * len(ed)), (np.r_[ed[:, 0], ed[:, 1]], np.r_[ed[:, 1], ed[:, 0]])), shape=(len(pts), len(pts))); deg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    for it in range(60): D1 = np.minimum(D1 * .4 + .6 * (G @ D1) / deg, np.minimum(D + .004, want)) if it < 45 else np.minimum(D1 * .5 + .5 * (G @ D1) / deg, want)
    edge = np.minimum(base[:nb], D1[:nb] + .02); lim = np.where(near[:nb] < 9, near[:nb] - .001, 9)
    for _ in range(40): edge = np.minimum((np.roll(edge, 1) + np.roll(edge, -1) + 2 * edge) / 4, lim)
    rr = np.arange(nb); D1[nb + rr] = np.minimum(D1[nb + rr], edge - .002); D1[:nb] = edge
    # (the wrist goes in under the cloth: past its edge the skin sinks toward the arm's middle)
    lt = (pts - c0) @ d; sink = O['sink'] * np.clip((lt + 2) / 12, 0, 1) ** 1.5 if mine.any() else 0; D1 = D1 + sink
    # (a bare arm: the picture ends where the panel does, a third of the way up the forearm, and the game's own forearm goes on from there. Over the last stretch before the
    # panel's edge the picture's skin runs out into it: its tone goes to the game's (the texture, below), its surface turns to a round arm's, and it thins in screen dots)
    bare = not mine.any(); run = None
    if bare:
        e_ = (B[:, 0] < 2.5) | (B[:, 0] > PW - 3.5) | (B[:, 1] > PH - 3.5); mid = np.c_[np.interp(np.arange(0, s[-1], .5), s, ap[:, 0]), np.interp(np.arange(0, s[-1], .5), s, ap[:, 1])]
        ins = (mid[:, 0] > 1) & (mid[:, 0] < PW - 2) & (mid[:, 1] < PH - 2); tb = float(np.arange(0, s[-1], .5)[ins].max()) - O['fadeEnd']; run = dict(tb=tb, tone=[tb - O['fade'][0], tb - O['fade'][1]], dots=[tb - O['fade'][2], tb], first=float(t0[:nb][e_].min()) if e_.any() else tb)
    Fp = ray(pts)(D1); back = np.maximum(base, edge.mean()) + h * .8 + sink * .2; back[:nb] = D1[:nb]; back = np.maximum(back, D1 + .001 * (np.arange(len(pts)) >= nb)); Bp = ray(pts)(back)
    pos = np.r_[Fp, Bp[nb:]]; mp = np.r_[np.arange(nb), np.arange(nb, len(pts)) + len(pts) - nb]
    a, b, cx_ = [pts[tri[:, i]] for i in range(3)]; ar = (b[:, 0] - a[:, 0]) * (cx_[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (cx_[:, 0] - a[:, 0]); t1 = np.where((ar > 0)[:, None], tri[:, [0, 2, 1]], tri); idx = np.r_[t1, mp[t1][:, [0, 2, 1]]]
    nn = np.zeros_like(pos); fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]]); [np.add.at(nn, idx[:, i], fn) for i in range(3)]; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-12
    if (nn[nb:len(pts)] @ (EYE - pos[nb:len(pts)].mean(0))).mean() < 0: idx = idx[:, [0, 2, 1]]; nn = -nn        # (the near side faces the driver)
    ve = EYE - pos[:nb]; ve /= np.linalg.norm(ve, axis=1)[:, None]; nn[:nb] = nn[:nb] + .75 * ve; nn[:nb] /= np.linalg.norm(nn[:nb], axis=1)[:, None]
    vf = EYE - pos[nb:len(pts)]; vf /= np.linalg.norm(vf, axis=1)[:, None]; nn[nb:len(pts)] += .55 * vf; nn[nb:len(pts)] /= np.linalg.norm(nn[nb:len(pts)], axis=1)[:, None]
    uvp = np.r_[pts, pts[nb:]]; ta = np.r_[t0, t0[nb:]]; w = np.clip((ta - sw - O['blend'][0]) / (O['blend'][1] - O['blend'][0]), 0, 1); w = w * w * (3 - 2 * w)
    sstep = lambda x, a_, b_: (lambda q_: q_ * q_ * (3 - 2 * q_))(np.clip((x - a_) / (b_ - a_), 0, 1)); fade = np.zeros(len(pos))
    if bare:
        g_ = sstep(ta, *run['tone']); Wn = ray(wr[None])([Dw])[0]; fdn = (E - Wn) / np.linalg.norm(E - Wn); rad = pos - (Wn + fdn * ((pos - Wn) @ fdn)[:, None]); rad /= np.linalg.norm(rad, axis=1)[:, None] + 1e-9
        nn = nn * (1 - g_)[:, None] + rad * g_[:, None]; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-12; fade = sstep(ta, *run['dots'])
    # ---- where the game's own cuff, sleeve and watch go: m up the forearm from the wrist, and how wide the arm is there
    fd = (E - W) / np.linalg.norm(E - W); ts = np.linspace(-.03, .2, 461)
    # (and narrows there, toward the forearm's own line: the cuff that goes over it is round, the cut-out's end is as broad as the hand)
    if mine.any(): la = np.r_[lt, lt[nb:]]; g = (O['narrow'] * np.clip(la / 8, 0, 1))[:, None]; cpt = W + fd * ((pos - W) @ fd)[:, None]; pos = pos * (1 - g) + cpt * g
    lp, lD = proj(W + fd * ts[:, None]); lp, lD = proj(W + fd * ts[:, None]); fit = dict(wrist=c2w(W).round(5).tolist())
    def up_of(p): return float(ts[np.argmin(np.linalg.norm(lp - p, axis=1))])
    def wide_at(t, mk):                                        # the cut-out's width across the arm there (m), at the middle line's depth
        i = np.argmin(abs(ts - t)); v = lp[min(i + 4, 460)] - lp[max(i - 4, 0)]; v /= np.linalg.norm(v); n_ = np.array([-v[1], v[0]]); e = np.arange(-60, 60, .25); on = samp(mk.astype(float), lp[i] + e[:, None] * n_) > .5
        return float(on.sum() * .25 * lD[i] * PXM)
    if mine.any():
        cy, cx = np.nonzero(mine); cp = (np.c_[cx, cy] / K)[::5]; j = np.argmin(np.linalg.norm(cp[:, None] - lp[None, ::4], axis=2), axis=1) * 4; ok = np.linalg.norm(cp - lp[j], axis=1) < 4; t_ = ts[j[ok]]
        fit.update(cuff=[round(float(np.percentile(t_, 2)), 4), round(float(np.percentile(t_, 98)) + O['cuffMore'], 4)], wide=[round(wide_at(np.percentile(t_, 2) - .004, skin), 4), round(wide_at(np.percentile(t_, 50), mine), 4)])
    print(side, 'kn', kn.round(1), 'wr', wr.round(1), 'cloth from', np.round(c0, 1), 'verts', len(pos), 'tris', len(idx), 'knuckle to wrist mm', round(np.linalg.norm(Kn - W) * 1000), 'wrist to elbow mm', round(np.linalg.norm(E - W) * 1000), 'depth', D1.min().round(3), D1.max().round(3), fit)
    fit['elbow'] = E.round(5).tolist()
    if bare:
        mid_at = lambda t_: np.array([np.interp(t_, s, ap[:, 0]), np.interp(t_, s, ap[:, 1])]); a_, b_ = run['dots']; fit.update(bare=[round(up_of(mid_at(a_)), 4), round(up_of(mid_at(b_)), 4)], bareWide=[round(wide_at(up_of(mid_at(a_)), skin), 4), round(wide_at(up_of(mid_at(min(b_, run['first'] - 2))), skin), 4)])
        fit['bareMid'] = [ray(mid_at(t_)[None])(along(mid_at(t_)[None])[0])[0].round(5).tolist() for t_ in (a_, b_)]   # (the middle of the picture's arm where its skin begins to run out and where it has, the arms' frame: the game's forearm is put on that line there)
    return dict(pos=pos, nrm=nn, uvp=uvp, idx=idx, w=w, f=fade, m=m, skin=skin, fit=fit, bone=3 if left else 0, along=along, run=run)

R, Lh = arm('R'), arm('L'); SH[:] = 0

# ---- the texture: the picture's own skin (helper 4's, its broad light taken down, or the panel's), each hand's part of it, side by side
src = (skin_img if O['skin'] != 'panel' and skin_img is not None else big).astype(np.float32)
if O['skin'] == 'mix' and skin_img is not None:
    # (helper 4's skin has no watch or ring and little of the picture's broad light: that much of the light is put back, but not where the two differ in more than light)
    g = lambda x, s_: cv2.GaussianBlur(x, (0, 0), s_ * K); lum = lambda x: x @ np.array([.114, .587, .299], np.float32) + 1; lit = g(lum(big.astype(np.float32)), 5) / g(lum(src), 5)
    odd = g((np.abs(big.astype(np.float32) / lum(big.astype(np.float32))[..., None] - src / lum(src)[..., None]).sum(2) > .16).astype(np.float32), 1.5) > .25; odd = cv2.dilate(odd.astype(np.uint8), k3, iterations=4 * K)
    lit = np.where(odd > 0, np.nan, np.clip(lit, .55, 1.25)); fill = g(np.nan_to_num(lit), 6) / np.maximum(g((odd == 0).astype(np.float32), 6), 1e-3); lit = g(np.where(odd > 0, fill, lit), 1.5); src = src * (lit ** O['mix'])[..., None]
TONE = None                                              # (a bare arm: the picture's own forearm's tone just before it runs out, both arms' as one; the game's skin is given it, fit `skin`)
def tex_of(a, side):
    ins = cv2.erode(a['skin'] * 255, k3, iterations=5); _, lab = cv2.distanceTransformWithLabels((ins == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(ins); lut = np.zeros((lab.max() + 1, 2), int); lut[lab[ys, xs]] = np.c_[ys, xs]; n = lut[lab]; t = np.where((ins == 0)[..., None], cv2.GaussianBlur(src[n[..., 0], n[..., 1]], (0, 0), 2.5), src)
    ys, xs = np.nonzero(a['m']); x0, x1, y0, y1 = max(0, xs.min() - 12), min(PW * K, xs.max() + 13), max(0, ys.min() - 12), min(PH * K, ys.max() + 13); t = t[y0:y1, x0:x1] * np.array(O['gain'])[::-1] * np.atleast_1d(O.get('side', {}).get(side, 1))[::-1]   # (side: one hand's own gain, where the game's sun finds it more than the other)
    if a['run'] is not None and TONE is not None:
        # (toward the panel's edge a bare arm's skin goes to the game's own forearm's: its flat tone, with half of the picture's fine grain left on it; `seam` trims that tone)
        gy, gx = np.mgrid[y0:y1:4, x0:x1:4]; tt = a['along'](np.c_[gx.ravel(), gy.ravel()] / K)[1].reshape(gx.shape); g_ = cv2.resize(tt.astype(np.float32), (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR); lo_, hi_ = a['run']['tone']; g_ = np.clip((g_ - lo_) / (hi_ - lo_), 0, 1); g_ = (g_ * g_ * (3 - 2 * g_))[..., None]
        tone = TONE * np.array(O.get('seam', {}).get(side, [1, 1, 1]))[::-1]
        soft = cv2.GaussianBlur(t, (0, 0), 5 * K); grain = np.clip(t / np.maximum(soft, 1), .5, 1.6) ** .5; t = t * (1 - g_) + tone * grain * g_
    return t, (x0, y0)
if R['run'] and Lh['run']:
    zone = []
    for a_, sd in ((R, 'R'), (Lh, 'L')):
        ys, xs = np.nonzero(cv2.erode(a_['skin'], k3, iterations=10)); tt = a_['along'](np.c_[xs, ys][::7] / K)[1]; lo_, hi_ = a_['run']['tone']; q = (tt > lo_ - 22) & (tt < lo_ + 6); zone.append(src[ys[::7][q], xs[::7][q]].mean(0) * np.array(O['gain'])[::-1] * np.atleast_1d(O.get('side', {}).get(sd, 1))[::-1])
    TONE = np.mean(zone, 0); print('the forearms tone (b, g, r)', np.round(zone, 1).tolist(), '->', TONE.round(1))
tR, oR = tex_of(R, 'R'); tL, oL = tex_of(Lh, 'L'); S = O['tex']                # (S: texture px per cut-out px)
Hh = max(tR.shape[0], tL.shape[0]); Wd = tL.shape[1] + tR.shape[1]; atlas = np.zeros((Hh, Wd, 3), np.float32); atlas[:tL.shape[0], :tL.shape[1]] = tL; atlas[:tR.shape[0], tL.shape[1]:] = tR
atlas = np.where(atlas.sum(2, keepdims=True) == 0, np.array(O['gain'])[::-1] * src[R['skin'] > 0].mean(0), atlas)
atlas = cv2.resize(np.clip(atlas, 0, 255).astype(np.uint8), None, fx=S, fy=S, interpolation=cv2.INTER_AREA if S < 1 else cv2.INTER_CUBIC); TH, TW = atlas.shape[:2]
os.makedirs(OUT, exist_ok=True); cv2.imwrite(OUT + ID + '.jpg', atlas, [cv2.IMWRITE_JPEG_QUALITY, O['jpeg']])
def uv_of(a, o, x_off): p = (a['uvp'] * K - np.array(o) + [x_off, 0]) * S; return np.c_[p[:, 0] / TW, p[:, 1] / TH]
parts = [(R, uv_of(R, oR, tL.shape[1])), (Lh, uv_of(Lh, oL, 0))]         # (right first, as the bones are: 0-2 right, 3-5 left)
pos = np.concatenate([a['pos'] for a, _ in parts]); nrm = np.concatenate([a['nrm'] for a, _ in parts]); uv = np.concatenate([u for _, u in parts]); w = np.concatenate([a['w'] for a, _ in parts]); fd_ = np.concatenate([a['f'] for a, _ in parts])
idx = np.concatenate([R['idx'], Lh['idx'] + len(R['pos'])]); lo_ = pos.min(0); sz = pos.max(0) - lo_
b64 = lambda x: base64.b64encode(np.ascontiguousarray(x).tobytes()).decode()
data = dict(id=ID, size=[TW, TH], verts=[len(R['pos']), len(Lh['pos'])], tris=[len(R['idx']), len(Lh['idx'])], lo=lo_.round(5).tolist(), span=sz.round(5).tolist(),
            pos=b64(np.round((pos - lo_) / sz * 65535).astype('<u2')), nrm=b64(np.round(nrm * 127).astype('i1')), uv=b64(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), w=b64(np.round(w * 255).astype('u1')), **(dict(f=b64(np.round(fd_ * 255).astype('u1'))) if fd_.any() else {}), idx=b64(idx.astype('<u2' if len(pos) < 65536 else '<u4')))
open(OUT + ID + '.ts', 'w').write(f"// {ID}'s hands out of the owner's picture: made by tools/hands-picture/make.py, not by hand\nimport type {{ PictureData }} from '../picture-hands';\nconst data: Omit<PictureData, 'tex'> = {json.dumps(data)};\nexport default data;\n")
fp = OUT + 'fit.json'; fits = json.load(open(fp)) if os.path.exists(fp) else {}
both = lambda k_: [R['fit'].get(k_), Lh['fit'].get(k_)]
lin = lambda c: [round(float(v), 4) for v in np.where(np.asarray(c) / 255 <= .04045, np.asarray(c) / 255 / 12.92, ((np.asarray(c) / 255 + .055) / 1.055) ** 2.4)]
fits[ID] = dict(**(dict(skin=lin(np.clip(TONE[::-1] * np.array(O.get('arm', [1, 1, 1])), 0, 255))) if TONE is not None else {}), **(dict(tone=[round(v, 4) for v in rig['skin']]) if ID.startswith('driver') and rig.get('skin') else {}), **(dict(rings=True) if O.get('rings') else {}), wrist=both('wrist'), cuff=both('cuff'), wide=both('wide'), elbow=both('elbow'), **(dict(bare=both('bare'), bareWide=both('bareWide'), bareMid=both('bareMid')) if R['run'] or Lh['run'] else {}), **O.get('fit', {}))
json.dump(fits, open(fp, 'w'), indent=1, sort_keys=True);
INDEX = """// who has hands out of the owner's picture: made by tools/hands-picture/make.py (and open.py, the open push hand), not by hand
import type { OpenData, PictureData } from '../picture-hands';
// (each driver's picture is a file of its own beside their mesh, fetched with it. Vite finds the pictures here as it builds the game. A test that bundles the game's code
// without Vite has no build mode, takes no picture and needs no loader for one: until 2026-12-28 each mesh imported its own .jpg, and every such test stopped at it)
const TEX: Record<string, () => Promise<string>> = import.meta.env?.MODE ? import.meta.glob<string>('./*.jpg', { query: '?url', import: 'default' }) : {};
const tex = (n: string) => TEX[`./${n}.jpg`]?.() ?? Promise.resolve('');
const one = (id: string, mesh: () => Promise<{ default: Omit<PictureData, 'tex'> }>, open?: () => Promise<{ default: Omit<OpenData, 'tex'> }>) => () => Promise.all([mesh(), tex(id), open?.(), open ? tex(id + '-open') : '']).then(([m, t, o, ot]) => ({ default: { ...m.default, tex: t, ...(o ? { open: { ...o.default, tex: ot } } : {}) } as PictureData }));
export const PICTURE_DATA: Record<string, () => Promise<{ default: PictureData }>> = {
"""
open(OUT + 'index.ts', 'w').write(INDEX + ''.join(f"  '{k}': one('{k}', () => import('./{k}')" + (f", () => import('./{k}-open')" if os.path.exists(OUT + k + '-open.ts') else '') + "),\n" for k in sorted(fits) if os.path.exists(OUT + k + '.ts')) + "};\n")
json.dump(dict(data, tex='data:image/jpeg;base64,' + base64.b64encode(open(OUT + ID + '.jpg', 'rb').read()).decode(), fit=fits[ID]), open(f'{WORK}/{ID}-picture.json', 'w'))
print('texture', TW, 'x', TH, os.path.getsize(OUT + ID + '.jpg'), 'bytes;', 'verts', len(pos), 'tris', len(idx), 'module', os.path.getsize(OUT + ID + '.ts'), 'bytes')
# (the panel, four times its size, with each hand's knuckle and wrist points on it: found ones as rings, used ones as dots; knuckle yellow, wrist blue)
pts = big.copy()
for s_ in FOUND:
    kn0, wr0, kn_, wr_ = FOUND[s_]
    for p_, c_ in ((kn0, (0, 230, 255)), (wr0, (255, 160, 0))): cv2.circle(pts, tuple(int(v) for v in p_ * K), 14, c_, 2)
    for p_, c_ in ((kn_, (0, 230, 255)), (wr_, (255, 160, 0))): cv2.circle(pts, tuple(int(v) for v in p_ * K), 5, c_, -1)
    cv2.line(pts, tuple(int(v) for v in kn_ * K), tuple(int(v) for v in wr_ * K), (255, 255, 255), 1)
cv2.imwrite(f'{WORK}/{ID}-points.jpg', cv2.resize(pts, (PW * 2, PH * 2), interpolation=cv2.INTER_AREA))
cv2.imwrite(f'{WORK}/{ID}-masks.jpg', np.hstack([cv2.resize(np.maximum(R['m'], Lh['m']), (PW * 2, PH * 2)), cv2.resize(cl * 255, (PW * 2, PH * 2))]))
