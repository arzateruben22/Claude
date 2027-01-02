# the foam as a height map: car from above, dilated and rounded, with a coat of uneven foam, and foam on the floor round it
import OpenEXR,numpy as np
from scipy import ndimage as N
from scipy.spatial import cKDTree
P='work/'
f=OpenEXR.File(P+'maps.exr'); C={k:v.pixels for p in f.parts for k,v in p.channels.items()}
a=C['ViewLayer.Combined'][...,3]; z=np.where(a>.5,C['ViewLayer.Position.Z'],0).astype(np.float32); z=np.clip(z,0,2)
H,W=z.shape; mm=5200/H            # millimetres a pixel
px=lambda cm: cm*10/mm
rng=np.random.default_rng(11)
def noise(scale_cm,seed,stretch=(1,1)):
    r=np.random.default_rng(seed); gh,gw=int(H/px(scale_cm)/stretch[0])+4,int(W/px(scale_cm)/stretch[1])+4
    g=r.standard_normal((gh,gw)).astype(np.float32); y=np.linspace(1,gh-3,H); x=np.linspace(1,gw-3,W)
    return N.map_coordinates(g,np.meshgrid(y,x,indexing='ij'),order=3,mode='nearest')/.8
def bumps(size_cm,seed,jit=.9,wx=0,wy=0):
    """round heaps, as in whipped foam: distance to the nearest of many points"""
    r=np.random.default_rng(seed); s=px(size_cm); gy,gx=np.mgrid[-1:H/s+1,-1:W/s+1]; pts=np.stack([gy.ravel(),gx.ravel()],1)+r.uniform(-jit/2,jit/2,(gy.size,2)); pts*=s
    rad=s*r.uniform(.62,1.05,len(pts)); yy,xx=np.mgrid[0:H,0:W].astype(np.float32); q=np.stack([(yy+wy).ravel(),(xx+wx).ravel()],1)
    d,i=cKDTree(pts).query(q,k=4,workers=4); h=np.sqrt(np.clip(1-(d/rad[i])**2,0,1))*(rad[i]/s); k=9.
    h=np.log(np.exp(k*h).sum(1))/k; return (h-h.min()).reshape(H,W).astype(np.float32)
car=N.binary_closing(a>.5,iterations=int(px(3))); out=N.distance_transform_edt(~car)*mm/10      # cm from the car
r=int(px(1.8)); yy,xx=np.mgrid[-r:r+1,-r:r+1]; ball=np.sqrt(np.clip(r*r-yy*yy-xx*xx,0,None))*mm/1000
disk=(yy*yy+xx*xx)<=r*r
body=N.grey_dilation(z,footprint=disk,structure=ball-ball.max()); body=N.gaussian_filter(body,px(.9))
warp=(noise(22,3)*px(3.5),noise(22,4)*px(3.5)); G=N.gaussian_filter
# whipped: soft pillows of three sizes, each rounded off so that no crack is left between them, and a slow swell under all
p1=G(bumps(24,7,wx=warp[0],wy=warp[1]),px(1.5)); p2=G(bumps(11,8,wx=warp[1],wy=warp[0]),px(.75)); p3=G(bumps(4.6,9,wx=warp[0]*.5,wy=warp[1]*.5),px(.32))
coat=.016+.006*noise(44,5)+.040*p1+.019*p2*(.5+.5*np.clip(noise(30,21)+.6,0,1.4))+.0065*p3*np.clip(.55+.6*noise(18,22),0,1.3)
# where it has slid: long soft ridges that run downhill on the glass and the flanks
bz=G(z,px(2)); gy,gx=np.gradient(bz,mm/1000); st=np.hypot(gx,gy); run=np.clip((st-.18)/.5,0,1)
coat=coat*(1-.35*run); coat=np.clip(coat,.010,None).astype(np.float32)
# on the floor: a skirt along the car that thins out to islands
edge=np.exp(-np.clip(out,0,None)/13)*1.25+.42*noise(26,12)+.30*noise(10,13)+.14*noise(4,14)-.30
fl=np.clip(edge,0,1); fl=fl/(fl+.28)*1.28
floor=G(fl,px(.5))*(.014+.040*G(bumps(13,15,wx=warp[0],wy=warp[1]),px(.9))+.016*G(bumps(5.5,16),px(.4)))
over=np.clip(1-out/2.6,0,1); over=over*over*(3-2*over)
h=np.maximum((body+coat)*over,floor); h=np.maximum(h,floor)
h=np.where(car|(over>.98),body+coat,h)
h=N.gaussian_filter(h,1.1).astype(np.float32); th=np.where(car,h-z,h).astype(np.float32)
np.savez(P+'foam.npz',h=h,z=z,car=car,th=th,floor=fl.astype(np.float32)); print(h.max(),th[car].mean(),W,H)
from PIL import Image
gy,gx=np.gradient(h,mm/1000); n=np.stack([-gx,-gy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); l=np.array([-.5,-.55,.67]); s=np.clip((n@l),0,1)
Image.fromarray((np.clip(s,0,1)*255).astype('u1')).resize((520,1040)).save(P+'foam-shade.png')
