# 3 of 3. How far each cut-out reaches to the left and right of its middle, in parts of the picture's height: at the height of the
# name (one line, or two), and below it, where the texts stand.
import os, numpy as np
WORK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work','')
from PIL import Image
two={'high-fade':'l','braids-fade':'l'}
for n in ['waves-taper','high-fade','taper-lineup','mullet-burst','braids-fade','drop-fade','low-taper']:
    a=np.asarray(Image.open(f'{WORK}{n}-bust.png'))[...,3]>110; H,W=a.shape
    def reach(y0,y1):
        r=a[int(y0*H):int(y1*H)]; x=np.where(r.any(0))[0]; return (W/2-x.min())/H,(x.max()-W/2)/H
    one=reach(.27,.53); dbl=reach(.13,.67); low=reach(.60,.90)
    l=dbl[0] if two.get(n)=='l' else one[0]; r=one[1]
    print(n, 'cut: [%.2f, %.2f, %.2f, %.2f]'%(l,r,low[0],low[1]))
