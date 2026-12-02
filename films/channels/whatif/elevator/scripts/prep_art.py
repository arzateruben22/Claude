"""Prepare the owner's art for compositing (writes into the scratch build dir, never into art/).
  climber.png  -> climber_clean.png (alpha < 32 zeroed: removes a faint haze around the capsule)
  ref-robot.png (Mono, white background) -> mono_cut.png (RGBA: background flood-filled away from the borders)
Usage: python3 -I prep_art.py <film_dir> <scratch_dir>
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

film, scratch = Path(sys.argv[1]), Path(sys.argv[2])
scratch.mkdir(parents=True, exist_ok=True)

a = np.array(Image.open(film / "art/climber.png").convert("RGBA"))
al = a[..., 3]
al[al < 32] = 0
Image.fromarray(a).save(scratch / "climber_clean.png")
# the same car with an empty window (for the payoff, when Mono is outside): dark glass + a soft highlight
e = a.copy().astype(np.float32); yy, xx = np.mgrid[0:e.shape[0], 0:e.shape[1]]
cx, cy, r = 925.0, 438.0, 190.0; d = np.hypot(xx - cx, yy - cy)
inside = np.clip((r - d) / 3.0, 0, 1)
glass = np.stack([28 + 30 * (yy - cy + r) / (2 * r), 33 + 34 * (yy - cy + r) / (2 * r), 44 + 40 * (yy - cy + r) / (2 * r)], -1)
hl = np.clip(1 - np.abs(d - r * 0.78) / 14, 0, 1) * np.clip(((xx - cx) - (yy - cy)) / r, 0, 1) * 120
glass = np.clip(glass + hl[..., None], 0, 255)
e[..., :3] = e[..., :3] * (1 - inside[..., None]) + glass * inside[..., None]
Image.fromarray(e.astype(np.uint8)).save(scratch / "climber_empty.png")

# Mono: flood fill the near-white background from the image border (4-connected), soft edge.
im = np.array(Image.open(film / "../longform/earth-spin/art/character/ref-robot.png").convert("RGB")).astype(np.int16)
H, W, _ = im.shape
near = (im.min(axis=2) >= 251)
bg = np.zeros((H, W), bool)
q = deque()
for x in range(W):
    for y in (0, H - 1):
        if near[y, x] and not bg[y, x]:
            bg[y, x] = True; q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if near[y, x] and not bg[y, x]:
            bg[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        yy, xx = y + dy, x + dx
        if 0 <= yy < H and 0 <= xx < W and near[yy, xx] and not bg[yy, xx]:
            bg[yy, xx] = True; q.append((yy, xx))
# the ground shadow under the boots is light grey: drop light pixels at the soles' height and everything below them
dark = im.max(axis=2) < 70
ys_d = np.nonzero(dark.any(axis=1))[0]
sole_bot = ys_d.max(); sole_top = sole_bot - 22
bg[sole_bot + 2:, :] = True
band = bg[sole_top:sole_bot + 2]
band |= (im[sole_top:sole_bot + 2].min(axis=2) > 200)
sole_cols = dark[sole_bot - 30:sole_bot + 1].any(axis=0)
bg[sole_bot - 40:, ~sole_cols] = True
mask = Image.fromarray(((~bg) * 255).astype(np.uint8))
mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
m = np.array(mask)
rgba = np.dstack([im.astype(np.uint8), m])
ys, xs = np.nonzero(m > 20)
crop = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
Image.fromarray(crop).save(scratch / "mono_cut.png")
print("climber", a.shape, "mono", crop.shape)
