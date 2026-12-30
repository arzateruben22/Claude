import numpy as np
from scipy.optimize import least_squares
# car: x forward, y left (its left side is the one we see), z up. origin: middle between front wheels on the floor. picture px in the 590x256 crop
P=np.array([[0,.88,0],[-2.865,.88,0],[0,-.80,0],[0,.92,.355],[-2.865,.92,.355],[.86,0,.64],[-1.55,0,1.42],[.86,0,.20]],float)
q=np.array([[995,740],[1548,637],[318,702],[1000,574],[1583,489],[400,468],[1010,40],[430,655]],float)/3
w=np.array([1,1,1,1,1,.8,.3,.4])
def proj(p,P):
    f,az,el,d,cx,cy=p
    t=np.array([-1.2,0,.6]);D=np.array([np.cos(az)*np.cos(el),np.sin(az)*np.cos(el),np.sin(el)])
    F=-D;R=np.cross(F,[0,0,1]);R/=np.linalg.norm(R);U=np.cross(R,F);C=t+D*d;v=P-C
    return np.c_[f*(v@R)/(v@F)+cx,-f*(v@U)/(v@F)+cy],C
best=None
for az in (.5,.7,.9):
  for d in (5,8,12):
    r=least_squares(lambda p:np.r_[((proj(p,P)[0]-q)*w[:,None]).ravel(),(p[4]-295)*.02,(p[5]-128)*.02,(p[3]-8)*.3],[100*d,az,.08,d,295,128])
    if best is None or r.cost<best.cost:best=r
p=best.x;print(best.cost,p,'C',proj(p,P)[1]);print(np.c_[proj(p,P)[0]*3,q*3].round())
for D0 in (7,9,11):
    r=least_squares(lambda p:np.r_[((proj(p,P)[0]-q)*w[:,None]).ravel(),(p[4]-295)*.02,(p[5]-128)*.02,(p[3]-D0)*30],[100*D0,.52,.08,D0,295,128]);p=r.x
    e=(proj(p,P)[0]-q)*3;print(D0,p.round(3).tolist(),'C',proj(p,P)[1].round(2),'maxerr',np.abs(e).max().round(1),np.abs(e).max(1).round())
