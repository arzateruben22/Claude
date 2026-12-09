"""The walk-cycle strips (tests/vv-legs.mjs writes the frames): for each quality and gait, the frames cropped round
your avatar, side by side, then the stop. Writes tests/out/vv-legs/<tag>-<quality>-<gait>.jpg.
  python3 tests/vv-legs-strips.py <tag>
"""
import json, sys, os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out', 'vv-legs')
tag = sys.argv[1] if len(sys.argv) > 1 else 'after'
log = json.load(open(os.path.join(OUT, f'{tag}.json')))
made = []
for key, run in log['runs'].items():
    tiles = []
    for f in run['files']:
        im = Image.open(os.path.join(OUT, f)).convert('RGB')
        w, h = im.size
        c = im.crop((int(w * 0.2), int(h * 0.42), int(w * 0.8), int(h * 0.92))).resize((234, 338), Image.LANCZOS)
        d = ImageDraw.Draw(c); lab = f.replace(f'{tag}-', '').replace('.png', ''); d.rectangle([0, 0, 7 * len(lab) + 8, 16], fill=(0, 0, 0)); d.text((4, 3), lab, fill=(255, 255, 255))
        tiles.append(c)
    cols = 7; rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 238, rows * 342 + 24), (20, 20, 20))
    ImageDraw.Draw(sheet).text((6, 6), f'{tag} {key}: third person, 390x844, a frame every 1/15 s, then stopped (last)', fill=(255, 255, 255))
    for k, t in enumerate(tiles): sheet.paste(t, ((k % cols) * 238, 24 + (k // cols) * 342))
    fn = f'{tag}-{key}.jpg'; sheet.save(os.path.join(OUT, fn), quality=85); made.append(fn)
print('\n'.join(made))
