# Save a before/after pair as JPEGs in this folder: before-<name>.jpg and after-<name>.jpg, the same crop of each frame.
#   python3 control/gfx/cars-pass2/pair.py <name> <before.png> <after.png> [--crop=x0,y0,x1,y1] [--scale=1]
import sys, os
from PIL import Image

args = sys.argv[1:]
opts = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in args if a.startswith('--')}
name, before, after = [a for a in args if not a.startswith('--')]
crop = tuple(int(v) for v in opts['crop'].split(',')) if 'crop' in opts else None
scale = float(opts.get('scale', 1))
here = os.path.dirname(os.path.abspath(__file__))
for tag, p in (('before', before), ('after', after)):
    im = Image.open(p).convert('RGB')
    if crop:
        im = im.crop(crop)
    if scale != 1:
        im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    out = os.path.join(here, f'{tag}-{name}.jpg')
    im.save(out, quality=88)
    print(out, im.size)
