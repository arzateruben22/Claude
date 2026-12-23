"""The renders as the page loads them.   python towebp.py <folder with town.png, town.json, van.png, jet.png and cars/> <the site's folder>
Shadows get a little lighter and greener, the van, the traffic and the airliner join the sheet, and model.js gets the new places."""
import json, re, sys
import numpy as np
from PIL import Image
F, O = sys.argv[1] + '/', sys.argv[2] + '/'
ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
def tuned(path, dark=.60):
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255; c, al = a[..., :3], a[..., 3]; solid = ease((al - .86) / .12); c = c * solid[..., None] + (c * .5 + np.array((.030, .085, .095)) * .5 * 2) * (1 - solid[..., None]); grey = c.mean(-1, keepdims=True); c = grey + (c - grey) * 1.06
    soft = np.clip((al - .035) / .965, 0, 1) * dark                                       # the ground's own grey haze goes, the shadows stay
    return Image.fromarray((np.clip(np.dstack([c, al * solid + (1 - solid) * soft]), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
town = tuned(F + 'town.png'); spots = json.load(open(F + 'town.json')); W, H = town.size; K = 3; sheet = Image.new('RGBA', (W, H + 144)); sheet.paste(town, (0, 0)); at = {}
for name, (x, y, w, h, ax, ay) in spots.items(): at[name] = [round(x * K), round(y * K), round(w * K), round(h * K), w, h, ax, ay]
a = np.asarray(sheet).copy(); x, y, w, h = at['runways'][:4]; fade = np.clip(1 - (np.arange(w) - w * .46) / (w * .46), 0, 1) ** 1.3; a[y:y + h, x:x + w, 3] = (a[y:y + h, x:x + w, 3] * fade[None]).astype(np.uint8); sheet = Image.fromarray(a, 'RGBA')      # the airport goes on, the picture does not
x = 14
def join(name, im, long, px):
    """Something that moves: long units from end to end, px pixels on the sheet, with room round it for its own soft shadow."""
    global x
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 90 else 0).getbbox()); k = px / im.width; im = im.resize((px, round(im.height * k)), Image.LANCZOS); pad = 12; sheet.paste(im, (x + pad, H + 8 + pad)); u = long / px; w, h = im.width + 2 * pad, im.height + 2 * pad; at[name] = [x, H + 8, w, h, round(w * u, 2), round(h * u, 2), round(w * u / 2, 2), round(h * u / 2, 2)]; x += w + 10
join('van', Image.open(F + 'van.png').convert('RGBA'), 26, 140); join('jet', Image.open(F + 'jet.png').convert('RGBA'), 34, 112)
for i, (c, long) in enumerate((('white', 16), ('silver', 16.5), ('blue', 16), ('sky', 14), ('black', 16.5), ('red', 14), ('green', 14))): join(f'c{i}', Image.open(F + f'cars/{c}.png').convert('RGBA'), long, 64)
sheet.save(O + 'img/town.webp', quality=84, method=6, alpha_quality=90); import os; print('town.webp', sheet.size, os.path.getsize(O + 'img/town.webp') // 1024, 'KB', len(at), 'things')
js = open(O + 'model.js').read(); table = 'const SHEET = ' + json.dumps({'size': list(sheet.size), **{k: at[k] for k in sorted(at)}}, separators=(',', ':')) + ';'
if '/* sheet */' in js: js = re.sub(r'/\* sheet \*/.*?/\* end \*/', lambda m: '/* sheet */ ' + table + ' /* end */', js, flags=re.S); open(O + 'model.js', 'w').write(js); print('model.js knows where they are')
else: open(F + 'table.js', 'w').write(table); print('table.js')
