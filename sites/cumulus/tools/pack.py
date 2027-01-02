# from the renders to the pictures the page loads
import numpy as np,sys,OpenEXR
from PIL import Image
from scipy import ndimage as N
P='work/'; OUT='../img/'
def exr(n):
    f=OpenEXR.File(P+n); ch=f.channels(); 
    for k in ('RGB','RGBA'):
        if k in ch: return np.asarray(ch[k].pixels)[...,:3].astype(np.float32)
    return np.stack([np.asarray(ch[c].pixels) for c in 'RGB'],-1).astype(np.float32)
def srgb(x): x=np.clip(x,0,1); return x**(1/2.2)
def squash(x): x=np.maximum(x,0); return srgb(x/(1+x))          # light can be brighter than 1
import os
B=exr('black2.exr' if os.path.exists(P+'black2.exr') else 'black.exr'); print('black',B.shape,np.percentile(B,[1,50,99,99.9]))
Image.fromarray((squash(B)*255+.5).astype('u1')).save(P+'base.png')
try:
    W=exr('white.exr'); T=np.clip(W-exr('black.exr'),0,None); print('tint',np.percentile(T,[1,50,99,99.9])); t=T.mean(-1); Image.fromarray((squash(t)*255+.5).astype('u1')).save(P+'tint.png')
except Exception as e: print('no white yet',e)
M={k:np.asarray(v.pixels).astype(np.float32) for p in OpenEXR.File(P+'big.exr').parts for k,v in p.channels.items()}; print(list(M))
three=lambda s: np.stack([M['ViewLayer.%s.%s'%(s,c)] for c in 'XYZ'],-1)
nrm=three('Normal'); pos=three('Position'); idx=np.rint(M[[k for k in M if 'ndex' in k or 'IndexOB' in k][0]]).astype(int); idx[M['ViewLayer.Combined'][...,3]<.5]=0
H,W_=idx.shape; print(H,W_,np.bincount(idx.ravel().clip(0,9)))
# mirrored: what a straight look down sees under the ceiling, 3.6 m up. Picture x to the right is -X of the world
n=nrm/np.maximum(np.linalg.norm(nrm,axis=-1,keepdims=True),1e-6); nz=np.clip(n[...,2],0,1); up=2*nz*nz-1
X=-(pos[...,0]+(3.6-pos[...,2])/np.where(up>.02,up,.02)*2*nz*n[...,0]); car=idx>0
F=.04+.96*(1-nz)**5; F=np.where(idx==1,F*1.25,np.where(idx==3,F*1.1,np.where(idx==2,F*.9,np.where(idx==6,F*1.0,0)))); F*=np.clip((up-.02)*6,0,1)
def down(x,w=520):  # an average, by area
    h=w*2; y=N.zoom(N.uniform_filter(x,H/h),(h/H,w/W_),order=1); return y
# only the right half: the car is the same on both sides. 11 bits are enough for a soft lamp
GH=780; step=H/GH; yy=(np.arange(GH)*step+step/2).astype(int); xx=(np.arange(GH//2)*step+step/2).astype(int)
Xs=X[yy][:,xx]; cs=car[yy][:,xx]; Fs=N.zoom(N.uniform_filter(F,step),(GH/H,GH/2/W_),order=1)
g=Xs*1.02/(2.4+np.abs(Xs)); mir=-g[:,::-1]; ok=cs&cs[:,::-1]&(np.abs(g)<.8); print('both sides the same? median difference',np.median(np.abs(g-mir)[ok]))
fq=np.sqrt(np.clip(Fs,0,1)); g=np.where(cs&(fq>.1),np.clip(g,-.94,.94),0)[:,GH//4:]; fq=fq[:,GH//4:]
v=np.rint((g*.5+.5)*2047).astype(np.uint32); o=np.stack([v>>3,(v&7)<<5,(np.rint(fq*31)).astype(np.uint32)<<3],-1).astype('u1'); Image.fromarray(o).save(OUT+'glide.webp',lossless=True,method=6,exact=True)
# foam, four grey pictures in a row
d=np.load(P+'foam.npz'); size=(512,1024); g8=lambda a: np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('u1')).resize(size,3))
T=g8(d['T']); own=np.asarray(Image.open(P+'fr4.png').convert('L')).astype(float)/255; own=own/np.percentile(own[np.asarray(Image.fromarray((d['T']*255).astype('u1')).resize((520,1040)))>128],94); own=.45*own+.35*N.gaussian_filter(own,2.2)+.20*N.gaussian_filter(own,7); cm=np.asarray(Image.fromarray((d['T']*255).astype('u1')).resize((520,1040)))>150; lo,hi=np.percentile(own[cm],[1.5,90]); print('own',lo,hi); own=g8(np.clip((own-lo)/(hi-lo),0,1)**1.15)
L=B[...,1]; fl=L/np.percentile(L[~car],75); fl=np.where(car,0,fl); hole=N.distance_transform_edt(car,return_distances=False,return_indices=True); fl=fl[tuple(hole)]; fl=N.gaussian_filter(fl,3); dist=N.distance_transform_edt(~car)*5.2/H; fl=fl*(1-.40*np.exp(-dist/.055)-.14*np.exp(-dist/.25)); sh=g8(fl)
m=np.asarray(Image.fromarray((car*255).astype('u1')).resize(size,1 if False else Image.BOX))
at=np.concatenate([T,own,sh,m],1); Image.fromarray(at).save(P+'foam-atlas.png'); Image.fromarray(at).save(OUT+'foam.webp',quality=74,method=6)
b=Image.open(P+'base.png'); b.save(OUT+'base.webp',quality=86,method=6)
import os
if os.path.exists(P+'tint.png'): Image.open(P+'tint.png').convert('L').save(OUT+'tint.webp',quality=84,method=6)
for f in sorted(os.listdir(OUT)): print(f,os.path.getsize(OUT+f)//1024,'KB')
