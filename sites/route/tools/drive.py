"""Marea: one driveway from straight above, twelve times closer than the map. The van, and a customer's car with its doors open.
   python drive.py <open|bare|cast|door0..door3> <out.png> <px per metre> <samples> [threads]
   open: everything, doors open. bare: the same without the car's doors. cast: without the doors, but with the shadows they throw. door0, 1: the front ones, door2, 3: the rear ones, shut, on nothing.
   CROP=x0,y0,x1,y1 in front renders only that part.
Metres. The picture is W by H, its lower left corner is 0, 0. The light is the map's own."""
from kit import *
import van as marea
what, out, ppm, n = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); th = int(sys.argv[5]) if len(sys.argv) > 5 else 4
W, H = 15.6, 8.8; EAVE = 13.05; CAR, VAN = (8.95, 5.72), (8.55, 2.42); SWING = 62
rng = np.random.default_rng(7)

# ---------- the ground, painted point by point ----------
K = 170; gy, gx = np.mgrid[0:round(H * K), 0:round(W * K)] / K; Hh, Ww = gx.shape
def soft(big, small, beta=1., seed=0):
    r = np.random.default_rng(seed); fy, fx = np.fft.fftfreq(Hh, 1 / K)[:, None], np.fft.fftfreq(Ww, 1 / K)[None]; k = hyp(fx, fy); w = np.where((k > 1 / big) & (k < 1 / small), np.maximum(k, 1e-6) ** -beta, 0); q = np.fft.ifft2(np.fft.fft2(r.standard_normal((Hh, Ww))) * w).real; return q / q.std()
def rect(cx, cy, hx, hy, r=0.): qx, qy = np.abs(gx - cx) - hx + r, np.abs(gy - cy) - hy + r; return hyp(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
ROAD, PAN, CURB, WALK = 1.35, 1.83, 1.98, 3.55; LOW, TOP = 1.02, 7.92          # the street, its gutter, the curb, the sidewalk; the driveway from LOW to TOP
big, mid, fine, grain = soft(6, .8, 1.4, 1), soft(.9, .12, 1.1, 2), soft(.09, .02, .4, 3), rng.standard_normal((Hh, Ww))
paint = np.ones((Hh, Ww, 3)); height = np.zeros((Hh, Ww))
def lay(mask, tone): global paint; paint = paint * (1 - mask[..., None]) + np.asarray(tone) * mask[..., None]
concrete = np.array(rgb('#DAD6CA')) * (1 + .055 * big + .045 * mid + .030 * fine + .030 * grain)[..., None]; pale = np.array(rgb('#DFDCD2')) * (1 + .05 * soft(4, .5, 1.3, 11) + .04 * mid + .03 * fine + .03 * grain)[..., None]
paint = concrete.copy(); broom = np.sin(gx * 2 * math.pi / .011 + 1.2 * soft(.5, .05, 1, 5)) * .010; inside = (gx > WALK) & (gy > LOW) & (gy < TOP); paint *= 1 + (broom * inside)[..., None]
walk = (gx > CURB - .01) & (gx <= WALK); lay(walk.astype(float), pale)
stone_ = rng.standard_normal((Hh, Ww)); tar = np.array(rgb('#56585B')) * (1 + .10 * big + .16 * np.clip(soft(.05, .012, .1, 6), -1.4, 2.2) + .10 * stone_)[..., None]; lay((gx < ROAD).astype(float), tar)
pan = (gx >= ROAD) & (gx < PAN); lay(pan.astype(float), np.array(rgb('#B9B6AC')) * (1 + .06 * mid + .04 * grain)[..., None] * (1 - .22 * step(PAN - .30, PAN, gx))[..., None])
cut_ = step(LOW - .95, LOW - .15, gy) * step(TOP + .95, TOP + .15, gy); top_ = (gx >= PAN) & (gx < CURB); lay(top_.astype(float), np.array(rgb('#DAD7CE')) * (1 + .04 * mid + .03 * grain)[..., None]); face = np.exp(-((gx - PAN + .012) / .016) ** 2) * (1 - cut_ * .75); paint *= (1 - .55 * face)[..., None]
apron = step(CURB - .02, CURB + .02, gx) * step(CURB + .72, CURB + .66, gx); wing = np.exp(-(np.minimum(np.abs(gy - LOW + (CURB + .7 - gx) * .55), np.abs(gy - TOP - (CURB + .7 - gx) * .55)) / .012) ** 2) * apron; paint *= (1 - .30 * wing)[..., None]; paint *= (1 - .05 * apron * cut_)[..., None]
def joint(d, m, w=.0075, deep=.55):                                                       # a groove with a lit edge
    global paint; g = np.exp(-(d / w) ** 2) * m; l = np.exp(-((d - w * 1.5) / (w * .9)) ** 2) * m; paint = paint * (1 - deep * g + .10 * l)[..., None]
for y_ in np.arange(-.4, H + 1, 1.52): joint(gy - y_, walk)
joint(gx - CURB - .70, walk * cut_); joint(gx - WALK, (gy > LOW - .02) & (gy < TOP + .02), .010, .75)
for x_ in (WALK + 2.38, WALK + 4.76, WALK + 7.14): joint(gx - x_, inside, .009, .62)
for y_ in (LOW + 2.30, LOW + 4.60): joint(gy - y_, inside, .009, .62)
crack = np.abs(gy - 3.02 - .10 * soft(1.5, .06, 1.7, 8) - .32 * (gx - 4.1)); paint *= (1 - .42 * np.exp(-(crack / .0035) ** 2) * step(3.62, 3.75, gx) * step(5.25, 4.7, gx) * inside)[..., None]
oil = np.exp(-(rect(10.4, 2.3, .15, .10, .1) / .16) ** 2 * 1.) * (.6 + .4 * np.clip(mid, -1, 1)); paint *= (1 - .10 * np.clip(oil, 0, 1))[..., None]
# hopscotch on the sidewalk, half washed away
chalk = np.zeros((Hh, Ww)); line = lambda d: np.maximum(chalk, np.exp(-(np.abs(d) / .013) ** 2.6)); s_, cx_, cy_ = .40, 2.80, 5.98
for i, off in enumerate(((0,), (0,), (-.5, .5), (0,), (-.5, .5), (0,))):
    for o_ in off: chalk = line(rect(cx_ + o_ * s_, cy_ + i * s_, s_ / 2 - .008, s_ / 2 - .008, .015))
from PIL import Image, ImageDraw, ImageFont; im = Image.new('L', (Ww, Hh)); d_ = ImageDraw.Draw(im)
strokes = {'1': [((0, .5), (0, -.5))], '2': [((-.3, .35), (0, .5), (.3, .3), (-.3, -.5), (.35, -.5))], '3': [((-.3, .5), (.3, .5), (0, .1), (.32, -.2), (0, -.5), (-.32, -.4))], '4': [((.12, -.5), (.12, .5), (-.32, -.15), (.36, -.15))], '5': [((.3, .5), (-.25, .5), (-.28, .08), (.12, .1), (.3, -.18), (0, -.5), (-.32, -.42))], '6': [((.22, .5), (-.2, .05), (-.25, -.3), (0, -.5), (.25, -.3), (.1, .0), (-.22, -.08))], '7': [((-.3, .5), (.32, .5), (-.05, -.5))], '8': [((.0, .05), (-.25, .28), (0, .5), (.25, .28), (0, .05), (-.28, -.22), (0, -.5), (.28, -.22), (0, .05))]}
for num, (u, v) in {'1': (0, 0), '2': (0, 1), '3': (-.5, 2), '4': (.5, 2), '5': (0, 3), '6': (-.5, 4), '7': (.5, 4), '8': (0, 5)}.items():
    for st in strokes[num]: d_.line([((cx_ + u * s_ + a * .20) * K, Hh - (cy_ + v * s_ + b * .20) * K) for a, b in st], fill=255, width=round(.020 * K), joint='curve')
digits = np.asarray(im, np.float32)[::-1] / 255; worn = step(-.9, .5, fine * .55 + mid * .55 + .25 * grain + .5); lay(np.clip(chalk * .72 * worn, 0, 1), rgb('#F6F2EA')); lay(np.clip(digits * .74 * worn, 0, 1), rgb('#F3B9A6'))

# the water: under and around the car, then downhill to the gutter
body = rect(*CAR, 2.35, .86, .3) - .10 + .17 * soft(2.2, .25, 1.5, 21) + .03 * mid; wet = step(.10, -.02, body)
def line_(seed, big, small, beta): r = np.random.default_rng(seed); f = np.abs(np.fft.fftfreq(Ww, 1 / K)); q = np.fft.ifft(np.fft.fft(r.standard_normal(Ww)) * np.where((f > 1 / big) & (f < 1 / small), np.maximum(f, 1e-6) ** -beta, 0)).real; return (q / q.std())[None]
def run(y0, x0, w, seed, bend=.35):
    """A trail of water from x0 to the gutter: it wanders a little, swells and narrows, and thins out toward the street."""
    c = y0 + .10 * line_(seed, 9, 1.1, 1.6) + .012 * line_(seed + 1, 1.2, .2, 1.2) - bend * step(x0, PAN, gx); half = w * (1 + .34 * line_(seed + 2, 3.5, .5, 1.3) + .05 * line_(seed + 3, .5, .08, 1.0)) * (.62 + .38 * step(PAN, x0, gx)); return step(.022, -.012, np.abs(gy - c) - half - .006 * mid) * (gx < x0) * (gx > ROAD - .10)
for y0, x0, w_, sd, b_ in ((5.22, 7.4, .060, 31, .62), (5.62, 7.2, .125, 35, .30), (6.02, 7.0, .038, 39, .52)): wet = np.maximum(wet, run(y0, x0, w_, sd, b_))
flow = step(.03, -.02, np.abs(gx - PAN + .13 + .02 * soft(2, .3, 1.4, 41)) - .085 - .02 * mid) * step(5.9, 5.1, gy); wet = np.maximum(wet, flow)
for x_, y_, a_ in ((7.0, 4.35, 0), (6.62, 4.12, 1), (6.30, 4.30, 0), (5.90, 4.02, 1), (5.62, 3.72, 0), (5.52, 3.22, 1)):      # somebody walked back to the van
    c, s = math.cos(2.6 + .5 * (a_ - .5)), math.sin(2.6); u, v = (gx - x_) * c + (gy - y_) * s, -(gx - x_) * s + (gy - y_) * c; sole = np.minimum(hyp((u - .065) / 1.25, v), hyp((u + .085) / 1.0, v * 1.15)) - .046; wet = np.maximum(wet, step(.008, -.006, sole + .010 * mid) * (.75 - .09 * (7 - x_)))
dry = step(.0, .8, wet) ; rim = np.clip(np.exp(-((wet - .5) / .2) ** 2), 0, 1); lace = soft(.16, .035, .2, 44); near = np.exp(-(np.abs(body + .02) / .11) ** 2) + .55 * np.exp(-((wet - .5) / .34) ** 2) * (gx < CAR[0] - 2.2) * (gx > PAN) + .5 * np.exp(-(rect(12.15, 6.3, .3, .5, .2) / .16) ** 2); froth = np.clip(step(.85, 1.5, lace + .8 * mid + .55 * big) * near, 0, 1) * (.55 + .45 * step(-.5, .8, fine)); paint = paint * (1 - .50 * wet)[..., None] * (1 - .05 * rim)[..., None] * (1 + wet[..., None] * np.array((-.05, .0, .035)))
film = np.clip(step(.35, 1.4, -body * 2.2 + .55 * mid + .35 * big) * wet + .8 * flow * (gx < PAN), 0, 1)                      # where it stands deep enough to shine
paint = paint * (1 - .80 * froth[..., None]) + np.array(rgb('#F4F8F8')) * .80 * froth[..., None]
rough = np.clip(.92 - .52 * wet - .33 * film, .06, 1)

def image(a, name, colour=True):
    a = np.clip(a, 0, 1); a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055) if colour else a; a = a if a.ndim == 3 else np.repeat(a[..., None], 3, -1); f = out + '.' + name + '.png'; Image.fromarray((a[::-1] * 255 + .5).astype(np.uint8)).save(f); i = bpy.data.images.load(f); i.pack(); os.remove(f); i.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; return i
def floor_(x0, x1, y0, y1, z, cols=2, zs=None):
    X = np.linspace(x0, x1, cols); v, uv = [], []
    for i, x in enumerate(X):
        for y in (y0, y1): v.append((x, y, z if zs is None else zs[i])); uv.append((x / W, y / H))
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(cols - 1)]; return mesh('floor', v, f, GROUND, [uv[j] for q in f for j in q])
everything = what in ('open', 'bare', 'cast')
if everything:
    GROUND = bpy.data.materials.new('ground'); GROUND.use_nodes = True; t = GROUND.node_tree; b = t.nodes['Principled BSDF']; uvn = t.nodes.new('ShaderNodeUVMap'); a_, r_ = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeTexImage'); a_.image, r_.image = image(paint, 'c'), image(rough, 'r', False); [t.links.new(uvn.outputs[0], q.inputs[0]) for q in (a_, r_)]; t.links.new(a_.outputs[0], b.inputs['Base Color']); t.links.new(r_.outputs[0], b.inputs['Roughness'])
    floor_(-.5, W + .5, -.5, H + .5, 0)

# ---------- small things ----------
def tube(points, r, m, steps=24):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = steps; sp = c.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
    for p, q in zip(sp.bezier_points, points): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    c.materials.append(m); return put(bpy.data.objects.new('tube', c))
def suds(x, y, r, high=.02, seed=0, z=0):
    k = 200; g = np.linspace(-r * 1.4, r * 1.4, k); X, Y = np.meshgrid(g, g); f = np.fft.fft2(np.random.default_rng(seed).standard_normal((k, k))); fr = hyp(np.fft.fftfreq(k)[:, None], np.fft.fftfreq(k)[None]); b = np.fft.ifft2(f * np.where(fr > 0, np.maximum(fr, .004) ** -1.9, 0) * (fr < .10)).real; b /= b.std(); q = np.fft.ifft2(f * ((fr > .10) & (fr < .30))).real; q /= q.std()
    T = 1 - hyp(X, Y) / r + .24 * b; Z = np.clip(T, 0, 1) ** .5 * high * 1.8 * (1 + .10 * q); o = grid_mesh(X, Y, Z + .002, T > .02, None, 'suds'); o.location = (x, y, z); o.data.materials.append(flat('#F4F8F8', .7)); return o
def bucket(x, y, tone, seed=4):
    m = flat(tone, .35); a = np.linspace(0, 2 * math.pi, 97)[:-1]; ring = lambda r, z: [(x + r * math.cos(q), y + r * math.sin(q), z) for q in a]; v = ring(.135, 0) + ring(.175, .36) + ring(.188, .365) + ring(.188, .35) + ring(.167, .36) + ring(.150, .20); N = 96; solid('bucket', v, [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(5) for i in range(N)], m, [True] * (5 * N))
    drum(x, y, .19, .215, .152, flat('#A9C4CB', .08)); suds(x + .02, y - .01, .135, .05, seed, .215); tube([(x - .18, y, .355), (x - .11, y - .21, .37), (x + .11, y - .21, .37), (x + .18, y, .355)], .0055, flat('#C9CCD0', .3, Metallic=1.)); tube([(x - .055, y - .235, .372), (x + .055, y - .235, .372)], .014, flat('#1C1D1A', .5))
def cloth(x, y, z, w, h, tone, turn=0, seed=1, folds=.012):
    k = 150; g = np.linspace(-.5, .5, k); U, V = np.meshgrid(g * w, g * h); rg = np.random.default_rng(seed); b = np.fft.fft2(rg.standard_normal((k, k))); fr = hyp(np.fft.fftfreq(k)[:, None], np.fft.fftfreq(k)[None]); q = np.fft.ifft2(b * np.where(fr > 0, np.maximum(fr, .006) ** -1.7, 0) * (fr < .026)).real; q /= np.abs(q).max()
    fuzz = np.fft.ifft2(np.fft.fft2(rg.standard_normal((k, k))) * (fr > .12)).real; e = np.minimum(w / 2 - np.abs(U), h / 2 - np.abs(V)); Z = (.012 + folds * (q + 1) * 1.1 + .0006 * fuzz) * np.clip(e / .012, .2, 1); o = grid_mesh(U + .03 * q, V + .02 * np.roll(q, 40, 0), Z, np.ones_like(U, bool), None, 'cloth'); o.location = (x, y, z); o.rotation_euler.z = math.radians(turn); o.data.materials.append(flat(tone, .95)); return o
def mat(x, y, w, h, turn=0, seed=0):
    k = (round(h / .004), round(w / .004)); yy, xx = np.meshgrid(np.linspace(-h / 2, h / 2, k[0]), np.linspace(-w / 2, w / 2, k[1]), indexing='ij'); d = np.minimum(np.maximum(np.abs(xx) - w / 2 + .07, np.abs(yy) - h / 2 + .07), 0) + hyp(np.maximum(np.abs(xx) - w / 2 + .07, 0), np.maximum(np.abs(yy) - h / 2 + .07, 0)) - .07
    pile = np.random.default_rng(seed).standard_normal(k); hem = np.abs(d + .014) < .009; z = .014 + .0016 * pile + .004 * hem; pad = (np.abs(xx - w * .12) < w * .18) & (np.abs(yy) < h * .26); z = z + pad * .003 * np.sign(np.sin(xx * 210)); rgb_ = np.where(hem[..., None], np.array((.085, .087, .092)), np.where(pad[..., None], (.020, .020, .021), (.040, .041, .045))) * (1 + .16 * pile[..., None])
    o = grid_mesh(xx, yy, z, d < 0, dict(rgb=rgb_.astype(np.float32), rough=np.full(k, .9, np.float32)), 'mat'); o.data.materials.append(wired('carpet', dict(rgb='Base Color', rough='Roughness'))); o.location = (x, y, 0); o.rotation_euler.z = math.radians(turn)
def vac(x, y, turn=0):
    red, dark, steel = flat('#C93A1A', .3), flat('#26282B', .45), flat('#D5D8DC', .25, Metallic=1.); t = math.radians(turn); c, s = math.cos(t), math.sin(t)
    for a in (45, 135, 225, 315): q = math.radians(a + turn); ball((x + .235 * math.cos(q), y + .235 * math.sin(q), .04), (.045, .045, .04), dark)
    drum(x, y, .05, .11, .245, dark, n=96); drum(x, y, .11, .45, .212, steel, .216, 96); drum(x, y, .45, .50, .228, dark, .220, 96); drum(x, y, .50, .60, .175, red, .135, 96); drum(x, y, .60, .612, .05, dark, n=48)
    tube([(x - .15 * s - .02 * c, y + .15 * c - .02 * s, .56), (x, y, .70), (x + .15 * s - .02 * c, y - .15 * c - .02 * s, .56)], .013, dark); return (x + .21 * c, y + .21 * s, .36)
def reel(x, y, z, tone):
    """A hose on its reel, lying across: two rims, and the hose wound between them."""
    m = flat(tone, .45); black = flat('#1E1F20', .5)
    for r in range(2):
        for i in range(11): yy = y - .20 + i * .040; a = np.linspace(0, 2 * math.pi, 61)[:-1]; q = .125 + .034 * r; o = solid('coil', [(x + (q + .019 * math.cos(b)) * math.cos(c), yy + .019 * math.sin(b) + (r * .02), z + .27 + (q + .019 * math.cos(b)) * math.sin(c)) for c in a for b in np.linspace(0, 2 * math.pi, 9)[:-1]], [(i_ * 8 + j, i_ * 8 + (j + 1) % 8, ((i_ + 1) % 60) * 8 + (j + 1) % 8, ((i_ + 1) % 60) * 8 + j) for i_ in range(60) for j in range(8)], m, [True] * 480)
    for yy in (y - .245, y + .245): a = np.linspace(0, 2 * math.pi, 65)[:-1]; v = [(x + .245 * math.cos(q), yy + w, z + .27 + .245 * math.sin(q)) for w in (-.009, .009) for q in a]; solid('rim', v, [(i, (i + 1) % 64, (i + 1) % 64 + 64, i + 64) for i in range(64)] + [tuple(range(64)), tuple(range(127, 63, -1))], black)
    bar((x, y + .25, z + .27), (x, y + .36, z + .27), .014, black, 10); box(x - .16, x + .16, y - .27, y + .27, z, z + .04, black, .01)

# ---------- what grows ----------
def grass(x0, x1, y0, y1, thick=5200, seed=0, high=.052):
    r = np.random.default_rng(seed); m = int((x1 - x0) * (y1 - y0) * thick); x, y = r.uniform(x0, x1, m), r.uniform(y0, y1, m); a = r.uniform(0, 2 * math.pi, m); l = high * r.uniform(.55, 1.25, m); lean = r.uniform(.25, .95, m); w = r.uniform(.0022, .0042, m); c, s = np.cos(a), np.sin(a)
    P = np.stack([np.stack([x - s * w, y + c * w, np.zeros(m)], -1), np.stack([x + s * w, y - c * w, np.zeros(m)], -1), np.stack([x + c * l * lean, y + s * l * lean, l], -1)], 1).reshape(-1, 3); q = r.uniform(.72, 1.28, m) * (1 + .22 * np.sin(x * 2.1 + 1.3 * np.sin(y * 1.7)) * .6); dry_ = r.random(m) < .07; col = np.where(dry_[:, None], np.array(rgb('#D6CB92')), np.array(rgb('#9AB468'))) * q[:, None]
    v = np.repeat(np.c_[col, np.ones(m)], 3, 0).astype(np.float32); v[0::3, :3] *= .70; v[1::3, :3] *= .70; me = bpy.data.meshes.new('grass'); me.vertices.add(3 * m); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(3 * m); me.loops.foreach_set('vertex_index', np.arange(3 * m, dtype=np.int32)); me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(0, 3 * m, 3, dtype=np.int32)); me.update(calc_edges=True)
    at = me.color_attributes.new('rgb', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', v.ravel()); me.materials.append(leafy('blade')); put(bpy.data.objects.new('grass', me))
def leafy(name, rough=.6):
    if name not in MATS: m = material(name, Roughness=rough); a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'rgb'; m.node_tree.links.new(a.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs[0]); MATS[name] = m
    return MATS[name]
def agave(x, y, r, seed=0, tone='#7F9C8C', edge='#C9CF9C', leaves=34):
    """A rosette: thick leaves with a pale edge and a dark tip, the inner ones upright."""
    g = np.random.default_rng(seed); v, f, c = [], [], []; base, rim_ = np.array(rgb(tone)), np.array(rgb(edge)); k = 12
    for i in range(leaves):
        u = i / (leaves - 1); a = i * 2.39996 + g.normal(0, .05); long = r * (1.04 - .62 * u) * g.uniform(.93, 1.05); up = math.radians(10 + 66 * u ** 1.15); wide = r * .165 * (1 - .35 * u) * g.uniform(.92, 1.08); q = g.uniform(.86, 1.12) * (.80 + .28 * u)
        for j in range(k):
            t_ = j / (k - 1); w_ = wide * (math.sin(math.pi * min(1, .16 + .84 * (1 - t_) ** .75)) ** .8 if t_ < 1 else 0) * (1 - t_ ** 7); d = long * t_; z = .03 + d * math.sin(up) - .10 * r * t_ ** 2 * (1 - u); h = d * math.cos(up)
            for side, lift in ((-1, .020), (-.55, .004), (0, -.004), (.55, .004), (1, .020)):
                X_, Y_ = h, side * w_; v.append((x + X_ * math.cos(a) - Y_ * math.sin(a), y + X_ * math.sin(a) + Y_ * math.cos(a), z + lift * r * 2.2 * (1 - t_ * .5))); tip = t_ ** 14; c.append(tuple((base * (1 - .8 * (abs(side) == 1)) + rim_ * .8 * (abs(side) == 1)) * q * (1 - tip) + np.array((.10, .05, .03)) * tip))
        i0 = len(v) - 5 * k; f += [(i0 + 5 * j + s, i0 + 5 * j + s + 1, i0 + 5 * j + s + 6, i0 + 5 * j + s + 5) for j in range(k - 1) for s in range(4)]
    o = solid('agave', v, f, leafy('fleshy', .5), [True] * len(f)); at = o.data.color_attributes.new('rgb', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.array(c, np.float32), np.ones(len(c), np.float32)].ravel())
def tuft(x, y, r, seed=0, tone='#8E9A6C', bloom=None):
    """A clump of thin leaves, with flower heads if it has any."""
    g = np.random.default_rng(seed); v, f, c = [], [], []; base = np.array(rgb(tone))
    for i in range(230):
        a, long, up = g.uniform(0, 2 * math.pi), r * g.uniform(.55, 1.08), g.uniform(.25, 1.25); w = .0065 * g.uniform(.7, 1.3); q = g.uniform(.7, 1.3); i0 = len(v)
        for j in range(5): t_ = j / 4; h = long * t_ * math.cos(up) ; z = long * t_ * math.sin(up) - .42 * long * t_ ** 2.2; ww = w * (1 - t_ ** 2); v += [(x + h * math.cos(a) - ww * math.sin(a), y + h * math.sin(a) + ww * math.cos(a), z + .01), (x + h * math.cos(a) + ww * math.sin(a), y + h * math.sin(a) - ww * math.cos(a), z + .01)]; c += [tuple(base * q * (.55 + .55 * t_))] * 2
        f += [(i0 + 2 * j, i0 + 2 * j + 1, i0 + 2 * j + 3, i0 + 2 * j + 2) for j in range(4)]
    o = solid('tuft', v, f, leafy('blade'), None); at = o.data.color_attributes.new('rgb', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.array(c, np.float32), np.ones(len(c), np.float32)].ravel())
    if bloom:
        for i in range(46): a, d = g.uniform(0, 2 * math.pi), r * math.sqrt(g.uniform(0, 1)) * .95; ball((x + d * math.cos(a), y + d * math.sin(a), r * g.uniform(.55, .95)), (.013, .013, .026), flat(bloom, .7))
def pebbles(x0, x1, y0, y1, seed=0, thick=1500):
    r = np.random.default_rng(seed); tones = [flat(q, .9) for q in ('#CDBB9B', '#BFA886', '#DBCDB2', '#A99579', '#C6B499')]
    base = grid_mesh(*np.meshgrid(np.linspace(x0, x1, int((x1 - x0) * 90)), np.linspace(y0, y1, int((y1 - y0) * 90) + 2)), np.zeros((int((y1 - y0) * 90) + 2, int((x1 - x0) * 90))) + .012 + .006 * np.random.default_rng(seed).standard_normal((int((y1 - y0) * 90) + 2, int((x1 - x0) * 90))), np.ones((int((y1 - y0) * 90) + 2, int((x1 - x0) * 90)), bool), None, 'grit'); base.data.materials.append(flat('#C3AF8E', .95))
    for i in range(int((x1 - x0) * (y1 - y0) * thick / 10)): o = stone('rock', tones[r.integers(0, 5)]); q = r.uniform(.006, .017); o.location = (r.uniform(x0, x1), r.uniform(y0, y1), .014); o.scale = (q * r.uniform(.8, 1.4), q, q * .6); o.rotation_euler.z = r.uniform(0, 6)
def boulder(x, y, r, seed=0, tone='#B5AC9B'):
    g = np.random.default_rng(seed); import bmesh; q = bmesh.new(); bmesh.ops.create_icosphere(q, subdivisions=4, radius=1); d = [g.standard_normal(3) for _ in range(9)]; d = [a / np.linalg.norm(a) for a in d]; h = [g.uniform(.72, .95) for _ in d]
    for p in q.verts:
        c = np.array(p.co); k = min(min(1.0, *(b / max(1e-3, float(a @ c)) if a @ c > 0 else 9 for a, b in zip(d, h))), 1.0); k *= 1 + .03 * math.sin(9 * c[0] + 5 * c[1]) * math.sin(7 * c[2]); p.co = Vector(c * k * np.array((r, r * .78, r * .55)))
    me = bpy.data.meshes.new('boulder'); q.to_mesh(me); q.free(); me.materials.append(flat(tone, .95)); o = put(bpy.data.objects.new('boulder', me)); o.location = (x, y, r * .12); o.rotation_euler.z = g.uniform(0, 6)

if everything:
    # ---------- the lot ----------
    box(WALK + .02, W + 1, TOP, TOP + .10, 0, .06, flat('#CBC7BC', .9), .01); box(WALK + .02, W + 1, LOW - .10, LOW, 0, .06, flat('#CBC7BC', .9), .01)      # a mowing strip on both sides
    box(WALK + .06, W + 1, TOP + .10, H + 1, 0, .012, flat('#6F8446', .95)); grass(WALK + .04, W + .2, TOP + .10, H + .15, 6500, 3); grass(-.1, 0, 0, .01, 1, 1); box(WALK, WALK + .06, TOP + .1, H + 1, 0, .035, flat('#6F8446', .95))
    pebbles(WALK + .03, W + .1, -.15, LOW - .10, 5); [agave(x, y, r, i, *q) for i, (x, y, r, q) in enumerate(((4.35, .44, .43, ()), (5.72, .30, .30, ('#8CA08F',)), (7.05, .50, .38, ('#6F8F86', '#D6D3A0')), (8.15, .20, .24, ('#9AA98F',)), (10.25, .46, .46, ()), (11.75, .26, .28, ('#7C998C', '#DAD7A8'))))]
    [tuft(x, y, r, 10 + i, tone, b_) for i, (x, y, r, tone, b_) in enumerate(((5.05, .62, .20, '#8E9A6C', '#8D7BC0'), (6.38, .60, .24, '#8E9A6C', '#8D7BC0'), (9.18, .52, .24, '#97A074', '#8D7BC0'), (11.05, .66, .19, '#8E9A6C', '#8D7BC0'), (12.55, .55, .24, '#97A074', '#8D7BC0')))]; [boulder(x, y, r, i) for i, (x, y, r) in enumerate(((3.92, .70, .15), (7.68, .72, .17), (9.62, .16, .20), (12.10, .74, .12), (6.32, .10, .13)))]
    # the garage: only its roof is seen. Clay tiles, each a little different.
    ky, kx = .0125, .0125; ry, rx = np.mgrid[-.3:H + .3:ky, 0:W + .6 - EAVE:kx]; ty = .235; col_ = np.floor(ry / ty); u = (ry / ty) % 1; row_ = np.floor(rx / .36 + .0 * col_); v_ = (rx / .36) % 1; ci, ri = (col_ - col_.min()).astype(int), (row_ - row_.min()).astype(int); hv = np.random.default_rng(6).random((ci.max() + 1, ri.max() + 1))[ci, ri]; barrel = np.where(u < .62, np.sqrt(np.clip(1 - ((u - .31) / .31) ** 2, 0, 1)) * .075, -.012 * np.sin((u - .62) / .38 * math.pi)); z_ = 2.62 + .32 * rx + barrel * (1 - .12 * v_) - .030 * v_ + .006 * hv + .0012 * np.random.default_rng(3).standard_normal(rx.shape)
    clay = (np.array(rgb('#B9795B')) * (.70 + .52 * hv)[..., None] + np.array((.03, .02, .012)) * ((hv * 13) % 1)[..., None]) * (1 - .40 * (v_ < .055) - .22 * (u > .62))[..., None] * (1 + .07 * np.random.default_rng(4).standard_normal(rx.shape))[..., None]; o = grid_mesh(rx + EAVE, ry, z_, np.ones_like(rx, bool), dict(rgb=clay.astype(np.float32), rough=np.full(rx.shape, .9, np.float32)), 'tiles'); o.data.materials.append(wired('clay', dict(rgb='Base Color', rough='Roughness')))
    box(EAVE + .02, W + 1, -.5, H + .5, 0, 2.55, flat('#EFEBE0', .9)); gut = flat('#F1EEE6', .5); box(EAVE - .135, EAVE - .120, -.5, H + .5, 2.45, 2.60, gut); box(EAVE - .01, EAVE + .01, -.5, H + .5, 2.45, 2.60, gut); box(EAVE - .13, EAVE, -.5, H + .5, 2.44, 2.462, flat('#CFCBC0', .8))

    # ---------- the van, its rear doors open, its reel run out ----------
    auto.PLAIN = True; i0 = set(bpy.data.objects); car('van', tuple(float(v) for v in marea.RED), seats=(.10, .08, .06), change=marea.change); fresh = [o for o in bpy.data.objects if o not in i0]
    red, black, steel = material('panel', Base_Color=rgb('#E2441F'), Roughness=.34, Coat_Weight=1., Coat_Roughness=.03), flat('#1E1F20', .5), flat('#C7CBCF', .32, Metallic=1.); tail = -KINDS['van']['L'] / 2; i1 = len(MADE)
    for sy in (1, -1):
        d = moved(lambda: [box(-.93, 0, -.028, .028, .42, 1.92, red, .02), box(-.80, -.14, -.032, .032, 1.18, 1.72, flat('#16191C', .08), .01), box(-.90, -.80, .02 * sy - .02, .02 * sy + .02, .98, 1.04, black, .008)], tail + .05, sy * .955, 0, 1, sy * math.radians(-6))
    box(tail - .92, tail + .20, -.60, .60, .55, .59, steel, .01); [box(tail - .92, tail + .2, y_ - .012, y_ + .012, .59, .62, steel) for y_ in (-.59, .59)]; reel(tail - .52, .26, .59, '#2B77BD')
    box(tail - .82, tail - .18, -.52, -.08, .62, .92, flat('#2A2C2E', .45), .03); box(tail - .74, tail - .30, -.46, -.14, .92, .96, flat('#E9B33A', .4), .015); drum(tail - .66, -.30, .96, 1.0, .055, black, n=32); drum(tail - .40, -.22, .96, .985, .035, steel, n=24); tube([(tail - .30, -.10, .80), (tail - .20, .02, .72), (tail - .30, .14, .70), (tail - .40, .14, .80)], .012, black)
    for o in fresh + MADE[i1:]: o.matrix_world = Matrix.Translation((*VAN, 0)) @ o.matrix_basis

# ---------- the customer's car ----------
auto.PLAIN = False; auto.GRID = .003 if ppm > 100 else .0045; i0 = set(bpy.data.objects); s = car('sedan', rgb('#1F4E63'), metal=.55, seats=(.30, .235, .165), swing=1e-6); fresh = [o for o in bpy.data.objects if o not in i0]; doors = [[], [], [], []]; rest = []
for o in fresh:
    m = o.data.materials[0].name if getattr(o.data, 'materials', None) else ''
    if m.startswith('mirror') or (m.startswith('rubber') and abs(o.location.y) > .85 and abs(o.location.z - s['k']['belt'] + .015) < .03): doors[o.location.y < 0].append(o)
    elif o.name.startswith(('door', 'pane')) or m.startswith('lining'): doors[(0 if o.location.x > s['doors'][1] + .01 else 2) + (o.location.y < 0)].append(o)
    else: rest.append(o)
# what the doors uncover: sills, pillars, jambs, carpet
k_, d_o = s['k'], s['doors']; hw_, top_y = k_['W'] / 2, s['hb'] - k_['tumble']; skin = material('jamb', Base_Color=rgb('#1F4E63'), Roughness=.34, Metallic=.55, Coat_Weight=1., Coat_Roughness=.03); i2 = len(MADE)
box(d_o[2] - .10, d_o[0] + .30, -s['hb'] + .02, s['hb'] - .02, .30, .318, flat('#8C7E6C', .95))
for sy in (1, -1):
    lo, hi = sorted((sy * (hw_ - .145), sy * (hw_ - .035))); box(d_o[2] - .05, d_o[0] + .06, lo, hi, .22, .40, skin, .02); lo, hi = sorted((sy * (hw_ - .165), sy * (hw_ - .145))); box(d_o[2] - .02, d_o[0] + .02, lo, hi, .30, .41, flat('#1E1F20', .5), .004)
    for x_, wide_, y_in in ((d_o[1], .055, top_y), (d_o[0] + .045, .045, s['hb'] - .06), (d_o[2] - .045, .045, s['hb'] - .06)):
        z_in = k_['roof'] - .10 if x_ == d_o[1] else k_['belt'] - .06; q = [(x_ - wide_, sy * y_in, z_in), (x_ + wide_, sy * y_in, z_in), (x_ + wide_, sy * (hw_ - .075), k_['belt'] - .12), (x_ - wide_, sy * (hw_ - .075), k_['belt'] - .12), (x_ - wide_, sy * (hw_ - .055), .34), (x_ + wide_, sy * (hw_ - .055), .34)]
        solid('pillar', q + [(a, b - sy * .05, c) for a, b, c in q], [(0, 1, 2, 3), (3, 2, 5, 4), (6, 9, 8, 7), (9, 10, 11, 8), (0, 3, 9, 6), (1, 7, 8, 2), (3, 4, 10, 9), (2, 8, 11, 5), (0, 6, 7, 1), (4, 5, 11, 10)], skin)
rest += MADE[i2:]
hinge = [Vector((s['doors'][i // 2], (1 if i % 2 == 0 else -1) * (s['k']['W'] / 2 - .05), 0)) for i in range(4)]; bpy.context.view_layer.update()
for i, group in enumerate(doors):
    side = 1 if i % 2 == 0 else -1; turn = -side * math.radians(SWING * (1 if i < 2 else .94)) if what in ('open', 'cast') else 0
    for o in group: o.matrix_world = Matrix.Translation((*CAR, 0)) @ Matrix.Translation(hinge[i]) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-hinge[i]) @ o.matrix_world.copy()
for o in rest: o.matrix_world = Matrix.Translation((*CAR, 0)) @ o.matrix_world.copy()
print('HINGES', [[round((h.x + CAR[0]) / W, 5), round(1 - (h.y + CAR[1]) / H, 5)] for h in hinge], 'SWING', SWING)
if what == 'bare': [setattr(o, 'hide_render', True) for g in doors for o in g]
if what == 'cast': [setattr(o, 'visible_camera', False) for g in doors for o in g]
if what.startswith('door'): keep = doors[int(what[4])]; [setattr(o, 'hide_render', True) for o in bpy.data.objects if o not in keep]

if everything:
    # ---------- what stands around it ----------
    [mat(x, y, w_, h_, t_, i + 1) for i, (x, y, w_, h_, t_) in enumerate(((5.42, 7.18, .70, .50, 4), (5.36, 6.58, .70, .50, -3), (4.58, 7.14, .48, .46, -5), (4.55, 6.55, .48, .46, 6)))]
    p = vac(6.62, 4.42, 20); tube([p, (7.02, 4.24, .06), (7.42, 4.10, .034), (7.86, 4.22, .06), (8.18, 4.62, .42), (8.34, 5.16, .72)], .027, flat('#2E3134', .42)); bucket(12.02, 6.55, '#2B77BD', 4); bucket(12.30, 6.02, '#E8E6DE', 9)
    blue, brass = flat('#2B77BD', .42), flat('#C9A24A', .3, Metallic=1.)
    tube([(VAN[0] + tail - .66, VAN[1] + .30, .66), (4.92, 2.95, .30), (4.55, 3.42, .016), (4.62, 4.05, .014), (5.25, 4.22, .014), (5.72, 3.86, .014), (6.6, 3.72, .014), (8.6, 3.84, .014), (10.4, 3.70, .014), (11.9, 3.86, .014), (12.42, 4.42, .014), (12.18, 4.98, .014), (11.86, 4.86, .02)], .0125, blue, 40)
    tube([(11.88, 4.87, .03), (11.72, 4.80, .035), (11.30, 4.62, .03)], .014, flat('#1E1F20', .4)); bar((11.30, 4.62, .03), (11.22, 4.587, .03), .010, brass, 10); box(11.78, 11.92, 4.74, 4.84, .0, .05, flat('#1E1F20', .4), .015)
    stool = flat('#F3F1EA', .5); box(12.02, 12.52, 3.02, 3.38, .40, .43, stool, .02); [bar((x, y, 0), (x + dx, y + dy, .41), .012, steel if False else flat('#C7CBCF', .32, Metallic=1.), 8) for x, y, dx, dy in ((11.98, 2.98, .06, .06), (12.56, 2.98, -.06, .06), (11.98, 3.42, .06, -.06), (12.56, 3.42, -.06, -.06))]
    [cloth(12.17 + .01 * i, 3.20 - .008 * i, .43 + .020 * i, .25, .31, q, 3 * (-1) ** i, 20 + i, .006) for i, q in enumerate(('#E9C24E', '#7FB6CF', '#E9C24E'))]; drum(12.41, 3.28, .43, .60, .034, flat('#DCE7EA', .2), .030, 32); box(12.38, 12.455, 3.268, 3.292, .60, .64, flat('#C93A1A', .4), .006); drum(12.42, 3.12, .43, .58, .030, flat('#2B77BD', .25), .027, 32)
    cloth(10.62, 5.95, 1.005, .32, .25, '#E9C24E', 24, 33, .018)
    g = np.random.default_rng(12)
    for i in range(26): x, y = g.uniform(WALK, EAVE - .4), g.uniform(LOW, TOP); q = g.uniform(.02, .045); a = g.uniform(0, 6.3); c_, s2 = math.cos(a), math.sin(a); L_ = [(0, 0), (.5, .28), (1, .30), (1.5, .18), (2, 0), (1.5, -.18), (1, -.30), (.5, -.28)]; solid('leaf', [(x + (u * c_ - v * s2) * q, y + (u * s2 + v * c_) * q, .004 + .006 * abs(v) + .004 * u) for u, v in L_], [tuple(range(8))], flat(('#A58A4E', '#7F8A45', '#8C6B3F')[i % 3], .8))
    import importlib.util; spec = importlib.util.spec_from_file_location('things', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../lane-board/tools/things.py')); things = importlib.util.module_from_spec(spec); keep_ = sys.argv; sys.argv = ['x']; spec.loader.exec_module(things); sys.argv = keep_; things.palm(2.55 - 6.4 * .775, 1.15 + 6.4 * .70, 6.4, 1.0, 3, shadow_only=True)      # a palm across the street: only its shadow is here

light(); bpy.data.lights['sun'].angle = math.radians(.6)
# what shines sees a sky with clouds in it; everything else gets the map's plain light
wt = bpy.context.scene.world.node_tree; wn = wt.nodes.new; plain_ = wt.nodes['Background']; path_, tc_, nz, ramp, bg2, mix_ = wn('ShaderNodeLightPath'), wn('ShaderNodeTexCoord'), wn('ShaderNodeTexNoise'), wn('ShaderNodeValToRGB'), wn('ShaderNodeBackground'), wn('ShaderNodeMixShader')
nz.inputs['Scale'].default_value = 2.6; nz.inputs['Detail'].default_value = 7; nz.inputs['Roughness'].default_value = .56; wt.links.new(tc_.outputs['Generated'], nz.inputs['Vector']); wt.links.new(nz.outputs[0], ramp.inputs[0]); e_ = ramp.color_ramp.elements; e_[0].position, e_[1].position = .44, .66; e_[0].color, e_[1].color = (.20, .36, .62, 1), (1.25, 1.27, 1.30, 1)
wt.links.new(ramp.outputs[0], bg2.inputs[0]); bg2.inputs[1].default_value = .52; wt.links.new(path_.outputs['Is Glossy Ray'], mix_.inputs[0]); wt.links.new(plain_.outputs[0], mix_.inputs[1]); wt.links.new(bg2.outputs[0], mix_.inputs[2]); wt.links.new(mix_.outputs[0], wt.nodes['World Output'].inputs[0])
x0, y0, x1, y1 = [float(v) for v in os.environ.get('CROP', f'0,0,{W},{H}').split(',')]; picture(out, x1 - x0, y1 - y0, ppm, n, th, at=((x0 + x1) / 2, (y0 + y1) / 2), ground=False)
