"""img/stage.webp and img/stage-map.webp from the photograph: the wall with no hands on its clock, and a map of it: red is mirror
glass, green is how far something stands in front of the wall, blue is leather and chrome. Takes the photograph enlarged to
7560 x 3328 (wall-4x.png) and the four chairs cut out of it (m0.png to m3.png) from the folder it is started in."""
import numpy as np, cv2
from PIL import Image
big=cv2.imread('wall-4x.png')                       # 7560 x 3328, BGR
w=cv2.resize(big,(3780,1664),interpolation=cv2.INTER_AREA)
# the clock: take the hands off the face
cx,cy=944*2,321*2;r=62*2
box=w[cy-r:cy+r,cx-r:cx+r].copy();g=cv2.cvtColor(box,cv2.COLOR_BGR2GRAY)
yy,xx=np.mgrid[-r:r,-r:r];d=np.hypot(xx,yy)
m=((g<150)&(d<50*2)).astype(np.uint8);m=cv2.dilate(m,np.ones((9,9),np.uint8));m[d>51*2]=0
clean=cv2.inpaint(box,m,9,cv2.INPAINT_TELEA);soft=cv2.GaussianBlur(clean,(0,0),7)
a=cv2.GaussianBlur(m.astype(np.float32),(0,0),2)[...,None];w[cy-r:cy+r,cx-r:cx+r]=(clean*(1-a)+soft*a).astype(np.uint8)
IMG=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../img/'
Image.fromarray(w[:,:,::-1]).save(IMG+'stage.webp',quality=70,method=6)
# the map, one pixel for each pixel of the original
H,W=832,1890;chair=np.zeros((H,W),np.float32)
for n,(a0,b0) in enumerate([(20,420),(510,900),(990,1410),(1480,1880)]):
    al=Image.open(f'm{n}.png').convert('RGBA').split()[-1];al=np.array(al.resize((b0-a0,832-385),Image.LANCZOS),np.float32)/255
    chair[385:832,a0:b0]=np.maximum(chair[385:832,a0:b0],al)
src=cv2.cvtColor(cv2.resize(big,(W,H),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB);hsv=cv2.cvtColor(src,cv2.COLOR_RGB2HSV)
# the reflections of the headrests are in the glass, not in front of it
ref=[(280,408,326,482),(713,408,740,482),(1140,408,1162,482),(1562,408,1607,482),(260,472,362,508),(688,472,800,508),(1100,472,1160,508),(1552,470,1580,508)]
for x0,y0,x1,y1 in ref: chair[y0:y1,x0:x1]*=0
hard=(chair>.5).astype(np.uint8);hard=cv2.morphologyEx(hard,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
# what the cutting missed: the far arm of the first chair, the posts and the feet
for poly in ([(80,588),(134,588),(136,640),(128,646),(118,612),(98,612),(92,692),(104,700),(84,702),(80,640)],):
    cv2.fillPoly(hard,[np.array(poly,np.int32)],1)
for x,(l,rr) in zip((200,697,1190,1680),((92,302),(596,800),(1088,1295),(1588,1792))):
    cv2.rectangle(hard,(x-22,738),(x+22,812),1,-1);cv2.fillPoly(hard,[np.array([(l,831),(x-20,808),(x+20,808),(rr,831)],np.int32)],1)
glass=np.zeros((H,W),np.float32)
for x0,y0,x1,y1 in [(112,199,360,509),(585,199,831,509),(1058,199,1305,509),(1546,199,1779,509)]: glass[y0:y1,x0:x1]=1
body=cv2.dilate(hard,np.ones((3,3),np.uint8))
glass*=(1-body);glass=cv2.GaussianBlur(glass,(0,0),.8)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
dist=cv2.distanceTransform(hard,cv2.DIST_L2,5);round_=np.clip(dist/26,0,1);chairD=cv2.GaussianBlur(hard.astype(np.float32),(0,0),2.2)*(.72+.28*cv2.GaussianBlur(round_,(0,0),5))
depth=np.maximum(chairD,.16*cv2.GaussianBlur(((yy>566)&(yy<600)).astype(np.float32),(0,0),3))
depth=np.maximum(depth,.10*cv2.GaussianBlur((yy>600).astype(np.float32),(0,0),6))
for x in (231,705,1181,1657): depth=np.maximum(depth,.5*np.clip((40-np.hypot(xx-x,yy-56))/8,0,1)); 
out=np.stack([glass,depth,cv2.GaussianBlur(hard.astype(np.float32),(0,0),1)],-1);out=(np.clip(out,0,1)*255).astype(np.uint8)
Image.fromarray(out).save(IMG+'stage-map.webp',lossless=True,method=6)
