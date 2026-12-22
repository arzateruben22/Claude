// Requires the sportsbar build for walk views (npx vite build --config src/onfoot/vite.sportsbar.config.ts).
// --view=walk --phone captures HD and Ultra at 21:00, 393 × 852 DPR 3, and checks the actual 3D buffer.
// --reference=before compares door-pavement luminance against tests/out/vv-court/before for the same camera.
// --view=step runs the 393 × 852 DPR 3 phone handoff. Add --step375 for 375 × 812 DPR 1.
// --view=walk --html=<sportsbar.html> or --view=drive --html=<top-speed-ultra.html>, --tag=before|after.
import { strict as assert } from 'node:assert';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const arg = (key, def) => process.argv.find(a => a.startsWith('--'+key+'='))?.split('=')[1] ?? def;
const view = arg('view', 'walk'), walk = view === 'walk', step = view === 'step';
const smallStep = process.argv.includes('--step375');
assert.ok(!smallStep || step,'--step375 requires --view=step');
const phone = process.argv.includes('--phone');
assert.ok(!phone || walk, '--phone requires --view=walk');
const dpr3 = phone || (step && !smallStep);
const reference = arg('reference','');
// Relative luminance in linear sRGB. The foreground sample is the plain pavement
// directly below this fixed eye, away from the painted crossing and moving guests.
async function pavement(page,jpeg) {
  return page.evaluate(async encoded=>{
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
    const w=Math.floor(.32*image.width), h=Math.floor(.12*image.height);
    const canvas=new OffscreenCanvas(w,h), ctx=canvas.getContext('2d');
    ctx.drawImage(image,-Math.floor(.34*image.width),-Math.floor(.82*image.height));
    image.close();
    const c=ctx.getImageData(0,0,w,h).data;
    const lin=Array.from({length:256},(_,i)=>i<=10?i/(255*12.92):((i/255+.055)/1.055)**2.4);
    let y=0;
    for(let i=0;i<c.length;i+=4) y+=.2126*lin[c[i]]+.7152*lin[c[i+1]]+.0722*lin[c[i+2]];
    return y/(w*h);
  },jpeg.toString('base64'));
}
const file = arg('html', walk ? 'dist/sportsbar/sportsbar.html' : 'dist/top-speed-ultra.html');
assert.ok(existsSync(file), walk ? 'Requires the sportsbar build (npx vite build --config src/onfoot/vite.sportsbar.config.ts).' : 'Run npm run build first');
const dir = resolve('tests/out/vv-court', arg('tag', 'after'));
mkdirSync(dir, {recursive:true});
const browser = await venueBrowser();
try {
  for (const q of arg('q',phone?'hd,ultra':step?'low':'low,ultra').split(',')) {
    const page = await browser.newPage({viewport:dpr3?{width:393,height:852}:{width:375,height:812}, deviceScaleFactor:dpr3?3:1, isMobile:true, hasTouch:true});
    const errors = [];
    page.setDefaultTimeout(1200000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type()==='error' && /shader|WebGLProgram/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(gpuMemInit);
    if (!walk) await page.addInitScript(quality => {
      localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality,style:quality==='low'?'retro':'standard',adaptive:false,qualityChosen:true,start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
    },q);
    await page.goto(pathToFileURL(resolve(file)).href+(walk?'?quality='+q+'&day=Sun&hour=12.5&hint=0':''));
    if (walk) {
      await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError);
      const preset = await page.evaluate(quality=>{
        const o=window.__onfoot;
        if (!o?.ready) throw Error(window.__onfootError);
        document.getElementById('hud')?.setAttribute('hidden','');
        const applied=o.setQuality(quality);
        o.camera([-6610.5,1.7,-9359.5,-6627,1.5,-9373.5]);
        return applied;
      },q);
      assert.equal(preset,q);
      await page.waitForFunction(()=>!window.__onfoot.lotFolk||window.__onfoot.lotFolk().ready);
    } else {
      await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
      await page.getByRole('radio',{name:/Free Drive/}).click();
      await page.getByRole('button',{name:'Start run',exact:true}).click();
      await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
      await page.evaluate(async quality=>{
        const g=window.__game;
        await g.warmIdle();
        if (!g.inAnaheim || g.settings.quality!==quality || g.settings.style!==(quality==='low'?'retro':'standard')) throw Error('Wrong district or look');
        g.setCam('cockpit');
        g.camBlend=1;
        g.traffic.reseed(7);
        const link=g.city.graph.links.find(l => l.label==='Claudina Court');
        if (!link) throw Error('No Claudina Court');
        g.placeCar(link.path(),7,0,0);
        g.stream(300);
        // The fixture starts at Harbor, outside this district's traffic bubble.
        // Let at least two 0.85 s seed windows pass at the new position.
        g.fastForward(1.8);
        g.stream(300);
      },q);
    }
    if (step) {
      const memory = await page.evaluate(async ()=>{
        const g = window.__game, mem = window.__gpuMem;
        const next = ()=>new Promise(requestAnimationFrame);
        mem.resetPeak();
        if(!g.arriveVenue() || g.venue()?.id!=='stoppage') throw Error('Claudina Court did not park');
        while (!window.__onfoot) await next();
        const parked=mem.snap().total;
        if(!await g.getOut()) throw Error('Step refused');
        while (!window.__onfoot?.ready || g.venue()?.phase!=='foot') await next();
        for(let i=0;i<6;i++) { window.__onfoot.walk(i<3?.55:-.55,0,.1); await next(); }
        const {total,peak,peakBytes,peakAt,tex,buf,rb,fb,top}=mem.snap(8);
        return {parked,foot:total,peak,peakBytes,peakAt,tex,buf,rb,fb,top};
      });
      console.log('Claudina Court',dpr3?'393 DPR 3':'375 DPR 1',q,memory);
      assert.deepEqual(errors,[]);
      assert.ok(memory.peak>0 && memory.peak<=296,'venue step peak over 296 MiB');
      await page.close();
      continue;
    }
    for (const time of arg('times', phone?'night':'day,night').split(',')) {
      await page.evaluate(({walk,time})=>{
        if (walk) {
          window.__onfoot.setClock(time==='day'?'Sun':'Sat',time==='day'?12.5:time==='night'?21:17.75);
        } else {
          const g=window.__game;
          g.updateSettings({...g.settings,time});g.syncAtmosphere(true);
        }
      },{walk,time});
      for (const width of arg('widths',phone?'393':'375,1440').split(',').map(Number)) {
        const height=width===1440?810:width===393?852:812;
        await page.setViewportSize({width,height});
        const capture=await page.evaluate(async walk=>{
          const o=walk?window.__onfoot:window.__game;
          const n=o.frames;
          while(o.frames<n+3) await new Promise(requestAnimationFrame);
          const data=walk ? o.render() : {calls:o.stats.calls,triangles:o.stats.tris};
          const memory=window.__gpuMem.snap();
          return {...data,gpu:memory.total,peak:memory.peak,...(walk?{parked:o.parkedList().count}:{traffic:o.traffic.cars.length})};
        },walk);
        const name=[walk?'walk':'drive',q,time,width,...(phone?['3x']:[])].join('-');
        if (phone) {
          const buffer=await page.evaluate(()=>{
            const c=document.getElementById('view');
            return [devicePixelRatio,innerWidth,innerHeight,c.width,c.height,window.__onfoot.lookInfo().pixelRatio];
          });
          capture.buffer=buffer;
          assert.deepEqual(buffer,[3,393,852,786,1704,2],q+' full-size phone buffer');
        }
        const frame=await page.screenshot({path:resolve(dir,name+'.jpg'),type:'jpeg',quality:80,timeout:1200000});
        if (walk && time==='night') {
          capture.pavement=await pavement(page,frame);
          if (reference) {
            const baseline=resolve('tests/out/vv-court',reference,name+'.jpg');
            assert.notEqual(baseline,resolve(dir,name+'.jpg'),'choose a different --tag for the new captures');
            capture.before=await pavement(page,readFileSync(baseline));
            capture.ratio=capture.pavement/capture.before;
          }
        }
        console.log(name,JSON.stringify(capture));
        if (capture.before!==undefined) assert.ok(capture.pavement>=capture.before, name+' pavement dimmer than reference');
        assert.ok(capture.calls>0 && capture.triangles>0 && (walk ? capture.parked : capture.traffic)>0);
        assert.deepEqual(errors,[]);
      }
    }
    await page.close();
  }
} finally { await browser.close(); }
