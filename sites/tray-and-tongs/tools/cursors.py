"""The tongs as the mouse pointer: open over the bread, closed while pressing. A pointer picture stays under 128 px."""
import os
import numpy as np
from PIL import Image, ImageFilter
O='../img/'
S=96                                                      # the picture on the page, in px
for name,src in (('open','props/tongs.png'),('shut','props/shut.png')):
    a=np.asarray(Image.open(src).convert('RGBA')).astype(np.float32).copy()
    a[...,3]=np.clip((a[...,3]/255-.78)/.2,0,1)*255        # the steel without its shadow, which would fall the wrong way once turned
    a[...,:3]*=np.where(a[...,3:]>0,1,0)
    i=Image.fromarray(a.astype(np.uint8),'RGBA')
    big=Image.new('RGBA',(1300,1300)); big.paste(i,(200,450)); big=big.rotate(135,Image.BICUBIC)
    m=np.asarray(big)[...,3]; ys,xs=np.where(m>120); box=(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
    if name=='open': side=max(box[2]-box[0],box[3]-box[1])   # both in one scale
    big=big.crop((box[0],box[1],box[0]+side,box[1]+side))
    for k,w in ((1,S),(2,S*2)):
        inner=round(w*.93); t=big.resize((inner,inner),Image.LANCZOS)
        out=Image.new('RGBA',(w,w)); shade=Image.new('RGBA',(w,w)); al=Image.new('L',(w,w)); al.paste(t.getchannel('A'),(round(3*k),round(4*k))); al=al.filter(ImageFilter.GaussianBlur(1.8*k)).point(lambda v:int(v*.42)); shade.paste((55,25,15,255),(0,0,w,w)); shade.putalpha(al)
        front=Image.new('RGBA',(w,w)); front.paste(t,(0,0)); out=Image.alpha_composite(shade,front)
        f=O+f'tongs-{name}'+('-2x' if k==2 else '')+'.png'; out.quantize(160,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save(f,optimize=True) if k==9 else out.save(f,optimize=True); print(f.split('/')[-1],out.size,os.path.getsize(f)//1024,'KB')
C=Image.new('RGB',(840,210),(0xEF,0xE6,0xD6)); x=6
for n in ('open-2x','shut-2x','open','shut'):
    i=Image.open(O+f'tongs-{n}.png'); C.paste(i,(x,8),i); x+=i.size[0]+12
C.resize((1680,420),Image.LANCZOS).save('props/look-c.png')
