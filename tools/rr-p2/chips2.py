"""RR S3 Part 2 (the 18 Nov attention formula, option a): a Guess chip at the start and the answer over the existing captions.
The ChatGPT captions are baked into the picture, so these chips add information instead of repeating it:
  GUESS  Fly or mosquito: who flaps more?   (0.8 - 6.0 s, film time)
  ANSWER Mosquito, 2.5x                     (14.2 - 18.6 s)
usage: chips2.py <out dir>  -> chip1.png chip2.png (full-frame RGBA)"""
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
W, H = 1080, 1920
def chip(label, text, y0, fn):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    fl, ft = ImageFont.truetype(FB, 26), ImageFont.truetype(FB, 44)
    w = max(d.textlength(label, font=fl), d.textlength(text, font=ft)) + 70
    x0, x1, y1 = 56, 56 + w, y0 + 138
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((x0 + 4, y0 + 8, x1 + 4, y1 + 8), 30, fill=(0, 0, 0, 80))
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(8))); d = ImageDraw.Draw(im)
    d.rounded_rectangle((x0, y0, x1, y1), 30, fill=(255, 253, 247, 242))
    d.text((x0 + 35, y0 + 42), label, font=fl, fill=(35, 70, 230, 255), anchor="ls")
    d.text((x0 + 35, y0 + 102), text, font=ft, fill=(21, 23, 28, 255), anchor="ls")
    im.save(fn)
chip("GUESS", "Fly or mosquito: who flaps more?", 400, sys.argv[1] + "/chip1.png")
chip("ANSWER", "Mosquito, 2.5×", 400, sys.argv[1] + "/chip2.png")
