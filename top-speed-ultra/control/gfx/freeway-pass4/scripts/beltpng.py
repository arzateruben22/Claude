# raw belt -> preview PNG: sky blue, lit white, shade blue-grey; thresholds as the shader: thr = 1 - K*0.999
#   python3 beltpng.py <raw> <out.png> <K> [layered]
import sys
from PIL import Image
raw, out, K = sys.argv[1], sys.argv[2], float(sys.argv[3])
layered = len(sys.argv) > 4
W, H = 1024, 128
b = open(raw, 'rb').read()
im = Image.new('RGB', (W, H))
px = im.load()
thr = 1 - K * 0.999
ci = 0
if layered:
    ci = 2 if thr > 170 / 255 else 1 if thr > 110 / 255 else 0
for y in range(H):
    for x in range(W):
        i = (y * W + x) * 4
        a = b[i + 3] / 255
        if a >= thr and K >= 0.02:
            px[x, H - 1 - y] = (253, 252, 246) if b[i + ci] > 127 else (150, 170, 210)
        else:
            px[x, H - 1 - y] = (74, 142, 224)
im = im.resize((W * 2, H * 3), Image.NEAREST)
im.save(out)
