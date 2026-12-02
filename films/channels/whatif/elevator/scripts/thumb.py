"""Thumbnail draft: the owner's thumb art (Mono hugging the ribbon above Earth) + the short title.
  python3 -I thumb.py <film_dir> <out.jpg>
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

film = Path(sys.argv[1]); out = Path(sys.argv[2])
W, H = 1920, 1080
src = Image.open(film / "art/Mono Clings to the Space Ribbon.png").convert("RGB")
s = max(W / src.width, H / src.height)
im = src.resize((round(src.width * s), round(src.height * s)), Image.LANCZOS).crop((0, 0, W, H))


def font(size, weight, width=80):
    f = ImageFont.truetype(str(film / "../fonts/BricolageGrotesque-VF.ttf"), size)
    f.set_variation_by_axes([96, weight, width])
    return f


d = ImageDraw.Draw(im)
f1 = font(92, 700, 90); f2 = font(200, 800, 75)
lines = [("WHAT IF YOU TOOK AN", f1, (244, 242, 236)), ("ELEVATOR", f2, (244, 242, 236)), ("INTO SPACE?", f2, (235, 99, 255))]
y = 110
for text, f, col in lines:
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).text((86, y + 6), text, font=f, fill=(0, 0, 0, 200))
    im.paste(sh.filter(ImageFilter.GaussianBlur(8)), (0, 0), sh.filter(ImageFilter.GaussianBlur(8)))
    d.text((80, y), text, font=f, fill=col)
    y += f.size * (1.02 if f is f2 else 1.25)
im.save(out, quality=90, optimize=True)
print(out, out.stat().st_size // 1024, "KB")
