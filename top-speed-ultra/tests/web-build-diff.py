"""Compare two single-file builds' JavaScript, ignoring the content-hash part of chunk file names (Vite names each
chunk after a hash that also covers the CSS it ships with) and the order the chunks are written in (they are written in
the order of their file names). Packed scripts (scripts/pack.mjs) are unpacked first. Prints whether the loader, the
entry and every chunk body are the same; exit code 1 if not."""
import base64, gzip, re, sys
def chunks(f):
    t = open(f, encoding='utf-8').read()
    n = lambda x: re.sub(r'-[A-Za-z0-9_-]{8}\.(js|css)', r'-X.\1', x)
    packed = [gzip.decompress(base64.b64decode(b)).decode('utf-8') for b in re.findall(r'<script type="text/plain" data-pack="[^"]+">([A-Za-z0-9+/=]*)</script>', t)]
    is_def = lambda x: re.match(r'\s*(?:"use strict";)?globalThis\.__tsuChunks\.def\(', x)
    modules = re.findall(r'<script type="module">(.*?)</script>', t, re.S)
    entry = [x for x in packed + modules if not is_def(x)]
    if len(entry) != 1: sys.exit(f'{f}: {len(entry)} entry scripts found, expected 1')
    defs = [x for x in packed if is_def(x)]
    for m in modules:
        if is_def(m): defs += re.split(r'\n(?=globalThis\.__tsuChunks\.def\()', m)
    return [n(x) for x in re.findall(r'<script>(.*?)</script>', t, re.S)], n(entry[0]), sorted(n(d) for d in defs)
a, b = chunks(sys.argv[1]), chunks(sys.argv[2])
print('registry', a[0] == b[0]); print('entry', a[1] == b[1]); print('chunks', len(a[2]), len(b[2]), a[2] == b[2])
sys.exit(a != b)
