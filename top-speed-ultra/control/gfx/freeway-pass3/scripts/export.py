# Freeway pass 3: the pairs as JPEGs (full size, quality 85) and the crops the sheet shows.
#   python3 export.py <frames dir (PNGs named <build>-<frame>.png)> <out dir>
# A pair: before-<change>-<frame>.jpg and after-<change>-<frame>.jpg, from the builds named below.
import os, sys
from PIL import Image

FR, OUT = sys.argv[1], sys.argv[2]
# change: [(frame, before build, after build), ...]
PAIRS = {
    'range': [('ultra-day', 'b0', 'b4'), ('ultra-sunset', 'b0', 'b4'), ('ultra-night', 'b0', 'b4')],
    'single-pass': [('night-traffic', 'b0', 'b1')],
    'flare': [('night-traffic', 'b1', 'b2'), ('night-signs', 'b1', 'b2')],
    'road-night': [('night-traffic', 'b2', 'b5'), ('night-signs', 'b2', 'b5')],
    'houses': [('ultra-signs-night', 'b4', 'b6')],
    'weather': [('rain', 'b5', 'b7'), ('fog', 'b5', 'b7'), ('rain-sideways', 'b5', 'b7'), ('night-rain', 'b5', 'b7')],
    'shrub': [('ramp-sideways', 'b5', 'b8'), ('ultra-signs-night', 'b6', 'b8')],
}
# crops for the sheet (x0, y0, x1, y1 in the frame's pixels), scaled up 2x
CROPS = {
    ('flare', 'night-traffic'): (0, 580, 520, 700),
    ('road-night', 'night-traffic'): (0, 700, 780, 900),
    ('houses', 'ultra-signs-night'): (1100, 260, 1688, 440),
    ('shrub', 'ramp-sideways'): (1100, 260, 1500, 420),
    ('shrub', 'ultra-signs-night'): (1300, 340, 1500, 420),
    ('range', 'ultra-night'): (0, 600, 780, 1000),
}
os.makedirs(OUT, exist_ok=True)
for change, frames in PAIRS.items():
    for frame, b, a in frames:
        for side, build in (('before', b), ('after', a)):
            src = os.path.join(FR, f'{build}-{frame}.png')
            if not os.path.exists(src): print('missing', src); continue
            im = Image.open(src).convert('RGB')
            im.save(os.path.join(OUT, f'{side}-{change}-{frame}.jpg'), quality=85)
            box = CROPS.get((change, frame))
            if box:
                c = im.crop(box); c = c.resize((c.width * 2, c.height * 2), Image.NEAREST)
                c.save(os.path.join(FR, f'crop-{side}-{change}-{frame}.png'))
print('done')
