# The Rovente design brief as a PDF for an image model: what the car is, what to keep, what to change (the front and
# the back), what not to look like (the OC Hypercar), the renders, the original reference sheet. Landscape letter.
import os, sys
from PIL import Image
from reportlab.lib.pagesizes import letter, landscape
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph, Frame
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors

D = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
pdfmetrics.registerFont(TTFont('Sans', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('SansB', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('SansI', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
from reportlab.pdfbase.pdfmetrics import registerFontFamily
registerFontFamily('Sans', normal='Sans', bold='SansB', italic='SansI', boldItalic='SansB')
W, H = landscape(letter)
INK, DIM, RED, BG = colors.HexColor('#16181d'), colors.HexColor('#5b6270'), colors.HexColor('#9c0c1a'), colors.HexColor('#f6f4f1')

CROP = {  # (left, top, right, bottom) on the 1600 x 900 renders: the car with a margin
  'rov-hero': (225, 255, 1245, 630), 'rov-rear34': (440, 290, 1260, 620), 'rov-front': (500, 270, 1100, 630),
  'rov-back': (490, 270, 1110, 630), 'rov-side': (190, 330, 1400, 630), 'rov-top': (110, 80, 790, 1480),
  'hyp-hero': (200, 250, 1240, 640), 'hyp-rear34': (430, 290, 1260, 630), 'hyp-front': (500, 270, 1100, 630),
  'hyp-back': (490, 270, 1110, 630),
}
def img(name):
    p = os.path.join(D, name + '.png')
    if not os.path.exists(p): p = os.path.join(D, name + '.jpg')
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB')
    if name in CROP: im = im.crop(CROP[name])
    q = os.path.join(D, '_' + name + '.jpg'); im.save(q, quality=90); return q

def para(c, text, x, y, w, h, size=10.5, lead=14.5, font='Sans', color=INK):
    st = ParagraphStyle('p', fontName=font, fontSize=size, leading=lead, textColor=color, spaceAfter=5)
    f = Frame(x, y, w, h, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0, showBoundary=0)
    f.addFromList([Paragraph(t, st) for t in text], c)

def picture(c, path, x, y, w, h, label=None):
    if not path: c.setFillColor(DIM); c.setFont('Sans', 9); c.drawString(x, y + h / 2, '(render missing)'); return
    im = Image.open(path); iw, ih = im.size; s = min(w / iw, h / ih); dw, dh = iw * s, ih * s
    ox, oy = x + (w - dw) / 2, y + (h - dh) / 2
    c.drawImage(ImageReader(path), ox, oy, dw, dh)
    c.setStrokeColor(colors.HexColor('#d8d4ce')); c.setLineWidth(0.6); c.rect(ox, oy, dw, dh)
    if label: c.setFillColor(DIM); c.setFont('SansB', 8.5); c.drawString(ox, oy - 12, label.upper())

PAGES = [0]
def page(c, title, kicker):
    if PAGES[0]: c.showPage()
    PAGES[0] += 1
    c.setFillColor(BG); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(RED); c.rect(0, H - 6, W, 6, fill=1, stroke=0)
    c.setFillColor(DIM); c.setFont('SansB', 8.5); c.drawString(40, H - 34, kicker.upper())
    c.setFillColor(INK); c.setFont('SansB', 20); c.drawString(40, H - 60, title)
    c.setFillColor(DIM); c.setFont('Sans', 7.5); c.drawString(40, 20, 'Rovente design brief  ·  Top Speed OC: Ultra  ·  our own original car; no real brands, logos or copied designs')

c = canvas.Canvas(OUT, pagesize=(W, H))
c.setTitle('Rovente: new front and rear, design brief'); c.setAuthor('Top Speed OC: Ultra')

# 1. the ask
page(c, 'Rovente: design a new front and a new rear', 'Design brief · page 1 of 5')
para(c, [
  '<b>What this is.</b> The Rovente is an original supercar in a phone driving game, <i>Top Speed OC: Ultra</i>. It is '
  'our own design and our own make: it must not copy any real car, and it carries no real brand, badge or logo.',
  '<b>The problem.</b> Its front end and rear end look too much like the other supercar in the game, the '
  '<b>OC Hypercar</b> (page 4). From the front and from behind, a player cannot tell them apart quickly.',
  '<b>What I want from you.</b> Redesign the <b>front end</b> (nose, headlights, intakes, splitter) and the <b>rear end</b> '
  '(tail lights, rear deck, diffuser, exhausts) so the Rovente has its own face and its own tail. Show it as one '
  'reference sheet like page 5: a large three-quarter front view, then front, rear, side and top views, and close-ups '
  'of the headlight and the tail light. Dark showroom background, studio light.',
  '<b>Keep (this is the Rovente):</b> the overall low, wide mid-engine silhouette and the side profile (page 2); deep '
  '<b>candy crimson</b> paint over black carbon fibre; a black glass canopy; <b>bronze / gold</b> accents (trim lines, '
  'wheel details); dark chrome wheels with red brake calipers; a round "R" badge on the nose (our own mark: a plain '
  'italic R in a circle).',
  '<b>Change:</b> the front and the rear only, and make each strongly different from the OC Hypercar (see the list on '
  'page 4). A more angular, wedge-shaped, aggressive nose; a different headlight graphic; a different tail-light graphic '
  'and rear deck. The mood is an Italian V12 supercar, sharp and low, <b>without copying any real car</b>.',
  '<b>Avoid:</b> a tall rear wing or a wing on tall posts (the owner does not want one; a low ducktail or an integrated '
  'spoiler is fine); any real car maker\'s logo, emblem, grille shape or name; text on the car other than ROVENTE.',
  '<b>It has to work in the game:</b> it is seen small on a phone, from behind (the chase camera) and from the driver\'s '
  'seat. So: clear, bold shapes and light graphics that read at a glance; strong silhouettes rather than fine detail.',
], 40, 40, 455, H - 110, size=10, lead=13.6)
picture(c, img('rov-hero'), 515, 300, 250, 170, 'The Rovente today (in the game)')
para(c, ['<b>Size:</b> about 4.7 m long, 2.0 m wide and 1.05 m high at the roof; two seats; engine behind the seats.',
         '<b>Name and colour:</b> ROVENTE (Italian for red-hot). Paint: Rovente Crimson, about #9C0C1A, candy over carbon.'],
     515, 120, 250, 150, size=9.5, lead=13)

# 2. the car today
page(c, 'The Rovente today: keep the silhouette and the colours', 'Design brief · page 2 of 5')
picture(c, img('rov-hero'), 40, 300, 350, 220, 'Front three-quarter')
picture(c, img('rov-rear34'), 410, 300, 350, 220, 'Rear three-quarter')
picture(c, img('rov-side'), 40, 60, 470, 200, 'Side: keep this profile')
picture(c, img('rov-top'), 560, 50, 200, 220, 'Top')

# 3. the parts to redesign
page(c, 'The two ends to redesign', 'Design brief · page 3 of 5')
picture(c, img('rov-front'), 40, 170, 340, 300, 'Front today: redesign this')
picture(c, img('rov-back'), 410, 170, 340, 300, 'Rear today: redesign this')
para(c, ['Everything ahead of the front wheels and behind the rear wheels is open: nose shape, headlights, intakes, '
         'splitter, tail lights, rear deck, diffuser, exhaust outlets. The cabin, the doors, the side intakes, the '
         'wheels and the overall width and height stay as they are.'], 40, 60, 710, 70, size=10, lead=14)

# 4. what not to look like
page(c, 'Do not look like this: the OC Hypercar', 'Design brief · page 4 of 5')
picture(c, img('hyp-hero'), 40, 300, 340, 190, 'OC Hypercar, front three-quarter')
picture(c, img('hyp-rear34'), 400, 300, 340, 190, 'OC Hypercar, rear three-quarter')
picture(c, img('hyp-front'), 40, 90, 230, 170, 'OC Hypercar, front')
picture(c, img('hyp-back'), 290, 90, 230, 170, 'OC Hypercar, rear')
para(c, ['<b>The OC Hypercar\'s signatures. The Rovente must NOT share them:</b>',
         '- ice-blue LED blade headlights sweeping up and out',
         '- a deep front splitter with canards at its ends',
         '- a black mesh tail panel with a full-width light bar above it',
         '- a diffuser with tall vertical strakes',
         '- a big rear wing on swan-neck mounts (the Rovente has none: keep it that way)',
         'Today the Rovente shares the first four. Those are what to change.'],
     540, 60, 220, 220, size=8.8, lead=11.8)

# 5. the original look
page(c, 'The look we started from (mood only)', 'Design brief · page 5 of 5')
ref = os.path.join(D, 'ref-sheet.jpg')
picture(c, ref, 40, 110, 712, 400, 'The original reference sheet: the colour, materials and mood')
para(c, ['Use it for the <b>colour, materials and mood</b> (candy crimson, black canopy, carbon, bronze and gold light lines, '
         'the night showroom) and for the <b>layout of the sheet</b> you make. Do not copy its emblem, and do not use its '
         'tall wing on posts.'], 40, 40, 712, 50, size=10, lead=14)
c.save()
print('wrote', OUT)
