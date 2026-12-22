import json, sys, math
from PIL import Image, ImageDraw
faces = json.load(open(sys.argv[1])); out = sys.argv[2]
cam = [float(x) for x in sys.argv[3].split(',')]; tgt = [float(x) for x in sys.argv[4].split(',')]
W, H = (int(x) for x in sys.argv[5].split('x')); fov = float(sys.argv[6]) if len(sys.argv) > 6 else 60
night = len(sys.argv) > 7 and sys.argv[7] == 'night'
def sub(a, b): return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
def cross(a, b): return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
def dot(a, b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1; return [a[0]/l, a[1]/l, a[2]/l]
f = norm(sub(tgt, cam)); r = norm(cross(f, [0, 1, 0])); u = cross(r, f)
k = (H/2)/math.tan(math.radians(fov)/2)
sun = norm([0.4, 0.8, 0.45])
img = Image.new('RGB', (W, H), (16, 18, 34) if night else (150, 190, 230)); d = ImageDraw.Draw(img)
d.rectangle([0, H//2, W, H], fill=(20, 20, 24) if night else (120, 125, 120))
items = []
for g, kind, hexc, v in faces:
    pts = [v[i:i+3] for i in range(0, len(v), 3)]
    c = [sub(p, cam) for p in pts]
    z = [dot(p, f) for p in c]
    if min(z) < 0.5: continue
    n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])))
    facing = dot(n, sub(cam, pts[0])) > 0
    sc = [(W/2 + dot(p, r)/zz*k, H/2 - dot(p, u)/zz*k) for p, zz in zip(c, z)]
    col = [(hexc >> 16) & 255, (hexc >> 8) & 255, hexc & 255]
    if kind in ('neon', 'lit', 'glow'): sh = 1.0
    elif night: sh = 0.16 if kind != 'wash' else 0.4
    else: sh = 0.55 + 0.45*max(0, dot(n, sun)) if facing else 0.0
    if not facing and kind in ('wall', 'wash'): col = [255, 0, 255]; sh = 1   # a back face shows magenta
    elif not facing: sh = 0.5 if not night else sh
    items.append((sum(z)/len(z), sc, tuple(int(x*sh) for x in col)))
items.sort(key=lambda t: -t[0])
for _, sc, col in items: d.polygon(sc, fill=col)
img.save(out); print(out, len(items))
