import sys
from PIL import Image, ImageDraw
# tile.py out.jpg crop(l,t,r,b or -) cols scale file[:label]...
out, crop, cols, scale = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4])
ims=[]
for a in sys.argv[5:]:
    f, _, lab = a.partition('::')
    im = Image.open(f).convert('RGB')
    if crop != '-':
        im = im.crop(tuple(int(v) for v in crop.split(',')))
    im = im.resize((int(im.width*scale), int(im.height*scale)), Image.LANCZOS)
    if lab:
        d = ImageDraw.Draw(im); d.rectangle((0,0,im.width,13), fill=(0,0,0)); d.text((3,1), lab, fill=(255,255,255))
    ims.append(im)
w, h = ims[0].size; rows = (len(ims)+cols-1)//cols
sheet = Image.new('RGB', (w*cols+4*(cols-1), h*rows+4*(rows-1)), (40,40,40))
for i, im in enumerate(ims): sheet.paste(im, ((i%cols)*(w+4), (i//cols)*(h+4)))
sheet.save(out, quality=88)
print(out, sheet.size)
