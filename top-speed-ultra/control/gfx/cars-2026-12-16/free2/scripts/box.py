#!/usr/bin/env python3
"""Free cars round 2: pixel statistics of a box in one or more frames.
  box.py x0,y0,x1,y1 a.png [b.png ...]  -> mean RGB, luminance p5/p10/p50/p90/p95, levels of 8 holding 1 % or more,
  median HSV (h deg, s, v) per frame."""
import sys, colorsys
import numpy as np
from PIL import Image
x0, y0, x1, y1 = map(int, sys.argv[1].split(','))
for p in sys.argv[2:]:
    a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)[y0:y1, x0:x1].reshape(-1, 3)
    L = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    q = np.percentile(L, [5, 10, 50, 90, 95])
    h = np.histogram(L, bins=32, range=(0, 256))[0] / len(L)
    lv = int((h >= 0.01).sum())
    m = a.mean(0); med = np.median(a, 0)
    hh, ss, vv = colorsys.rgb_to_hsv(*(med / 255))
    print(f"{p.split('/')[-1]:58s} mean ({m[0]:.0f},{m[1]:.0f},{m[2]:.0f}) L p5 {q[0]:.1f} p10 {q[1]:.1f} p50 {q[2]:.1f} p90 {q[3]:.1f} p95 {q[4]:.1f} bins32>=1% {lv} medHSV ({hh*360:.0f},{ss:.2f},{vv:.2f})")
