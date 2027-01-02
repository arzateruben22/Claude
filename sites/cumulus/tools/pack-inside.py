import numpy as np,OpenEXR,os
from PIL import Image
from scipy import ndimage as N
P='work/'; OUT='../img/'
def exr(n):
    ch=OpenEXR.File(P+n).channels(); return np.asarray(ch[[k for k in ch if k.startswith('RGB')][0]].pixels)[...,:3].astype(np.float32)
I=exr('inside.exr'); print(I.shape)
M={k:np.asarray(v.pixels).astype(np.float32) for p in OpenEXR.File(P+'open.exr').parts for k,v in p.channels.items()}
idx=np.rint(M[[k for k in M if 'ndex' in k][0]]); H,W=idx.shape; x0,x1,y0,y1=[int(round(v)) for v in (.14*W,.86*W,.25*H,.85*H)]
m=(idx[y0:y1,x0:x1]==9); m=N.binary_closing(m,iterations=2); m=N.binary_opening(m,iterations=2)
lab,n=N.label(m); big=N.sum(m,lab,range(1,n+1)); print('areas',sorted(big.astype(int))[-8:])
keep=np.isin(lab,[i+1 for i,b in enumerate(big) if b>9000]); m=N.gaussian_filter(keep.astype(float),1.2)
sq=lambda x: np.clip(np.maximum(x,0)/(1+np.maximum(x,0)),0,1)**(1/2.2)
c=Image.fromarray((sq(I)*255+.5).astype('u1')).resize((760,1267),3); mm=Image.fromarray((m*255).astype('u1')).resize((190,1267),3)
o=Image.new('RGB',(950,1267)); o.paste(c,(0,0)); o.paste(mm.convert('RGB'),(760,0)); o.save(OUT+'inside.webp',quality=80,method=6); o.save(P+'inside.png'); print(os.path.getsize(OUT+'inside.webp')//1024,'KB')
