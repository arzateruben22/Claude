# The clean-edges pass: the job list for every carriageway's start and map-edge end (from probe.mjs's inventory).
#   python3 ends-jobs.py <inv.json> <jobs.json>
import json, sys
inv = json.load(open(sys.argv[1]))
jobs = []
for m in inv['mains']:
    n = m['label'].replace(' ', '').lower()
    if m['span']:
        jobs.append({'name': n + '-end-ob', 'id': m['id'], 's': m['end'] - 25, 'lane': 2, 'cam': 'ob', 'ob': [25, 7, 0, 30]})
        jobs.append({'name': n + '-end-chase', 'id': m['id'], 's': m['end'] - 90, 'lane': 2})
    jobs.append({'name': n + '-start-ob', 'id': m['id'], 's': 12, 'lane': 2, 'cam': 'ob', 'ob': [-45, 7, 0, -20]})
for r in [r for r in inv['ramps'] if r['span']][:3]:
    jobs.append({'name': 'ramp%d-end-chase' % r['id'], 'id': r['id'], 's': r['end'] - 40, 'lane': 0})
json.dump(jobs, open(sys.argv[2], 'w'))
print(len(jobs))
