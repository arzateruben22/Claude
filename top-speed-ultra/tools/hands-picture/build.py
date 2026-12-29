# the owner's picture -> a closed mesh for each of Chad's arms, in the car's frame, and its texture
import cv2,json,numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import map_coordinates
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import spsolve
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'
T=cv2.imread(P+'chad.png'); A=np.load(P+'A2.npy'); C=np.load(P+'C2.npy'); d=json.load(open(P+'dump2.json'))
PX,PY=4,4; CW,CH=557+2*PX,280+2*PY+130; K=3          # the canvas round the panel (its points wide), and how finely it is worked on
g2=lambda L,x0:[(x/7+x0,y/7+45) for x,y in L]
Lo=g2([(1045,108),(1010,82),(960,66),(905,60),(860,75),(825,115),(790,115),(745,135),(705,180),(680,220),(640,240),(600,270),(575,310),(550,335),(510,360),(490,395),(478,440),(445,470),(425,510),(415,600),(398,690),(388,780),(350,850),(300,930),(250,1010),(215,1062),(165,1100),(140,1140),(150,1172),(290,1172),(400,1212),(505,1300),(585,1395),(612,1400),(632,1370),(655,1290),(655,1240),(655,1215),(690,1130),(745,1035),(800,965),(860,920),(940,885),(1000,830),(1050,760),(1078,690),(1120,640),(1145,560),(1190,520),(1215,470),(1222,420),(1200,380),(1165,355),(1120,365),(1075,395),(1045,435),(1015,450),(985,445),(975,410),(950,360),(935,300),(935,235),(960,185),(980,160),(1010,140)],0)
Ro=g2([(242,100),(290,62),(340,52),(400,55),(440,75),(468,110),(505,118),(545,145),(590,195),(630,235),(690,262),(725,300),(742,340),(785,365),(805,410),(815,460),(845,490),(860,540),(875,640),(892,710),(900,780),(903,840),(960,915),(1000,945),(1030,985),(1055,1018),(1045,1045),(950,1042),(830,1060),(720,1130),(645,1215),(600,1290),(584,1275),(575,1240),(555,1200),(542,1140),(545,1075),(510,1020),(470,970),(430,945),(370,915),(300,860),(250,800),(215,740),(200,680),(165,625),(145,560),(100,510),(78,460),(70,410),(95,370),(140,347),(185,360),(225,390),(250,430),(275,452),(318,452),(335,410),(355,360),(362,300),(360,240),(345,200),(318,150),(290,120)],372)
canvas=np.zeros((CH,CW,3),np.uint8); canvas[PY:PY+280,PX:PX+557]=T
big=cv2.resize(canvas,None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC)
def mask(poly):
  m=np.zeros(big.shape[:2],np.uint8); p=(np.array(poly)+[PX,PY])*K; cv2.fillPoly(m,[np.round(p*16).astype(int)],255,cv2.LINE_AA,4)
  # the skin's own edge, looked for two pixels either way of the traced line; the dark sleeve keeps the line
  gc=np.full(m.shape,cv2.GC_BGD,np.uint8); k=np.ones((3,3),np.uint8); inn=cv2.erode(m,k,iterations=5)>128; out=cv2.dilate(m,k,iterations=5)>128
  gc[out]=cv2.GC_PR_FGD; gc[out&(m<128)]=cv2.GC_PR_BGD; gc[inn]=cv2.GC_FGD; lim=(PY+168)*K; bb=np.zeros((1,65)); ff=np.zeros((1,65)); s=big[:lim].copy(); q=gc[:lim].copy()
  cv2.grabCut(s,q,None,bb,ff,4,cv2.GC_INIT_WITH_MASK); r=(m>128).astype(np.uint8); r[:lim]=((q==1)|(q==3)); r=cv2.medianBlur(r*255,5)
  n,l,st,_=cv2.connectedComponentsWithStats(r); r=(l==1+np.argmax(st[1:,4])).astype(np.uint8)*255; return r
SH=np.zeros(2)                                  # (the picture's rim is a little wider by the hands than ours: each hand slides in onto ours)
def toSheet(p): return np.c_[np.asarray(p)+SH,np.ones(len(p))]@A.T
Ci=np.linalg.inv(C)
def ray(p):                                     # panel points -> eye and the way out, per metre of camera depth
  s=toSheet(p); x=s[:,0]/960-1; y=1-s[:,1]/675; a=[(np.c_[x,y,np.full(len(x),z),np.ones(len(x))]@Ci.T) for z in(-.5,.9)]; a=[q[:,:3]/q[:,3:] for q in a]; u=a[1]-a[0]
  w=C[3]; c0=a[0]@w[:3]+w[3]; c1=a[1]@w[:3]+w[3]; return lambda D:a[0]+u*((D-c0)/(c1-c0))[:,None]
def proj(p): q=np.c_[p,np.ones(len(p))]@C.T; s=np.c_[(q[:,0]/q[:,3]+1)*960,(1-q[:,1]/q[:,3])*675]; Ai=np.linalg.inv(np.r_[A,[[0,0,1]]]); return (np.c_[s,np.ones(len(s))]@Ai.T)[:,:2]-SH,q[:,3]
f=C[0,:3]; f=np.linalg.norm(np.linalg.norm(json and np.array(d['proj']).reshape(4,4).T[0,:3]))*960; print('focal px',f,'mm a panel px at .5 m',1.733*.5/f*1000)
tilt=-.38; Rt=np.array([[1,0,0],[0,np.cos(tilt),-np.sin(tilt)],[0,np.sin(tilt),np.cos(tilt)]]); HUB=np.array([-.37,.8,-.42]); w2c=lambda p:np.asarray(p)@Rt.T+HUB; c2w=lambda p:(p-HUB)@Rt
aa=np.linspace(0,2*np.pi,721)[:-1]; rx=np.cos(aa)*.178; ry=np.sin(aa)*.178; fb,ft=-.178*.74,.178*.93; lo=ry<fb; hi=ry>ft; rx=np.where(lo,rx*1.04,rx); ry=np.where(lo,fb+(ry-fb)*.16,np.where(hi,ft+(ry-ft)*.45,ry))
bul=lambda a:np.exp(-(np.arctan2(np.sin(a),np.cos(a))**2)/.22)+np.exp(-(np.arctan2(np.sin(a-np.pi),np.cos(a-np.pi))**2)/.22)
def rimFront(p):                                # how deep the rim's near face lies on each panel point's way (inf: beside it)
  r=ray(p); best=np.full(len(p),np.inf)
  for D in np.arange(.40,.64,.0015):
    q=c2w(r(np.full(len(p),D))); a=np.arctan2(q[:,1],q[:,0]); i=np.round(a/(2*np.pi)*720).astype(int)%720; rr=np.hypot(q[:,0],q[:,1])-np.hypot(rx[i],ry[i]); A1=.0185+.006*bul(a); B1=.0235+.006*bul(a)
    ins=(rr/A1)**2+(q[:,2]/B1)**2<1; best=np.where(ins&np.isinf(best),D,best)
  return best
def inflate(m,step):                            # the height of a rounded body over an outline: the root of a Poisson sheet
  h,w=m.shape; idx=-np.ones(m.shape,int); ys,xs=np.nonzero(m); idx[ys,xs]=range(len(ys)); n=len(ys); R=[];Q=[];V=[]
  for dy,dx in((0,1),(1,0),(0,-1),(-1,0)):
    j=idx[np.clip(ys+dy,0,h-1),np.clip(xs+dx,0,w-1)]; ok=j>=0; R.append(np.nonzero(ok)[0]);Q.append(j[ok]);V.append(-np.ones(ok.sum()))
  R.append(np.arange(n));Q.append(np.arange(n));V.append(np.full(n,4.)); M=csr_matrix((np.concatenate(V),(np.concatenate(R),np.concatenate(Q))),shape=(n,n)); u=spsolve(M.tocsc(),np.full(n,2.*step*step)); o=np.zeros(m.shape); o[ys,xs]=np.sqrt(np.maximum(u,0)); return o
W3={}; WAT=[-.004,.62,1.,1.,1.,0.]
def arm(side,poly,kn,wr,out,opts):
  m=mask(poly); cv2.imwrite(P+f'mask{side}.png',m)
  # ---- the arm's middle line in the car: over the rim, the wrist, the elbow
  Dk,Dw,De=opts['Dk'],opts['Dw'],.2359
  E=np.array(opts['E0']); W=ray(np.array([wr],float))(np.array([Dw]))[0]; Kn=ray(np.array([kn],float))(np.array([Dk]))[0]
  ax=np.concatenate([Kn+(Kn-W)*np.linspace(.8,0,9)[:-1,None],Kn+(W-Kn)*np.linspace(0,1,20)[:-1,None],W+(E-W)*np.linspace(0,.96,40)[:,None]]); ap,aD=proj(ax); aD[:9]=Dk
  sm=np.convolve(np.pad(aD,4,'edge'),np.ones(9)/9,'valid'); aD=np.where(np.arange(len(aD))<34,sm,aD)
  s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ap,axis=0),axis=1))]
  def along(p):
    b=np.full(len(p),1e9); o=np.zeros(len(p)); dd=np.zeros(len(p)); t0=np.zeros(len(p))
    for i in range(len(ap)-1):
      v=ap[i+1]-ap[i]; t=((p-ap[i])@v)/(v@v); t=np.clip(t,-9 if i==0 else 0,9 if i==len(ap)-2 else 1); e=np.linalg.norm(p-ap[i]-t[:,None]*v,axis=1); q=e<b; b[q]=e[q]; tt=np.clip(t,0,1); o[q]=(aD[i]+(aD[i+1]-aD[i])*tt)[q]; t0[q]=(s[i]+(s[i+1]-s[i])*tt)[q]
    return o,t0
  # ---- points: along the outline, and a lattice inside it
  cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=len)[:,0].astype(float); n=len(c); sg=5.5
  ker=np.exp(-.5*(np.arange(-18,19)/sg)**2); ker/=ker.sum(); c=np.stack([np.convolve(np.r_[c[-18:,i],c[:,i],c[:18,i]],ker,'valid') for i in(0,1)],1)
  L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[c,c[:1]],axis=0),axis=1))]; N=int(L[-1]/(2.6*K)); u=np.arange(N)/N*L[-1]; cc=np.r_[c,c[:1]]; B=np.stack([np.interp(u,L,cc[:,i]) for i in(0,1)],1)/K
  st=5.0; dist=cv2.distanceTransform(m,cv2.DIST_L2,5)/K; rows=np.arange(0,CH,st*.866); I=np.concatenate([np.stack([np.arange(0,CW,st)+(st/2 if j%2 else 0),np.full(len(np.arange(0,CW,st)),y)],1) for j,y in enumerate(rows)])
  dd=map_coordinates(dist,[I[:,1]*K,I[:,0]*K],order=1); I=I[dd>3.2]
  # (a second ring just inside the outline: the side turns quickly there)
  nr=np.roll(B,-1,0)-np.roll(B,1,0); nr=np.stack([-nr[:,1],nr[:,0]],1); nr/=np.linalg.norm(nr,axis=1)[:,None]; r1=B+nr*1.6; 
  if map_coordinates(dist,[r1[:,1]*K,r1[:,0]*K],order=1)  .mean()<.6: r1=B-nr*1.6
  pts=np.r_[B,r1,I]; nb=len(B); tri=Delaunay(pts).simplices; ce=pts[tri].mean(1); ins=map_coordinates((m>128).astype(float),[ce[:,1]*K,ce[:,0]*K],order=1)>.5; keep=ins&~((tri<nb).all(1)&(map_coordinates(dist,[ce[:,1]*K,ce[:,0]*K],order=1)<.35)); from matplotlib.path import Path; tri=tri[Path(B).contains_points(ce)]
  pan=pts-[PX,PY]
  # ---- depth
  s2=cv2.resize(m,None,fx=1/K,fy=1/K,interpolation=cv2.INTER_AREA)>127; hm=inflate(s2,1.)
  hh=map_coordinates(cv2.GaussianBlur(hm,(0,0),1.0),[pts[:,1],pts[:,0]],order=1); hh[:nb]=0
  base,t0=along(pan); mm=1.733*base/f;  tw=np.interp(0,[0],[0]); sw=float(along(np.array([wr],float))[1][0]); sk=float(along(np.array([kn],float))[1][0])
  q=np.clip((t0-sk)/(sw-sk),0,1.6); cap=np.interp(q,[0,.35,1,1.3],opts['cap']); h=hh*mm*np.interp(q,[0,.8,1,1.35],[.62,.62,.76,1.]); h=np.where(q>1.35,h,cap*np.tanh(h/cap))
  D=base-h; rf=rimFront(pan); near=np.where(np.isinf(rf),9,rf)
  over=np.interp(hh,[0,2,6,14],[.0015,.006,.012,.016]); want=np.where(near<9,near-over,9); D1=np.minimum(D,want)
  # (the skin runs on smoothly from over the rim to beside it)
  ed=np.unique(np.sort(np.r_[tri[:,[0,1]],tri[:,[1,2]],tri[:,[0,2]]],1),axis=0); G=csr_matrix((np.ones(2*len(ed)),(np.r_[ed[:,0],ed[:,1]],np.r_[ed[:,1],ed[:,0]])),shape=(len(pts),len(pts))); deg=np.asarray(G.sum(1)).ravel()
  for it in range(60): D1=np.minimum(D1*.4+.6*(G@D1)/deg,np.minimum(D+.004,want)) if it<45 else np.minimum(D1*.5+.5*(G@D1)/deg,want)
  edge=np.minimum(base[:nb],D1[:nb]+.02); lim=np.where(near[:nb]<9,near[:nb]-.001,9)
  for _ in range(40): edge=np.minimum((np.roll(edge,1)+np.roll(edge,-1)+2*edge)/4,lim)
  D1=np.minimum(D1,9); r=np.arange(nb); D1[nb+r]=np.minimum(D1[nb+r],edge-.002)
  D1[:nb]=edge; sc=float(along(np.array([opts['cut']],float))[1][0]); sx=pan-np.array(opts['cen'][0]); av=np.array(opts['cen'][1],float)-opts['cen'][0]; av/=np.linalg.norm(av); lt=sx@av; D1=D1+.022*np.clip((lt+2)/16,0,1)**1.5; Fp=ray(pan)(D1); back=np.maximum(base,edge.mean())+h*.8; back[:nb]=D1[:nb]; back=np.maximum(back+.0*D1,D1+.001*(np.arange(len(pts))>=nb)); Bp=ray(pan)(back)
  pos=np.r_[Fp,Bp[nb:]]; mp=np.r_[np.arange(nb),np.arange(nb,len(pts))+len(pts)-nb]
  a,b,cx=[pts[tri[:,i]] for i in range(3)]; ar=(b[:,0]-a[:,0])*(cx[:,1]-a[:,1])-(b[:,1]-a[:,1])*(cx[:,0]-a[:,0]); t1=np.where((ar>0)[:,None],tri[:,[0,2,1]],tri); idx=np.r_[t1,mp[t1][:,[0,2,1]]]
  nn=np.zeros_like(pos); fn=np.cross(pos[idx[:,1]]-pos[idx[:,0]],pos[idx[:,2]]-pos[idx[:,0]]); [np.add.at(nn,idx[:,i],fn) for i in range(3)]; nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; eye=ray(np.array([[0.,0.]]))(np.array([0.]))[0]; ve=eye-pos[:nb]; ve/=np.linalg.norm(ve,axis=1)[:,None]; nn[:nb]=nn[:nb]*(1-0)+.75*ve; nn[:nb]/=np.linalg.norm(nn[:nb],axis=1)[:,None]; vf=eye-pos[nb:len(pts)]; vf/=np.linalg.norm(vf,axis=1)[:,None]; nn[nb:len(pts)]+=.55*vf; nn[nb:len(pts)]/=np.linalg.norm(nn[nb:len(pts)],axis=1)[:,None]
  uvp=np.r_[pts,pts[nb:]].copy(); uv=uvp/[CW,CH]; w=np.clip((np.r_[t0,t0[nb:]]-sw-opts['blend'][0])/(opts['blend'][1]-opts['blend'][0]),0,1); w=w*w*(3-2*w)
  ww=np.linalg.norm(Kn-W); print(side,'verts',len(pos),'tris',len(idx),'knuckle to wrist mm',round(ww*1000),'wrist to elbow',round(np.linalg.norm(E-W)*1000),'depth',D1.min().round(3),D1[:].max().round(3))
  bone=[0,1,2] if side=='R' else [3,4,5]
  # ---- the sleeve from under the cloth's edge to the elbow and round it, in its own cloth
  cA,cB=[ray(np.array([q_],float))(along(np.array([q_],float))[0])[0] for q_ in opts['cen']]; tw=lambda x:np.abs((x%2)-1); Ln=np.linalg.norm(cB-cA)+np.linalg.norm(E-cB); ts=np.r_[np.arange(0,Ln+.034,.014)]; ns=26; ph=np.arange(ns+1)/ns*2*np.pi; TP=[];TN=[];TU=[]; lb=np.linalg.norm(cB-cA)
  def cen(t):
    v=t/Ln; e=(E-cA)/np.linalg.norm(E-cA); off=(cB-cA)-e*((cB-cA)@e); k=(lb/Ln); return cA+(E-cA)*v+off*(np.clip(v/k,0,1) if v<k else np.clip((1-v)/(1-k),0,1))
  for t in ts:
    fd=cen(t+.01)-cen(t-.01); fd/=np.linalg.norm(fd); e1=np.cross(fd,[0,1.,0]); e1/=np.linalg.norm(e1); e2=np.cross(e1,fd)
    rr=np.interp(t,opts['rt'],opts['rr'])*np.sqrt(np.clip(1-np.clip((t-Ln)/.036,0,1)**2,0,1)); dirs=np.outer(np.cos(ph),e1)+np.outer(np.sin(ph),e2); TP.append(cen(t)+dirs*rr); TN.append(dirs); TU.append(np.c_[(6+tw(ph/(2*np.pi)*6)*116)/CW,np.full(ns+1,(PY+286+4+tw(t/.045)*118)/CH)])
  # (the shirt's cuff all the way round, under the picture's own)
  WH=[(500+PX)/CW,(179+PY)/CH]; TP0=[];TN0=[]; 
  for t,rr in ((-.013,.0225),(-.013,.0262),(-.004,.0275),(.01,.0285)):
    fd=cen(.01)-cen(-.01); fd/=np.linalg.norm(fd); e1=np.cross(fd,[0,1.,0]); e1/=np.linalg.norm(e1); e2=np.cross(e1,fd); dirs=np.outer(np.cos(ph),e1)+np.outer(np.sin(ph),e2); TP0.append(cen(0)+fd*t+dirs*rr); TN0.append(dirs)
  o0=len(pos); qc=np.array([[i*(ns+1)+j,i*(ns+1)+j+1,(i+1)*(ns+1)+j,(i+1)*(ns+1)+j,i*(ns+1)+j+1,(i+1)*(ns+1)+j+1] for i in range(3) for j in range(ns)]).reshape(-1,3); tp=np.concatenate(TP0); k_=2*ns*2; n0=np.cross(tp[qc[k_,1]]-tp[qc[k_,0]],tp[qc[k_,2]]-tp[qc[k_,0]]); qc=qc if n0@np.concatenate(TN0)[qc[k_,0]]>0 else qc[:,[0,2,1]]
  pos=np.r_[pos,tp]; nn=np.r_[nn,np.concatenate(TN0)]; uv=np.r_[uv,np.tile(WH,(len(tp),1))]; idx=np.r_[idx,qc+o0]; w=np.r_[w,np.ones(len(tp))]
  o0=len(pos); nr_=len(ts); q0=np.array([[i*(ns+1)+j,i*(ns+1)+j+1,(i+1)*(ns+1)+j,(i+1)*(ns+1)+j,i*(ns+1)+j+1,(i+1)*(ns+1)+j+1] for i in range(nr_-1) for j in range(ns)]).reshape(-1,3); tp=np.concatenate(TP); n0=np.cross(tp[q0[0,1]]-tp[q0[0,0]],tp[q0[0,2]]-tp[q0[0,0]]); q0=q0 if n0@np.concatenate(TN)[q0[0,0]]>0 else q0[:,[0,2,1]]
  pos=np.r_[pos,tp]; nn=np.r_[nn,np.concatenate(TN)]; uv=np.r_[uv,np.concatenate(TU)]; idx=np.r_[idx,q0+o0]; w=np.r_[w,np.ones(len(tp))]
  out[side]=dict(pos=pos.round(5).ravel().tolist(),nrm=nn.round(3).ravel().tolist(),uv=uv.round(5).ravel().tolist(),idx=idx.ravel().tolist(),w=w.round(3).tolist(),fore=bone[1],hand=bone[2],wrist=W.tolist(),elbow=E.tolist()); return m
MM=lambda e:np.array(e).reshape(4,4).T; Wi=np.linalg.inv(MM(d['world'])); B0=[(Wi@MM(x['m']))[:3,3] for x in d['bones']]
out={}
o=dict(Dk=.505,Dw=.445,cap=[.013,.018,.022,.034],blend=(-12,24),rt=[0,.012,.05,.25],rr=[.029,.0335,.0365,.044])
SH[:]=(4.,5.5); mL=arm('L',Lo,(95,88),(78,186),out,dict(o,E0=B0[4],cen=[(58,226),(38,264)],cut=(300/7,1440/7+45))); SH[:]=(-4.,5.5); mR=arm('R',Ro,(462,88),(477,176),out,dict(o,E0=B0[1],cen=[(490,203),(518,255)],cut=(1000/7+372,1440/7+45)))
# ---- the texture
SH[:]=0
tex=big.copy(); m=np.maximum(mL,mR)
np.save(P+'m.npy',m); cv2.imwrite(P+'canvas.png',big)
import texture; texture.make(big,mL,mR,PX,PY,K)
# ---- Chad's own diamond watch, moved from the old wrist to this one
g=d['sl']; pos=np.array(g['pos']).reshape(-1,3); lod=np.array(g['lod']).reshape(-1,2); si=np.array(g['si']).reshape(-1,4)[:,0]; ix=np.array(g['idx']).reshape(-1,3); wr_=np.nonzero(lod[:,1]>0)[0]; wv=np.zeros(len(pos),bool); wv[wr_.min():wr_.max()+1]=True; print('watch range',wr_.min(),wr_.max(),len(wr_)); q=pos[wv]
hand=np.array(json.load(open(P+'old.json'))['W']); E0=B0[4]; fo=(hand-E0)/np.linalg.norm(hand-E0); t=(q-E0)@fo; co=E0+fo*t.mean(); rel=q-co; rad=rel-np.outer(rel@fo,fo); far=np.linalg.norm(rad,axis=1); dial=rad[np.abs(rel@fo)>.0105].mean(0); dial/=np.linalg.norm(dial); sd=np.cross(fo,dial)
Wn=np.array(out['L']['wrist']); fn=(Wn-E0)/np.linalg.norm(Wn-E0); at=Wn+fn*WAT[0]; ey=ray(np.array([[0.,0.]]))(np.array([0.]))[0]; dn=ey-at; dn-=fn*(dn@fn); dn/=np.linalg.norm(dn); side_=np.cross(fn,dn); a_,_=proj(np.array([at,at+side_*.03])); WAT[1]=WAT[1] if a_[1,0]<a_[0,0] else -WAT[1]; c_,s_=np.cos(WAT[1]),np.sin(WAT[1]); dn=dn*c_+np.cross(fn,dn)*s_; sn=np.cross(fn,dn)
print('watch: along',np.ptp(rel@fo).round(4),'dial way',(rel@dial).min().round(4),(rel@dial).max().round(4),'across',(rel@sd).min().round(4),(rel@sd).max().round(4))
newp=at+np.outer(rel@fo,fn)*WAT[2]+np.outer((rel@dial)*WAT[3]+WAT[5],dn)+np.outer(rel@sd,sn)*WAT[4]; pos[wv]=newp; keep=(wv[ix].all(1))|(si[ix[:,0]]%3==0); Rr=np.outer(fn,fo)+np.outer(dn,dial)+np.outer(sn,sd)
out['sl']=dict(pos=pos.round(5).ravel().tolist(),idx=ix[keep].ravel().tolist(),wv=np.nonzero(wv)[0].tolist(),R=Rr.ravel().tolist())
json.dump(out,open(P+'mesh.json','w'))
