"""Everything that stands on the coast, on one sheet, in one light.   python town.py <out.png> <samples> [threads] [only: names]
Writes the picture and, beside it, town.json: where each thing is on the sheet and which point of it stands on the ground."""
import json
from sights import *
PPU, WIDE = 3, 2048 / 3                                      # pixels of the sheet for one unit, and the sheet's width in units
S = []                                                       # name, the room it takes to the left, right, up and down of its own point, and how it is made
def add(name, l, r, u, d, fn): S.append((name, l, r, u, d, fn))
for i in range(15): add(f'n{i}', 16, 25, 19, 27, lambda i=i: home(0, 0, i, 1))
for i in range(15): add(f's{i}', 16, 25, 19, 27, lambda i=i: home(0, 0, i + 15, -1))
WEST = [q for q in range(40) if np.random.default_rng(q * 7 + 3).random() < .5][:6]                                          # houses beside the arrival times: the street is on the left, the driveway in the upper half and empty, for the van
for i, q in enumerate(WEST): add(f'w{i}', 19.5, 28, 16, 26, lambda q=q: moved(lambda: home(0, 0, q, 1, empty=True), 0, 0, 0, 1, math.pi / 2))
for i in range(8): add(f'v{i}', 23, 31, 20, 27, lambda i=i: villa(i))
for i in range(3): add(f'm{i}', 31.5, 39, 18.5, 26, lambda i=i: market(i))
for i, (r_, t_) in enumerate(((4.4, 0), (5.4, 1), (3.6, 2), (4.8, 3), (3.0, 4), (6.2, 3))): add(f't{i}', 7.5, 15, 7.5, 14, lambda i=i, r_=r_, t_=t_: tree(0, 0, r_, i * 5 + 2, GREENS[t_], 1.4))
for i in range(4): add(f'p{i}', 7.5, 21, 7.5, 20, lambda i=i: palm(0, 0, 13.5 + i, i, 4.6 + .25 * i))
add('pier', 99, 9, 14, 17, lambda: pier(84, 7.4, 'round', 1)); add('jetty', 86, 9, 10.5, 14, lambda: pier(76, 6.0, 'flat', 2)); add('harbor', 73, 9, 47, 50, harbor); add('port', 64, 78, 48, 45, port); add('tanks', 46, 52, 35, 42, tanks)
add('runways', 3, 251, 34, 30, runways); add('bridge', 14, 38, 64, 84, bridge); add('light', 12, 28, 12, 27, lighthouse); add('mole', 90, 110, 9, 24, breakwater)
add('lookout', 5, 16, 4, 11, lookout); add('court', 10, 13, 7, 10, court)
for i in range(3): add(f'shade{i}', 13, 18, 8.5, 12, lambda i=i: shade(i))
add('sail', 9, 22, 9, 22, lambda: boat(0, 0, .5, 13, 2)); add('sail2', 9, 22, 9, 22, lambda: boat(0, 0, 2.5, 12, 2)); add('motor', 32, 10, 9, 9, lambda: (boat(0, 0, 0, 9.5, 1), wake(30, 6.5)))
if __name__ == '__main__':
    out, n = sys.argv[1], int(sys.argv[2]); th = int(sys.argv[3]) if len(sys.argv) > 3 else 4; only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
    todo = [s for s in S if not only or s[0] in only or s[0][0] in only and s[0][1:].isdigit()]; todo.sort(key=lambda s: -(s[3] + s[4])); x = y = high = 0; place = {}
    shelves = []                                             # tallest first; each goes on the first shelf with room, or starts a new one
    for name, l, r, u, d, fn in todo:
        w, h = l + r + 1, u + d + 1
        for sh in shelves:
            if sh['x'] + w <= WIDE and h <= sh['h']: break
        else: sh = dict(x=0, y=high, h=h); shelves.append(sh); high += h
        place[name] = [sh['x'], sh['y'], w, h, l + .5, u + .5]; sh['x'] += w; moved(fn, place[name][0] + l + .5, -(place[name][1] + u + .5))
    wide = WIDE if not only else max(p[0] + p[2] for p in place.values()); high = math.ceil(high); json.dump({k: [round(v, 2) for v in p] for k, p in place.items()}, open(out.replace('.png', '.json'), 'w')); print('sheet', wide, high, len(place), 'things')
    light(); picture(out, wide, high, PPU, n, th, at=(wide / 2, -high / 2))
