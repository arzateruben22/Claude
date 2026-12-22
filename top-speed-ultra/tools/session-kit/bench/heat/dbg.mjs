
const R='/home/user/Claude/.claude/worktrees/heat/top-speed-ultra/tests/';
const {bundle,load,makeGame,DT,MPH}=await import(R+'max-heat-sim.mjs'); const {playStreet}=await import(R+'max-heat-street.mjs');
await bundle(); const M=await load(), g=await makeGame(M), why={};let last=[];
for (const route of [0,1]) for (const seed of [1,2,3,4]) { let n=0; last=[];
 const r=playStreet(M,g,{bot:'average',seed,route,heat:5,secs:120,each:(X)=>{ if(n++%60) return; const Q=X.streets,p=g.path,v=g.view(),mine=p.laneOf(v.d);
  const free=(L)=>g.traffic.cars.filter(c=>c.path===p&&Math.abs(c.d-p.laneCenter(L))<2.6).map(c=>(c.s-v.s).toFixed(0)+'@'+c.v.toFixed(0)+(g.traffic.cops.includes(c)?'P':''));
  const k = p.lanes-Q.first<2?'one lane':mine<Q.first?'wrong side':v.v<=8?'slow':Math.abs(v.rel)>.3?'turned':g.streetChase.braking?'braking':Q.air>0?'air':Q.truck?'truck':g.streetChase.room(p,v.s+54)<12?'no room':'ok'; why[k]=(why[k]??0)+1;
  last.push(`${X.t.toFixed(1)} v${v.v.toFixed(0)} len${p.len.toFixed(0)} s${v.s.toFixed(0)} L${mine}/${p.lanes} first${Q.first} ${k} mine[${free(mine)}]`); if(last.length>8)last.shift(); }});
 console.log(route,seed,r.end,r.t,'strips',r.strips,'trucks',r.trucks,'cans',r.cans,'cops',r.most); if(seed<3) console.log(last.join('\n')); }
console.log(why);
