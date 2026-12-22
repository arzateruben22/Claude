"""venv/bin/python movie.py <part> <parts> : develops the day, a frame every five minutes from 8:00 to 19:00, into frames/NNN.png.
With 'lamps' as the first word: what each barber's lamp adds, on black, into lamps/N.png"""
import sys
from compose import *
F = Film(1920); part = sys.argv[1]
if part == 'lamps':
    # the lamp of one chair, turned up, over the evening room: on black, for a screen blend
    for i in range(4):
        x, d = F.at(18.5, 1.0, 2.2); base = F.get('static-g%d' % i)
        develop(np.maximum(base, 0) * d['globes'] * 1.6, d['ev'] + .25, 'lamps/%d.png' % i); print('LAMP', i, flush=True)
    sys.exit()
part, parts = int(part), int(sys.argv[2])
for n in range(part, 133, parts):
    p = 'frames/%03d.png' % n
    if os.path.exists(p): continue
    x, d = F.at(8 + n / 12, 1.0, 2.2); develop(x, d['ev'] + .25, 'frames/part%03d.png' % n); os.rename('frames/part%03d.png' % n, p)
print('PARTDONE', part, flush=True)
