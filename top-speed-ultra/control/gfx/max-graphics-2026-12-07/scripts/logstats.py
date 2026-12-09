# The max-graphics pass: the frames' counts from the shooting logs (<frames dir>/<tag>.log, lines "<tag> <item> <calls>
# <triangles> <n> s"), merged into stats-<tag>.json for pairs.py (two sessions of one build once wrote over each other).
#   python3 logstats.py <frames dir>
import sys, os, json, glob, re
d = sys.argv[1]
for f in glob.glob(os.path.join(d, '*.log')):
    tag = os.path.basename(f)[:-4]; sf = os.path.join(d, f'stats-{tag}.json')
    rows = json.load(open(sf)) if os.path.exists(sf) else []
    have = {r['item'] for r in rows}
    for line in open(f, errors='replace'):
        m = re.match(rf'^{re.escape(tag)} (\S+) (\d+) (\d+) \d+ s', line)
        if m and m.group(1) not in have: rows.append({'item': m.group(1), 'tag': tag, 'calls': int(m.group(2)), 'tris': int(m.group(3))}); have.add(m.group(1))
    if rows: json.dump(rows, open(sf, 'w'), indent=1)
