// Requires two frozen driving builds from npm run build. Walking is embedded, no standalone HTML needed.
// node tests/embedded-venue-moving.mjs <before.html> <after.html>
import {venueBrowser} from './venue-browser.mjs';
import {gpuMemInit} from './gpu-mem.mjs';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const games=process.argv.slice(2);
assert(games.length===2 && games.every(existsSync),'Supply both frozen driving builds from npm run build');
const sites=[
  {id:'lot57',link:880,s:58,x:-5102.95,z:-8322.8,psi:Math.PI/2,cam:[-5128,-8322,-5128,-8341]},
  {id:'stoppage',link:745,s:152,x:-6609.2,z:-9354.5,psi:Math.PI+.16,cam:[-6609,-9358,-6618,-9385]},
];
const browser=await venueBrowser();
const errors=[];
async function measure(site,html) {
  const ctx=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  try {
    await ctx.addInitScript(gpuMemInit);
    await ctx.addInitScript(()=>{
      let seed=699;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const Actual=Date,fixed=Date.parse('2026-07-12T00:00:00Z');
      window.Date=class extends Actual {
        constructor(...a){super(...(a.length?a:[fixed]));}
        static now(){return fixed}
      };
      localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality:'high',style:'standard',qualityChosen:true,adaptive:false,start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'high',scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>raf(t=>{
        const o=window.__onfoot,old=o?.frames;
        cb(t);
        if(o && o.frames>old && window.__sample){
          o.freeze(true);
          const report=window.__sample;window.__sample=null;
          report();
        }
      });
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(1200000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    await page.goto(pathToFileURL(resolve(html)).href);
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.getByRole('radio',{name:/Free Drive/}).click();
    await page.getByRole('button',{name:'Start run',exact:true}).click();
    await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    const parked=await page.evaluate(async({link,s,x,z,psi})=>{
      const g=window.__game;
      await g.warmIdle();
      g.input.clear();g.traffic.reseed(7);
      g.placeCar(g.city.graph.links[link].path(),s,1,4);g.stream(300);g.fastForward(1);
      const p=g.phys;
      p.x=x;p.z=z;p.psi=psi;g.city.time=7;g.stream(300);
      if(!g.arriveVenue())throw Error('No parking prompt');
      return {id:g.venue()?.id,traffic:g.traffic.cars.length,quality:g.settings.quality};
    },site);
    console.log('Arrived',parked);
    assert(parked.id===site.id && parked.traffic>0 && parked.quality==='high');
    await page.evaluate(()=>window.__gpuMem.resetPeak());
    await page.locator('.venue-park .getout').click();
    await page.waitForFunction(()=>window.__onfootError || window.__game.venue()?.phase==='foot' && window.__onfoot?.ready);
    const initial=await page.evaluate(()=>{
      if(window.__onfootError)throw Error(window.__onfootError);
      const o=window.__onfoot;
      o.freeze(true);o.hint(false);o.view('first');
      return o.stats().quality;
    });
    assert.equal(initial,'hd');
    const peak=()=>page.evaluate(()=>{
      const {total,peak,lost,peakAt}=window.__gpuMem.snap();
      return {total,peak,lost,peakAt};
    });
    console.log('Arrival',site.id,JSON.stringify(await peak()));
    const rows=[];
    for(const q of ['hd','low','ultra']){
      if(q!=='hd')await page.evaluate(q=>window.__onfoot.setQuality(q),q);
      for(const hour of [17,21]){
        const record=await page.evaluate(async({site,hour})=>{
          const o=window.__onfoot,bar=site.id==='stoppage',clock=o.setClock('Sat',hour);
          const [x,z,tx,tz]=site.cam;
          const frames=[];
          window.__gpuMem.resetPeak();
          for(const dx of [0,.25]){
            o.camera([x+dx,1.63,z,tx,1.65,tz]);
            const f=await new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(Error('No walking frame')),1200000);
              window.__sample=()=>{
                clearTimeout(timeout);
                try{
                  const mem=window.__gpuMem.snap(),a=o.stats(),c=bar?o.fillerCheck():o.crowd();
                  resolve({quality:a.quality,calls:a.calls,tris:a.triangles,peak:mem.peak,mem:mem.total,pos:o.camera().p,
                    people:bar?c.live+c.held+c.fillers:c.guests,target:c.target,visitors:o.lotWorld?.()?.people.length??0});
                }catch(e){reject(e)}
              };
              o.freeze(false);
            });
            frames.push(f);
          }
          return {level:clock.level,night:clock.night,frames};
        },{site,hour});
        console.log(site.id,q,hour,JSON.stringify(record));
        assert(hour===17?record.night<.2:record.night>.8);
        for(const [i,f] of record.frames.entries()) {
          assert.equal(f.quality,q);
          assert(f.peak>0 && f.tris>0 && f.calls>0 && f.people>=f.target-8);
          assert(site.id==='stoppage'?f.target>=52:record.level==='Packed' && f.target>=26);
          assert(Math.abs(f.pos.x-site.cam[0]-.25*i)<.003 && Math.abs(f.pos.z-site.cam[1])<.003);
          rows.push(f);
        }
      }
    }
    await page.evaluate(async()=>{
      window.__gpuMem.resetPeak();
      window.__onfoot.freeze(false);
      if (!await window.__game.drive()) throw Error('Could not resume driving');
    });
    await page.waitForFunction(()=>!window.__game.venue());
    const returned=await page.evaluate(async()=>{
      const g=window.__game, gl=g.renderer.getContext(), start=g.frames;
      while(g.frames<start+2) await new Promise(requestAnimationFrame);
      return {error:gl.getError(),lost:gl.isContextLost(),sky:!!g.scene.environment,traffic:g.traffic.cars.length};
    });
    assert(!returned.error && !returned.lost && returned.sky && returned.traffic>0,JSON.stringify(returned));
    console.log('Resume',site.id,JSON.stringify(await peak()),JSON.stringify(returned));
    return rows;
  } finally {await ctx.close()}
}
try {
  const pairs=[];
  for(const site of sites){
    const a=await measure(site,games[0]);
    const b=await measure(site,games[1]);
    pairs.push({site,a,b});
  }
  assert.deepEqual(errors,[]);
  for(const {site,a,b} of pairs){
    assert.equal(a.length,12);assert.equal(b.length,12);
    const peak=rows=>Math.max(...rows.map(f=>f.peak));
    for(const [i,f] of b.entries()){
      assert.deepEqual(f.pos,a[i].pos);
      assert.equal(f.people,a[i].people);
      assert(f.visitors>=2,site.id+' missing local pedestrians');
      if(f.quality==='hd')assert(f.calls<=a[i].calls,site.id+' HD calls rose on '+i);
    }
    assert(peak(b)<=peak(a),site.id+' peak memory increased');
    console.log('PASS',site.id,12,'matched frames, combined MiB peak',peak(a),peak(b));
  }
} finally {await browser.close()}
