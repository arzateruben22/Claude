"""Contact sheets for the trailer update (control/trailer-update-2026-12-07/README.md).

    python3 tools/trailer/sheets_update.py --owner=<owner mp4> --new=<new mp4> --out=<dir> --work=<scratch dir>

Writes <out>/sheet-trailer-2fps.jpg (the new trailer, a frame every 0.5 s, 50 frames) and one before/after sheet per
replaced shot, <out>/before-after-<n>-<name>.jpg: the owner's cut on top, the new cut below, six frames each spread
evenly over the shot (the owner's shot times are his cuts, measured frame by frame; the new ones are the new cut's).
"""
import argparse, os, subprocess
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('--owner', required=True); ap.add_argument('--new', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--work', required=True)
a = ap.parse_args()
FF = '/usr/bin/ffmpeg'
FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
SMALL = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)

# (name, the owner's frames [first, last], the new cut's frames [first, last])
SHOTS = [('the-real-405', (120, 179), (120, 179)), ('garage-stage', (180, 284), (180, 284)), ('from-the-seat', (285, 359), (285, 359)),
         ('vela-e-chase', (360, 419), (360, 419)), ('tempesta-drift', (420, 502), (420, 479)), ('night-car', (503, 614), (480, 539)),
         ('tail-light', (615, 655), (540, 599))]

def frames(src, idx, tag):
    d = os.path.join(a.work, tag); os.makedirs(d, exist_ok=True)
    want = sorted(set(idx))
    if not all(os.path.exists(os.path.join(d, f'f{i:04d}.png')) for i in want):
        sel = '+'.join(f'eq(n\\,{i})' for i in want)
        tmp = os.path.join(d, 'tmp%04d.png')
        subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vf', f"select='{sel}',scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24",
                        '-vsync', '0', '-start_number', '0', tmp], check=True)
        for k, i in enumerate(want): os.replace(os.path.join(d, f'tmp{k:04d}.png'), os.path.join(d, f'f{i:04d}.png'))
    return {i: os.path.join(d, f'f{i:04d}.png') for i in want}

def label(dr, x, y, text, font=FONT):
    dr.rectangle([x, y, x + dr.textlength(text, font=font) + 10, y + font.size + 8], fill=(0, 0, 0))
    dr.text((x + 5, y + 3), text, font=font, fill=(255, 214, 90))

os.makedirs(a.out, exist_ok=True)
# the whole new trailer, 2 frames a second
idx = list(range(0, 750, 15))
fr = frames(a.new, idx, 'new')
tw, th, cols = 384, 216, 5
sheet = Image.new('RGB', (tw * cols, th * (len(idx) // cols)), (0, 0, 0))
dr = ImageDraw.Draw(sheet)
for k, i in enumerate(idx):
    x, y = (k % cols) * tw, (k // cols) * th
    sheet.paste(Image.open(fr[i]).convert('RGB').resize((tw, th), Image.LANCZOS), (x, y))
    label(dr, x + 2, y + 2, f'{i / 30:.1f}s', SMALL)
sheet.save(os.path.join(a.out, 'sheet-trailer-2fps.jpg'), quality=88)

# before / after, one sheet per replaced shot
tw, th, n = 480, 270, 6
for s, (name, (o0, o1), (n0, n1)) in enumerate(SHOTS, 1):
    oi = [round(o0 + (o1 - o0) * k / (n - 1)) for k in range(n)]
    ni = [round(n0 + (n1 - n0) * k / (n - 1)) for k in range(n)]
    fo, fn = frames(a.owner, oi, 'owner'), frames(a.new, ni, 'new')
    sh = Image.new('RGB', (tw * n, 34 + th * 2 + 34), (12, 12, 14))
    dr = ImageDraw.Draw(sh)
    dr.text((8, 7), f"BEFORE: the owner's cut, {o0 / 30:.2f}-{(o1 + 1) / 30:.2f} s (frames {o0}-{o1})", font=FONT, fill=(235, 235, 235))
    dr.text((8, 34 + th + 7), f'AFTER: the new cut, {n0 / 30:.2f}-{(n1 + 1) / 30:.2f} s (frames {n0}-{n1})', font=FONT, fill=(235, 235, 235))
    for k in range(n):
        sh.paste(Image.open(fo[oi[k]]).convert('RGB').resize((tw, th), Image.LANCZOS), (k * tw, 34))
        sh.paste(Image.open(fn[ni[k]]).convert('RGB').resize((tw, th), Image.LANCZOS), (k * tw, 34 + th + 34))
        label(dr, k * tw + 4, 38, f'{oi[k] / 30:.2f}s', SMALL); label(dr, k * tw + 4, 34 + th + 38, f'{ni[k] / 30:.2f}s', SMALL)
    sh.save(os.path.join(a.out, f'before-after-{s}-{name}.jpg'), quality=88)
print('sheets in', a.out)
