"""python3 pack.py bg|car <angle> [car]: the small WebP files"""
import sys,os,glob
import numpy as np
from PIL import Image,ImageFilter
B='/tmp/hero';O=B+'/art';os.makedirs(O,exist_ok=True)
SUB,FR,MIX,BW,BH=6,36,4,656,400
def im(p,m='RGB'): return np.asarray(Image.open(p).convert(m)).astype(np.float32)/255
def G(a,r): 
  if a.ndim==2: return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
  return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
def anim(seq,f,q,aq=70): seq[0].save(f,save_all=True,append_images=seq[1:],duration=[67,67,66]*(len(seq)//3),loop=0,quality=q,alpha_quality=aq,method=6,allow_mixed=False,minimize_size=False,kmin=0,kmax=1); return os.path.getsize(f)//1024
def bg(n,q=24):
  cap=[]
  for k in range(FR+MIX):
    s=0
    for j in range(SUB):
      a=im(f'{B}/bg/{n}/{k*SUB+j:03d}.jpg'); s=s+a**2.2
    a=(s/SUB)**(1/2.2)
    if n=='side':                                   # (what lies between two of its pictures is filled in: a smear, not steps)
      c=np.cumsum(np.pad(a,((0,0),(10,9),(0,0)),'edge'),1); a=(c[:,19:]-np.pad(c,((0,0),(1,0),(0,0)))[:,:-20])[:, :a.shape[1]]/19 if False else np.mean([np.roll(a,s,1) for s in range(-8,9,2)],0)
    cap.append(np.asarray(Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).resize((BW,BH),Image.LANCZOS)).astype(np.float32))
  seq=[]
  for k in range(FR):
    f=cap[k]
    if k<MIX: u=(k+.5)/MIX;u=u*u*(3-2*u);f=cap[k]*u+cap[FR+k]*(1-u)
    seq.append(Image.fromarray((f+.5).astype(np.uint8)))
  print(n,'street',anim(seq,f'{O}/street-{n}.webp',q),'KB'); seq[MIX].save(f'{O}/still-{n}.webp',quality=70,method=6); print('  still',os.path.getsize(f'{O}/still-{n}.webp')//1024)
def rgba(c,a,size): return Image.fromarray((np.dstack([np.clip(c,0,1),np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA').resize(size,Image.LANCZOS)
NW=int(os.environ.get('NW',320))
def car(n,cid,q=80,nq=int(os.environ.get('NQ',30))):
  D=f'{B}/car/{cid}/{n}-'; rgb=im(D+'rgb.png'); cut=im(D+'cut.png','L'); pm=im(D+'paint.png','L'); tl=im(D+'tail.png','L'); hd=im(D+'head.png','L'); ld=im(D+'led.png','L'); lamp=np.maximum(np.maximum(tl,hd),ld); wh=im(D+'wheel.png','L')
  mir=im(D+'mirror.png')[::-1]; mcut=im(D+'mcut.png','L')[::-1]; nm=im(D+'neonMirror.png')[::-1]
  H,W=cut.shape
  ys,xs=np.where((cut>.1)|(mcut>.1)); ry=np.where(cut.max(1)>.1)[0]; carh=ry[-1]-ry[0]
  x0,x1=max(0,xs.min()-70),min(W,xs.max()+70); y0=max(0,ry[0]-30); y1=min(H,ry[-1]+int(carh*.62)); box=(slice(y0,y1),slice(x0,x1))
  # the car: white paint made as light as white paint is, the rest a little up, the lamps hot
  p=pm[...,None]; lum=rgb.max(2)[pm>.5]; k=.82/np.percentile(lum,90); c=rgb*(1-p)*(.55+.6*wh[...,None])+np.clip((rgb*k),0,1)**.85*p
  hot=lamp*np.clip((rgb.max(2)-.22)*2.6,0,1); T=lambda m,c:m[...,None]*np.array(c)
  lc=T(tl,[1.,.11,.07])+T(hd*(1-tl),[.92,.97,1.])+T(ld*(1-tl)*(1-hd),[1.,.66,.26])
  L=hot[...,None]*lc; c=np.clip(c*(1-hot[...,None])+np.clip(L*1.12+(hot*(tl*.3+hd*.4+ld*.12))[...,None],0,1),0,1); L=L*(tl*1.+hd*1.5+ld*.42)[...,None]
  b=2.2 if n=='front' else 1.35 if n=='rear' else 1.2; glow=np.clip((G(L,5)*1.0+G(L,16)*1.2+G(L,44)*1.7)*b,0,1)
  # the wet road under it: its shadow, and what it mirrors (dark body, lamps, neon), smeared down the road and broken up by the wet
  yy=np.arange(H)[:,None]; foot=ry[-1]
  m=np.clip(mir*(1-.75*(mcut[...,None]))*1.0+nm*.9,0,1)
  mhot=np.clip((mir.max(2)-.45)*2,0,1)[...,None]*np.where((mir[...,:1]>1.7*mir[...,1:2]),np.array([1.,.14,.08]),np.array([1.,.88,.66])); m=np.clip(m+mhot,0,1)
  sm=0; wt=0
  for d in range(0,84,4): w=np.exp(-d/34); sm=sm+w*np.roll(m,d,0); wt+=w
  m=G(np.clip(sm/wt*2.6,0,1),3); rng=np.random.default_rng(4); nz=np.asarray(Image.fromarray((rng.random((H//5+1,W//60+1))*255).astype(np.uint8)).resize((W,H),Image.BICUBIC)).astype(np.float32)/255-.5
  ix=np.clip(np.arange(W)[None,:]+(nz*7).astype(int),0,W-1); m=m[np.arange(H)[:,None],ix]
  sh=np.clip(G(mcut,7)*.72,0,1)                      # the road under it goes dark
  dist=np.clip((yy-(ry[0]+carh*.72))/(carh*.85),0,1); fade=(1-dist)**1.3
  gc=m*.9*fade[...,None] if np.ndim(fade)==2 else m; ga=np.maximum(sh*fade,gc.max(2))
  # under (road), then the glow, then the car
  a=ga; col=np.where(a[...,None]>.01,gc/np.maximum(a[...,None],.01),0)
  g=glow.max(2); a2=g+a*(1-g); col=np.where(a2[...,None]>.004,(glow+col*(a*(1-g))[...,None])/np.maximum(a2[...,None],.004),0)
  cc=np.where(cut[...,None]>.05,np.clip(c/np.maximum(cut[...,None],.05),0,1),0); cc=np.clip(cc+glow*.42*(1-hot[...,None]),0,1)
  A=cut+a2*(1-cut); C=np.where(A[...,None]>.004,(cc*cut[...,None]+col*(a2*(1-cut))[...,None])/np.maximum(A[...,None],.004),0)
  h,w=y1-y0,x1-x0; s1=min(1,620/w); size=(round(w*s1),round(h*s1)); s2=min(1,NW/w); nsz=(round(w*s2),round((ry[-1]+14-y0)*s2)); nb=(slice(y0,ry[-1]+14),slice(x0,x1))
  A*=np.clip((np.arange(W)[None,:]-x0)/40,0,1)**.5 if x0>0 else 1
  rgba(C[box],A[box],size).save(f'{O}/{cid}-{n}.webp',quality=q,method=6)
  z=Image.new('RGBA',size,(0,0,0,0)); z.putalpha(Image.fromarray((pm[box]*255).astype(np.uint8)).resize(size,Image.LANCZOS)); z.save(f'{O}/{cid}-{n}-paint.webp',quality=50,method=6)
  seq=[]
  for f in range(12):
    e=im(D+f'neon{f:02d}.png')*cut[...,None]*(1-.8*hot[...,None]); mx=e.max(2,keepdims=True); grey=1-np.clip((mx-e.min(2,keepdims=True))/np.maximum(mx,.02)*2.2,0,1); e=e*(1-.68*grey*np.clip(mx*2.5,0,1)); e=np.clip(G(e,1.6)*1.3,0,1)*cut[...,None]; e0=e.max(2); ea=np.clip((e0-.035)/.965,0,1); far=G(e,9)+1e-3; ec=np.where(e0[...,None]>.07,e/np.maximum(e0[...,None],.07),far/far.max(2,keepdims=True)*.9)
    wc=np.clip(im(D+f'wheels{f:02d}.png')*2.1+e*1.0,0,1); a=np.where(wh>.5,1.,ea); c2=np.where(wh[...,None]>.5,wc,ec)
    seq.append(rgba(c2[nb],a[nb],nsz))
    if f==4 and n=='rear': seq[-1].save(f'{O}/{cid}-{n}-lit.webp',quality=60,method=6)
  kb=anim(seq,f'{O}/{cid}-{n}-neon.webp',nq,int(os.environ.get('AQ',50)))
  import json; json.dump([round(float(v),4) for v in(x0/W,y0/H,w/W,h/H,(ry[-1]+14-y0)/h)],open(f'{O}/{cid}-{n}.json','w'))
  print(n,'car',os.path.getsize(f'{O}/{cid}-{n}.webp')//1024,'mask',os.path.getsize(f'{O}/{cid}-{n}-paint.webp')//1024,'neon',kb,'KB')
if sys.argv[1]=='bg': bg(sys.argv[2],int((sys.argv+[24])[3]) if len(sys.argv)>3 else 24)
else: car(sys.argv[2],(sys.argv+['rossini-scarlatta'])[3])
