"""Halide: from the renders to the page's pictures.
   python finish.py hood <car.exr> <marks.png> <empty.exr>     img/hood*.webp and img/paint*.webp
   python finish.py stages <light.exr> <mask.png> <mirror.exr> <hit.png> <folder with stages-*.webp>    img/stages*.webp
   python finish.py limits <white.exr> <black.exr>             img/limits*.webp
   python finish.py lot <white.exr> <black.exr> <closed.exr>  img/lot*.webp
   python finish.py tape <strip.png>                           img/tape.webp
   python finish.py shapes <shapes.png>                        img/shapes.webp
   The studio's floor is divided by the light on the empty floor and set to the page's own gray, so the page and the floor are one surface.
   Everything that stands on it keeps its own light. hood: the car in plain gray. paint: where its paint is (alpha), and how much of that is body (red)."""
import os, sys, numpy as np, cv2, OpenEXR
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); IMG = os.environ.get('OUT') or os.path.join(HERE, '..', 'img'); PAGE = '#C9CAC6'

def exr(path): f = OpenEXR.File(path); c = f.channels(); k = c['RGB'].pixels if 'RGB' in c else np.stack([c[x].pixels for x in 'RGB'], -1); return np.asarray(k, np.float32)[..., :3]
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def hexa(h): return lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255)
def soft(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def shoulder(c, at=.80): return np.where(c > at, at + (1 - at) * (1 - np.exp(-(c - at) / (1 - at))), c)
def save(a, name, q=86, **k):
    r = np.random.default_rng(4); a = np.clip(srgb(a) * 255 + (r.random(a.shape[:2] + (1,)) - .5) * .8, 0, 255).round().astype(np.uint8); p = os.path.join(IMG, name); Image.fromarray(a).save(p, quality=q, method=6, **k); print(name, a.shape[1::-1], os.path.getsize(p))
def size(a, w, how=cv2.INTER_AREA): return cv2.resize(a, (w, round(a.shape[0] * w / a.shape[1])), interpolation=how)

def hood(car, marks, empty):
    c = exr(car); H, W = c.shape[:2]; m = cv2.cvtColor(cv2.imread(marks), cv2.COLOR_BGR2RGB).astype(np.float32) / 255; m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA if m.shape[1] > W else cv2.INTER_CUBIC).clip(0, 1); body, paint, floor = m[..., 0], m[..., 1], m[..., 2]
    e = soft(cv2.resize(exr(empty), (W, H), interpolation=cv2.INTER_CUBIC), W / 60); page = hexa(PAGE).astype(np.float32); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H
    gain = float(page.mean() / e[H * 3 // 4:, W * 2 // 5:W * 3 // 5].mean()); ratio = c / np.maximum(e, 1e-3)
    pool = 1 + .13 * np.exp(-((u - .5) / .30) ** 2 - ((v - .75) / .62) ** 2)                    # a little more light round the car
    edge = step(0, .10, u) * step(1, .90, u)                                                  # and nothing at all at the picture's ends
    ground = page * (1 + (np.clip(ratio, 0, 1.6) * pool[..., None] - 1) * edge[..., None])
    things = shoulder(c * gain); f = floor[..., None]
    post = ((paint - body) > .5).astype(np.float32); s = W / 2880 * 5; calm = np.stack([soft(np.minimum(things[..., k], .62) * post, s) for k in range(3)], -1) / np.maximum(soft(post, s), 1e-3)[..., None]; things = np.where(post[..., None] > 0, calm, things)      # the tubes sparkle in the window posts: smoothed
    out = np.clip(things * (1 - f) + ground * f, 0, 1); print('gain', round(gain, 3), 'ends', srgb(out[H // 2, 2]) * 255, srgb(out[H // 2, W - 3]) * 255)
    a = np.zeros((H, W, 4), np.float32); a[..., 0] = np.where(body >= paint - .02, 1, body / np.maximum(paint, 1e-3)).clip(0, 1); a[..., 3] = paint
    for name, w in (('', min(W, 2880)), ('-s', 1500)):
        save(size(out.astype(np.float32), w), f'hood{name}.webp', 88 if not name else 84)
        b = (size(a, w) * 255).round().clip(0, 255).astype(np.uint8); b[..., 0][b[..., 0] > 245] = 255; p = os.path.join(IMG, f'paint{name}.webp'); b[..., 3][b[..., 3] > 249] = 255; b[..., 3][b[..., 3] < 6] = 0; Image.fromarray(b).save(p, quality=70, alpha_quality=70, method=6); print(p[-12:], b.shape[1::-1], os.path.getsize(p))

def two(light, rest, name, w=None):
    """Two pictures for the style sheet: how much light falls on the visitor's color, on black, and everything else to lay over it as a screen."""
    for a, n, q in ((light, name + '-light', 82), (rest, name, 86)):
        a = size(a.astype(np.float32), w) if w and w != a.shape[1] else a; r = np.random.default_rng(4); p = os.path.join(IMG, n + '.webp'); Image.fromarray(np.clip(a * 255 + (r.random(a.shape[:2] + (1,)) - .5) * .8, 0, 255).round().astype(np.uint8)).save(p, quality=q, method=6); print(n, a.shape[1::-1], os.path.getsize(p))
def try_on(light, rest, color, path): Image.fromarray(((1 - (1 - light * srgb(hexa(color))) * (1 - rest)).clip(0, 1) * 255).astype(np.uint8)).save(path)
def exra(path): f = OpenEXR.File(path); c = f.channels(); k = c['RGBA'].pixels if 'RGBA' in c else np.stack([c[x].pixels for x in 'RGBA'], -1); return np.asarray(k, np.float32)
def frame(H, W, wide): y, x = np.mgrid[0:H, 0:W].astype(np.float32); return step(0, wide, np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)) / W)[..., None]      # nothing on the page has a frame: a picture fades into it
def limits(white, black, folder='.', gain='1'):
    w, b = exra(white), exra(black); w[..., :3] *= float(gain); b[..., :3] *= float(gain); page = hexa(PAGE); light = np.clip(1.2 * srgb(np.clip(w[..., :3] - b[..., :3], 0, 1)), 0, 1); light[light.max(-1) < .02] = 0; rest = srgb(page + (shoulder(b[..., :3], .75) + page * (1 - b[..., 3:]) - page) * np.maximum(frame(*b.shape[:2], .05), step(.9, 1., b[..., 3:]))); two(light, rest, 'limits')
    for n, c in (('red', '#8E1220'), ('blue', '#17335F'), ('silver', '#B9BDC1')): try_on(light, rest, c, os.path.join(folder, f'limits-{n}.png'))
def lot(white, black, closed, folder='.'):
    w, b, c = exra(white), exra(black), exra(closed); page = hexa(PAGE); edge = frame(*b.shape[:2], .055)
    light = srgb(np.clip(w[..., :3] - b[..., :3], 0, 1)) * edge; light[light.max(-1) < .02] = 0
    for p, n in ((b, 'lot'), (c, 'lot-closed')): rest = page + (shoulder(p[..., :3], .75) + page * (1 - p[..., 3:]) - page) * edge; two(light, srgb(rest), n) if n == 'lot' else save(rest.astype(np.float32), n + '.webp', 86)
    try_on(light, srgb(page + (shoulder(b[..., :3], .75) + page * (1 - b[..., 3:]) - page) * edge), '#8E1220', os.path.join(folder, 'lot-red.png'))
def rgba(path): return cv2.cvtColor(cv2.imread(path, cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32) / 255
def small(a, w): k = a.copy(); k[..., :3] *= k[..., 3:]; k = size(k, w); k[..., :3] /= np.maximum(k[..., 3:], 1e-3); return k
def keep(a, name, q): p = os.path.join(IMG, name); Image.fromarray((a.clip(0, 1) * 255).round().astype(np.uint8)).save(p, quality=q, method=6, alpha_quality=92); print(name, a.shape[1::-1], os.path.getsize(p))
def tape(png):
    """The strip with even light along its length, in the page's own tape color."""
    a = rgba(png); on = a[..., 3] > .98; H, W = on.shape; want = np.array([int('D9C48F'[i:i + 2], 16) for i in (0, 2, 4)]) / 255; row = np.array([np.average(a[..., k], axis=0, weights=on + 1e-6) for k in range(3)]).T; mid = row[W // 5:W * 4 // 5].mean(0); row = np.where(on.sum(0)[:, None] > H * .5, row, mid)
    slow = np.stack([np.convolve(np.pad(row[:, k], W // 24, mode='edge'), np.ones(W // 12 + 1) / (W // 12 + 1), 'valid')[:W] for k in range(3)], -1); f = step(.12, .30, a[..., :3].mean(-1, keepdims=True)); c = a[..., :3] / slow[None] * want; c = want + (c - want) * 1.25; a[..., :3] = a[..., :3] * (1 - f) + c * f; keep(small(a, 1760), 'tape.webp', 80)
def shapes(png): keep(small(rgba(png), 1280), 'shapes.webp', 88)

def gray_at(m, u, v): return m[int(v * m.shape[0]), int(u * m.shape[1])]
def gray(path, W, H): return cv2.resize(cv2.imread(path)[..., 0].astype(np.float32) / 255, (W, H), interpolation=cv2.INTER_AREA)
def running(W, H, seed, many, box):
    """Iron remover turns purple where it finds iron, bleeds a little and runs: fine lines, darkest where they stop."""
    r = np.random.default_rng(seed); a = np.zeros((H, W), np.float32); k = W / 2480
    for _ in range(many):
        x, y = r.uniform(box[0], box[2]) * W, r.uniform(box[1], box[3]) * H; w, n = r.uniform(.7, 1.9) * k, int(min(.52, r.gamma(1.3, .11)) * H); drift = r.normal(0, .03); one = np.zeros((H, W), np.float32)
        for _ in range(int(r.integers(1, 6))): cv2.circle(one, (int((x + r.normal(0, 7 * k)) * 16), int((y + r.normal(0, 6 * k)) * 16)), int(r.uniform(1, 3.4) * k * 16), 1., -1, cv2.LINE_AA, 4)
        for i in range(n):
            q = i / n; drift = .985 * drift + r.normal(0, .012); x += drift * k; y += 1; s = w * (1 + 1.1 * np.exp(-((1 - q) * 14) ** 2))
            if 0 <= y < H: cv2.circle(one, (int(x * 16), int(y * 16)), max(8, int(s * 16)), .40 + .6 * q, -1, cv2.LINE_AA, 4)
        a = np.maximum(a, one * r.uniform(.45, 1.))
    return soft(a, .8 * k)
def beads(W, H, seed, many, box, keep):
    """Water that stands in drops: dark where it faces the lamp, light on the other side, with the lamp in it as a dot. Three pictures: where, light, dark."""
    r = np.random.default_rng(seed); out = [np.zeros((H, W), np.float32) for _ in 'abc']; k = W / 2480
    for _ in range(many):
        x, y, s = r.uniform(box[0], box[2]) * W, r.uniform(box[1], box[3]) * H, min(12.5, 1.8 + r.gamma(1.5, 2.1)) * k; h = int(s + 3); x0, y0 = int(x) - h, int(y) - h
        if x0 < 0 or y0 < 0 or x0 + 2 * h >= W or y0 + 2 * h >= H or not keep(x / W, y / H): continue
        yy, xx = np.mgrid[y0:y0 + 2 * h, x0:x0 + 2 * h].astype(np.float32); u, v = (xx - x) / s, (yy - y) / (s * .84); d = np.hypot(u, v); a = np.clip((1 - d) * s * .8 + .5, 0, 1)
        lit = a * (.50 * np.clip(v, 0, 1) ** 1.6 * np.clip(1.15 - d, 0, 1) * 2.2 + 1.1 * np.exp(-((u + .28) ** 2 + (v + .38) ** 2) / .035)); dark = a * np.clip(.15 - v, 0, 1) * .55 + np.exp(-((d - 1.02) / .12) ** 2) * .30 * np.clip(.5 + v, 0, 1)
        for o, p in zip(out, (a, lit, dark)): o[y0:y0 + 2 * h, x0:x0 + 2 * h] = np.maximum(o[y0:y0 + 2 * h, x0:x0 + 2 * h], p)
    return out
def cloud(W, H, seed, across, along, turn=0.):
    """Soft noise, stretched along one direction, 0 to 1."""
    r = np.random.default_rng(seed); n = r.random((H + 800, W + 800)).astype(np.float32); n = cv2.GaussianBlur(n, (0, 0), along, sigmaY=across); m = cv2.getRotationMatrix2D(((W + 800) / 2, (H + 800) / 2), turn, 1); n = cv2.warpAffine(n, m, (W + 800, H + 800))[400:400 + H, 400:400 + W]; return np.clip((n - n.mean()) / (n.std() * 5) + .5, 0, 1)
def stages(light, mask, mirror, hit, folder):
    L = exr(light); H, W = L.shape[:2]; k = W / 2480; m = gray(mask, W, H); on = gray(hit, W, H) * m; y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x / W, y / H; q = np.clip((u * 4).astype(int), 0, 3)
    g = np.zeros((H, W, 3), np.float32); names = ('swirls', 'compound', 'polish', 'coat'); lamps = ((.165, .27), (.305, .25), (.685, .27), (.86, .27)); pool = np.zeros((H, W), np.float32)
    for i, name in enumerate(names):
        s = lin(cv2.resize(cv2.cvtColor(cv2.imread(os.path.join(folder, f'stages-{name}.webp')), cv2.COLOR_BGR2RGB).astype(np.float32) / 255, (W, H), interpolation=cv2.INTER_AREA)); g[q == i] = s[q == i]; d = np.hypot((u - lamps[i][0]) * 3.26, (v - lamps[i][1]) * 1.5); pool[q == i] = (np.exp(-(d / .22) ** 2) * .5 + np.exp(-d / .30) * .35)[q == i]
    paint = L / np.maximum(np.percentile(L[m > .99].mean(-1), 60), 1e-3); out = np.where(m[..., None] > .5, paint * .84, L * .92)
    # 1: purple runs, water that stands in drops, and the wet path of the clay
    run = running(W, H, 5, 46, (.085, .05, .238, .50)) * (q == 0); purple = hexa('#5E2A86'); a = np.clip(run, 0, 1) * .68; w, lit, dark = beads(W, H, 11, 330, (0, 0, .242, 1), lambda u, v: gray_at(m, u, v) > .99); ring = np.hypot((u - .150) * 3.26, (v - .60) * 1.1); path = np.clip(soft(np.where((ring < .30) & (ring > .205) & (v > .52) & (u > .125) & (u < .2), 1., 0.).astype(np.float32), 5 * k), 0, 1)
    # 2: the haze a compound leaves lies where the pad went
    arcs = np.zeros((H, W), np.float32)
    for cx, cy, rad in ((.292, .97, .145), (.342, .95, .15), (.392, .97, .145), (.442, .95, .15), (.300, .40, .14), (.352, .38, .145), (.405, .36, .14), (.455, .38, .145)): d = np.hypot((u - cx) * 3.26, (v - cy) * 1.35); arcs = np.maximum(arcs, np.exp(-((d - rad * 1.55) / .055) ** 2))
    film = arcs * (.35 + .65 * cloud(W, H, 8, 2.2 * k, 26 * k, 14)) * (q == 1) * .13
    # 4: a coating flashes in colors for a minute behind the applicator
    ax, ay, dx, dy = 2052 * k, 512 * k, -.956, -.294; t = ((x - ax) * dx + (y - ay) * dy) / k; s = (-(x - ax) * dy + (y - ay) * dx) / k; edge = cloud(W, H, 3, 1.6 * k, 40 * k, -17.1); band = np.exp(-(s / 46) ** 6) * step(-34, 4, t) * np.exp(-np.maximum(t, 0) / 120) * (.45 + .55 * edge) * (u > .7575); hue = t / 150 + .35 * (edge - .5) + s * .004; rainbow = np.stack([.5 + .5 * np.cos(6.283 * (hue - c)) for c in (0, .33, .66)], -1) * .8 + .2
    see = m[..., None]; coat = 1 - np.clip(a + film, 0, 1); thin = (coat * m)
    out = out * (1 + .55 * pool[..., None] * see); out = np.where(see > .5, out * (1 - dark)[..., None], out)
    col = out.copy(); col = np.where(see > .5, out * (1 - (a / np.maximum(a + film, 1e-3))[..., None] * (1 - purple * 1.5)) * 1., out); col = np.clip(shoulder(col), 0, 1)
    F = (.05 * exr(mirror)[:H, :W]) ; g = g * (1 - on[..., None]) + F * on[..., None]; g = g + lit[..., None] + film[..., None] * .35 + rainbow * band[..., None] * .22 + path[..., None] * .05 * (q == 0)[..., None]; g = np.clip(g, 0, 1) * see
    s = srgb(g); g = np.clip(1.15 * s * s / (s + .15), 0, 1)                                 # laid over the color as plain screen values: a faint veil would come out too strong
    save(size(col.astype(np.float32), W), 'stages.webp', 86); r = np.random.default_rng(4); Image.fromarray(np.clip(size(g.astype(np.float32), W) * 255 + (r.random((H, W, 1)) - .5) * .8, 0, 255).round().astype(np.uint8)).save(os.path.join(IMG, 'stages-gloss.webp'), quality=82, method=6)
    b = np.zeros((H, W, 4), np.uint8); b[..., 3] = (thin * 255).round(); b[..., 3][b[..., 3] > 250] = 255; Image.fromarray(b).save(os.path.join(IMG, 'stages-paint.webp'), quality=50, alpha_quality=80, method=6)
    for n in ('stages-gloss', 'stages-paint'): print(n, os.path.getsize(os.path.join(IMG, n + '.webp')))
    red = hexa('#8E1220'); show = srgb(col) * (1 - thin[..., None]) + srgb(col) * srgb(red) * thin[..., None]; show = 1 - (1 - show) * (1 - g); Image.fromarray((show.clip(0, 1) * 255).astype(np.uint8)).save(os.path.join(folder, 'stages-red.png'))

if __name__ == '__main__': {'hood': hood, 'tape': tape, 'shapes': shapes, 'stages': stages, 'limits': limits, 'lot': lot}[sys.argv[1]](*sys.argv[2:])
