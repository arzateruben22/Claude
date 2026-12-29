# The game's own pictures of all nine drivers in the layout of the owner's picture (three by three, each driver's name over a panel, the same crop), for looking at the two side by side.
#   python3 tools/hands-picture/sheet.py <work dir> <out.jpg> [shot: day-s (default), day-l35, night-s ...] [scale: 2 (default)] [title]
# reads <work dir>/<id>-<shot>.png (shoot.mjs or studio.mjs, 1920 x 1350) for the nine panels' drivers; a missing one is left black and said so
import sys, os, json
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); A = np.load(HERE + '/data/A2.npy'); ALL = json.load(open(HERE + '/drivers.json'))
WORK, OUTF = sys.argv[1:3]; SHOT = sys.argv[3] if len(sys.argv) > 3 else 'day-s'; Z = float(sys.argv[4]) if len(sys.argv) > 4 else 2; TITLE = sys.argv[5] if len(sys.argv) > 5 else ''
PW, PH, BAR = 557, 280, 34; NAMES = [('chad', 'Chad'), ('driver-f', 'Chadaline'), ('luna', 'Luna'), ('mateo-reyes', 'Jordy'), ('danny-tran', 'Danny'), ('marcus-bell', 'Tyrone'), ('leila-farahani', 'Leila'), ('jas-cruz', 'Jessica'), ('kate-morgan', 'Kate')]
T = (np.r_[A, [[0, 0, 1]]] @ np.diag([1 / Z, 1 / Z, 1]))[:2]; w, h, bar = round(PW * Z), round(PH * Z), round(BAR * Z); out = np.zeros((3 * (h + bar), 3 * w, 3), np.uint8); out[:] = (22, 14, 14)
for i, (id_, name) in enumerate(NAMES):
    x, y = (i % 3) * w, (i // 3) * (h + bar); f = f'{WORK}/{id_}-{SHOT}.png'
    if os.path.exists(f): out[y + bar:y + bar + h, x:x + w] = cv2.warpAffine(cv2.imread(f), T, (w, h), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP)
    else: print('missing', f)
    cv2.putText(out, name, (x + round(12 * Z), y + round(25 * Z)), cv2.FONT_HERSHEY_DUPLEX | cv2.FONT_ITALIC, 0.72 * Z, (255, 255, 255), max(1, round(Z)), cv2.LINE_AA)
if TITLE: cv2.putText(out, TITLE, (3 * w - round(12 * Z) - cv2.getTextSize(TITLE, cv2.FONT_HERSHEY_SIMPLEX, 0.5 * Z, 1)[0][0], round(23 * Z)), cv2.FONT_HERSHEY_SIMPLEX, 0.5 * Z, (190, 190, 190), max(1, round(Z * .6)), cv2.LINE_AA)
cv2.imwrite(OUTF, out, [cv2.IMWRITE_JPEG_QUALITY, 90]); print(OUTF, out.shape[1], 'x', out.shape[0])
