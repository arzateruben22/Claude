import re,sys,glob,os,math
import numpy as np
from PIL import Image
D='/tmp/claude-0/s/618978881184/scratchpad/sc/'
# points in the swap picture (x,y), half size: measured on the car, followed by the eye's own pose
P={'oc-hyper':{'wing':(177,90,7),'doorskin':(212,57,8)},'vela-e':{'door':(95,357,9),'dooru':(110,238,9)},'rossini-gt':{'band':(70,250,8),'door':(95,357,9)},'halo':{'dooru':(100,238,9),'doorl':(95,357,9)}}
def load(tag,car,v,w):
  R=[]
  for l in open(f'{D}{tag}-{v}.log'):
    m=re.match(r'  '+w+r' (\d+)\s+(\w) p(\S+).*eye (\S+),(\S+),(\S+) yaw (\S+) pitch (\S+) fov (\S+)',l)
    import os
    if m and os.path.exists(f'{D}{tag}-{car}-{v}-S-{w}_{m[1]}.png'): R.append(dict(n=m[1],s=m[2],p=m[3],e=np.array([float(m[i]) for i in(4,5,6)]),y=math.radians(float(m[7])),t=math.radians(float(m[8])),f=math.radians(float(m[9])),file=f'{D}{tag}-{car}-{v}-S-{w}_{m[1]}.png'))
  return R
def rot(q):
  cy,sy,cp,sp=math.cos(q['y']),math.sin(q['y']),math.cos(q['t']),math.sin(q['t'])
  return np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cp,-sp],[0,sp,cp]])
def ray(q,x,y):
  k=math.tan(q['f']/2); return rot(q)@np.array([(2*x/390-1)*k*390/844,(1-2*y/844)*k,-1])
def proj(q,X):
  d=rot(q).T@(X-q['e']); k=math.tan(q['f']/2)
  return None if d[2]>-.05 else ((d[0]/-d[2]/k/390*844+1)*195,(1-d[1]/-d[2]/k)*422)
def img(q):
  if 'im' not in q: q['im']=np.asarray(Image.open(q['file']).convert('RGB').resize((390,844)) ,float)
  return q['im']
def patch(q,x,y,h):
  x,y=round(x),round(y)
  return img(q)[y-h:y+h+1,x-h:x+h+1] if h<=x<390-h and h<=y<844-h else None
def run(tag,car,v,key):
  out=[]
  for w in('out','back'):
    R=load(tag,car,v,w); s=[i for i in range(1,len(R)) if R[i]['s']!=R[i-1]['s']][0]
    ref=min((i for i in range(len(R)) if R[i]['s']=='d'),key=lambda i:abs(float(R[i]['p'])-.54)) if w=='out' else s-1
    for name,(x,y,h) in P[key].items():
      best=None
      cmp=[R[i] for i in((ref-2,ref-3,ref-4) if w=='out' else (ref-1,ref-2,ref-3)) if 0<=i<len(R)]
      a=patch(R[ref],x,y,22).mean(2); a=(a-a.mean())/(a.std()+3)
      for d in np.arange(.45,3.5,.03):
        X=R[ref]['e']+ray(R[ref],x,y)*d; e=[]
        for q in cmp:
          p=proj(q,X); b=p and patch(q,*p,22)
          if b is not None: b=b.mean(2); e.append((((b-b.mean())/(b.std()+3)-a)**2).mean())
        if len(e)>=2 and (best is None or np.mean(e)<best[0]): best=(np.mean(e),d,X)
      if best is None: out.append((w,name,None)); continue
      V=[]
      for i in range(max(0,s-6),min(len(R),s+9)):
        p=proj(R[i],best[2]); b=p and patch(R[i],*p,h); V.append((i-s,None if b is None else b.mean((0,1))))
      out.append((w,name,best[1],round(best[0],2),V))
  return out
def fmt(r):
  if r[2] is None: return f'{r[0]} {r[1]} no track'
  L=[(i,v.mean(),v) for i,v in r[4] if v is not None]; st=[(abs(b[1]-a[1]),b[0],b[1]-a[1]) for a,b in zip(L,L[1:]) if b[0]==a[0]+1 and 0<=b[0]<=4]; m=max(st)
  pre=[l for l in L if l[0]<0][-1:]; post=[l for l in L if 3<=l[0]<=6][:1] or L[-1:]
  return f"{r[0]:4} {r[1]:8} depth {r[2]:.2f} fit {r[3]} | {' '.join(f'{i}:{x:.0f}' for i,x,_ in L)} | biggest step {m[2]:+.0f} at {m[1]} | before {pre[0][1]:.0f} -> after({post[0][0]}) {post[0][1]:.0f}"
if __name__=='__main__':
  for a in sys.argv[1:]:
    ver,key,v,t=a.split(','); car='vela-e' if key=='halo' else key; print(a); [print('  ',fmt(r)) for r in run(f'{ver}-{key}-{t}',car,v,key)]
