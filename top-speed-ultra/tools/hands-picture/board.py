import sys
from PIL import Image,ImageDraw,ImageFont
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'; n=sys.argv[1]; F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26)
c=lambda t:Image.open(P+n+'/'+t+'.png').convert('RGB').crop((480,860,1440,1350))
import os
L=[('the picture',Image.open(P+'chad.png').convert('RGB').resize((956,480),3))]+[(l,c(t)) for t,l in (('day-s','game, straight'),('day-l35','35 left (full lock)'),('day-r35','35 right'),('day-l60','60 left'),('day-r60','60 right'),('night-s','night'),('night-l60','night 60')) if os.path.exists(P+n+'/'+t+'.png')]
r=(len(L)+1)//2; s=Image.new('RGB',(1920,r*530),(20,22,28)); D=ImageDraw.Draw(s)
for i,(l,a) in enumerate(L): s.paste(a,(i%2*962,i//2*530+38)); D.text((i%2*962+10,i//2*530+4),l,font=F,fill='white')
s.save(P+n+'.png')
