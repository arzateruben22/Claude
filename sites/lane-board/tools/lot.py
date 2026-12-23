"""The whole lot from higher up: the street, the driveway, the three lanes, the roof with the name on it.
   python lot.py <out.png> <px per metre> <samples> [threads]
   One map holds every color as it is seen from above. The ground, the roofs and the walls all take their color from it,
   and only their height comes from the model, so the sun throws the right shadows."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'; sys.path.insert(0, HERE)
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
X0, X1, Y0, Y1 = -50., 110., -3., 34.; M = 24; W, H = round((X1 - X0) * M), round((Y1 - Y0) * M)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(big, small, beta=1., seed=0): r = np.random.default_rng(seed); f = np.hypot(np.fft.fftfreq(H, 1 / M)[:, None], np.fft.fftfreq(W, 1 / M)[None]); k = np.where((f > 1 / big) & (f < 1 / small), np.maximum(f, 1e-6) ** -beta, 0); q = np.fft.ifft2(np.fft.fft2(r.standard_normal((H, W))) * k).real; return (q / q.std()).astype(np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); X = X0 + (xx + .5) / M; Y = Y1 - (yy + .5) / M; rgb = np.zeros((H, W, 3), np.float32)
grain, cloud, blot = noise(.2, .084, .1, 1), noise(30, 3, 1.4, 2), noise(3, .4, 1, 3)
col = lambda *c: np.array(c, np.float32) / 255
def fill(m, c, g=.03, big=.03, soft=.015): rgb[m] = (np.array(c, np.float32) * (1 + g * grain + big * cloud + soft * blot)[..., None])[m]
def rect(x0, x1, y0, y1): return (X >= x0) & (X < x1) & (Y >= y0) & (Y < y1)
def over(mask, c, a=1.): global rgb; m = (np.clip(mask, 0, 1) * a)[..., None]; rgb = rgb * (1 - m) + np.array(c, np.float32) * m
def soft(x0, x1, y0, y1, e=.03): return step(x0 - e, x0 + e, X) * step(x1 + e, x1 - e, X) * step(y0 - e, y0 + e, Y) * step(y1 + e, y1 - e, Y)
POOL, NAVY, CREAM, ROAD, WALK, GRASS, SUN = col(63, 201, 192), col(20, 37, 79), col(246, 241, 226), col(66, 68, 74), col(196, 190, 178), col(142, 150, 98), col(245, 190, 50)
worn = np.clip(.88 + .12 * step(-1.6, -.6, noise(4, .09, .5, 5)), 0, 1)
# ---------- ground ----------
fill(np.ones((H, W), bool), GRASS, .06, .035, .05); over(step(.3, 1.6, noise(5, .5, 1.2, 12)), col(176, 164, 118), .40); fill(rect(-22.5, -19, Y0, Y1), WALK * .97, .022, .03, .012); fill(rect(-50, -19, 9.5, 13), ROAD * 1.35, .05, .03, .02); fill(rect(70, 94, 3.4, 27), WALK * 1.03, .02, .02, .012); fill(rect(3, 14, 22, 34), GRASS * .96, .06, .03, .05)
fill(rect(-16, 0, Y0, Y1), ROAD, .055, .035, .02); fill(rect(-19, -16, Y0, Y1) | rect(0, 3, Y0, Y1), WALK, .022, .03, .012)
for y in np.arange(-2.4, 34, 1.5): over(soft(-19, -16, y - .012, y + .012, .02) + soft(0, 3, y - .012, y + .012, .02), WALK * .72, .8)
for x in (-16.09, .09): over(soft(x - .09, x + .09, Y0 - 1, Y1 + 1, .02), WALK * 1.13)
for lane in (-14, -10, -6, -2): over(np.exp(-((np.abs(X - lane) - .8) / .28) ** 2), ROAD * 1.18, .5)
for x in (-8.13, -7.87): over(soft(x - .06, x + .06, Y0 - 1, Y1 + 1, .02) * worn, SUN * .95, .92)
for y in np.arange(-3, 34, 6.): over((soft(-12.06, -11.94, y, y + 2.4, .02) + soft(-4.06, -3.94, y, y + 2.4, .02)) * worn, CREAM, .88)
# our lot: asphalt, the apron of washed concrete, the driveway through the sidewalk
fill(rect(3, 62, 11, 22), ROAD * .90, .055, .03, .02); fill(rect(3, 62, 0, 11), col(240, 232, 214), .012, .022, .010); fill(rect(0, 3, 11.6, 21.4), WALK * 1.02, .022, .03, .012); over(soft(-.02, .30, 11.6, 21.4, .02), ROAD * .8, .55)
for y in (11.6, 21.4): over(np.clip(1 - np.abs((Y - y) * (1 if y > 15 else -1) - (3 - X) * .16) / .05, 0, 1) * (X > 0) * (X < 3), WALK * .7, .7)
for x in np.arange(6.5, 62, 5.5): over(soft(x - .02, x + .02, 0, 11, .02), col(240, 232, 214) * .80, .7)
for y in (3.66, 7.33): over(soft(3, 62, y - .02, y + .02, .02), col(240, 232, 214) * .80, .7)
LT = 12.; paid = rect(3, 62, LT + 6, LT + 9); fill(paid, POOL * .92, .03, .02, .02); over(paid * np.exp(-((np.abs(Y - LT - 7.5) - .8) / .26) ** 2), POOL * .74, .5)
for y in (LT, LT + 3, LT + 6, LT + 9):
    for x in np.arange(3.6, 32, 5.): over(soft(x, x + 3, y - .07, y + .07, .02) * worn, CREAM, .92)
for i in range(5): x = 13.6 + 5.6 * i; over(soft(x - .10, x + .10, 1.2, 10.2, .02) * worn, POOL, .95)
# words and arrows, drawn four times as large and laid on as paint
F = {'name': HERE + 'shrikhand.ttf', 'text': HERE + 'figtree.ttf'}
def words(text, font, high, x, y, c, turn=0, a=.94, weight=800, anchor='mm'):
    k = 3; f = ImageFont.truetype(F[font], round(high * M * k))
    if font == 'text': f.set_variation_by_axes([weight])
    b = f.getbbox(text); pad = 40; i = Image.new('L', (b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad), 0); ImageDraw.Draw(i).text((pad - b[0], pad - b[1]), text, font=f, fill=255); i = i.rotate(turn, expand=True); i = i.resize((max(1, i.width // k), max(1, i.height // k)), Image.LANCZOS)
    px, py = (x - X0) * M, (Y1 - y) * M; left = px - i.width / 2 if anchor == 'mm' else px - pad / k; m = Image.new('L', (W, H), 0); m.paste(i, (round(left), round(py - i.height / 2))); over(np.asarray(m, np.float32) / 255 * worn, c, a)
def drawn(points, wide, c, head=None, a=.92):
    k = 2; m = Image.new('L', (W * k, H * k), 0); d = ImageDraw.Draw(m); q = [((x - X0) * M * k, (Y1 - y) * M * k) for x, y in points]; r = wide * M * k / 2
    d.line(q, fill=255, width=round(2 * r), joint='curve')
    if head: (x, y), (dx, dy), s = head; n = (-dy, dx); d.polygon([((x + dx * s - X0) * M * k, (Y1 - y - dy * s) * M * k), ((x + n[0] * s * .72 - X0) * M * k, (Y1 - y - n[1] * s * .72) * M * k), ((x - n[0] * s * .72 - X0) * M * k, (Y1 - y + n[1] * s * .72) * M * k)], fill=255)
    over(np.asarray(m.resize((W, H), Image.LANCZOS), np.float32) / 255 * worn, c, a)
words('Paid ahead', 'text', 1.75, 5.1, LT + 7.5, NAVY, anchor='l'); words('Pay here', 'text', 1.75, 5.1, LT + 4.5, CREAM, anchor='l'); words('Pay here', 'text', 1.75, 5.1, LT + 1.5, CREAM, anchor='l')
words('Larkin Blvd', 'text', 2.3, -10, 12.5, CREAM, 90)
t = np.linspace(0, np.pi / 2, 30); drawn([(-2, -2.6), (-2, 13.0)] + [(-2 + 3.4 * (1 - np.cos(v)), 13.0 + 3.5 * np.sin(v)) for v in t] + [(2.2, 16.5)], .52, CREAM, ((2.2, 16.5), (1, 0), 1.7))
# ---------- roofs ----------
CAN, TOP = 33., 21.4
ours = rect(14, 62, TOP, 33.2) | rect(CAN, 62, 11.6, TOP); fill(ours, POOL, .012, .022, .010)
for y in (27.4,): over(soft(14, 62, y - .03, y + .03, .03) * ours, POOL * .74, .6)
over(soft(CAN, 62, 16.4, 16.46, .03), POOL * .74, .6); words('Skylark', 'name', 8.8, 35.6, 27.2, NAVY, a=.97)
white, tar, tile = rect(-50, -21.5, 13, 33), rect(-50, -21.5, -3, 9.5), rect(72, 90, 8, 24)
fill(white, col(226, 226, 222), .012, .014, .010); fill(tar, col(128, 124, 118), .04, .018, .02); over(white * (np.abs((X + 50) % 7.2 - 3.6) < .03), col(180, 180, 178), .8)
# the house next door: a tile roof, a pool, a patio
fill(rect(62, 66, Y0, Y1), ROAD * 1.25, .05, .04, .02); 
ridge = np.abs(Y - 16) / 8; fill(tile, col(186, 96, 62), .05, .04, .03); over(tile * (.5 + .5 * np.sin(X * 2 * np.pi / .34)), col(186, 96, 62) * .70, .55); over(tile * (np.abs((Y - 16) % .45 - .22) < .05), col(186, 96, 62) * .55, .4)
kx, ky = (X - 99) / 5.6, (Y - 17) / 4.0; pool = 1 - np.sqrt(kx ** 2 + (ky - .32 * np.cos(kx * 2.4)) ** 2); over(step(-.16, -.13, pool), col(226, 218, 202)); over(step(0, .02, pool), col(236, 246, 246)); wave = noise(2.2, .25, 1.4, 9); over(step(.035, .06, pool), col(70, 190, 206) * 1., 1.); over(step(.035, .06, pool) * step(.9, 1.5, -np.abs(wave) * 2.2 + 1.5), col(205, 244, 246), .55)
fill(rect(94, 110, Y0, 3), ROAD * 1.1, .05, .04, .02)
albedo = np.clip(rgb, 0, 1); Image.fromarray((albedo * 255 + .5).astype(np.uint8)).save(HERE + 'lot-map.png')
if len(sys.argv) > 1 and sys.argv[1] == 'map': sys.exit()
# ---------- heights ----------
from things import *
clear(); m = bpy.data.materials.new('map'); m.use_nodes = True; t_ = m.node_tree; n = t_.nodes.new; b = t_.nodes['Principled BSDF']; g, sep, mx, my, cb, im = n('ShaderNodeNewGeometry'), n('ShaderNodeSeparateXYZ'), n('ShaderNodeMapRange'), n('ShaderNodeMapRange'), n('ShaderNodeCombineXYZ'), n('ShaderNodeTexImage')
im.image = bpy.data.images.load(HERE + 'lot-map.png'); im.extension = 'EXTEND'; b.inputs['Roughness'].default_value = .8
for node, a_, b_, s_ in ((mx, X0, X1, 'X'), (my, Y0, Y1, 'Y')): node.clamp = False; node.inputs[1].default_value = a_; node.inputs[2].default_value = b_; t_.links.new(sep.outputs[s_], node.inputs[0]); t_.links.new(node.outputs[0], cb.inputs[s_])
t_.links.new(g.outputs['Position'], sep.inputs[0]); t_.links.new(cb.outputs[0], im.inputs[0]); t_.links.new(im.outputs[0], b.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=1, location=((X0 + X1) / 2, (Y0 + Y1) / 2, 0)); o = bpy.context.object; o.scale = (X1 - X0 + 40, Y1 - Y0 + 40, 1); o.data.materials.append(m)
coping = material('coping', Base_Color=(.42, .74, .71), Roughness=.5); pale = material('pale', Base_Color=(.72, .72, .70), Roughness=.6)
def roof(parts, high, edge, wall=.28):
    for x0, x1, y0, y1 in parts: box(x0, x1, y0, y1, 0, high, m, 0)
def lip(points, z, mt, w=.26, h=.30):
    for (xa, ya), (xb, yb) in zip(points, points[1:] + points[:1]): box(min(xa, xb) - w / 2, max(xa, xb) + w / 2, min(ya, yb) - w / 2, max(ya, yb) + w / 2, z - .3, z + h, mt, .03)
roof([(14, 62, TOP, 33.2), (CAN, 62, 11.6, TOP + .1)], 3.6, coping); lip([(14, 33.2), (62, 33.2), (62, 11.6), (CAN, 11.6), (CAN, TOP), (14, TOP)], 3.6, coping, .22, .16)
roof([(-50, -21.5, 13, 33)], 7.5, pale); lip([(-50, 33), (-21.5, 33), (-21.5, 13), (-50, 13)], 7.5, pale); roof([(-50, -21.5, -3, 9.5)], 5, pale); lip([(-54, 9.5), (-21.5, 9.5), (-21.5, -8), (-54, -8)], 5, pale)
vs = [(72, 8, 2.9), (90, 8, 2.9), (90, 24, 2.9), (72, 24, 2.9), (76.5, 16, 5.4), (85.5, 16, 5.4)]; me = bpy.data.meshes.new('hip'); me.from_pydata(vs + [(v[0], v[1], 0) for v in vs[:4]], [], [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (6, 7, 1, 0), (7, 8, 2, 1), (8, 9, 3, 2), (9, 6, 0, 3)]); put(bpy.data.objects.new('hip', me)); me.materials.append(m)
box(61.9, 62.1, Y0, 11, 0, 1.9, pale, 0); box(3, 62, -.15, .05, 0, 1.6, pale, 0); box(67.9, 68.1, Y0, 26, 0, 1.8, pale, 0)
def lifted(fn, x, y, z, big=1.):
    had = set(bpy.context.scene.objects); fn(); bpy.context.view_layer.update(); mv = Matrix.Translation((x, y, z)) @ Matrix.Scale(big, 4)
    for q in [q for q in bpy.context.scene.objects if q not in had]: q.matrix_world = mv @ q.matrix_world
lifted(ac, 58.4, 29.4, 3.6, 1.3); lifted(turbine, 58.6, 23.6, 3.6, 1.5); lifted(turbine, 52, 14.4, 3.6, 1.5)
for x, y in ((-44, 28), (-37, 28), (-30, 19)): lifted(ac, x, y, 7.5, 1.5)
lifted(ac, -40, 4, 5, 1.3)
for i, (x, y, h_) in enumerate(((1.5, 29.6, 13), (1.5, 7.2, 12), (-17.5, 2.2, 13.5), (-17.5, 13.4, 12.5), (-17.5, 25.2, 13), (92.5, 27, 11), (105.5, 8.5, 12))): palm(x, y, h_, 1.12, i + 2)
def tree(x, y, r, seed, c=(.075, .130, .030)):
    k = 260; g_ = np.linspace(-1.15 * r, 1.15 * r, k); U, V = np.meshgrid(g_, g_); rg = np.random.default_rng(seed); f = np.hypot(np.fft.fftfreq(k)[:, None], np.fft.fftfreq(k)[None]); nz = lambda a, b_, be: (lambda q: q / q.std())(np.fft.ifft2(np.fft.fft2(rg.standard_normal((k, k))) * np.where((f > 1 / a) & (f < 1 / b_), np.maximum(f, 1e-6) ** -be, 0)).real)
    big, mid, fine = nz(110, 34, 1.4), nz(34, 9, .9), nz(9, 3, .3); d = 1 - np.hypot(U, V) / r + .11 * big + .035 * mid; Z = 1.6 + np.sqrt(np.clip(d, 0, 1)) * r * .95 + (.16 * big + .13 * mid + .045 * fine) * r * .62; tone = 1 + .20 * mid + .22 * fine; o_ = grid_mesh(U + x, V + y, Z, d > .02, dict(rgb=(1.75 * np.array(c) * np.clip(tone, .35, 2)[..., None]).astype(np.float32), rough=np.full((k, k), .7, np.float32)), 'tree'); o_.data.materials.append(wired('leafs', dict(rgb='Base Color', rough='Roughness')))
for i, (x, y, r, c) in enumerate(((66.8, 30.2, 3.0, (.080, .135, .030)), (76, 29.6, 3.6, (.065, .115, .030)), (83.5, 30.4, 2.8, (.095, .145, .035)), (107, 28, 3.8, (.070, .125, .028)), (103, 2.6, 2.4, (.090, .140, .030)), (80, .2, 2.2, (.075, .125, .030)), (-20.3, 11.2, 1.3, (.085, .140, .035)), (88, .8, 1.9, (.085, .135, .03)), (9, 27, 2.6, (.075, .130, .03)), (8.2, 32.4, 2.1, (.09, .14, .03)))): tree(x, y, r, 70 + i, c)
sky(sun=2.7, strength=.5); render(sys.argv[1], X1 - X0, Y1 - Y0, round((X1 - X0) * float(sys.argv[2])), int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 4, at=((X0 + X1) / 2, (Y0 + Y1) / 2), clear_film=False)
