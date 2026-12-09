# The clean-edges pass: the carriageways' starts, before (left of each pair) and after, on one sheet.
#   python3 starts-sheet.py <frames dir> <out.jpg> <before tag> <after tag> <name> ...
import os, subprocess, sys
d, out, A, B = sys.argv[1:5]
files = []
for n in sys.argv[5:]:
    files += [os.path.join(d, '%s-%s-start.jpg' % (A, n)), os.path.join(d, '%s-%s-start.jpg' % (B, n))]
here = os.path.dirname(os.path.abspath(__file__))
subprocess.run([sys.executable, os.path.join(here, '..', '..', 'max-graphics-2026-12-07', 'scripts', 'sheet.py'), out, '0.6', '4', ''] + files, check=True)
