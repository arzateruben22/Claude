import json, os, sys, glob, math
from collections import Counter
from PIL import Image, ImageDraw, ImageFont

D = '/tmp/claude-0/s/578810119474/scratchpad/menu-audit'
RAW = os.path.join(D, 'raw')
meta = json.load(open(os.path.join(D, 'meta.json')))

def lum(c):
    def f(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
def cr(a, b):
    l1, l2 = lum(a), lum(b)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

rows = []
for m in meta['meta']:
    for name in m['names']:
        js = json.load(open(os.path.join(RAW, name + '.json')))
        png = os.path.join(RAW, name + '.png')
        im = Image.open(png).convert('RGB')
        sc = im.width / js['W']
        low = []; lowImg = 0
        for t in js['texts']:
            if t['clipT']:
                continue
            worst = None
            for (x, y, w, h) in t['rects']:
                box = (max(0, int(x * sc)), max(0, int(y * sc)), min(im.width, int((x + w) * sc)), min(im.height, int((y + h) * sc)))
                if box[2] - box[0] < 2 or box[3] - box[1] < 2:
                    continue
                px = list(im.crop(box).getdata())
                q = Counter((p[0] // 16, p[1] // 16, p[2] // 16) for p in px)
                k = q.most_common(1)[0][0]
                sel = [p for p in px if (p[0] // 16, p[1] // 16, p[2] // 16) == k]
                bg = [sum(p[i] for p in sel) / len(sel) for i in range(3)]
                a = t['col'][3]
                fg = [t['col'][i] * a + bg[i] * (1 - a) for i in range(3)]
                c = cr(fg, bg)
                worst = c if worst is None else min(worst, c)
            if worst is None:
                continue
            # the WCAG large-text bar: 24 px, or 18.66 px bold
            large = t['fs'] >= 24 or (t['fs'] >= 18.66 and int(t['fw']) >= 700)
            bar = 3.0 if large else 4.5
            if worst < bar:
                overimg = t['img'] or not t['opaque']
                low.append((round(worst, 2), t['s'][:22], t['fs'], overimg))
        low.sort()
        js['low'] = low
        js['nLow'] = len(low)
        js['nLowImg'] = sum(1 for l in low if l[3])
        js['name'] = name; js['id'] = m['id']; js['n'] = m['n']; js['taps'] = m['taps']; js['route'] = m['route']
        del js['texts']; del js['ctls']
        rows.append(js)
        # the deliverable JPEG
        im.save(os.path.join(D, name + '.jpg'), quality=70)

json.dump(rows, open(os.path.join(D, 'measurements.json'), 'w'), indent=1)

# contact sheets: 8 per sheet, portrait and landscape separately
def sheet(names, out, cols, cell):
    cw, ch = cell
    rows_ = math.ceil(len(names) / cols)
    S = Image.new('RGB', (cols * cw, rows_ * (ch + 28)), (24, 24, 24))
    dr = ImageDraw.Draw(S)
    try:
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
    except Exception:
        f = ImageFont.load_default()
    for i, n in enumerate(names):
        im = Image.open(os.path.join(D, n + '.jpg'))
        im.thumbnail((cw - 8, ch - 4))
        x, y = (i % cols) * cw, (i // cols) * (ch + 28)
        S.paste(im, (x + 4, y + 26))
        dr.text((x + 6, y + 4), n, fill=(240, 240, 240), font=f)
    S.save(out, quality=72)

por = [r['name'] for r in rows if r['W'] < r['H']]
lan = [r['name'] for r in rows if r['W'] > r['H']]
outs = []
for i in range(0, len(por), 8):
    o = os.path.join(D, f'sheet-portrait-{i // 8 + 1:02d}.jpg'); sheet(por[i:i + 8], o, 4, (400, 860)); outs.append(o)
for i in range(0, len(lan), 8):
    o = os.path.join(D, f'sheet-landscape-{i // 8 + 1:02d}.jpg'); sheet(lan[i:i + 8], o, 2, (860, 410)); outs.append(o)
print('\n'.join(outs))

# table
print()
print('| # | screen | WxH | taps | min px | <12 | <14 | low contrast (over scene/img) | sizes/weights/colours | words | blocks | controls | <44 | overlaps | offside | unsafe zone | h-scroll | scroll length | back |')
for r in rows:
    ms = r['mainScroll']
    sl = f"{ms['sh'] / ms['ch']:.1f}x" if ms else '1x'
    print(f"| {r['n']} | {r['id']} | {r['W']}x{r['H']} | {r['taps']} | {r['minSize']} | {r['under12']} | {r['under14']} | {r['nLow']} ({r['nLowImg']}) | {len(r['sizes'])}/{len(r['weights'])}/{r['nColors']} | {r['words']} | {r['blocks']} | {r['nCtl']} | {len(r['small'])} | {r['nOverlap']} | {r['nOffside']} | {r['nNotch']} | {'Y' if r['hscroll'] else 'n'}{'+' + str(r['hScrollers']) if r['hScrollers'] else ''} | {sl} | {('; '.join(r['backs']))[:60]} |")
