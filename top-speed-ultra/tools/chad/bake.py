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
rad=np.interp(y,[0,9,25,40,60,90,120,165,190,210,226],[26,44,59,64,67,73,74,74,67,48,0]).astype('f')
X=rad*np.sin(angle)
x=abs(X)
pore=noise(1)
fleck=noise(4)
tone=noise(24)
grain=3.1*fleck+5.5*pore+2.24*tone+2.6*noise(86)
skin=np.array([230,164,129],dtype='f')+grain[:,:,None]
occl=np.ones((H,W),dtype='f')
relief=pore*9+fleck*6+tone*2
rough=166+fleck*5+pore*3
paint([166,91,64],.45*(1-fore*.7)*s(65,12,y))
# Dappled under-skin pigment and asymmetric beard shadow.
paint([187,91,71],.09*sat(tone*.64+.5)*g(y-77,65)*fore)
paint([118,62,45],.13*g(y-48,4.8)*g(X-28,5)*fore)
paint([250,178,131],.18*g(y-40,5)*g(x-30,4)*fore)
paint([147,78,59],.31*g(y-112,14)*g(x-30,20)*fore)
paint([104,53,40],.24*g(y-113,8)*g(x-30,20)*fore)
paint([240,163,118],.23*g(y-92,16)*g(x-42,15)*fore)
# Plane changes on the malar ridge and the ascending jaw.
paint([100,53,38],.065*fore*g(x-49,12.4)*g(y-70-.5*(x-46),11.2))
paint([248,175,131],.083*fore*g(x-48,12.2)*g(y-87-.3*(x-43),7.8))
mandible=9+.56*(x-18)
paint([88,42,31],.161*fore*s(11,35,x)*s(mandible+1.9,mandible-3.4,y))
paint([247,174,124],.082*fore*s(20,34,x)*g(y-mandible-3.55,3.84))
paint([183,78,53],.15*g(y-85,19)*g(x-42,23)*fore)
paint([211,89,69],.16*g(y-74,15)*g(x,18)*fore)
paint([133,61,48],.2*g(y-66,2.7)*g(x,17)*fore)
paint([141,75,54],.16*g(y-74,6)*g(x-17,2)*fore)
paint([249,184,135],.29*g(y-96,19)*g(X+1.2,3)*fore)
rough-=32*g(x,13)*g(y-85,29)*fore
occl-=.135*g(y-115,9)*g(x-28,23)*fore
# Orbital folds, nasolabial fold, subtle forehead flex.
for q in (137,145,151):
    paint([143,76,56],.175*fore*g(x,36)*g(y-q+.46*np.cos(X/8)+.18*fleck+.0009*X*X,.36))
for q in range(3):
    paint([132,68,42],.135*fore*g(x-48,9)*g(y-109-(q-1.68)*(x-43)*.33+.09*fleck,.48))
paint([114,60,37],.13*g(x-17-(69-y)*.47,1.8)*g(y-56,14)*fore)
# Fine interrupted diagonal skin grain on the cheeks and at the temples.
hatch=s(.32,.96,np.cos(4.25*x+2.4*y+.67*fleck+.41*tone))
paint([94,43,30],.18*hatch*sat(fleck+.53)*fore*(g(x-52,17)*g(y-84,17)+.67*g(x-54,16)*g(y-132,15)+.68*g(x-12,9)*g(y-88,15)))
paint([141,72,55],.20*fore*g(y-96-.004*(x-27)**2-.13*(x-38),.48)*g(x-36,10))
paint([111,57,47],.082*fore*g(x-48.1-.52*(y-82),5.86)*g(y-82,10.03))
paint([125,63,51],.21*fore*g(x-18-.46*(y-112),.8)*g(y-110,5.2))
paint([103,53,33],.19*g(y-31,3.4)*g(x,15)*fore)
paint([209,133,93],.22*g(x-16,5)*g(y-93,11)*fore)
# Lid fold, warm caruncle, under-eye shelf and subtle beard-side hollow.
outer=g(x-32,14)*fore
crease=116.42+1.43*(x-31)/14-4.53*((x-30)/16)**2
paint([72,39,33],.47*outer*g(y-crease,.64))
paint([89,45,33],.26*outer*g(y-114.2,2.19))
paint([76,38,24],.26*g(x-17,.7)*g(y-109,3.9)*fore)
paint([238,173,138],.42*outer*g(y-crease-1.25,1.06))
paint([145,76,56],.29*outer*g(y-102-.11*(x-31)-.015*(x-32)**2,.66))
paint([122,66,49],.25*outer*g(y-115-.06*(x-31),2.4))
paint([241,176,134],.23*outer*g(y-104-.09*(x-31),1.25))
# Warm light along the lower lid, with a broken crescent in the socket.
paint([115,60,46],.24*fore*g(y-104+.1*fleck-.16*(x-31)-.016*(x-31)**2,.85)*g(x-35,11))
paint([112,60,46],.13*fore*g(y-100.3+.13*fleck-.12*(x-31)-.018*(x-31)**2,.51)*g(x-39,9))
paint([134,68,47],.20*fore*g(y-113,7.8)*g(x-45,8.4))
paint([177,90,67],.12*fore*g(y-80,10)*g(x-26,12))
paint([111,63,43],.19*fore*g(y-64-.35*(x-47),14)*g(x-53,12))
paint([248,186,139],.16*fore*g(y-135,18)*g(x-21,19))
# A tapered bed beneath individual brow hairs, with a break at the nose.
def brow(f,side):
    # Shift the crest towards the outside. The inner brow descends to
    # a fine point at the nose while the tail breaks over the temple.
    return 115.95+7.33*np.sin(1.92*f)-2.84*f**7+side*(1.82*f-.92*f*f+.21)
arch=sat((x-8.1)/48.7)
ridge=brow(arch,np.sign(X))
paint([37,20,18],.94*fore*s(8.45,14,x)*s(54.7,48,x)*g(y-ridge,3.83-1.17*arch))
# Pigment follows the actual concavity of each nasal wing. A
# narrower dark crescent sits just inside its lower rim.
wing=y-68.48-.39*(x-10)+.05*(x-10)**2
paint([114,55,41],.24*g((x-13.2)**2+.89*(y-72.7)**2-36,14.2)*s(13,19,x)*fore)
paint([138,71,51],.38*g(wing,1.84)*g(x-10,5.4)*fore)
paint([45,19,17],.93*g(wing,1.08)*np.exp(-((x-10.78)/4.19)**4)*fore)
paint([244,166,116],.23*g(wing+1.75,.89)*g(x-10.6,5.1)*fore)
paint([242,165,117],.26*g(y-74.8,2.42)*g(x-14.3,3.7)*fore)
paint([139,69,45],.32*g(y-65+.5*g(x,3),1.45)*g(x,5)*fore)
# Extend the occluded shadow of the upper lid into the orbital corners.
lid=113.38+.029*(x-31)-.019*(x-31)**2
paint([79,45,34],.38*g(y-lid,1.4)*g(x-31,17)*fore)
paint([129,64,45],.23*g(y-lid+1.26,3.51)*g(x-32,20)*fore)
paint([141,72,48],.24*g(y-104.9-.062*(x-31)-.021*(x-32)**2,.97)*outer)
paint([102,53,41],.23*g(x-46.3,4.8)*g(y-111.3,1.07)*fore)
paint([114,58,42],.35*g(y-103-.17*(x-32),.5)*fore*g(x-39,9))
paint([131,68,39],.30*g(x-19,3.7)*g(y-110,7.8)*fore)
paint([122,65,47],.28*g(x-17+.33*(y-111),.91)*g(y-107,5.2)*fore)
paint([155,82,55],.08*g(y-94-.37*(x-36),9)*g(x-52,13.7)*fore)
paint([121,62,38],.27*g(x-18.6,1.4)*g(y-72,4.6)*fore)
paint([112,59,38],.035*fore*g(x-47,11)*g(y-75,8))
# Fine folds break towards the inner brow. Follow the plane of the
# cheekbone and the shadow at the bridge instead of drawing a ring.
paint([98,42,34],.33*fore*g(x-7.6-.33*(y-122),.58)*g(y-122,5.3))
paint([128,63,46],.26*fore*g(x-10-.48*(y-121),.85)*g(y-121,6.8))
paint([117,61,43],.18*fore*g(x-9.1+.065*(y-99),2.28)*g(y-101,14.2))
paint([102,50,37],.19*fore*g(y-103.4-.012*(x-30)**2-.085*(x-30)+.08*fleck,.55)*g(x-34,13.4))
paint([103,49,35],.24*fore*g(y-115.6-.105*(x-30)+.023*(x-30)**2,.52)*g(x-32,15))
paint([75,31,24],.26*fore*g(y-110.8+.13*(x-44),.98)*g(x-46,3.8))
paint([109,45,25],.08*fore*g(x-48-.5*(y-80),10.5)*g(y-76,12))
paint([245,175,132],.26*fore*g(x-49,10)*g(y-90-.4*(x-48),7.3))
paint([92,47,38],.22*fore*g(x-18.8-(69-y)*.52+.06*fleck,.62)*g(y-57,10))
paint([96,43,32],.36*fore*g(x-15.1+.65*(y-70)+.075*(y-70)**2-.08*fleck,.58)*g(y-70,4))
paint([126,62,40],.23*fore*g(x-4,1.05)*g(y-60,4.9))
# Shape of the relaxed smirk, cupid's bow and lower vermilion.
seam=44.2+1.05*(x/27)**2+.021*X+.38*np.cos(X/4)-.33*g(x-15,5)
width=g(x,28.6)*s(34,26,x)
lip=fore*s(1.62,-1.35,np.abs(y-seam)-np.where(y>seam,4.52+2.67*g(x-5.7,4.25),9.25)*width)*s(31,23,x)
paint([124,52,41],.81*lip)
paint([224,147,117],.91*lip*s(seam+1,seam-5,y))
paint([249,185,145],.65*lip*g(y-seam+5.12,1.31)*g(x-5,7)*sat(.7+fleck*.37))
paint([121,56,40],.16*lip*g(y-seam+5,3.1)*sat(.56*fleck+.17*tone+.28*np.cos(3.24*X-.14*y+1.24*fleck)))
paint([52,17,14],.93*fore*g(y-seam,.79)*s(30,24.9,x))
paint([75,31,23],.64*fore*g(y-seam-.4,1.51)*g(x-26.9,2.56))
# Two fine horizontal folds catch the raking light above the brow.
for mid,span in [(138.,25.),(144.,18.)]:
    fold=y-mid-.071*X-.79*np.sin(.21*X+.017*mid)-.15*fleck
    paint([109,54,39],.19*fore*g(X+3,span)*g(fold,.38))
    paint([254,180,126],.13*fore*g(X+3,span)*g(fold+.64,.48))
paint([156,86,58],.35*fore*g(y-seam-6.9,3.25)*g(x,25))
paint([82,40,29],.44*fore*g(y-seam-.58,1.7)*g(x-27.1,1.62))
paint([99,44,31],.19*fore*g(x-27.9+.45*(y-48)+.08*fleck,.65)*g(y-48,3.51)*s(-33,18,X))
paint([241,160,124],.27*fore*g(x-27.9,3)*g(y-42,2.5))
paint([101,49,37],.28*fore*g(y-31.5,2.72)*g(x,14))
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
# A lighter cheek with an uneven weight of growth along the mandible.
beard*=1-.4*g(x-13,17)*g(y-20,10)-.29*g(y-66,22)*g(x-41,19)
beard*=1+.18*tone+.13*fleck
beard*=1-.31*g(x,3.2)*g(y-57,6)
beard=np.maximum(beard,.85*fore*g(y-57.25+.006*x*x,3.1)*s(28,16,x)*(1-.5*g(x,3)))
beard*=s(0,4,y)*(1-.22*s(13,29,x)*s(mandible+3,mandible-5,y))
beard*=1-.31*g(y-46,9)*g(x-39,13)
beard=np.maximum(beard,.89*fore*g(y-54.8+.009*x*x,3.4)*s(26,19,x)*(1-.3*g(x,3)))
paint([69,54,45],beard*.193)
# Comb field mapped to polar scalp. Part goes from +X temple to the crown.
R=np.sqrt((226-y)/50)
u=R*np.sin(angle)
v=R*np.cos(angle)
def line(z):return .555-.25*(.81-z)+.045*np.sin((.81-z)*3)
partition=u-line(v)
peak=s(-.28,-.10,v)
# A fitted, low scissor taper. Keep dark mass above the helix and behind
# the ear. Only the last few millimetres of the sideburn mix into stubble.
edge=np.interp(a,[0,.18,.37,.60,.79,.90,.97,1.025,1.09,1.14,1.21,1.31,1.42,1.59,1.75,1.9,2.1,2.45,3.1416],[163,166,169,170,164,154,146,139,129,113,93,81,84,93,88,76,67,59,56]).astype('f')
border=y-edge+fleck*.27+tone*.61+.28*np.sin(27*angle)
side=s(.95,1.23,a)
# Leave a scissor taper behind the ear, then blend into short hair
# at the occipital ridge where the back of the neck meets the scalp.
back=s(1.74,2.7,a)
fade=s(-2-side*4,5+17*side+8*back,border-2.23*back)**.8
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
part=g(partition+.0023*fleck+.002*tone,.016)*peak
cap=sat(fade*(1-.63*part))
paint(np.stack([hair*.87,hair*.91,hair*1.04],2),cap)
rough+=cap*(24+6*strands+6*stream+5*pore-12*shine)
relief+=cap*(16*strands+12*stream)-part*38
# Reserve a separate island for the locks. Hold these fields until
# the skin and short hair are finished, including the left rear scalp.
# Stroke width varies across a lock and the sheen travels along its length.
# No separate image, draw pass, or transparent layers.
cross=(angle+np.pi)*W/(2*np.pi)
length=(y-98)/73
band=s(10,40,cross)*s(420,374,cross)*s(89,99,y)*s(180,170,y)
# Lines follow the local fibre direction. Shift the centre of each band
# along the lock instead of painting the same flash across every strand.
phase=cross+2.82*np.sin(4.1*length+cross*.031)+1.53*np.sin(8*length+cross*.062)+.076*fleck
sweep=phase+.8*np.sin(.156*phase+length*3)
ridges=.48+.28*np.cos(.143*sweep+1.32*np.sin(.062*sweep))+.24*np.cos(.317*phase)
fibres=.48+.26*np.cos(phase*1.84+.6*np.sin(.68*phase))+.16*np.cos(.87*sweep)+.10*np.cos(2.73*sweep)
wisp=s(.55,.99,np.cos(phase*.71+2.3*np.sin(phase*.253)+.62*length))
light=.366+.13*np.sin(cross*.066)+.053*np.cos(phase*.232)
gloss=g(length-light,.174)+.58*g(length-.76-.106*np.sin(.043*sweep),.093)
tone=3.8+8.9*ridges+10*fibres+1.65*pore+gloss*(43*ridges+42*fibres-9)
tone+=wisp*(g(length-.44-.19*np.cos(.049*sweep),.28)*42+9)
wave=image(np.stack((tone*.968,tone*.896,tone*.982+1.48),2))
wave_finish=image(np.stack((92+58*fibres+21*ridges+24*wisp,195-36*ridges-20*fibres-18*wisp,occl*255),2))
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
        dy=length*r.uniform(.57,1.35)
        # Upper lip fans outwards. Chin strokes grow more vertically.
        if comb:
            lip_line=H*(1-51/226)
            direction=1.06 if v0<lip_line else .58-.98*sat((abs(u0-W/2)-74)/170)
            dx+=comb*dy*np.sign(u0-W/2)*(direction+.16*math.sin(u0*.03))
        shade=int(21+21*t)
        dots.line((u0,v0,u0+dx,v0+dy),fill=(shade,shade-4,shade-6,r.randint(*alpha)),width=r.choice([1,1,1,1] if comb else [1,1,1,2]))
fringe(beard,19500,(81,176),9.56,.72)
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
    for j in range(562):
        f=r.random()
        mm=9.25+44.68*f+r.uniform(-1.8,1.55)*(1-f)
        z=brow(f,sign)-.46+r.gauss(0,1.26)*(1-.46*f)
        pos=W*(.5+sign*math.asin(mm/74)/math.tau)
        h=H*(1-z/226)
        dots.line((pos,h,pos+sign*(.7+f*14+r.random()*6),h-10.1*(1-f)+f*2.8+r.uniform(-3.2,2.3)),fill=(28,19,18,r.randint(82,245)),width=r.choice([1,2,2,3]))
# Tapered curved brush marks in the same millimetres as the sculpt. Project
# each point into the head's UVs before rasterising, so the ends follow the
# curvature at the temples and jaw. Supersample only the facial region.
def facial_detail(atlas):
    pen=random.Random(1435)
    area=(580,221,1468,1024)
    scale=3
    def enlarge(im):
        return im.resize((scale*im.width,scale*im.height),Image.Resampling.BICUBIC)
    base=atlas.crop(area)
    field=enlarge(base)
    brush=ImageDraw.Draw(field,'RGBA')
    def point(x,h):
        row=min(H-1,max(0,int(H*(1-h/226))))
        longitude=math.asin(max(-.965,min(.965,x/rad[row,0])))
        return ((W*(.5+longitude/math.tau)-area[0])*scale,(H*(1-h/226)-area[1])*scale)
    def line(start,bend,end,width,alpha,color=(48,20,17)):
        n=12
        rail=[]
        for i in range(n+1):
            t=i/n
            rail.append(point(*((1-t)**2*p+2*(1-t)*t*q+t*t*r for p,q,r in zip(start,bend,end))))
        left,right=[],[]
        for i,(px,py) in enumerate(rail):
            ax,ay=rail[max(i-1,0)]
            bx,by=rail[min(i+1,n)]
            w=.5*width*scale*H/226*math.sin(math.pi*i/n)**.59/max(.001,math.hypot(bx-ax,by-ay))
            dx,dy=(by-ay)*w,(ax-bx)*w
            left.append((px+dx,py+dy))
            right.append((px-dx,py-dy))
        brush.polygon(left+right[::-1],(*color,alpha))
    for side in [-1,1]:
        def mark(a,b,c,width,alpha,color=(48,20,17)):
            line((a[0]*side,a[1]),(b[0]*side,b[1]),(c[0]*side,c[1]),width,alpha,color)
        # The lower rim breaks before the inner corner. The outer lid
        # turns into a short fan at the far end of the orbital ridge.
        mark((15,109),(22,120.1),(35,116.5),.55,111)
        mark((23,115.7),(34,120.4),(47,111.3),.61,105)
        mark((14,110),(17,107),(22,105),.6,123)
        mark((44,110.6),(47.1,112.6),(48.3,111.6),.74,124)
        mark((44.5,110.6),(47.7,110.1),(52.7,108.2),.61,126)
        mark((41,107),(44,106.7),(50,103.8),.56,107)
        mark((19.7,104.7),(30,99.8),(43.8,107.6),.44,92)
        mark((25,101),(35,99.6),(40,103.4),.36,64)
        mark((23,104.7),(35,101.8),(43.6,108.1),.67,122,(255,190,141))
        mark((35,98.6),(44,101.6),(46,105.3),.41,74)
        mark((12,117),(10,121),(13.7,125.4),.53,103)
        mark((9,117),(6.7,121),(10,126+side),.41,118)
        mark((6.72,118.6),(5.1,121),(4.4,123.2),.37,66)
        # The wings curl back behind the nose. Break the contour at
        # the light on the tip, then pick it up at the philtrum.
        mark((13.8,77.9),(20.9,77.2),(18.8,71.2),.48,89)
        mark((19.3,73.6),(19,69.5),(12.9,68.6),.47,98)
        mark((14.9,67.6),(13.6,71.4),(6.8,66.9),.78,144)
        mark((14.1,67),(8,67.3),(5,64.6),.55,98)
        mark((8.4,66.6),(4,62.2),(.57,63.3),.51,73)
        mark((8.6,68),(11.5,66.6),(14,67.6),.65,127,(253,176,105))
        mark((17,65),(24,59),(27,51),.55,84)
        mark((27.3,50.1),(30,47.6),(28.5,44+side),.45,107)
        mark((26,47+side),(28.3,46+side),(28.6,45),.73,126)
        mark((8,32.8),(2,30.6),(-4,31.7),.5,121)
        # Short tapered hatching follows the cheek, not the screen.
        for j in range(15):
            u=36+j*.83
            h=90+.64*(u-42)+pen.uniform(-2.5,1)
            d=pen.uniform(2,8)
            mark((u,h),(u+.48*d,h-.43*d),(u+.81*d,h-d),pen.uniform(.18,.35),pen.randint(38,102))
        # Brow roots stand upright then turn into overlapping bundles.
        # A lower, straighter peak on one side carries the half smile.
        for j in range(220):
            f=pen.random()
            u=8.42+44.52*f
            h=brow(f,side)+pen.uniform(-2.74,1.27)*(1-.59*f)
            dh=pen.uniform(1.48,4.41)*(1-f)-f**3*4.1
            du=pen.uniform(3.5,7.6)*min(1,f*4)+pen.uniform(-.64,2.24)*(1-f)
            mark((u,h),(u+du*.23,h+dh*.71+1.26),(u+du,h+dh),pen.uniform(.24,.55),pen.randint(108,235),(22,12,14))
        # Distinct outward fans either side of the philtrum.
        for j in range(67):
            u=pen.uniform(1.1,25.8)
            h=pen.gauss(56.8,1.44)-.0094*u*u
            d=pen.uniform(1.4,3.82)
            mark((u,h),(u+d*.69,h-.84),(u+d,h-d*.96),pen.uniform(.17,.45),pen.randint(77,176),(36,24,21))
    line((-15,112),(-8.2,109),(-9.35,99),.55,53)
    line((-9.6,88),(-10.1,83),(-12.1,80),.42,59)
    line((-13.1,78),(-15.1,73.1),(-11.3,72.7),.52,74)
    line((-10,75),(-7,79),(-3,76.8),1.2,124,(255,194,122))
    line((-24,45.1),(-11,42.8),(-3,44.6),1.2,195)
    line((-5,44.7),(.2,43.7),(5.4,44.5),.88,207)
    line((4,44.2),(15,43),(26,46),1.1,189)
    line((-10,38),(-4,36.8),(1,38.3),.83,111,(255,199,166))
    # Subtract the unpainted resample to preserve the original skin
    # texture at every texel beyond a brush footprint.
    def reduce(im):
        return np.asarray(im.resize(base.size,Image.Resampling.LANCZOS),dtype='i')
    diff=reduce(field)-reduce(enlarge(base))
    atlas.paste(image(np.asarray(base)+diff),area)
facial_detail(hairimg)
# Pack the rear meridians into the interval to the right of the
# lock swatch, without moving the face or the front part line. Keep
# enough gutter for bilinear filtering at both texture resolutions.
def pack(im,strands):
    scalp=im.crop((0,0,562,H)).resize((346,H),Image.Resampling.LANCZOS)
    im.paste(scalp,(216,0))
    im.paste(scalp.crop((0,0,1,H)).resize((6,H)),(210,0))
    tile=strands.crop((0,0,420,H)).resize((210,H),Image.Resampling.LANCZOS)
    mask=image(band[:,:420]*255).resize((210,H),Image.Resampling.LANCZOS)
    im.paste(tile,(0,0),mask)
pack(hairimg,wave)
# One reserved swatch for vertex-coloured fittings.
dots.rectangle((0,H-22,36,H-1),fill='white')
finish=image(np.stack((128+relief,rough,occl*255),2))
pack(finish,wave_finish)
ImageDraw.Draw(finish).rectangle((0,H-22,36,H-1),fill=(128,142,255))
# The eye shares the skin material. The master reserves a hidden area under
# the nape for one moving iris. Its origin, scale and padding are in sculpt.ts.
iy,ix=np.mgrid[0:100,0:174].astype('f')
dx=(ix+.5-87)/3.78
dy=(49.5-iy)/3.78
distance=np.hypot(dx,dy)
angle=np.arctan2(dy,dx)
# Radiating crypts and a softly scalloped collarette around the pupil.
fibres=angle+.026*np.sin(17*angle+.8*distance)+.039*np.sin(7*angle-1.1*distance)
rays=np.sin(fibres*44)+.71*np.sin(fibres*81+.33*distance)+.44*np.cos(fibres*131)
collar=2.98+.24*np.sin(angle*8)+.18*np.cos(angle*19)
ring=.72+.14*rays+.16*np.sin(distance*4+np.sin(angle*14))+.2*g(distance-collar,.25)
light=(.81-.21*np.tanh(dy/2))*ring*s(5.02,4.05,distance)
blue=np.array([16,24,36])+light[:,:,None]*np.array([90,124,161])
blue+=g(distance-collar,.42)[:,:,None]*np.array([15,12,5])
blue=blue+(np.array([8,10,16])-blue)*s(2.37,2.11,distance)[:,:,None]
sclera=np.array([216,199,191])-s(6.5,19,distance)[:,:,None]*np.array([28,37,37])
eye=sclera+(blue-sclera)*s(5.25,4.97,distance)[:,:,None]
eye+=g(dx+1.45,2.58)[:,:,None]*g(dy-1.6,.99)[:,:,None]*np.array([25,27,32])
catch=s(.85,.3,np.hypot(dx+1.55,dy+.31))+.46*s(.76,.12,np.hypot(dx-2.12,dy+1.05))
eye+=(np.array([253,250,244])-eye)*catch[:,:,None]
hairimg.paste(image(eye),(41,H-100))
ImageDraw.Draw(finish).rectangle((41,H-100,214,H-1),fill=(128,158,255))
for name,im,q in [('portrait',hairimg,94),('surface',finish.resize((W//2,H//2),Image.Resampling.LANCZOS),92)]:
    im.save(dst/(name+'.webp'),quality=q,method=4)
    im.resize((im.width//2,im.height//2),Image.Resampling.LANCZOS).save(dst/(name+'-lite.webp'),quality=90,method=4)
