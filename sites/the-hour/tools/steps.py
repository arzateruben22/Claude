"""Back by One: the seven steps in seven little dishes, for the list of them.
   python steps.py <small.exr of dish.py> <samples> [threads]     img/steps.webp and steps-s.webp: eight cells side by side, the last one empty, for the small dials
   The surfaces are those of products.py, a little closer than on the clock, lit the way dial.js lights them there."""
import sys, os, math, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import finish as F                                     # before products, which adds other shops' tools to the path
import products as P
ORDER = ('wash', 'steam', 'extract', 'peel', 'mask', 'massage', 'spf'); INSIDE = .468; SPAN = 1.36
SOFT = dict(wash=.27, steam=-.36, extract=.42, peel=-.32, mask=.72, massage=-.36, spf=.34); GLASS = dict(steam=.9, peel=.95, massage=1.); SHEEN = dict(wash=(.28, 54), mask=(.09, 84), spf=(.5, 150))
L = np.array([-.4603, .5604, .6885])
P.ROUNDS = ((.30, .22, .30, .2), (-.30, .34, .29, .8), (.05, .60, .33, .15)); pool = P.massage; P.massage = lambda X, Y: pool(X + .9, Y + .35) + .010       # a pile of rounds, and a deeper pool
def lit(name, C, M):
    """As in dial.js: shaded by which way it faces, a window mirrored in the wet ones."""
    z = np.sqrt(np.clip(1 - (M ** 2).sum(-1), .02, 1)); d = (M[..., 0] * L[0] + M[..., 1] * L[1] + z * L[2]) / L[2] - 1; k = SOFT[name]; d = np.where(d < 0, np.maximum(d * k, -.75), d * k * .8) if k > 0 else d * k; C = C * (1 + np.tanh(d * 1.2) / 1.2)[..., None]
    if name in GLASS: u, v = 2 * z * M[..., 0] + .52, 2 * z * M[..., 1] - .60; w = np.clip((.21 - np.maximum(abs(u), abs(v))) * 9, 0, 1) * (1 - .75 * F.step(.03, .012, abs(u))); C = C + (GLASS[name] * w * .85)[..., None]
    if name in SHEEN: H = L + (0, 0, 1); H = H / np.linalg.norm(H); C = C + (SHEEN[name][0] * np.clip(M[..., 0] * H[0] + M[..., 1] * H[1] + z * H[2], 0, 1) ** SHEEN[name][1] * .5)[..., None]
    return C
def main(path, spp, threads):
    a = F.exra(path); n = a.shape[0]; ppu = n / SPAN; mid = a[n // 2 - 20:n // 2 + 20, n // 2 - 20:n // 2 + 20, :3].reshape(-1, 3); alpha = np.clip(a[..., 3], 0, 1); base = a[..., :3] / np.maximum(alpha, 1e-4)[..., None] * (F.hexa('#FFB077') / np.median(mid, 0)); y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / ppu - SPAN / 2; y = SPAN / 2 - (y + .5) / ppu; r = np.hypot(x, y); out = F.step(.569, .575, r)[..., None]; base = base * (1 - out) + F.SHADE * out; alpha = alpha * F.step(SPAN / 2, SPAN / 2 - .06, r); cells = []
    for name in ORDER:
        P.WIDE[name] = 1.; C, M = P.tile(name, ppu, spp, threads); c = lit(name, C, M)[::-1]; h, w = c.shape[:2]; full = np.zeros((n, n, 3)); q = (n - h) // 2; full[q:q + h, q:q + w] = c
        rim = F.step(.455, .505, np.hypot(x + L[0] * .10, y + L[1] * .10)); full = full * (1 - .30 * np.exp(-np.clip(INSIDE - r, 0, None) / .016) - .46 * rim)[..., None]; on = F.step(INSIDE + .6 / ppu, INSIDE - .6 / ppu, r)[..., None]; cells.append(np.concatenate([F.srgb(base * (1 - on) + full * on), alpha[..., None]], -1)); print(name)
    cells.append(np.concatenate([F.srgb(base), alpha[..., None]], -1)); s = np.concatenate(cells, 1); s = s + (np.random.default_rng(1).random(s.shape) - .5) / 255; im = Image.fromarray(np.clip(s * 255 + .5, 0, 255).astype(np.uint8), 'RGBA')
    for f, high, k in (('steps.webp', 440, 84), ('steps-s.webp', 250, 80)): o = im.resize((8 * high, high), Image.LANCZOS); g = os.path.join(F.IMG, f); o.save(g, 'WEBP', quality=k, alpha_quality=84, method=6); print(f, o.size, os.path.getsize(g))
if __name__ == '__main__': main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 4)
