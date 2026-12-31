# Chad's hands out of the owner's picture. Needs opencv-python-headless and scipy. HP = a work folder holding panel.png,
# the sheet's crop (0,34)-(557,314). Run cut.py (the masks), then skin.py (the skin with its light taken down).
import os, sys; F=os.environ['HP']
import sys; sys.path.insert(0,F+'/py')
import cv2, numpy as np
from scipy import ndimage as nd
K=4; z=np.load(F+'/cut.npz'); up,full,cuff,watch,ring,hand,mh=[z[k].astype(np.float32) for k in ('up','full','cuff','watch','ring','hand','mh')]
H,W=full.shape; B=lambda x,s:cv2.GaussianBlur(x.astype(np.float32),(0,0),s)
lin=(up/255.)**2.2; lin=np.maximum(lin,.004)
dil=lambda m,r:cv2.dilate((m>.3).astype(np.uint8),cv2.getStructuringElement(2,(2*r+1,2*r+1)))>0
low=np.zeros_like(watch); cv2.fillPoly(low,[np.int32(np.array([(40,190),(84,188),(102,200),(96,224),(80,206),(60,196),(40,197)])*K)],1.); watch=np.maximum(watch,low)
inside=nd.distance_transform_edt(full>.5)
skin=(mh>.5)&(inside>6)&~dil(cuff,5)&~dil(watch,7)&~dil(ring,3)
white=(cuff>.5)&(inside>5)&(nd.distance_transform_edt(cuff>.5)>5)&~dil(watch,4)
TONE=(np.array([0xed,0xb0,0x8f])/255.)**2.2*.84
def even(m,tone,s1,k1,s2,k2,kc):
    L=np.log(lin); w=m.astype(np.float32); Y=L@np.array([.3,.55,.15],np.float32)
    lo=lambda x,s:B(x*w,s)/np.maximum(B(w,s),1e-4)
    big=lo(Y,s1); mid=lo(Y-big,s2); mean=(Y*w).sum()/w.sum()
    o=L-(k1*(big-mean)+k2*mid)[...,None]
    C=o-(o@np.array([.3,.55,.15],np.float32))[...,None]; CL=np.stack([lo(C[...,i],s1) for i in range(3)],-1); cm=np.array([(C[...,i]*w).sum()/w.sum() for i in range(3)])
    o=o-kc*(CL-cm); m0=np.array([(o[...,i]*w).sum()/w.sum() for i in range(3)]); return np.exp(o-m0+np.log(tone))
def outward(img,m):
    """every point outside takes the skin as far inside the edge as it is outside it"""
    dd,(iy,ix)=nd.distance_transform_edt(~m,return_indices=True); yy,xx=np.mgrid[:H,:W]; ry,rx=2*iy-yy,2*ix-xx
    ry=np.clip(ry,0,H-1); rx=np.clip(rx,0,W-1); ok=m[ry,rx]; ry=np.where(ok,ry,iy); rx=np.where(ok,rx,ix)
    f=img[ry,rx]; w=m.astype(np.float32); s=np.stack([B(img[...,i]*w,24) for i in range(3)],-1)/np.maximum(B(w,24),1e-5)[...,None]
    far=np.clip((dd-10)/40,0,1)[...,None]; near=np.stack([B(f[...,i],1.5) for i in range(3)],-1); return np.where(m[...,None],img,f*(1-far)+near*far)
S=even(skin,TONE,17*K,.66,5*K,.12,.5)
nxt=dil(cuff,7)|dil(ring,3)
# the watch's place: the other hand's wrist, turned over, laid along this arm (panel px)
dst=np.float32([(53,146),(122,177),(94,222),(24,202)])*K; src=np.float32([(499,134),(421,172),(449.5,193.5),(505,171.5)])*K
base=outward(S,skin); M=cv2.getPerspectiveTransform(src,dst); pat=cv2.warpPerspective(base.astype(np.float32),M,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT); ps=np.stack([B(pat[...,i],7*K) for i in range(3)],-1); pm=np.stack([B(pat[...,i],1.1*K) for i in range(3)],-1); pat=ps*(.55+.45*pm/ps)*(pat/pm)
left=np.zeros((H,W),bool); left[:,:W//2]=1
wm=(dil(watch,8)&left).astype(np.float32); wm=np.clip(B(wm,3.5),0,1)[...,None]
ok2=skin|(dil(ring,3)&(mh>.5)&(inside>6))|((dil(watch,7)&left)&(hand>.5)&(inside>6)&~dil(cuff,5))
base=base*(1-wm)+pat*wm
rw=skin.astype(np.float32); rs=np.stack([B(S[...,i]*rw,2.6*K)/np.maximum(B(rw,2.6*K),1e-4) for i in range(3)],-1); rm=np.clip(B(dil(ring,5).astype(np.float32),3),0,1)[...,None]; base=base*(1-rm)+rs*rm
# colours meet where the patch does
w=skin.astype(np.float32); lo=np.stack([B(S[...,i]*w,40)/np.maximum(B(w,40),1e-4) for i in range(3)],-1); pl=np.stack([B(base[...,i],40) for i in range(3)],-1); base=base*(1-wm*.6)+base*np.clip(lo/pl,.8,1.25)*wm*.6
sk=outward(base,ok2)
C=even(white,np.array([.80,.80,.80]),12*K,.85,4*K,.4,.8); C=outward(C,white)
# fine skin the picture is too small for: furrows, pores and a few hairs that lie as the hand's own do
rng=np.random.default_rng(7); n=rng.standard_normal((H,W)).astype(np.float32); hp=lambda s0,s1:(lambda q:q/q.std())(B(n,s0)-B(n,s1))
cell=hp(1.1,2.6); pore=np.clip(-hp(.8,1.7)-1.5,0,2); big=hp(5,14)
fine=1+.020*cell-.05*pore+.012*big
hair=np.zeros((H,W),np.float32); gx=cv2.Sobel(B(sk.sum(-1),3),cv2.CV_32F,1,0); 
for side in (0,1):
    for _ in range(520):
        x=rng.uniform(48,150) if side==0 else rng.uniform(405,505); y=rng.uniform(98,214)
        u=(x if side==0 else 556-x); dens=np.exp(-((u-(88 if y<165 else 70))/36)**2)*np.clip((y-96)/45,.1,1)
        if rng.random()>dens: continue
        # (away from the thumb and up the hand)
        t=np.deg2rad(rng.normal(-30 if y>140 else -50,11)); dx,dy=-np.cos(t),-np.sin(t)*-1; dx,dy=(-abs(np.cos(t)) if side==0 else abs(np.cos(t))),abs(np.sin(t))*1
        l=rng.uniform(4,9); b=rng.normal(0,.45); p=[(x+dx*l*s-dy*b*s*(1-s)*2,y+dy*l*s+dx*b*s*(1-s)*2) for s in np.linspace(0,1,7)]
        h=np.zeros((int(26*K),int(26*K)),np.float32); ox,oy=int((x-13)*K),int((y-13)*K)
        if oy<0 or ox<0 or oy+h.shape[0]>H or ox+h.shape[1]>W: continue
        cv2.polylines(h,[np.round((np.array(p)*K-(ox,oy))*16).astype(np.int32)],False,1.,1,cv2.LINE_AA,4); q=hair[oy:oy+h.shape[0],ox:ox+h.shape[1]]; np.maximum(q,h*rng.uniform(.25,.75),out=q)
hair=B(hair,.55)*.5; sk=sk*fine[...,None]; sk=sk*(1-hair[...,None])+np.array([.10,.055,.03])*hair[...,None]
cm=B((cuff>.5).astype(np.float32),1.2)[...,None]
# off the hand the cuff's side stays cuff, the skin's skin
ds=nd.distance_transform_edt(~((mh>.5)&(cuff<.5))); dc=nd.distance_transform_edt(~(cuff>.5)); off=(full<.5); cm=np.clip((ds-dc)/3+.5,0,1)[...,None]; cm=np.clip(B(cm[...,0],1.3),0,1)[...,None]
o=sk*(1-cm)+C*cm; o8=(np.clip(o,0,1)**(1/2.2)*255).round().astype(np.uint8)
cv2.imwrite(F+'/chad-skin.png',o8[...,::-1])
m=full[...,None]; g=np.array([60,120,160],float); v=o8*m+g*(1-m); u0=up*m+g*(1-m)
f=lambda q:np.hstack([q[45*K:245*K,10*K:185*K],q[45*K:245*K,372*K:535*K]])
cv2.imwrite(F+'/skinview.png',np.vstack([f(u0),f(v)])[...,::-1])
q=(o8*m+g*(1-m)); cv2.imwrite(F+'/skinz.png',np.hstack([q[52*K:130*K,60*K:180*K],q[150*K:228*K,18*K:138*K]])[...,::-1]); print(o8[skin].mean(0),np.percentile(o8[skin],[1,99],axis=0))
