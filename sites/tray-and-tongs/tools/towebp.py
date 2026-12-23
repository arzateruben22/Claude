"""The props as the page loads them."""
import os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
O='../img/'
ease=lambda v: np.clip(v,0,1)**2*(3-2*np.clip(v,0,1))
def faded(p):
    """A shadow stays close to its thing and is gone before the picture ends."""
    a=np.asarray(Image.open(p).convert('RGBA')).astype(np.float32).copy(); h,w=a.shape[:2]; y,x=np.mgrid[0:h,0:w]; edge=np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y)).astype(np.float32); solid=a[...,3]>250
    far=cv2.distanceTransform((~solid).astype(np.uint8),cv2.DIST_L2,5); room=np.minimum(far+edge,w*.085)
    a[...,3]=np.where(solid,a[...,3],a[...,3]*ease(1.1-1.1*far/np.maximum(room,1))*ease(edge/12)); return Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
def on_table(i):
    """The tray with room for its whole shadow: the picture grows from 42 to 45 cm."""
    a=np.asarray(i).astype(np.float32).copy(); k=i.size[0]/42; a[...,3]=np.where(a[...,3]>250,255,np.where(a[...,3]>205,a[...,3],0)); W=round(45*k); at=round(1.5*k)
    front=Image.new('RGBA',(W,W)); front.paste(Image.fromarray(a.astype(np.uint8),'RGBA'),(at,at)); y,x=np.mgrid[0:W,0:W]
    def shade(dx,dy,blur,dark):
        m=Image.fromarray((np.hypot(x-W/2-dx*k,y-W/2-dy*k)<19.8*k).astype(np.uint8)*255); return np.asarray(m.filter(ImageFilter.GaussianBlur(blur*k))).astype(np.float32)/255*dark
    far,near=shade(.62,.8,.78,.44),shade(.16,.22,.2,.4); al=1-(1-far)*(1-near); s=np.zeros((W,W,4),np.uint8); s[...,:3]=(52,24,18); s[...,3]=(al*255).astype(np.uint8)
    return Image.alpha_composite(Image.fromarray(s,'RGBA'),front)
def fresh_shadow(i,cm,side,top):
    """The thing itself, in a picture with room for its whole shadow: side cm more left, right and below, top cm more above."""
    a=np.asarray(i).astype(np.float32).copy(); k=i.size[0]/cm; a[...,3]=np.where(a[...,3]>250,255,np.where(a[...,3]>205,a[...,3],0)); s,u=round(side*k),round(top*k); W,H=i.size[0]+2*s,i.size[1]+s+u
    front=Image.new('RGBA',(W,H)); front.paste(Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA'),(s,u)); solid=np.asarray(front)[...,3]
    def shade(dx,dy,blur,dark):
        m=np.zeros((H,W),np.uint8); x,y=round(dx*k),round(dy*k); m[y:,x:]=solid[:H-y,:W-x]; return np.asarray(Image.fromarray(m).filter(ImageFilter.GaussianBlur(blur*k))).astype(np.float32)/255*dark
    far,near=shade(.55,.7,.42,.42),shade(.14,.18,.16,.4); al=1-(1-far)*(1-near); s_=np.zeros((H,W,4),np.uint8); s_[...,:3]=(52,24,18); s_[...,3]=(al*255).astype(np.uint8)
    return Image.alpha_composite(Image.fromarray(s_,'RGBA'),front)
def clean(i):
    """The box: whiter tissue, and without the dark specks where its corners meet."""
    a=np.asarray(i).copy(); rgb=a[...,:3]; bad=((rgb.max(-1)<95)&(a[...,3]>200)).astype(np.uint8); bad=cv2.dilate(bad,np.ones((7,7),np.uint8)); rgb=cv2.inpaint(rgb[...,::-1].copy(),bad,5,cv2.INPAINT_TELEA)[...,::-1].astype(np.float32)
    sat=(rgb.max(-1)-rgb.min(-1))/np.maximum(rgb.max(-1),1); w=ease((.17-sat)/.08)[...,None]; lit=255*(rgb/255)**.62*np.array([1.0,.985,.965]); a[...,:3]=(rgb*(1-w)+lit*w).clip(0,255).astype(np.uint8); return Image.fromarray(a,'RGBA')
def on_board(i):
    """The cake on the pink board it leaves the shop on. The picture grows from 36 by 26 cm to 38 by 28."""
    a=np.asarray(i).astype(np.float32).copy(); k=i.size[0]/36; solid=a[...,3:]>250
    a[...,:3]=np.where(solid,255*(a[...,:3]/255)**.80*np.array([1.03,1.01,.975]),a[...,:3]); i=Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
    W,H=round(38*k),round(28*k); box=lambda dx=0,dy=0:(round(1.1*k+dx),round(1.1*k+dy),round(36.9*k+dx),round(26.9*k+dy))
    shade=Image.new('L',(W,H)); ImageDraw.Draw(shade).rounded_rectangle(box(.16*k,.2*k),.5*k,fill=96); shade=shade.filter(ImageFilter.GaussianBlur(.24*k))
    out=Image.new('RGBA',(W,H),(55,25,15,0)); out.putalpha(shade)
    board=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(board); d.rounded_rectangle(box(),.5*k,fill=(201,122,139,255)); d.rounded_rectangle(tuple(v-(.09*k if j>1 else 0) for j,v in enumerate(box())),.5*k,fill=(243,172,187,255))
    out=Image.alpha_composite(out,board); front=Image.new('RGBA',(W,H)); front.paste(i,(round(k),round(k))); return Image.alpha_composite(out,front)
for n,w,q in (('pan',1056,82),('disc',1100,84),('tongs',900,84),('box',1200,82),('cake',1200,82),('bag',800,82)):
    p=f'props/{n}.png'
    if not os.path.exists(p): print('waits', n); continue
    i=faded(p)
    if n=='pan':                                        # baking paper is a little darker than the page's own white
        a=np.asarray(i).astype(np.float32).copy(); a[...,:3]*=np.array([.965,.955,.945]); i=Image.fromarray(a.astype(np.uint8),'RGBA')
    if n=='cake': i=on_board(i)
    if n=='disc': i=on_table(i)
    if n=='box': i=fresh_shadow(clean(i),40,1.5,0)
    if n=='bag':
        i=fresh_shadow(i,30,1.2,1.2); m=np.asarray(i)[...,3]>250; k=i.size[0]/32.4; ys,xs=np.where(m); i=i.crop((int(xs.min()-1.2*k),int(ys.min()-.5*k),int(xs.max()+1.9*k),int(ys.max()+1.9*k)))
    i=i.resize((w,round(i.size[1]*w/i.size[0])),Image.LANCZOS) if i.size[0]!=w else i; i.save(O+n+'.webp',quality=q,method=6,alpha_quality=85); print(n,i.size,os.path.getsize(O+n+'.webp')//1024,'KB')
