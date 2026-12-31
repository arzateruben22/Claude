# Luna as a mystery driver: her wavy hair and the flowers in it, and nothing else, in the dark (src/ui/assets/cast/mystery-luna.webp).
#   python3 tools/mystery-luna.py luna.png
# luna.png: her Driver page stage at 1600 x 2000 on no background, turned 0.42 (window.__castStage.hold); the numbers below are its pixels.
# (owner, 2026-12-29: "Do that for Luna as well too and just show the hair with flowers on the hair and that's it had that wavy texture")
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
X, Y, W, H = 356, 46, 720, 900
src = Image.open(sys.argv[1]).convert('RGBA').crop((X, Y, X + W, Y + H)); q = np.asarray(src).astype(float) / 255; p, al = q[..., :3], q[..., 3]
at = lambda pts: [(x - X, y - Y) for x, y in pts]
f = lambda i: np.asarray(i).astype(float) / 255
lum, sat = p.max(2), p.max(2) - p.min(2)
dark = Image.fromarray((((lum < 0.5) & (sat < 0.13) & (al > 0.6)) * 255).astype('uint8'))
face = Image.new('L', (W, H), 0); ImageDraw.Draw(face).polygon(at([(835, 200), (890, 225), (905, 300), (890, 440), (800, 480), (735, 440), (706, 380), (712, 318), (735, 262), (790, 205)]), fill=255)
dark.paste(0, mask=face)
for seed in at([(700, 190), (790, 690), (975, 660), (590, 700)]):            # the crown and the locks: what is joined to them is hair
    if dark.getpixel(seed) == 255: ImageDraw.floodfill(dark, seed, 128)
hair = Image.fromarray(((np.asarray(dark) == 128) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
fl = Image.new('L', (W, H), 0); d = ImageDraw.Draw(fl)
for (x, y), r in zip(at([(633, 281), (700, 485), (787, 571), (939, 542)]), (29, 26, 24, 24)): d.ellipse((x - r, y - r, x + r, y + r), fill=255)
yy, xx = np.mgrid[0:H, 0:W]; mid = np.zeros((H, W), bool)
for x, y in at([(633, 281), (700, 485), (787, 571), (939, 542)]): mid |= (xx - x) ** 2 + (yy - y) ** 2 < 100
petal = f(fl) * ((sat < 0.26) | mid) * np.clip((lum - 0.42) / 0.12, 0, 1); near = f(fl) * np.clip((0.42 - lum) / 0.12, 0, 1) * (sat < 0.13)
h = np.clip(np.maximum(f(hair.filter(ImageFilter.GaussianBlur(0.8))), near), 0, 1) * (1 - petal); a = np.clip(h + petal, 0, 1)[..., None]
whole = Image.fromarray((np.clip(h + petal, 0, 1) * 255).astype('uint8'))
p = np.where(((sat > 0.13) & (petal < 0.05))[..., None], 0.05, p)            # (her parting and the skin at the edges: dark)
waves = np.clip(p - 0.02, 0, 1) ** 0.78 * np.array([1.5, 1.35, 1.75]) + np.array([0.012, 0.006, 0.02])
rim = np.clip(f(whole) - f(whole.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(2))), 0, 1)[..., None] * np.array([0.42, 0.24, 0.55])
glow = (f(whole.filter(ImageFilter.GaussianBlur(26))) * 0.6 + f(whole.filter(ImageFilter.GaussianBlur(70))) * 0.6)[..., None] * np.array([0.20, 0.09, 0.28])
hole = 1 - f(face.filter(ImageFilter.GaussianBlur(22)))[..., None] * 0.9
col = (waves + rim) * (1 - petal[..., None]) + p * petal[..., None]
out = (np.array([0.012, 0.012, 0.028]) + glow * hole) * (1 - a) + col * a
Image.fromarray((np.clip(out, 0, 1) * 255).astype('uint8')).resize((480, 600), Image.LANCZOS).save('src/ui/assets/cast/mystery-luna.webp', quality=88, method=6)
