// node shots.mjs <page> <out> <tag> views=.. combos=WxH:q,.. clock=Sun:12.5
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs'; import path from 'node:path';
const ROOT='/home/user/Claude/.claude/worktrees/schefin/top-speed-ultra'; const { chromium }=createRequire(path.join(ROOT,'package.json'))('playwright');
const [page0,out,tag]=process.argv.slice(2); const opt=(k,d)=>(process.argv.find(a=>a.startsWith(k+'='))??`${k}=${d}`).slice(k.length+1);
// level, x, z, yaw, pitch, view, cat, pre
const V={ street:['street',-20,-78,180,4], door:['street',-20,-88.6,180,2], enter:['L',-20,-92.6,180,0], lounge:['L',-26.5,-96,-120,-8], east:['L',-19,-99.3,95,-4], desk:['L',-20,-98.9,180,-10,'first',0], out:['L',-14,-101,0,2], alcove:['L',-2.4,-101.8,-20,2], dir:['L',-2.2,-98.8,180,2],
 cab:['L',-4.6,-96.3,180,-4,'first',null,'cab'], ride:['L',-4.6,-96.4,180,0,'first',null,'ride'], hall2:['2',-4.6,-98.35,150,0], num3:['3',-4.7,-98.3,180,4], long3:['3',-2,-101,180,-2], south4:['4',-9,-99,-90,-3], end5:['5',4,-99,90,-2,'first',11], window5:['5',13,-99,75,2], bench2:['2',11,-99.6,35,-14,'first',5], door4:['4',-13.8,-99.6,0,-4],
 stairA:['3',-0.4,-97.2,-20,8], land3:['3',-1.6,-93.6,0,2], stairB:['3',-2,-134.2,190,6], third:['3',-8,-99,80,-6,'third'], cat:['L',-20.7,-100.2,205,-20,'first',0], cat3:['3',-5.6,-98.6,215,-30,'first',7], talk:['L',-20,-99.9,180,0,'third'] };
const views=opt('views',Object.keys(V).join(',')).split(','), combos=opt('combos','390x844:low').split(',').map(c=>{const[s,q]=c.split(':');return{w:+s.split('x')[0],h:+s.split('x')[1],q}}), [cd,ch]=opt('clock','Sun:12.5').split(':');
mkdirSync(out,{recursive:true}); const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
const page=await (await browser.newContext({viewport:{width:combos[0].w,height:combos[0].h}})).newPage(); page.setDefaultTimeout(1500000);
const errors=[];page.on('pageerror',e=>errors.push(e.stack??e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text().slice(0,900))});
const t0=Date.now();await page.goto(pathToFileURL(page0).href+'?hint=0&quality='+combos[0].q+(opt('car','')));
await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{timeout:1500000,polling:500}); console.log('boot',Math.round((Date.now()-t0)/1000),'s',await page.evaluate(()=>window.__onfootError??'ok'));
await page.evaluate(([d,h])=>{const f=window.__onfoot;f.freeze(true);f.setClock(d,h);f.schefllerTest.put('L');},[cd,+ch]); console.log('built',JSON.stringify(await page.evaluate(()=>window.__onfoot.schefller())));
for(const c of combos){await page.setViewportSize({width:c.w,height:c.h});await page.evaluate(q=>{if(window.__onfoot.stats().quality!==q)window.__onfoot.setQuality(q)},c.q);await page.waitForTimeout(300);
 for(const v of views){const o=V[v];const s=await page.evaluate(([l,x,z,yaw,pitch,view,cat,pre])=>{const f=window.__onfoot,T=f.schefllerTest;
   if(cat!=null)T.cat(cat);if(l==='street'){f.go(x-5100,z-8350);}else T.put(l,x,z);f.view(view??'first');f.look(yaw,pitch);
   if(pre){f.stepFrames(70,1/30,null,99);T.put;} if(pre==='ride'){f.schefllerPress('5');f.stepFrames(62,1/30,null,99);}
   f.look(yaw,pitch);f.stepFrames(pre?3:l==='street'&&z<-85?26:20,1/30,null,99);f.look(yaw,pitch);f.stepFrames(1,1/30,null,99);const r=f.render();return{...r,...f.schefller(),tris:undefined,sounds:undefined,levels:undefined,cat:undefined,acts:f.actions()}},o);
  const name=`${tag}-${v}-${c.w}x${c.h}-${c.q==='low'?'retro':c.q}.jpg`;await page.screenshot({path:path.join(out,name),type:'jpeg',quality:88,timeout:900000});console.log(name,JSON.stringify(s),Math.round((Date.now()-t0)/1000)+'s');}}
console.log('errors',errors.length,errors.slice(0,4).join('\n| '));await browser.close();
