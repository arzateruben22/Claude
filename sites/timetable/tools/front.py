"""The shop from across the street at night (img/front.webp): the relit room behind the window of the older 3D front. That front is
front.webp as it was in commit 5d7853b1; save it as front0.png next to this file first."""
import numpy as np,cv2,os
from PIL import Image,ImageDraw,ImageFont
import relight as R
def relit(pad=230,lamps=(1,1,1,1),day=.03):
    lin=np.pad(R.lin,((pad,0),(0,0),(0,0)),mode='edge');gl=np.pad(R.glass,((pad,0),(0,0)))
    H,W=lin.shape[:2];yy,xx=np.mgrid[0:H,0:W].astype(np.float32);yy-=pad
    out=lin*np.array([.62,.74,1.])*.05
    for (x,y),k in zip(R.LAMPS,lamps):
        l2=(xx-x)**2+(yy-y)**2;E=(22500/(l2+22500))**1.05*1.5;side=np.exp(-((xx-x)/300)**2);E*=.3+.7*side
        E+=np.exp(-((xx-x-4)/165)**2)*np.exp(-((yy-520)/330)**2)*.62
        out+=lin*(1-gl*.9)[...,None]*np.array([1.,.78,.53])*(E*k)[...,None]
    g=gl[...,None];st=lin**1.15*np.array([.6,.8,1.])*day+(lin.mean(-1,keepdims=True)**2.6)*np.array([1.,.58,.26])*.3+out*.25
    out=out*(1-g)+st*g
    for x,y in R.LAMPS:
        r=np.hypot(xx-x,yy-y);b=R.smooth(34,31.6,r)[...,None];out=out*(1-b)+b*np.array([1.,.8,.52])*3.4*(.52+.48*np.sqrt(np.clip(1-r/33,0,1)))[...,None]
    return R.finish(out),pad
room,pad=relit();room=(np.clip(room,0,1)*255).astype(np.uint8)
K=.6245;rs=cv2.resize(room,None,fx=K,fy=K,interpolation=cv2.INTER_AREA).astype(np.float32)/255
base=np.array(Image.open('front0.png'),np.float32)/255;H,W=base.shape[:2]
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# dusk is over: the street is dark, and what is lit is lit by the window
lum=base.mean(-1,keepdims=True)
night=(base**1.25)*np.array([.34,.33,.40])*.72
spill=np.exp(-((xx-1163)/720)**2)*np.clip((yy-900)/60,0,1)*np.exp(-np.clip(yy-960,0,None)/130)
night+=(base**1.1)*np.array([1.,.72,.44])*(spill*.5)[...,None]
halo=np.exp(-(np.clip(np.maximum(696-xx,xx-1630),0,None)/170)**1.2)*np.exp(-(np.clip(np.maximum(228-yy,yy-800),0,None)/120)**1.2)
night+=(base**1.1)*np.array([1.,.7,.42])*(halo*.16)[...,None]
full=np.zeros((H,W,3),np.float32);x0,y0=603,int(362-pad*K)
h,w=rs.shape[:2];ya=max(0,y0);full[ya:y0+h,x0:x0+w]=rs[ya-y0:,:][:H-ya]
soft=cv2.GaussianBlur(full,(0,0),.8)
mask=np.zeros((H,W),np.float32)
def box(a,b,c,d): mask[int(b*1.5)+1:int(d*1.5)-1,int(a*1.5)+1:int(c*1.5)-1]=1
box(464,250,1087,532)
m=[464,565,571,668,674,772,778,876,882,980,986,1087]
for a,c in zip(m[::2],m[1::2]): box(a,153,c,237)
mask=cv2.GaussianBlur(mask,(0,0),.9)[...,None]
out=night*(1-mask)+soft*mask
# the street in the glass, very faint
ref=cv2.GaussianBlur(base[:, ::-1],(0,0),14)**1.4*np.array([.5,.6,.9])*.05;out+=ref*mask
# the door: the same light, further in
dm=np.zeros((H,W),np.float32);dm[int(265*1.5):int(567*1.5),int(1156*1.5):int(1264*1.5)]=1;dm[int(153*1.5):int(237*1.5),int(1141*1.5):int(1280*1.5)]=1
dm=cv2.GaussianBlur(dm,(0,0),.9)[...,None];fall=(1.05-.75*np.clip((xx-1690)/240,0,1))*(1-.55*np.clip((yy-420)/430,0,1))
door=(base**1.5)*np.array([1.,.76,.5])*(fall*.62)[...,None];out=out*(1-dm)+door*dm
# the sign on the window: the shop's own letters
L=Image.new('L',(W,H),0);d=ImageDraw.Draw(L)
import fontTools.ttLib as T
if not os.path.exists('mc.ttf'):
    f=T.TTFont('../fonts/manufacturing-consent.woff2');f.flavor=None;f.save('mc.ttf')
size=100;f=ImageFont.truetype('mc.ttf',size);bb=f.getbbox('Layover');size=int(size*760/(bb[2]-bb[0]));f=ImageFont.truetype('mc.ttf',size);bb=f.getbbox('Layover')
d.text((1163-(bb[2]+bb[0])/2,(374*1.5)-(bb[3]+bb[1])/2),'Layover',font=f,fill=255)
a=cv2.GaussianBlur(np.array(L,np.float32)/255,(0,0),.7)[...,None];edge=np.clip(cv2.GaussianBlur(a[...,0],(0,0),1.6)-a[...,0],0,1)[...,None]
wide=cv2.GaussianBlur(cv2.dilate((a[...,0]>.5).astype(np.float32),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))),(0,0),.8)[...,None]
gold=np.array([.93,.68,.33])*(.55+.45*np.clip(1-(yy-470)/190,0,1))[...,None]
out=out*(1-wide)+wide*gold;out=out*(1-a*.97)+a*.97*np.array([.016,.011,.010])
# the wet street gives the window back
line=925;src=out[:line][::-1];k=min(H-line,line);wet=np.zeros_like(out);wet[line:line+k]=src[:k]
wet=cv2.GaussianBlur(wet,(0,0),sigmaX=9,sigmaY=34);rough=.35+1.6*np.clip(base.mean(-1)-.18,0,.5)
on=(np.clip((yy-line)/30,0,1)*np.where(yy>1000,1,.35))[...,None];out+=wet*on*rough[...,None]*np.array([1.,.8,.6])*.62
# what glows, glows
b=np.clip(out-.72,0,1);out+=cv2.GaussianBlur(b,(0,0),9)*.5+cv2.GaussianBlur(b,(0,0),40)*.35
rng=np.random.default_rng(3);out+=rng.normal(0,.008,(H,W,1))
im=Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8));im.save('../img/front.webp',quality=78,method=6);im.resize((960,432),Image.LANCZOS).save('../img/front-960.webp',quality=78,method=6)
