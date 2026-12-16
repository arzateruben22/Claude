# mean / p10 / p50 / p90 of each channel in a box; HSV saturation mean. usage: box.py img x0 y0 x1 y1 [label]
import sys, colorsys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); x0,y0,x1,y1 = map(int, sys.argv[2:6]); lab = sys.argv[6] if len(sys.argv) > 6 else ''
px = list(im.crop((x0,y0,x1,y1)).getdata()); n = len(px)
def q(vals, p): v = sorted(vals); return v[min(len(v)-1, int(p*len(v)))]
mean = [sum(p[i] for p in px)/n for i in range(3)]
lum = [0.2126*p[0]+0.7152*p[1]+0.0722*p[2] for p in px]
sat = [colorsys.rgb_to_hsv(*(c/255 for c in p))[1] for p in px]
hue = [colorsys.rgb_to_hsv(*(c/255 for c in p))[0]*360 for p in px]
print(f"{lab} box({x0},{y0},{x1},{y1}) n={n} mean RGB=({mean[0]:.0f},{mean[1]:.0f},{mean[2]:.0f}) lum p10/50/90={q(lum,.1):.0f}/{q(lum,.5):.0f}/{q(lum,.9):.0f} sat mean={sum(sat)/n:.2f} hue p50={q(hue,.5):.0f}")
