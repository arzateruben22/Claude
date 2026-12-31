import sys,re
# usage: log125.py "<time>" <main version> <vv version> <commit> "<machines>"
t,m,v,c,machines=sys.argv[1:6]; R='/home/user/Claude/top-speed-ultra/'
def rd(f):
    try: return open('/dev/shm/log/'+f).read().strip()
    except FileNotFoundError: return ''
e=open('/dev/shm/log/progress-v125.md').read()
for a,b in (('@@T@@',t),('@@M@@',m),('@@V@@',v),('@@C@@',c),('@@MACHINES@@',machines),('@@MEM@@',rd('mem125.txt')),('@@TESTS@@',rd('tests125.txt')),('@@EYE@@',rd('eye125.txt')),('@@KNOWN@@',rd('known125.txt'))):
    assert a in e,a; e=e.replace(a,b)
assert '@@' not in e
for need in ('tests125.txt','eye125.txt','known125.txt','head125.txt','next125.txt'): assert rd(need), need+' is empty'
e=re.sub(r'\n{2,}(?=- )','\n',e); e=re.sub(r'\n(?=\n- )','',e)
p=R+'PROJECT_OC_PROGRESS.md'; s=open(p).read(); h='# Project OC: progress log\n\n'; assert s.startswith(h); open(p,'w').write(h+e.rstrip('\n')+'\n\n'+s[len(h):])
p=R+'PROJECT_OC_HANDOFF.md'; s=open(p).read()
a='## Where things stand · December 28, 2026, 4:30 AM PT\n\n**v124 is live since'; assert s.count(a)==1
s=s.replace(a,f'## Where things stand · December 28, 2026, {t} PT\n\n**v125 is live since {t} PT Dec 28** ({c} on `claude/pursuit-one`; main `{m}`, V&V `{v}`): {rd("head125.txt")}\n\nBefore it: **v124, live since')
a='| Monday morning |'; i=s.index(a); j=s.index('\n',i); s=s[:i]+rd('next125.txt')+s[j:]
open(p,'w').write(s); print('ok')
