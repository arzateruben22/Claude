# Chad's hands out of the owner's picture. Needs opencv-python-headless and scipy. HP = a work folder holding panel.png,
# the sheet's crop (0,34)-(557,314). Run cut.py (the masks), then skin.py (the skin with its light taken down).
import os, sys; F=os.environ['HP']
import sys; sys.path.insert(0,F+'/py')
import cv2, numpy as np
from scipy import ndimage as nd
K=4; a=cv2.imread(F+'/panel.png')[...,::-1].copy(); H,W=a.shape[:2]
def curve(P,n=10):
    P=np.array(P,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); o=[]
    for i in range(1,len(Q)-2):
        for t in np.linspace(0,1,n,endpoint=False):
            p0,p1,p2,p3=Q[i-1:i+3]; o.append(.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3))
    return np.array(o+[P[-1]])
S=8
def fill(P):
    m=np.zeros((H*K,W*K),np.uint8); cv2.fillPoly(m,[np.round(np.array(P)*K*16).astype(np.int32)],255,cv2.LINE_AA,4); return m/255.
L_hand=[(30,196.5),(35,189),(42,180),(49,171),(54,163),(55.5,157),(56,148),(57,140),(58.5,132),(59.5,124),(60.5,117),(63,112),(67,109),(69,104),(71,99),(75,95),(80,92),(83,86),(88,82),(94,79),(98,76),(100,71),(103,67),(108,63),(113,61.5),(117.5,62),(120,58.5),(124,55.5),(130,54),(137,54.5),(143,57),(148.5,60.5)]
L2=[(148.5,60.5),(145,64),(141,69),(137,76),(134.5,80),(134,86),(134.5,93),(137,100),(140.5,109),(146,109.5),(149,107),(152,103),(158,99.5),(164,96),(169,97.5),(173,102),(174.3,107),(172.5,114),(170,119),(165,124),(162,129),(159,136),(155,143),(152,151),(147,160),(140,167),(130,172.5),(122,176),(115,181),(109,189),(102,200),(97,209),(94,216),(92,220)]
Lcu=[(92,220),(88,213),(80,205),(70,198),(60,194.5),(52,193.8),(40,194.5),(30,196.5)]
Lcd=[(30,196.5),(24,202),(20,208.5)],[(20,208.5),(28,205.5),(40,203.8),(52,205),(64,209),(74,216),(82,224),(87,232),(90,240)],[(90,240),(93,233),(94,227),(92,220)]
R1=[(406.5,57.5),(411,54.5),(416,53),(424,53),(430,53.2),(434,55.5),(437,59),(439,61),(444,62),(449,66),(455,72),(460,78),(466,80.5),(472,84),(476,89),(477.5,93),(482,96),(486,101),(488,109),(491,113),(494.5,120),(496,130),(498,140),(499.5,148),(500.5,158),(501,166),(505,171),(509,176.5)]
R2=[(450.5,197),(446,191),(441,184.5),(436,181),(428,178),(420,173.5),(412,167),(406,158),(402,149),(400.5,143),(396,135),(393.5,127),(391,122),(386,117),(383.2,110),(382,104),(385,99.5),(391,95),(397,96.5),(402,100),(406,105),(410,110),(416,110),(419,105),(422,98),(424.5,91),(424,84),(424,80),(421,75),(418,69),(417,65),(413,61),(409,59),(406.5,57.5)]
Rcu=[(509,176.5),(498,173),(488,172.2),(477,174),(468,178),(460,184),(454,191),(450.5,197)]
Rcd=[(509,176.5),(515,181),(519,186),(522.5,190)],[(522.5,190),(515,187.5),(505,185.3),(495,185.7),(484,188.5),(474,194),(465,202),(459,210),(456,217),(454.5,221.5)],[(454.5,221.5),(452,216),(449.5,209),(449.3,203),(450.5,197)]
c=curve
Lh=fill(np.vstack([c(L_hand),c(L2),c(Lcu)])); Rh=fill(np.vstack([c(R1),c(Rcu),c(R2)]))
Lc=fill(np.vstack([c(Lcd[0]),c(Lcd[1]),c(Lcd[2]),c(Lcu)])); Rc=fill(np.vstack([c(Rcd[0]),c(Rcd[1]),c(Rcd[2]),c(Rcu)[::-1]]))
watch=fill(c([(28,190),(31,182),(37,171),(46,162),(56,156.5),(66,153.5),(71,154),(80,160),(90,169),(99,177),(107,187),(108.5,196),(104,208),(97,220),(92,220.5),(95,211),(92,202),(84,194),(76,188.5),(68,189),(58,193),(46,195.5),(36,196),(28,198)]))
ring=fill(c([(98.5,73),(100.5,69),(106,67.5),(111,67),(114.5,69),(113.5,74.5),(108,75.5),(102,74.5),(98.5,73)]))
up=cv2.resize(a.astype(np.float32),(W*K,H*K),interpolation=cv2.INTER_LANCZOS4).clip(0,255)
# the hands' edge where the picture has it, 3 px either side of the drawn line
hand=np.maximum(Lh,Rh); cuff=np.maximum(Lc,Rc); hard=hand>.5
d=nd.distance_transform_edt(hard)-nd.distance_transform_edt(~hard)      # + inside
rb=cv2.GaussianBlur(up[...,0]-up[...,2],(0,0),1.2); sk=np.clip((rb-16)/16,0,1)
near=(cv2.dilate(np.maximum(cuff,watch).astype(np.float32),np.ones((13,13)))>.2)
b=3*K; w=np.clip(1-np.abs(d)/b,0,1); auto=np.where(d>b,1,np.where(d<-b,0,sk)); mh=np.where(near,hand,auto)
lab,n=nd.label(mh>.5); sz=nd.sum(np.ones_like(lab),lab,range(1,n+1)); keep=np.isin(lab,1+np.argsort(sz)[-2:]); mh=np.where(cv2.dilate(keep.astype(np.uint8),np.ones((5,5)))>0,mh,0)
full=np.clip(np.maximum(mh,cuff),0,1); full=cv2.morphologyEx(full.astype(np.float32),cv2.MORPH_CLOSE,np.ones((5,5))); full=cv2.GaussianBlur(full,(0,0),1.6); full=np.clip((full-.5)*1.5+.5,0,1)
np.savez_compressed(F+'/cut.npz',up=up.astype(np.float32),full=full,cuff=cuff,watch=watch,ring=ring,hand=hand,mh=mh)
cv2.imwrite(F+'/chad-mask.png',(full*255).round().astype(np.uint8)); cv2.imwrite(F+'/chad-cuff.png',(np.minimum(cuff,full)*255).round().astype(np.uint8))
g=np.array([60,200,60],float); o=up*full[...,None]+g*(1-full[...,None])
v=np.hstack([o[45*K:245*K,10*K:185*K],o[45*K:245*K,372*K:535*K]]); cv2.imwrite(F+'/cutview.png',v[...,::-1])
