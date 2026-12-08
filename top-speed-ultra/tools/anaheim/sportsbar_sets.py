"""The sports bar's street sets and street trees (PROJECT_OC_SPORTS_BAR.md, "Inside, outside and overhead").

    python3 tools/anaheim/sportsbar_sets.py            # from the game folder (top-speed-ultra/)

Re-runs the plan's count against src/data/anaheim/sportsbar-slice.json. Two sets, both drawn in every state (inside,
outside, overhead), so nothing in them can appear or vanish at a door:
- the near set, drawn in detail: every feature, on every layer (buildings, street pieces, land use, water,
  infrastructure shapes and points), with any part inside the glazed sectors within 210 m of frame (18, 8). The glazed
  sectors are the two half-planes outside the glazed walls: beyond the line of the front wall's outer face, (0, 0) to
  (6.4, 16.5), where -0.932 u + 0.362 v >= 0, or beyond the line of the arm's south wall, (0, 0) to (75.2, 0.9), where
  v <= 0.012 u. Any ray from inside the unit through its glazing ends in them.
- the far set, the rest of the slice, drawn simple at Low and HD (the cheap set) and in full at Ultra. Its split into
  the part in the glazed sectors ("view") and the part wholly outside them ("behind") is printed for reference only:
  the plan never hides "behind", because the courtyard past the north-east corner is in view from the front door.
Building 61 (the venue's host, in the venue's own row) and the pieces in site.dropSegs are in neither set. The land
cover (two 'urban' pieces over the whole box) isn't drawn, as at Lot 57.

The triangles are an ESTIMATE, not a measurement: a cost model of engine/streets.ts drawing as Lot 57's data.ts does,
from its Batch primitives (ribbon 2 per edge, slab 6, walls 2, cap n - 2, cyl 4 per segment with caps), plus our own
small props for the point features. Three detail levels: the near set (with road markings, as Lot 57 marks its near
box), the far set in full (Ultra) and the far set simple (Low and HD: buildings as plain walls and roofs, flat
sidewalks, no markings or crosswalk paint, fences without posts, and of the point props only the poles, towers,
signals and lamps). The simple set is drawn untextured in vertex colour, so its batches merge into four: opaque, the
lamp heads (glow), the chain-link and the wires. Also places our own street trees by the plan's rule and checks
them. S1 measures the real figures with breakdown().

Bridges, ramps and tunnels, the plan's drawing rule for engine/streets.ts (ours; Lot 57's data.ts has no general one,
L14): every
drivable piece lies on the ground except over its br spans, where it's a deck (top TOP m up, a 1 m slab, on piers
every 28 m, the first 14 m in, 0.9 m in radius, as Lot 57's data.ts places its CA-57's; a pier whose footprint meets
the ribbon of a piece drawn beneath the deck, lower by CLEAR or more, is left out), and its tn spans, which aren't
drawn. Between ground and deck it ramps at GRADE along the drivable network: a point's height is
TOP * max(0, 1 - D / (TOP / GRADE)), D its distance along the network to the nearest br span, so every piece meeting at
a connector has the same height there. The script prints the pieces with br spans that aren't motorway (and their
set), the pieces a ramp raises without a br span of their own, every crossing without a junction that isn't 5.5 m
apart in height (a 1 m deck over 4.5 m of headroom) or in a tunnel span, and the piers the pier rule leaves out. The
cost model adds the decks' and the ramps' sides (4 per edge) and the piers (32 each, every pier counted, so it's high by
32 triangles for each pier left out).
"""
import json, math, os, sys
from collections import Counter, defaultdict
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
JSON_OUT = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None     # S1: the sets and trees as data
ARGS = [a for i, a in enumerate(sys.argv[1:], 1) if a != '--json' and (i < 2 or sys.argv[i - 1] != '--json')]
SLICE = ARGS[0] if ARGS else os.path.join(HERE, '../../src/data/anaheim/sportsbar-slice.json')
CENTRE, R, DROP_SEGS, HOST_BLD = (18.0, 8.0), 210.0, {416}, 61
DISC = Point(CENTRE).buffer(R, quad_segs=64)
S, N = (0.362, 0.932), (-0.932, 0.362)                                 # along the front wall, and out of it
FRONT = Polygon([(-1e4 * S[0], -1e4 * S[1]), (1e4 * S[0], 1e4 * S[1]), (1e4 * (S[0] + N[0]), 1e4 * (S[1] + N[1])),
                 (1e4 * (N[0] - S[0]), 1e4 * (N[1] - S[1]))])
SOUTH = Polygon([(-1e4, -120), (1e4, 120), (1e4, -1e4), (-1e4, -1e4)])
SECT = unary_union([FRONT, SOUTH]); REGION = DISC.intersection(SECT)
C = Point(CENTRE)

d = json.load(open(SLICE)); DI = d['dict']
def frame_from_ring(d):
    """The building frame as the page computes it at load (engine/frame.ts frameFromRing): the front is the short edge
    (under 25 m) of building 61 nearest the venue's point, O its southern end, A the mean direction of the two long walls
    that meet it, B = A turned toward the courtyard. The plan's table rounds these to O (-6616.5, -9333.8),
    A (-0.9098, -0.4151), B (0.4151, -0.9098); S1 found one point (a gate 126 m out) within 5 mm of the front sector's
    line, on opposite sides under the rounded and the computed frame, so both scripts use the computed one."""
    x = z = 0; ring = []
    for i in range(0, len(d['bld'][d['venue']['bld']]['p']), 2):
        x += d['bld'][d['venue']['bld']]['p'][i]; z += d['bld'][d['venue']['bld']]['p'][i + 1]; ring.append((x / 10, z / 10))
    n, vx, vz = len(ring), d['venue']['x'], d['venue']['z']
    def seg_d(a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((vx - a[0]) * dx + (vz - a[1]) * dz) / (dx * dx + dz * dz)))
        return math.hypot(vx - a[0] - dx * t, vz - a[1] - dz * t)
    k = min((i for i in range(n) if math.dist(ring[i], ring[(i + 1) % n]) <= 25), key=lambda i: seg_d(ring[i], ring[(i + 1) % n]))
    i0, i1 = k, (k + 1) % n
    s, t = (i0, i1) if ring[i0][1] > ring[i1][1] else (i1, i0)
    sn = (i1 + 1) % n if s == i1 else (i0 - 1) % n; tn = (i1 + 1) % n if t == i1 else (i0 - 1) % n
    def unit(a, b): l = math.dist(a, b); return ((b[0] - a[0]) / l, (b[1] - a[1]) / l)
    d1, d2 = unit(ring[s], ring[sn]), unit(ring[t], ring[tn]); ax, az = d1[0] + d2[0], d1[1] + d2[1]; l = math.hypot(ax, az)
    A = (ax / l, az / l); B = (-A[1], A[0])
    if (ring[t][0] - ring[s][0]) * B[0] + (ring[t][1] - ring[s][1]) * B[1] < 0: B = (-B[0], -B[1])
    return ring[s], A, B
O, A, B = frame_from_ring(d)                                            # the building frame, as the page computes it
def dec(p):
    x = z = 0; out = []
    for i in range(0, len(p), 2): x += p[i]; z += p[i + 1]; out.append((x / 10, z / 10))
    return out
def fr(g): return ((g[0] - O[0]) * A[0] + (g[1] - O[1]) * A[1], (g[0] - O[0]) * B[0] + (g[1] - O[1]) * B[1])
def length(pts): return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
def frac(flag): return 0.0 if not flag else 1.0 if flag == 1 else sum(b - a for a, b in flag)
def seg_cls(s): return DI['seg'][s['c']] if isinstance(s['c'], int) else s['c']

DRIVE = {'motorway', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'track'}
LOWRISE_NOT = {'stadium', 'house', 'apartments', 'hotel', 'residential', 'terrace', 'church', 'cathedral', 'hospital',
               'university', 'roof', 'parking'}
PT = {'power:power_pole': 36, 'power:power_tower': 56, 'transportation:street_lamp': 50, 'transportation:traffic_signals': 68,
      'transportation:stop': 22, 'transit:bus_stop': 22, 'emergency:fire_hydrant': 24, 'pedestrian:bench': 36,
      'waste_management:waste_basket': 24, 'transit:bicycle_parking': 24, 'pedestrian:vending_machine': 12,
      'power:transformer': 12, 'power:portal': 24, 'barrier:gate': 12, 'barrier:lift_gate': 12, 'barrier:barrier': 12,
      'barrier:toll_booth': 12}
PT_SIMPLE = {'power:power_pole', 'power:power_tower', 'transportation:street_lamp', 'transportation:traffic_signals'}
MERGE = {'lamp-heads': 'far-glow', 'chain': 'chain', 'wires': 'wires'}   # simple mode: everything else is 'far'

# ------------------------------------------------------------------ bridges, ramps and tunnels (the plan's rule)
import heapq, itertools
TOP, GRADE, CLEAR = 7.6, 0.05, 5.5      # the deck's top (m), the ramps' grade and the clearance asked of a crossing: ours
RAMP = TOP / GRADE                      # 152 m from ground to deck
def spans(r, key): v = r.get(key); return v if isinstance(v, list) else [[0, 1]] if v == 1 else []
net, src, info = defaultdict(list), [], {}
for i, s in enumerate(d['seg']):
    if i in DROP_SEGS or seg_cls(s) not in DRIVE: continue
    p = dec(s['p']); c = [0.0]
    for a, b in zip(p, p[1:]): c.append(c[-1] + math.dist(a, b))
    L, k, br = c[-1], s.get('k', []), spans(s, 'br')
    marks = sorted([(c[k[j]], ('c', k[j + 1])) for j in range(0, len(k), 2)] + [(0.0, ('v', i, 0)), (L, ('v', i, 1))]
                   + [(a * L, ('s', i, n)) for n, (a, b) in enumerate(br)] + [(b * L, ('e', i, n)) for n, (a, b) in enumerate(br)],
                   key=lambda t: t[0])
    for (sa, na), (sb, nb) in zip(marks, marks[1:]):
        w = 0.0 if any(a * L - 1e-6 <= sa and sb <= b * L + 1e-6 for a, b in br) else sb - sa
        net[na].append((nb, w)); net[nb].append((na, w))
    src += [(e, i, n) for n in range(len(br)) for e in ('s', 'e')]
    info[i] = (p, L, marks, br)
DIST, tie = {n: 0.0 for n in src}, itertools.count()
pq = [(0.0, next(tie), n) for n in src]
while pq:
    dd, _, n = heapq.heappop(pq)
    if dd > DIST.get(n, 1e18): continue
    for m, w in net[n]:
        if dd + w < DIST.get(m, 1e18): DIST[m] = dd + w; heapq.heappush(pq, (dd + w, next(tie), m))
def height(i, t):                       # the drawn height at t metres along piece i
    p, L, marks, br = info[i]
    if any(a * L <= t <= b * L for a, b in br): return TOP
    for (sa, na), (sb, nb) in zip(marks, marks[1:]):
        if sa - 1e-6 <= t <= sb + 1e-6:
            return TOP * max(0.0, 1 - min(DIST.get(na, 1e18) + t - sa, DIST.get(nb, 1e18) + sb - t) / RAMP)
    return 0.0
for i, (p, L, marks, br) in info.items():
    up = 0.0                            # the length a ramp raises, off the br spans: it gets embankment sides
    for (sa, na), (sb, nb) in zip(marks, marks[1:]):
        if sb - sa < 1e-9 or any(a * L - 1e-6 <= sa and sb <= b * L + 1e-6 for a, b in br): continue
        r1 = min(sb, sa + max(0.0, RAMP - DIST.get(na, 1e18))); r2 = max(sa, sb - max(0.0, RAMP - DIST.get(nb, 1e18)))
        up += (sb - sa) if r1 >= r2 else (r1 - sa) + (sb - r2)
    d['seg'][i]['_ramp'], d['seg'][i]['_tn'] = up / L if L else 0.0, frac(d['seg'][i].get('tn'))

PAINT = Counter()                      # the road markings' and crosswalk paint's own triangles, by mode
def cost(layer, rec, pts, mode):
    """(triangles, batch names) for one feature at one detail level: 'near', 'full' or 'simple'."""
    E, L = len(pts) - 1, length(pts)
    if layer == 'streets':
        cls = seg_cls(rec); sub = DI['sub'][rec['s']] if 's' in rec else ''
        if cls in ('steps', 'unknown'): return 0, set()
        if cls.startswith('rail'): return (2 if mode == 'simple' else 6) * E, {'rail'}
        if cls in DRIVE:
            tn, up = rec.get('_tn', 0.0), rec.get('_ramp', 0.0)                  # a tunnel span isn't drawn
            t, b = 2 * E * (1 - tn), {'roads'}
            br = frac(rec.get('br'))
            if br: t += br * (4 * E + 32 * L / 28); b |= {'walk', 'steel'}          # deck sides, piers every 28 m
            if up: t += up * 4 * E; b.add('walk')                                  # the ramps' embankment sides
            m = 0.0
            if mode == 'near' and cls in ('motorway', 'primary', 'secondary'):
                m = ((4 * E + 2 * L / 12) if rec.get('ow') else (8 * E + 8 * L / 12)) * (1 - tn); b.add('markings')
            elif mode == 'near' and cls in ('tertiary', 'residential', 'unclassified'): m = 4 * E * (1 - tn); b.add('markings')
            PAINT[mode] += round(t + m) - round(t)
            return round(t + m), b
        if sub == 'crosswalk':
            if mode == 'simple': return 0, set()
            PAINT[mode] += round(2 * L / 1.2); return round(2 * L / 1.2), {'markings'}
        if sub == 'sidewalk' and mode != 'simple': return 6 * E, {'walk'}
        return 2 * E, {'walk'}
    if layer == 'buildings':
        n, cls, h = len(pts), DI['bcls'][rec['c']] if 'c' in rec else '', rec.get('h', 7.5)
        holes = sum(len(dec(x)) for x in rec.get('hl', []))
        if mode == 'simple': return 3 * n - 2 + 2 * holes, {'buildings', 'roofs'}
        if h <= 13 and cls not in LOWRISE_NOT:                                     # tilt-up: band, parapet, glazing
            ring = pts + pts[:1]
            bays = sum(int(max(0, math.dist(ring[i], ring[i + 1]) - 6.7) // 4.2) + 1 for i in range(n) if math.dist(ring[i], ring[i + 1]) >= 8)
            return round(7 * n - 2 + 2 * holes + 2.7 * bays), {'buildings-tilt', 'buildings-glass', 'roofs'}
        return 5 * n - 2 + 2 * holes, {'buildings', 'roofs'}
    if layer == 'infrastructure points':
        if mode == 'simple' and rec not in PT_SIMPLE: return 0, set()
        t = PT.get(rec, 0)
        return t, ({'steel', 'lamp-heads'} if rec in ('transportation:street_lamp', 'transportation:traffic_signals') else {'steel'}) if t else set()
    cls, closed = rec                                                                # land use, water, infrastructure
    if closed: E += 1
    if cls in ('power:power_line', 'power:minor_line', 'power:cable'): return 0, {'wires'}    # GL lines
    if cls == 'barrier:kerb': return 0, set()                                             # kerbs come with the roads
    posts = 0 if mode == 'simple' else 10 * (L + (math.dist(pts[0], pts[-1]) if closed else 0)) / 3
    if cls == 'barrier:fence': return round(2 * E + posts), {'chain'} | ({'steel'} if posts else set())
    if cls == 'power:substation': return round(len(pts) - 2 + 2 * E + posts), {'landuse', 'chain'} | ({'steel'} if posts else set())
    if cls in ('barrier:wall', 'barrier:retaining_wall'): return 6 * E, {'walls'}
    if cls == 'bridge:bridge': return (2 * (len(pts) - 2) + 4 * E if closed else 2 * E), {'walk'}
    if cls == 'transit:parking': return len(pts) - 2, {'roads'}
    return max(0, len(pts) - 2), {'landuse'}

F = []                                # (layer, index, label, frame points, geometry, rec)
for i, s in enumerate(d['seg']):
    if i in DROP_SEGS: continue
    f = [fr(q) for q in dec(s['p'])]
    lab = f"seg {i} {seg_cls(s)}{'/' + DI['sub'][s['s']] if 's' in s else ''}{' ' + DI['name'][s['n']] if 'n' in s else ''}"
    F.append(('streets', i, lab, f, LineString(f), s))
for i, b in enumerate(d['bld']):
    if i == HOST_BLD: continue
    f = [fr(q) for q in dec(b['p'])]
    F.append(('buildings', i, f'bld {i}', f, Polygon(f, [[fr(q) for q in dec(h)] for h in b.get('hl', [])]), b))
for layer, key, cd in (('land use', 'landuse', 'lu'), ('water', 'water', 'water'), ('infrastructure shapes', 'infra', 'infra')):
    for i, a in enumerate(d[key]):
        closed = 'p' in a; f = [fr(q) for q in dec(a['p'] if closed else a['l'])]; cls = DI[cd][a['c']]
        F.append((layer, i, f'{key} {i} {cls}', f, Polygon(f) if closed else LineString(f), (cls if cd == 'infra' else cd, closed)))
ip = d['infra_pts']
for j in range(0, len(ip), 3):
    cls = DI['infra'][ip[j]]; q = fr((ip[j + 1] / 10, ip[j + 2] / 10))
    F.append(('infrastructure points', j // 3, f'pt {j // 3} {cls}', [q], Point(q), cls))

which, rows = {}, defaultdict(Counter)                 # set per feature: 'near', 'view' (far, in sectors), 'behind'
tri, bat, by = Counter(), defaultdict(set), Counter()
for layer, i, lab, f, geom, rec in F:
    w = 'near' if geom.intersects(REGION) else 'view' if geom.intersects(SECT) else 'behind'
    which[(layer, i)] = w; rows[layer].update({'all': 1, w: 1})
    for mode in (('near',) if w == 'near' else ('full', 'simple')):
        t, b = cost(layer, rec, f, mode); tri[mode] += t; bat[mode] |= b
        if w == 'behind': tri['behind ' + mode] += t
        if mode == 'simple': bat['merged'] |= {MERGE.get(x, 'far') for x in b}
        if w == 'near': by['props' if layer == 'infrastructure points' else 'rest'] += t
        elif mode == 'simple' and layer == 'infrastructure points': by['far props'] += t

print(f'{SLICE}\nNear set: any part in the glazed sectors within {R:.0f} m of frame {CENTRE}. '
      f'Left out: dropSegs {sorted(DROP_SEGS)}; building {HOST_BLD} (the venue).\n')
print(f"{'layer':24} {'all':>5} {'near':>6} {'far':>6}  (far in the sectors / wholly behind)")
for layer, c in rows.items(): print(f"{layer:24} {c['all']:5} {c['near']:6} {c['view'] + c['behind']:6}  ({c['view']} / {c['behind']})")
print('Near buildings: ' + ', '.join(f'{lab} ({g.distance(C):.0f} m)' for ly, i, lab, f, g, r in F if ly == 'buildings' and which[(ly, i)] == 'near'))
for layer in ('infrastructure shapes', 'infrastructure points'):
    c = Counter(lab.split(' ', 2)[2] for ly, i, lab, *_ in F if ly == layer and which[(ly, i)] == 'near')
    print(f'Near {layer}: ' + ', '.join(f'{k} {v}' for k, v in sorted(c.items())))
print('Land use and water near: ' + (', '.join(lab for ly, i, lab, *_ in F if ly in ('land use', 'water') and which[(ly, i)] == 'near') or 'none'))

seg = {i: (f, g, r) for ly, i, lab, f, g, r in F if ly == 'streets'}
def at(i): return which[('streets', i)]
def at_set(i): return 'near' if at(i) == 'near' else 'far' 
print('\nNamed in the plan (set, nearest point from frame (18, 8)):')
NAMED = {'I-5 northbound carriageway': [560, 362], 'I-5 southbound carriageway': [222, 358, 438],
         'East Katella Avenue': [135, 136, 355, 423, 426], 'Anaheim Way': [137, 412, 420, 421, 427],
         'South Claudina Way': [391, 411, 417], 'the railway': [141]}
for name, ids in NAMED.items():
    chain = all(seg[a][2]['k'][-1] == seg[b][2]['k'][1] for a, b in zip(ids, ids[1:])) if 'I-5' in name else None
    print(f"  {name}: " + ', '.join(f'{i} {at(i)} ({seg[i][1].distance(C):.0f} m)' for i in ids)
          + ('' if chain is None else f"; one-way, {'one chain end to end' if chain else 'NOT one chain'}"))
for ly, i, lab, f, g, r in F:
    if (ly == 'buildings' and i in (24, 26, 411)) or (ly == 'infrastructure shapes' and i in (92, 167)):
        h = f", {r['h']:.1f} m tall" if ly == 'buildings' and 'h' in r else ''
        print(f"  {lab}{h}: {which[(ly, i)]} ({g.distance(C):.0f} m)")
moto = [i for i in seg if seg_cls(seg[i][2]) == 'motorway' and 's' not in seg[i][2]]
print('  Every I-5 carriageway piece (motorway, not a link) within 400 m: ' + ', '.join(
    f'{i} {at(i)}' for i in sorted(moto, key=lambda i: seg[i][1].distance(C)) if seg[i][1].distance(C) < 400))
streams = NAMED['I-5 northbound carriageway'] + NAMED['I-5 southbound carriageway']
print(f"  The light streams run on {streams}: {sum(seg[i][1].length for i in streams):,.0f} m of carriageway, "
      f"every piece {'near' if all(at(i) == 'near' for i in streams) else 'NOT all near'}, out to "
      f"{max(math.dist(q, CENTRE) for i in streams for q in seg[i][0]):.0f} m.")

print(f"\nEstimated triangles (cost model, not measured): near {tri['near']:,} in {len(bat['near'])} batches "
      f"(of it: road markings and crosswalk paint {PAINT['near']:,}, point props {by['props']:,}); "
      f"far {tri['full']:,} in full ({len(bat['full'])} batches), {tri['simple']:,} simple "
      f"({len(bat['simple'])} batches by material, {len(bat['merged'])} merged: {', '.join(sorted(bat['merged']))}; "
      f"its poles, towers, signals and lamps {by['far props']:,}). Of the far set, wholly behind the glazed sectors: "
      f"{tri['behind simple']:,} simple, {tri['behind full']:,} full.")
print(f"Near batches: {', '.join(sorted(bat['near']))}.")

raised = [i for i, (p, L, marks, br) in info.items() if not br and max(height(i, t) for t, _ in marks) > 0.01]
conn = {i: {n[1] for _, n in marks if n[0] == 'c'} for i, (p, L, marks, br) in info.items()}
lines = {i: LineString(info[i][0]) for i in info}; tight, tunnelled = [], 0
for a, b in itertools.combinations(sorted(info), 2):
    if conn[a] & conn[b] or not lines[a].intersects(lines[b]): continue
    x = lines[a].intersection(lines[b])
    for q in [g for g in ([x] if x.geom_type == 'Point' else getattr(x, 'geoms', [])) if g.geom_type == 'Point']:
        ta, tb = lines[a].project(q), lines[b].project(q)
        if any(u * info[i][1] <= t <= v * info[i][1] for i, t in ((a, ta), (b, tb)) for u, v in spans(d['seg'][i], 'tn')):
            tunnelled += 1; continue
        if abs(height(a, ta) - height(b, tb)) < CLEAR: tight.append((a, b, round(height(a, ta), 1), round(height(b, tb), 1)))
print(f"\nBridges (the plan's rule: deck top {TOP} m, ramps at {GRADE:.0%}, so {RAMP:.0f} m): "
      f"{sum(1 for i in info if info[i][3])} drivable pieces have br spans; a ramp raises "
      f"{', '.join(f'{i} {seg_cls(d["seg"][i])}' for i in raised) or 'none'} without one of its own; every connector has "
      f"one height. Crossings without a junction: {'all' if not tight else 'NOT all'} at least {CLEAR} m apart in height "
      f"or in a tunnel span ({tunnelled} in tunnels){'' if not tight else ': ' + str(tight)}.")
notmoto = [i for i in sorted(info) if info[i][3] and seg_cls(d['seg'][i]) != 'motorway']
print('  Of the pieces with br spans, not motorway: ' + (', '.join(
    f"{i} {seg_cls(d['seg'][i])}{' ' + DI['name'][d['seg'][i]['n']] if 'n' in d['seg'][i] else ''} ({at_set(i)})"
    for i in notmoto) or 'none') + '; they are decks under the rule like the rest.')

# ------------------------------------------------------------------ our street trees (ours: nothing is mapped)
ROAD_W = {'primary': (12, 24), 'secondary': (11.5, 30), 'tertiary': (14, 14), 'residential': (11, 11),
          'unclassified': (11, 11), 'service': (6, 6), 'motorway': (14, 28)}          # Lot 57's data.ts widths; motorway ours
LINK_W = (8, 16)                                                                     # a motorway link, ours
def dfr(du, ds): return (du * N[0] + ds * S[0], du * N[1] + ds * S[1])      # front-wall frame: d out, s along
aisle = [fr(q) for q in dec(d['seg'][416]['p'])[:4]] + [fr(q) for q in ((-6613.4, -9324.8), (-6611.6, -9327.3),
         (-6610.7, -9330.5), (-6609.2, -9357.2), (-6613.2, -9374.9))]          # aisle 416 as we draw it, 4.5 m
ribbons = [LineString(aisle).buffer(2.25)]
def drawn_w(r):                       # engine/streets.ts's width for a drivable piece, or None
    cls = seg_cls(r); sub = DI['sub'][r['s']] if 's' in r else ''; w = ROAD_W.get(cls)
    if not w or sub in ('sidewalk', 'crosswalk'): return None
    if cls == 'service': return {'parking_aisle': 7, 'driveway': 6, 'alley': 5}.get(sub, 6)
    if cls == 'motorway' and sub == 'link': w = LINK_W
    return w[0] if r.get('ow') else w[1]
for i, (f, g, r) in seg.items():
    w = drawn_w(r)
    if w: ribbons.append(g.buffer(w / 2))
print('  Drawn I-5 (width x length less any tunnel, so the area): ' + ', '.join(
    f"{i} {drawn_w(seg[i][2])} m x {seg[i][1].length * (1 - seg[i][2].get('_tn', 0)):.0f} m" for i in
    NAMED['I-5 northbound carriageway'] + NAMED['I-5 southbound carriageway'] + [360, 361, 365, 424, 425, 561, 562]))
roads = unary_union(ribbons)
PIER_R, PIER_STEP = 0.9, 28.0           # Lot 57's data.ts CA-57 piers: along(pts, 28) (the first 14 m in), radius 0.9
def point_at(pts, t):
    for a, b in zip(pts, pts[1:]):
        l = math.dist(a, b)
        if t <= l or b is pts[-1]: k = min(1.0, t / l) if l else 0.0; return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
        t -= l
wid = {j: drawn_w(d['seg'][j]) for j in info}
bnd = {j: lines[j].bounds for j in info if wid[j]}
piers, left_out, under = Counter(), Counter(), set()
for i, (p, L, marks, br) in info.items():
    for a, b in br:
        t = a * L + PIER_STEP / 2
        while t <= b * L + 1e-6:
            q = Point(point_at(p, t)); piers[at_set(i)] += 1; hit = None
            for j, (x0, z0, x1, z1) in bnd.items():
                r = wid[j] / 2 + PIER_R
                if j == i or q.x < x0 - r or q.x > x1 + r or q.y < z0 - r or q.y > z1 + r: continue
                if lines[j].distance(q) >= r: continue
                tj = lines[j].project(q)
                if any(u * info[j][1] <= tj <= v * info[j][1] for u, v in spans(d['seg'][j], 'tn')): continue
                if height(j, tj) <= TOP - CLEAR: hit = j; break
            if hit is not None: left_out[at_set(i)] += 1; under.add(hit)
            t += PIER_STEP
print(f"  Piers (every {PIER_STEP:.0f} m along a br span, the first {PIER_STEP / 2:.0f} m in, {PIER_R} m in radius): "
      f"{sum(piers.values())} placed ({piers['near']} on near pieces); the pier rule leaves out {sum(left_out.values())} "
      f"({left_out['near']} near), whose footprints meet the ribbons of pieces drawn beneath: "
      + (', '.join(f"{j} {seg_cls(d['seg'][j])}{' ' + DI['name'][d['seg'][j]['n']] if 'n' in d['seg'][j] else ''}" for j in sorted(under)) or 'none')
      + ". The estimate counts every pier.")
poles = [Point(f[0]) for ly, i, lab, f, g, r in F if ly == 'infrastructure points' and r == 'power:power_pole']
host = Polygon([fr(q) for q in dec(d['bld'][HOST_BLD]['p'])]); patio = box(2.0, -5.5, 27.0, 0.0)   # the patio to u 27 (2026-11-16)
cands = [('palm', dfr(10.1, s)) for s in range(-6, 25, 6)]   # (2026-12-08, the owner) no shade trees by the pylon any more (layout.ts TREES)
trees, dropped = [], []
for kind, q in cands:
    p = Point(q); why = []
    if p.distance(roads) < 1.0: why.append(f'{p.distance(roads):.1f} m from a road or aisle edge')
    if min(p.distance(x) for x in poles) < 1.5: why.append('by a power pole')
    if p.distance(host) < 1.0 or p.distance(patio) < 1.0: why.append('by the building or patio')
    if not REGION.contains(p): why.append('outside the near set')
    (dropped if why else trees).append((kind, q, why))
k = Counter(t[0] for t in trees)
print(f"\nStreet trees: {len(trees)} ({', '.join(f'{v} {n}s' for n, v in sorted(k.items()))}), all in the near set; "
      f"dropped {len(dropped)}: " + '; '.join(f"{n} at ({q[0]:.1f}, {q[1]:.1f}): {', '.join(w)}" for n, q, w in dropped))
print('  at ' + ', '.join(f'{n} ({q[0]:.1f}, {q[1]:.1f})' for n, q, w in trees))
TREE = {'palm': (222 + 108, 382 + 108), 'shade tree': (400 + 28, 1600 + 28)}   # crown + trunk: Low, HD and Ultra
print('  triangles: Low {:,}, HD and Ultra {:,}, in up to 4 instanced meshes'.format(
    sum(TREE[n][0] for n, q, w in trees), sum(TREE[n][1] for n, q, w in trees)))

if JSON_OUT:                          # the sets, the trees and the pier counts as data, for S1's checks on the built page
    sets = {}
    for (ly, i), w in which.items(): sets.setdefault(ly, {'near': [], 'far': []})['near' if w == 'near' else 'far'].append(i)
    json.dump({'sets': sets, 'trees': [{'kind': n, 'frame': q} for n, q, w in trees],
               'piers': {'placed': sum(piers.values()), 'near': piers['near'], 'leftOut': sum(left_out.values()), 'leftOutNear': left_out['near']},
               'tight': tight, 'tunnelled': tunnelled, 'streams': streams}, open(JSON_OUT, 'w'))
    print('wrote', JSON_OUT)
