# The max-graphics pass 2: a quick side-by-side of two frames for the eye while tuning (not a pair sheet: pairs.py makes
# those), optionally a crop of both, enlarged.
#   python3 cmp.py <a.png> <b.png> <out.jpg> [x0,y0,x1,y1] [zoom]
import sys
from PIL import Image
a, b, out = sys.argv[1:4]
A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
if len(sys.argv) > 4:
    c = tuple(int(v) for v in sys.argv[4].split(',')); z = float(sys.argv[5]) if len(sys.argv) > 5 else 2
    A, B = [i.crop(c).resize((int((c[2] - c[0]) * z), int((c[3] - c[1]) * z)), Image.LANCZOS) for i in (A, B)]
o = Image.new('RGB', (A.width + B.width + 10, max(A.height, B.height)), (14, 14, 18))
o.paste(A, (0, 0)); o.paste(B, (A.width + 10, 0))
if o.width > 1900: o = o.resize((1900, int(o.height * 1900 / o.width)), Image.LANCZOS)
o.save(out, quality=86)
