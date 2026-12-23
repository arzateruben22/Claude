"""piping.py <EMSAllure.svg>: writes ../piping.js, the letters the shop pipes on a cake.

EMS Allure is a font of single lines: a letter is the path of a hand and not an outline, which is exactly what a piping bag
does. It comes from the npm package hersheytext (svg_fonts/EMSAllure.svg), under the SIL Open Font License."""
import html, re, sys, os, math
KEEP = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789áéíóúñüçàèòâêôãõäöÁÉÍÓÚÑÜÇ¡!¿?&.,'-:;+#()/*\""
text = open(sys.argv[1], encoding='utf8').read()

def slim(points, most):
    """Leaves out the points a line does not need (Douglas and Peucker)."""
    if len(points) < 3: return points
    (ax, ay), (bx, by) = points[0], points[-1]; length = math.hypot(bx - ax, by - ay); far, at = 0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        d = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length if length else math.hypot(x - ax, y - ay)
        if d > far: far, at = d, i
    if far <= most: return [points[0], points[-1]]
    return slim(points[:at + 1], most)[:-1] + slim(points[at:], most)

rows = []
for m in re.finditer(r'<glyph ([^>]*?)/>', text, re.S):
    a = dict(re.findall(r'([\w-]+)="([^"]*)"', m[1])); c = html.unescape(a.get('unicode', ''))
    if c not in KEEP or not c: continue
    lines = []
    for part in a.get('d', '').split('M')[1:]:
        n = [float(v) for v in re.findall(r'-?[\d.]+', part)]; lines.append(slim(list(zip(n[::2], n[1::2])), 3.5))
    said = '|'.join(' '.join(f'{round(x)},{round(y)}' for x, y in line) for line in lines)
    rows.append((c, round(float(a['horiz-adv-x'])), said))
missing = [c for c in KEEP if c not in {r[0] for r in rows}]
out = '''/* The letters on a cake, one line each, the way they come out of a piping bag. Width, then the strokes, 1000 to the em.
   Made by tools/piping.py from EMS Allure by Sheldon B. Michaels and Windell H. Oskay, after Allura by Rob Leuschke.
   SIL Open Font License 1.1, see fonts/ems-allure-OFL.txt. */
window.Piping = {
''' + ',\n'.join(f'  {c!r}: [{w}, {d!r}]' if c != "'" else f'  "\'": [{w}, {d!r}]' for c, w, d in rows) + '\n};\n'
open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'piping.js'), 'w', encoding='utf8').write(out)
print(len(rows), 'letters', len(out) // 1024, 'KB, missing', missing)
