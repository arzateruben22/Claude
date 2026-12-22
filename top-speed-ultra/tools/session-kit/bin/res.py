import re,sys
# res.py <file> <mode,mode,...>: per conflict block: o(urs) t(heirs) b(oth)
p,m=sys.argv[1],sys.argv[2].split(','); s=open(p).read(); i=[0]
def f(x):
    k=m[min(i[0],len(m)-1)]; i[0]+=1
    return {'o':x[1],'t':x[2],'b':x[1]+x[2]}[k]
s=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',f,s,flags=re.S); open(p,'w').write(s); print(p.split('/')[-1],i[0],'blocks')
