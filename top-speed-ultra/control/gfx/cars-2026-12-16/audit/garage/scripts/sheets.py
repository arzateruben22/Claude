# The cars 2026-12-16 audit (free cars): the frames as JPEG (quality 85) and one labelled contact sheet per car.
#   python3 -I sheets.py <raw dir with day/ night/ garage/> <audit dir>
# Each sheet: rows Retro Low day, Retro Low night, Ultra day, Ultra night; columns seat (wheel straight), seat (wheel
# left, 0.6 rad), hood, chase, and the chase camera's car at 2x; then the garage stage (Retro, Ultra, and Ultra on a
# 1440 x 900 desktop for detail). Frames: 390 x 844 at DPR 2 (780 x 1688), the START build (a4f195300).
import sys, os
from PIL import Image, ImageDraw, ImageFont
RAW, OUT = sys.argv[1:3]
NAMES = {'rossini-gt': 'Rossini GT', 'rossini-brio': 'Folata', 'rossini-corsa': 'Tempesta', 'vela-e': 'Vela E'}
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26)
except Exception:
    F = FB = ImageFont.load_default()
os.makedirs(OUT, exist_ok=True)
def jpg(src, dst):
    im = Image.open(src).convert('RGB'); im.save(dst, quality=85); return im
TW, LH, PAD = 300, 22, 6
CHASE_BOX = (230, 740, 560, 1060)
for car, name in NAMES.items():
    rows = []
    for tm in ('day', 'night'):
        pass
    order = [('retro', 'day'), ('retro', 'night'), ('ultra', 'day'), ('ultra', 'night')]
    tiles = []
    for look, tm in order:
        row = []
        for view, lab in (('seat-%s-straight', 'seat, wheel straight'), ('seat-%s-left', 'seat, wheel left'), ('hood-%s', 'hood'), ('chase-%s', 'chase')):
            stem = f'{car}-{view % look}'
            src = os.path.join(RAW, tm, stem + '.png'); dst = os.path.join(OUT, f'{stem}-{tm}.jpg')
            im = jpg(src, dst)
            row.append((f'{look} {tm}: {lab}', im.resize((TW, round(im.height * TW / im.width)), Image.LANCZOS)))
        z = im.crop(CHASE_BOX); z = z.resize((TW, round(z.height * TW / z.width)), Image.LANCZOS)
        row.append((f'{look} {tm}: chase, the car 2x', z))
        tiles.append(row)
    stage = []
    for look, tag in (('retro', 'retro'), ('ultra', 'ultra'), ('ultra-wide', 'ultra, 1440x900')):
        src = os.path.join(RAW, 'garage', f'start-{look}-{car}-stage.png')
        im = jpg(src, os.path.join(OUT, f'{car}-garage-stage-{look}.jpg'))
        stage.append((f'garage stage: {tag}', im))
    for look in ('retro', 'ultra'):
        jpg(os.path.join(RAW, 'garage', f'start-{look}-{car}-screen.png'), os.path.join(OUT, f'{car}-garage-screen-{look}.jpg'))
    rowH = max(t.height for _, t in tiles[0]) + LH
    SW = 5 * TW + 6 * PAD
    sw = (SW - 4 * PAD) // 3
    stg = [(l, s.resize((sw, round(s.height * sw / s.width)), Image.LANCZOS)) for l, s in stage]
    stH = max(s.height for _, s in stg) + LH
    H = 44 + 4 * (rowH + PAD) + stH + 2 * PAD
    sheet = Image.new('RGB', (SW, H), (22, 22, 24)); d = ImageDraw.Draw(sheet)
    d.text((PAD, 8), f'{name} ({car}), START a4f195300, 390x844 DPR 2: Retro Low day/night, Ultra day/night', fill=(255, 255, 255), font=FB)
    y = 44
    for row in tiles:
        x = PAD
        for lab, t in row:
            d.text((x + 2, y + 2), lab, fill=(255, 225, 110), font=F); sheet.paste(t, (x, y + LH)); x += TW + PAD
        y += rowH + PAD
    x = PAD
    for lab, s in stg:
        d.text((x + 2, y + 2), lab, fill=(150, 220, 255), font=F); sheet.paste(s, (x, y + LH)); x += sw + PAD
    p = os.path.join(OUT, f'sheet-{car}.jpg'); sheet.save(p, quality=85); print(p, sheet.size)
