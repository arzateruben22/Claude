import sys
from PIL import Image, ImageChops
a=Image.open(sys.argv[1]).convert('RGB'); b=Image.open(sys.argv[2]).convert('RGB')
d=ImageChops.difference(a,b).convert('L'); h=d.histogram(); n=sum(h)
print(sys.argv[2].split('/')[-1], 'max', d.getextrema()[1], 'px>8:', round(100*sum(h[9:])/n,3),'%')
