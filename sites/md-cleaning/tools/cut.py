"""The car on its own: car-clean (windows darkened) and car-dirty (mud painted over its own light and shade), one shared outline."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
G=nd.gaussian_filter
i=Image.open('big.png').convert('RGB');a=np.asarray(i).astype(np.float32)/255;L=a@[.3,.59,.11];H,W=L.shape
low=[(0,800),(196,812),(212,840),(245,862),(265,900),(300,925),(345,939),(440,942),(500,934),(540,913),(565,889),(700,896),(880,906),(1060,912),(1066,929),(1135,935),(1150,950),(1190,975),(1230,987),(1300,989),(1370,976),(1420,950),(1455,915),(1480,872),(1494,848),(1560,835),(1700,806),(1850,779),(1925,762),(1937,785),(1960,820),(2000,845),(2050,853),(2100,850),(2140,835),(2172,800),(2192,755),(2200,700),(2360,690)]
line=np.interp(np.arange(W),*zip(*low));yy,xx=np.mgrid[0:H,0:W]
under=yy>line
white=(a.min(2)>.905)|under
lab,n=nd.label(white);out=np.isin(lab,np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]])[1:])
car=~out;car=nd.binary_opening(car,iterations=3);lab,n=nd.label(car);car=lab==1+np.argmax(nd.sum(car,lab,range(1,n+1)));car=nd.binary_fill_holes(car)
car=nd.binary_erosion(car,iterations=2);A=np.clip(G(car.astype(np.float32),1.5)*1.25-.15,0,1)
# a white halo at the edge takes the colour from 5 px further in
idx=nd.distance_transform_edt(~nd.binary_erosion(car,iterations=5),return_distances=False,return_indices=True)
c=a[idx[0],idx[1]];
def poly(p):
    m=Image.new('L',(W,H));ImageDraw.Draw(m).polygon(p,fill=255);return G(np.asarray(m)/255.,1.5)
win=np.clip(poly([(800,300),(1020,112),(1100,100),(1545,98),(1530,170),(1470,312),(860,300)])+poly([(1545,345),(1560,290),(1600,190),(1640,130),(1770,118),(1835,300),(1700,310)])+poly([(1785,130),(1860,150),(1985,240),(1950,262),(1862,275)]),0,1)
sat=c.max(2)-c.min(2);k=win*np.clip((.16-sat)/.08,0,1)*np.clip((L-.10)/.25,0,1);k=G(k,1.2)
cool=np.stack([L*.13+.012,L*.155+.015,L*.18+.02],2);clean=c*(1-k[...,None])+cool*k[...,None]
clean=clean*(1-.35*(win*np.clip((sat-.16)/.1,0,1))[...,None])   # the red seats sit in shade
# mud
rng=np.random.default_rng(7)
def nz(s,r=1):
    n=G(rng.standard_normal((H,W)).astype(np.float32),s,mode='wrap');return n/n.std()*r
CL=clean@[.3,.59,.11];base=G(CL,14);fine=CL-G(CL,9)
hgt=np.clip((yy-70)/(line-70),0,1)                       # 0 at the roof, 1 at the floor
shade=.44+.40*np.clip(G(CL,24)*1.6,0,1)**.6+.20*(1-hgt)
shade=shade*(1+np.clip(fine*.75,-.35,.22))+.035*nz(26)+.02*nz(6)+.012*nz(1.6)
gap=np.clip((.045-CL)/.045,0,1)*np.clip((G(CL,5)-CL)*18,0,1);shade*=1-.6*gap
shade=np.clip(shade,.03,1)
tan=np.array([.60,.535,.455]);wet=np.array([.34,.275,.21])
thick=np.clip(.86+.12*hgt+.06*nz(34),0,.985)
sp=nz(1.7)+.8*nz(12)+1.9*(hgt-.7);splat=.55*np.clip((sp-1.75)*1.3,0,1)*np.clip((hgt-.25)*3,0,1)
ru=G(rng.standard_normal((H,W)).astype(np.float32),(38,1.7));ru/=ru.std();runs=np.clip((ru-1.7)*.6,0,1)*np.clip(1.25-hgt,0,1)
tone=tan*(1-splat[...,None])+wet*splat[...,None];tone=tone*(1-.28*runs[...,None])
mud=tone*shade[...,None]*1.2
grain=nz(.8);mud*=(1+.022*grain)[...,None]
lamp=np.clip(poly([(880,560),(1000,520),(1180,492),(1262,520),(1190,585),(1120,605),(900,600)]),0,1)
thick=thick*(1-.45*lamp)*(1-.3*win)
glint=np.clip((CL-.80)/.2,0,1)*(1-win)*.35
d=clean*(1-thick[...,None])+mud*thick[...,None];d=d+glint[...,None]*.35
x0,y0,x1,y1=120,40,2260,1024
def save(rgb,name):
    o=np.dstack([np.clip(rgb,0,1),A]);im=Image.fromarray((o*255+.5).astype('uint8'),'RGBA').crop((x0,y0,x1,y1));im.save(name+'.png');return im
A1=save(clean,'car-clean');B1=save(d,'car-dirty')
bg=Image.new('RGBA',(A1.width,A1.height*2),(46,52,62,255));bg.alpha_composite(B1,(0,0));bg.alpha_composite(A1,(0,A1.height));bg.convert('RGB').resize((1284,1181)).save('t.png');print(A1.size)
