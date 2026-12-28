// Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.
// node tests/venue-guests.mjs <frozen-dist> <before|after> [vv|lot57]. Uses ImageMagick montage for the contact sheets.
import {venueBrowser} from './venue-browser.mjs';
import {gpuMemInit} from './gpu-mem.mjs';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [dist,tag,which]=process.argv.slice(2);
const need='Requires the on-foot and sports bar builds. Run npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts first.';
assert(dist && existsSync(resolve(dist,'sportsbar/sportsbar.html')) && existsSync(resolve(dist,'onfoot/index.html')),need);
assert(['before','after'].includes(tag) && (!which || ['vv','lot57'].includes(which)));
const before=tag==='before', output=resolve('tests/out/r7-people');
mkdirSync(output,{recursive:true});
const browser=await venueBrowser(),errors=[];
try{
  for(const venue of which?[which]:['lot57','vv']){
    const vv=venue==='vv', html=resolve(dist,vv?'sportsbar/sportsbar.html':'onfoot/index.html');
    const page=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:1});
    page.setDefaultTimeout(1200000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(gpuMemInit);
    await page.addInitScript(()=>{
      let seed=55331; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      // Sample after an actual draw. Advance just the visit clock between renders, so SwiftShader
      // wall time cannot make a player miss a timed question. All other actors use real frames.
      const native=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>native(t=>{
        const o=window.__onfoot, f=o?.frames;
        cb(t);
        if(o && o.frames>f && o.frames>=2){
          o.freeze(true);
          const done=window.shotReady;window.shotReady=null;done?.();
        }
      });
    });
    console.log(venue,tag,'loading');
    await page.goto(pathToFileURL(html).href+'?quality=low&day=Sat&hour=21&hint=0');
    await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:500});
    const info=await page.evaluate(vv=>{
      if (window.__onfootError)throw Error(window.__onfootError);
      const o=__onfoot;o.freeze(true);o.hint(false);o.view('first');const clock=o.setClock('Sat',21);
      if(vv){
        const f=o.frame();
        const from=(u,v)=>[f.O[0]+u*f.A[0]+v*f.B[0],f.O[1]+u*f.A[1]+v*f.B[1]];
        // Stand on the open floor facing the near row of TV watchers.
        window.shotCamera=[...from(25.23,6.36),...from(21.9,4.6)];
      }else{
        const g=o.groups()[0];window.shotCamera=[g.x,g.z+4.1,g.x,g.z];
      }
      const [x,z,tx,tz]=window.shotCamera;
      const p=o.go(x,z);o.look(Math.atan2(tx-x,tz-z)*180/Math.PI,-5);
      return {clock,p,camera:window.shotCamera};
    },vv);
    console.log(venue,'spot',JSON.stringify(info));
    assert(info.clock.open && info.clock.night>.8);
    const paths={375:[],1440:[]};
    for(const [stage,seconds] of (vv?[0,4.2,3.2,1.6]:[0,4.5,2.9,1.6]).entries()){
      if(stage===3&&!before) {
        await page.evaluate(()=>{
          const chip=document.getElementById('reply0');
          if(!chip.getBoundingClientRect().width) throw Error('missing response button');
          chip.click();
        });
      }
      const v=await page.evaluate(s=>__onfoot.guestVisit?.(s),seconds);
      console.log(venue,stage,v);
      if (!before){
        if(stage===1) assert.equal(v.phase,'approach');
        if(stage===2||stage===3) assert(v.phase==='talk' && v.choices && v.count===1);
      }
      for(const [width,height] of (stage%2?[[1440,810],[375,812]]:[[375,812],[1440,810]])){
        if(page.viewportSize().width!==width)await page.setViewportSize({width,height});
        await page.evaluate(stage=>{
          const [x,z,tx,tz]=window.shotCamera;
          __onfoot.camera([x+.05*stage,1.54,z,tx,1.28,tz]);
          return new Promise((resolve,reject)=>{
            const t=setTimeout(()=>reject(Error('render timeout')),600000);
            window.shotReady=()=>{clearTimeout(t);resolve()};__onfoot.freeze(false);
          });
        },stage);
        const shot=resolve(output,venue+'-'+width+'-'+tag+'-'+stage+'.png');paths[width].push(shot);
        await page.screenshot({path:shot});
        const m=await page.evaluate(()=>{
          const o=__onfoot,b=document.getElementById('reply0').getBoundingClientRect(),s=o.stats(),mem=window.__gpuMem.snap();
          const overlaps=(a,b)=>a.width>0&&a.height>0&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
          const controls=[...document.querySelectorAll('#act,#act2,#viewBtn,#chatBtn,#cheer')].map(el=>el.getBoundingClientRect());
          // (since 2026-12-21 the panel offers one answer and "Type your own"; the second answer's button is there but `hidden`)
          const choices=[...document.querySelectorAll('#chips button:not([hidden])')];
          const visible=choices.map(el=>el.id).join()==='reply0,replyType'&&choices.every(el=>{
            const r=el.getBoundingClientRect();
            return r.width>=44&&r.height>=44&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
              !controls.some(c=>overlaps(c,r));
          });
          // The fallback caption comes before the clickable heads in the DOM.
          // Probe their paint order without changing the screenshot or swallowing input.
          const talk=document.getElementById('talk'), caption=document.getElementById('caption');
          const layer=el=>parseInt(getComputedStyle(el).zIndex,10)||0;
          let clear=true;
          if(talk && caption.classList.contains('on')){
            const speech=document.getElementById('speech');
            clear=layer(caption)>layer(talk)&&layer(speech)>layer(talk);
            const labels=caption.classList.contains('bubbled')?speech.querySelectorAll('.say.on'):[caption];
            for(const label of labels){
              const a=label.getBoundingClientRect();
              for(const icon of talk.querySelectorAll('button.on .bub')){
                const r=icon.getBoundingClientRect();
                if(!overlaps(a,r)) continue;
                const x=(Math.max(a.left,r.left)+Math.min(a.right,r.right))/2;
                const y=(Math.max(a.top,r.top)+Math.min(a.bottom,r.bottom))/2;
                const current=label.style.pointerEvents;
                label.style.pointerEvents='auto';
                clear=clear && label.contains(document.elementFromPoint(x,y));
                label.style.pointerEvents=current;
              }
            }
          }
          return {calls:s.calls,tris:s.triangles,peak:mem.peak,quality:s.quality,w:b.width,h:b.height,visible,clear,cap:caption.textContent};
        });
        console.log(venue,width,tag,stage,JSON.stringify(m));
        if(stage>=2&&!before)assert(m.w>=44&&m.h>=44&&m.visible&&m.clear&&m.cap.length);
      }
    }
    if(!before){
      const end=await page.evaluate(vv=>{
        document.getElementById(vv?'chatBtn':'replyType').click();
        const b=document.getElementById('chatInput');
        const open=document.getElementById('chatBox').classList.contains('on');
        b.value='you look dumb';document.getElementById('chatSend').click();
        __onfoot.guestVisit(1.5);const text=document.getElementById('caption').textContent;
        return {open,text,after:__onfoot.guestVisit(10)};
      },vv);
      console.log(venue,'followup',end);
      assert(end.open);assert.match(end.text,/hater talking/);assert.equal(end.after.phase,'quiet');assert.equal(end.after.count,1);
    }
    for (const w of [375,1440]){
      const jpg=resolve(output,venue+'-'+w+'-'+tag+'.jpg');
      execFileSync('montage',[...paths[w],'-tile',w===375?'4x1':'2x2','-geometry',w===375?'325x704+2+2':'730x411+2+2','-background','#0a0e19','-strip','-quality','80',jpg]);
      assert(statSync(jpg).size<400000);
    }
    await page.close();
  }
}finally{await browser.close()}
assert.deepEqual(errors,[]); console.log('PASS',tag,'guest strips');
