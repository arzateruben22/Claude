# evtext.py <saved list_events file> [n]: the last n texts and tool lines of another session, short
import sys,json,re
s=open(sys.argv[1]).read(); n=int(sys.argv[2]) if len(sys.argv)>2 else 14
out=[]
def walk(o):
    if isinstance(o,dict):
        if o.get('type')=='text' and isinstance(o.get('text'),str): out.append(('T',o['text']))
        elif o.get('type')=='tool_use': out.append(('U',o.get('name','')+' '+str((o.get('input') or {}).get('description') or (o.get('input') or {}).get('command') or '')[:160]))
        elif isinstance(o.get('content'),str) and o.get('role')=='user': out.append(('user',o['content']))
        for v in o.values(): walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
i=s.find('{')
try: walk(json.loads(s[i:]))
except Exception:
    dec=json.JSONDecoder(); k=i
    while 0<=k<len(s):
        try: o,e=dec.raw_decode(s,k); walk(o); k=s.find('{',e)
        except Exception: k=s.find('{',k+1)
for a,t in out[-n:]: print(a,'|',re.sub(r'\s+',' ',t)[:600])
