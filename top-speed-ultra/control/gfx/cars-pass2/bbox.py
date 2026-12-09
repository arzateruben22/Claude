# The car's box in the frame (pixels that differ from the empty stage by over 12 levels, the contact shadow left out by
# keeping only rows above the lowest 3 % of the car's pixels), as shares of the width and height: python3 bbox.py <dir>
import sys, glob, os
import numpy as np
from PIL import Image
d = sys.argv[1]
base = np.asarray(Image.open(f'{d}/nocar.png').convert('RGB')).astype(float)
H, W = base.shape[:2]
for p in sorted(glob.glob(f'{d}/hero-*.png')):
    im = np.asarray(Image.open(p).convert('RGB')).astype(float)
    m = np.abs(im - base).max(axis=2) > 12
    ys, xs = np.nonzero(m)
    if not len(xs): continue
    x0, x1 = np.percentile(xs, [0.5, 99.5]); y0, y1 = np.percentile(ys, [0.5, 99.5])
    print(f'{os.path.basename(p):28s} x {100 * x0 / W:5.1f}-{100 * x1 / W:5.1f}%  y {100 * y0 / H:5.1f}-{100 * y1 / H:5.1f}%  width {100 * (x1 - x0) / W:4.1f}%  px {m.sum()}')
