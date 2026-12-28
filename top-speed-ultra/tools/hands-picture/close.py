import sys,numpy as np
from PIL import Image
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'; n=sys.argv[1]
A=np.load(P+'A2.npy'); g=Image.open(P+n+'/day-s.png').convert('RGB'); t=Image.open(P+'chad.png').convert('RGB'); s=Image.new('RGB',(1810,2010),(20,22,28))
for i,(x0,x1) in enumerate(((0,185),(372,557))):
  y0,y1=39,244; a=t.crop((x0,y0,x1,y1)).resize((900,1000),3); c=[A@np.array([x,y,1]) for x,y in((x0,y0),(x1,y1))]; b=g.crop((round(c[0][0]),round(c[0][1]),round(c[1][0]),round(c[1][1]))).resize((900,1000),3); s.paste(a,(i*910,0)); s.paste(b,(i*910,1010))
  q=lambda im,X,Y:np.asarray(im)[Y:Y+260,X:X+200].reshape(-1,3).mean(0).round(); print('skin pic',q(a,430 if i==0 else 300,300),'game',q(b,430 if i==0 else 300,330))
s.save(P+n+'c.png')
