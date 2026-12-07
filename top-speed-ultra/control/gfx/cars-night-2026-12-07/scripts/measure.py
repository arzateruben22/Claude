# Measures for the cars and cabins at night: each frame on the start build against the same camera on the final build.
#   python3 measure.py <beforeDir> <beforeTag> <afterDir> <afterTag> [--cabin=x0,y0,x1,y1] [--tail=x0,y0,x1,y1]
# For every frame name in both: the whole frame's difference (mean |d| over RGB, pixels off by over 30); for the seat
# frames, the cabin box (default: below the windscreen, above the controls): mean luminance and the share of near-black
# pixels (luminance under 6, sRGB) before and after; for the Rovente's chase frames, the lower tail box: mean R,G,B.
import json, os, sys
import numpy as np
from PIL import Image

a = [x for x in sys.argv[1:] if not x.startswith('--')]
opt = dict(x[2:].split('=', 1) for x in sys.argv[1:] if x.startswith('--'))
bdir, btag, adir, atag = a
def box(key, d):
    return tuple(int(v) for v in opt.get(key, d).split(','))
out = {}
for f in sorted(os.listdir(bdir)):
    if not f.endswith(f'-{btag}.png'): continue
    n = f[: -len(f'-{btag}.png')]
    g = os.path.join(adir, f'{n}-{atag}.png')
    if not os.path.exists(g): continue
    A = np.asarray(Image.open(os.path.join(bdir, f)).convert('RGB')).astype(float)
    B = np.asarray(Image.open(g).convert('RGB')).astype(float)
    if A.shape != B.shape: continue
    d = np.abs(A - B).mean(axis=2)
    r = {'diff': round(float(d.mean()), 2), 'over30': int((d > 30).sum())}
    H, W = A.shape[:2]
    if '-seat-' in n:
        x0, y0, x1, y1 = box('cabin', f'0,{int(H * 0.45)},{W},{int(H * 0.86)}') if H > W else box('cabinL', f'{int(W * 0.12)},{int(H * 0.5)},{int(W * 0.88)},{H}')
        for k, M in (('before', A), ('after', B)):
            L = (M[y0:y1, x0:x1] * [0.2126, 0.7152, 0.0722]).sum(axis=2)
            r[k] = {'cabinMean': round(float(L.mean()), 1), 'black': round(float((L < 6).mean()), 3)}
    if n.startswith('rossini-scarlatta-chase-'):
        x0, y0, x1, y1 = box('tail', '310,1020,470,1042') if H > W else box('tailL', '760,330,930,360')
        r['tail'] = [list(np.round(M[y0:y1, x0:x1].mean(axis=(0, 1)), 1)) for M in (A, B)]
    out[n] = r
print(json.dumps(out, indent=1))
