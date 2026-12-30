"""Pictures of the film into the site. pack.py [test]"""
import sys, os
from PIL import Image
os.chdir('/tmp/claude-0/s/309391030655/scratchpad/cle')
out='/home/user/Claude/sites/md-cleaning/img/film/'
os.makedirs(out,exist_ok=True)
T=len(sys.argv)>1
def put(src,name,size=None,q=82,mode='RGB'):
    if not os.path.exists(src): print('missing',src); return
    i=Image.open(src).convert(mode)
    if size: i=i.resize(size,Image.LANCZOS)
    i.save(out+name+'.webp',quality=q,method=6,alpha_quality=90); print(name,i.size,os.path.getsize(out+name+'.webp')//1024,'KB')
for v,a,b in (('wide','t_a.png','t_b.png'),('tall','t_d.png','t_c.png')):
    put(a if T and not os.path.exists(f'shut-{v}.png') else f'shut-{v}.png',f'shut-{v}')
    put(b if T and not os.path.exists(f'open-{v}.png') else f'open-{v}.png',f'open-{v}')
    d=Image.open(f'door-{v}.png');put(f'door-{v}.png',f'door-{v}',None,90,'L')
for k in ('clean','dirty'):
    put(f'car-{k}.png',f'car-{k}',None,84,'RGBA'); put(f'car-{k}.png',f'car-{k}-1400',(1400,644),82,'RGBA')
put('m0-hi.png' if os.path.exists('m0-hi.png') else 'm1.png','paint',(1400,1050),80)
put('m1-hi.png' if os.path.exists('m1-hi.png') else 'm1.png','bead',(1400,1050),84)
put('swirls.png','swirls',None,70,'L')
