"""What stays on the paper where a piece lay: a butter stain and crumbs. Four of them side by side."""
import numpy as np, math
from PIL import Image
P=320; r=np.random.default_rng(5); out=np.zeros((P,P*4,4),np.float32); y,x=np.mgrid[0:P,0:P]; X=(x-P/2)/P; Y=(y-P/2)/P
f=np.fft.fftfreq(P)
def noise(a,b,beta=1.):
    k=np.sqrt(f[None]**2+f[:,None]**2)*P; w=np.where((k>1/b)&(k<1/a),np.maximum(k,1e-6)**-beta,0); q=np.fft.ifft2(np.fft.fft2(r.standard_normal((P,P)))*w).real; return q/q.std()
for v in range(4):
    R=np.hypot(X*(1+.04*math.sin(v)),Y)/(.36+.012*noise(.15,.7)+.008*noise(.05,.2)); fill=np.clip((1-R)/.10,0,1); ring=np.exp(-((R-.93)/.055)**2); a=.115*fill*(1+.25*noise(.04,.4))+.13*ring*(1+.5*noise(.05,.5)); a=np.clip(a,0,.4)
    rgb=np.broadcast_to(np.array((176,116,48),np.float32),(P,P,3)).copy(); A=a.copy()
    for i in range(46):                      # crumbs, thicker at the rim
        th=r.uniform(0,2*math.pi); rr=.36*min(1.12,abs(r.normal(.86,.26))); cx,cy=rr*math.cos(th),rr*math.sin(th); s=r.uniform(.0035,.0125) if i>5 else r.uniform(.014,.021); e=r.uniform(.55,1); an=r.uniform(0,math.pi)
        u=(X-cx)*math.cos(an)+(Y-cy)*math.sin(an); w=(-(X-cx)*math.sin(an)+(Y-cy)*math.cos(an))/e; d=np.hypot(u,w)/s*(1+.16*np.sin(3*np.arctan2(w,u)+i)); body=np.clip((1-d)/.22,0,1)
        dx,dy=X-cx-s*.55,Y-cy-s*.55; sh=.42*np.clip((1.25-np.hypot(dx,dy)/s)/.7,0,1); A2=A+sh*(1-A); rgb=np.where((sh>0)[...,None],(rgb*A[...,None]*(1-sh[...,None])+np.array((86,48,22))*sh[...,None])/np.maximum(A2,1e-4)[...,None],rgb); A=A2
        c=[(214,150,72),(236,196,128),(158,92,38),(246,232,206)][r.integers(0,4)]; lit=1+.34*np.clip((-u*math.cos(an)-(Y-cy))/s,-1,1); col=np.clip(np.array(c,np.float32)*lit[...,None],0,255); rgb=rgb*(1-body[...,None])+col*body[...,None]; A=np.maximum(A,body)
    out[:,v*P:(v+1)*P,:3]=rgb; out[:,v*P:(v+1)*P,3]=A*255
im=Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA'); im.save('../img/pan/crumbs.webp',quality=80,method=6,alpha_quality=80)
b=Image.new('RGB',im.size,(250,243,230)); b.paste(im,(0,0),im); b.save('props/crumbs.png'); import os; print(os.path.getsize('../img/pan/crumbs.webp'))
