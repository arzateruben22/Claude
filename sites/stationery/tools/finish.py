"""Marchbank: from the raw pictures to the ones the page loads.
   python finish.py <folder with rooms' .png> <folder with desk .exr> <folder with tiles> [names]      (needs cv2, OpenEXR, PIL)
   The wall and the carpet of the rooms, and every sheet of paper, come out in exactly the colours of style.css, so that a picture and
   the page it lies on are one surface."""
import sys, os, math
import numpy as np, cv2, OpenEXR
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); IMG = os.path.join(HERE, '..', 'img'); ROOMS, DESK, TILES = sys.argv[1:4]; ONLY = sys.argv[4:]
C = dict(wisteria='cbbfe8', ink='15392c', card='fffdf6', envelope='efeaf8', vermilion='c93a1e'); SHADE = (38, 24, 84)                # shadows here are violet, not black
FRAME = dict(flap=(-16, -14, 382, 560), card=(-14, -14, 344, 560), pocket=(-16, -8, 382, 420), front=(-16, -10, 382, 254), lid=(-14, -8, 380, 172), post=(-16, -14, 382, 254), seal=(-32, -32, 32, 32), pen=(-14, -96, 300, 40), wisteria=(-24, -112, 392, 176))
def lin(x): x = np.asarray(x, np.float32); return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def enc(x): x = np.clip(x, 0, None); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def save(name, a, q=82, **more):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB'); p = os.path.join(IMG, name + '.webp'); im.save(p, quality=q, method=6, **more); print(name, im.size, os.path.getsize(p) // 1024, 'KB')
def soft(a, s): return cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s, borderType=cv2.BORDER_REFLECT)
def shoulder(x, k=.86): return np.where(x > k, k + (1 - k) * (1 - np.exp(-(x - k) / (1 - k))), x)

# ---------- the rooms ----------
def room(name):
    """The hall is the page: its wall ends in the page's wisteria, its carpet in the page's green, and every skirting board meets the next."""
    a = np.asarray(Image.open(os.path.join(ROOMS, name + '.png')).convert('RGB'), np.float32) / 255; h, w = a.shape[:2]; x = lin(a); u, v = np.meshgrid((np.arange(w) + .5) / w * 1.5 - .75, 2.545 - (np.arange(h) + .5) / h * 2.815)
    side, up = np.abs(u), v[:, 0]; wall = ((side > .6285) & (v > .186) & (v < 2.262)) | ((side > .668) & (v > .186)) | (v > 2.322); want = lin(rgb(C['wisteria'])); base = np.median(x[wall & ((side > .72) | (v > 2.44))], 0); g = want / base; k = g.mean(); inside = ((side < .4555) & (v < 2.103) & (v > .0))[..., None]; x = np.where(inside, k * x / (1 + (k - 1) * x), x * g); m = w // 2         # in the room a white shade keeps its folds
    beside = (x[:, m - 7:m - 4].mean(1) + x[:, m + 4:m + 7].mean(1)) / 2; blue = ('ripple' not in name) & (x[:, m - 2:m + 2, 2].max(1) > beside[:, 2] * 1.12) & (up < .95) & (up > .10); blue = (cv2.dilate(blue.astype(np.uint8)[:, None], np.ones((41, 1), np.uint8))[:, 0] > 0) & (beside.max(1) < .30) & (up < .95) & (up > .10); x[blue, m - 1:m + 1] = beside[blue][:, None] * .45; x[blue, m - 2] = x[blue, m + 1] = beside[blue] * .8          # a joint between two floorboards let the sky through
    rim = side[0] > .732; row = np.median(x[:, rim], 1); row[up < .20] = row[up >= .20][-1]; row = cv2.GaussianBlur(row.astype(np.float32), (1, 157), .01, sigmaY=26, borderType=cv2.BORDER_REPLICATE); x = np.where(wall[..., None], x * (want / row)[:, None], x)          # no darker towards the floor than the wall beside it
    m = wall.astype(np.float32); flat = soft(x * m[..., None], 24) / np.maximum(soft(m, 24), 1e-3)[..., None]; x = np.where(wall[..., None], x * (want / flat) ** .85, x)
    edge = np.clip(np.maximum((side - .690) / .056, (v - 2.36) / .17), 0, 1)[..., None]; edge = edge * edge * (3 - 2 * edge); x = np.where(wall[..., None], x + (want - x) * edge, x)
    foot = (up < .186) & (up > -.002); two = x[:, rim].mean(1); two[~foot] = 0; near = np.clip((side - .705) / .04, 0, 1)[..., None]; x = np.where((foot[:, None] & (side > .69))[..., None], x + (two[:, None] - x) * near, x)                                  # the skirting is the same at both ends
    ink = lin(rgb(C['ink'])); floor = v < .012; low = np.median(x[(v < -.20) & (side > .5)], 0); lum = x.max(-1); dark = np.clip((low.max() * 4.2 - lum) / (low.max() * 2.2), 0, 1) * floor * (np.abs(u) > .58) + (v < -.012) * (np.abs(u) <= .58); dark = np.where(v < -.05, 1, dark)[..., None]
    y = x / low * ink; fade = np.clip((-.12 - v) / .13, 0, 1)[..., None]; y = y + (ink - y) * fade; near = np.clip((side - .66) / .07, 0, 1)[..., None]; y = y + (ink - y) * near; y = y + (ink * (y.mean(-1, keepdims=True) / ink.mean()) - y) * .5; x = x * (1 - dark) + y * dark; save(name, enc(np.where(inside, np.clip(x, 0, 1), shoulder(x))), 80)
def ends():
    """The wall, the skirting board and the carpet beside the outer doors, as the stops of one gradient for style.css."""
    a = np.asarray(Image.open(os.path.join(IMG, 'leaf-off.webp')).convert('RGB'), np.float32); a = np.concatenate([a[:, :4], a[:, -4:]], 1).mean(1); h = a.shape[0]; at = int(h * .82); out = ['#%s 0' % C['wisteria']]; last = a[at]
    for y in range(at, h):
        if np.abs(a[y] - last).max() > 5: out += ['%02x%02x%02x %.2f%%' % (*[int(round(k)) for k in a[y - 1]], y / h * 100), '%02x%02x%02x %.2f%%' % (*[int(round(k)) for k in a[y]], (y + .5) / h * 100)]; last = a[y]
    print('skirting:', ', '.join(('' if o[0] == '#' else '#') + o for o in out), ', #' + C['ink'] + ' 100%')

# ---------- paper ----------
def read(name):
    f = OpenEXR.File(os.path.join(DESK, name + '.exr')); ch = f.channels(); k = list(ch); return (ch[k[0]].pixels if len(ch) == 1 else np.stack([ch[c].pixels for c in 'RGBA'], -1)).astype(np.float32)
def grid(name, a): f = FRAME[name]; h, w = a.shape[:2]; return np.meshgrid(f[0] + (np.arange(w) + .5) * (f[2] - f[0]) / w, f[1] + (np.arange(h) + .5) * (f[3] - f[1]) / h)
def outline(name, a, poly, grow=0):
    f, S = FRAME[name], 4; h, w = a.shape[:2]; k = w / (f[2] - f[0]); im = Image.new('L', (w * S, h * S), 0); ImageDraw.Draw(im).polygon([((x - f[0]) * k * S, (y - f[1]) * k * S) for x, y in poly], fill=255); return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255
def fade(name, s, sides='lrtb', wide=11.):
    """The shade round a thing goes on for ever, faintly. Here it ends before the picture does."""
    u, v = grid(name, s); f = FRAME[name]; d = np.full(u.shape, 1e3); d = np.minimum(d, u - f[0]) if 'l' in sides else d; d = np.minimum(d, f[2] - u) if 'r' in sides else d; d = np.minimum(d, v - f[1]) if 't' in sides else d; d = np.minimum(d, f[3] - v) if 'b' in sides else d
    q = np.clip(d / wide, 0, 1); q = q * q * (3 - 2 * q); lo = .012; a = s[..., 3]; shade = np.clip((a - lo) / (1 - lo), 0, 1); s = s.copy(); s[..., 3] = np.where(a > .9, a, shade * q); return s
def straight(x, tint=SHADE):
    """Premultiplied light to colours the browser can lay over anything. What is only shadow turns violet."""
    al = np.clip(x[..., 3:4], 0, 1); c = x[..., :3]; lum = c.max(-1, keepdims=True) / np.maximum(al, 1e-4); own = np.clip(lum / .05, 0, 1); t = lin(np.array(tint, np.float32) / 255); c = np.where(al > 1e-3, c / np.maximum(al, 1e-3), t); c = c * own + t * (1 - own); return np.concatenate([enc(c), al], -1)
def level(name, x, box, want, keep=0.):
    """Bring the flat part of a sheet to the colour it has on the page, and take out most of the slow change of light over it."""
    u, v = grid(name, x); m = (u > box[0]) & (u < box[2]) & (v > box[1]) & (v < box[3]); g = lin(rgb(want)) / np.median(x[m][:, :3], 0); y = x.copy(); y[..., :3] *= g; return y
def flap():
    x = read('flap'); x = level('flap', x, (3.5, 200, 10.5, 500), C['envelope']); u, v = grid('flap', x); s = fade('flap', straight(x), 'lrt'); poly = [(12, 900), (12, 47.5), (39, 12), (327, 12), (354, 47.5), (354, 900)]; m = outline('flap', x, poly); l = x[..., 1]; ref = np.median(l[(u > 40) & (u < 320) & (v > 300) & (v < 500)]); shade = np.clip(1 - l / ref * .985, 0, .6)
    deep = .10 * np.exp(-np.maximum(0, np.minimum(u - 12, 354 - u)) / 5) * (v > 60); a = np.clip(shade * 1.5 + deep, 0, .7); t = np.array(SHADE, np.float32) / 255; out = s.copy(); out[..., :3] = s[..., :3] * (1 - m[..., None]) + t * m[..., None]; out[..., 3] = s[..., 3] * (1 - m) + a * m
    mid = (u > 34) & (u < 332) & (v > 90); out[..., 3] = np.where(mid, out[..., 3] * np.clip(1 - (v - 90) / 40, 0, 1), out[..., 3]); h = out.shape[0]; k = h / 574; row = out[int(500 * k):int(548 * k)].mean(0, keepdims=True); f = np.clip((np.arange(h) / k - 505) / 45, 0, 1)[:, None, None]; out = out * (1 - f) + row * f; save('flap', out, 84, alpha_quality=88); save('flap-more', np.repeat(row, 24, 0), 84, alpha_quality=88)     # under the card nobody looks
def card(): x = level('card', read('card'), (90, 120, 300, 480), 'fdfaf2'); save('card', fade('card', straight(x), 'lrt'), 80, alpha_quality=88)
def pocket():
    x = level('pocket', read('pocket'), (80, 90, 290, 380), C['envelope']); s = fade('pocket', straight(x), 'lrt', 7.); h = s.shape[0]; k = 72; row = s[h - 60:].mean(0, keepdims=True); r = np.random.default_rng(3); g = r.normal(0, 1, (k, s.shape[1])); g = np.real(np.fft.ifft2(np.fft.fft2(g) * np.exp(-((np.fft.fftfreq(k)[:, None] * 9) ** 2 + (np.fft.fftfreq(s.shape[1])[None] * 9) ** 2)))); g = g / g.std() * .0045; more = np.repeat(row, k, 0); more[..., :3] += g[..., None]; f = np.clip((np.arange(h) - (h - 130)) / 120, 0, 1)[:, None, None]; s = s * (1 - f) + row * f; tail = np.tile(more, (4, 1, 1))[:130 + 0]; q = np.clip((np.arange(130)) / 110, 0, 1)[:, None, None]; s[h - 130:] = s[h - 130:] * (1 - q) + np.roll(np.tile(more, (3, 1, 1))[-130 - 0:], 0, 0) * q
    save('pocket', s, 82, alpha_quality=88); save('pocket-more', more, 80, alpha_quality=88)
def front(): save('front', fade('front', straight(level('front', read('front'), (80, 90, 290, 190), C['envelope'])), wide=8.), 82, alpha_quality=88)
def lid():
    x = level('lid', read('lid'), (60, 20, 300, 120), C['envelope']); s = straight(x); m = outline('lid', x, [(.6, -.2), (365.4, -.2), (362.3, 106), (331.5, 146.3), (329, 148.3), (37, 148.3), (34.5, 146.3), (3.7, 106)]); m = np.clip(soft(m, .6), 0, 1); a = s.copy(); a[..., 3] *= m; save('lid', a, 84, alpha_quality=90)
def seal(): x = read('seal'); x[..., :3] *= np.array([.80, .66, .62]); save('seal', fade('seal', straight(x), wide=6.), 86, alpha_quality=90)
def pen(): x = read('pen'); x[..., :3] = shoulder(x[..., :3] * .92); save('pen', fade('pen', straight(x)), 84, alpha_quality=88)
def wisteria():
    x = read('wisteria'); x[..., :3] = shoulder(x[..., :3] * np.array([1.0, .95, .98])); s = fade('wisteria', straight(x)); s[..., :3] *= s[..., 3:]; s = cv2.resize(s, (1000, 692), interpolation=cv2.INTER_AREA); s[..., :3] /= np.maximum(s[..., 3:], 1e-4); save('wisteria', s, 84, alpha_quality=86)
def post():
    x = level('post', read('post'), (80, 60, 290, 190), C['envelope']); s = fade('post', straight(x)); h, w = s.shape[:2]; f = FRAME['post']; S = 3; k = w / (f[2] - f[0]) * S; P = lambda u, v: ((u - f[0]) * k, (v - f[1]) * k); font = os.environ.get('MARCHBANK_FONT', os.path.join(HERE, 'rosarivo.ttf')); r = np.random.default_rng(5)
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
def wood(N=1440):
    """A painted table top, four boards wide, that repeats in both directions. The paint is one colour. What shows is the grain under it,
    because the light comes in low from the left."""
    r = np.random.default_rng(11); fy, fx = np.fft.fftfreq(N)[:, None], np.fft.fftfreq(N)[None]; k = N / 960
    def field(sx, sy): q = np.real(np.fft.ifft2(np.fft.fft2(r.normal(0, 1, (N, N))) * np.exp(-2 * (math.pi ** 2) * ((fx * sx * k) ** 2 + (fy * sy * k) ** 2)))); return q / q.std()
    X = (np.arange(N) / k)[None].repeat(N, 0); seams = [0, 226, 471, 734, 960]; board = np.searchsorted(seams, X, 'right') - 1; tone = np.array([.4, -.7, 1., -.5])[board]; warp = np.empty((N, N)); lines = np.array([19., 27., 16., 23.])[board]; own = [field(34, 150) for _ in range(4)]; small = field(9, 60)
    for i in range(4): warp = np.where(board == i, own[i], warp)
    s = (X - np.array(seams)[board]) / 244 * lines + warp * 2.5 + small * .30; ring = (s % 1); ring = np.where(ring < .82, (ring / .82) ** 2.2, 1 - ((ring - .82) / .18) ** 1.5); ring = soft(ring, .8 * k); some = np.clip(.55 + .5 * field(30, 90), .05, 1.3); pores = np.clip(field(.55, 15) - 1.25, 0, 2); brush = field(.9, 150)
    h = ring * some * .9 - pores * .75 + brush * .10; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * k; a = .020 * np.clip(dx, -1.4, 1.4) + .0055 * tone + .0075 * field(70, 200) - .006 * pores
    for e in seams[:4]:
        d = (X - e + 480) % 960 - 480; a = a - .13 * np.exp(-(d / 1.0) ** 2) - .025 * np.exp(-((d + 4) / 4.5) ** 2) * (d < 0) + .040 * np.exp(-((d - 2.6) / 1.1) ** 2)
    c = np.clip(rgb(C['wisteria']) * (1 + a[..., None] * np.array([1.06, 1.12, .80])), 0, 1); print('median', np.median(c.reshape(-1, 3), 0) * 255); save('wood', c.astype(np.float32), 74)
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
