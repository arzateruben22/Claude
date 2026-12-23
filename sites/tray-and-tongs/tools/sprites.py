"""Four of a kind side by side, for the page. sprites.py <px> <quality>
   A piece keeps the shadow it was rendered with, but only close to itself: it has to be gone before its picture ends."""
import sys, os
import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
px, q = int(sys.argv[1]), int(sys.argv[2]); OUT = '../img/pan/'; os.makedirs(OUT, exist_ok=True)
names = sys.argv[3:] or ['concha-vainilla','concha-chocolate','concha-fresa','oreja','cuernito','puerquito','ojo-de-buey','bolillo','telera','empanada-calabaza','polvoron','mantecada','bolillo-jalapeno','tres-leches-slice','flan-slice','cafe-de-olla','champurrado']
ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
def one(n):
    S = np.zeros((480, 480 * 4, 4), np.float32); box = None; y, x = np.mgrid[0:480, 0:480]; edge = np.minimum(np.minimum(x, 479 - x), np.minimum(y, 479 - y)).astype(np.float32)
    for v in range(4):
        a = np.asarray(Image.open(f'full/{n}-{v}.png').convert('RGBA')).astype(np.float32).copy(); solid = a[..., 3] > 250
        far = cv2.distanceTransform((~solid).astype(np.uint8), cv2.DIST_L2, 5)
        room = np.minimum(far + edge, 84)                                   # a shadow may run 84 px (2.3 cm) out, less where the picture ends sooner
        a[..., 3] = np.where(solid, a[..., 3], a[..., 3] * ease(1.12 - 1.12 * far / np.maximum(room, 1))); a[..., 3] *= ease(edge / 10)
        S[:, v * 480:(v + 1) * 480] = a
        ys, xs = np.where(solid); b = (xs.min(), ys.min(), xs.max(), ys.max()); box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    im = Image.fromarray(S.clip(0, 255).astype(np.uint8), 'RGBA').resize((px * 4, px), Image.LANCZOS); im.save(OUT + n + '.webp', quality=q, method=6, alpha_quality=80); k = os.path.getsize(OUT + n + '.webp')
    print(f'{n:20s} {k//1024:4d} KB  solid {[round(float(c) / 480, 3) for c in box]}'); return k
with ThreadPoolExecutor(3) as pool: print(sum(pool.map(one, names)) // 1024, 'KB')
