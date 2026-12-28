import sys,glob,os
from PIL import Image, ImageChops, ImageStat
a,b=sys.argv[1:3]
for f in sorted(glob.glob(a+'/*.png')):
    g=b+'/'+os.path.basename(f)
    if not os.path.exists(g): continue
    A,B=[Image.open(x).convert('RGB') for x in (f,g)]; d=ImageChops.difference(A,B); m=sum(ImageStat.Stat(d).mean)/3; big=sum(1 for v in d.convert('L').resize((131,246)).getdata() if v>12)/(131*246)
    print(f'{os.path.basename(f):34s} mean difference {m:.2f} of 255, {100*big:.1f} % of the picture over 12')
