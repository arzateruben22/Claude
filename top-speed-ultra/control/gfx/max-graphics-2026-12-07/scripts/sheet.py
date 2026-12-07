# The max-graphics pass: a contact sheet of frames (each scaled, captioned with its name and its draw calls and
# triangles), for looking over many frames at once.
#   python3 sheet.py <out.jpg> <scale> <cols> <stats dir or ''> <frame.png> ...
import os, sys, json, glob
from PIL import Image, ImageDraw, ImageFont
out, scale, cols, sd = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
files = sys.argv[5:]
stats = {}
if sd:
    for f in glob.glob(os.path.join(sd, 'stats-*.json')):
        for s in json.load(open(f)): stats[f"{s['tag']}-{s['item']}"] = s
def font(n):
    f = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
    return ImageFont.truetype(f, n) if os.path.exists(f) else ImageFont.load_default()
ims = []
for f in files:
    im = Image.open(f).convert('RGB'); im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS); ims.append(im)
W, H = max(i.width for i in ims), max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
o = Image.new('RGB', (cols * (W + 6) + 6, rows * (H + 30) + 6), (14, 14, 18)); d = ImageDraw.Draw(o)
for k, (im, f) in enumerate(zip(ims, files)):
    x, y = 6 + (k % cols) * (W + 6), 6 + (k // cols) * (H + 30)
    o.paste(im, (x, y))
    n = os.path.basename(f)[:-4]; s = stats.get(n)
    t = n + (f"  {s['calls']:,}c {s['tris'] / 1e6:.2f}Mt" if s else '')
    z = 15
    while z > 8 and d.textlength(t, font=font(z)) > W: z -= 1
    d.text((x, y + H + 4), t, fill=(220, 220, 228), font=font(z))
o.save(out, quality=82)
print(out, o.size)
