"""Damson: from the passes to the pictures the page adds up.
   python sheet.py crops                       prints the piece of the picture each lamp needs, for room.py
   python sheet.py <folder> [quality]          <folder> holds house, street, lamp-1..11, far-1..11 (.exr). Writes img/room.webp, img/more.webp,
                                               img/still.webp and the numbers between the marks in room.js"""
import sys, os, json, re, math
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); SITE = os.path.join(HERE, '..')
FRAME, C, LIFT, STEP = (-16, -45, 392, 570), (180, 250), 800 / (800 - 42.6), 5
S = dict(room=.1, lamp=.1, far=.12, street=.1)
def plan():
    t = open(os.path.join(SITE, 'shop.js')).read(); return {int(n): tuple(float(v) for v in xy.split(',')) + (c,) for n, xy, c in re.findall(r'table\((\d+), "[^"]*", \d+, \d+, ([\d., ]+), "(\w+)"\)', t)}
def crops():
    """The table, its chairs and the pool of light round it: whole steps of five units, so that it falls on whole pixels."""
    out = {}
    for n, (x, y, w, h, c) in plan().items():
        cx, cy = C[0] + (x + w / 2 - C[0]) * LIFT, C[1] + (y + h / 2 - C[1]) * LIFT; W, H = (190, 130) if w > 90 else (130, 130) if c == 'lrtb' else (125, 125)
        a = round((cx - W / 2 - FRAME[0]) / STEP) * STEP + FRAME[0]; b = round((cy - H / 2 - FRAME[1]) / STEP) * STEP + FRAME[1]; a = min(max(a, FRAME[0]), FRAME[0] + FRAME[2] - W); b = min(max(b, FRAME[1]), FRAME[1] + FRAME[3] - H)
        a = math.floor((a - FRAME[0]) / STEP) * STEP + FRAME[0]; b = math.floor((b - FRAME[1]) / STEP) * STEP + FRAME[1]; out[n] = (a, b, W, H)
    return out
def code(x, s): y = np.maximum(x, 0) / (np.maximum(x, 0) + s); return np.clip(y ** (1 / 2.4), 0, 1)
def solid(e):
    """Without the page's cut: the colours at its edge go on for a few pixels, so that nothing dark leaks in."""
    import cv2; a = e[..., 3]; ok = a > .5; x = np.where(ok[..., None], e[..., :3] / np.maximum(a, .5)[..., None], 0).astype(np.float32); have = ok.astype(np.float32)
    for _ in range(5): w = cv2.blur(have, (3, 3)); y = cv2.blur(x, (3, 3)) / np.maximum(w, 1e-6)[..., None]; x = np.where((have > 0)[..., None], x, np.where((w > 0)[..., None], y, 0)); have = (w > 0).astype(np.float32)
    return x
def hollow(f, c):
    """The part that the sharp picture of the lamp covers is left out: it would only spill its colour over the edge."""
    h, w = f.shape[:2]; k = w / FRAME[2]; a, b, W, H = c; f = f.copy(); f[round((b - FRAME[1] + 19) * k):round((b - FRAME[1] + H - 19) * k), round((a - FRAME[0] + 19) * k):round((a - FRAME[0] + W - 19) * k)] = 0; return f
if __name__ == '__main__':
    if sys.argv[1] == 'crops':
        for n, (a, b, w, h) in crops().items(): print(n, ','.join(str(v) for v in (a, b, a + w, b + h)))
        sys.exit()
    sys.path.append(os.environ.get('CV', '')); from light import read, film, SKY
    d = sys.argv[1]; q = int(sys.argv[2]) if len(sys.argv) > 2 else 84; img = os.path.join(SITE, 'img'); cr = crops()
    base = read(d + '/house.exr'); H, W = base.shape[:2]; ppu = W / FRAME[2]; lamps = {n: read('%s/lamp-%d.exr' % (d, n)) for n in cr}; far = {n: solid(read('%s/far-%d.exr' % (d, n))) for n in cr}; street = read(d + '/street.exr')
    # one under the other: the room, then the lamps in rows
    rows, x, y, high, at = [], 0, H, 0, {}
    for n in sorted(cr, key=lambda n: (cr[n][3], cr[n][2])):
        h, w = lamps[n].shape[:2]
        if x + w > W: x, y, high = 0, y + high, 0
        at[n] = (x, y, w, h); x += w; high = max(high, h)
    tall = y + high; sheet = np.zeros((tall, W, 3), np.float32); sheet[:H] = code(solid(base), S['room'])
    for n, (x, y, w, h) in at.items(): sheet[y:y + h, x:x + w] = code(solid(lamps[n]), S['lamp'])
    save = lambda a, f, **k: (Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(img, f), method=6, **k), print(f, a.shape[1], 'x', a.shape[0], round(os.path.getsize(os.path.join(img, f)) / 1024), 'KB'))
    save(sheet, 'room.webp', quality=q)
    sh, sw = street.shape[:2]; fh, fw = far[1].shape[:2]; cols = 3; rows = math.ceil(len(far) / cols); mw, mh = sw + cols * fw, max(sh, rows * fh); more = np.zeros((mh, mw, 3), np.float32); more[:sh, :sw] = code(solid(street), S['street']); fat = {}
    for i, n in enumerate(far): x, y = sw + i % cols * fw, i // cols * fh; more[y:y + fh, x:x + fw] = code(hollow(far[n], cr[n]), S['far']); fat[n] = (x, y, fw, fh)
    save(more, 'more.webp', quality=92)
    r4 = lambda *v: [round(float(t), 6) for t in v]; half = .5
    out = dict(room=[W, tall], base=round(H / tall, 6), street=r4(sw / mw, sh / mh), s=S, lamps=[dict(id='t%d' % n, at=r4(cr[n][0], cr[n][1], cr[n][2], cr[n][3]), uv=r4(at[n][0] / W, at[n][1] / tall, at[n][2] / W, at[n][3] / tall), far=r4((fat[n][0] + half) / mw, (fat[n][1] + half) / mh, (fw - 1) / mw, (fh - 1) / mh)) for n in cr])
    js = os.path.join(SITE, 'room.js'); t = open(js).read(); t, c = re.subn(r'/\* sheet \*/.*?/\* end \*/', lambda m: '/* sheet */ const SHEET = ' + json.dumps(out, separators=(',', ':')) + '; /* end */', t, flags=re.S); assert c == 1; open(js, 'w').write(t)
    # for the sun: the colour of everything on the left, how high it stands on the right
    import cv2
    if os.path.exists(d + '/stuff.exr'):
        import OpenEXR
        with OpenEXR.File(d + '/stuff.exr') as e: p = {q.name().split('.')[-1]: list(q.channels.values()) for q in e.parts}
        c = np.nan_to_num(p['Diffuse Color'][0].pixels[..., :3]); z = np.nan_to_num(p['Position'][2].pixels); z = np.clip(np.where(p['Combined'][0].pixels[..., 3] > .5, z, 1.5), 0, 1.5) / 1.5; save(np.hstack([np.clip(c, 0, 1) ** (1 / 2.2), np.dstack([z] * 3)]), 'stuff.webp', quality=86)
    # the still picture: every lamp on, an hour after sunset
    x = base[..., :3].copy(); x += cv2.resize(street[..., :3], (W, H), interpolation=cv2.INTER_CUBIC).clip(0) * np.array([.030, .046, .145], np.float32); warm = np.zeros_like(x)
    for n in cr:
        a, b, w, h = (round((cr[n][0] - FRAME[0]) * ppu), round((cr[n][1] - FRAME[1]) * ppu), *at[n][2:]); f = cv2.resize(far[n], (W, H), interpolation=cv2.INTER_CUBIC).clip(0); yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / (16 * ppu); e = np.clip(e, 0, 1); e = (e * e * (3 - 2 * e))[..., None]; f[b:b + h, a:a + w] = f[b:b + h, a:a + w] * (1 - e) + lamps[n][..., :3] * e; warm += f
    al = base[..., 3:]; r = film((x + warm) / np.maximum(al, 1e-3), .42); s = np.dstack([r, al]); k = 1040; p = Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype(np.uint8)).resize((k, round(k * H / W)), Image.LANCZOS); p.save(os.path.join(img, 'still.webp'), quality=82, method=6); print('still.webp', p.size, round(os.path.getsize(os.path.join(img, 'still.webp')) / 1024), 'KB')
