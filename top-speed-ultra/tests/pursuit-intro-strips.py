# Pursuit's intro: the frames tests/pursuit-intro-shoot.mjs wrote, laid out as one strip per shot.
#   python3 tests/pursuit-intro-strips.py <frames dir> <out dir> <tag> [<tag> ...]
# Writes <out>/<tag>-shot1.jpg (the frames before the cut) and <out>/<tag>-shot2.jpg (after it, and control).
import sys, os, glob
from PIL import Image, ImageDraw

src, out, tags = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(out, exist_ok=True)
CUT = 1.2
for tag in tags:
    frames = []
    for f in glob.glob(os.path.join(src, tag + '-*.jpg')):
        name = os.path.basename(f)[len(tag) + 1:-4]
        if name == 'control':
            frames.append((99.0, 'control', f))
        else:
            try: frames.append((float(name), name + ' s', f))
            except ValueError: pass
    frames.sort()
    groups = {'shot1': [x for x in frames if x[0] < CUT], 'shot2': [x for x in frames if x[0] >= CUT]}
    if tag.endswith('-still'): groups = {'still': frames}
    for shot, fs in groups.items():
        if not fs: continue
        ims = [Image.open(f).convert('RGB') for _, _, f in fs]
        portrait = ims[0].height > ims[0].width
        th = 420 if portrait else 200
        ims = [im.resize((round(im.width * th / im.height), th), Image.LANCZOS) for im in ims]
        pad = 4
        W = sum(im.width for im in ims) + pad * (len(ims) + 1)
        sheet = Image.new('RGB', (W, th + 18 + pad), (10, 12, 18))
        d = ImageDraw.Draw(sheet)
        x = pad
        for im, (_, label, _f) in zip(ims, fs):
            sheet.paste(im, (x, 18))
            d.text((x + 2, 3), label, fill=(230, 230, 230))
            x += im.width + pad
        p = os.path.join(out, f'{tag}-{shot}.jpg')
        sheet.save(p, quality=80)
        print(p, sheet.size, os.path.getsize(p) // 1024, 'KB')
