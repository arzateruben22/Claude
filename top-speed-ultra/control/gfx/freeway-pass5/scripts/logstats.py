# Freeway pass 5: every frame's counts from shoot.mjs's console logs, as stats-<name>.json beside the frames (pairs.py
# reads every stats*.json there). shoot.mjs writes stats.json only when it ends; several shoots running at once, or one
# stopped part way, leave the log as the record.
#   python3 logstats.py <frames dir> <shoot log> [<shoot log> ...]
import os, sys, json, re

FR = sys.argv[1]
for log in sys.argv[2:]:
    rows = []
    for line in open(log):
        m = re.match(r'^(\S+) (\S+) (\{.*\}) \d+ s$', line.strip())
        if not m: continue
        tag, item, st = m.group(1), m.group(2), json.loads(m.group(3))
        look = 'ultra' if item.startswith('ultra-') else 'std' if item.startswith('std-') else 'retro'
        car = item.split('@')[1] if '@' in item else 'rossini-gt'
        rows.append({'item': item, 'tag': tag, 'look': look, 'car': car, **st})
    name = 'stats-' + os.path.splitext(os.path.basename(log))[0] + '.json'
    json.dump(rows, open(os.path.join(FR, name), 'w'), indent=1)
    print(name, len(rows), 'frames')
