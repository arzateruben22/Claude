# Freeway pass 4, item 3's reach test as pairs: b3's frames with the AO pass drawing everything ("b3-aoall") and with
# the reach 200 m / traffic 60 m ("b3-ao200"), copied under those tags with their counts in frames/stats-aoexp.json,
# and the pair list pairs-item3.json (then pairs.py <dir>/frames <out> <dir>/pairs-item3.json)
#   python3 aopairs.py <dir holding frames/ with aoexp-b3.json>
import json, shutil, sys
F = sys.argv[1].rstrip('/') + '/'
rows = json.load(open(F + 'frames/aoexp-b3.json'))
out = []
for r in rows:
    key = r['file'][len('b3-' + r['item'] + '-ao'):-len('.png')]
    if key not in ('all', '200'): continue
    tag = 'b3-ao' + key
    shutil.copyfile(F + 'frames/' + r['file'], F + 'frames/' + tag + '-' + r['item'] + '.png')
    out.append({'tag': tag, 'item': r['item'], 'calls': r['calls'], 'tris': r['tris'], 'aoCalls': r['aoCalls'], 'aoTris': r['aoTris']})
json.dump(out, open(F + 'frames/stats-aoexp.json', 'w'), indent=1)
spec = [{'change': '3-ao-reach', 'frame': f, 'before': 'b3-aoall', 'after': 'b3-ao200', **({'crop': c, 'zoom': 2} if c else {})}
        for f, c in (('ultra-day', [0, 620, 600, 800]), ('ultra-day-sideways', None), ('ultra-traffic-day', None), ('ultra-night', None))]
json.dump(spec, open(F + 'pairs-item3.json', 'w'), indent=1)
print(len(out), 'rows')
