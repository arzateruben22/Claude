"""Wash marks: thousands of fine scratches. Each only shows where it lies across the light, so together they ring the highlight."""
import numpy as np
from PIL import Image, ImageDraw
rng=np.random.default_rng(5);W,H,K=1500,1125,2
cx,cy=.44*W,.60*H;hi=np.zeros((H,W),np.float32)
for layer in range(10):
    im=Image.new('L',(W*K,H*K));d=ImageDraw.Draw(im)
    for _ in range(850):
        r=abs(rng.normal(0,1))**.8*560+14;a=rng.uniform(0,6.283);tw=rng.normal(0,.13);ln=rng.uniform(.03,.30)*min(1,240/r+.35)
        e=1.75;n=max(5,int(ln*r/14));t=np.linspace(-.5,.5,n)*ln
        bend=rng.normal(0,.10)
        rr=r*(1+np.tan(tw)*t*1.0+bend*t*t);x=cx+np.cos(a+t)*rr*e;y=cy+np.sin(a+t)*rr*.62
        f=np.exp(-r/430)*rng.uniform(.25,1)**2.2;v=int(255*min(1,f*1.25))
        if v>5:d.line([(p*K,q*K) for p,q in zip(x,y)],fill=v,width=1 if rng.random()<.86 else 2)
    hi=hi+(1-hi)*np.asarray(im.resize((W,H),Image.BOX),np.float32)/255*1.35
Image.fromarray((np.clip(hi,0,1)*255).astype('uint8')).save('swirls.png')
