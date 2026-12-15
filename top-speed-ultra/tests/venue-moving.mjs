// Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.
// node tests/venue-moving.mjs <frozen-dist> <run> [diamond|vv]
// Use the same Saturday in July for both builds, with daylight at 17:00 and darkness at 21:00.
// The walking clock labels both hours Packed. The sports bar keeps its regular steady crowd while open.
import {venueBrowser} from './venue-browser.mjs';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gpuMemInit} from './gpu-mem.mjs';
import assert from 'node:assert/strict';
const [dist,tag,which]=process.argv.slice(2);
const need='Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.';
assert(dist && existsSync(join(dist,'onfoot/index.html')) && existsSync(join(dist,'sportsbar/sportsbar.html')),need);
assert(tag && /^[-A-Za-z0-9_]+$/.test(tag) && (!which || ['diamond','vv'].includes(which)));
const folder=resolve('tests/out/r5/measured',tag)+'/';
const b=await venueBrowser();
const errors=[];
mkdirSync(folder,{recursive:true});
try{
for(const name of which?[which]:['diamond','vv']){
 const vv=name==='vv',html=resolve(dist)+(vv?'/sportsbar/sportsbar.html':'/onfoot/index.html'),rows=[];
 for(const [w,h] of [[375,812],[1440,810]]){
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500,deviceScaleFactor:1});
 await c.addInitScript(gpuMemInit);
 await c.addInitScript(()=>{
   // Freeze the calendar only. Capture just after each game draw, before the browser discards the buffer.
   const Actual=Date, fixed=Date.parse('2026-07-11T21:00:00Z');
   window.Date=class extends Actual {
     constructor(...a){super(...(a.length?a:[fixed]));}
     static now(){return fixed}
   };
   const native=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=cb=>native(t=>{
     const o=window.__onfoot, before=o?.frames;
     cb(t);
     if(o && o.frames>before && o.frames>=2) {
       o.freeze(true);
       const report=window.__afterFrame;
       window.__afterFrame=null;
       report?.();
     }
   });
 });
 await c.addInitScript(()=>{let s=55331;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)});
 const p=await c.newPage();p.setDefaultTimeout(1200000);
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await p.goto(pathToFileURL(html).href+'?quality=ultra&day=Sat&hour=17&hint=0');
 await p.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:500});
 console.log(name,w,await p.evaluate(()=>{if(window.__onfootError)throw Error(window.__onfootError);__onfoot.freeze(true);return __onfoot.clock()}));
 for(const q of ['ultra','hd','low']){
  if(q!=='ultra')await p.evaluate(q=>__onfoot.setQuality(q),q);
  for(const hour of [17,21]){
   const state=await p.evaluate(({vv,hour})=>{
     const o=__onfoot;
     let shots;
     if(vv){
       o.pose('tv-east');const t=o.pos();o.pose('door');const a=o.pos();
       shots={door:[a.x,a.z,t.x,t.z,1.75]};
     }else shots={patio:[-5144,-8340.85,-5127,-8336.4,1.72],hall:[-5130,-8366,-5146,-8380,2.65]};
     o.hint(false);o.view('first');const clock=o.setClock('Sat',hour);
     const crowd=vv?o.fillerCheck():o.crowd();return {shots,clock,level:crowd.level,target:crowd.target,people:crowd.guests??crowd.live};
   },{vv,hour});
   console.log(q,hour,JSON.stringify(state));
   assert(vv?state.target>=52:state.level==='Packed' && state.target>=26);assert(hour===17?state.clock.night<0.2:state.clock.night>0.8);
   for(const [spot,cam] of Object.entries(state.shots)){
    const key=[name,spot,q,w,hour].join('-');
    const {jpg,...record}=await p.evaluate(async({vv,cam})=>{
     const o=__onfoot,[x,z,tx,tz,ty]=cam;
     if(!vv)o.go(x,z);
     let jpg; const frames=[];window.__gpuMem.resetPeak();
     for(const dx of [0,.25]){
      o.camera([x+dx,1.63,z,tx,ty,tz]);o.freeze(false);
      const f=await new Promise((resolve,reject)=>{const backup=setTimeout(()=>reject(Error('Frame hook timed out at '+JSON.stringify(o.stats().frames))),1200000);
        window.__afterFrame=()=>{
        clearTimeout(backup);
        try{
        // The bar's stats hook renders diagnostic normals. Read the player's frame first.
        if(dx)jpg=document.getElementById("view").toDataURL("image/jpeg",.8).split(",")[1];
        const a=o.stats(), mem=window.__gpuMem.snap(), guests=vv?o.fillerCheck():null;
        resolve({calls:a.calls,tris:a.triangles,mem:mem.total,peak:mem.peak,pos:o.camera(),people:vv?guests.live+guests.held+guests.fillers:o.crowd().guests,guests,quality:a.quality});
        }catch(e){reject(e)}
      }});
      frames.push(f);
     }
     return {frames,jpg};
    },{vv,cam});
    const buf=Buffer.from(jpg,'base64');writeFileSync(folder+key+'.jpg',buf);
    console.log(key,buf.length,JSON.stringify(record));rows.push({key,q,w,hour,spot,cam,...record});
    writeFileSync(folder+name+'.json',JSON.stringify(rows));
    assert(buf.length>5000 && record.frames.every(f=>f.quality===q&&f.calls>0&&f.tris>0&&f.people>=state.target-8&&f.mem>0));
    assert.notDeepEqual(record.frames[0].pos,record.frames[1].pos);
    for(let j=0;j<2;j++)assert(Math.abs(record.frames[j].pos.p.x-cam[0]-0.25*j)<0.003 && Math.abs(record.frames[j].pos.p.z-cam[1])<0.003);
   }
  }
 }
 await c.close();
 }
 assert.equal(rows.length,vv?12:24);
}
assert.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}
