import sys
from PIL import Image, ImageDraw
# crop.py out.png scale x0 y0 x1 y1 a.png b.png ...
out, scale, x0, y0, x1, y1 = sys.argv[1], float(sys.argv[2]), *map(int, sys.argv[3:7])
ims = [Image.open(f).convert('RGB').crop((x0, y0, x1, y1)) for f in sys.argv[7:]]
w, h = int((x1-x0)*scale), int((y1-y0)*scale)
cols = len(ims) if w*len(ims) < 2400 else 2
rows = (len(ims)+cols-1)//cols
S = Image.new('RGB', (cols*w+(cols-1)*8, rows*h+(rows-1)*8), (255,0,255))
for i, im in enumerate(ims): S.paste(im.resize((w, h), Image.NEAREST if scale >= 2 else Image.LANCZOS), ((i%cols)*(w+8), (i//cols)*(h+8)))
S.save(out)
