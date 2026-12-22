# resolve a docs conflict by keeping both sides (ours first): usage keepboth.py <file>...
import sys
for p in sys.argv[1:]:
    s=open(p,encoding='utf-8').read(); out=[]; st=0; ours=[]; theirs=[]; n=0
    for ln in s.split('\n'):
        if ln.startswith('<<<<<<< '): st=1; ours=[]; theirs=[]; continue
        if st==1 and ln.startswith('======='): st=2; continue
        if st==2 and ln.startswith('>>>>>>> '):
            out+=ours
            if ours and ours[-1].strip(): out.append('')
            out+=theirs; st=0; n+=1; continue
        (ours if st==1 else theirs if st==2 else out).append(ln)
    assert st==0,p
    open(p,'w',encoding='utf-8').write('\n'.join(out)); print(p,'blocks',n)
