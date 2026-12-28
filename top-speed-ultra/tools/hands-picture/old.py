import json,numpy as np
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'; d=json.load(open(P+'dump2.json')); M=lambda e:np.array(e).reshape(4,4).T; Wi=np.linalg.inv(M(d['world'])); E0=(Wi@M(d['bones'][4]['m']))[:3,3]
g=d['sl']; p=np.array(g['pos']).reshape(-1,3); l=np.array(g['lod']).reshape(-1,2); s=np.array(g['si']).reshape(-1,4)[:,0]; f=p[(s==4)&(l[:,1]==0)]
u,S,v=np.linalg.svd(f-f.mean(0),full_matrices=False); a=v[0]*np.sign(v[0]@(f.mean(0)-E0)); print('axis',a,'E0',E0,'n watch',(l[:,1]>0).sum(),np.unique(l[:,1]).round(2)[:12]); json.dump(dict(W=(E0+a*.28).tolist()),open(P+'old.json','w'))
