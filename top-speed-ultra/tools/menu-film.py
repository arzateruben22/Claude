"""The main menu's film (src/ui/menu/Film.tsx): the files it ships, from what tools/menu-film.mjs drew.

  python3 tools/menu-film.py car <work dir> <car> [shots] [--paint=a80d10 --proof=<dir>]
        public/film/<car>-<shot>.webp, one moving picture a shot, and <work dir>/art/<car>-<shot>.json (what the menu must know of it)
  python3 tools/menu-film.py mask <work dir> <car> [shots]
        only where the car is in each shot, again (seconds; for a change to the mask's grain)
  python3 tools/menu-film.py index <work dir>
        src/ui/menu/art/film.ts and tests/film-masks.json from every .json there

A frame is the street (its SUB moments added up as light) with the car set in it at the shutter's middle moment, as the game drew
both. The car was drawn twice, in white paint and in black: black is what its lacquer mirrors whatever the paint, and white less
black is what a paint would give back. The picture keeps the black one and leaves a window (its alpha) where the paint's share
goes, so the menu shows any paint by standing its colour behind the picture: nothing is drawn per frame but the picture itself.
--paint and --proof write flat frames in one paint, for looking at and for films of the result."""
import sys,os,glob,json
import numpy as np
from PIL import Image,ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(HERE)
FPS,OUT=15,(656,400)
ORDER=('rear','wheel','crane','front','by')   # (the order they play in: no two that follow each other from the same side of the car, the last and the first included)
CUT={'by':30}   # (menu-film.mjs SHOTS.by.cut: the frames of it that are shown)
args=[a for a in sys.argv[1:] if not a.startswith('--')];opt={a[2:].split('=')[0]:a.split('=',1)[1] if '=' in a else '1' for a in sys.argv[1:] if a.startswith('--')}
MODE,B=args[:2];ART=B+'/art';os.makedirs(ART,exist_ok=True)
def im(p,m='RGB'): return np.asarray(Image.open(p).convert(m)).astype(np.float32)/255
def blur(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
def grow(a,n): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(n))).astype(np.float32)/255
def tiles(a,n): w=a.shape[1]//n; return [a[:,i*w:(i+1)*w] for i in range(n)]
def warp(a,M,c):
  """a, turned about c by the 2x2 M (the picture's own pixels, bilinear)"""
  inv=np.linalg.inv(M); x0=c[0]-inv[0,0]*c[0]-inv[0,1]*c[1]; y0=c[1]-inv[1,0]*c[0]-inv[1,1]*c[1]
  return np.asarray(Image.fromarray((a*255+.5).astype(np.uint8)).transform((a.shape[1],a.shape[0]),Image.AFFINE,(inv[0,0],inv[0,1],x0,inv[1,0],inv[1,1],y0),Image.BILINEAR)).astype(np.float32)/255
def spin(K,wh,wheels,open_=.62,n=9):
  """the wheels turning inside the open shutter: each one's pixels added up over `open_` radians about its own axle, in its own plane"""
  out=K.copy()
  for w in wheels:
    c=np.array(w['c']); A=np.array([[w['f'][0]-c[0],w['u'][0]-c[0]],[w['f'][1]-c[1],w['u'][1]-c[1]]])
    if abs(np.linalg.det(A))<4: continue
    r=max(np.abs(A).sum(1).max(),4); H,W=K.shape[:2]; x0,x1,y0,y1=[int(v) for v in (max(0,c[0]-r*1.3),min(W,c[0]+r*1.3),max(0,c[1]-r*1.3),min(H,c[1]+r*1.3))]
    if x1-x0<6 or y1-y0<6: continue
    cc=(c[0]-x0,c[1]-y0); patch=np.ascontiguousarray(K[y0:y1,x0:x1]); s=0
    for i in range(n):
      t=(i/(n-1)-.5)*open_; R=np.array([[np.cos(t),-np.sin(t)],[np.sin(t),np.cos(t)]]); s=s+warp(patch,A@R@np.linalg.inv(A),cc)**2.2
    s=(s/n)**(1/2.2)
    # only inside the wheel's own disc, and only what is the wheel (the body over it stays)
    yy,xx=np.mgrid[y0:y1,x0:x1]; q=np.linalg.inv(A)@np.stack([(xx-c[0]).ravel(),(yy-c[1]).ravel()]); d=np.sqrt((q**2).sum(0)).reshape(yy.shape)
    m=(np.clip((.98-d)/.06,0,1)*blur(wh[y0:y1,x0:x1],1.2))[...,None]
    out[y0:y1,x0:x1]=out[y0:y1,x0:x1]*(1-m)+s*m
  return out
def frame(car,n,f):
  D=f'{B}/car/{car}/{n}/f{f:03d}'; S,S0=tiles(im(f'{B}/street/{n}/f{f:03d}.jpg'),2); Wt,K=tiles(im(D+'-a.jpg'),2); m1,m2,m3=tiles(im(D+'-b.png'),3)
  cut,pm,wh=m1[...,0],m1[...,1],m1[...,2]; tail,head=m2[...,0],m2[...,1]; H,W=cut.shape
  wheels=json.load(open(D+'.json'))['wheels']
  K=spin(K,wh,wheels); Wt=spin(Wt,wh,wheels)
  # round the car, what it does to the street at that moment (its shadow, its lamps' pools and glow), laid on the street's frame
  near=np.clip(blur(grow(cut,31),14)*1.5,0,1)[...,None]; d=K-S0; live=np.clip((np.abs(d).max(2,keepdims=True)-.02)/.05,0,1)
  base=np.clip(S+d*live*near,0,1)
  # what the wet road shows of it: its lamps drawn down the road, and its dark shape over the street's own lights there
  u=m3[::-1]; ut,uh,uo=u[...,0],u[...,1],u[...,2]; uo=np.maximum(uo,np.maximum(ut,uh)); rows=np.where(cut.max(1)>.3)[0]
  if len(rows) and uo.max()>.3:
    foot=rows[-1]; yy=np.arange(H)[:,None]; fade=np.clip(1-(yy-foot)/(H*.42),0,1)**1.4*np.clip((yy-foot+H*.1)/(H*.1),0,1)
    lamps=ut[...,None]*np.array([1.,.1,.08])+uh[...,None]*np.array([.85,.92,1.]); sm=0; wt=0
    for k in range(0,int(H*.16),3): w=np.exp(-k/(H*.07)); sm=sm+w*np.roll(lamps,k,0); wt+=w
    rng=np.random.default_rng(4); nz=np.asarray(Image.fromarray((rng.random((H//5+1,W//50+1))*255).astype(np.uint8)).resize((W,H),Image.BICUBIC)).astype(np.float32)/255-.5
    ix=np.clip(np.arange(W)[None,:]+(nz*6).astype(int),0,W-1); pick=lambda a:a[np.arange(H)[:,None],ix]
    base=base*(1-.34*pick(blur(uo,5)*fade)[...,None])+pick(blur(np.clip(sm/wt*3.,0,1),2.5)*fade[...,None])*.5
  c=cut[...,None]; comp=base*(1-c)+K*c
  # the paint's share: white less black, where the paint is
  T=np.clip(Wt-K,0,1)*np.clip(blur(grow(pm,3),1)*1.2,0,1)[...,None]*c
  return np.clip(comp,0,1),T,cut
def small(a): return np.asarray(Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).resize(OUT,Image.LANCZOS)).astype(np.float32)/255
def window(comp,T):
  """the picture with its window: out = picture * alpha + paint * (1 - alpha), which is black-paint + paint * share.
  The share is the mean of the three colours' shares. Neon is coloured light, so a colour's share stands over or under that mean,
  and one window can't carry that for a paint not yet known: half of it is laid into the picture itself, as a mid-grey paint
  would show it. The menu stands the paint behind the window curved (Film.tsx coatOf, `curve` here). Both were fitted against the
  game's own picture of five paints on the Tempesta (yellow, mid grey, white, blue, dark grey; three shots): the mean error over
  the paint is 0.028 of 1, where the largest colour's share as the window and the paint as it is gave 0.062 (flat, too bright)."""
  t=np.clip(T.mean(2),0,.97); a=1-t; C=np.clip((comp+(T-t[...,None])*.5)/np.maximum(a,.03)[...,None],0,1)
  return Image.fromarray((np.dstack([C,a])*255+.5).astype(np.uint8),'RGBA')
def curve(p):
  """the paint as the menu stands it behind the window (Film.tsx coatOf: keep the two alike)"""
  p=np.asarray(p,np.float32)**1.3; return p+(p.max()-p)*.06
def frames_of(car,n): return [f for f in sorted(int(os.path.basename(p)[1:4]) for p in glob.glob(f'{B}/car/{car}/{n}/f???-a.jpg') if os.path.exists(f'{B}/street/{n}/{os.path.basename(p)[:4]}.jpg')) if f<CUT.get(n,999)]
MASK=(64,40)   # where the car ever is in a shot, in cells across and down: for tests/home-street.mjs, which checks it against the menu
def cells(cut): return np.asarray(Image.fromarray((cut>.5).astype(np.uint8)*255).resize(MASK,Image.BOX))>40
def rows_of(seen): return [''.join('%02x'%int(''.join('1' if v else '0' for v in row[i:i+8]),2) for i in range(0,MASK[0],8)) for row in seen]
def masks(cid,shots):
  """the masks alone, from the car's outlines (a few seconds a shot): a shot's .json must be there already"""
  for n in shots:
    seen=np.zeros(MASK[::-1],bool)
    for f in frames_of(cid,n): m=Image.open(f'{B}/car/{cid}/{n}/f{f:03d}-b.png'); w=m.width//3; seen|=cells(small(np.asarray(m.crop((0,0,w,m.height)).convert('RGB')).astype(np.float32)[...,0]/255))
    p=f'{ART}/{cid}-{n}.json'; j=json.load(open(p)); j['mask']=rows_of(seen); json.dump(j,open(p,'w')); print(cid,n,'mask',int(seen.sum()),'cells')
def car(cid,shots):
  proof=opt.get('proof'); hx=opt.get('paint','a80d10'); paint=np.array([int(hx[i:i+2],16)/255 for i in (0,2,4)])   # (the proof's paint: a red, unless one is given)
  pub=f'{ROOT}/public/film'; os.makedirs(pub,exist_ok=True)
  if proof: os.makedirs(proof,exist_ok=True)
  for n in shots:
    fs=frames_of(cid,n); seq=[]; seen=np.zeros(MASK[::-1],bool); painted=False
    for f in fs:
      comp,T,cut=frame(cid,n,f); comp,T,cut=small(comp),small(T),small(cut)
      seen|=cells(cut); painted|=float((T.max(2)>.2).mean())>.002   # (a real share of the picture, not the grain between two draws of a body in its own colour)
      seq.append(window(comp,T))
      if proof: Image.alpha_composite(Image.new('RGBA',OUT,tuple(int(v*255+.5) for v in curve(paint))+(255,)),seq[-1]).convert('RGB').save(f'{proof}/{cid}-{n}-{f:03d}.jpg',quality=92)   # (as the menu shows it, before the file's own loss)
    if 'look' in opt or not seq: continue
    if not painted: seq=[s.convert('RGB') for s in seq]             # (a body in a colour of its own: no window)
    # (the window in 32 levels, `aq` 72: the 10 of `aq` 40 left the paint in flat patches and speckle; `method` 6 is 1 % smaller and 30 times slower)
    out=f'{pub}/{cid}-{n}.webp'; q=int(opt.get('q',20))
    seq[0].save(out,save_all=True,append_images=seq[1:],duration=[67,67,66]*(len(seq)//3)+[67]*(len(seq)%3),loop=1,quality=q,alpha_quality=int(opt.get('aq',72)),method=int(opt.get('method',4)),allow_mixed=False,minimize_size=False,kmin=0,kmax=1)
    json.dump({'n':len(seq),'kb':os.path.getsize(out)//1024,'paint':bool(painted),'mask':rows_of(seen)},open(f'{ART}/{cid}-{n}.json','w'))
    print(cid,n,len(seq),'frames',os.path.getsize(out)//1024,'KB')
def index():
  cars=sorted({os.path.basename(f).rsplit('-',1)[0] for f in glob.glob(ART+'/*.json')}); cars=[c for c in cars if all(os.path.exists(f'{ART}/{c}-{n}.json') for n in ORDER)]
  t="// Made by tools/menu-film.py: the main menu's film, what the menu must know of each car's shots. The pictures themselves are\n// public/film/<car>-<shot>.webp, fetched after the menu is up (Film.tsx). Where the car is in each shot is tests/film-masks.json.\n"
  t+="export const FILM_FPS = %d;\nexport const FILM_SHOTS = [%s] as const;\nexport type FilmShot = (typeof FILM_SHOTS)[number];\n"%(FPS,', '.join("'%s'"%n for n in ORDER))
  t+="/** n: its frames; kb: its file's size (the menu begins the film only when the shots still coming will be there before their cuts) */\nexport type FilmCut = { n: number; kb: number };\nexport const FILM: Record<string, Record<FilmShot, FilmCut>> = {\n"
  kb=0; M={'cols':MASK[0],'rows':MASK[1],'cars':{}}
  for c in cars:
    t+=f"  '{c}': {{ "; M['cars'][c]={}
    for n in ORDER: j=json.load(open(f'{ART}/{c}-{n}.json')); kb+=j['kb']; t+=f"{n}: {{ n: {j['n']}, kb: {j['kb']} }}, "; M['cars'][c][n]=j['mask']
    t=t[:-2]+" },\n"
  open(f'{ROOT}/src/ui/menu/art/film.ts','w').write(t+"};\n"); json.dump(M,open(f'{ROOT}/tests/film-masks.json','w'),separators=(',',':')); print('cars:',', '.join(cars),'|',kb,'KB in all')
if MODE=='car': car(args[2],args[3].split(',') if len(args)>3 else ORDER)
elif MODE=='mask': masks(args[2],args[3].split(',') if len(args)>3 else ORDER)
else: index()
