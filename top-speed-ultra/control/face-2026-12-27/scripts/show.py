import json,sys
from collections import Counter
R=json.load(open(sys.argv[1])); at='-a' in sys.argv
for k,v in R.items():
    if len(sys.argv)>2 and sys.argv[2]!='-a' and k not in sys.argv[2].split(','): continue
    print('==',k,{a:b for a,b in v.items() if a!='rows'})
    c=Counter()
    for r in v['rows']: c[(r['w'],r['h'],r['kind'],r['dom'],' < '.join(r['at'][:5]) if at else '')]+=1
    for (w,h,kd,d,a),n in sorted(c.items(),key=lambda x:-x[0][0]*x[0][1]*x[1])[:60 if at else 30]: print(n,w,h,kd,'dom' if d else '',round(n*w*h*4/1048576,2),a)
