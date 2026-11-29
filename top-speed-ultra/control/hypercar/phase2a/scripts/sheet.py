import sys
from PIL import Image, ImageDraw
R='/home/user/Claude/top-speed-ultra/control/hypercar/owner-ref-2026-11-23/'
out=sys.argv[1]; cols=sys.argv[2].split(','); rows=sys.argv[3].split(',')  # cols: prefix_engine or REF
W,H=480,270; S=Image.new('RGB',(W*len(cols),H*len(rows))); d=ImageDraw.Draw(S)
for i,v in enumerate(rows):
  for j,c in enumerate(cols):
    f=R+v+'.png' if c=='REF' else f'r2/{c}_{v}.png'
    S.paste(Image.open(f).convert('RGB').resize((W,H)),(j*W,i*H))
    t=('REFERENCE ' if c=='REF' else c.upper().replace('_',' ')+' ')+v
    d.rectangle((j*W,i*H,j*W+len(t)*6+8,i*H+14),fill='black'); d.text((j*W+4,i*H+1),t,fill='white')
S.save(out,quality=88)
