# The cars 2026-12-16 audit (free cars): side-by-side sheets of the same box from each car's frame, the paid cars first as
# the reference (their START frames from the paid audit's shoot, the same tool and settings).
#   python3 -I compare.py <raw dir: day/ night/ garage/> <paid raw dir: day/ night/> <audit dir>
import sys, os
from PIL import Image, ImageDraw, ImageFont
RAW, PAID, OUT = sys.argv[1:4]
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except Exception: F = FB = ImageFont.load_default()
CARS = [('oc-hyper', 'OC Hypercar (paid)'), ('rossini-scarlatta', 'Rovente (paid)'), ('rossini-gt', 'Rossini GT'), ('rossini-brio', 'Folata'), ('rossini-corsa', 'Tempesta'), ('vela-e', 'Vela E')]
def src(car, tm, stem): return os.path.join(PAID if car in ('oc-hyper', 'rossini-scarlatta') else RAW, tm, f'{car}-{stem}.png')
def sheet(name, title, items, box, sc, cols):
    W = round((box[2] - box[0]) * sc); H = round((box[3] - box[1]) * sc); LH, P = 22, 6
    items = [(l, p) for l, p in items if os.path.exists(p)]
    rows = (len(items) + cols - 1) // cols
    im = Image.new('RGB', (cols * W + (cols + 1) * P, 34 + rows * (H + LH + P) + P), (22, 22, 24)); d = ImageDraw.Draw(im)
    d.text((P, 7), title, fill=(255, 255, 255), font=FB)
    for k, (lab, p) in enumerate(items):
        t = Image.open(p).convert('RGB').crop(box).resize((W, H), Image.LANCZOS)
        x = P + (k % cols) * (W + P); y = 34 + (k // cols) * (H + LH + P)
        d.text((x + 2, y + 2), lab, fill=(255, 225, 110), font=F); im.paste(t, (x, y + LH))
    im.save(os.path.join(OUT, name), quality=85); print(name, im.size)
for look in ('retro', 'ultra'):
    for tm in ('day', 'night'):
        sheet(f'cmp-hood-{look}-{tm}.jpg', f'Hood camera, {look} {tm}: the bonnet (y 700-1688 of 1688)', [(n, src(c, tm, f'hood-{look}')) for c, n in CARS], (0, 700, 780, 1688), 0.5, 6)
        sheet(f'cmp-chase-{look}-{tm}.jpg', f'Chase camera, {look} {tm}: the car at 1.2x (x 230-560, y 740-1060)', [(n, src(c, tm, f'chase-{look}')) for c, n in CARS], (230, 740, 560, 1060), 1.2, 3)
    sheet(f'cmp-seat-{look}-day.jpg', f'From the seat, wheel straight, {look} day (y 200-1500)', [(n, src(c, 'day', f'seat-{look}-straight')) for c, n in CARS], (0, 200, 780, 1500), 0.5, 6)
    sheet(f'cmp-seat-cowl-{look}-day.jpg', f'From the seat: the bonnet over the dash, {look} day (y 600-900, 0.9x)', [(n, src(c, 'day', f'seat-{look}-straight')) for c, n in CARS], (0, 600, 780, 900), 0.9, 3)
G = os.path.join(RAW, 'garage')
for look in ('retro', 'ultra'):
    sheet(f'cmp-garage-stage-{look}.jpg', f'Garage stage, {look} (390x844 DPR 2: the card canvas)', [(n, os.path.join(G, f'start-{look}-{c}-stage.png')) for c, n in CARS], (0, 0, 636, 358), 1.0, 2)
sheet('cmp-garage-stage-wide.jpg', 'Garage stage, Ultra, 1440x900 desktop (detail; no hypercar: its reveal)', [(n, os.path.join(G, f'start-ultra-wide-{c}-stage.png')) for c, n in CARS], (0, 0, 894, 430), 1.0, 2)
# details
sheet('detail-garage-fronts.jpg', 'Garage stage (Ultra, 1440x900): the fronts at 2x', [(n, os.path.join(G, f'start-ultra-wide-{c}-stage.png')) for c, n in CARS[2:]], (100, 90, 560, 330), 2.0, 2)
sheet('detail-garage-wheels.jpg', 'Garage stage (Ultra, 1440x900): the front wheels at 3x', [(n, os.path.join(G, f'start-ultra-wide-{c}-stage.png')) for c, n in CARS[2:]], (410, 190, 530, 320), 3.0, 4)
sheet('detail-garage-tempesta-roof-flank.jpg', 'Garage stage (Ultra, 1440x900) at 2.5x: the Tempesta\'s roof scoop and flank against the GT', [(n, os.path.join(G, f'start-ultra-wide-{c}-stage.png')) for c, n in (CARS[4], CARS[2])], (380, 60, 780, 230), 2.5, 2)
sheet('detail-garage-tempesta-grille.jpg', 'Garage stage (Ultra, 1440x900) at 5x: the Tempesta\'s grille', [('Tempesta', os.path.join(G, 'start-ultra-wide-rossini-corsa-stage.png'))], (110, 225, 350, 300), 5.0, 1)
sheet('detail-tempesta-hood.jpg', 'Tempesta, hood camera: the bonnet vent (y 1100-1560, 0.75x)', [(f'{l} {t}', src('rossini-corsa', t, f'hood-{l}')) for l in ('retro', 'ultra') for t in ('day', 'night')], (0, 1100, 780, 1560), 0.75, 4)
sheet('detail-vela-roof.jpg', 'From the seat: the roof over the windscreen (y 0-420, 0.8x)', [(f'{n} {l} day', src(c, 'day', f'seat-{l}-straight')) for c, n in (CARS[5], CARS[2]) for l in ('retro', 'ultra')], (0, 0, 780, 420), 0.8, 4)
