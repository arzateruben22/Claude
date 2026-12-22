# python3 control/gfx/anaheim-neon4/scripts/sheets.py
# Pass 4, step 1: pass 3 beside now. compare/step1-close.jpg: a person and a tree 6 m from the camera, by night in rain
# and by day, Ultra and Retro (pass 3's frozen build and this one, the same camera and the same moment of the light
# clock). compare/step1-streets.jpg: the plaza in night rain and Lincoln at night, 1280x720 (pass 3's finals beside now).
# compare/step1-phone.jpg: the same two at 393x852 x3. compare/step1-zoom.jpg: the person and the tree at 100 %.
import os
from PIL import Image, ImageDraw
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P3 = os.path.join(HERE, '..', 'anaheim-neon3', 'final')
out = os.path.join(HERE, 'compare'); os.makedirs(out, exist_ok=True)
close = lambda b, n: os.path.join(HERE, 'final' if b else 'pass3', f"{'final' if b else 'pass3'}-{n}.jpg")
street = lambda b, n: os.path.join(HERE, 'final', f'final-{n}.jpg') if b else os.path.join(P3, f'final-{n}.jpg')
phone = lambda b, n: os.path.join(HERE, 'final', f'final-phone-{n}.jpg') if b else os.path.join(P3, f'final-phone-{n}.jpg')
def sheet(name, rows, W, H, q=88):
    cols = max(len(r) for r in rows)
    im = Image.new('RGB', (cols * (W + 8) - 8, len(rows) * (H + 26)), (12, 12, 16)); d = ImageDraw.Draw(im)
    for j, r in enumerate(rows):
        for i, (path, label, crop) in enumerate(r):
            if not os.path.exists(path): print('missing', path); continue
            a = Image.open(path).convert('RGB')
            if crop: a = a.crop(crop)
            x, y = i * (W + 8), j * (H + 26) + 22
            im.paste(a.resize((W, H), Image.LANCZOS), (x, y)); d.text((x + 4, y - 17), label, fill=(235, 235, 235))
    im.save(os.path.join(out, name), quality=q); print(name, im.size)
def pair(f, n, crop=None): return [(f(0, n), 'PASS 3  ' + n, crop), (f(1, n), 'NOW  ' + n, crop)]
sheet('step1-close.jpg', [pair(close, f'{s}-{t}-ultra') + pair(close, f'{s}-{t}-retro') for s in ('person6', 'tree6') for t in ('night-rain', 'day')], 560, 315)
sheet('step1-streets.jpg', [pair(street, f'{s}-{g}') for g in ('ultra', 'retro') for s in ('plaza-night-rain', 'lincoln-night')], 960, 540)
sheet('step1-phone.jpg', [pair(phone, f'plaza-night-rain-{g}') + pair(phone, f'lincoln-night-{g}') for g in ('ultra', 'retro')], 393, 852)
person, crown = (520, 200, 920, 620), (380, 20, 780, 440)
sheet('step1-zoom.jpg', [pair(close, f'person6-night-rain-{g}', person) + pair(close, f'tree6-night-rain-{g}', crown) for g in ('ultra', 'retro')] + [pair(close, f'person6-day-{g}', person) + pair(close, f'tree6-day-{g}', crown) for g in ('ultra', 'retro')], 400, 420, 90)
