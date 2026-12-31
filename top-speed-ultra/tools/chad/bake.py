"""Original, analytic portrait paint. Python 3 + numpy + Pillow, no source photographs.
Run from top-speed-ultra. Map space is longitude, skull height in millimetres.
RGB stores sRGB albedo. The second map packs relief, roughness and occlusion.
"""
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
import math, random
dst=Path('public/od-chad')
dst.mkdir(parents=True,exist_ok=True)
W,H=2048,1024
rng=np.random.default_rng(1121)
r=random.Random(8183)
def noise(size):
    w=W//size
    return np.asarray(Image.fromarray(rng.standard_normal((w//2,w),dtype='f')).resize((W,H),Image.Resampling.BICUBIC))
def sat(f):return np.clip(f,0,1)
def s(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3-2*t)
def g(x,w):return np.exp(-(x/w)**2)
def paint(col,amt):
    global skin
    skin+= (np.asarray(col,dtype='f')-skin)*sat(amt)[:,:,None]
def image(a):return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
y=226-(np.arange(H,dtype='f')[:,None]+.5)*226/H
angle=(np.arange(W,dtype='f')[None,:]+.5-W/2)*2*np.pi/W
a=np.abs(angle)
fore=s(1.6,1.2,a)
rad=np.interp(y,[0,9,25,40,60,90,120,165,190,210,226],[26,43,58,64,66,73,74,74,67,48,0]).astype('f')
X=rad*np.sin(angle)
x=abs(X)
pore=noise(1)
fleck=noise(4)
tone=noise(24)
grain=2.6*fleck+4.6*pore+1.65*tone+2.6*noise(86)
skin=np.array([230,164,129],dtype='f')+grain[:,:,None]
occl=np.ones((H,W),dtype='f')
relief=pore*9+fleck*6+tone*2
rough=166+fleck*5+pore*3
paint([166,91,64],.30*(1-fore*.7)*s(65,12,y))
# Dappled under-skin pigment and asymmetric beard shadow.
paint([187,91,71],.043*sat(tone*.64+.5)*g(y-77,65)*fore)
paint([118,62,45],.31*g(y-48,4.8)*g(X-28,5)*fore)
paint([250,178,131],.18*g(y-40,5)*g(x-30,4)*fore)
paint([147,78,59],.52*g(y-112,15)*g(x-30,21)*fore)
paint([104,53,40],.38*g(y-113,7)*g(x-30,20)*fore)
paint([247,190,150],.42*g(y-92,16)*g(x-42,15)*fore)
paint([193,73,59],.16*g(y-85,20)*g(x-42,23)*fore)
paint([211,89,69],.29*g(y-74,15)*g(x,18)*fore)
paint([133,61,48],.31*g(y-66,2.7)*g(x,17)*fore)
paint([141,75,54],.25*g(y-74,6)*g(x-17,2)*fore)
paint([250,191,150],.44*g(y-96,19)*g(x,4)*fore)
rough-=32*g(x,13)*g(y-85,29)*fore
occl-=.23*g(y-115,9)*g(x-28,23)*fore
# Orbital folds, nasolabial fold, subtle forehead flex.
for q in (141,148,155):
    paint([143,76,56],.09*fore*g(x,39)*g(y-q+1.1*np.cos(X/8)+.3*fleck,.46))
for q in range(3):
    paint([132,68,42],.13*fore*g(x-50,10)*g(y-109-(q-1.4)*(x-43)*.35,.65))
paint([114,60,37],.20*g(x-17-(69-y)*.47,1.8)*g(y-56,14)*fore)
paint([122,55,37],.20*g(y-31,3.5)*g(x,16)*fore)
# Shape of the relaxed smirk, cupid's bow and lower vermilion.
seam=44.2+2.8*(x/27)**2+.044*X+.43*np.cos(X/4)
width=g(x,23)*s(30,22,x)
lip=fore*s(1.5,-1.1,np.abs(y-seam)-np.where(y>seam,5.4+2.8*g(x-6,4),8.5)*width)*s(30,22,x)
paint([144,74,58],.71*lip)
paint([209,117,97],.70*lip*s(seam+1,seam-5,y))
paint([64,26,20],.83*fore*g(y-seam,1.15)*s(29,21,x))
rough-=37*lip
relief-=lip*15*np.cos(X*4+.17*y+.3*fleck)
# Stubble distribution. A cool undertone and thousands of individual hairs with
# varying growth direction underneath each cheek, around the chin and moustache.
jaw=s(65+25*s(.48,1.35,a),22+31*s(.48,1.4,a),y)
cheek=s(1.65,1.27,a)*s(.25,.78,a)*s(90,52,y-22*(a-.94))
beard=s(1.7,1.27,a)*np.maximum(jaw,cheek*.58)
beard=np.maximum(beard,s(1.55,1.32,a)*s(.98,1.22,a)*s(129,104,y))
beard=np.maximum(beard,fore*s(30,18,x)*s(67,60,y)*s(50,55,y)*(1.16-.2*g(x,3)))
beard=np.maximum(beard,fore*g(x,10)*g(y-31,4))
beard*=1-s(2,7,lip*10)
beard*=s(0,5,y)
paint([79,65,55],beard*.39)
# Comb field mapped to polar scalp. Part goes from +X temple to the crown.
R=np.sqrt((226-y)/50)
u=R*np.sin(angle)
v=R*np.cos(angle)
def line(z):return .555-.25*(.81-z)+.045*np.sin((.81-z)*3)
partition=u-line(v)
peak=s(-.28,-.10,v)
edge=np.interp(a,[0,.18,.37,.60,.79,.96,1.09,1.2,1.32,1.62,1.94,2.45,3.1416],[170,172,173,170,161,150,145,131,108,102,82,66,61]).astype('f')
border=y-edge+fleck*.27+tone*.61+.28*np.sin(27*angle)
side=s(.78,1.49,a)
fade=s(-1,6+66*side,border)**1.14
streak=noise(7)
smoothcap=s(133,178,y)*s(1.88,1,a)
# Comb strokes advect across the crown, curl over the temple then turn down the back.
d=np.maximum(-partition,0)
field=(v-.225*d+.57*d*d)/(1+.47*d)
opposite=v+.72*partition+.35*partition*partition
wave=np.where(partition<0,field,opposite)
flow=wave*.86+.0028*streak+.002*fleck+.012*np.sin(wave*19+u*3)
strands=np.sin(flow*464)+.5*np.cos(flow*177)+.7*np.sin(flow*78+u*3)
stream=.58*np.cos(38*wave+.4*streak)+.38*np.cos(70*wave+.8*u)
shine=g(v+.064+.24*u,.39)*g(u+.18,.84)
hair=20+2.2*tone+2*fleck+3.6*pore+6*strands+stream*4.4+shine*7
hair=np.maximum(6,hair)
hair*=.64+.36*fade
part=g(partition+.00135*fleck,.019)*peak
cap=sat(fade*(1-.94*part))
paint(np.stack([hair*.87,hair*.91,hair*1.04],2),cap)
rough+=cap*(-12+8*strands+8*stream+7*pore-12*shine)
relief+=cap*(16*strands+12*stream)-part*38
# Fade pepper and hairline wisps, using reproducible area sampling.
hairimg=image(skin)
dots=ImageDraw.Draw(hairimg,'RGBA')
def fringe(mask,count,alpha,length):
    ys,xs=np.nonzero(mask>0.025)
    for i in rng.integers(0,len(xs),count):
        u0=int(xs[i]);v0=int(ys[i]); amount=mask[v0,u0]
        if r.random()>amount:continue
        t=r.random()
        dx=(1 if u0>W/2 else -1)*(r.uniform(-.6,1.2)+.6)
        dy=length*r.uniform(.38,1.27)
        shade=int(21+21*t)
        dots.line((u0,v0,u0+dx,v0+dy),fill=(shade,shade-4,shade-6,r.randint(*alpha)),width=r.choice([1,1,1,2]))
fringe(beard,24900,(102,219),3.8)
fringe(s(-4,6,border)*s(48,4,border)*side,34000,(78,208),2.2)
fringe(g(border,1.35)*(1-side),1500,(58,170),-4.6)
# Tapered top comb lanes, from the part over the front towards his right.
# Work in the same polar projection as the sculpt. Avoid crossing the seam.
for j in range(2750):
    a0=r.uniform(-.33,.888)
    sd=1 if r.random()<.3 else -1
    width=r.choice([1,1,1,2])
    val=r.choice([(5,7,11),(7,8,12),(53,57,63),(68,73,82),(92,97,107)])
    opacity=r.randint(28,127)
    drift=r.uniform(-.023,.023)
    d0=r.uniform(.022,.09)
    if r.random()<.36:d0+=r.uniform(.02,.68)
    end=d0+r.uniform(.12,1.28)
    last=None
    for k in range(56):
        t=k/55
        dist=d0+t*(end-d0)
        U=.555-.25*(.81-a0)+.045*math.sin((.81-a0)*3)+sd*dist
        Z=(a0+(.225+.47*a0)*dist-.57*dist*dist if sd<0 else a0-.72*dist-.35*dist*dist)+drift*t+.006*math.sin(6*dist+j)
        angle0=math.atan2(U,Z)
        xx=int(W*(.5+angle0/math.tau))
        yy=int(H*50*(U*U+Z*Z)/226)
        if not(1<xx<W-2 and 2<yy<H-2 and cap[yy,xx]>.87):last=None;continue
        if last and abs(last[0]-xx)<55:
            dots.line((last,(xx,yy)),fill=(*val,int(opacity*math.sin(t*math.pi)**.64)),width=width)
        last=(xx,yy)
for sign in [-1,1]:
    for j in range(910):
        f=r.random()
        mm=10+47*f
        z=123.6+5.6*math.sin(1.99*f)-4*f**7+sign*.7*f+r.gauss(0,1.72)*(1-.37*f)
        pos=W*(.5+sign*math.asin(mm/74)/math.tau)
        h=H*(1-z/226)
        dots.line((pos,h,pos+sign*(4+f*14+r.random()*5),h-10*(1-f)+f*4+r.uniform(-3,3)),fill=(28,19,18,r.randint(82,245)),width=r.choice([1,2,2,3]))
# One reserved swatch for vertex-coloured fittings.
dots.rectangle((0,H-22,36,H-1),fill='white')
finish=image(np.stack((128+relief,rough,occl*255),2))
ImageDraw.Draw(finish).rectangle((0,H-22,36,H-1),fill=(128,142,255))
for name,im,q in [('portrait',hairimg,94),('surface',finish.resize((W//2,H//2),Image.Resampling.LANCZOS),92)]:
    im.save(dst/(name+'.webp'),quality=q,method=4)
    im.resize((im.width//2,im.height//2),Image.Resampling.LANCZOS).save(dst/(name+'-lite.webp'),quality=90,method=4)
