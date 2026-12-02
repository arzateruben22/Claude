# the car's pixels (frame minus the empty stage): HSV value (max channel) median and mean, and saturation mean
import sys
import numpy as np
from PIL import Image
d = sys.argv[1]; cars = sys.argv[2:] or ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta']
base = np.asarray(Image.open(f'{d}/nocar.png').convert('RGB')).astype(float)
for c in cars:
    try: im = np.asarray(Image.open(f'{d}/hero-{c}.png').convert('RGB')).astype(float)
    except FileNotFoundError: continue
    m = np.abs(im - base).max(axis=2) > 12
    V = im.max(axis=2)[m]; mn = im.min(axis=2)[m]; S = np.where(V > 0, (V - mn) / np.maximum(V, 1), 0)
    print(f'{c:18s} value median {np.median(V):5.1f} mean {V.mean():5.1f}  under 40 {100 * (V < 40).mean():4.1f}%  sat {S.mean():.2f}')
