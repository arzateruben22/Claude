"""Marchbank: from the raw pictures to the ones the page loads.
   python finish.py <folder with rooms' .png> <folder with desk .exr> <folder with tiles> [names]      (needs cv2, OpenEXR, PIL)
   The wall and the carpet of the rooms, and every sheet of paper, come out in exactly the colours of style.css, so that a picture and
   the page it lies on are one surface."""
import sys, os, math
import numpy as np, cv2, OpenEXR
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); IMG = os.path.join(HERE, '..', 'img'); ROOMS, DESK, TILES = sys.argv[1:4]; ONLY = sys.argv[4:]
C = dict(wisteria='cbbfe8', ink='15392c', card='fffdf6', envelope='efeaf8', vermilion='c93a1e'); SHADE = (38, 24, 84)                # shadows here are violet, not black
FRAME = dict(flap=(-16, -14, 382, 560), card=(-14, -14, 344, 560), pocket=(-16, -8, 382, 420), front=(-16, -10, 382, 254), lid=(-14, -8, 380, 172), post=(-16, -14, 382, 254), seal=(-32, -32, 32, 32), pen=(-14, -96, 300, 40), wisteria=(-24, -40, 330, 190))
def lin(x): x = np.asarray(x, np.float32); return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def enc(x): x = np.clip(x, 0, None); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def save(name, a, q=82, **more):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB'); p = os.path.join(IMG, name + '.webp'); im.save(p, quality=q, method=6, **more); print(name, im.size, os.path.getsize(p) // 1024, 'KB')
def soft(a, s): return cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s, borderType=cv2.BORDER_REFLECT)
def shoulder(x, k=.86): return np.where(x > k, k + (1 - k) * (1 - np.exp(-(x - k) / (1 - k))), x)

# ---------- the rooms ----------
def room(name, H=1426):
    a = np.asarray(Image.open(os.path.join(ROOMS, name + '.png')).convert('RGB'), np.float32) / 255; h, w = a.shape[:2]; x = lin(a); u, v = np.meshgrid((np.arange(w) + .5) / w * 1.5 - .75, 2.545 - (np.arange(h) + .5) / h * 2.815)
    side = np.abs(u); wall = ((side > .672) & (v > .185)) | (v > 2.325); base = np.median(x[wall & ((side > .72) | (v > 2.44))], 0); want = lin(rgb(C['wisteria'])); x = x * (want / base)
    m = wall.astype(np.float32); flat = soft(x * m[..., None], 34) / np.maximum(soft(m, 34), 1e-3)[..., None]; x = np.where(wall[..., None], x * (1 + (want / flat - 1) * np.clip(.55 + 2.2 * np.maximum((side - .70) / .05, (v - 2.42) / .10), 0, 1)[..., None]), x)
    edge = np.clip(np.maximum((side - .728) / .02, (v - 2.50) / .04), 0, 1)[..., None]; x = np.where(wall[..., None], x + (want - x) * edge, x)                       # at the rim it is the wall of the page
    floor = v < -.004; ink = lin(rgb(C['ink'])); low = np.median(x[(v < -.20) & (side > .5)], 0); y = x / low * ink; fade = np.clip((-.12 - v) / .13, 0, 1)[..., None]; y = y + (ink - y) * fade; x = np.where(floor[..., None], y, x)
    save(name, enc(shoulder(x)), 80)
def ends():
    """The skirting board and the wall beside the outer doors, as one column of pixels: style.css repeats it to the edge of the screen."""
    a = np.asarray(Image.open(os.path.join(IMG, 'leaf-off.webp')).convert('RGB'), np.float32)[:, :6].mean(1); h = a.shape[0]; out = []; last = None
    for y in range(int(h * .80), h):
        c = a[y]
        if last is None or np.abs(c - last).max() > 3 or y == h - 1: out.append('%02x%02x%02x %.2f%%' % (*[int(round(k)) for k in c], y / h * 100)); last = c
    print('skirting:', ', '.join('#' + o for o in out))

# ---------- paper ----------
def read(name):
    f = OpenEXR.File(os.path.join(DESK, name + '.exr')); ch = f.channels(); k = list(ch); return (ch[k[0]].pixels if len(ch) == 1 else np.stack([ch[c].pixels for c in 'RGBA'], -1)).astype(np.float32)
def grid(name, a): f = FRAME[name]; h, w = a.shape[:2]; return np.meshgrid(f[0] + (np.arange(w) + .5) * (f[2] - f[0]) / w, f[1] + (np.arange(h) + .5) * (f[3] - f[1]) / h)
def outline(name, a, poly, grow=0):
    f, S = FRAME[name], 4; h, w = a.shape[:2]; k = w / (f[2] - f[0]); im = Image.new('L', (w * S, h * S), 0); ImageDraw.Draw(im).polygon([((x - f[0]) * k * S, (y - f[1]) * k * S) for x, y in poly], fill=255); return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255
def straight(x, tint=SHADE):
    """Premultiplied light to colours the browser can lay over anything. What is only shadow turns violet."""
    al = np.clip(x[..., 3:4], 0, 1); c = x[..., :3]; lum = c.max(-1, keepdims=True) / np.maximum(al, 1e-4); own = np.clip(lum / .05, 0, 1); t = lin(np.array(tint, np.float32) / 255); c = np.where(al > 1e-3, c / np.maximum(al, 1e-3), t); c = c * own + t * (1 - own); return np.concatenate([enc(c), al], -1)
def level(name, x, box, want, keep=0.):
    """Bring the flat part of a sheet to the colour it has on the page, and take out most of the slow change of light over it."""
    u, v = grid(name, x); m = (u > box[0]) & (u < box[2]) & (v > box[1]) & (v < box[3]); g = lin(rgb(want)) / np.median(x[m][:, :3], 0); y = x.copy(); y[..., :3] *= g; return y
def flap():
    x = read('flap'); x = level('flap', x, (3.5, 200, 10.5, 500), C['envelope']); u, v = grid('flap', x); s = straight(x); poly = [(12, 900), (12, 47.5), (39, 12), (327, 12), (354, 47.5), (354, 900)]; m = outline('flap', x, poly); l = x[..., 1]; ref = np.median(l[(u > 40) & (u < 320) & (v > 300) & (v < 500)]); shade = np.clip(1 - l / ref * .985, 0, .6)
    deep = .10 * np.exp(-np.maximum(0, np.minimum(u - 12, 354 - u)) / 5) * (v > 60); a = np.clip(shade * 1.5 + deep, 0, .7); t = np.array(SHADE, np.float32) / 255; out = s.copy(); out[..., :3] = s[..., :3] * (1 - m[..., None]) + t * m[..., None]; out[..., 3] = s[..., 3] * (1 - m) + a * m
    mid = (u > 34) & (u < 332) & (v > 90); out[..., 3] = np.where(mid, out[..., 3] * np.clip(1 - (v - 90) / 40, 0, 1), out[..., 3]); save('flap', out, 84, alpha_quality=88)                                  # under the card nobody looks
def card(): x = level('card', read('card'), (90, 120, 300, 480), 'fdfaf2'); save('card', straight(x), 80, alpha_quality=88)
def pocket():
    x = level('pocket', read('pocket'), (80, 90, 290, 380), C['envelope']); s = straight(x); h = s.shape[0]; k = 72; row = s[h - 60:].mean(0, keepdims=True); r = np.random.default_rng(3); g = r.normal(0, 1, (k, s.shape[1])); g = np.real(np.fft.ifft2(np.fft.fft2(g) * np.exp(-((np.fft.fftfreq(k)[:, None] * 9) ** 2 + (np.fft.fftfreq(s.shape[1])[None] * 9) ** 2)))); g = g / g.std() * .0045; more = np.repeat(row, k, 0); more[..., :3] += g[..., None]; f = np.clip((np.arange(h) - (h - 130)) / 120, 0, 1)[:, None, None]; s = s * (1 - f) + row * f; tail = np.tile(more, (4, 1, 1))[:130 + 0]; q = np.clip((np.arange(130)) / 110, 0, 1)[:, None, None]; s[h - 130:] = s[h - 130:] * (1 - q) + np.roll(np.tile(more, (3, 1, 1))[-130 - 0:], 0, 0) * q
    save('pocket', s, 82, alpha_quality=88); save('pocket-more', more, 80, alpha_quality=88)
def front(): save('front', straight(level('front', read('front'), (80, 90, 290, 190), C['envelope'])), 82, alpha_quality=88)
def lid():
    x = level('lid', read('lid'), (60, 20, 300, 120), C['envelope']); s = straight(x); m = outline('lid', x, [(.6, -.2), (365.4, -.2), (362.3, 106), (331.5, 146.3), (329, 148.3), (37, 148.3), (34.5, 146.3), (3.7, 106)]); m = np.clip(soft(m, .6), 0, 1); a = s.copy(); a[..., 3] *= m; save('lid', a, 84, alpha_quality=90)
def seal(): x = read('seal'); x[..., :3] *= np.array([.80, .66, .62]); save('seal', straight(x), 86, alpha_quality=90)
def pen(): x = read('pen'); x[..., :3] = shoulder(x[..., :3] * .92); save('pen', straight(x), 84, alpha_quality=88)
def wisteria():
    x = read('wisteria'); x[..., :3] = shoulder(x[..., :3] * np.array([1.0, .95, .98])); s = straight(x); h, w = s.shape[:2]; save('wisteria', s, 84, alpha_quality=86)
def post():
    x = level('post', read('post'), (80, 60, 290, 190), C['envelope']); s = straight(x); h, w = s.shape[:2]; f = FRAME['post']; S = 3; k = w / (f[2] - f[0]) * S; P = lambda u, v: ((u - f[0]) * k, (v - f[1]) * k); font = os.environ.get('MARCHBANK_FONT', os.path.join(HERE, 'rosarivo.ttf')); r = np.random.default_rng(5)
    # the stamp: a corner of the wallpaper, a letter, a perforated rim
    sw, sh = 46, 56; im = Image.new('RGBA', (int(sw * k), int(sh * k)), (255, 255, 252, 255)); d = ImageDraw.Draw(im); t = Image.open(os.path.join(TILES, 'leaf.png')).convert('RGB'); n = int(12.8 * k); t = t.resize((n, n), Image.LANCZOS); b = int(3.4 * k)
    for i in range(b, im.width, n):
        for j in range(b, im.height, n): im.paste(t, (i, j))
    d.rectangle([0, 0, im.width, b], fill=(255, 255, 252, 255)); d.rectangle([0, im.height - b, im.width, im.height], fill=(255, 255, 252, 255)); d.rectangle([0, 0, b, im.height], fill=(255, 255, 252, 255)); d.rectangle([im.width - b, 0, im.width, im.height], fill=(255, 255, 252, 255)); cx, cy = im.width / 2, im.height / 2; rx, ry = 12.5 * k, 16 * k; d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(255, 253, 246, 255)); e = .9 * k; d.ellipse([cx - rx + 1.6 * k, cy - ry + 1.6 * k, cx + rx - 1.6 * k, cy + ry - 1.6 * k], outline=(21, 57, 44, 255), width=int(.5 * k)); g = ImageFont.truetype(font, int(19 * k)); q = d.textbbox((0, 0), 'M', font=g); d.text((cx - (q[0] + q[2]) / 2, cy - (q[1] + q[3]) / 2), 'M', font=g, fill=(21, 57, 44, 255)); m = Image.new('L', im.size, 255); dm = ImageDraw.Draw(m); hole = 1.25 * k
    for i in range(12): X = (i + .5) * im.width / 12; [dm.ellipse([X - hole, Y - hole, X + hole, Y + hole], fill=0) for Y in (0, im.height)]
    for j in range(15): Y = (j + .5) * im.height / 15; [dm.ellipse([X - hole, Y - hole, X + hole, Y + hole], fill=0) for X in (0, im.width)]
    im.putalpha(m); im = im.rotate(-2.2, Image.BICUBIC, expand=True); over = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0)); at = tuple(int(q) for q in P(301, 17)); cast = Image.new('RGBA', over.size, (0, 0, 0, 0)); sil = Image.new('RGBA', im.size, SHADE + (255,)); sil.putalpha(im.split()[3].point(lambda q: int(q * .42))); cast.paste(sil, (at[0] + int(1.1 * k), at[1] + int(1.0 * k))); cast = cast.filter(ImageFilter.GaussianBlur(.55 * k)); over = Image.alpha_composite(cast, Image.alpha_composite(Image.new('RGBA', over.size, (0, 0, 0, 0)), (lambda z: (z.paste(im, at, im), z)[1])(Image.new('RGBA', over.size, (0, 0, 0, 0)))))
    # the postmark
    ink = Image.new('L', over.size, 0); d = ImageDraw.Draw(ink); cx, cy = P(268, 47); R = 25 * k; lw = max(1, int(.62 * k)); d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=255, width=lw); R2 = 16.5 * k; d.ellipse([cx - R2, cy - R2, cx + R2, cy + R2], outline=255, width=lw); g = ImageFont.truetype(font, int(7.0 * k))
    def ring(words, mid, up):
        rr = 20.8 * k; total = sum(g.getlength(c) + .8 * k for c in words); a = mid - (total / rr / 2) * (1 if up else -1)
        for c in words:
            ww = g.getlength(c) + .8 * k; a2 = a + ww / rr / 2 * (1 if up else -1); z = Image.new('L', (int(14 * k), int(14 * k)), 0); ImageDraw.Draw(z).text((z.width / 2, z.height / 2), c, font=g, fill=255, anchor='mm'); z = z.rotate(-math.degrees(a2) if up else 180 - math.degrees(a2), Image.BICUBIC); X, Y = cx + rr * math.sin(a2), cy - rr * math.cos(a2); ink.paste(Image.new('L', z.size, 255), (int(X - z.width / 2), int(Y - z.height / 2)), z); a += ww / rr * (1 if up else -1)
    ring('CLAREMONT', 0, True); ring('CALIF', math.pi, False); d.text((cx, cy), '91711', font=ImageFont.truetype(font, int(9 * k)), fill=255, anchor='mm')
    for i in range(6): y0 = 30 + i * 6.4; d.line([P(294 + (i % 2) * .6 + u, y0 + 1.7 * math.sin(u / 13.5 * 6.283 + .4)) for u in np.arange(0, 66, .7)], fill=255, width=lw, joint='curve')
    ink = np.asarray(ink.rotate(3, Image.BICUBIC, center=(cx, cy)).resize((w, h), Image.LANCZOS), np.float32) / 255; worn = soft(r.normal(0, 1, (h, w)), 2.2); worn = np.clip(.78 + worn / worn.std() * .22, .15, 1) * np.clip(1.05 + soft(r.normal(0, 1, (h, w)), 26) / .02 * .16, .5, 1)
    o = np.asarray(over.resize((w, h), Image.LANCZOS), np.float32) / 255; light = np.clip(s[..., :3] / rgb(C['envelope']), .8, 1.03); a = o[..., 3:]; s[..., :3] = s[..., :3] * (1 - a) + o[..., :3] * light * a; a = (ink * worn * .86)[..., None]; s[..., :3] = s[..., :3] * (1 - a) + rgb(C['ink']) * a; save('post', s, 86, alpha_quality=88)

# ---------- the desk, and what the window throws on it ----------
def wood(N=960):
    r = np.random.default_rng(11); fy, fx = np.fft.fftfreq(N)[:, None], np.fft.fftfreq(N)[None]
    def grain(sx, sy, lean=0.): q = np.real(np.fft.ifft2(np.fft.fft2(r.normal(0, 1, (N, N))) * np.exp(-2 * (math.pi ** 2) * ((fx * sx) ** 2 + ((fy + lean * fx) * sy) ** 2)))); return q / q.std()
    stroke = grain(95, 1.15); stroke = np.sign(stroke) * np.abs(stroke) ** 1.25; a = 1 + .0085 * stroke + .0075 * grain(210, 5) + .010 * grain(170, 30) + .0035 * grain(.8, .8); c = np.clip(rgb(C['wisteria']) * a[..., None] + np.array([.0, .0, .0]), 0, 1); print('median', np.median(c.reshape(-1, 3), 0) * 255); save('wood', c.astype(np.float32), 78)
def alpha(name, a, q=60): out = np.zeros((*a.shape, 4), np.float32); out[..., :3] = np.array(SHADE) / 255; out[..., 3] = a; save(name, out, q, alpha_quality=72)
def light(W=1100, H=760):
    """Two sheets of shadow: the window, which stands still, and the leaves in front of it, which do not."""
    S = 2; im = Image.new('L', (W * S, H * S), 255); d = ImageDraw.Draw(im); P = lambda a, b: ((150 + 250 * a + 95 * b) * S, (-150 + 62 * a + 235 * b) * S)
    for i in range(3):
        for j in range(4): e, g = .055, .062; d.polygon([P(i + e, j + g), P(i + 1 - e, j + g), P(i + 1 - e, j + 1 - g), P(i + e, j + 1 - g)], fill=0)
    a = np.asarray(im.resize((W, H), Image.BOX), np.float32) / 255; y = (np.arange(H) / H)[:, None]; a = soft(a, 7) * (1 - y) + soft(a, 17) * y; alpha('shade-window', a * .155)
    r = np.random.default_rng(7); near, far = (Image.new('L', (W * S, H * S), 0) for _ in range(2))
    def leaflet(d, x, y, turn, long, wide):
        p = []; ca, sa = math.cos(turn), math.sin(turn)
        for t in np.linspace(0, 1, 16): w = wide * math.sin(math.pi * t ** .8) ** .9; p.append((t * long, w))
        p += [(q[0], -q[1]) for q in reversed(p)]; d.polygon([((x + ca * a_ - sa * b_) * S, (y + sa * a_ + ca * b_) * S) for a_, b_ in p], fill=255)
    for k, (x, y, turn, long, d) in enumerate(((960, -40, 2.35, 420, near), (1120, 120, 2.75, 380, far), (820, -60, 1.95, 330, far), (1140, 330, 2.95, 330, near), (640, -70, 1.75, 240, near), (1000, 560, 3.4, 260, far))):
        q = ImageDraw.Draw(d); n = 9; pts = []
        for i in range(n + 1): t = i / n; a_ = turn + .42 * t * (1 if k % 2 else -1); x += math.cos(a_) * long / n; y += math.sin(a_) * long / n; pts.append((x, y, a_))
        q.line([(p[0] * S, p[1] * S) for p in pts], fill=255, width=5)
        for i, (px, py, a_) in enumerate(pts[1:]): L = 88 * (1 - .035 * abs(i - 4)) * r.uniform(.9, 1.1); [leaflet(q, px, py, a_ + s_ * r.uniform(.85, 1.1), L, L * .19) for s_ in (-1, 1)]
        leaflet(q, x, y, a_, 86, 17)
    n_, f_ = (np.asarray(i.resize((W, H), Image.BOX), np.float32) / 255 for i in (near, far)); a = 1 - (1 - soft(n_, 4.2) * .17) * (1 - soft(f_, 9.5) * .13); X, Y = np.meshgrid(np.arange(W), np.arange(H)); rim = np.clip(np.minimum(X, np.minimum(H - Y, W - X + 40)) / 60, 0, 1); alpha('shade-leaves', a * rim)

if __name__ == '__main__':
    done = lambda n: not ONLY or n in ONLY
    for s in ('off', 'on'):
        for k in ('leaf', 'trellis', 'ripple', 'ticking'):
            if done(k + '-' + s) or 'rooms' in ONLY:
                if os.path.exists(os.path.join(ROOMS, k + '-' + s + '.png')): room(k + '-' + s)
    if done('ends') and os.path.exists(os.path.join(IMG, 'leaf-off.webp')): ends()
    for n, fn in dict(flap=flap, card=card, pocket=pocket, front=front, lid=lid, seal=seal, pen=pen, wisteria=wisteria, post=post).items():
        if done(n) and os.path.exists(os.path.join(DESK, n + '.exr')): fn()
    if done('wood'): wood()
    if done('light'): light()
