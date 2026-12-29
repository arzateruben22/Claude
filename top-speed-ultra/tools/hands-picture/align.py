import cv2,numpy as np
G='/tmp/claude-0/s/555222964125/scratchpad/hands/'
T=cv2.imread(G+'pic/target.png')[34:314,0:557]; S=cv2.imread(G+'grip/s7/hands-chad.png')
K=1.5
def g(a): return cv2.GaussianBlur(cv2.cvtColor(a,6),(0,0),1.2).astype(np.float32)
# target px -> sheet px : start with plain scale
A0=np.array([[960/557,0,480],[0,490/280,860]],np.float64)
Sg=g(S)
def grad(a): return cv2.magnitude(cv2.Sobel(a,5,1,0),cv2.Sobel(a,5,0,1))
pts=[]
W=lambda A:cv2.warpAffine(S,A,(557,280),flags=cv2.INTER_AREA|cv2.WARP_INVERSE_MAP)
B=grad(g(W(A0))); Tg=grad(g(T))
# patches free of hands
P=[(279,22),(279,60),(238,90),(320,90),(278,128),(205,40),(350,40),(170,58),(388,58),(165,215),(391,215),(278,210),(240,210),(318,210),(100,12),(455,12),(200,150),(355,150),(278,170),(278,270),(20,170),(540,170)]
src=[];dst=[]
for x,y in P:
  r=16;R=30
  if y-r<0 or y+r>280 or x-r<0 or x+r>557: 
    continue
  t=Tg[y-r:y+r,x-r:x+r]; y0,x0=max(0,y-R),max(0,x-R); w=B[y0:min(280,y+R),x0:min(557,x+R)]
  c=cv2.matchTemplate(w,t,cv2.TM_CCOEFF_NORMED); _,m,_,l=cv2.minMaxLoc(c)
  d=(x0+l[0]+r-x,y0+l[1]+r-y); print((x,y),'shift',d,round(m,2))
  if m>.5: src.append((x,y)); dst.append(A0@np.array([x+d[0],y+d[1],1]))
src=np.float32(src);dst=np.float32(dst)
Hm,inl=cv2.findHomography(src,dst,cv2.RANSAC,4); A,ia=cv2.estimateAffine2D(src,dst,ransacReprojThreshold=4)
e=lambda p:np.linalg.norm(p-dst,axis=1)
print('affine',A.round(4).tolist(),'resid(sheet px)',e((A@np.c_[src,np.ones(len(src))].T).T).round(1)); print('H resid',e(cv2.perspectiveTransform(src[None],Hm)[0]).round(1),inl.ravel())
np.save('A.npy',A)
b=cv2.warpAffine(S,A,(557,280),flags=cv2.INTER_AREA|cv2.WARP_INVERSE_MAP)
ck=T.copy(); 
for j in range(0,280,20):
  for i in range(0,557,20):
    if (i//20+j//20)%2: ck[j:j+20,i:i+20]=b[j:j+20,i:i+20]
mix=np.dstack([g(b),g(b)*.5+g(T)*.5,g(T)]).astype(np.uint8)
cv2.imwrite('align.png',cv2.resize(np.vstack([ck,mix]),None,fx=2.6,fy=2.6,interpolation=3))
