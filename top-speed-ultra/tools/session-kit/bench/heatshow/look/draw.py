import json,sys,numpy as np
from PIL import Image
D=json.load(open(sys.argv[1]))
def tri(names,off=(0,0,0),sc=(1,1,1)):
    P=[];C=[]
    for n in names:
        m=D[n];p=np.array(m['p']).reshape(-1,3,3)*np.array(sc)+np.array(off)
        c=np.array(m['c']).reshape(-1,3,3).mean(1) if m['c'] else np.tile(m['col'] or [.3,.3,.3],(len(p),1))
        P.append(p);C.append(c)
    return np.concatenate(P),np.concatenate(C)
def shot(parts,eye,at,fov,w,h,cull=True):
    P=np.concatenate([a for a,_ in parts]);C=np.concatenate([b for _,b in parts])
    eye=np.array(eye,float);f=np.array(at)-eye;f/=np.linalg.norm(f);r=np.cross(f,[0,1,0]);r/=np.linalg.norm(r);u=np.cross(r,f)
    n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    front=((eye-P[:,0])*n).sum(1)>0
    if cull:P,C,n=P[front],C[front],n[front]
    L=np.array([.4,.8,.45]);L/=np.linalg.norm(L);s=.35+.75*np.clip(n@L,0,1)+.15*np.clip(n@np.array([0,0,1]),0,1)
    col=(np.clip(C*s[:,None]*1.3,0,1))**(1/2.2)*255
    Q=P-eye;x=Q@r;y=Q@u;z=Q@f;k=h/2/np.tan(np.radians(fov)/2)
    img=np.full((h,w,3),(120,125,132),np.uint8);zb=np.full((h,w),1e9)
    ok=(z>.05).all(1);X=w/2+k*x/z;Y=h/2-k*y/z
    for i in np.nonzero(ok)[0]:
        a,b=X[i],Y[i];x0,x1=int(max(0,a.min())),int(min(w-1,a.max()+1));y0,y1=int(max(0,b.min())),int(min(h-1,b.max()+1))
        if x1<x0 or y1<y0:continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        d=(b[1]-b[2])*(a[0]-a[2])+(a[2]-a[1])*(b[0]-b[2])
        if abs(d)<1e-9:continue
        l0=((b[1]-b[2])*(gx-a[2])+(a[2]-a[1])*(gy-b[2]))/d;l1=((b[2]-b[0])*(gx-a[2])+(a[0]-a[2])*(gy-b[2]))/d;l2=1-l0-l1
        iz=1/(l0/z[i,0]+l1/z[i,1]+l2/z[i,2]+1e-12);m=(l0>=0)&(l1>=0)&(l2>=0)&(iz<zb[y0:y1+1,x0:x1+1])
        zb[y0:y1+1,x0:x1+1][m]=iz[m];img[y0:y1+1,x0:x1+1][m]=col[i]
    return img
suv=[tri(['suvBody','suvGlass','suvTrim']),tri(['suv']),tri(['bar'],(0,1.665,-.1))]
trk=[tri(['truckBody','truckGlass']+(['truckTrim'] if 'truckTrim' in D else [])),tri(['truck']),tri(['bar'],(0,3.435,-.1))]
w,h=640,420
R=[[shot(suv,(-3.6,1.9,-6),(0,.8,0),38,w,h),shot(suv,(3.2,1.9,6),(0,.8,0),38,w,h)],
[shot(trk,(-5,2.6,-9),(0,1.6,0),40,w,h),shot(trk,(3,2.2,11),(0,1.6,0),40,w,h)],
[shot([tri(['strip'],(i*3.66,0,0),(3.5,1,1)) for i in(-1,0,1)],(0,1.15,9),(0,0,0),45,w,h),shot([tri(['can'],(0,1.1,0))],(0,1.2,3.4),(0,1.1,0),40,w,h)]]
Image.fromarray(np.vstack([np.hstack(r) for r in R])).save(sys.argv[2])
