"""Damson: how the page adds the lamps up. The same sums as in room.js, for pictures made here.
   python light.py <folder with the .exr files> <out.png> [house level] [table=level ...]     levels go from 0 to about 1.5"""
import sys, os, re
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import numpy as np
from PIL import Image
def read(f):
    import OpenEXR
    with OpenEXR.File(f) as e: c = e.channels(); return c['RGBA'].pixels.astype(np.float32) if 'RGBA' in c else np.stack([c[k].pixels for k in 'RGBA'], -1).astype(np.float32)
IN = np.array([[.842479062253094, .0784335999999992, .0792237451477643], [.0423282422610123, .878468636469772, .0791661274605434], [.0423756549057051, .0784336, .879142973793104]], np.float32)
OUT = np.array([[1.19687900512017, -.0980208811401368, -.0990297440797205], [-.0528968517574562, 1.15190312990417, -.0989611768448433], [-.0529716355144438, -.0980434501171241, 1.15107367264116]], np.float32)
def film(x, ev=0., power=1.18, sat=1.16):
    """AgX, the curve that keeps a lit lamp from turning into a white hole."""
    x = np.clip(np.log2(np.maximum((x * 2 ** ev) @ IN.T, 1e-10)), -12.47393, 4.026069); x = (x + 12.47393) / 16.5; x2 = x * x; x4 = x2 * x2
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232; l = (x @ np.array([.2126, .7152, .0722], np.float32))[..., None]; x = np.maximum(x, 0) ** power; l = np.maximum(l, 0) ** power
    return np.clip((l + sat * (x - l)) @ OUT.T, 0, 1)
SKY = {17.0: (.10, .17, .42), 17.5: (.035, .06, .20), 18.5: (.02, .02, .045)}   # the light through the windows on a winter evening
if __name__ == '__main__':
    d, out = sys.argv[1:3]; house = float(sys.argv[3]) if len(sys.argv) > 3 else 1.; lit = dict((int(a), float(b)) for a, b in (v.split('=') for v in sys.argv[4:])); h = read(d + '/house.exr'); x = h[..., :3] * house + read(d + '/street.exr')[..., :3] * np.array(SKY[17.5], np.float32); a = h[..., 3:]
    for n, k in lit.items(): x = x + read('%s/%d.exr' % (d, n))[..., :3] * k
    r = film(x / np.maximum(a, 1e-4)); page = np.array([0x6b, 0x1d, 0x2e], np.float32) / 255; Image.fromarray((np.clip(r * a + page * (1 - a), 0, 1) * 255 + .5).astype(np.uint8)).save(out); print(out, r.shape)
