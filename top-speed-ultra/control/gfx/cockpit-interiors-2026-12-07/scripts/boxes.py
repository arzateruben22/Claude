import sys, json, os
from PIL import Image, ImageStat
B = {'dashTop': (300, 762, 480, 778), 'rimLow': (360, 1285, 420, 1305), 'insideRim': (250, 1180, 330, 1240), 'underWheel': (300, 1380, 480, 1440), 'hub': (300, 1100, 340, 1130), 'sleeve': (40, 1040, 80, 1080), 'road': (300, 620, 480, 660)}
for f in sys.argv[1:]:
    if f.endswith('.json'):
        d = json.load(open(f))
        print(os.path.basename(f), ' '.join(f"{k.split('-seat')[0]}{'-L' if 'left' in k else ''}:{v['calls']}/{v['tris']}" for k, v in d.items() if 'seat' in k))
        continue
    im = Image.open(f).convert('L')
    print(os.path.basename(f)[:44].ljust(44), ' '.join(f"{k}={ImageStat.Stat(im.crop(b)).mean[0]:.0f}" for k, b in B.items()))
