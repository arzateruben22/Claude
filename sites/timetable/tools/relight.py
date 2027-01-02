"""The lamps. One photograph of the four chairs in daylight (img/stage.webp) is taken apart into what the lamps reach and what
the street gives the mirrors, and put together again with the lamps you ask for. stage.js does the same in the browser;
this is for the still pictures. Needs numpy and opencv."""
import numpy as np, cv2, os
S=int(os.environ.get('S',1))  # pixels for each pixel of the original: 2 is as sharp as the photograph gets
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
src=cv2.imread(HERE+'../img/stage.webp')[:,:,::-1]
src=cv2.resize(src,(1890*S,832*S),interpolation=cv2.INTER_AREA).astype(np.float32)/255
lin=np.where(src<=.04045,src/12.92,((src+.055)/1.055)**2.4)
H,W=lin.shape[:2];yy,xx=np.mgrid[0:H,0:W].astype(np.float32)/S
LAMPS=[(231,56),(705,56),(1181,56),(1657,56)];R=33
MIR=[(112,199,360,509),(585,199,831,509),(1058,199,1305,509),(1546,199,1779,509)]
hsv=cv2.cvtColor((src*255).astype(np.uint8),cv2.COLOR_RGB2HSV)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
# glass: inside the mirror, above the chair
glass=np.zeros((H,W),np.float32)
for x0,y0,x1,y1 in MIR: glass[int(y0*S):int(y1*S),int(x0*S):int(x1*S)]=1
red=((hsv[...,0]<9)|(hsv[...,0]>172))&(hsv[...,1]>95)&(yy>405)
red=cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9*S,9*S)))
glass=cv2.GaussianBlur(glass*(1-red),(0,0),1.2*S)
globe=np.zeros((H,W),np.float32)
for x,y in LAMPS: globe=np.maximum(globe,smooth(R+1.2,R-1.2,np.hypot(xx-x,yy-y)))
def scene(on,day=.2,amb=.05):
    out=lin*np.array([.55,.72,1.0])*amb
    for i,k in enumerate(on):
        if not k: continue
        x,y=LAMPS[i];d=150.
        r=np.sqrt((xx-x)**2+(yy-y)**2+d*d)
        E=(d/r)**2.1*1.55
        # the light a chair gets: from above, and it stays in its own bay
        side=np.exp(-((xx-x)/300)**2)
        E=E*(.35+.65*side)
        E+=np.exp(-((xx-x-4)/165)**2)*np.exp(-((yy-520)/330)**2)*.62
        out+=lin*(1-glass*.97)[...,None]*np.array([1.0,.78,.53])*(E*k)[...,None]
    # the street in the mirror
    st=lin**1.15
    out=out*(1-glass[...,None])+glass[...,None]*(st*np.array([.55,.80,1.0])*day+out*.2)
    for i,k in enumerate(on):
        x,y=LAMPS[i];g=smooth(R+1.2,R-1.2,np.hypot(xx-x,yy-y))[...,None]
        ball=(.55+.45*np.clip(1-np.hypot(xx-x,yy-y)/R,0,1)[...,None]**.5)
        out=out*(1-g)+g*(lin*.05*np.array([.6,.75,1.])+k*ball*np.array([1.0,.80,.52])*3.4)
    return out
def finish(l,grain=.006):
    b=sum(cv2.GaussianBlur(np.clip(l-.55,0,4),(0,0),s*S)*w for s,w in ((6,.22),(28,.16),(90,.14)))
    l=l+b
    a,b_,c,d,e=2.51,.03,2.43,.59,.14
    l=l*1.05;t=np.clip((l*(a*l+b_))/(l*(c*l+d)+e),0,1)
    s=np.where(t<=.0031308,t*12.92,1.055*t**(1/2.4)-.055)
    return s
