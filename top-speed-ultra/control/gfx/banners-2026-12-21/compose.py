#!/usr/bin/env python3
# The menu's mode-card banners, step 2 of 2 (step 1: capture.mjs). Composes real in-game captures into one picture per
# card, a triptych with slanted dividers in the menu's own manner (the slashes between the cars, the cards' -10 degree
# slant): nothing is painted in but the dividers and a slight colour grade. Writes one 840 x 350 WebP per card into
# src/ui/assets/ (the desktop card's 2x width) and a preview PNG beside this script.
#   python3 control/gfx/banners-2026-12-21/compose.py [--q=72]
# The picture is 2.4:1. The card shows it 124% wide (it is straightened inside the -10 degree card) with object-fit:
# cover: about 2.1:1 on a phone (the middle ~87% of the width) and about 3.5:1 on a desktop (the middle ~69% of the
# height), so what matters sits in the middle ~730 x 240.
import json, math, os, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CAP = os.path.join(HERE, 'captures')
ASSETS = os.path.join(ROOT, 'src', 'ui', 'assets')
Q = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--q=')), 72))
W, H = 840, 350
SLANT = math.tan(math.radians(10)) * H        # a divider leans this far over the card's height (the cards' -10 deg)
ICE = (143, 211, 255)                         # the menu's ice blue (styles.css --ms-ice)

# each banner: panels left to right; a panel is a capture, the point in it to centre (fractions of the frame), a zoom
# (1 = the frame's height fills the card's height) and where its right edge meets the next (x at the card's mid-height)
BANNERS = json.load(open(os.path.join(HERE, 'layout.json')))


def panel_image(p, width):
    # a fresh capture (PNG) if there is one, else the committed copy of the frame (JPEG, quality 92)
    f = os.path.join(CAP, p['file'])
    if not os.path.exists(f): f = os.path.splitext(f)[0] + '.jpg'
    src = Image.open(f).convert('RGB')
    sw, sh = src.size
    scale = H / sh * p.get('zoom', 1.0)
    im = src.resize((max(1, round(sw * scale)), max(1, round(sh * scale))), Image.LANCZOS)
    cx, cy = p.get('cx', 0.5) * im.width, p.get('cy', 0.5) * im.height
    left = round(min(max(0, cx - width / 2), im.width - width))
    top = round(min(max(0, cy - H / 2), im.height - H))
    out = im.crop((left, top, left + width, top + H))
    if p.get('bright'): out = ImageEnhance.Brightness(out).enhance(p['bright'])
    if p.get('sat'): out = ImageEnhance.Color(out).enhance(p['sat'])
    return out


def compose(spec):
    canvas = Image.new('RGB', (W, H), (5, 9, 17))
    panels = spec['panels']
    edges = [0] + [p['edge'] for p in panels[:-1]] + [W]
    for i, p in enumerate(panels):
        # the panel's slanted strip: between the dividers at edges[i] and edges[i+1] (x at mid-height), leaning right at the top
        x0, x1 = edges[i], edges[i + 1]
        lean = SLANT / 2
        poly = [(x0 + lean if i else -2, 0), (x1 + lean if i < len(panels) - 1 else W + 2, 0), (x1 - lean if i < len(panels) - 1 else W + 2, H), (x0 - lean if i else -2, H)]
        xs = [q[0] for q in poly]
        bx0, bx1 = max(0, math.floor(min(xs))), min(W, math.ceil(max(xs)))
        img = panel_image(p, bx1 - bx0)
        mask = Image.new('L', (W, H), 0)
        ImageDraw.Draw(mask).polygon(poly, fill=255)
        layer = Image.new('RGB', (W, H)); layer.paste(img, (bx0, 0))
        canvas.paste(layer, (0, 0), mask)
    # the dividers: a dark gap with a thin ice line, like the slashes between the menu's cars
    d = ImageDraw.Draw(canvas, 'RGBA')
    for x in edges[1:-1]:
        top, bot = (x + SLANT / 2, 0), (x - SLANT / 2, H)
        d.line([top, bot], fill=(5, 9, 17, 255), width=7)
        d.line([top, bot], fill=ICE + (235,), width=2)
    # a slight night grade so the three read as one picture
    canvas = ImageEnhance.Contrast(canvas).enhance(spec.get('contrast', 1.06))
    return canvas


def main():
    report = {}
    for name, spec in BANNERS.items():
        big = compose(spec)
        big.save(os.path.join(HERE, f'banner-{name}-preview.png'))
        path = os.path.join(ASSETS, f'banner-{name}.webp')
        big.save(path, 'WEBP', quality=Q, method=6)
        report[f'banner-{name}.webp'] = os.path.getsize(path)
    print(json.dumps(report, indent=1), 'total', sum(report.values()), 'bytes')


if __name__ == '__main__':
    main()
