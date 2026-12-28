# One proof sheet from several pictures, side by side with a title and captions, kept under 295 KB.
#   python3 proof.py <out.jpg> "<title>" <height> <picture.jpg>="<caption>" ...
import os, sys
from PIL import Image, ImageDraw, ImageFont
out, title, h, *f = sys.argv[1:]; h=int(h); items=[x.split('=') for x in f]
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
try: big, small = ImageFont.truetype(F,22), ImageFont.truetype(F,16)
except OSError: big = small = ImageFont.load_default(20)
ims=[Image.open(p).convert('RGB') for p,_ in items]; ims=[i.resize((round(i.width*h/i.height),h), Image.LANCZOS) for i in ims]
W=sum(i.width for i in ims)+8*(len(ims)-1); s=Image.new('RGB',(W,h+76),(14,16,24)); d=ImageDraw.Draw(s); d.text((8,8),title,font=big,fill='white'); x=0
for i,(_,c) in zip(ims,items): s.paste(i,(x,76)); d.text((x+8,46),c,font=small,fill=(200,210,230)); x+=i.width+8
q=88
while True:
    s.save(out,quality=q,optimize=True)

    if os.path.getsize(out)<295000 or q<50: break
    q-=6
print(out, os.path.getsize(out)//1000,'KB q',q,s.size)
