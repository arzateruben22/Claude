// The interceptor (Heat 5) and the wrong-way police (Unstoppable Heat), seen in the real game.
//   node tests/heat-moves-shoot.mjs <absolute page.html> <out dir> [retro|ultra] [day|night]
import { chromium } from 'playwright';
const [file,out,look='ultra',time='day']=process.argv.slice(2);
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
await ctx.addInitScript((s)=>localStorage.setItem('tsu.settings',JSON.stringify(s)),{quality:look==='ultra'?'ultra':'low',style:look==='retro'?'retro':'standard',v:6,adaptive:false,qualityChosen:true,time,weather:'clear',density:'light',start:'I-405 North'});
const p=await ctx.newPage();p.setDefaultTimeout(200000);p.on('pageerror',e=>console.log('PAGE ERROR',String(e)));
await p.goto('file://'+file);await p.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu')&&!document.querySelector('.overlay.loading-screen'));
const r=await p.evaluate(async()=>{const g=window.__game;await g.start('survival','I-405 North','medium',{explicitStart:true});g.skipIntro?.();g.setCam('chase');g.floorRule=false;const X=g.chase;X.rules.waves=X.rules.spikes=false;X.setHeat(5);g.pur.heat=5;g.phys.vx=85;g.traffic.cars.length=0;g.fastForward(1,{},85);
 for(let i=0;i<60*25;i++){g.pur.bust=0;g.over=false;X.bar.held=5;X.jets.open=0;g.traffic.cars.splice(0,1e9,...g.traffic.cars.filter(c=>c.cop));X.cut.wait=Math.min(X.cut.wait,0);X.squad.phase='free';g.placeCar(g.path,g.phys.s,2,85);g.fastForward(1/60,{},85);if(X.cut.unit&&X.cut.phase==='brake'&&X.cut.unit.s-g.phys.s<17)break;}
 g.paused=true;return{phase:X.cut.phase,gap:X.cut.unit&&X.cut.unit.s-g.phys.s,haz:X.hazard(g.view(),g.traffic)?.kind};});
console.log(JSON.stringify(r));
const shot=async(n)=>{const f=await p.evaluate(()=>{const g=window.__game;g.paused=false;g.timeScale=0;return g.frames});await p.waitForFunction(f=>window.__game.frames>f+2,f);await p.screenshot({path:`${out}/${look}-${time}-${n}.png`});};
await p.evaluate(()=>{const g=window.__game;g.phys.vx=3;if(g.chase.cut.unit)g.chase.cut.unit.v=3;});await shot('interceptor');
const q=await p.evaluate(()=>{const g=window.__game,X=g.chase;g.over=false;X.goSix();let ok=null;for(let i=0;i<60*35;i++){g.pur.bust=0;g.over=false;g.pur.free=7;g.traffic.cars.splice(0,1e9,...g.traffic.cars.filter(c=>c.parked));X.parked.will=true;g.placeCar(g.path,g.phys.s,X.parked.next(g.view())?.open??2,101);g.fastForward(1/60,{},101);const k=X.parked.next(g.view());if(k?.charge&&k.s-g.phys.s<46){ok={m:k.s-g.phys.s,roll:k.units.map(u=>u.roll),haz:X.hazard(g.view(),g.traffic)?.kind,mask:k.mask};break;}}return ok??{none:1,s:g.phys.s,end:g.path.end,path:g.path.label,main:g.path.main,log:X.parked.log.slice(-3),n:X.parked.count,six:X.six,t:X.sixT,idle:X.idle};});
console.log(JSON.stringify(q));await p.evaluate(()=>{window.__game.phys.vx=2});await shot('wrongway');await b.close();
