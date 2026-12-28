import sys, glob, os
from PIL import Image, ImageDraw
# python3 sheet.py out.jpg <columns> <scale> <pictures...>: film.mjs's pictures on one sheet, each with its name
out, cols, scale = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]); fs = sys.argv[4:]
ims = [Image.open(f) for f in fs]; w, h = int(ims[0].width * scale), int(ims[0].height * scale); rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, (h + 16) * rows), '#0b1018'); d = ImageDraw.Draw(S)
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = (i % cols) * w, (i // cols) * (h + 16); S.paste(im.resize((w, h), Image.LANCZOS), (x, y + 16)); d.text((x + 3, y + 2), os.path.basename(f).rsplit('.', 1)[0][-22:], fill='#e8eef5')
S.save(out, quality=86)
