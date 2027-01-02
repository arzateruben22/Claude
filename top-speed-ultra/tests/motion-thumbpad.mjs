// node tests/motion-thumbpad.mjs [output-directory] after tools/motion/thumbpad.mjs
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'tests/out/motion/run');
const b=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const errors=[];
try {
const p=await b.newPage({viewport:{width:375,height:667},hasTouch:true,isMobile:true,deviceScaleFactor:1});
p.setDefaultTimeout(360000);
p.on('pageerror',e=>errors.push(String(e).slice(0,220)));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,145))});
const c=await p.context().newCDPSession(p);
const snap=async label=>{
 const data=await p.evaluate(()=>{
   const fit=['#desk','#pad','#stage','#movie','#driver','#readout','#resetStick'].map(k=>document.querySelector(k).getBoundingClientRect()).every(r=>r.top>=-.5&&r.left>=-.5&&r.bottom<=innerHeight+.5&&r.right<=innerWidth+.5);
   const z=window.__studio.sample(); return {fit,at:z.t,speed:z.speed,center:z.pos};
 });
 console.log(label,data,errors);assert(data.fit&& !errors.length);
 await p.screenshot({path:resolve(dir,label+'.png'),timeout:360000});
};
await p.goto(pathToFileURL(resolve(dir,'OC-Ultra-Move.html')).href,{timeout:420000});
await p.waitForFunction(()=>window.__studio?.ready&&document.getElementById('now')?.textContent.length>2);
console.log(new Date(),'ready');
await snap('small');
const send=(type,x=0,y=0)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
const pad=await p.locator('#pad').boundingBox(),x=pad.x+pad.width*.5,y=pad.y+pad.height*.5;
await send('touchStart',x,y-40);
await p.waitForFunction(()=>document.getElementById('paceLive').textContent==='Walk'&&document.getElementById('movie').ariaPressed==='false');
await send('touchMove',x,y-68);
await p.waitForFunction(()=>window.__studio.sample().speed>=2.97);
await snap('run');
await send('touchMove',x,y+68);
const low=await p.evaluate(()=>window.__studio.sample().t);
await p.waitForFunction(t=>window.__studio.sample().t>t+.68,low);
await snap('reverse');
await send('touchEnd');
await p.waitForFunction(()=>window.__studio.sample().speed===0);
await p.setViewportSize({width:667,height:375});
await p.locator('#driver').selectOption('kate-morgan');
await snap('wide');
await p.locator('#movie').tap();
await p.waitForFunction(()=>window.__studio.sample().speed>.75);
await p.locator('#resetStick').tap();
await p.waitForFunction(()=>window.__studio.sample().speed===0);
// Run beyond the old studio floor edge at the regular 60 Hz player tick.
// The camera may follow the grid. The actor must retain momentum and position.
const distance=await p.evaluate(()=>{
  const s=window.__studio;
  s.cmd({yaw:0,stick:[0,1],run:true});
  for(let i=0;i<900;i++)s.tick(1/60,i===899);
  const z=s.sample();
  s.cmd({stick:[0,0],run:false});
  return [z.pos[2],z.speed];
});
assert(distance[0]>44 && distance[1]===3,'long run ended early');
await snap('long');
assert(!errors.length);console.log(new Date(),'PASS touch',distance);
}finally{console.log(errors);await b.close()}
