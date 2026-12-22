#!/usr/bin/env python3
"""Kate's face decal: her eyebrows from jet black to a soft warm brown (owner, 2026-12-22), nothing else touched.
  python3 tools/kate-decal.py <the decal with black brows> <out.webp> [brown as hex]
The black-browed one: git show b42c731ba:top-speed-ultra/src/onfoot/blocky/decals/kate-morgan.webp
A brow is a dark shape, found by flood fill, whose middle is above the eyes; its own edge pixels go with it. Lashes, eyes, nose,
mouth and freckles keep their pixels. Saved lossless, so the rest of the face is exactly as it was."""
import sys
from collections import deque
import numpy as np
from PIL import Image

src, dst = sys.argv[1:3]
brown = tuple(int((sys.argv[3] if len(sys.argv) > 3 else '7a4a28')[i:i + 2], 16) for i in (0, 2, 4))
a = np.asarray(Image.open(src).convert('RGBA')).astype(int).copy()
H, W = a.shape[:2]
ink = (a[..., 3] > 8) & (a[..., :3].max(2) < 120)
seen = np.zeros((H, W), bool)
brows = np.zeros((H, W), bool)
for y in range(H):
    for x in range(W):
        if not ink[y, x] or seen[y, x]:
            continue
        q, px = deque([(y, x)]), []
        seen[y, x] = True
        while q:
            i, j = q.popleft()
            px.append((i, j))
            for u, v in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if 0 <= u < H and 0 <= v < W and ink[u, v] and not seen[u, v]:
                    seen[u, v] = True
                    q.append((u, v))
        p = np.array(px)
        if len(px) > 60:
            print('shape', len(px), 'rows', p[:, 0].min() / H, p[:, 0].max() / H, 'columns', p[:, 1].min() / W, p[:, 1].max() / W, 'brow' if p[:, 0].mean() < 0.2 * H else '')
        if len(px) > 60 and p[:, 0].mean() < 0.2 * H:
            brows[p[:, 0], p[:, 1]] = True
assert brows.sum() > 1000, 'no brows found'
# the drawing's own faint variation is kept, on brown
tone = a[brows][:, :3].mean(1, keepdims=True)
a[brows, :3] = np.clip(np.array(brown) + (tone - np.median(tone)) * 0.6, 0, 255).round().astype(int)
Image.fromarray(a.astype(np.uint8), 'RGBA').save(dst, 'WEBP', lossless=True, exact=True, method=6)
