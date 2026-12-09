# Freeway pass 5: pass 4's diff.py as it was. Pass 4's note: how much two frames differ: the mean absolute difference over all pixels and channels (0-255), the
# share of pixels where any channel differs by more than 8 and by more than 24, and the largest difference; with
# --img, the difference x8 as an image.
#   python3 diff.py <a.png> <b.png> [--img out.png]
import sys
from PIL import Image, ImageChops

a, b = Image.open(sys.argv[1]).convert('RGB'), Image.open(sys.argv[2]).convert('RGB')
d = ImageChops.difference(a, b)
px = list(d.getdata()) if not hasattr(d, 'get_flattened_data') else list(d.get_flattened_data())
n = len(px)
mean = sum(sum(p) for p in px) / (3 * n)
m = [max(p) for p in px]
print(f'mean {mean:.3f}  >8 {100 * sum(1 for v in m if v > 8) / n:.3f}%  >24 {100 * sum(1 for v in m if v > 24) / n:.3f}%  max {max(m)}')
if '--img' in sys.argv:
    out = sys.argv[sys.argv.index('--img') + 1]
    d.point(lambda v: min(255, v * 8)).save(out)
