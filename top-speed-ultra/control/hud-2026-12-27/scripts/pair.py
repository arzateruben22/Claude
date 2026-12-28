# pair.py out.jpg height file=label ... : pictures side by side at one height, a plain label over each, under 300 KB
import sys, os
from PIL import Image, ImageDraw, ImageFont
out, H = sys.argv[1], int(sys.argv[2]); items = [a.rsplit('=', 1) if '=' in a else (a, '') for a in sys.argv[3:]]
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 17)
rows, row = [], []
for f, l in items:
    if f == '//': rows.append(row); row = []; continue
    i = Image.open(f).convert('RGB'); row.append((i.resize((round(i.width * H / i.height), H), Image.LANCZOS), l))
rows.append(row)
G, T = 14, 34
W = max(sum(i.width + G for i, _ in r) + G for r in rows)
s = Image.new('RGB', (W, (H + T + G) * len(rows)), (14, 16, 22)); d = ImageDraw.Draw(s)
for n, r in enumerate(rows):
    x, y = G, n * (H + T + G) + T
    for i, l in r:
        s.paste(i, (x, y)); d.text((x + 2, y - 26), l, font=F, fill=(255, 255, 255)); x += i.width + G
q = 88
while True:
    s.save(out, quality=q, optimize=True, progressive=True)
    if os.path.getsize(out) < 295000 or q < 45: break
    q -= 4
print(out, s.size, q, os.path.getsize(out) // 1024, 'KB')
