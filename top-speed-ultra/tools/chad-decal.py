#!/usr/bin/env python3
"""Chad's face decal with black brows and a five o'clock shadow (owner, 2026-12-21: "black hair"; the brief's "Hair, second
take" in owner-refs/briefs/chad-fans-2026-12-21.md).

  python3 tools/chad-decal.py <the brown decal.webp> <out.webp>

  the brown one: git show a9b9c631c:top-speed-ultra/src/onfoot/blocky/decals/chad.webp

Only two things change, and only their colour: the two brows (brown to the hair's black #0D0E12) and the beard's dots (each
darker, finer and fainter: a dark middle two thirds of the dot's size, the ring round it the colour of his skin, #F3D7C1, so
it vanishes on him). The size, the framing, the transparency and every other pixel that shows stay exactly as they were:
the file is saved without loss."""
import sys
import numpy as np
from PIL import Image

HAIR, SKIN = np.array([0x0D, 0x0E, 0x12], float), np.array([0xF3, 0xD7, 0xC1], float)
FINE, FAINT = 0.68, 0.62      # a dot's new radius (share of the old), how much of the black shows in it


def parts(mask):
    """the mask's connected parts, as lists of (y, x)"""
    seen, out = np.zeros(mask.shape, bool), []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        todo, part = [(y0, x0)], []
        while todo:
            y, x = todo.pop()
            part.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    v, u = y + dy, x + dx
                    if 0 <= v < mask.shape[0] and 0 <= u < mask.shape[1] and mask[v, u] and not seen[v, u]:
                        seen[v, u] = True
                        todo.append((v, u))
        out.append(np.array(part))
    return out


def main(src, dst):
    im = Image.open(src).convert('RGBA')
    a = np.asarray(im).astype(float).copy()
    alpha = a[..., 3]
    brows, dots, rest = [], [], []
    for p in parts(alpha > 90):                               # (the solid middles: two dots' soft edges can touch)
        mean = a[p[:, 0], p[:, 1], :3].mean(0)
        brown = mean[0] - mean[2] >= 18 and mean[0] <= 130    # (not an eye, the nose or the mouth)
        (brows if brown and len(p) > 2000 else dots if brown and len(p) < 200 else rest).append(p)
    if len(brows) != 2 or len(dots) < 80:
        sys.exit(f'{src}: {len(brows)} brown brows and {len(dots)} brown dots found (want 2 and 80 or more): is it the brown decal?')
    # every pixel that shows belongs to the part whose solid middle is nearest (the soft edges with it)
    ys, xs = np.nonzero(alpha > 0)
    best, owner = np.full(len(ys), 1e9), np.full(len(ys), -1)
    for k, p in enumerate(brows + dots + rest):
        near = (ys >= p[:, 0].min() - 6) & (ys <= p[:, 0].max() + 6) & (xs >= p[:, 1].min() - 6) & (xs <= p[:, 1].max() + 6)
        i = np.nonzero(near)[0]
        d = np.min((ys[i][:, None] - p[:, 0]) ** 2 + (xs[i][:, None] - p[:, 1]) ** 2, axis=1) if len(i) else np.array([])
        m = d < best[i]
        best[i[m]], owner[i[m]] = d[m], k
    for k, p in enumerate(brows + dots):
        y, x = ys[owner == k], xs[owner == k]
        if k < 2:
            # a brow: its own slight shading kept, in black
            mean = a[p[:, 0], p[:, 1], :3].mean()
            a[y, x, :3] = HAIR * np.clip(a[y, x, :3].mean(1) / mean, 0.7, 1.3)[:, None]
        else:
            w = alpha[y, x]
            cy, cx, r = (y * w).sum() / w.sum(), (x * w).sum() / w.sum(), np.sqrt((w / 255).sum() / np.pi)
            f = np.clip(FINE * r + 0.5 - np.hypot(y - cy, x - cx), 0, 1)[:, None] * FAINT
            a[y, x, :3] = HAIR * f + SKIN * (1 - f)
    out = Image.fromarray(np.round(np.clip(a, 0, 255)).astype(np.uint8), 'RGBA')
    out.save(dst, 'WEBP', lossless=True, quality=100, method=6)
    print(f'{dst}: {len(brows)} brows, {len(dots)} dots, {out.size[0]} x {out.size[1]}')


main(*sys.argv[1:3])
