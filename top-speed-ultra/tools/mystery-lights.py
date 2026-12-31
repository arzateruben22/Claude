# The OC Halo and the OC Vespera as mystery cars: only their headlights, lit, in the dark (src/ui/menu/art/mystery-*.webp, src/ui/MysteryCar.tsx).
#   python3 tools/mystery-lights.py lights.jpg src/ui/menu/art/mystery-halo.webp
# lights.jpg: the car from the front on the showroom stage with its headlights drawn flat white and everything else flat blue.
# (owner, 2026-12-29: "just show Their headlights out only, like the light is only thing showing and not the silhouette of the car")
import sys
import numpy as np
from PIL import Image, ImageFilter
W, H = 960, 540
src = Image.open(sys.argv[1]).convert('RGB').getchannel('R'); g = np.asarray(src); ys, xs = np.where(g > 120)
cx, cy, bw = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, xs.max() - xs.min(); w = bw / 0.60; h = w * H / W
im = src.crop((int(cx - w / 2), int(cy - h * 0.47), int(cx + w / 2), int(cy + h * 0.53))).resize((W, H), Image.LANCZOS)
f = lambda i: np.asarray(i).astype(float) / 255
im = im.point(lambda v: max(0, (v - 90) * 255 // 165)); L = f(im); b = lambda r: f(im.filter(ImageFilter.GaussianBlur(r)))
wide = f(im.resize((W // 8, H), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.BICUBIC))
floor = np.zeros((H, W)); line = int(H * 0.76)
rows = np.clip(line - (np.arange(line, H) - line) * 1.7, 0, H - 1).astype(int); floor[line:] = f(im.filter(ImageFilter.GaussianBlur(9)))[rows] * np.linspace(0.55, 0.05, H - line)[:, None]
ice, blue = np.array([0.80, 0.93, 1.0]), np.array([0.25, 0.55, 1.0])
out = np.zeros((H, W, 3)) + np.array([0.008, 0.009, 0.018])
out += L[..., None] * 1.3 + (b(5) * 0.9)[..., None] * ice + (b(18) * 0.85 + b(55) * 0.75 + b(120) * 0.6)[..., None] * blue + (wide * 0.25)[..., None] * ice + floor[..., None] * blue
Image.fromarray((np.clip(1 - np.exp(-out * 1.7), 0, 1) * 255).astype('uint8')).save(sys.argv[2], quality=86, method=6)
