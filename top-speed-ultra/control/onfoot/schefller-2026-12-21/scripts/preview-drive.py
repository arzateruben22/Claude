import json, sys, math
from PIL import Image, ImageDraw
tris = json.load(open(sys.argv[1])); out = sys.argv[2]
cam = [float(x) for x in sys.argv[3].split(',')]; tgt = [float(x) for x in sys.argv[4].split(',')]
W, H = (int(x) for x in sys.argv[5].split('x')); fov = float(sys.argv[6]); night = len(sys.argv) > 7 and sys.argv[7] == 'night'
def sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a, b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1; return (a[0]/l, a[1]/l, a[2]/l)
f = norm(sub(tgt, cam)); r = norm(cross(f, (0, 1, 0))); u = cross(r, f)
k = (H/2)/math.tan(math.radians(fov)/2); sun = norm((0.4, 0.8, 0.45))
SS = 2; NEAR = 0.3
def enc(v): v = max(0.0, min(1.0, v)); return int(255*(12.92*v if v <= 0.0031308 else 1.055*v**(1/2.4) - 0.055))
img = Image.new('RGB', (W*SS, H*SS), (14, 16, 30) if night else (150, 190, 230)); d = ImageDraw.Draw(img)
d.rectangle([0, H*SS//2, W*SS, H*SS], fill=(10, 10, 12) if night else (96, 92, 80))
items = []
for t in tris:
    pts = (t[0:3], t[3:6], t[6:9])
    c = [sub(p, cam) for p in pts]; z = [dot(p, f) for p in c]
    if max(z) < NEAR or min(z) > 1400: continue
    if min(z) < NEAR:   # clip against the near plane
        poly = []
        for i in range(3):
            a0, b0, za, zb = c[i], c[(i+1) % 3], z[i], z[(i+1) % 3]
            if za >= NEAR: poly.append(a0)
            if (za >= NEAR) != (zb >= NEAR):
                tt = (NEAR - za)/(zb - za); poly.append((a0[0]+(b0[0]-a0[0])*tt, a0[1]+(b0[1]-a0[1])*tt, a0[2]+(b0[2]-a0[2])*tt))
        c = poly; z = [dot(p, f) for p in c]
    sc = [((W/2 + dot(p, r)/zz*k)*SS, (H/2 - dot(p, u)/zz*k)*SS) for p, zz in zip(c, z)]
    if max(s[0] for s in sc) < 0 or min(s[0] for s in sc) > W*SS or max(s[1] for s in sc) < 0 or min(s[1] for s in sc) > H*SS: continue
    n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])))
    lam = abs(dot(n, sun)); col = t[9:12]; light = t[12]/255.0; code = t[13]
    lin = [x/255.0 for x in col]   # the tiles carry linear colour
    if night:
        base = 0.035 + 0.02*lam; e = light*0.9 + (1.2 if code == 1 else 0)
        rgb = tuple(enc(x*(base + e)) for x in lin)
    else:
        sh = 0.55 + 0.45*lam; rgb = tuple(enc(x*sh) for x in lin)
    items.append((max(z), sc, rgb))
items.sort(key=lambda t: -t[0])
for _, sc, rgb in items: d.polygon(sc, fill=rgb)
img.resize((W, H), Image.LANCZOS).save(out); print(out, len(items))
