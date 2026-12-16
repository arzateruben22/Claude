"""Review and repair (2026-12-16): the reveal's last playing frame against its still (reveal-pop.mjs's two shots): the
turntable rim box (0,364)-(320,455)'s luminance p90 in each, and the share of pixels more than 8 levels apart.
usage: python3 -I pop-stats.py <label> <playing.png> <still.png>"""
import sys
from PIL import Image, ImageChops
lab, a, b = sys.argv[1:4]
A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
def p90(im, box):
    px = sorted(0.2126 * r + 0.7152 * g + 0.0722 * b for r, g, b in im.crop(box).getdata()); return px[int(0.9 * len(px))]
d = ImageChops.difference(A, B).convert('L'); h = d.histogram(); n = sum(h)
box = (0, 364, 320, 455)
print(f"{lab}: {A.size[0]}x{A.size[1]}; rim box lum p90 playing {p90(A, box):.0f}, still {p90(B, box):.0f}; pixels over 8 apart {100 * sum(h[9:]) / n:.2f}%")
