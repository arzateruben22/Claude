# the foam: how thick it lies (T), and the height of everything (h). It follows the body, tears into streaks where it slides, and lies in a skirt on the floor
import OpenEXR,numpy as np
from scipy import ndimage as N
P='work/'
exec(open(P+'foam-base.py').read().split("car=N.binary_closing")[0].split("from scipy.spatial")[0].replace('import OpenEXR,numpy as np\nfrom scipy import ndimage as N','')) if False else None
src=open(P+'foam-base.py').read(); head=src[:src.index("car=N.binary_closing")]; exec(head)
r_=int(px(1.7)); yy_,xx_=np.mgrid[-r_:r_+1,-r_:r_+1]; z=N.grey_closing(z,footprint=(yy_*yy_+xx_*xx_)<=r_*r_).astype(np.float32)   # the gaps between the panels are closed: foam does not fall into them
G=N.gaussian_filter
car=N.binary_closing(a>.5,iterations=int(px(3))); out=N.distance_transform_edt(~car)*mm/10; inn=N.distance_transform_edt(car)*mm/10
# which way is down
b2=G(z,px(1.6)); gy,gx=np.gradient(b2,mm/1000); st=np.hypot(gx,gy); dy,dx=-gy/(st+1e-5),-gx/(st+1e-5)
k=np.clip((st-.03)/.22,0,1); vy=G(dy*k+(1-k)*.9,px(1.5)); vx=G(dx*k,px(1.5)); l=np.hypot(vx,vy)+1e-6; vy/=l; vx/=l
def along(img,cm,steps=18):
    """smear a picture along the way the foam slides"""
    acc=img.copy(); w=1.; 
    for s in (1,-1):
        y,x=np.mgrid[0:H,0:W].astype(np.float32); d=px(cm)/steps*(.28+.72*k)
        for i in range(steps):
            vyy=N.map_coordinates(vy,[y,x],order=1,mode='nearest'); vxx=N.map_coordinates(vx,[y,x],order=1,mode='nearest'); y+=s*d*vyy; x+=s*d*vxx
            f=1-(i+1)/(steps+1); acc+=f*N.map_coordinates(img,[y,x],order=1,mode='nearest'); w+=f
    return acc/w
def unit(q): q=q-q.mean(); return q/(q.std()+1e-6)
s1=unit(along(noise(5.0,31),15)); s2=unit(along(noise(2.1,32),8)); s3=unit(along(noise(.9,33),3.2,10)); big=unit(noise(38,34)); mid=unit(noise(17,35))
warp=(noise(22,3)*px(3.5),noise(22,4)*px(3.5)); p1=G(bumps(21,7,wx=warp[0],wy=warp[1]),px(1.3)); p2=G(bumps(8.5,8,wx=warp[1],wy=warp[0]),px(.55)); p3=G(bumps(3.6,9,wx=warp[0]*.5,wy=warp[1]*.5),px(.26)); p4=G(bumps(1.7,10),px(.14))
slope=np.clip((st-.30)/.9,0,1); sm=lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# it lies on everything. Where the body falls away it slides, in tongues, and lets go between them
slide=sm(.10,.62,G(st,px(1.0)))*sm(1.5,5,inn)*sm(36,10,inn)
tongues=sm(.55,1.55,s1*.80+s2*.25+.45*mid)
T=1.10+.05*unit(p2)-.86*slide*tongues
# a few places it has slipped off by itself, long ones, the way it slides
slip=sm(2.15,3.0,s1*.62+mid*.55+big*.55+.18*s2); T-=1.05*slip*(inn>6)
T=np.clip(T,0,1); body=T
# over the edge of the body and on the floor round it: one coat, then clots, then lace
lump=.5*unit(noise(9,41))+.30*unit(noise(4,42))+.16*unit(noise(1.6,43)); wide=7.5+4.5*mid+4*big+3.0*lump
skirt=sm(0,1,(wide-out)/3.2)
clot=sm(.62,1.15,lump+.45*big+.3*mid-np.clip(out-9,0,None)*.020+.25)*np.clip(1.25-out/70,0,1)
F=np.maximum(skirt,clot); T=np.where(car,T,F).astype(np.float32); T=np.where(car,G(T,px(.55)),G(T,px(.22))).astype(np.float32)
tex=(.62+.16*unit(p1)+.085*unit(p2)+.030*unit(p3)+.060*s1*(.35+slide)+.022*s2); tex=np.clip(tex,.05,1.6)
fall=np.clip(1-out/5.5,0,1); edge=z*0; edgeh=N.gaussian_filter(np.where(car,z,0),px(1.0))
thick=np.sqrt(np.clip(T,0,1))*(.052*tex+.003)
# the foam hangs over the edge and rounds off to the floor
hole=N.distance_transform_edt(~car,return_distances=False,return_indices=True); rim=z[tuple(hole)]; over=np.sqrt(np.clip(1-(out/np.maximum(wide*.55,1))**2,0,1))*np.minimum(rim,.5)
h=np.where(car,z+thick,np.maximum(over*T,thick*1.1)); h=G(h,px(.45)).astype(np.float32)
np.savez(P+'foam.npz',h=h,z=z,car=car,T=T,th=thick.astype(np.float32),s3=s3.astype(np.float32)); print(T[car].mean(),T.mean(),h.max())
from PIL import Image
Image.fromarray((T*255).astype('u1')).resize((520,1040)).save(P+'T.png')
