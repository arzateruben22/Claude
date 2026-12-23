"""Marea's van from above, nose to the right, without a shadow (the page throws its own).   python van.py <out.png> <px per metre> <samples>"""
from kit import *
from PIL import Image, ImageDraw, ImageFont
import io
from fontTools.ttLib import TTFont
RED, WHITE = np.array(rgb('#E2441F')), np.array(rgb('#FFFDF6'))
def letters(shape_, X, Y):
    """The name on the roof and one wave under it, as a mask on the van's own grid."""
    f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../fonts/barlow-latin-700-normal.woff2')); f.flavor = None; b = io.BytesIO(); f.save(b); b.seek(0); k = 400; im = Image.new('L', (int(5.4 * k), int(2.1 * k))); d = ImageDraw.Draw(im); font = ImageFont.truetype(b, int(1.02 * k)); cx, cy = 2.7 * k - .62 * k, 1.05 * k
    d.text((cx, cy - .10 * k), 'Marea', font=font, fill=255, anchor='mm', stroke_width=5); w = [(cx + (u - .5) * 2.62 * k, cy + .50 * k - .085 * k * math.sin(u * 4 * math.pi)) for u in np.linspace(0, 1, 160)]; d.line(w, fill=255, width=int(.10 * k), joint='curve')
    a = np.asarray(im).astype(np.float32) / 255; i = np.clip(((-Y + 1.05) * k).astype(int), 0, a.shape[0] - 1); j = np.clip(((X + 2.7) * k).astype(int), 0, a.shape[1] - 1); return a[i, j]
def change(s, col, rough, met, coat, cr):
    body = np.all(np.abs(col - np.array(rgb('#E2441F'), np.float32)) < .02, -1) & ~s['G']; m = letters(s, s['X'], s['Y']) * body; col[:] = col * (1 - m[..., None]) + WHITE * m[..., None]; rough[body] = .55; coat[body] = .16
if __name__ == '__main__':
    out, ppm, n = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); auto.PLAIN = True; auto.SUN = Vector((-.16, .16, 1)).normalized(); car('van', tuple(float(v) for v in RED), seats=(.10, .08, .06), change=change); light(); picture(out, 5.7, 2.5, ppm, n, 4, ground=False)
