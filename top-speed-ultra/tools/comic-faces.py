# The drivers' faces on Unstoppable Heat's comic page (owner, 2026-12-29: "Make their facial expressions like suspended, shocked, but calm
# still 🤨😳"): each character's own portrait (src/ui/assets/cast/) with one brow up, wide eyes and a small calm mouth painted on.
# Writes src/ui/assets/heat/faces/<id>.webp.   python3 tools/comic-faces.py      (needs numpy and Pillow)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = 4; INK = (24, 22, 22)
# l, r: the eyes' middles and half sizes; bl, br: each brow's outer x, inner x, y at rest; m: the mouth; wipe: what is painted out first
F = {
 'mateo-reyes': dict(l=(131,152,15,16), r=(190,154,15,16), bl=(109,147,131), br=(214,174,124), m=(160,191), lift=6, wipe=[(107,114,149,139),(172,117,216,141),(115,134,147,170),(172,137,207,173),(136,181,183,201)]),
 'danny-tran': dict(l=(131,143,15,15), r=(191,144,15,15), bl=(109,147,120), br=(215,175,111), m=(160,177), glasses=1, wipe=[(104,101,221,165),(138,167,182,184)]),
 'marcus-bell': dict(l=(129,146,17,17), r=(193,148,17,17), bl=(106,148,125), br=(222,172,117), m=(161,193), scar=1, wipe=[(104,104,151,133),(169,105,225,135),(109,128,149,163),(173,130,214,165),(137,187,185,201)]),
 'leila-farahani': dict(l=(129,146,17,17), r=(193,146,17,17), bl=(109,148,121), br=(214,170,112), m=(161,184), lash=1, wipe=[(109,107,150,127),(168,102,215,128),(104,125,148,165),(172,122,223,165),(136,174,187,193)]),
 'jas-cruz': dict(l=(129,146,17,16), r=(191,147,16,16), bl=(110,149,122), br=(208,172,113), m=(159,180), wipe=[(109,106,152,131),(170,108,209,133),(110,126,148,162),(173,128,209,165),(133,170,187,188)]),
 'kate-morgan': dict(l=(127,146,16,17), r=(194,146,17,17), bl=(106,147,120), br=(218,172,111), m=(161,184), brow=(146,84,46), lips=(214,94,124), lash=1, wipe=[(105,103,150,132),(168,99,220,132),(106,124,143,166),(174,121,218,166),(137,174,185,197)]),
 'chadaline': dict(l=(131,147,17,17), r=(192,147,17,17), bl=(108,150,126), br=(217,168,116), m=(161,181), lips=(196,44,40), lash=1, wipe=[(106,110,153,135),(165,106,219,135),(102,126,150,164),(171,124,226,164),(136,170,187,194)]),
 'chad': dict(l=(151,157,11,10), r=(192,157,13,11), bl=(136,163,149), br=(213,177,141), m=(170,204), chad=1, wipe=[(134,140,216,182),(146,198,186,209)], crop=(70,62,280,325)),
 'luna': dict(l=(143,144,9.5,8.5), r=(181,143,12,9.5), bl=(133,151,129), br=(199,167,122), m=(161,177), lips=(178,26,34), iris=(98,56,30), lash=1, wipe=[(133,120,153,152),(164,117,199,152),(143,165,181,186)], crop=(66,52,250,282)),
}
def fill(a, boxes):
    """the skin again under what is wiped: each patch grown in smoothly from the skin round it"""
    m = np.zeros(a.shape[:2], bool)
    for x0, y0, x1, y1 in boxes: m[y0:y1, x0:x1] = True
    o = a.copy(); o[m] = np.median(a[~m & (np.abs(np.indices(m.shape)[1] - 160) < 45) & (np.abs(np.indices(m.shape)[0] - 160) < 40)], 0)
    # (hair, a hat's brim and glasses at a patch's edge are not skin: they do not run into it)
    k = np.where(m | (a.mean(2) > 0.62 * o[m][0].mean()), 1.0, 0.0)[..., None]; r = lambda v: (np.roll(v, 1, 0), np.roll(v, -1, 0), np.roll(v, 1, 1), np.roll(v, -1, 1)); w = np.maximum(sum(r(k)), 1)
    for _ in range(2500): o[m] = (sum(r(o * k)) / w)[m]
    return o
def curve(d, p, w, c):
    """a stroke along a quadratic curve, `w` thick at its ends and middle"""
    a, b, e = (np.array(q, float) for q in p); n = 40; up, dn = [], []
    for i in range(n + 1):
        t = i / n; q = (1-t)**2 * a + 2*t*(1-t) * b + t*t * e; g = 2*(1-t) * (b-a) + 2*t * (e-b); g /= np.hypot(*g) + 1e-9; k = ((1-t)**2 * w[0] + 2*t*(1-t) * w[1] + t*t * w[2]) / 2
        up.append(tuple((q + np.array([-g[1], g[0]]) * k) * S)); dn.append(tuple((q - np.array([-g[1], g[0]]) * k) * S))
    d.polygon(up + dn[::-1], fill=c)
for name, f in F.items():
    src = Image.open(f'src/ui/assets/cast/{name}.webp').convert('RGB'); a = np.asarray(src, float); b = fill(a, f['wipe'])
    if f.get('chad'): b[150:184, 108:134] = a[140, 120]
    im = Image.fromarray(b.clip(0, 255).astype('uint8')).resize((320*S, 400*S), Image.LANCZOS)
    # a little colour in the cheeks
    red = Image.new('L', im.size, 0); r = ImageDraw.Draw(red); my = f['m'][1]
    for k, e in ((-1, f['l']), (1, f['r'])):
        x, y, w = e[0] + k*3, e[1] + e[3] + 8 + (6 if f.get('chad') else 0), 10 if e[2] > 14 else 7; r.ellipse([(x-w)*S, (y-w*.5)*S, (x+w)*S, (y+w*.5)*S], fill=120)
    im.paste((236, 84, 78), (0, 0), red.filter(ImageFilter.GaussianBlur(3*S))); d = ImageDraw.Draw(im)
    el = lambda x, y, w, h, c: d.ellipse([(x-w)*S, (y-h)*S, (x+w)*S, (y+h)*S], fill=c)
    for k, (x, y, w, h) in ((-1, f['l']), (1, f['r'])):                            # wide open: white all round a small iris, both looking at you
        h2 = h * (1.0 if k > 0 else 0.92); o = max(1.3, w * .11); el(x, y, w + o, h2 + o, INK); el(x, y, w, h2, (250, 250, 248)); i = w * .53
        el(x - k*w*.1, y, i, i, f.get('iris', INK)); el(x - k*w*.1, y, i*.62, i*.62, INK); el(x - k*w*.1 - i*.35, y - i*.4, i*.34, i*.34, (255, 255, 255))
        curve(d, [(x-w-o, y-h2*.35), (x, y-h2*1.72), (x+w+o, y-h2*.35)], (1, w*.24, 1), INK)
        if f.get('lash'):
            for q in (0, 1, 2): curve(d, [(x+k*w*.86, y-h2*(.62-q*.24)), (x+k*w*1.2, y-h2*(.72-q*.3)), (x+k*w*1.42, y-h2*(1.0-q*.36))], (w*.17, w*.12, .3), INK)
    c, t = f.get('brow', INK), f['r'][2] * .56; (o, i, y), up = f['bl'], f.get('lift', 9) * f['r'][2] / 17
    curve(d, [(o, y - 1), ((o+i)/2, y - 5*t/9), (i, y + 1)], (t*.7, t, t), c)                                      # one low and level
    o, i, y = f['br']; curve(d, [(i, y + 2 - up*.4), (i + (o-i)*.5, y - up*2.1), (o, y + 1)], (t, t*1.05, t*.5), c)      # the other right up
    x, y = f['m']; w = 9 if f['r'][2] > 14 else 6; L = f.get('lips')                                              # a small mouth, just open, a little to one side
    if L: el(x, y, w, w*.68, L); el(x, y + w*.03, w*.62, w*.3, (52, 14, 18))
    else: el(x + 1, y, w*.82, w*.46, INK); el(x + 1, y + w*.12, w*.5, w*.2, (120, 40, 40))
    if f.get('glasses'):
        for x0, x1, y0, y1 in ((110, 153, 124, 162), (169, 213, 125, 163)): d.rounded_rectangle([x0*S, y0*S, x1*S, y1*S], radius=8*S, outline=(104, 104, 108), width=int(1.9*S))
        for p in ((153, 139, 169, 139), (99, 139, 110, 139), (213, 140, 227, 141)): d.line([v*S for v in p], fill=(104, 104, 108), width=int(2.2*S))
    if f.get('scar'): curve(d, [(126, 93), (115, 106), (112, 134)], (4, 3, .6), (214, 160, 112))
    if f.get('chad'):                                                                # his glasses have slipped down his nose, his eyes over them
        g = np.zeros((400, 320), 'uint8'); q = a[153:182, 112:222].mean(2) < 74; g[153:182, 112:222][q] = 255; g[:156, 134:216] = np.where(np.indices((156, 82))[0] < 154, 0, g[:156, 134:216])
        M = Image.fromarray(g).resize(im.size, Image.LANCZOS); im.paste(src.resize(im.size, Image.LANCZOS), (0, 13*S), M)
    if f.get('crop'): im = im.crop([v*S for v in f['crop']])
    im.resize((400, round(400 * im.height / im.width)), Image.LANCZOS).save(f'src/ui/assets/heat/faces/{name}.webp', quality=84, method=6)
