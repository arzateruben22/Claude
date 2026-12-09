"""(bar-people graphics pass 2) The eight characters, each beside its reference: the owner's sheet (the body sheet's front
view) and the character cut out of the cast page's row of eight (castshoot.mjs --view=eight --views=default, 1280 x
720, the bar's Low look), before and after, at LOD 1 and LOD 2.
  python3 refsheet.py <out dir> <before LOD 1 row> <after LOD 1 row> <before LOD 2 row> <after LOD 2 row>
Writes <out dir>/ref-<n>-<id>.png, one per character. The sheets are read from the repository's owner-refs."""
import os, sys
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
R = os.path.join(ROOT, 'owner-refs')
# the row's order is CROWD_CAST's: the six, then the pack's two
EIGHT = [('mateo-reyes', 'images/npc-refs/01-mateo-2026-11-15/body-sheet.jpg'), ('danny-tran', 'characters/02-danny-tran/body-sheet.webp'),
         ('marcus-bell', 'characters/03-marcus-bell/body-sheet.webp'), ('leila-farahani', 'characters/04-leila-farahani/body-sheet.webp'),
         ('jas-cruz', 'characters/05-jas-cruz/body-sheet.webp'), ('kate-morgan', 'characters/06-kate-morgan/body-sheet.webp'),
         ('chad', 'images/pack/chad/body-sheet.jpg'), ('chadaline', 'images/pack/chadaline/body-sheet.webp')]
out = sys.argv[1]
rows = [Image.open(p).convert('RGB') for p in sys.argv[2:6]]
labels = ['before LOD 1', 'after LOD 1', 'before LOD 2', 'after LOD 2']
H = 520
fit = lambda im: im.resize((max(1, round(im.width * H / im.height)), H), Image.LANCZOS)
for i, (cid, sheet) in enumerate(EIGHT):
    ref = Image.open(os.path.join(R, sheet)).convert('RGB').crop((0, 0, 384, 1024))
    # the person's column in the row: 0.8 m apart round the middle, the cast page's 22 degree camera 10 m off
    cx = 640 + (i - 3.5) * 148
    tiles = [(fit(ref), 'reference')] + [(fit(r.crop((int(cx - 74), 150, int(cx + 74), 560))), l) for r, l in zip(rows, labels)]
    W = sum(t.width for t, _ in tiles) + 8 * (len(tiles) - 1)
    sh = Image.new('RGB', (W, H + 28), (34, 36, 40))
    d = ImageDraw.Draw(sh)
    x = 0
    for t, l in tiles:
        sh.paste(t, (x, 28)); d.text((x + 4, 8), l, fill=(232, 234, 238)); x += t.width + 8
    d.text((W - 8 * len(cid) - 6, 8), cid, fill=(150, 196, 255))
    p = os.path.join(out, f'ref-{i + 1}-{cid}.png')
    sh.save(p)
    print('wrote', p)
