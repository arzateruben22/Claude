"""Cars round 2 (2026-12-16): stack images vertically under a title, saved as JPEG.
usage: python3 -I stack.py <out.jpg> <title> <img> [img ...]"""
import sys
from PIL import Image, ImageDraw
out, title, ims = sys.argv[1], sys.argv[2], [Image.open(p).convert('RGB') for p in sys.argv[3:]]
W = max(i.width for i in ims); H = 26 + sum(i.height + 6 for i in ims)
C = Image.new('RGB', (W, H), (16, 16, 18)); d = ImageDraw.Draw(C); d.text((6, 7), title, fill=(240, 240, 240))
y = 26
for i in ims: C.paste(i, (0, y)); y += i.height + 6
C.save(out, quality=88); print(out, C.size)
