# python3 control/gfx/anaheim-neon4/scripts/cost.py: the frames' cost, pass 2's final (START), pass 3's final and now
import json, os
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); N3 = os.path.join(HERE, '..', 'anaheim-neon3')
load = lambda p: json.load(open(p)) if os.path.exists(p) else {}
for name, now, p3, st in (('desktop 1280x720', 'final-stats.json', 'final-stats.json', 'start-stats.json'), ('phone 393x852 x3', 'final-phone-stats.json', 'final-phone-stats.json', 'start-phone-stats.json')):
    A, B, C = load(os.path.join(HERE, 'final', now)), load(os.path.join(N3, 'final', p3)), load(os.path.join(N3, 'start', st))
    print(name)
    for k, a in A.items():
        b, c = B.get(k), C.get(k.replace('final', 'start'))
        if not b or not c: continue
        pct = lambda x: f"{100 * (x['tris'] / c['tris'] - 1):+.1f} %"
        print(f"  {k[6:-4]:34s} calls {c['calls']} -> {b['calls']} -> {a['calls']} | triangles {c['tris']:,} -> {b['tris']:,} ({pct(b)}) -> {a['tris']:,} ({pct(a)}) | GPU MB {c['gpu']} -> {b['gpu']} -> {a['gpu']} | trees {a.get('trees')} people {(a.get('kit') or {}).get('crowd')}")
