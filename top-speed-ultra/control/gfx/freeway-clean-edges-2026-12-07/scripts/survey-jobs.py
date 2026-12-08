# The clean-edges pass: the frame survey's job list over the whole network (from probe.mjs's inventory): a chase frame
# every `step` m of every carriageway, a seat frame every third of those, a high oblique where a carriageway ends in
# another road (the interchanges) and a chase frame down the middle of every `nth` ramp.
#   python3 survey-jobs.py <inv.json> <jobs.json> [step=3000] [nth=30]
import json, sys
inv = json.load(open(sys.argv[1]))
step = int(sys.argv[3]) if len(sys.argv) > 3 else 3000
nth = int(sys.argv[4]) if len(sys.argv) > 4 else 30
jobs = []
for m in inv['mains']:
    n = m['label'].replace(' ', '').lower()
    k = 0
    s = 400
    while s < m['end'] - 200:
        jobs.append({'name': '%s-%05d-chase' % (n, s), 'id': m['id'], 's': s, 'lane': m['lanes'] - 1})
        if k % 3 == 1: jobs.append({'name': '%s-%05d-seat' % (n, s), 'id': m['id'], 's': s, 'lane': 0, 'cam': 'cockpit'})
        s += step; k += 1
    if m['next'] is not None:
        jobs.append({'name': '%s-end-ob' % n, 'id': m['id'], 's': m['end'] - 350, 'lane': 1, 'cam': 'ob', 'ob': [80, 60, 40, 200]})
for i, r in enumerate(inv['ramps']):
    if i % nth == 0 and r['end'] > 160:
        jobs.append({'name': 'ramp%04d-chase' % r['id'], 'id': r['id'], 's': r['end'] * 0.5, 'lane': 0})
json.dump(jobs, open(sys.argv[2], 'w'))
print(len(jobs))
