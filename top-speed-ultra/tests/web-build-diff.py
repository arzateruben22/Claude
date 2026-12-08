"""Compare two single-file builds' JavaScript, ignoring the content-hash part of chunk file names (Vite names each
chunk after a hash that also covers the CSS it ships with) and the order the chunks are written in (they are written in
the order of their file names). Prints whether the entry and every chunk body are the same."""
import re, sys
def chunks(f):
    t = open(f).read()
    s = re.findall(r'<script[^>]*>(.*?)</script>', t, re.S)
    n = lambda x: re.sub(r'-[A-Za-z0-9_-]{8}\.(js|css)', r'-X.\1', x)
    entry = n(s[1])
    defs = sorted(n(d) for d in re.split(r'\n(?=globalThis\.__tsuChunks\.def\()', s[2]))
    return n(s[0]), entry, defs
a, b = chunks(sys.argv[1]), chunks(sys.argv[2])
print('registry', a[0] == b[0]); print('entry', a[1] == b[1]); print('chunks', len(a[2]), len(b[2]), a[2] == b[2])
