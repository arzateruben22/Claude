// The approach to a SWAT wall at 0.8, 0.3 and 0.1 s, half a second after the crash, and looking back past it, on climbs and descents where the game may put one.
//   node slope-film.mjs <dist/top-speed-ultra.html> <out dir> [retro|ultra] [day|night] [the climbs wanted, 0.03: 3 %]
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/')('playwright');
const [file, out, look='retro', time='day', want='0.056,0.03,0.015,-0.03'] = process.argv.slice(2); mkdirSync(out,{recursive:true});
const b = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'], executablePath:'/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport:{width:393,height:739}, isMobile:true, hasTouch:true, deviceScaleFactor: look==='retro'?2:1 });
await ctx.addInitScript((s)=>{localStorage.setItem('tsu.settings',JSON.stringify(s));},{quality:look==='ultra'?'ultra':'low',style:look==='retro'?'retro':'standard',v:6,adaptive:false,qualityChosen:true,time,weather:'clear',music:0,volume:0});
const p = await ctx.newPage(); p.setDefaultTimeout(150000); let bad=0;
p.on('pageerror',e=>{bad++;console.log('PAGEERROR',String(e));}); p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text())){bad++;console.log('CONSOLE',m.text().slice(0,500));}});
await p.goto(pathToFileURL(file).href);
await p.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu')&&!document.querySelector('.overlay.loading-screen'));
await p.locator('.mode-cell.pursuit > [role="radio"]').click(); await p.getByRole('button',{name:/^Start (run|pursuit)$/}).click();
await p.waitForFunction(()=>!window.__game.inAttract&&!document.querySelector('.loadbar'),null,{polling:300});
const at = await p.evaluate((want)=>{const g=window.__game; g.skipIntro?.(); cancelAnimationFrame(g.raf); const raf=window.requestAnimationFrame; window.requestAnimationFrame=(f)=>(f===g.frame?0:raf(f)); const draw=g.draw; let now=performance.now();
 window.__one=(real,fps=30)=>{g.draw=real?draw:()=>{}; now+=1000/fps; g.last=now-1000/fps; g.frame(now);};
 g.endRun=()=>{g.over=true;};
 window.__hold=(d)=>{const X=g.chase; g.pur.bust=0; X.bar.lost=0; g.pickups.list.length=0; g.phys.placeAt(g.path,g.phys.s,d,78); g.input.c.steer=0; for(const c of g.traffic.cars) if(c.path===g.path&&Math.abs(c.s-g.phys.s)<30&&Math.abs(c.d-g.phys.d)<3.2)c.s-=120;};
 window.__go=(l,s,cam)=>{const X=g.chase,m=g.net.mains.find(q=>q.label===l); g.over=false; g.chaseMarks.ground.reset(); g.unwreck(); g.input.held.delete('back'); g.setCam(cam); g.camBlend=1; g.placeCar(m,s-78*5,0,78); X.reset({seed:5,heat:5,top:X.top,mass:1480}); g.pur.heat=5; g.pur.t=60; for(const k of Object.keys(X.rules))X.rules[k]=false; const w=X.wall.put(X.wall.list[0],m,s,0,390); w.seen=true; window.__w=w;};
 // until it is `sec` s off (negative: past it by as much), in lane `lane`
 window.__until=(sec,lane)=>{const w=window.__w; for(let i=0;i<900&&!g.over;i++){const t=(w.s-g.phys.s)/78; if(t<=sec)break; window.__hold(g.path.laneCenter(lane)); window.__one(false,60);} window.__hold(g.path.laneCenter(lane)); window.__one(true,60); g.hudT=0; window.__hold(g.path.laneCenter(lane)); window.__one(true,60); return {left:+(w.s-g.phys.s).toFixed(1),over:g.over,tris:g.perfTris};};
 window.__hit=(n)=>{for(let i=0;i<200&&!g.walled&&!g.over;i++){window.__hold(g.path.laneCenter(0));window.__one(false,60);} for(let i=0;i<n;i++)window.__one(i>n-3,60); return {why:g.endReason,walled:!!g.walled};};
 const o=[]; for(const m of g.net.mains.filter(m=>m.lanes>=4)) for(let s=1500;s<m.end-900;s+=50) if(!g.chase.wall.fit(m,s,g.net)){const a={x:0,y:0,z:0,h:0},y0=m.at(s,0,a).y,y1=m.at(s+20,0,a).y;o.push([m.label,s,(y1-y0)/20]);}
 return {n:o.length,steepest:Math.max(...o.map(x=>x[2])),down:Math.min(...o.map(x=>x[2])),places:want.map(k=>o.reduce((b,x)=>Math.abs(x[2]-k)<Math.abs(b[2]-k)?x:b))};
},want.split(',').map(Number)); console.log(JSON.stringify(at));
const shot=(n)=>p.screenshot({path:`${out}/${n}.jpg`,type:'jpeg',quality:85});
for (const [l,s,r] of at.places) { const t=`${(r*100).toFixed(1)}`;
 for (const cam of ['chase','hood']) { await p.evaluate(a=>window.__go(...a),[l,s,cam]); const log=[];
  for (const q of [.8,.3,.1]) { log.push(await p.evaluate(q=>window.__until(q,0),q)); await shot(`${t}-${cam}-${q}`); }
  log.push(await p.evaluate(()=>window.__hit(30))); await shot(`${t}-${cam}-hit`); console.log(t,cam,l,s,JSON.stringify(log)); }
 await p.evaluate(a=>window.__go(...a),[l,s,'chase']); await p.evaluate(()=>{window.__until(0.05,1); window.__game.input.held.add('back');}); console.log(t,'back',JSON.stringify(await p.evaluate(()=>window.__until(-0.55,1)))); await shot(`${t}-back`);
}
await b.close(); process.exit(bad?1:0);
