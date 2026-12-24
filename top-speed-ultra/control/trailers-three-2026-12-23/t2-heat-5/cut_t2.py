"""T2 "Heat 5": the cut (control/trailers-2026-12-21/t2-heat-5/PLAN.md). It follows cut.json and captions.json, which lie
next to it (or in --plan), and holds no times of its own; numpy, PIL and ffmpeg, the promo cut's way (tools/trailer/cut_promo.py).

    python3 tools/trailer/cut_t2.py --frames=<capture.mjs out dir> --plan=control/trailers-2026-12-21/t2-heat-5
        --out=<file.mp4> --work=<scratch dir> [--sheet=<contact sheet.jpg>] [--stills=0,28,57] [--fallback] [--sound-only]

--frames holds <shot>/f0000.jpg ... and <shot>/capture.json (the speeds on screen are its trace). A shot with no frames is a
dark card with its name, so the cut runs before every shot exists. --fallback: the version with no Cops & Robbers shot.
A segment's `inset` lays a second capture of the same frames over it as a phone-shaped picture (cut 26).
Tested on wireframe frames only: no real capture has been through it yet.
"""
import multiprocessing, argparse, functools, json, math, os, subprocess, wave
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('--frames', default=''); ap.add_argument('--plan', default=os.path.dirname(os.path.abspath(__file__))); ap.add_argument('--out', default=''); ap.add_argument('--work', required=True)
ap.add_argument('--sheet', default=''); ap.add_argument('--stills', default=''); ap.add_argument('--fallback', action='store_true'); ap.add_argument('--sound-only', action='store_true')
a = ap.parse_args(); os.makedirs(a.work, exist_ok=True)
ROOT = os.path.abspath(a.plan)
while not os.path.exists(os.path.join(ROOT, 'ios-app', 'fonts')): ROOT = os.path.dirname(ROOT); assert len(ROOT) > 1, 'run it on a plan folder inside top-speed-ultra'
C = json.load(open(os.path.join(a.plan, 'cut.json'))); K = json.load(open(os.path.join(a.plan, 'captions.json')))
FPS, (W, H), N = C['fps'], C['size'], C['frames']; SEG = C['segments']; WORDS = K['captions'] + K['tags']; CUES = C['audio']['cues']
if a.fallback:
    F = C['fallback']; new = {s['n']: s for s in F['segments']}; SEG = [{**s, **new.get(s['n'], {})} for s in SEG]
    R = K['fallback']; WORDS = [R['replace'].get(c['id'], c) for c in WORDS if c['id'] not in R['remove']]
    CUES = [{**c, **F['cues']['change'].get(c['id'], {})} for c in CUES if c['id'] not in F['cues']['remove']] + F['cues']['add']
STILL = next(m['frames'] for m in C['audio']['music']['sections'] if m['db'] <= -100); RAIL, SPEED, LOGO = K['overlays']; BEATS = C['beats']['frame_of_beat']; HEAT_AT = RAIL['lit']
hexa = lambda c: tuple(int(c.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)); ease = lambda k: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, k)))
run = lambda *c: subprocess.run(c, capture_output=True, check=True)

# ------------------------------------------------------------------------------------------------------ the words
EDGE, SK = hexa('#030915'), math.tan(math.radians(8))
@functools.lru_cache(None)
def font(face, size): return ImageFont.truetype(os.path.join(ROOT, K['fonts'][face].replace('top-speed-ultra/', '')), size)
@functools.lru_cache(None)
def ink(text, size, color, face='display', track=0):
    """one line in the game's own font, cropped to its ink with its dark edge: the box captions.json was measured with"""
    f, skew = font(face, size), face == 'display'; e = max(4, round(size * .045)) if skew or track else 4
    w = int(sum(f.getlength(c) + track for c in text)) + 4 * e + 60; h = int(size * 1.5) + 4 * e; im = Image.new('RGBA', (w + int(h * SK) + 40, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im); x, y = 2 * e + 20, 2 * e
    for edge in (True, False):
        cx = x
        for i, c in enumerate(text):
            d.text((cx, y), c, font=f, fill=EDGE + (255,), stroke_width=e, stroke_fill=EDGE + (255,)) if edge else d.text((cx, y), c, font=f, fill=hexa(color) + (255,))
            if i + 1 < len(text): cx = x + f.getlength(text[:i + 2]) - f.getlength(text[i + 1]) + track * (i + 1)
    if skew: im = im.transform(im.size, Image.AFFINE, (1, SK, -h * SK * .5, 0, 1, 0), Image.BICUBIC)
    return im.crop(im.getbbox())
@functools.lru_cache(None)
def ink2(text, size, col, **k):
    """two colours: the last word in the second"""
    p, q = ink(text, size, col[0]), ink(text, size, col[1]); cut = int(ink(text.rsplit(' ', 1)[0], size, col[0]).width + size * .1); o = p.copy(); o.paste(q.crop((cut, 0, q.width, q.height)), (cut, 0)); return o
@functools.lru_cache(400)
def sized(key, z): im = MAKE[key](); return im if abs(z - 1) < 1e-3 else im.resize((max(1, round(im.width * z)), max(1, round(im.height * z))), Image.LANCZOS)
MAKE, out_of_safe = {}, []
def put(img, key, make, x, y, z=1.0, al=1.0, f=0, shadow=True):
    MAKE.setdefault(key, make); w = sized(key, round(z, 3)); sx, sy = K['safe']['x'], K['safe']['y']
    if al > .05 and (x < sx[0] - .5 or y < sy[0] - .5 or x + w.width > sx[1] + .5 or y + w.height > sy[1] + .5): out_of_safe.append((f, str(key)[:40], round(x), round(y), round(x + w.width), round(y + w.height)))
    if al < 1: w = w.copy(); w.putalpha(w.getchannel('A').point(lambda v: int(v * al)))
    if shadow:
        s = Image.new('RGBA', (w.width + 60, w.height + 60), EDGE + (0,)); s.putalpha(ImageChops.constant(Image.new('L', s.size), 0)); m = Image.new('L', s.size, 0); m.paste(w.getchannel('A').point(lambda v: v * 2 // 5), (30, 36)); s.putalpha(m.filter(ImageFilter.GaussianBlur(12))); img.alpha_composite(s, (max(0, round(x) - 30), max(0, round(y) - 30))) if x >= 30 and y >= 30 else None
    img.alpha_composite(w, (max(0, round(x)), max(0, round(y))))
def rail(n):
    """the heat meter's five leaning pips, n of them lit"""
    S = 4; x0, y0, x1, y1 = RAIL['box']; w, h = (x1 - x0), (y1 - y0); im = Image.new('RGBA', ((w + 40) * S, (h + 40) * S), (0, 0, 0, 0)); g = im.copy(); d, dg = ImageDraw.Draw(im), ImageDraw.Draw(g)
    for i in range(5):
        x = 20 + i * 66; q = [(x + 4, 20), (x + 56, 20), (x + 52, 20 + h), (x, 20 + h)]; q = [(px * S, py * S) for px, py in q]; col = tuple(round(p + (r - p) * i / 4) for p, r in zip(hexa('#FF3B2F'), hexa('#FF8A3D')))
        d.polygon(q, fill=(col + (255,)) if i < n else hexa('#455068') + (204,))
        if i < n: dg.polygon(q, fill=col + (170,))
    g = g.filter(ImageFilter.GaussianBlur(7 * S)); g.alpha_composite(im); return g.resize((w + 40, h + 40), Image.LANCZOS)
def logo():
    """the owner's own logo and TOP SPEED line, off his end card (the v60 trailer's 24.95 s, as cut_promo.py's EndCard): his
    background is filled in under them from round about, and what differs from it is the matte"""
    raw = run('ffmpeg', '-v', 'error', '-ss', '24.95', '-i', os.path.join(ROOT, 'control/trailer-v60-2026-12-14/oc-ultra-trailer-v60.mp4'), '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-').stdout
    card = np.frombuffer(raw, np.uint8).reshape(1080, 1920, 3).astype(np.float32); lum = card.mean(2)
    smooth = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).resize((240, 135), Image.BOX).resize((1920, 1080), Image.BILINEAR), np.float32); m = np.abs(lum - smooth) > 6; rows = np.unique(np.where(m)[0]); top = m & (np.arange(1080)[:, None] <= rows[int(np.argmax(np.diff(rows)))])
    ys, xs = np.where(top); x0, y0, x1, y1 = xs.min() - 24, ys.min() - 24, xs.max() + 25, ys.max() + 25; box = card[y0:y1, x0:x1]; v = np.linspace(0, 1, y1 - y0)[:, None, None]; u = np.linspace(0, 1, x1 - x0)[None, :, None]
    bg = ((1 - v) * card[y0 - 1, x0:x1].mean(0) + v * card[y1, x0:x1].mean(0) + (1 - u) * card[y0:y1, x0 - 1].mean(0) + u * card[y0:y1, x1].mean(0)) / 2
    al = np.clip(((box - bg).max(2) - 7) / 28, 0, 1)[..., None]; rgb = np.where(al > 0, (box - bg * (1 - al)) / np.maximum(al, .05), 0); im = Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), al * 255], 2).astype(np.uint8), 'RGBA')
    b = LOGO['box']; return im.resize((b[2] - b[0], b[3] - b[1]), Image.LANCZOS)

# ---------------------------------------------------------------------------------------------------- the picture
CAP, missing, notes = {}, set(), []
def drawn(f):
    raw = frame(f).tobytes(); return raw, set(missing), list(out_of_safe)
def capture(shot):
    if shot not in CAP:
        d = os.path.join(a.frames, shot); j = os.path.join(d, 'capture.json'); t = json.load(open(j)) if os.path.exists(j) else {}; rows = {r['f']: r for r in t.get('trace') or []}; CAP[shot] = (d, rows)
        if not os.path.exists(os.path.join(d, 'f0000.jpg')): missing.add(shot)
        elif not rows: notes.append(f'{shot}: no trace in capture.json, so no live speed')
        for k, w in (('collisions', 'a collision is counted'), ('flareFrames', 'the sun flare is in frame')):
            if (t.get('log') or {}).get(k): notes.append(f'{shot}: {w}: {t["log"][k]}')
        if any(r.get('over') for r in rows.values()): notes.append(f'{shot}: the run ended during the shot')
        if t.get('errors'): notes.append(f'{shot}: page errors {t["errors"][:2]}')
    return CAP[shot]
@functools.lru_cache(3)
def frame_of(shot, k):
    d, _ = capture(shot); p = os.path.join(d, f'f{k:04d}.jpg')
    if os.path.exists(p): im = Image.open(p).convert('RGB'); return im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS)
    im = Image.new('RGB', (W, H), (12, 18, 34)); ImageDraw.Draw(im).text((72, 1000), f'{shot}  {k}\nnot captured yet', font=font('ui', 54), fill=(139, 214, 255)); return im
def zoom(im, z, dx=0, dy=0):
    if abs(z - 1) < 1e-3 and abs(dx) < .5 and abs(dy) < .5: return im
    z = max(z, 1 + 2 * max(abs(dx) / W, abs(dy) / H)); w, h = W / z, H / z; x = min(max((W - w) / 2 - dx / z, 0), W - w); y = min(max((H - h) / 2 - dy / z, 0), H - h); return im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))
def slide(im, dx, blur):
    """the whip: slid dx px, the edge pixels repeated, blurred sideways over `blur` px"""
    A = np.asarray(im, np.float32); A = A[:, np.clip(np.arange(W) - int(dx), 0, W - 1)]; n = max(1, int(blur / 2)); c = np.cumsum(np.pad(A, ((0, 0), (n + 1, n), (0, 0)), mode='edge'), 1); return Image.fromarray(((c[:, 2 * n + 1:] - c[:, :W]) / (2 * n + 1))[:, :W].clip(0, 255).astype(np.uint8)) if blur > 1 else Image.fromarray(A.astype(np.uint8))
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); RIM = np.clip((np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) - .3) / .4, 0, 1)[..., None]
def radial(im): b = sum(np.asarray(zoom(im, 1 + .05 * i / 7), np.float32) for i in range(8)) / 8; return Image.fromarray((np.asarray(im, np.float32) * (1 - RIM) + b * RIM).astype(np.uint8))
tint = lambda im, col, k: Image.blend(im, Image.new('RGB', (W, H), hexa(col)), k)
GOLD, CYAN, RED = [.30, .18, .10, .04], [.32, .22, .14, .08, .03], [.18, .08]
WHIP = {-3: (0, 40), -2: (90, 120), -1: (260, 220), 0: (-260, 220), 1: (-90, 120), 2: (0, 40)}
WASH = [np.clip(1 - np.arange(W) / 60, 0, 1) * .45, None]; WASH[1] = WASH[0][::-1]
def picture(f):
    s = next(s for s in SEG if s['out'][0] <= f <= s['out'][1]); i = f - s['out'][0]; k = s['src'][0] + max(0, i - s['hold']); im = frame_of(s['shot'], k); fx = s['fx']; tr = s['transition']
    heat = max([n for at, n in HEAT_AT if f >= at] or [0]) if f < STILL[0] else 0; z, dx, dy = 1.0, 0.0, 0.0
    if tr == 'punch': z *= 1 + .12 * (1 - min(1, i / 6)) ** 2
    if tr == 'flash-cyan': z *= 1 + .08 * (1 - min(1, i / 6)) ** 2
    if 'slam' in fx: z *= 1 + .10 * (1 - min(1, i / 7)) ** 2; q = (4 + 2 * heat) * max(0, 1 - i / 8); dx += q * math.sin(i * 2.7); dy += q * math.cos(i * 3.3)
    if 'shake' in fx: q = 10 * max(0, 1 - i / 10); dx += q * math.sin(i * 2.9); dy += q * math.cos(i * 3.7)
    if 'pulse' in fx or (heat >= 2 and not fx): z *= 1 + .012 * heat * max(0, 1 - (f - max(b for b in BEATS if b <= f)) / 5)
    im = zoom(im, z, dx, dy)
    if 'radial' in fx: im = radial(im)
    for q in SEG:
        j = f - q['out'][0]
        if q['transition'].startswith('whip') and j in WHIP: im = slide(im, (-1 if q['transition'] == 'whip-left' else 1) * WHIP[j][0], WHIP[j][1])
    if tr == 'flash-gold' and i < 4: im = tint(im, '#FFD166', GOLD[i])
    if tr == 'flash-cyan' and i < 5: im = tint(im, '#5FE3FF', CYAN[i])
    if 'slam' in fx and i < 2: im = tint(im, '#FF3B2F', RED[i])
    if any(p <= f <= q for p, q in C['siren_wash']['frames']):
        o = np.asarray(im, np.float32).copy(); sw = (f // 15) % 2
        for col, g in ((hexa('#FF281E'), WASH[sw]), (hexa('#285AFF'), WASH[1 - sw])): o = o * (1 - g[None, :, None]) + np.array(col) * g[None, :, None]
        im = Image.fromarray(o.astype(np.uint8))
    sc = C['scrim']
    if sc['frames'][0] <= f <= sc['frames'][1]:
        al = sc['opacity'] * min(1, (f - sc['frames'][0] + 1) / 6) * min(1, max(0, (LOGO['end'] + 2 - f) / 7)); y = np.arange(H); m = (np.clip(np.minimum(y - sc['y'][0], sc['y'][1] - y) / sc['feather'], 0, 1) * al)[:, None, None]
        im = Image.fromarray((np.asarray(im, np.float32) * (1 - m) + np.array(hexa(sc['color'])) * m).astype(np.uint8))
    if 'inset' in s:                                                # the same frames as a player sees them: a phone-shaped picture over this one, blurred and darkened
        q = s['inset']; x0, y0, x1, y1 = q['box']; w, h, b = x1 - x0, y1 - y0, q['bezel']; kk = q['src'][0] + k - s['src'][0]; im = tint(im.filter(ImageFilter.GaussianBlur(14)), '#030915', .45); d = ImageDraw.Draw(im); z = min(1, .94 + .02 * (i + 1))
        w, h = round(w * z), round(h * z); x0, y0 = round((q['box'][0] + x1 - w) / 2), round((q['box'][1] + y1 - h) / 2); d.rounded_rectangle((x0 - b, y0 - b, x0 + w + b - 1, y0 + h + b - 1), q['radius'] + b, fill=hexa('#0A0D14'), outline=hexa('#8BD6FF'), width=2)
        m = Image.new('L', (w * 2, h * 2), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), q['radius'] * 2, fill=255); im.paste(frame_of(q['shot'], kk).resize((w, h), Image.LANCZOS), (x0, y0), m.resize((w, h), Image.LANCZOS))
    mph = capture(s['shot'])[1].get(k, {}).get('mph'); return im, mph, heat
def frame(f):
    im, mph, heat = picture(f); im = im.convert('RGBA'); mph = '' if mph is None else str(mph)
    for c in WORDS:
        if not c['start'] <= f <= c['end']: continue
        j, st = f - c['start'], c['style']; x0, y0, x1, y1 = c['box']; z, al, up, jx, jy = 1.0, 1.0, 0, 0, 0
        if st in ('slam', 'heat', 'pop'): z = (1.12, 1.05, .985)[j] if j < 3 and c['id'] != 'run' else 1 + .03 * j / max(1, c['end'] - c['start'])
        if st == 'heat': q = 6 * max(0, 1 - j / 8); jx, jy = q * math.sin(j * 2.3), q * math.cos(j * 3.1)
        if st == 'pop': r = c['end'] - f; al = min(1, (r + 1) / 6); up = 40 * (1 - al)
        if st.startswith('end'): al = min(1, (j + 1) / 6) * min(1, (c['end'] - f + 1) / 6)
        for l in c['lines']:
            t, col = l['text'], l['color']; col = tuple(col) if isinstance(col, list) else col
            face = 'ui' if st in ('tag', 'end-sub', 'end-note') else 'display'; tr = 14 if st == 'end-sub' else 0; mk = (lambda t=t, l=l, col=col: ink2(t, l['size'], col)) if isinstance(col, tuple) else (lambda t=t, l=l, col=col, face=face, tr=tr: ink(t, l['size'], col, face, tr))
            put(im, (t, l['size'], col, face), mk, x0 + (l['box'][0] - x0) * z + jx, y0 + (l['box'][1] - y0) * z - up + jy, z, al, f, shadow=st != 'tag')
    if RAIL['start'] <= f <= RAIL['end'] and not RAIL['off'][0] <= f <= RAIL['off'][1]:
        n = [n for at, n in RAIL['lit'] + RAIL['drain'] if f >= at][-1]; MAKE.setdefault(('rail', n), lambda n=n: rail(n)); im.alpha_composite(sized(('rail', n), 1), (RAIL['box'][0] - 20, RAIL['box'][1] - 20))
    if SPEED['start'] <= f <= SPEED['end'] and mph:
        x, y = SPEED['box'][:2]; b = SPEED['box'][3]
        for ch in mph: g = ink(ch, 150, '#F6FBFF'); put(im, ('d', ch), lambda g=g: g, x + (86 - g.width) / 2 if ch == '1' else x, b - g.height, 1, 1, f); x += 86
        m = ink('MPH', 60, '#8BD6FF'); put(im, ('m60',), lambda: m, x + 12, b - m.height, 1, 1, f)
    if LOGO['start'] <= f <= LOGO['end']:
        j = f - LOGO['start']; b = LOGO['box']; z = 1 + .06 * (1 - min(1, j / 8)) ** 2; MAKE.setdefault('logo', logo); g = sized('logo', round(z, 3)); g = g if f <= LOGO['end'] - 5 else (lambda q: (q.putalpha(q.getchannel('A').point(lambda v: int(v * (LOGO['end'] - f + 1) / 6))), q)[1])(g.copy()); im.alpha_composite(g, (round((b[0] + b[2] - g.width) / 2), round((b[1] + b[3] - g.height) / 2)))
    return im.convert('RGB')

# ------------------------------------------------------------------------------------------------------ the sound
A = C['audio']; SR = A['rate']; NS = int(round(N / FPS * SR)); rng = np.random.default_rng(5); at_s = lambda f: int(round(f / FPS * SR)); dB = lambda d: 10 ** (d / 20)
def filt(x, hp=0, lp=0, q=None, fc=None):
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-9; h = np.ones_like(f)
    if hp: h /= np.sqrt(1 + (hp / f) ** 4)
    if lp: h /= np.sqrt(1 + (f / lp) ** 4)
    if fc: h /= np.sqrt(1 + (q * (f / fc - fc / f)) ** 2)
    return np.fft.irfft(X * (h if x.ndim == 1 else h[:, None]), len(x), axis=0)
def noise(n, f0, f1, q, blocks=48):
    x = rng.standard_normal(n); o = np.zeros(n); w = max(256, 2 * n // blocks); h = w // 2; win = np.hanning(w)
    for p in range(0, n, h): s = np.zeros(w); g = x[p:p + w]; s[:len(g)] = g; y = filt(s * win, q=q, fc=f0 * (f1 / f0) ** min(1, p / max(1, n - h))); o[p:p + w] += y[:len(o[p:p + w])]
    return o / (np.abs(o).max() + 1e-9)
def tone(fr, d, tri=False, att=.003): t = np.arange(int(d * SR)) / SR; p = np.cumsum(np.broadcast_to(fr, t.shape)) / SR; return (2 * np.abs(2 * (p % 1) - 1) - 1 if tri else np.sin(2 * np.pi * p)) * np.minimum(1, t / att) * np.exp(-t / (d / 4))
def burst(d, f0, f1, q): n = int(d * SR); return noise(n, f0, f1, q) * np.exp(-np.arange(n) / SR / (d / 3.2))
def add(*parts):
    o = np.zeros(max(len(p) for p, _ in parts))
    for p, g in parts: o[:len(p)] += p * g
    return o
def siren(n, rate=1, start=0, rise=1.4, pitch=1):
    t = (np.arange(n) / SR + start) * rate; cyc = rise + 1.8; u = t % cyc; f = np.where(u < rise, 480 * (1280 / 480) ** (u / rise), np.where(u < rise + 1, 1280 * (720 / 1280) ** (u - rise), 720 * (1180 / 720) ** ((u - rise - 1) / .8)))
    p = np.cumsum(np.where((t >= cyc) & (u < rise), 1180 * (1280 / 1180) ** (u / rise), f) * pitch) / SR; return filt(.5 * (2 * (p % 1) - 1) + .5 * np.sign(np.sin(2 * np.pi * p * 1.006)), q=.9, fc=1100)
thump = lambda k: add((tone(80, .24), k / 8), (burst(.25, 2600, 2600, 1.5), k / 16)); RATE = [1, .93, 1.07, .88, 1.13]
def slam(big): L = int((1.4 if big else .7) * SR); c = filt(rng.standard_normal(L), lp=2400); c = c / np.abs(c).max() * np.exp(-np.arange(L) / SR / (.32 if big else .16)); return add((thump(8), 1), (tone(55, .7 if big else .35), 1), (c, .5))
def make(c):
    k = c['sound']; n = at_s(c.get('to_frame', c['frame'] + 1) + 1) - at_s(c['frame']); t = np.linspace(0, 1, n)
    if k == 'siren':
        o = np.zeros((n, 2)); v = c['voices']
        for i in range(v): pan = 0 if v == 1 else -.6 if i % 2 == 0 else .6; y = siren(n, RATE[i], c.get('start', 0) + .31 * i, c.get('rise', 1.4)); o += np.stack([y * (1 - max(0, pan)), y * (1 + min(0, pan))], 1) / v ** .5
        return o
    if k == 'siren-away': o = sum(siren(n, RATE[i], .31 * i, pitch=.86 + .14 * np.exp(-3 * t)) for i in range(5)) / 5 ** .5; return (filt(o, lp=6000) * (1 - t) + filt(o, lp=500) * t) * dB(-34 * t)
    if k == 'siren-pass': m = at_s(c['pass_frame']) - at_s(c['frame']); y = siren(n, 1, .4, pitch=np.where(np.arange(n) < m, 1.10, .88)) * np.exp(-np.abs(np.arange(n) - m) / SR / .22); p = 2 * t - 1; return np.stack([y * (1 - np.maximum(0, p)), y * (1 + np.minimum(0, p))], 1)
    if k == 'whoosh': y = burst(.9, 900, 220, .8) if c['big'] else burst(.6, 1600, 380, .8); return y[::-1] if c.get('reverse') else y
    if k == 'pickup': return add((tone(1320, .3), 1), (tone(1980, .45, True), .64))
    if k == 'sting-clear':
        o = np.zeros(int(.9 * SR)); m = int(.35 * SR); q = np.arange(m) / SR
        for i, st in enumerate((0, 4, 7, 12)):
            for mul, det, g in ((1, -6, .5), (1.5, 7, .22)): fr = 523.25 * 2 ** (st / 12) * mul * 2 ** (det / 1200); p = int(i * .055 * SR); o[p:p + m] += (2 * ((fr * q) % 1) - 1) * g * np.minimum(1, q / .012) * np.exp(-q / .09)
        return add((filt(o, lp=5200), 1), (tone(82.4, .45), .5))
    if k == 'thump': return thump(c['intensity'])
    if k == 'slam': return slam(c.get('big', False))
    if k == 'subdrop': return tone(np.linspace(62, 27, int(1.2 * SR)), 1.2, att=.01)
    if k == 'riser': return noise(n, 300, 5000, 1.2) * t ** 2
    if k == 'engine': p = np.cumsum(np.linspace(*c['hz'], n)) / SR; return filt(np.tanh(1.6 * sum(np.sin(2 * np.pi * p * h + h) / h for h in range(1, 7))), hp=90, lp=2200)
    if k == 'chirp': return burst(.18, 1900, 1900, 5)
    if k == 'rain': return filt(rng.standard_normal(n), hp=1200, lp=9000)
    if k == 'rattle': return add(*((np.concatenate([np.zeros(int(.014 * SR * i)), burst(.05, 1900 - 90 * i, 1900 - 90 * i, 5)]), 1 - .08 * i) for i in range(9)))
    if k == 'rotor': q = np.arange(n) / SR; b = np.abs(np.sin(np.pi * 13 * q)) ** 6; return b * (filt(rng.standard_normal(n), lp=420) / 1.5 + .6 * np.sin(2 * np.pi * 55 * q))
    if k == 'jet-come': o = rng.standard_normal(n); return (filt(o, lp=250) * 2.5 * (1 - t) + filt(o, hp=120, lp=2400) * t) * dB(-30 * (1 - t))
    if k == 'jet-over':
        o = rng.standard_normal(n); y = (filt(o, hp=60, lp=7000) * (1 - t) ** 2 + filt(o, hp=40, lp=900) * 2 * t * (1 - t) + filt(o, lp=300) * 1.6 * t ** 2 + noise(n, 900, 300, 3) * 1.4) * dB(-32 * t); p = np.clip(1.4 - 3.2 * t, -.8, .8); return np.stack([y * (1 - np.maximum(0, p)), y * (1 + np.minimum(0, p))], 1)
    if k == 'radio': return radio(n, os.path.join(ROOT, c['file']))
    if k == 'jets': i = int(c['from_s'] * SR); return np.frombuffer(run('ffmpeg', '-v', 'error', '-i', os.path.join(ROOT, c['file']), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-').stdout, np.float32).astype(float).reshape(-1, 2)[i:i + n]
    if k == 'air': return filt(rng.standard_normal(n), hp=300, lp=900)
    raise SystemExit('no such sound: ' + k)
def radio(n, path):
    """the call, ending on the cue's last frame: the owner's recording if it is there, else voiced syllables nobody could mistake for him"""
    if os.path.exists(path): v = np.frombuffer(run('ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-').stdout, np.float32).astype(float); notes.append(f'radio call: the recording, {len(v) / SR:.2f} s in a {n / SR:.2f} s slot'); v = v[-n:]
    else:
        v = np.zeros(n); u = 14; p = np.cumsum(118 * 2 ** (np.sin(np.arange(n) / SR * 5) / 10)) / SR; buzz = 2 * (p % 1) - 1; L = n // u; notes.append('radio call: no recording, a garbled stand-in made in code')
        for i in range(u):
            if i == 4: continue                                     # the comma after the call sign
            a0 = i * L; w = int(L * .86); e = np.hanning(w) ** .5; g = buzz[a0:a0 + w] * e; v[a0:a0 + w] = filt(g, q=5, fc=(400, 560, 700, 480, 300, 640, 350)[i % 7]) + .7 * filt(g, q=7, fc=(1900, 1200, 1500, 2100, 2300, 1000, 1700)[i % 7])
    y = np.zeros(n); y[n - len(v):] = v / (np.abs(v).max() + 1e-9); y = np.tanh(3 * filt(y, hp=350, lp=2900)) + .05 * filt(rng.standard_normal(n), hp=700, lp=2900); c = int(.03 * SR); y[:c] += burst(.03, 2000, 2000, 2)[:c] * .6; y[-c:] = burst(.03, 1600, 1600, 2)[:c] * .6; return y
def sound(path):
    m = A['music']; raw = run('ffmpeg', '-v', 'error', '-ss', str(m['in_s'] - 1), '-t', str(N / FPS + 2), '-i', os.path.join(ROOT, m['file']), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-').stdout; x = np.frombuffer(raw, np.float32).reshape(-1, 2); mus = np.zeros((NS, 2)); xf, pad, e = int(.012 * SR), SR // 2, int(.004 * SR)
    for s in m['sections']:
        if s['db'] <= -100: continue
        p, q = at_s(s['frames'][0]), min(NS, at_s(s['frames'][1] + 1)); y = filt(x[SR + p - pad:SR + q + pad].astype(float), hp=s['hp'], lp=s['lp']) * dB(s['db']); g = np.ones(len(y)); g[:pad - xf] = 0; g[pad - xf:pad] = np.linspace(0, 1, xf); L = len(y); g[L - pad:L - pad + xf] = np.linspace(1, 0, xf); g[L - pad + xf:] = 0; lo, hi = max(0, p - pad), min(NS, p - pad + L); mus[lo:hi] += (y * g[:, None])[lo - p + pad:hi - p + pad]
    s0, s1 = at_s(STILL[0]), at_s(STILL[1] + 1); mus[s0:s1] = 0; mus[s0 - e:s0] *= np.linspace(1, 0, e)[:, None]; fx = np.zeros((NS, 2)); duck = np.ones(NS)
    for c in CUES:
        y = make(c); ref = y[:SR] if c['sound'] == 'siren-away' else y; y = y / (np.abs(ref).max() + 1e-9) * dB(c['db']); y = np.stack([y, y], 1) if y.ndim == 1 else y
        if 'to_frame' in c and c['sound'] != 'riser':                # 30 ms at each end of a held sound, none where the clip loops
            r = min(len(y) // 4, int(.03 * SR))
            if c['frame'] > 0: y[:r] *= np.linspace(0, 1, r)[:, None]
            if c['to_frame'] < N - 1: y[-r:] *= np.linspace(1, 0, r)[:, None]
        p = at_s(c['frame']); L = min(len(y), NS - p)
        if c['sound'] not in ('air', 'radio') and p < s0 < p + L: y = y.copy(); y[s0 - p - e:s0 - p] *= np.linspace(1, 0, e)[:, None]; y[s0 - p:] = 0; L = s0 - p   # nothing rings into the still beat
        fx[p:p + L] += y[:L]
        if L < len(y) and p + L == NS: fx[:len(y) - L] += y[L:]      # a tail past the end runs on into the start
        if c['sound'] == 'slam': duck[p:p + int(.12 * SR)] *= dB(-3)
    mix = mus * duck[:, None] + fx; mix /= max(1, np.abs(mix).max() / .98); M = A['master']
    def save(p, y):
        with wave.open(p, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    def meter(p): t = subprocess.run(['ffmpeg', '-hide_banner', '-i', p, '-af', f"loudnorm=I={M['lufs']}:TP={M['true_peak_db']}:LRA=20:print_format=json", '-f', 'null', '-'], capture_output=True, text=True).stderr; return json.loads(t[t.rindex('{'):t.rindex('}') + 1])
    save(path, mix); y = mix * dB(M['lufs'] - float(meter(path)['input_i'])); lim = dB(M['true_peak_db'] - .6); y = np.where(np.abs(y) > lim * .8, np.sign(y) * (lim * .8 + lim * .2 * np.tanh((np.abs(y) - lim * .8) / (lim * .2))), y); save(path, y); k = meter(path); return {'integrated': k['input_i'], 'true_peak': k['input_tp']}

# ---------------------------------------------------------------------------------------------------------- run
report = {}
if a.stills:
    for f in map(int, a.stills.split(',')): frame(f).save(os.path.join(a.work, f't2-{f:04d}.jpg'), quality=92)
else:
    mix = os.path.join(a.work, 'mix.wav'); report['loudness'] = sound(mix)
    if not a.sound_only:
        pic = os.path.join(a.work, 'picture.mp4'); thumbs = []
        enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '19', '-maxrate', '12M', '-bufsize', '18M',
            '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', pic], stdin=subprocess.PIPE)
        with multiprocessing.get_context('fork').Pool(2, maxtasksperchild=None) as pool:   # (two at a time; each says what it found missing or outside the safe area)
          for f, (raw, miss, oos) in enumerate(pool.imap(drawn, range(N), chunksize=6)):
            im = Image.frombytes('RGB', (W, H), raw); enc.stdin.write(raw); missing.update(miss); out_of_safe.extend(x for x in oos if x not in out_of_safe)
            if f % 15 == 0: thumbs.append((f, im.resize((180, 320), Image.LANCZOS)))
        enc.stdin.close(); assert enc.wait() == 0
        run('ffmpeg', '-v', 'error', '-y', '-i', pic, '-i', mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', str(SR), '-t', str(N / FPS), '-movflags', '+faststart', a.out)
        if a.sheet:
            S = Image.new('RGB', (8 * 180, (len(thumbs) + 7) // 8 * 340), (12, 12, 14)); d = ImageDraw.Draw(S)
            for i, (f, t) in enumerate(thumbs): S.paste(t, (i % 8 * 180, i // 8 * 340)); d.text((i % 8 * 180 + 4, i // 8 * 340 + 322), f'{f / FPS:.1f} s  f{f}', fill=(220, 220, 220))
            S.save(a.sheet, quality=88)
report.update(missing=sorted(missing), check=notes, words_outside_safe=out_of_safe[:8], out=a.out or None); print(json.dumps(report, indent=1))
