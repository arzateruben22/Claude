import numpy as np
from PIL import Image
fr=lambda x:x-np.floor(x)
def H(px,py):
    px=fr(px*123.34);py=fr(py*345.45);d=px*(px+34.345)+py*(py+34.345);return fr((px+d)*(py+d))
def N(x,y):
    ix,iy=np.floor(x),np.floor(y);fx,fy=x-ix,y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);m=lambda a,b,t:a+(b-a)*t
    return m(m(H(ix,iy),H(ix+1,iy),fx),m(H(ix,iy+1),H(ix+1,iy+1),fx),fy)
fbm=lambda x,y:N(x,y)*.6+N(x*2.1+7.3,y*2.1+7.3)*.4
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def spr(k,col,a,w,h,T=1.,seed=.3,age=.4,sky=1,bands=0):
    X,Y=np.meshgrid((np.arange(w)+.5)/w*2-1,1-(np.arange(h)+.5)/h*2);y=Y*.5+.5;c=np.array(col)[None,None];r=np.hypot(X,Y);b1=lambda x,n:np.floor(x*n+.5)/n if bands else x;e=lambda z:z[...,None]
    if k=='glow':
        s=np.maximum(0,1-r);i=b1(s*s*.55+ss(.72,1,s)*.9,4);return c*e(i)+e(ss(.8,1,s))*max(col[0],col[2])*.45,a*ss(.62,.9,s)
    if k=='fire':
        n=fbm(X*1.6+seed*17,y*2.4-T*3.4);x=X+(n-.5)*1.3*y;W=.78*np.maximum(0,1-y)**.62*ss(-.04,.14,y)+.001;b=np.clip(1-abs(x)/W,0,1);hh=np.clip(b*(1.35-y)*(.55+.9*n),0,1);hh=b1(ss(.06,.75,hh),4)
        return c*e(hh)*1.25+np.array([1,.72,.42])*e(ss(.55,1,hh))*col[0],a*ss(.1,.55,hh)
    if k=='jet':
        n=fbm(X*2.2+seed*9,y*5-T*9);W=(.42+.48*ss(0,.35,y))*np.maximum(0,1-y)**.55+.001;b=np.clip(1-abs(X+(n-.5)*.9*y)/W,0,1);dia=.6+.4*np.cos(y*26-1);co=ss(.55,1,b)*(1-y)**2*dia;b=b1(b*(.5+.9*n),4);co=b1(co,3)
        return c*e(b*(1.15-y))+np.array([.8,.93,1])*e(co)*2.2,a*np.minimum(1,b*.5+co)
    if k=='smoke':
        n=fbm(X*1.5+seed*31,Y*1.5+seed*13-age*1.3);d=ss(1,.25,r+(n-.5)*.9) if 0 else 1-ss(.25,1,r+(n-.5)*.9);A=b1(d*a,5);return c*sky*e((.62+.5*n+.22*Y)*A),A
    if k=='plume':
        n=fbm(X*1.2+seed*11,y*2.2-T*.9);W=.12+.73*y;x=X+(n-.5)*1.1*y-.25*y*y;A=b1((1-ss(.1,1,abs(x)/W))*ss(0,.12,y)*(1-y)*(.4+n)*a,4);return (np.array([.72,.7,.7])*sky+c*e((1-y)**2))*e(A),A
def aces(c):
    c=c*.92/.6;a=np.array([[.59719,.35458,.04823],[.076,.90834,.01566],[.0284,.13383,.83777]]);b=np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]]);v=c@a.T;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);return np.clip(v@b.T,0,1)**(1/2.2)
def row(day,bands):
    bg=np.array([.30,.30,.31] if day else [.012,.013,.018]);out=[]
    d=float(day);sky=.12+.78*d
    for k,col,a,w,h in [('fire',(2.6,.34,.1),.5+.4*d,90,200),('jet',(.25,.75,2.3),.35*d,110,240),('glow',(1.5,.12,.05),.2+.5*d,150,150),('glow',(.05,.5,1.35),.12*d,180,180),('smoke',(.78,.78,.8),.6,200,200),('plume',(.5,.05,.02),.36,130,240)]:
        for T in (1.,1.35):
            c=np.tile(bg,(260,220,1));L,A=spr(k,col,a,w,h,T,.3 if T==1 else .7,.4,sky,bands);y0=(260-h)//2;x0=(220-w)//2;v=c[y0:y0+h,x0:x0+w];c[y0:y0+h,x0:x0+w]=v*(1-A[...,None])+L;out.append(aces(c))
    return np.hstack(out)
im=np.vstack([row(0,0),row(1,0),row(0,1)]);Image.fromarray((im*255).astype(np.uint8)).resize((1760,520)).save('/tmp/claude-0/s/578810119474/scratchpad/heatshow/look/fx.png')
