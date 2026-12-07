# The pass's labelled compare sheet: rows of tiles, each fitted into a fixed box, a label over each, a title per row.
#   python3 compare.py <out.jpg> <spec.json>
# spec: {"tile": [w, h], "rows": [{"title": "...", "tiles": [{"label": "...", "path": "...", "crop": [x0, y0, x1, y1]?}]}]}
import sys, json
from PIL import Image, ImageDraw, ImageFont

out, spec = sys.argv[1], json.load(open(sys.argv[2]))
TW, TH = spec['tile']
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
    tfont = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 21)
except OSError:
    font = tfont = ImageFont.load_default()
cols = max(len(r['tiles']) for r in spec['rows'])
LH, RT, G = 24, 32, 8
W = G + cols * (TW + G)
H = sum(RT + LH + TH + G for _ in spec['rows']) + G
sheet = Image.new('RGB', (W, H), (14, 14, 16))
d = ImageDraw.Draw(sheet)
y = G
for r in spec['rows']:
    d.text((G, y + 4), r['title'], fill=(240, 240, 240), font=tfont)
    y += RT
    for i, t in enumerate(r['tiles']):
        im = Image.open(t['path']).convert('RGB')
        if t.get('crop'):
            im = im.crop(tuple(t['crop']))
        s = min(TW / im.width, TH / im.height)
        im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
        x = G + i * (TW + G)
        d.text((x + 2, y + 2), t['label'], fill=(225, 225, 225), font=font)
        sheet.paste(im, (x + (TW - im.width) // 2, y + LH + (TH - im.height) // 2))
    y += LH + TH + G
sheet.save(out, quality=86)
print(out, sheet.size)
