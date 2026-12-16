# The cars 2026-12-16 audit's numbers (free cars; the paid cars' frames from the paid audit's folder, as reference).
#   python3 -I measure.py <day dir> <night dir> <garage dir> <paid day dir> <paid night dir>
# All boxes are in the 780 x 1688 phone frame (390 x 844 at DPR 2) or the stage canvas; luminance is Rec. 709 on sRGB.
import sys, json, os
from PIL import Image
import numpy as np
D, N, GD, PD, PN = sys.argv[1:6]
FREE = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e']; PAID = ['oc-hyper', 'rossini-scarlatta']
def arr(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
def lum(a): return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
def f(car, kind, look, d, pd): return os.path.join(pd if car in PAID else d, f'{car}-{kind}-{look}.png')
out = {}
# 1. the hood camera's bonnet: luminance spread (std, p10..p90) and the distinct levels (8-level bins of luminance
#    holding 1 % of the box or more) in x 60-720, y 1250-1480 (under the bonnet's front edge, over the touch controls)
for tm, d, pd in (('day', D, PD), ('night', N, PN)):
    for look in ('retro', 'ultra'):
        for car in FREE + PAID:
            p = f(car, 'hood', look, d, pd)
            if not os.path.exists(p): continue
            a = arr(p)[1250:1480, 60:720]; L = lum(a)
            h = np.bincount((L // 8).astype(int).ravel(), minlength=33) / L.size
            out[f'hood-{tm}-{look}-{car}'] = dict(mean_rgb=[round(float(v)) for v in a.reshape(-1, 3).mean(0)], L_std=round(float(L.std()), 1), L_p10=round(float(np.percentile(L, 10))), L_p90=round(float(np.percentile(L, 90))), levels=int((h >= 0.01).sum()))
# 2. from the seat (wheel straight, day): the bonnet's paint by hue in the windscreen's lower part (y 500-900): its share
#    of the whole frame and the rows where it fills over 20 % of the width (red, blue and yellow cars only: a white or
#    silver mask also takes the grey road, so the Vela E and the OC Hypercar are judged from the frames)
def hsv(a):
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1), mx / 255
def paint_mask(car, a):
    R, G, B = a[..., 0], a[..., 1], a[..., 2]; h, s, v = hsv(a)
    if car in ('rossini-gt', 'rossini-scarlatta'): return (R > G + 50) & (R > B + 40)
    if car == 'rossini-brio': return (B > R + 50) & (B > G + 20)
    if car == 'rossini-corsa': return (R > 110) & (G > 90) & (B < 0.65 * G) & (s > 0.35)
    return None
for look in ('retro', 'ultra'):
    for car in ('rossini-scarlatta', 'rossini-gt', 'rossini-brio', 'rossini-corsa'):
        a = arr(f(car, 'seat', look + '-straight', D, PD))[500:900]; m = paint_mask(car, a)
        out[f'seat-bonnet-day-{look}-{car}'] = dict(share_of_frame_pct=round(100 * float(m.sum()) / (780 * 1688), 2), rows_over_20pct=int((m.mean(1) > 0.2).sum()))
# 2b. from the seat (wheel straight, day): the cabin's colour, the share of pixels with saturation over 0.35 (and value
#    over 60) from the dash top to the controls (y 760-1400), the driver's brown sleeves left out
for look in ('retro', 'ultra'):
    for car in FREE + PAID:
        b = arr(f(car, 'seat', look + '-straight', D, PD))[760:1400]; h, s, v = hsv(b); R, G, B = b[..., 0], b[..., 1], b[..., 2]
        sleeve = (R > G) & (G > B) & (s > 0.3) & (R < 200) & ((R - G) > 15)
        out[f'seat-cabin-colour-day-{look}-{car}'] = dict(coloured_pct=round(100 * float(((s > 0.35) & (b.max(-1) > 60) & ~sleeve).mean()), 1))
# 3. the chase camera (day): the body paint's saturation (hue-masked) in the car's box x 250-540, y 760-1060; the rear
#    glass's flatness at the deck's centre (x 350-420, y 895-935); the Vela E's tail lamp (R > 140, R > 2G, R > 2B): its rows and columns
for look in ('retro', 'ultra'):
    for car, (h0, h1) in (('rossini-corsa', (35, 65)), ('rossini-gt', (340, 365)), ('rossini-brio', (200, 235))):
        a = arr(f(car, 'chase', look, D, PD))[760:1060, 250:540]; h, s, v = hsv(a); hh = np.where(h < 20, h + 360, h)
        m = (hh >= h0) & (hh <= h1) & (s > 0.15) & (v > 0.25)
        out[f'chase-paint-day-{look}-{car}'] = dict(px=int(m.sum()), median_sat=round(float(np.median(s[m])), 2), median_v=round(float(np.median(v[m])), 2))
    for car in FREE + PAID:
        a = arr(f(car, 'chase', look, D, PD))[895:935, 350:420]; L = lum(a)
        out[f'chase-reardeck-day-{look}-{car}'] = dict(mean_rgb=[round(float(x)) for x in a.reshape(-1, 3).mean(0)], L_p10=round(float(np.percentile(L, 10))), L_p90=round(float(np.percentile(L, 90))))
for tm, d in (('day', D), ('night', N)):
    for look in ('retro', 'ultra'):
        a = arr(os.path.join(d, f'vela-e-chase-{look}.png'))[740:1060, 230:560]
        red = (a[..., 0] > 140) & (a[..., 0] > 2 * a[..., 1]) & (a[..., 0] > 2 * a[..., 2]); ys, xs = np.where(red[200:260])
        out[f'vela-tail-{tm}-{look}'] = dict(rows=[int(ys.min()) + 940, int(ys.max()) + 940], cols=[int(xs.min()) + 230, int(xs.max()) + 230])
# 4. the stage (wide, 894 x 431 canvas, Ultra): the body's mean colour and HSV in a box on the door (per car, the same
#    place on the shared body: x 600-680, y 215-250) against the paint's own hex
import colorsys
HEX = {'rossini-gt': 0xa80d10, 'rossini-brio': 0x1d4f9c, 'rossini-corsa': 0xf5c518, 'vela-e': 0xf3f1ec}
for car in FREE:
    p = os.path.join(GD, f'start-ultra-wide-{car}-stage.png')
    if not os.path.exists(p): continue
    a = arr(p)[215:250, 600:680].reshape(-1, 3); m = a.mean(0) / 255
    hx = HEX[car]; ref = [(hx >> 16) / 255, ((hx >> 8) & 255) / 255, (hx & 255) / 255]
    hsv = colorsys.rgb_to_hsv(*m); hr = colorsys.rgb_to_hsv(*ref)
    out[f'stage-door-{car}'] = dict(mean_rgb=[round(float(v * 255)) for v in m], hsv=[round(float(hsv[0]) * 360), round(float(hsv[1]), 2), round(float(hsv[2]), 2)], paint_hex=f'#{hx:06x}', paint_hsv=[round(hr[0] * 360), round(hr[1], 2), round(hr[2], 2)])
# 5. the stage (wide): the front wheel's box (x 440-505, y 225-290) luminance; the Tempesta's roof scoop against its carbon roof
for car in FREE:
    a = arr(os.path.join(GD, f'start-ultra-wide-{car}-stage.png'))[225:290, 440:505]; L = lum(a)
    out[f'stage-front-wheel-{car}'] = dict(L_mean=round(float(L.mean())), L_p90=round(float(np.percentile(L, 90))))
b = arr(os.path.join(GD, 'start-ultra-wide-rossini-corsa-stage.png'))
out['stage-tempesta-scoop-vs-roof'] = dict(scoop_rgb=[round(float(x)) for x in b[84:96, 485:515].reshape(-1, 3).mean(0)], roof_rgb=[round(float(x)) for x in b[100:108, 560:620].reshape(-1, 3).mean(0)])
# 6. the Vela E's glass roof from the seat (x 500-760, y 20-230) against the GT's headliner
for car in ('vela-e', 'rossini-gt'):
    for look in ('retro', 'ultra'):
        out[f'seat-roof-day-{look}-{car}'] = dict(mean_rgb=[round(float(x)) for x in arr(os.path.join(D, f'{car}-seat-{look}-straight.png'))[20:230, 500:760].reshape(-1, 3).mean(0)])
json.dump(out, sys.stdout, indent=1)
