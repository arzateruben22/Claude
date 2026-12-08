# The clean-edges pass: before | after sheets. One sheet a frame and orientation, a row a look (Retro Low, Ultra),
# each frame captioned with its draw calls and triangles (stats-<tag>.json, written by shoot.mjs).
#   python3 pairs.py <frames dir> <out dir> <before tag> <after tag> <name> ...
# frames are <dir>/<build>-<look>-<landscape 0|1>-<name>.jpg
import os, sys, json
from PIL import Image, ImageDraw, ImageFont
d, out, A, B = sys.argv[1:5]
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font = ImageFont.truetype(F, 20) if os.path.exists(F) else ImageFont.load_default()
def stat(tag, name):
    f = os.path.join(d, 'stats-%s.json' % tag)
    if not os.path.exists(f): return ''
    for s in json.load(open(f)):
        if s['item'] == name: return '  %s draw calls, %s triangles' % (format(s['calls'], ','), format(s['tris'], ','))
    return ''
for name in sys.argv[5:]:
    for o in ('0', '1'):
        rows = []
        for look in ('retro', 'ultra'):
            fa, fb = [os.path.join(d, '%s-%s-%s-%s.jpg' % (t, look, o, name)) for t in (A, B)]
            if os.path.exists(fa) and os.path.exists(fb): rows.append((look, fa, fb))
        if not rows: continue
        ims = [(look, Image.open(fa).convert('RGB'), Image.open(fb).convert('RGB')) for look, fa, fb in rows]
        sc = 0.5 if o == '0' else 0.5
        W, H = int(ims[0][1].width * sc), int(ims[0][1].height * sc)
        sheet = Image.new('RGB', (W * 2 + 18, (H + 34) * len(ims) + 6), (14, 14, 18)); dr = ImageDraw.Draw(sheet)
        for r, (look, a, b) in enumerate(ims):
            y = 6 + r * (H + 34)
            for k, (im, tag, word) in enumerate(((a, A, 'before'), (b, B, 'after'))):
                x = 6 + k * (W + 6)
                sheet.paste(im.resize((W, H), Image.LANCZOS), (x, y))
                t = '%s, %s%s' % ('Retro Low' if look == 'retro' else 'Ultra', word, stat('%s-%s-%s' % (tag, look, o), name))
                z = 20
                f2 = font
                while z > 9 and dr.textlength(t, font=f2) > W: z -= 1; f2 = ImageFont.truetype(F, z)
                dr.text((x, y + H + 5), t, fill=(225, 225, 232), font=f2)
        p = os.path.join(out, 'pair-%s-%s.jpg' % (name, 'upright' if o == '0' else 'sideways'))
        sheet.save(p, quality=84); print(p, sheet.size)
