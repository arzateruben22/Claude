# How red a red car reads in a frame: over the paint's pixels in a box (hue within 30 degrees of red, saturation over
# 0.12, value over 0.12), the median hue, the mean saturation, and the share of "pink" pixels (saturation under 0.5
# with value over 0.45: a red that has gone pale, the clear coat's sky or the tone map's desaturation).
#   python3 control/gfx/cars-pass1/paint-stats.py --box=x0,y0,x1,y1 frame.png [frame.png ...]
import sys, colorsys, statistics as st
from PIL import Image

args = sys.argv[1:]
box = tuple(int(v) for v in next(a for a in args if a.startswith('--box=')).split('=')[1].split(','))
for f in [a for a in args if not a.startswith('--')]:
    im = Image.open(f).convert('RGB').crop(box)
    px = im.load()
    hs = []
    for y in range(im.height):
        for x in range(im.width):
            r, g, b = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if (h > 330 / 360 or h < 30 / 360) and s > 0.12 and v > 0.12 and r > g and r > b:
                hs.append((h, s, v))
    if not hs:
        print(f, 'no red pixels'); continue
    hue = st.median([(h * 360 + 180) % 360 - 180 for h, _, _ in hs])
    pink = sum(1 for _, s, v in hs if s < 0.5 and v > 0.45) / len(hs)
    print(f"{f.split('/')[-1]}: {len(hs)} red px, hue {hue:.1f}, mean S {st.mean(s for _, s, _ in hs):.3f}, mean V {st.mean(v for _, _, v in hs):.3f}, pink {pink * 100:.1f}%")
