# Freeway pass 3: every frame's counts from the shooting logs, in the order shot (streaming depends on it).
#   python3 stats.py <dir of the shoot logs> <out.json>
import json, re, glob, os, sys

D, OUT = sys.argv[1], sys.argv[2]
out = []
logs = [os.path.join(D, 'shoot-b0-night.log')] + sorted(glob.glob(os.path.join(D, 'chain*.log')))
for lf in logs:
    sess = order = 0
    for line in open(lf):
        line = line.strip()
        if re.match(r'^(b\d) (\S+) booted', line): sess += 1; order = 0; continue
        m = re.match(r'^(b\d) (\S+) (\{.*\}) (\d+) s$', line)
        if not m: continue
        order += 1
        d = json.loads(m.group(3))
        out.append({'build': m.group(1), 'frame': m.group(2), 'log': os.path.basename(lf), 'session': sess, 'order_in_session': order,
                    'calls': d['calls'], 'tris': d['tris'], 'lamps': d['lamps'], 'road': d['road'], 's': d['s'],
                    'weather': d.get('weather'), 'time': d.get('time'), 'streamed': d.get('st')})
note = ('every frame shot this pass: calls/tris are every pass of the main view (Game.draw perfCalls/perfTris); '
        'order_in_session matters (what has streamed in). b4 ultra-signs-night appears twice: the fourth frame of a session '
        '(chain2) and alone (chain9); b0 night-traffic and the other b0 night frames are in shoot-b0-night.log.')
json.dump({'note': note, 'frames': out}, open(OUT, 'w'), indent=1)
print(len(out), 'frames')
