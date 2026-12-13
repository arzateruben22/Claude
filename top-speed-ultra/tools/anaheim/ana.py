# Shared constants for the Anaheim pipeline. The projection is the game's own (tools/oc-network/common.py),
# so every coordinate here lines up with src/data/oc-network.json.
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
import importlib.util
_OCN = os.path.join(HERE, '..', 'oc-network')
def _load(name):
    spec = importlib.util.spec_from_file_location('ocn_' + name, os.path.join(_OCN, name + '.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
_c = _load('common')
proj, unproj, LAT0, LON0, KX, KZ = _c.proj, _c.unproj, _c.LAT0, _c.LON0, _c.KX, _c.KZ  # game projection: x east, z south, m
_r = _load('rangefile')
RangeFile, S = _r.RangeFile, _r.S  # HTTP range reads
DATA = os.path.join(HERE, 'data')
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(HERE, '..', '..', 'src', 'data', 'anaheim')
# Overture keeps only its last two releases online; set OVERTURE_RELEASE for a newer one (the districts use 2026-11-18.0).
RELEASE = os.environ.get('OVERTURE_RELEASE', '2026-09-23.1')
B = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com'
def prefix(theme, typ): return f'release/{RELEASE}/theme={theme}/type={typ}/'
# Search box for the whole city of Anaheim (lon0, lon1, lat0, lat1), a little larger than the city limits.
CITY_BB = (-118.03, -117.65, 33.77, 33.91)
# The slice is set by slice_bbox() once the venue is known (see venue.py); default centre is a placeholder.
def jload(p): return json.load(open(p))
def jdump(o, p, **kw):
    with open(p, 'w') as f: json.dump(o, f, **kw)

import concurrent.futures as _cf
def bbmask(b, bb):
    """row mask: the rows whose bbox struct column b intersects bb=(lon0,lon1,lat0,lat1)."""
    import pyarrow.compute as pc
    return pc.and_(pc.and_(pc.greater_equal(pc.struct_field(b, 'xmax'), bb[0]), pc.less_equal(pc.struct_field(b, 'xmin'), bb[1])),
                   pc.and_(pc.greater_equal(pc.struct_field(b, 'ymax'), bb[2]), pc.less_equal(pc.struct_field(b, 'ymin'), bb[3])))
def fetch(theme, typ, bb, columns, workers=8, rowfilter=None):
    """Read only the row groups (found by scan.py) whose bbox stats intersect bb=(lon0,lon1,lat0,lat1),
    then keep the rows whose own bbox intersects bb. Returns one pyarrow Table."""
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq
    hits = jload(f'{DATA}/hits-{theme}-{typ}.json')
    jobs = [(h['key'], h['size'], r[0]) for h in hits for r in h['rgs']
            if r[3][2] >= bb[0] and r[3][0] <= bb[1] and r[3][3] >= bb[2] and r[3][1] <= bb[3]]
    def rd(j):
        k, size, rg = j
        for attempt in range(3):
            try:
                t = pq.ParquetFile(RangeFile(f'{B}/{k}', size)).read_row_group(rg, columns=columns)
                break
            except Exception:
                if attempt == 2: raise
        t = t.filter(bbmask(t['bbox'], bb))
        return rowfilter(t) if rowfilter else t
    with _cf.ThreadPoolExecutor(workers) as ex:
        tabs = list(ex.map(rd, jobs))
    import pyarrow as pa
    return pa.concat_tables(tabs), len(jobs)

# Local extracts in data/ that earlier runs range-read from this same release with no row filter (each was checked to
# hold exactly the rows, in the same order, of a full range read of the Lot 57 box). fetch_local() uses one in place of
# a range read when it has every column asked for and provably covers the box: every row of an unfiltered bbox read
# intersects the read's box, so that box contains [min xmax, max xmin] x [min ymax, max ymin] over the extract's rows.
LOCAL = {('places', 'place'): 'places-area', ('transportation', 'segment'): 'segments-5km',
         ('transportation', 'connector'): 'city-connector', ('buildings', 'building'): 'city-building'}
def fetch_local(theme, typ, bb, need):
    """the rows of theme/type whose bbox intersects bb, from a local extract that has the columns `need` and covers
    bb, else range-read from the release (all columns). Returns (table, how)."""
    import pyarrow.parquet as pq, pyarrow.compute as pc
    name = LOCAL.get((theme, typ))
    fn = f'{DATA}/{name}.parquet' if name else None
    if fn and os.path.exists(fn):
        missing = sorted(set(need) - set(pq.read_schema(fn).names))
        if not missing:
            t = pq.read_table(fn); b = t['bbox']
            ext = lambda k, f: f(pc.struct_field(b, k)).as_py()
            if ext('xmax', pc.min) <= bb[0] and ext('xmin', pc.max) >= bb[1] and ext('ymax', pc.min) <= bb[2] and ext('ymin', pc.max) >= bb[3]:
                return t.filter(bbmask(b, bb)), f'local data/{name}.parquet'
            why = f'data/{name}.parquet does not cover the box'
        else: why = f'data/{name}.parquet lacks {", ".join(missing)}'
    else: why = 'no local extract'
    t, n = fetch(theme, typ, bb, None)
    return t, f'range read, {n} row groups ({why})'

# ---- venues. Each is a real spot found in Overture places (venue.py) where we build our OWN fictional place; the real
# business is only the lookup that finds the point, and its name is never written to src/. Pass the key as the first
# argument to venue.py, fetch_slice.py, build_slice.py, link.py, verify.py and render.py. No argument means Lot 57,
# whose files keep their original names, so its outputs come out byte-identical.
#   box: metres west, east, north, south of the point.  addr: the address words that mark the place records at the
#   spot (dropped from the places file).  prefix: on every file the venue writes (data/ and src/data/anaheim/).
#   site: write the venue's footprint and parking lot into the slice's venue block (build_slice.py).
#   route_city: link.py also routes over streets-city.json beyond the slice.  freeways: link.py's exits, by route.
VENUES = {
    # 3 km x 3 km round Lot 57, reaching Katella Ave and the arena to the north, the CA-57 and Douglass Rd to the east,
    # State College Blvd and the I-5 to the west and south-west.
    'lot57': {'box': (1500, 1500, 1800, 1200), 'addr': ('2210', 'orangewood'), 'prefix': '', 'venue_json': 'venue.json'},
    # 1.2 km x 1.2 km round our own sports bar's spot on S Claudina Way, between E Cerritos Ave and E Katella Ave, just
    # east of the I-5.
    'sportsbar': {'box': (600, 600, 600, 600), 'addr': ('1759', 'claudina'), 'prefix': 'sportsbar-',
                  'venue_json': 'sportsbar-venue.json', 'site': True, 'route_city': True, 'freeways': ('I-5',)},
    # Driving districts (owner, 2026-12-13: Free Drive on Anaheim's real streets). No venue: the point is a fixed
    # district centre (district.py writes it), addr matches nothing, so no place is dropped.
    # The resort district: Harbor Blvd, Katella Ave, Disney Way, Ball Rd, West St/Disneyland Dr to the I-5.
    'resort': {'box': (1500, 1500, 1300, 1700), 'addr': ('\x00', '\x00'), 'prefix': 'resort-',
               'venue_json': 'resort-venue.json', 'district': (-117.9135, 33.8075)},
    # Downtown Anaheim: Lincoln Ave and Anaheim Blvd, Harbor Blvd north of Ball Rd, Center Street.
    'downtown': {'box': (900, 900, 900, 900), 'addr': ('\x00', '\x00'), 'prefix': 'downtown-',
                 'venue_json': 'downtown-venue.json', 'district': (-117.912, 33.8355)},
}
def venue(argv=None):
    """the venue named by the first command-line argument (default lot57), with its file paths filled in."""
    argv = sys.argv if argv is None else argv
    key = argv[1] if len(argv) > 1 else 'lot57'
    if key not in VENUES: raise SystemExit(f'unknown venue {key!r}; one of {", ".join(VENUES)}')
    V = dict(VENUES[key], key=key); p = V['prefix']
    V.update(json=f'{DATA}/{V["venue_json"]}', raw=lambda typ: f'{DATA}/{p}slice-{typ}.parquet',
             counts=f'{DATA}/{p}slice-counts.json', verify=f'{DATA}/{p}verify.json',
             slice=os.path.join(OUT, f'{p}slice.json'), places=os.path.join(OUT, f'{p}slice-places.json'),
             link=os.path.join(OUT, f'{p}freeway-link.json'))
    return V
SLICE_W, SLICE_E, SLICE_N, SLICE_S = VENUES['lot57']['box']
def slice_box(V=None):
    V = V or venue(['', 'lot57'])
    v = jload(V['json']); w, e, n, s = V['box']
    return (round(v['x'] - w), round(v['z'] - n), round(v['x'] + e), round(v['z'] + s))
def box_lonlat(box, pad=0):
    lon0, lat1 = unproj(box[0] - pad, box[1] - pad); lon1, lat0 = unproj(box[2] + pad, box[3] + pad)
    return (lon0, lon1, lat0, lat1)

# ---- geometry helpers shared by the builders
import numpy as _np
def to_xz(geom):
    """shapely geometry in lon/lat -> the same geometry in game metres (x east, z south)."""
    import shapely
    def f(c):
        c = _np.asarray(c, dtype=float)
        return _np.column_stack(((c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ))
    return shapely.transform(geom, f)
def qpts(coords, ring=False):
    """quantise to decimetres and drop repeated points (and the closing point of a ring)."""
    out = []
    for x, z in coords:
        p = (int(round(x * 10)), int(round(z * 10)))
        if not out or out[-1] != p: out.append(p)
    if ring and len(out) > 1 and out[0] == out[-1]: out.pop()
    return out
def delta(pts):
    """[(x,z),...] dm -> flat [x0, z0, dx1, dz1, ...] (first point absolute game decimetres)."""
    flat, px, pz = [], 0, 0
    for x, z in pts:
        flat += [x - px, z - pz]; px, pz = x, z
    return flat
class Dict:
    def __init__(self): self.items, self.ix = [], {}
    def __call__(self, v):
        if v not in self.ix: self.ix[v] = len(self.items); self.items.append(v)
        return self.ix[v]

# ---- street names: public facts, but OSM sometimes names a way after the business or facility it serves
import re as _re
STREET_CLASSES = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'}
_FACILITY = _re.compile(r'\b(school|hotels?|hub|entrance|enterance|estates|mobil|center|centre|mall|hospital|church|'
                        r'brewing|brewery|stadium|arena|lot|parking|garage|gate|office|campus|resort|inn)\b', _re.I)
def street_name(names, subtype, cls):
    """the primary name of a street, or None (non-street classes, or a name that reads as a facility/business)."""
    nm = (names or {}).get('primary')
    if not nm or subtype != 'road' or cls not in STREET_CLASSES: return None
    if _FACILITY.search(nm): return None
    return nm
