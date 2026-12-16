// Requires both on-foot builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts.
import {venueBrowser} from './venue-browser.mjs';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const before=process.argv.includes('--before');
const widths=process.argv.includes('--both')?[375,1440]:[process.argv.includes('--wide')?1440:375];
const proof=process.argv.includes('--proof');
const out='tests/out/last-call/'+(before?'before':'after');
if(proof)mkdirSync(out,{recursive:true});
const files=before ? ['tests/out/last-call/before/diamond.html','tests/out/last-call/before/bar.html'] :
  [process.env.FOOT_HTML || 'dist/onfoot/index.html', process.env.BAR_HTML || 'dist/sportsbar/sportsbar.html'];
for(const file of files) if(!existsSync(file)) throw Error('Requires both on-foot builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts. Missing '+file);
const browser=await venueBrowser();
try {
  for (const [idx,file] of files.entries()) {
    const bar=!!idx;
    const viewport=width=>({width,height:width===375?812:810});
    const page=await browser.newPage({viewport:viewport(widths[0]),reducedMotion:'no-preference'});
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
    await page.evaluate(enabled=>{
      window.__onfoot.freeze(true);
      window.coverVisible=()=>[...document.querySelectorAll('#fade, #loading, #busy, [data-veil]')].some(el=>{
        const s=getComputedStyle(el);
        return s.visibility!=='hidden' && s.display!=='none' && Number(s.opacity)>0;
      });
      const canvas=document.getElementById('view');
      let strip,index=0;
      window.startStrip=()=>{
        if(!enabled)return;
        index=0;
        strip=document.createElement('canvas');
        strip.width=(innerWidth===375?188:416)*4;
        strip.height=Math.round(innerHeight*strip.width/(4*innerWidth));
      };
      // Copy inside the renderer's RAF, before the WebGL canvas is cleared.
      window.tile=()=>{
        if(!enabled)return;
        const ctx=strip.getContext('2d');
        const w=strip.width/4;
        ctx.drawImage(canvas,index++*w,0,w,strip.height);
      };
      window.exportStrip=()=>enabled && index===4?strip.toDataURL('image/jpeg',.8).split(',')[1]:null;
    },proof);
    for (const width of widths) {
      if (width!==widths[0]) await page.setViewportSize(viewport(width));
      const save=(name,data)=>{
        if(proof) {
          assert(data,'Missing frame strip: '+name);
          writeFileSync(out+'/'+name+'-'+width+'.jpg',Buffer.from(data,'base64'));
        }
      };
      console.log('Viewport',width);
      // The walking code runs at its own fixed step. Sample every step and
      // actually draw the departure, two intermediate frames and the arrival.
      for(const where of bar ? ['tv-east','patio'] : ['yard','taproom']) {
        const result=await page.evaluate(async ({bar,where})=>{
          const o=window.__onfoot;
          const draw=async ()=>{
            const frames=o.frames;
            o.freeze(false); await new Promise(requestAnimationFrame);o.freeze(true);
            if(o.frames<=frames) throw Error('Missing rendered frame');
            if(window.coverVisible())throw Error('Cover visible during departure');
          };
          o.freeze(true);
          window.startStrip();
          if(bar)o.pose(where);
          else {o.setClock('Sat',21); o.go(...(where==='yard'?[-5098,-8362]:[-5135,-8360]));}
          await draw(); window.tile(); const start=o.pos();
          const c=o.setClock('Tue',9), exit=o.pos(), toast=o.toast();
          const jump=Math.hypot(exit.x-start.x,exit.z-start.z);
          let max=0,steps=0;
          for(const seconds of [0.4,14,100]) {
            const p=o.pos(); let x=p.x,z=p.z;
            const {path}=o.sim(seconds,true);
            for(let i=0;i<path.length;i+=2) {
              max=Math.max(max,Math.hypot(path[i]-x,path[i+1]-z));x=path[i];z=path[i+1];steps++;
            }
            await draw(); window.tile();
          }
          const end=o.pos();
          const locked=bar ? o.doors().every(d=>d.locked) : !o.lastCall?.();
          const pending=o.lastCall?.();
          // V&V's car is across the lot behind the room. The former cut to
          // the front entrance (v < 0) is well outside the driver door check.
          const door=o.yourCar().door, doorDistance=Math.hypot(end.x-door.x,end.z-door.z);
          return {where,open:c.open,jump,steps,max,moving:exit.moving,toast,locked,pending,end,doorDistance,
            drive:o.actions().includes('Drive'), strip:window.exportStrip(),
            outside:bar ? !end.indoors && end.v>0.3 : end.z>-8340};
        },{bar,where});
        const {strip,...state}=result;
        console.log(JSON.stringify(state));
        save(where,strip);
        assert(!result.open);
        if(before) assert(result.jump>1 && !result.moving);
        else {
          assert(result.jump<0.001 && result.moving && /last call/i.test(result.toast));
          assert(result.steps>20 && result.max<=0.056 && !result.end.gaveUp);
          assert(result.outside && result.locked && result.pending===false && !result.end.moving);
          assert(result.doorDistance<0.5 && result.drive,'No Drive at the driver door');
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
            window.startStrip();window.tile();
            const a=sample(); let prev=a, max=0, n=0;
            o.view(view);
            let cover=window.coverVisible()||document.querySelector('#fade.dip')!==null;
            do {
              await draw(); n++;
              if(n===3||n===6)window.tile();
              const b=sample();
              max=Math.max(max,Math.hypot(b.x-prev.x,b.y-prev.y,b.z-prev.z));prev=b;
              cover ||= window.coverVisible()||document.querySelector('#fade.dip')!==null;
            } while(o.viewTransition?.() && n<100);
            window.tile();
            rows.push({view,cover,n,max,strip:window.exportStrip(),distance:Math.hypot(prev.x-a.x,prev.y-a.y,prev.z-a.z)});
          }
          return rows;
        });
        for(const r of rows) {
          const {strip,...state}=r;
          console.log(JSON.stringify(state));
          if(!before)save(r.view,strip);
          if(before) assert(r.cover);
          else assert(!r.cover && r.n>=8 && r.n<100 && r.distance>8 && r.max<r.distance*0.25);
        }
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log(before?'Baseline jumps and dip reproduced':'PASS rendered departures and overhead camera in both directions');
} finally {await browser.close();}
