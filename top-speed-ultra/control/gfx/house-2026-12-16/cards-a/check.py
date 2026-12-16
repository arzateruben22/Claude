# Checks cards A against the shared card spec. Run from the game folder:
#   python3 control/gfx/house-2026-12-16/cards-a/check.py
# Exit 1 on any failure.
import json, os, re, sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../..'))
ART = os.path.join(GAME, 'src/game/house/art')
MINE = ['tyre-shop', 'diamond-nights', 'game-night', 'coast-patrol']
DARK = {'tyre-shop': '#12151A', 'diamond-nights': '#0F0B26', 'game-night': '#071A24', 'coast-patrol': '#06101F'}
NS = '{http://www.w3.org/2000/svg}'

cards = [c for c in json.load(open(os.path.join(GAME, 'src/game/house/data.json')))['cards'] if c['col'] in MINE]
fails, total, rows = [], 0, []
for c in cards:
    name = c['id'].split('.')[1]
    path = os.path.join(ART, c['col'], name + '.svg')
    tag = f"{c['col']}/{name}"
    if not os.path.exists(path):
        fails.append(f'{tag}: missing'); continue
    raw = open(path, 'rb').read()
    txt = raw.decode()
    total += len(raw)
    rows.append((len(raw), tag, c['r'], c['fam']))
    root = ET.fromstring(txt)
    if root.get('viewBox') != '0 0 240 240': fails.append(f'{tag}: viewBox')
    if root.get('width') or root.get('height'): fails.append(f'{tag}: width/height on root')
    if len(raw) > 5120: fails.append(f'{tag}: {len(raw)} B > 5 KB')
    for bad in ('<image', '<style', '<script', '<foreignObject', 'xlink:', 'url(http', '@import'):
        if bad in txt: fails.append(f'{tag}: contains {bad}')
    hrefs = re.findall(r'href="([^"]*)"', txt)
    if any(not h.startswith('#') for h in hrefs): fails.append(f'{tag}: external href')
    ids = re.findall(r'\bid="([^"]*)"', txt)
    pre = f"{c['col']}-{name}"
    if any(not i.startswith(pre) for i in ids): fails.append(f'{tag}: id not scoped to the card')
    if len(ids) != len(set(ids)): fails.append(f'{tag}: duplicate id')
    filters = txt.count('<filter'); radials = txt.count('<radialGradient'); blurs = txt.count('<feGaussianBlur')
    glows = filters + radials
    if c['r'] == 'L':
        if glows != 1 or blurs > 1: fails.append(f'{tag}: Legendary needs exactly one glow (filters {filters}, radial {radials})')
    elif glows: fails.append(f'{tag}: glow on a non-Legendary card')
    for t in root.iter(NS + 'text'):
        glyphs = len(re.sub(r'\s', '', ''.join(t.itertext())))
        if glyphs > 3: fails.append(f'{tag}: text with {glyphs} glyphs')
        if t.get('font-weight') != '800' or not (t.get('font-family') or '').startswith('system-ui'): fails.append(f'{tag}: text font')
    if '#000000' in txt.upper() or re.search(r'"#000"', txt) or 'black' in txt: fails.append(f'{tag}: pure black')
    g = root.find(NS + 'g')
    if g is None or g.get('stroke') != DARK[c['col']] or g.get('stroke-width') != '2' or g.get('stroke-linejoin') != 'round':
        fails.append(f'{tag}: outline group is not the 2 px dark-tone round-join group')
    if re.search(r'\d\.\d{2,}', txt): fails.append(f'{tag}: coordinate with more than one decimal')

for size, tag, r, fam in rows:
    print(f'{size:5d}  {r}  {fam:6s}  {tag}')
print(f'{total:5d}  total for {len(rows)} files ({total / 1024:.1f} KiB)')
if total > 160 * 1024: fails.append(f'total {total} B > 160 KB')
if len(rows) != 40: fails.append(f'{len(rows)} files, expected 40')
for f in fails: print('FAIL', f)
print('ok' if not fails else f'{len(fails)} failures')
sys.exit(1 if fails else 0)
