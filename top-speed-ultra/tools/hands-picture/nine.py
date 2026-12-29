# The other eight drivers' hands out of the owner's picture: mask, sleeve, skin. Needs opencv-python-headless and scipy.
# HP = a work folder, SHEET = all-hands-target.png; writes HP/nine/<id>-mask.png, -sleeve.png, -skin.png, all 4 * the panel's own pixels
import os, sys; F=os.environ['HP']; sys.path.insert(0,F+'/py')
import cv2, numpy as np
from scipy import ndimage as nd
K=4; H,W=280*K,557*K; t=cv2.imread(os.environ['SHEET']); B=lambda x,s:cv2.GaussianBlur(x.astype(np.float32),(0,0),s)
P={'chadaline':(557,34),'luna':(1115,34),'mateo-reyes':(0,348),'danny-tran':(557,348),'marcus-bell':(1115,348),'leila-farahani':(0,662),'jas-cruz':(557,662),'kate-morgan':(1115,662)}
def curve(P,n=8):
    P=np.array(P,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); o=[]
    for i in range(1,len(Q)-2):
        p0,p1,p2,p3=Q[i-1:i+3]
        for s in np.linspace(0,1,n,endpoint=False): o.append(.5*(2*p1+(p2-p0)*s+(2*p0-5*p1+4*p2-p3)*s*s+(3*p1-p0-3*p2+p3)*s**3))
    return o+[P[-1]]
def poly(*parts):
    m=np.zeros((H,W),np.uint8); pts=np.array([q for p in parts for q in p],float); cv2.fillPoly(m,[np.round(pts*K*16).astype(np.int32)],255,cv2.LINE_AA,4); return m/255.
dil=lambda m,r:cv2.dilate((m>.3).astype(np.uint8),cv2.getStructuringElement(2,(2*r+1,2*r+1)))>0
# add: the arm where a watch or a dark cloth hides its edge. edge: the sleeve's end, then round by the panel's foot
D={
'chadaline':dict(off=[[(398,96.5),(405,99.7),(409,103.5),(411.5,108),(415,104),(411,92),(398,92)]],watch=[(34,206),(36,190),(44,177),(58,168),(70,167),(80,176),(92,186),(101,196),(100,208),(92,225),(86,222),(80,211),(70,204),(58,201),(46,204),(38,207)],
  add=[[(60,155),(59.5,164),(55,175),(46,190),(37,204),(30.5,214),(24,224),(60,240),(81,238),(88,222),(91,212),(97,199),(104,187),(116,174),(100,155)]],
  sleeve=[([(37,204),(50,200.5),(62,201),(75,206),(84,214),(88,222)],[(95,226),(92,245),(80,284),(-2,284),(-2,250)]),([(460,201),(466,191),(478,184.5),(490,182),(500,183),(507,185)],[(516,188),(536,212),(562,250),(562,284),(480,284),(464,240),(454,214)])],
  dst=[(60,155),(116,174),(89,220),(38,203)],src=[(490,140),(424,156),(452,184),(494,165)]),
'luna':dict(add=[[(90,178),(97,178),(101,186),(99,197),(93,210),(88,222),(82,238),(75,258),(67.5,280),(40,280),(60,215)],[(460,178),(450.5,181),(452,192),(460,208),(466,218),(474,238),(482,262),(486,280),(510,280),(480,215)]],
  sleeve=[([(51,168),(57,163.5),(66,161),(76,161),(86,163.5),(92,168),(98,175),(102,186)],[(93,212),(82,240),(68,280),(-2,280),(-2,248)]),([(449.5,183),(456,175),(464,167),(474,163),(485,162),(493,164),(502,169)],[(530,210),(559,250),(559,280),(484,280),(470,235)])]),
'mateo-reyes':dict(hair=.35),
'danny-tran':dict(hair=.3,watch=[(36,198),(37,184),(45,171),(58,161),(72,160),(84,170),(95,179),(105,190),(104,203),(95,218),(89,215),(86,204),(76,196),(64,193),(52,199),(42,200)],
  add=[[(61.3,152),(60.5,158),(57,164.5),(51,175),(46.5,185),(41.5,194),(30.5,213),(24,223),(60,240),(82,234),(87,222),(91,212),(96,202),(102,190),(110,178),(90,152)]],
  dst=[(61,155),(128,167),(86,228),(24,225)],src=[(493,156),(426,167),(470,228),(526,225)]),
'marcus-bell':dict(off=[[(113,178.5),(119,175),(126,172.3),(133,170),(133,180),(113,186)],[(424,171.2),(431,172.6),(437,174.6),(442,179),(430,184),(424,176)]],k2=.32,pore=.8),
'leila-farahani':dict(sleeve=[([(50.5,176.5),(60,173),(72,172.5),(82,175),(92,181.5),(98,190)],[(103,205),(88,240),(75,284),(-2,280),(-2,246)]),([(457.5,202),(463,194.5),(470,188.5),(480,184),(490,182.5),(500,183),(509,187.5)],[(516,190),(540,218),(562,250),(562,284),(480,284),(458,226),(452,210)])]),
'jas-cruz':dict(add=[[(55,172),(44,190),(39,200),(27,220),(12,240),(-1,256),(-1,281),(71,281),(76,258),(82,237),(89,216),(95,200),(98,189),(90,172)],[(496,165),(505,178),(515,195),(525.5,213),(537,230),(558,256),(558,281),(487,281),(479,250),(470,228),(462,208),(457,190),(454,181),(470,160)]],
  sleeve=[([(54,172),(66,170.5),(78,173),(89,179),(98,189)],[(101,195),(94,216),(78,281),(-2,281),(-2,250)]),([(453.5,182),(460,173.5),(470,166.5),(482,163.8),(497,165.5)],[(504,168),(531,208),(562,250),(562,284),(480,284),(456,210)])]),
'kate-morgan':dict(off=[[(400,95.5),(406,99.2),(410,103.8),(413,108.5),(416,104),(411,90),(400,90)]],watch=[(34,203),(36,184),(46,175),(62,173),(76,175),(90,181),(102,193),(102,207),(92,224),(86,216),(81,205),(72,199.5),(56,198.5),(42,203)],
  add=[[(65.5,150),(64.5,160),(60,168),(54,175),(48,186),(41,198),(30.5,216),(22.5,228),(60,240),(83,233),(89,213),(94,205),(100.5,194),(110,179),(90,150)]],
  dst=[(65,155),(134,161),(85,226),(22,230)],src=[(491,156),(424,163),(469,223),(530,230)]),
}
def even(lin,m,tone,s1,k1,s2,k2,kc):
    L=np.log(lin); w=m.astype(np.float32); v=np.array([.3,.55,.15],np.float32); Y=L@v; lo=lambda x,s:B(x*w,s)/np.maximum(B(w,s),1e-4)
    big=lo(Y,s1); mid=lo(Y-big,s2); mean=(Y*w).sum()/w.sum(); o=L-(k1*(big-mean)+k2*mid)[...,None]; C=o-(o@v)[...,None]
    CL=np.stack([lo(C[...,i],s1) for i in range(3)],-1); cm=np.array([(C[...,i]*w).sum()/w.sum() for i in range(3)]); o=o-kc*(CL-cm)
    m0=np.array([(o[...,i]*w).sum()/w.sum() for i in range(3)]); return np.exp(o-m0+np.log(tone))
def outward(img,m):
    dd,(iy,ix)=nd.distance_transform_edt(~m,return_indices=True); yy,xx=np.mgrid[:H,:W]; ry=np.clip(2*iy-yy,0,H-1); rx=np.clip(2*ix-xx,0,W-1); ok=m[ry,rx]; ry=np.where(ok,ry,iy); rx=np.where(ok,rx,ix)
    f=img[ry,rx]; far=np.clip((dd-10)/40,0,1)[...,None]; near=np.stack([B(f[...,i],1.5) for i in range(3)],-1); return np.where(m[...,None],img,f*(1-far)+near*far)
mean=lambda l,m:np.exp(np.log(l[m]).mean(0))
def one(n):
    d=D[n]; x0,y0=P[n]; a=cv2.copyMakeBorder(t[y0:min(941,y0+280),x0:x0+557],0,max(0,y0+280-941),0,0,cv2.BORDER_REPLICATE)[...,::-1].copy()
    if n=='jas-cruz' or True: a[276:]=a[275:271:-1]
    a[:,0]=a[:,1]; f=a.astype(np.float32); up=cv2.resize(f,(W,H),interpolation=cv2.INTER_LANCZOS4).clip(0,255)
    rb=B(up[...,0]-up[...,2],1.2); mn=B(up.min(2),1.2); lo,hi=(9,24) if n=='marcus-bell' else (16,34); s=np.clip((rb-lo)/(hi-lo),0,1)
    if n in('chadaline','luna'): s=np.maximum(s,np.clip((mn-70)/50,0,1))
    s[:44*K]=0; s[:,178*K:380*K]=0; s[:58*K,:92*K]=0; s[:58*K,464*K:]=0
    for q in d.get('off',[]): s=np.where(poly(q)>.5,0,s)
    wt=poly(d['watch']) if 'watch' in d else np.zeros((H,W)); s=np.where(dil(wt,6),0,s); add=np.zeros((H,W))
    for q in d.get('add',[]): add=np.maximum(add,poly(q))
    s=np.maximum(s,add).astype(np.float32); b=nd.binary_opening(s>.5,iterations=7); lab,k=nd.label(b); sz=np.bincount(lab.ravel()); sz[0]=0; big=np.zeros_like(b)
    for h in (slice(0,W//2),slice(W//2,W)): c=np.bincount(lab[:,h].ravel()); c[0]=0; big|=lab==c.argmax()
    big=nd.binary_fill_holes(np.vstack([big,np.ones((1,W),bool)]))[:-1]; full=np.where(dil(big,5),np.maximum(s,nd.binary_erosion(big,iterations=4)),0)
    pad=cv2.copyMakeBorder(full.astype(np.float32),40,40,40,40,cv2.BORDER_REPLICATE); full=np.clip((B(pad,2.0)[40:-40,40:-40]-.5)*1.5+.5,0,1)
    sl=np.zeros((H,W))
    for e,r in d.get('sleeve',[]): sl=np.maximum(sl,poly(curve(e),r))
    sl=np.minimum(sl,full); on=full>.5; pd=np.pad(on,60,mode='edge'); inside=nd.distance_transform_edt(pd)[60:-60,60:-60]
    skin=on&(inside>6)&~dil(sl,5)&~dil(wt,9); cloth=(sl>.5)&(inside>6)&(nd.distance_transform_edt(np.pad(sl>.5,60,mode='edge'))[60:-60,60:-60]>4)&~dil(wt,9)
    lin=np.maximum((up/255.)**2.2,.003); GAIN=1.38; tone=np.minimum(mean(lin,skin)*GAIN,.86)
    S=even(lin,skin,tone,17*K,.66,5*K,d.get('k2',.12),.5); base=outward(S,skin)
    if 'watch' in d:
        M=cv2.getPerspectiveTransform(np.float32(d['src'])*K,np.float32(d['dst'])*K); pat=cv2.warpPerspective(base.astype(np.float32),M,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
        left=np.zeros((H,W),bool); left[:,:W//2]=1; wm=np.clip(B((dil(wt,12)&left).astype(np.float32),5),0,1)[...,None]
        w=skin.astype(np.float32); l0=np.stack([(B(S[...,i]*w,40)+.02*tone[i])/(B(w,40)+.02) for i in range(3)],-1); pl=np.stack([B(pat[...,i],40) for i in range(3)],-1); pat=pat*np.clip(l0/pl,.75,1.3)
        base=base*(1-wm)+pat*wm; base=outward(base,skin|(dil(wt,9)&on&(inside>6)&~dil(sl,5)))
    rng=np.random.default_rng(7); r=rng.standard_normal((H,W)).astype(np.float32); hp=lambda s0,s1:(lambda q:q/q.std())(B(r,s0)-B(r,s1)); pk=d.get('pore',.65)
    sk=base*(1+pk*(.020*hp(1.1,2.6)-.05*np.clip(-hp(.8,1.7)-1.5,0,2)+.012*hp(5,14)))[...,None]
    if d.get('hair'):
        hair=np.zeros((H,W),np.float32)
        for q in range(int(1500*d['hair'])):
            side=q%2; y=rng.uniform(120,276); c=np.interp(y,[120,160,200,276],[95,85,60,30]); u=rng.normal(c,16); x=u if side==0 else 556-u; tt=np.deg2rad(rng.normal(-38,11)); dx,dy=(-np.cos(tt) if side==0 else np.cos(tt)),-np.sin(tt); l=rng.uniform(4,8); b=rng.normal(0,.45)
            p=[((x+dx*l*v-dy*b*v*(1-v)*2)*K,(y+dy*l*v+dx*b*v*(1-v)*2)*K) for v in np.linspace(0,1,6)]; o=np.array(p); ox,oy=int(o[:,0].min())-4,int(o[:,1].min())-4; h=np.zeros((int(np.ptp(o[:,1]))+10,int(np.ptp(o[:,0]))+10),np.float32)
            if ox<0 or oy<0 or ox+h.shape[1]>W or oy+h.shape[0]>H: continue
            cv2.polylines(h,[np.round((o-(ox,oy))*16).astype(np.int32)],False,1.,1,cv2.LINE_AA,4); z=hair[oy:oy+h.shape[0],ox:ox+h.shape[1]]; np.maximum(z,h*rng.uniform(.25,.7),out=z)
        hair=(B(hair,.55)*.42)[...,None]; sk=sk*(1-hair)+np.array([.10,.055,.03])*hair
    o=sk
    if d.get('sleeve'):
        ct=np.minimum(mean(lin,cloth)*GAIN,.80); C=even(lin,cloth,ct,17*K,.7,5*K,.1,.6)
        if n=='luna': C=even(lin,cloth,ct,20*K,.55,5*K,0,.2)
        C=outward(C,cloth); ds=nd.distance_transform_edt(~(on&(sl<.5))); dc=nd.distance_transform_edt(~(sl>.5)); cm=np.clip(B(np.clip((ds-dc)/3+.5,0,1),1.3),0,1)[...,None]; o=sk*(1-cm)+C*cm
        if n=='luna':   # (round her scallops it is the picture itself, skin and thread together)
            both=on&(inside>6); A=even(lin,both,mean(lin,both)*GAIN,20*K,.6,5*K,0,.3); A=outward(A,both); z=np.clip(B(dil(sl,18)&~(nd.distance_transform_edt(sl>.5)>26),5),0,1)[...,None]; o=o*(1-z)+A*z
    o8=(np.clip(o,0,1)**(1/2.2)*255).round().astype(np.uint8); q=F+'/nine/'+n
    cv2.imwrite(q+'-mask.png',(full*255).round().astype(np.uint8)); cv2.imwrite(q+'-skin.png',o8[...,::-1])
    if d.get('sleeve'): cv2.imwrite(q+'-sleeve.png',(sl*255).round().astype(np.uint8))
    m=full[...,None]; g=np.array([60,120,160.]); v=o8*m+g*(1-m); c=lambda i:np.hstack([i[44*K:,:180*K],i[44*K:,377*K:]]); cv2.imwrite(q+'-view.png',cv2.resize(np.hstack([c(up*m+g*(1-m)),c(v)]).astype(np.uint8)[...,::-1],None,fx=.65,fy=.65,interpolation=cv2.INTER_AREA))
    print(n,o8[skin].mean(0).round(),(up[skin].mean(0)).round())
for n in (sys.argv[1].split(',') if len(sys.argv)>1 else P): one(n)
