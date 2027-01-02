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
paint([187,91,71],.09*sat(tone*.64+.5)*g(y-77,65)*fore)
paint([118,62,45],.31*g(y-48,4.8)*g(X-28,5)*fore)
paint([250,178,131],.18*g(y-40,5)*g(x-30,4)*fore)
paint([147,78,59],.36*g(y-112,15)*g(x-30,21)*fore)
paint([104,53,40],.22*g(y-113,7)*g(x-30,20)*fore)
paint([240,163,118],.23*g(y-92,16)*g(x-42,15)*fore)
paint([183,78,53],.24*g(y-85,20)*g(x-42,23)*fore)
paint([211,89,69],.29*g(y-74,15)*g(x,18)*fore)
paint([133,61,48],.31*g(y-66,2.7)*g(x,17)*fore)
paint([141,75,54],.25*g(y-74,6)*g(x-17,2)*fore)
paint([249,184,135],.36*g(y-96,19)*g(x,4)*fore)
rough-=32*g(x,13)*g(y-85,29)*fore
occl-=.23*g(y-115,9)*g(x-28,23)*fore
# Orbital folds, nasolabial fold, subtle forehead flex.
for q in (141,148,155):
    paint([143,76,56],.09*fore*g(x,39)*g(y-q+1.1*np.cos(X/8)+.3*fleck,.46))
for q in range(3):
    paint([132,68,42],.13*fore*g(x-50,10)*g(y-109-(q-1.4)*(x-43)*.35,.65))
paint([114,60,37],.20*g(x-17-(69-y)*.47,1.8)*g(y-56,14)*fore)
paint([122,55,37],.20*g(y-31,3.5)*g(x,16)*fore)
paint([209,133,93],.22*g(x-16,5)*g(y-93,11)*fore)
# Lid fold, warm caruncle, under-eye shelf and subtle beard-side hollow.
outer=g(x-32,14)*fore
crease=117.25+1.5*(x-31)/14-4.7*((x-30)/15)**2
paint([113,62,49],.50*outer*g(y-crease,.61))
paint([238,173,138],.42*outer*g(y-crease-1.25,1.06))
paint([145,76,56],.29*outer*g(y-102-.11*(x-31)-.015*(x-32)**2,.66))
paint([122,66,49],.41*outer*g(y-115-.06*(x-31),2.4))
paint([241,176,134],.23*outer*g(y-104-.09*(x-31),1.25))
# A tapered bed beneath individual brow hairs, with a break at the nose.
arch=sat((x-8.3)/48.7)
ridge=119.3+7.75*np.sin(1.81*arch)-3.05*arch**6+.69*arch*np.sign(X)
paint([46,29,26],.82*fore*s(6,12,x)*s(59,50,x)*g(y-ridge,4.06-1.38*arch))
# Pigment follows the actual concavity of each nasal wing. A
# narrower dark crescent sits just inside its lower rim.
wing=y-68.45-.31*(x-10)+.051*(x-10)**2
paint([138,71,51],.33*g(wing,1.84)*g(x-10,5.4)*fore)
paint([56,23,19],.78*g(wing,.99)*np.exp(-((x-10)/3.49)**4)*fore)
paint([244,166,116],.29*g(wing+1.68,.82)*g(x-10,4.8)*fore)
paint([242,165,117],.36*g(y-75,2.15)*g(x-14.3,3.6)*fore)
paint([139,69,45],.32*g(y-65+.5*g(x,3),1.45)*g(x,5)*fore)
# Extend the occluded shadow of the upper lid into the orbital corners.
lid=113.95+.02*(x-31)-.019*(x-31)**2
paint([79,45,34],.57*g(y-lid,1.57)*g(x-31,17)*fore)
paint([129,64,45],.31*g(y-lid+1.26,3.51)*g(x-32,20)*fore)
paint([141,72,48],.24*g(y-104.9-.062*(x-31)-.021*(x-32)**2,.97)*outer)
paint([102,53,41],.42*g(x-46.3,4.8)*g(y-111.3,1.07)*fore)
paint([114,58,42],.35*g(y-103-.17*(x-32),.5)*fore*g(x-39,9))
paint([131,68,39],.30*g(x-19,3.7)*g(y-110,7.8)*fore)
paint([122,65,47],.28*g(x-17+.33*(y-111),.91)*g(y-107,5.2)*fore)
paint([155,82,55],.26*g(y-94-.37*(x-36),9)*g(x-52,13.7)*fore)
paint([121,62,38],.27*g(x-18.6,1.4)*g(y-72,4.6)*fore)
paint([112,59,38],.16*fore*g(x-47,11)*g(y-75,8))
# Shape of the relaxed smirk, cupid's bow and lower vermilion.
seam=44.2+1.05*(x/27)**2+.021*X+.38*np.cos(X/4)-.33*g(x-15,5)
width=g(x,26)*s(31,24,x)
lip=fore*s(1.62,-1.35,np.abs(y-seam)-np.where(y>seam,5.25+2.22*g(x-6,4.8),7.93)*width)*s(30,22,x)
paint([120,58,43],.74*lip)
paint([203,128,100],.63*lip*s(seam+1,seam-5,y))
paint([237,167,126],.48*lip*g(y-seam+4.9,1.19)*g(x-5,7)*sat(.7+fleck*.37))
paint([121,56,40],.16*lip*g(y-seam+5,3.1)*sat(.56*fleck+.17*tone+.28*np.cos(3.24*X-.14*y+1.24*fleck)))
paint([65,23,16],.79*fore*g(y-seam,.89)*s(30,23,x))
paint([99,46,31],.59*fore*g(y-seam-.4,1.78)*g(x-25,4.2))
paint([156,86,58],.35*fore*g(y-seam-6.9,3.25)*g(x,25))
paint([117,60,44],.33*fore*g(y-32,2.63)*g(x,14))
rough-=18*lip
relief-=lip*8*np.cos(X*4+.17*y+.81*fleck)
# Stubble distribution. A cool undertone and thousands of individual hairs with
# varying growth direction underneath each cheek, around the chin and moustache.
jaw=s(65+25*s(.48,1.35,a),22+31*s(.48,1.4,a),y)
cheek=s(1.65,1.27,a)*s(.25,.78,a)*s(90,52,y-22*(a-.94))
beard=s(1.7,1.27,a)*np.maximum(jaw,cheek*.58)
beard=np.maximum(beard,s(1.62,1.38,a)*s(.95,1.2,a)*s(112,91,y))
beard=np.maximum(beard,fore*s(30,18,x)*s(67,60,y)*s(50,55,y)*(1.16-.2*g(x,3)))
beard=np.maximum(beard,fore*g(x,10)*g(y-31,4))
# The moustache softens into the same short growth as the mouth
# corners. Leave a narrow break at the lip rather than a bare halo.
beard=np.maximum(beard,fore*.73*g(x-23,5.8)*g(y-48,13))
beard=np.maximum(beard,fore*.93*g(y-54.7+.01*x*x,5.7)*s(27,16,x))
beard=np.maximum(beard,fore*.55*g(x,11)*g(y-32,4.6))
beard*=1-s(.29,.94,lip)
beard*=1-.10*g(x-12,20)*g(y-20,12)
beard*=s(0,5,y)
paint([80,65,52],beard*.355)
# Comb field mapped to polar scalp. Part goes from +X temple to the crown.
R=np.sqrt((226-y)/50)
u=R*np.sin(angle)
v=R*np.cos(angle)
def line(z):return .555-.25*(.81-z)+.045*np.sin((.81-z)*3)
partition=u-line(v)
peak=s(-.28,-.10,v)
# A fitted, low scissor taper. Keep dark mass above the helix and behind
# the ear. Only the last few millimetres of the sideburn mix into stubble.
edge=np.interp(a,[0,.18,.37,.60,.79,.90,.97,1.025,1.09,1.14,1.21,1.31,1.42,1.59,1.75,1.9,2.1,2.45,3.1416],[170,172,173,170,160,150,145,142,135,116,91,82,85,93,88,76,67,59,56]).astype('f')
border=y-edge+fleck*.27+tone*.61+.28*np.sin(27*angle)
side=s(.95,1.23,a)
fade=s(-2-side*4,5+17*side,border)**.76
fade*=1-.095*side*s(49,0,border)
# Fine short combed strokes above the ear, laid just behind vertical at the sideburn.
sideflow=(a*115+(.24+1.0*s(1.48,1.05,a))*y+.28*fleck+.65*tone)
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
hair=21+2.4*tone+2*fleck+3.1*pore+6.6*strands+stream*5.3+shine*7
clipper=side*s(162,108,y)
hair=hair*(1-.29*clipper)+clipper*(6.5+6.1*np.sin(sideflow*3)+5*pore+5.3*np.sin(sideflow*1.7))
hair=np.maximum(5,hair)
hair*=.64+.36*fade
part=g(partition+.00135*fleck,.019)*peak
cap=sat(fade*(1-.94*part))
paint(np.stack([hair*.87,hair*.91,hair*1.04],2),cap)
rough+=cap*(24+6*strands+6*stream+5*pore-12*shine)
relief+=cap*(16*strands+12*stream)-part*38
# Fade pepper and hairline wisps, using reproducible area sampling.
hairimg=image(skin)
dots=ImageDraw.Draw(hairimg,'RGBA')
def fringe(mask,count,alpha,length,comb=0.):
    ys,xs=np.nonzero(mask>0.025)
    for i in rng.integers(0,len(xs),count):
        u0=int(xs[i]);v0=int(ys[i]); amount=mask[v0,u0]
        if r.random()>amount:continue
        t=r.random()
        dx=(1 if u0>W/2 else -1)*(r.uniform(-.6,1.2)+.6)
        dy=length*r.uniform(.38,1.27)
        dx+=comb*dy*np.sign(u0-W/2)*(.52+.35*math.sin(u0*.03))
        shade=int(21+21*t)
        dots.line((u0,v0,u0+dx,v0+dy),fill=(shade,shade-4,shade-6,r.randint(*alpha)),width=r.choice([1,1,1,2]))
fringe(beard,24500,(102,207),5.85,.6)
fringe(s(-5,4,border)*s(30,0,border)*side,17000,(84,202),2.8)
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
        mm=8.3+48.7*f
        z=118.45+7.75*math.sin(1.81*f)-3.05*f**6+sign*.69*f+r.gauss(0,2.04)*(1-.65*f)
        pos=W*(.5+sign*math.asin(mm/74)/math.tau)
        h=H*(1-z/226)
        dots.line((pos,h,pos+sign*(4+f*11+r.random()*5),h-9*(1-f)+f*4+r.uniform(-2.1,2.1)),fill=(28,19,18,r.randint(82,245)),width=r.choice([1,2,2,3]))
# One reserved swatch for vertex-coloured fittings.
dots.rectangle((0,H-22,36,H-1),fill='white')
finish=image(np.stack((128+relief,rough,occl*255),2))
ImageDraw.Draw(finish).rectangle((0,H-22,36,H-1),fill=(128,142,255))
for name,im,q in [('portrait',hairimg,94),('surface',finish.resize((W//2,H//2),Image.Resampling.LANCZOS),92)]:
    im.save(dst/(name+'.webp'),quality=q,method=4)
    im.resize((im.width//2,im.height//2),Image.Resampling.LANCZOS).save(dst/(name+'-lite.webp'),quality=90,method=4)
