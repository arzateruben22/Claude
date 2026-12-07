# Pair sheets for the cars and cabins at night: each row a frame on the build before (left) and after (right), the
# same camera, each captioned with its build and that frame's draw calls and triangles (shoot.mjs's frames-<tag>.json).
#   python3 pairs.py <spec.json>
# spec: {"out": "<jpg>", "title": "...", "width": 1600, "rows": [{"label": "...", "frames": [[png, frames.json, key,
#        caption], ...], "crop": [x0, y0, x1, y1] (optional, in the frame's pixels)}]}
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
spec = json.load(open(sys.argv[1]))
W = spec.get('width', 1600)
stats_cache = {}
def stats(path, key):
    if path not in stats_cache: stats_cache[path] = json.load(open(path))
    s = stats_cache[path].get(key, {})
    return f"{s.get('calls', '?'):,} calls, {s.get('tris', '?'):,} triangles" if 'calls' in s else '(no stats)'
blocks = []
for row in spec['rows']:
    ims = []
    for png, js, key, cap in row['frames']:
        im = Image.open(png).convert('RGB')
        if row.get('crop'): im = im.crop(tuple(row['crop']))
        ims.append((im, f'{cap}: {stats(js, key)}'))
    n = len(ims); tw = W // n; th = int(ims[0][0].height * tw / ims[0][0].width)
    b = Image.new('RGB', (W, 30 + th + 26), (18, 20, 24)); d = ImageDraw.Draw(b)
    d.text((8, 4), row['label'], font=FB, fill=(255, 255, 255))
    for i, (im, cap) in enumerate(ims):
        b.paste(im.resize((tw - 4, th)), (i * tw + 2, 30))
        d.text((i * tw + 6, 30 + th + 4), cap, font=F, fill=(230, 210, 120))
    blocks.append(b)
H = sum(b.height for b in blocks) + 40
s = Image.new('RGB', (W, H), (18, 20, 24)); d = ImageDraw.Draw(s)
d.text((8, 8), spec['title'], font=FB, fill=(255, 255, 255))
y = 40
for b in blocks: s.paste(b, (0, y)); y += b.height
s.save(spec['out'], quality=spec.get('quality', 74))
print(spec['out'], s.size, os.path.getsize(spec['out']))
