# lamp-red pixels in a box: R > 120 and R > G + 60 and R > B + 50 ; and the brightest red
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); x0,y0,x1,y1 = map(int, sys.argv[2:6]); lab = sys.argv[6] if len(sys.argv) > 6 else ''
px = list(im.crop((x0,y0,x1,y1)).get_flattened_data() if hasattr(im,'get_flattened_data') else im.crop((x0,y0,x1,y1)).getdata())
red = [p for p in px if p[0] > 120 and p[0] > p[1] + 60 and p[0] > p[2] + 50]
mx = max(px, key=lambda p: p[0] - (p[1]+p[2])/2)
print(f"{lab} box({x0},{y0},{x1},{y1}) lamp-red px={len(red)} ({100*len(red)/len(px):.2f}%) reddest={mx}")
