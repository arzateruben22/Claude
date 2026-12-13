"""The sports bar's interior and patio layout against building 61 (PROJECT_OC_SPORTS_BAR.md, "Inside").

    python3 tools/anaheim/sportsbar_zones.py           # from the game folder (top-speed-ultra/)

1. Overlaps, the way S1's checks will test them: every zone lies inside the walls' inner faces (the footprint shrunk
   0.25 m, cut at the party wall's face, u 29.8 since the owner's "shorten the building", 2026-12-08), or inside the patio's fence; no two zones overlap; no two slots
   overlap, nor a slot and a zone that isn't its own. Seats are circles of radius 0.45 m; standing, staff and player
   spots radius 0.3 m (Lot 57's RADIUS as measured). Seats that one piece of furniture spaces are exempt from each other:
   the booth run's seats, one high-top's four stools, one patio table's four chairs. Touching is allowed; overlapping
   by more than 1 mm isn't.
2. Walking, on a model of Lot 57's walk grid as measured (L12: world-aligned 0.5 m cells, so 24.5 degrees off the
   frame; a cell is in the region when its centre is; a cell is free when it and its four neighbours are in the region
   and its centre is 0.32 m (RADIUS + 0.02) from every wall and collider; 8-connected with no corner cutting), at 25
   grid offsets. The region is painted as S1 paints it: over the walls and the patio fence, to 0.5 m past their inner
   faces (they're colliders, so the four-neighbour rule never binds beside them), less the bartenders' lane and the
   staff flap. From just inside the front door, every seat's and spot's stand point has a reachable free cell within
   0.6 m and the staff hand-off point H is reached. A second fill puts the lane and the flap back in the region, so
   only the colliders close them: no reached cell lies in either. The colliders are our furniture sizes, listed below.
3. The bartenders' lane path (staff only, off the walk grid): the 0.3 m body along it clears every collider.
(2026-12-08, the bar across the west end and the building 6 m shorter: the inside, the patio, the doors and the walk
start follow the game's layout.ts again; it is still the one to trust.)
The standing floor's 20 spots and the pool and darts watchers aren't modelled. The layout below is copied from the
plan by hand: change both together.
"""
import itertools, json, math, os, sys
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
SLICE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../src/data/anaheim/sportsbar-slice.json')
d = json.load(open(SLICE))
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
O, A, B = frame_from_ring(d)
x = z = 0; ring = []
for i in range(0, len(d['bld'][61]['p']), 2):
    x += d['bld'][61]['p'][i]; z += d['bld'][61]['p'][i + 1]
    g = (x / 10 - O[0], z / 10 - O[1]); ring.append((g[0] * A[0] + g[1] * A[1], g[0] * B[0] + g[1] * B[1]))
HOST = Polygon(ring)
INNER = HOST.buffer(-0.25, join_style=2).intersection(box(-5, -5, 29.8, 30))
# (2026-12-08) the patio u 2.05 to 19.48 (layout.ts PATIO); (2026-12-09, the mirror) u 12.52 to 29.9
PATIO = box(12.52, -5.45, 29.9, 1.0).difference(HOST)          # inside the fence, outside the building
SEAT, STAND = 0.45, 0.3
def front_u(v, d_in):                 # a point d_in metres in from the front wall's inner face, at frame v
    v0 = v + 0.362 * d_in; return 0.388 * v0 + 0.27 + 0.932 * d_in

ZONES = {                             # name: (u0, u1, v0, v1), layout.ts ZONES
    'darts': (8.75, 13.4, 11.5, 15.8), 'pool': (8.9, 17.4, 4.3, 9.5), 'shuffleboard': (3.2, 9.9, 1.15, 1.75),
    'bar': (27.15, 29.8, 3.6, 15.9), 'pass': (27.15, 29.8, 2.6, 3.6), 'booths': (18.2, 26.85, 0.75, 2.35),   # (2026-12-09: the four booths one run)
    'standing floor': (21.5, 25.0, 4.2, 8.6), 'high-tops a': (13.6, 24.0, 13.3, 15.75), 'high-tops b': (14.4, 24.2, 10.0, 12.6),
    'high-tops c': (18.0, 20.6, 5.3, 7.9), 'water station': (24.95, 25.65, 15.55, 16.0), 'jukebox': (14.6, 15.4, 0.55, 1.25),
    'host stand': (11.95, 12.45, 3.2, 3.7),   # (2026-12-09, the mirror: the main door at u 10.0 to 11.8)
}
HT_IN = [(15.2, 14.2), (18.8, 14.2), (22.4, 14.2), (15.6, 11.4), (19.4, 11.2), (23.0, 11.2), (19.3, 6.6)]
def ht_zone(t): return 'high-tops a' if t < 3 else 'high-tops b' if t < 6 else 'high-tops c'
STOOLS_V = [round(15.3 - 1.05 * k, 2) for k in range(9)]
# (2026-12-08, layout.ts PATIO_TABLES, PT_CHAIRS, PT_R, HEATERS, PATIO_HIGHTOP, PATIO_PLANTERS) six tables round the walk
# from the gate to the main door
TABLES = [(19.8, -1.2), (22.8, -1.2), (25.8, -1.2), (18.3, -4.2), (21.6, -4.2), (24.9, -4.2)]   # (2026-12-09, the mirror)
CHAIRS = [(0.45, 0.45), (-0.45, 0.45), (-0.45, -0.45), (0.45, -0.45)]
PT_R = 0.85
HEATERS = [(29.35, -0.65), (12.95, -3.0), (13.1, -0.6)]
HT, HT_STOOLS = (28.0, -2.9), [(27.45, -2.9), (28.55, -2.9), (28.0, -2.35), (28.0, -3.45)]
PZONES = {'patio door': (16.2, 18.0, -1.5, 0.0), 'patio gate': (12.75, 14.55, -5.45, -4.2),
          **{f'heater {k + 1}': (u - 0.3, u + 0.3, v - 0.3, v + 0.3) for k, (u, v) in enumerate(HEATERS)},
          'planter 1': (29.1, 29.9, -5.4, -4.4), 'planter 2': (15.6, 16.2, -5.45, -4.95), 'planter 3': (26.6, 27.2, -5.45, -4.95),
          **{f'patio table {k + 1}': (u - 0.95, u + 0.95, v - 0.95, v + 0.95) for k, (u, v) in enumerate(TABLES)},
          'patio high-top': (26.8, 29.2, -4.0, -1.8)}
SLOTS = []                            # (name, owner zone or None, furniture group or None, u, v, radius, stand point)
for i, v in enumerate(STOOLS_V): SLOTS.append((f'bar stool {i + 1}', 'bar', None, 26.7, v, SEAT, (26.1, v)))
for i, v in enumerate((6.1, 5.45)): SLOTS.append((f'bar gap {i + 1}', 'bar', None, 26.8, v, STAND, (26.8, v)))
SLOTS.append(('server pick-up', 'bar', None, 26.8, 4.75, STAND, (26.8, 4.75)))
for v in (2.9, 3.95, 5.0, 6.05, 10.6, 11.65, 12.7, 13.75):
    SLOTS.append((f'rail stool v {v}', None, None, front_u(v, 0.6), v, SEAT, (front_u(v, 1.2), v)))
for t, (cu, cv) in enumerate(HT_IN):
    for du, dv in ((0.7, 0), (-0.7, 0), (0, 0.7), (0, -0.7)):
        SLOTS.append((f'high-top {t + 1}', ht_zone(t), f'ht{t}', cu + du, cv + dv, SEAT, (cu + 1.3 * du / 0.7, cv + 1.3 * dv / 0.7)))
BOOTH_US = [18.2, 22.55, 24.7, 20.35]  # (2026-12-09, the mirror: the 4th in the old door's gap) (2026-12-08, the storefront) layout.ts BOOTH_US: round the main door's way in, the 4th where the old door was
for b, u0 in enumerate(BOOTH_US):     # a bench each side of the table, 2 seats a bench
    bz = 'booths'
    for side, su in (('east', u0 + 0.35), ('west', u0 + 1.8)):
        for sv in (1.15, 1.95): SLOTS.append((f'booth {b + 1} {side}', bz, 'booth run', su + (0.16 if side == 'east' else -0.16), sv, SEAT, (su, 2.85)))
SLOTS += [('shuffleboard thrower', 'shuffleboard', None, 2.7, 1.45, STAND, (2.7, 1.45)),
          ('shuffleboard side 1', 'shuffleboard', None, 5.0, 2.1, STAND, (5.0, 2.1)),
          ('shuffleboard side 2', 'shuffleboard', None, 7.0, 2.1, STAND, (7.0, 2.1)),
          ('water', 'water station', None, 25.3, 15.25, STAND, (25.3, 15.25)),
          ('pass server 1', 'pass', None, 28.45, 2.65, STAND, (28.45, 2.65)),
          ('pass server 2', 'pass', None, 29.25, 2.65, STAND, (29.25, 2.65)), ('host', 'host stand', None, 12.95, 3.45, STAND, (12.95, 3.45))]
PSLOTS = []
for k, (u, v) in enumerate(TABLES):   # four chairs facing the table; you stand beside your chair, 1.25 m out along u
    for du, dv in CHAIRS:
        PSLOTS.append((f'patio table {k + 1}', f'patio table {k + 1}', f'pt{k}', u + du, v + dv, SEAT, (u + math.copysign(1.25, du), v + dv)))
for k, (su, sv) in enumerate(HT_STOOLS):   # the patio's high-top's four stools; you stand 0.55 m further out
    fu, fv = HT[0] - su, HT[1] - sv; l = math.hypot(fu, fv)
    PSLOTS.append((f'patio high-top {k + 1}', 'patio high-top', 'pht', su, sv, SEAT, (su - fu / l * 0.55, sv - fv / l * 0.55)))

bad = 0
def fail(msg):
    global bad; bad += 1; print('  FAIL', msg)
def check(zones, slots, room, label):
    print(f'{label}: zones inside, then overlaps')
    for n, (u0, u1, v0, v1) in zones.items():
        out = box(u0, v0, u1, v1).difference(room).area
        if out > 1e-4: fail(f'{n}: {out:.3f} m2 outside')
    for (a, ra), (b, rb) in itertools.combinations(zones.items(), 2):
        ov = box(ra[0], ra[2], ra[1], ra[3]).intersection(box(rb[0], rb[2], rb[1], rb[3])).area
        if ov > 1e-4: fail(f'{a} and {b}: {ov:.3f} m2')
    for n, own, grp, u, v, r, _ in slots:
        c = Point(u, v).buffer(r, quad_segs=32)
        if c.difference(room).area > 1e-4: fail(f'{n} at ({u:.2f}, {v:.2f}) leaves the room')
        for zn, (u0, u1, v0, v1) in zones.items():
            if zn != own and c.intersection(box(u0, v0, u1, v1)).area > 1e-4: fail(f'{n} at ({u:.2f}, {v:.2f}) is in {zn}')
    for (n1, o1, g1, u1, v1, r1, _), (n2, o2, g2, u2, v2, r2, _) in itertools.combinations(slots, 2):
        if g1 and g1 == g2: continue
        if math.hypot(u1 - u2, v1 - v2) < r1 + r2 - 1e-3: fail(f'{n1} and {n2}: {math.hypot(u1 - u2, v1 - v2):.3f} m apart')
check(ZONES, SLOTS, INNER, 'Inside')
check(PZONES, PSLOTS, PATIO, 'Patio')

# ------------------------------------------------------------------ the colliders (our furniture sizes)
def bx(u0, u1, v0, v1): return box(u0, v0, u1, v1)
def ci(u, v, r): return Point(u, v).buffer(r, quad_segs=16)
COUNTER = [bx(27.15, 27.9, 4.5, 15.9), bx(29.05, 29.65, 3.7, 15.9)]   # the top, the back bar (2026-12-08, along v)
GATE = bx(27.1, 27.2, 3.7, 4.5)                                # the staff flap's swing gate: blocks guests and the player
SOLID = COUNTER + [GATE, bx(27.15, 29.8, 3.6, 3.7), bx(28.05, 29.55, 3.35, 3.6), bx(25.0, 25.6, 15.6, 16.0),
         bx(8.75, 13.4, 15.75, 16.3), bx(3.2, 9.9, 1.15, 1.75), *[bx(u0, u0 + 2.15, 0.75, 2.35) for u0 in BOOTH_US], bx(11.95, 12.45, 3.2, 3.7),
         bx(14.65, 15.35, 0.7, 1.2), bx(10.375, 11.625, 5.78, 8.02), bx(14.675, 15.925, 5.78, 8.02)]
SOLID += [ci(26.7, v, 0.2) for v in STOOLS_V]
for cu, cv in HT_IN:
    SOLID += [ci(cu, cv, 0.35)] + [ci(cu + du, cv + dv, 0.2) for du, dv in ((0.7, 0), (-0.7, 0), (0, 0.7), (0, -0.7))]
for v in (2.9, 3.95, 5.0, 6.05, 10.6, 11.65, 12.7, 13.75): SOLID.append(ci(front_u(v, 0.6), v, 0.2))
for v0, v1 in ((2.5, 6.3), (10.0, 15.0)):                      # the window rails' shelves, 0.3 m deep on the glazing
    SOLID.append(Polygon([(front_u(v0, 0), v0), (front_u(v1, 0), v1), (front_u(v1, 0.3), v1), (front_u(v0, 0.3), v0)]))
SOLID += [ci(u, v, PT_R) for u, v in TABLES] + [ci(u, v, 0.36) for u, v in HEATERS]   # a table and its chairs; the heaters
SOLID += [ci(*HT, 0.4)] + [ci(u, v, 0.2) for u, v in HT_STOOLS]   # the patio's high-top and its stools
SOLID += [box(*(lambda r: (r[0], r[2], r[1], r[3]))(PZONES[p])) for p in PZONES if p.startswith('planter')]
WALK = unary_union([INNER, PATIO, bx(16.15, 18.05, -0.2, 0.8), bx(9.95, 11.85, -0.2, 0.8)])   # the room, the patio, the patio and main doors' openings
EDGE, SOLIDS = WALK.boundary, unary_union(SOLID)
LANE = bx(27.9, 29.05, 3.7, 15.9).union(bx(27.2, 27.9, 3.7, 4.5))
H, START = (24.75, 4.1), (10.9, 1.2)

# ------------------------------------------------------------------ the bartenders' lane path (staff only)
TRACK = LineString([(28.475, 15.3), (28.475, 4.1), (27.15, 4.1), H])
body = TRACK.buffer(0.3, quad_segs=16)
hit = [round(body.intersection(s).area, 4) for s in SOLID if s is not GATE and body.intersection(s).area > 1e-4]
print(f"Lane path: {TRACK.length:.1f} m; the 0.3 m body {'clears every collider' if not hit else f'hits {hit}'} "
      f"(least clearance {min(TRACK.distance(s) for s in SOLID if s is not GATE) - 0.3:.2f} m)")
if hit: fail('lane path')
hc = min(EDGE.distance(Point(H)), SOLIDS.distance(Point(H)))
print(f"Hand-off H {H}: {hc:.2f} m clear (0.68 m puts a free cell centre within 0.35 m of it at any grid offset)")
if hc < 0.674: fail('H too tight')

# ------------------------------------------------------------------ the walk grid, at 25 offsets
def world(u, v): return (O[0] + u * A[0] + v * B[0], O[1] + u * A[1] + v * B[1])
def frame(x, z): return ((x - O[0]) * A[0] + (z - O[1]) * A[1], (x - O[0]) * B[0] + (z - O[1]) * B[1])
bu0, bv0, bu1, bv1 = WALK.bounds
xs, zs = zip(*(world(u, v) for u, v in ((bu0, bv0), (bu0, bv1), (bu1, bv0), (bu1, bv1))))
TARGETS = [(n, sp) for n, own, grp, u, v, r, sp in SLOTS + PSLOTS]
PAINT = WALK.buffer(0.5, join_style=2)  # the region over the walls and the fence, 0.5 m past their inner faces (S1)
REGION = PAINT.difference(LANE)        # less the lane and the flap
FOUR = ((1, 0), (-1, 0), (0, 1), (0, -1))
worst, fails = {}, set()
for ox, oz in itertools.product([k * 0.1 for k in range(5)], repeat=2):
    x0, z0 = min(xs) - 1 + ox, min(zs) - 1 + oz
    nx, nz = int((max(xs) - x0) / 0.5) + 2, int((max(zs) - z0) / 0.5) + 2
    def centre(i, j): return frame(x0 + (i + 0.5) * 0.5, z0 + (j + 0.5) * 0.5)
    inpaint = {(i, j) for i in range(nx) for j in range(nz) if PAINT.contains(Point(centre(i, j)))}
    inreg = {c for c in inpaint if REGION.contains(Point(centre(*c)))}
    clear = {c for c in inpaint if WALK.contains(Point(centre(*c))) and EDGE.distance(Point(centre(*c))) >= 0.32
             and SOLIDS.distance(Point(centre(*c))) >= 0.32}       # only the room's cells: the walls and fence are colliders
    def cell(u, v): x, z = world(u, v); return (int((x - x0) // 0.5), int((z - z0) // 0.5))
    for region in (inreg, inpaint):    # as built; then with the lane and flap in the region, closed by colliders only
        free = {(i, j) for (i, j) in clear if (i, j) in region and all((i + a, j + b) in region for a, b in FOUR)}
        seen, todo = set(), [min(free, key=lambda c: math.dist(c, cell(*START)))]
        seen.add(todo[0])
        while todo:
            i, j = todo.pop()
            for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                q = (i + di, j + dj)
                if q in free and q not in seen and (not (di and dj) or ((i + di, j) in free and (i, j + dj) in free)):
                    seen.add(q); todo.append(q)
        centres = [centre(i, j) for i, j in seen]
        if region is inreg:
            for n, sp in TARGETS + [('H', H)]:
                dmin = min(math.dist(c, sp) for c in centres)
                worst[n] = max(worst.get(n, 0), dmin)
                if dmin > 0.6: fails.add(n)
        elif any(LANE.contains(Point(c)) for c in centres): fails.add('the lane is reachable')
for n in sorted(fails): fail(f'walk grid: {n} (worst {worst.get(n, 0):.2f} m from a reachable cell)')
print(f"Walk grid: {len(TARGETS)} stand points and H reached at all 25 offsets within "
      f"{max(worst.values()):.2f} m; the lane and the flap unreachable" if not fails else 'Walk grid: see failures')

seats = sum(1 for s in SLOTS if s[5] == SEAT); pseats = sum(1 for s in PSLOTS if s[5] == SEAT)
print(f'\nInner area {INNER.area:.1f} m2, the patio inside its fence {PATIO.area:.1f} m2; {len(ZONES)} + {len(PZONES)} zones, '
      f'{len(SLOTS)} + {len(PSLOTS)} slots ({seats} seats inside, {pseats} on the patio); first south rail stool '
      f'({front_u(2.9, 0.6):.2f}, 2.9), {math.hypot(front_u(2.9, 0.6) - 2.7, 2.9 - 1.45):.2f} m from the thrower; '
      f"{'all pass' if not bad else f'{bad} failures'}")
