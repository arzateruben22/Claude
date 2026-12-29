import cv2,numpy as np
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'
GAIN=np.array([.88,.885,.94])
def make(big,mL,mR,PX,PY,K):
  t=big.astype(np.float32); H,W=t.shape[:2]; X=lambda x:int((x+PX)*K); Y=lambda y:int((y+PY)*K)
  # the picture's watch out, skin of the other wrist in its place (mirrored, slid down the arm)
  wm=np.zeros((H,W),np.uint8); g=[(388,770),(480,760),(560,800),(640,880),(720,960),(765,1030),(740,1130),(690,1215),(655,1225),(560,1130),(470,1040),(350,1040),(225,1062),(195,1070),(195,970),(255,895),(330,840)]
  cv2.fillPoly(wm,[np.array([(X(x/7),Y(y/7+45)) for x,y in g])],255)
  yy,xx=np.mgrid[0:H,0:W].astype(np.float32); AF=cv2.getAffineTransform(np.float32([(47,172),(106,192),(78,150)]),np.float32([(496,154),(441,181),(470,134)])); px=xx/K-PX; py=yy/K-PY; sx=((AF[0,0]*px+AF[0,1]*py+AF[0,2]+PX)*K).astype(np.float32); sy=((AF[1,0]*px+AF[1,1]*py+AF[1,2]+PY)*K).astype(np.float32)
  cf=np.zeros((H,W),np.uint8); cv2.fillPoly(cf,[np.array([(X(x/7+372),Y(y/7+45)) for x,y in [(545,1075),(600,990),(680,930),(780,895),(860,890),(960,915),(1295,1000),(1295,1645),(500,1645)]])],255); good=cv2.erode(((mR>0)&(cf==0)).astype(np.uint8),np.ones((3,3)),iterations=8); _,lb=cv2.distanceTransformWithLabels(1-good,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); y_,x_=np.nonzero(good); lu=np.zeros((lb.max()+1,2),int); lu[lb[y_,x_]]=np.c_[y_,x_]; nn_=lu[lb]; tR=t[nn_[...,0],nn_[...,1]]; tR=np.where(good[...,None]>0,t,cv2.GaussianBlur(tR,(0,0),5)); src=cv2.remap(tR,sx,sy,1)
  # (its own tone: brought to that of the hand beside the watch)
  ring=(cv2.dilate(wm,np.ones((3,3)),iterations=22)>0)&(wm==0)&(mL>0)&(t[...,2]>t[...,0]*1.25)&(yy<Y(195)); src=src*(t[ring].mean(0)/src[ring].mean(0)); cu=(yy>Y(0))
  a=cv2.GaussianBlur(cv2.dilate(wm,np.ones((3,3)),iterations=4).astype(np.float32)/255,(0,0),4)[...,None]
  cuff=np.zeros((H,W),np.uint8); c=[(130,1145),(165,1105),(225,1066),(350,1046),(470,1046),(560,1130),(630,1215),(660,1235),(660,1290),(630,1372),(560,1260),(430,1160),(280,1115)]; cv2.fillPoly(cuff,[np.array([(X(x/7),Y(y/7+45)) for x,y in c])],255); a=a*(1-cv2.GaussianBlur(cuff.astype(np.float32)/255,(0,0),1.5)[...,None]); t=t*(1-a)+src*a
  # skin and cloth beyond the outline: each outside point takes the nearest inside one
  m=np.maximum(mL,mR); ins=cv2.erode(m,np.ones((3,3),np.uint8),iterations=4); inv=(ins==0).astype(np.uint8); _,lab=cv2.distanceTransformWithLabels(inv,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
  ys,xs=np.nonzero(inv==0); lut=np.zeros((lab.max()+1,2),int); lut[lab[ys,xs]]=np.c_[ys,xs]; n=lut[lab]; s=t[n[...,0],n[...,1]]; t=np.where((ins==0)[...,None],s,t)
  # the sleeve's own cloth, evenly lit, for the part the picture does not show
  q=big[Y(212):Y(212)+58*K,X(470):X(470)+58*K].astype(np.float32); lo=cv2.GaussianBlur(q,(0,0),18); q=(q-lo).mean(2,keepdims=True)*np.ones(3)*1.2+34;q=q.astype(np.float32); q=np.block([[[q],[q[:,::-1]]],[[q[::-1]],[q[::-1,::-1]]]]) if 0 else np.vstack([np.hstack([q,q[:,::-1]]),np.hstack([q[::-1],q[::-1,::-1]])]); q=cv2.resize(q,(126*K,126*K)); y0=(PY+286)*K; t[y0:y0+126*K,2*K:2*K+126*K]=q
  sk=np.clip((t[...,2]/(t[...,0]+1)-1.12)/.2,0,1); sk=cv2.GaussianBlur(sk.astype(np.float32),(0,0),6)[...,None]; t=t*(1-sk)+t*GAIN*sk; cv2.imwrite(P+'tex.jpg',np.clip(t,0,255).astype(np.uint8),[1,92]); cv2.imwrite(P+'texcut.png',cv2.resize(np.clip(t,0,255).astype(np.uint8),None,fx=.8,fy=.8))
