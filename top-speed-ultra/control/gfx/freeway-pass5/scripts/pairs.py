# Freeway pass 5: pass 4's pairs.py, with a crop's optional "gain" (the crop brightened, for the night sky). Pass 4's note: each before/after pair as one labelled JPEG (the two frames side by side, each captioned with its
# build and that frame's draw calls and triangles; an optional crop of both, enlarged, under them), and every pair's
# counts in pairs-stats.json.
#   python3 pairs.py <frames dir (PNGs <tag>-<frame>.png and stats.json)> <out dir> <pairs.json>
# pairs.json: [{"change": "env-ground", "frame": "ultra-night", "before": "b0", "after": "b1",
#               "crop": [x0, y0, x1, y1] (optional, in the frame's pixels), "zoom": 2, "note": "..."}, ...]
import os, sys, json
from PIL import Image, ImageDraw, ImageFont

FR, OUT, SPEC = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)

def font(n):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

stats = {}
for f in os.listdir(FR):
    if f.startswith('stats') and f.endswith('.json'):
        for s in json.load(open(os.path.join(FR, f))): stats[(s['tag'], s['item'])] = s

def cap(tag, frame):
    s = stats.get((tag, frame))
    if not s: return f'{tag}: (no counts)'
    t = f"{tag}: {s['calls']:,} calls, {s['tris']:,} triangles"
    if 'aoCalls' in s: t += f" (AO pass {s['aoCalls']:,} / {s['aoTris']:,})"
    return t

rows = []
for p in json.load(open(SPEC)):
    ch, fr, b, a = p['change'], p['frame'], p['before'], p['after']
    ims = []
    for tag in (b, a):
        src = os.path.join(FR, f'{tag}-{fr}.png')
        if not os.path.exists(src): print('missing', src); break
        ims.append(Image.open(src).convert('RGB'))
    if len(ims) < 2: continue
    W, H = ims[0].size
    pad, top, capH = 10, 52, 34
    crop = p.get('crop'); z = p.get('zoom', 2)
    cw = ch_ = 0
    crops = []
    if crop:
        for im in ims:
            c = im.crop(tuple(crop)); c = c.resize((c.width * z, c.height * z), Image.NEAREST)
            # (pass 5) gain: the crop brightened that many times (a night sky's few levels), and said so on the sheet
            if p.get('gain'): c = c.point(lambda v, g=p['gain']: min(255, int(v * g)))
            crops.append(c)
        cw, ch_ = crops[0].size
        # fit the two crops side by side in the pair's width
        k = min(1.0, (2 * W + pad) / (2 * cw + pad))
        if k < 1: crops = [c.resize((int(c.width * k), int(c.height * k)), Image.NEAREST) for c in crops]; cw, ch_ = crops[0].size
    TW = 2 * W + 3 * pad
    TH = top + H + capH + (ch_ + pad + 6 if crops else 0) + pad
    o = Image.new('RGB', (TW, TH), (14, 14, 18)); d = ImageDraw.Draw(o)
    d.text((pad, 10), f"{ch} · {fr}" + (f" · {p['note']}" if p.get('note') else '') + (f" · crop x{p['gain']} brightness" if p.get('gain') else ''), fill=(240, 236, 226), font=font(26))
    for k, (im, tag, side) in enumerate(zip(ims, (b, a), ('before', 'after'))):
        x = pad + k * (W + pad)
        o.paste(im, (x, top))
        t, n = f'{side} {cap(tag, fr)}', 19
        while n > 11 and d.textlength(t, font=font(n)) > W - 4: n -= 1   # (a long caption smaller, to fit its frame)
        d.text((x + 2, top + H + 6), t, fill=(190, 190, 200), font=font(n))
    if crops:
        y = top + H + capH + 6
        for k, c in enumerate(crops): o.paste(c, (pad + k * (c.width + pad), y))
    name = f'pair-{ch}-{fr}.jpg'
    o.save(os.path.join(OUT, name), quality=84)
    rows.append({'change': ch, 'frame': fr, 'before': stats.get((b, fr)), 'after': stats.get((a, fr)), 'file': name})
    print(name, o.size)
prev = []
pf = os.path.join(OUT, 'pairs-stats.json')
if os.path.exists(pf): prev = [r for r in json.load(open(pf)) if not any(r['file'] == q['file'] for q in rows)]
json.dump(prev + rows, open(pf, 'w'), indent=1)
