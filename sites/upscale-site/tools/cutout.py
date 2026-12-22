"""2 of 3. The shop's own photos with the room cut away: one canvas, one head size, standing on one line. Only the room
goes: nobody's face, hair, body or clothes are changed, and nobody is mirrored. python cutout.py writes ../cut/."""
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
import os; HERE=os.path.dirname(os.path.abspath(__file__)); P=os.path.join(HERE,'..','photos',''); OUT=os.path.join(HERE,'..','cut',''); WORK=os.path.join(HERE,'work',''); os.makedirs(OUT,exist_ok=True)
W,H=1200,1130
# body: neck, collar and cape, by hand. haze: below this line only what the model is sure of. head: top, middle x, scale
CUT={
 'waves-taper':dict(body=[(335,985),(300,1015),(262,1060),(225,1110),(200,1200),(890,1200),(872,1130),(820,1062),(745,1020),(672,985)],haze=960,head=(278,490,1.186),off=[[(856,740),(960,680),(960,1100),(846,1010),(772,985),(762,966),(800,938),(830,902),(848,858),(857,800)]]),
 'high-fade':dict(body=[(388,1022),(360,1088),(343,1145),(334,1200),(912,1200),(896,1105),(852,1025),(786,980),(734,962)],haze=940,head=(314,470,1.294)),
 'taper-lineup':dict(body=[(318,1036),(328,1062),(338,1105),(312,1150),(297,1200),(906,1200),(880,1130),(842,1080),(822,1055),(800,1035),(775,1000),(760,975)],haze=960,head=(275,455,1.188)),
 'mullet-burst':dict(body=[(540,1020),(453,1087),(387,1127),(320,1160),(296,1200),(925,1200),(938,1090),(946,985),(950,905),(948,850),(915,785),(873,765)],haze=1130,head=(18,440,.94),left=30,off=[[(0,1040),(262,1052),(300,1096),(345,1128),(385,1140),(318,1166),(292,1200),(0,1200)],[(868,60),(960,60),(960,600),(905,600),(880,440),(850,250)]]),
 'braids-fade':dict(body=[(364,862),(376,915),(376,962),(352,992),(304,1035),(250,1100),(205,1165),(186,1200),(912,1200),(895,1090),(850,985),(800,920),(770,880),(752,815)],haze=780,head=(75,442,1.172),off=[[(880,560),(960,560),(960,900),(880,900)],[(770,752),(960,700),(960,850),(790,806)],[(180,780),(330,790),(362,870),(366,950),(180,950)]]),
 'drop-fade':dict(body=[(205,700),(165,745),(110,830),(70,950),(50,1200),(752,1200),(716,1070),(660,948),(634,892),(616,840),(608,800),(600,760)],haze=640,head=(0,493,1.161),top=490,off=[[(0,560),(70,560),(112,640),(190,700),(140,760),(60,900),(0,900)],[(620,640),(700,600),(960,560),(960,1000),(700,1000),(640,890),(614,820),(612,760)]]),
 'low-taper':dict(body=[(500,760),(480,775),(413,853),(120,1200),(920,1200),(914,935),(888,750),(835,628),(786,585),(778,560)],haze=770,head=(8,452,1.222)),
}
def smooth(poly,n=14):                      # a curve through the points, corners at the bottom kept
    p=np.array(poly,float); out=[]
    k=len(p)
    for i in range(k):
        a,b,c,d=p[(i-1)%k],p[i],p[(i+1)%k],p[(i+2)%k]
        if b[1]>=1200 or c[1]>=1200 and b[1]>=1200: out.append(b); continue
        if a[1]>=1200: a=b
        if d[1]>=1200 and c[1]<1200: pass
        for t in np.linspace(0,1,n,endpoint=False):
            out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return [tuple(q) for q in out]
def blur(a,s): return cv2.GaussianBlur(a.astype('float32'),(0,0),s)
for n,c in CUT.items():
    im=Image.open(P+n+'-960.webp').convert('RGB'); rgb=np.asarray(im).astype('float32')
    m=np.asarray(Image.open(WORK+n+'-mask.png').convert('L').resize(im.size)).astype('float32')/255
    yy,xx=np.mgrid[0:1200,0:960]
    sure=np.clip((m-.45)/.4,0,1); k=np.clip((yy-c['haze'])/30,0,1); m=m*(1-k)+sure*k
    s4=Image.new('L',(1920,2400),0); ImageDraw.Draw(s4).polygon([(x*2,min(y,1210)*2) for x,y in smooth(c['body'])],fill=255)
    body=np.asarray(s4.resize((960,1200),Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1))).astype('float32')/255
    body[1190:]=np.where(body[1188]>.5,1,body[1190:])
    a=np.maximum(m,body); a[a<.03]=0
    if 'off' in c:
        o=Image.new('L',(1920,2400),0)
        for q in c['off']: ImageDraw.Draw(o).polygon([(x*2,y*2) for x,y in q],fill=255)
        o=blur(np.asarray(o.resize((960,1200),Image.LANCZOS)).astype('float32')/255,1.2); a=np.where(body>.5,a,a*(1-o))
    if 'left' in c: a*=np.clip((xx-2)/c['left'],0,1)**.8
    if 'top' in c: a*=np.clip((yy-16*((xx-c['top'])/170.)**2+1)/2.5,0,1)
    # specks that hang in the air beside the head are the room's, not the person's
    near_=cv2.dilate((a>.06).astype('uint8'),np.ones((7,7),np.uint8)); cnt,lab,st,_=cv2.connectedComponentsWithStats(near_,connectivity=8)
    a=np.where(lab==1+int(np.argmax(st[1:,cv2.CC_STAT_AREA])),a,0)
    # the wall is still in the finest hairs: they take the color of the hair beside them
    core=(a>.97).astype('float32'); core=np.minimum(core,blur(core,1.5)>.97)
    w=blur(core,5)+1e-4; near=np.stack([blur(rgb[...,i]*core,5)/w for i in range(3)],-1); far=blur(core,16)+1e-4; near2=np.stack([blur(rgb[...,i]*core,16)/far for i in range(3)],-1)
    near=np.where((w>.02)[...,None],near,near2); t=np.clip((.98-a)/.35,0,1)[...,None]
    out=rgb*(1-t)+near*t
    rgba=Image.fromarray(np.dstack([np.clip(out,0,255),a*255]).astype('uint8'),'RGBA')
    top,cx,sc=c['head']; big=rgba.resize((round(960*sc),round(1200*sc)),Image.LANCZOS)
    y0=40 if top>3 else 26
    C=Image.new('RGBA',(W,H),(0,0,0,0)); C.paste(big,(round(W/2-cx*sc),round(y0-top*sc)))
    C.save(WORK+n+'-bust.png')
ids=list(CUT)
S=Image.new('RGB',(2000,960),'#dfe2e4')          # a sheet of all of them on the page's grey, to look at
for i,n in enumerate(ids):
    b=Image.open(WORK+n+'-bust.png').resize((500,471),Image.LANCZOS); S.paste(b,((i%4)*500,(i//4)*480+9),b)
S.save(WORK+'sheet.png')
for n in ids:
    b=Image.open(WORK+n+'-bust.png')
    for w,q in ((1200,86),(720,84),(240,82)): b.resize((w,round(w*H/W)),Image.LANCZOS).save(OUT+f'{n}-{w}.webp',quality=q,method=6,alpha_quality=90)
