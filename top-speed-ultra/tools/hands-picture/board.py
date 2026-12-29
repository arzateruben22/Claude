# The owner's panel beside the game's own pictures of the same driver, same crop and size, and how close each hand is.
#   python3 tools/hands-picture/board.py <driver id> <work dir> <out.jpg> <shot name>[=label] ...        (shots: <work dir>/<id>-<shot>.png from shoot.mjs, 1920 x 1350)
# prints per hand, for the first shot: the mean colour inside the cut-out in the picture and in the game (0-255), and how far the game's skin outline lies from the picture's (panel px)
import sys, os, json
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); REF = ROOT + '/owner-refs/images/hands-target-2026-12-28/'
ID, WORK, OUTF = sys.argv[1:4]; shots = [a.split('=') if '=' in a else [a, a] for a in sys.argv[4:]]
O = json.load(open(HERE + '/drivers.json')); O = {**O['default'], **O.get(ID, {})}; A = np.load(HERE + '/data/A2.npy'); Z = 3.2; PW, PH = 557, 280
sheet = cv2.imread(REF + 'all-hands-target.png'); px, py = O['panel']; pic = cv2.resize(sheet[py:py + PH, px:px + PW], None, fx=Z, fy=Z, interpolation=cv2.INTER_CUBIC)
T = (np.r_[A, [[0, 0, 1]]] @ np.diag([1 / Z, 1 / Z, 1]))[:2]              # (the board's px to the game's frame)
def tile(img, label):
    img = img.copy(); cv2.rectangle(img, (0, 0), (img.shape[1], 44), (20, 16, 16), -1); cv2.putText(img, label, (12, 32), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2, cv2.LINE_AA); return img
tiles = [tile(pic, 'the picture')]; first = None
for name, label in shots:
    g = cv2.imread(f'{WORK}/{ID}-{name}.png'); g = cv2.warpAffine(g, T, (pic.shape[1], pic.shape[0]), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP); tiles.append(tile(g, label)); first = g if first is None else first
if len(tiles) % 2: tiles.append(np.zeros_like(pic))
cv2.imwrite(OUTF, np.vstack([np.hstack(tiles[i:i + 2]) for i in range(0, len(tiles), 2)]), [cv2.IMWRITE_JPEG_QUALITY, 90])
CUT = O.get('cut', ID); m = cv2.imread(REF + f'cut/{CUT}-mask.png', 0); cl = cv2.imread(REF + f'cut/{CUT}-cuff.png', 0); cl = cv2.imread(REF + f'cut/{CUT}-sleeve.png', 0) if cl is None else cl
skin = cv2.resize(((m > 127) & ((cl if cl is not None else 0 * m) < 40)).astype(np.uint8) * 255, (pic.shape[1], pic.shape[0])) > 127
for side, sl, slide in (('left', np.s_[:, :pic.shape[1] // 2], O['slide']['L']), ('right', np.s_[:, pic.shape[1] // 2:], O['slide']['R'])):
    k = np.zeros_like(skin); k[sl] = skin[sl]; kg = np.roll(k, (round(slide[1] * Z), round(slide[0] * Z)), (0, 1)); core = cv2.erode(k.astype(np.uint8), np.ones((3, 3)), iterations=8) > 0; coreg = np.roll(core, (round(slide[1] * Z), round(slide[0] * Z)), (0, 1))
    a, b = pic[core].mean(0)[::-1], first[coreg].mean(0)[::-1]
    # the game's own skin there: by colour (warm, lit), near the cut-out
    f = first.astype(np.float32); sk = (f[..., 2] > f[..., 0] * 1.25) & (f[..., 2] > 70) & cv2.dilate(kg.astype(np.uint8), np.ones((3, 3)), iterations=30).astype(bool); e1 = cv2.Canny(kg.astype(np.uint8) * 255, 50, 150) > 0; d = cv2.distanceTransform((~(cv2.Canny(sk.astype(np.uint8) * 255, 50, 150) > 0)).astype(np.uint8), cv2.DIST_L2, 5)[e1] / Z
    # (what that hand's `side` gain in drivers.json would be to bring the game's colour to the picture's by day: a help for the first setting, then look)
    was = np.broadcast_to(np.array(O.get('side', {}).get(side[0].upper(), 1), float), (3,)); print(f'{side}: "side" {side[0].upper()} was {np.round(was, 3).tolist()}, to match the picture by day: {np.round(was * (a / np.maximum(b, 1)) ** .9, 3).tolist()}')
    print(f'{side}: picture rgb {a.round(0).tolist()} game rgb {b.round(0).tolist()} (game - picture {np.round(b - a).tolist()}); outline apart: median {np.median(d):.1f} px, 90th {np.percentile(d, 90):.1f} px (the picture slid {slide} onto our rim)')
