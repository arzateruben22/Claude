// Requires both on-foot builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts.
import {venueBrowser} from './venue-browser.mjs';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const before=process.argv.includes('--before');
const files=before ? ['tests/out/last-call/before/diamond.html','tests/out/last-call/before/bar.html'] :
  [process.env.FOOT_HTML || 'dist/onfoot/index.html', process.env.BAR_HTML || 'dist/sportsbar/sportsbar.html'];
for(const file of files) if(!existsSync(file)) throw Error('Requires both on-foot builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts. Missing '+file);
const browser=await venueBrowser();
try {
  for (const [idx,file] of files.entries()) {
    const bar=!!idx;
    const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(900000);
    console.log(new Date().toISOString(),file);
    await page.goto(pathToFileURL(resolve(file)).href+'?quality=low&day=Sat&hour=21&hint=0',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__onfoot?.ready || window.__onfootError);
    assert.equal(await page.evaluate(()=>window.__onfootError??''),'');
    // Initial direct landings may show their normal loading screen. Begin
    // checking covers only after the first playable frame.
    await page.waitForFunction(()=>{
      const el=document.getElementById('loading');
      if(!el)return true;
      const style=getComputedStyle(el);
      return style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0;
    });
    // The walking code runs at its own fixed step. Sample every step and
    // actually draw the departure, two intermediate frames and the arrival.
    for(const where of bar ? ['tv-east','patio'] : ['yard','taproom']) {
      const result=await page.evaluate(async ({bar,where})=>{
        const o=window.__onfoot;
        const draw=async ()=>{
          const frames=o.frames;
          o.freeze(false); await new Promise(requestAnimationFrame);o.freeze(true);
          if(o.frames<=frames) throw Error('Missing rendered frame');
          if([...document.querySelectorAll('#fade, #loading, #busy, [data-veil]')].some(el=>{
            const s=getComputedStyle(el);return s.visibility!=='hidden' && s.display!=='none' && Number(s.opacity)>0;
          }))throw Error('Cover visible during departure');
        };
        o.freeze(true);
        if(bar)o.pose(where);
        else {o.setClock('Sat',21); o.go(...(where==='yard'?[-5098,-8362]:[-5135,-8360]));}
        await draw(); const start=o.pos();
        const c=o.setClock('Tue',9), exit=o.pos(), toast=o.toast();
        const jump=Math.hypot(exit.x-start.x,exit.z-start.z);
        let max=0,steps=0;
        for(const seconds of [0.4,1.4,100]) {
          const p=o.pos(); let x=p.x,z=p.z;
          const {path}=o.sim(seconds,true);
          for(let i=0;i<path.length;i+=2) {
            max=Math.max(max,Math.hypot(path[i]-x,path[i+1]-z));x=path[i];z=path[i+1];steps++;
          }
          await draw();
        }
        const end=o.pos();
        const locked=bar ? o.doors().every(d=>d.locked) : !o.lastCall?.();
        const pending=o.lastCall?.();
        return {where,open:c.open,jump,steps,max,moving:exit.moving,toast,locked,pending,end,
          outside:bar ? !end.indoors && end.v<-0.4 && end.u<12.47 : end.z>-8340};
      },{bar,where});
      console.log(JSON.stringify(result));
      assert(!result.open);
      if(before) assert(result.jump>1 && !result.moving);
      else {
        assert(result.jump<0.001 && result.moving && /last call/i.test(result.toast));
        assert(result.steps>20 && result.max<=0.056 && !result.end.gaveUp);
        assert(result.outside && result.locked && result.pending===false && !result.end.moving);
      }
    }
    if(bar) {
      const rows=await page.evaluate(async ()=>{
        const o=window.__onfoot, rows=[];
        o.pose('tv-east');o.reducedMotion(false);
        const sample=()=>{const c=o.camera();return {x:c.p.x,y:c.y,z:c.p.z}};
        const draw=async()=>{const n=o.frames;o.freeze(false);await new Promise(requestAnimationFrame);o.freeze(true);if(o.frames<=n)throw Error('No frame');};
        await draw();
        for(const view of ['overhead','third']) {
          const a=sample(); let prev=a, max=0, n=0;
          o.view(view);
          let cover=document.querySelector('#fade.dip')!==null;
          do {
            await draw(); n++;
            const b=sample();
            max=Math.max(max,Math.hypot(b.x-prev.x,b.y-prev.y,b.z-prev.z));prev=b;
            cover ||= document.querySelector('#fade.dip')!==null;
          } while(o.viewTransition?.() && n<100);
          rows.push({view,cover,n,max,distance:Math.hypot(prev.x-a.x,prev.y-a.y,prev.z-a.z)});
        }
        return rows;
      });
      for(const r of rows) {
        console.log(JSON.stringify(r));
        if(before) assert(r.cover);
        else assert(!r.cover && r.n>=8 && r.n<100 && r.distance>8 && r.max<r.distance*0.25);
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log(before?'Baseline jumps and dip reproduced':'PASS rendered departures and overhead camera in both directions');
} finally {await browser.close();}
