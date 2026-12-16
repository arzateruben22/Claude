# Contact sheet per car: rows = look x time, columns = seat straight | seat left | hood | chase | chase (car x2);
# then the garage stage (Retro, Ultra) and, for the hypercar, the Founder Edition's reveal held at 0.6/1.2/2.5/4 s.
# usage: python3 -I sheet.py <raw dir> <out jpg> <car id> <car name>
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
RAW, OUT, CAR, NAME = sys.argv[1:5]
DIRS = {'day': sys.argv[5] if len(sys.argv) > 5 else 'day', 'night': sys.argv[6] if len(sys.argv) > 6 else 'night'}
NOTE = sys.argv[7] if len(sys.argv) > 7 else ''
FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
CW = 300; CH = int(1688 * CW / 780); PAD = 6; LAB = 20; CAP = 18
stats = {t: json.load(open(os.path.join(RAW, DIRS[t], 'frames.json'))) for t in ('day', 'night') if os.path.exists(os.path.join(RAW, DIRS[t], 'frames.json'))}
def st(t, k):
    s = stats.get(t, {}).get(k); return f"{s['calls']} calls, {s['tris']:,} tris" if s else ''
rows = [(l, t) for t in ('day', 'night') for l in ('retro', 'ultra')]
cols = [('seat, wheel straight', 'seat-{l}-straight'), ('seat, wheel left 0.6 rad', 'seat-{l}-left'), ('hood camera', 'hood-{l}'), ('chase camera', 'chase-{l}'), ('chase, the car x2', 'chase-{l}')]
W = PAD + len(cols) * (CW + PAD)
garH = int(546 * ((W - 3 * PAD) / 2) / 963)
rev = [f for f in ['reveal-retro-gov0.5-t0.6', 'reveal-retro-gov0.5-t1.2', 'reveal-retro-gov0.5-t2.5', 'reveal-retro-gov0.5-t4', 'reveal-ultra-gov0.5-t4', 'reveal-ultra-gov1-t4'] if os.path.exists(os.path.join(RAW, 'reveal', f + '.png'))] if CAR == 'oc-hyper' else []
revW = (W - (3 + 1) * PAD) // 3; revH = int(546 * revW / 963)
H = 50 + len(rows) * (LAB + CH + CAP + PAD) + 34 + LAB + garH + CAP + PAD + (((len(rev) + 2) // 3) * (LAB + revH + PAD) + 34 if rev else 0)
S = Image.new('RGB', (W, H), (16, 18, 22)); d = ImageDraw.Draw(S)
d.text((PAD, 8), f'{NAME} ({CAR}): START build a4f195300, phone 390x844 @2x, audit 2026-12-16 PT', font=FB, fill=(255, 255, 255))
if NOTE: d.text((PAD, 30), NOTE, font=FS, fill=(200, 200, 200))
y = 50
for l, t in rows:
    for i, (cl, pat) in enumerate(cols):
        x = PAD + i * (CW + PAD); k = f'{CAR}-' + pat.format(l=l)
        p = os.path.join(RAW, DIRS[t], k + '.png')
        d.text((x + 2, y + 2), f'{"Retro Low" if l == "retro" else "Ultra"} {t}: {cl}', font=F, fill=(235, 205, 110))
        if not os.path.exists(p): d.text((x + 10, y + LAB + 40), 'missing', font=F, fill=(255, 80, 80)); continue
        im = Image.open(p).convert('RGB')
        if i == 4:
            c = im.crop((240, 840, 540, 1090)).resize((CW, 250), Image.LANCZOS)
            S.paste(c, (x, y + LAB))
            c2 = im.crop((270, 950, 520, 1040)).resize((CW, 108), Image.LANCZOS)
            S.paste(c2, (x, y + LAB + 256)); d.text((x + 2, y + LAB + 368), 'the tail, x1.2 of that', font=FS, fill=(200, 200, 200))
            if os.path.exists(os.path.join(RAW, DIRS[t], f'{CAR}-seat-{l}-straight.png')):
                s2 = Image.open(os.path.join(RAW, DIRS[t], f'{CAR}-seat-{l}-straight.png')).convert('RGB').crop((0, 600, 780, 960)).resize((CW, 138), Image.LANCZOS)
                S.paste(s2, (x, y + LAB + 390)); d.text((x + 2, y + LAB + 530), 'seat: the windscreen foot, x0.38', font=FS, fill=(200, 200, 200))
        else:
            S.paste(im.resize((CW, CH), Image.LANCZOS), (x, y + LAB))
        d.text((x + 2, y + LAB + CH + 2), st(t, k), font=FS, fill=(190, 190, 190))
    y += LAB + CH + CAP + PAD
d.text((PAD, y + 6), 'Garage stage on a phone (393x852 @3x, ?device=phone, the frame governor held at 0.5, cars pass 2 garage-shoot.mjs): the car at rest', font=F, fill=(255, 255, 255)); y += 34
for i, l in enumerate(('retro', 'ultra')):
    x = PAD + i * ((W - 3 * PAD) // 2 + PAD); p = os.path.join(RAW, 'garage', f'start-{l}-{CAR}-stage.png')
    d.text((x + 2, y + 2), f'{"Retro Low" if l == "retro" else "Ultra"}: garage stage', font=F, fill=(235, 205, 110))
    if os.path.exists(p): S.paste(Image.open(p).convert('RGB').resize(((W - 3 * PAD) // 2, garH), Image.LANCZOS), (x, y + LAB))
y += LAB + garH + CAP + PAD
if rev:
    d.text((PAD, y + 6), 'The Founder Edition reveal as it plays (Game.revealHold at t s): one render at the game buffer size, scaled up into the 642x362 card', font=F, fill=(255, 255, 255)); y += 34
    for i, f in enumerate(rev):
        x = PAD + (i % 3) * (revW + PAD); yy = y + (i // 3) * (LAB + revH + PAD)
        lab = f.replace('reveal-', '').replace('-gov', ', governor ').replace('-t', ', t=') + ' s'
        d.text((x + 2, yy + 2), lab, font=F, fill=(235, 205, 110))
        S.paste(Image.open(os.path.join(RAW, 'reveal', f + '.png')).convert('RGB').resize((revW, revH), Image.LANCZOS), (x, yy + LAB))
S.save(OUT, quality=85); print(OUT, S.size, os.path.getsize(OUT))
