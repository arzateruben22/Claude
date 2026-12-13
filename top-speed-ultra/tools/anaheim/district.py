# Driving districts for Free Drive (owner, 2026-12-13). Two steps, around the slice pipeline:
#   python3 district.py point resort     -> data/resort-venue.json (the fixed district centre; run before fetch_slice.py)
#   python3 district.py clean resort     -> rewrites src/data/anaheim/resort-slice.json after build_slice.py:
#        removes every building whose centroid is inside theme-park land use (no recognisable attraction shapes),
#        and records the removed count and the park outlines (kept as land use, for a generic wall) in 'district'.
import sys, json
import shapely
from shapely.geometry import Polygon, Point
from ana import VENUES, DATA, OUT, proj, jdump, jload
step, key = sys.argv[1], sys.argv[2]
V = VENUES[key]
if step == 'point':
    lon, lat = V['district']; x, z = proj(lon, lat)
    jdump({'lon': lon, 'lat': lat, 'x': round(x, 1), 'z': round(z, 1), 'how': 'district centre (fixed), no venue'},
          f"{DATA}/{V['venue_json']}", indent=1)
    print(key, round(x, 1), round(z, 1)); sys.exit()
fn = f"{OUT}/{V['prefix']}slice.json"
d = jload(fn)
def ud(a):
    out, x, z = [], 0, 0
    for i in range(0, len(a), 2): x += a[i]; z += a[i + 1]; out.append((x / 10, z / 10))
    return out
lu_names = d['dict'].get('lu', [])
parks = []
for e in d.get('landuse', []):
    if 'p' in e and 'theme_park' in str(lu_names[e['c']]):
        g = Polygon(ud(e['p'])).buffer(0)
        if g.area > 20000: parks.append(g)
park = shapely.unary_union(parks) if parks else None
keep, removed, remap = [], 0, {}
for i, b in enumerate(d['bld']):
    if park is not None and park.contains(Polygon(ud(b['p'])).buffer(0).centroid): removed += 1; continue
    remap[i] = len(keep); keep.append(b)
d['bld'] = keep
# building parts follow their building; the venue block's building index is meaningless for a district
d['bpart'] = [dict(bp, b=remap[bp['b']]) for bp in d.get('bpart', []) if bp.get('b') in remap]
d['venue']['bld'] = None
# inside the parks: keep only public streets; drop walkways, ride tracks, water features and fixtures (their shapes
# would trace the attractions)
from ana import STREET_CLASSES
inside = lambda g: park is not None and park.contains(g.representative_point())
from shapely.geometry import LineString
def geom(e):
    pts = ud(e['p'] if 'p' in e else e['l'])
    return Polygon(pts).buffer(0) if 'p' in e and len(pts) > 2 else (LineString(pts) if len(pts) > 1 else Point(pts[0]))
segc = d['dict']['seg']
n0 = len(d['seg'])
PUBLIC = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}  # inside a park only real through roads stay
d['seg'] = [e for e in d['seg'] if segc[e['c']] in PUBLIC or not inside(geom(e))]
cut = {'seg': n0 - len(d['seg'])}
for k in ('water', 'infra'):
    n0 = len(d[k]); d[k] = [e for e in d[k] if not inside(geom(e))]; cut[k] = n0 - len(d[k])
ip, keep_pts = d['infra_pts'], []
for i in range(0, len(ip), 3):
    if not inside(Point(ip[i + 1] / 10, ip[i + 2] / 10)): keep_pts += ip[i:i + 3]
cut['infra_pts'] = (len(ip) - len(keep_pts)) // 3; d['infra_pts'] = keep_pts
d['district'] = {'theme_park_buildings_removed': removed, 'theme_park_other_removed': cut, 'theme_park_area_m2': round(park.area) if park else 0,
                 'note': 'Theme-park interiors are left empty on purpose: show a generic walled resort area (our own design).'}
with open(fn, 'w') as f: json.dump(d, f, separators=(',', ':'))
print(key, 'buildings kept', len(keep), 'removed in theme parks', removed, cut, 'park m2', d['district']['theme_park_area_m2'])
