// Full game required. Run npm run build first, or supply a frozen top-speed-ultra.html.
// node tests/venue-step-memory.mjs [game.html] [--venue=stoppage|lot57|studio] [--retro] [--reference] [--roundtrip] [--wait] [--who=<cast id>] [--car=<car id>]
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const args = process.argv.slice(2);
const file = resolve(args.find(a => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html');
assert.ok(existsSync(file), 'Run npm run build first, or supply a frozen top-speed-ultra.html.');
const single = args.find(a => a.startsWith('--venue='))?.slice(8);
const who = args.find(a => a.startsWith('--who='))?.slice(6);
// --car: that car on the road, in owner mode (2026-12-28: without it only the default car was measured, and the Rovente is about 10 MB heavier)
const car = args.find(a => a.startsWith('--car='))?.slice(6);
const reference = args.includes('--reference');
const viewport = reference ? {width:375,height:812} : {width:393,height:852};
const quality = args.includes('--retro') ? 'low' : 'ultra';
const browser = await venueBrowser();
try {
  const venues = ['stoppage','lot57'];
  if (existsSync('src/onfoot/venues/house/build.ts')) venues.push('studio');
  const scenes = args.includes('--matrix') ? [['day','clear'],['night','clear'],['night','rain']]
    : [[args.includes('--night') ? 'night' : 'day', args.includes('--rain') ? 'rain' : 'clear']];
  for (const [time,weather] of scenes) for (const venue of single ? [single] : venues) {
    assert.ok(['stoppage','lot57','studio'].includes(venue));
    const page = await browser.newPage({ viewport, isMobile:true, hasTouch:true, deviceScaleFactor:reference?1:3 });
    page.setDefaultTimeout(1200000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if(m.type()==='error' && /WebGL|shader/i.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(gpuMemInit);
    await page.addInitScript(({quality,time,weather,who,car}) => {
      // (Luna is a case item: only a player who owns her can be her. Without this the page measured Jordy, 2026-12-24)
      if(who==='luna') localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['luna'], equipped: {} }));
      localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality,style:quality==='low'?'retro':'standard',
        adaptive:false,qualityChosen:true,start:'Anaheim: Harbor Blvd',density:'moderate',time,weather,...(car?{owner:true}:{}),...(who?{character:who,packTest:true}:{})}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-21',rounds:[]}));
      if(car) localStorage.setItem('tsu.ownerCar',car);
    },{quality,time,weather,who,car});
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.getByRole('radio',{name:/Free Drive/}).click();
    await page.getByRole('button',{name:'Start run',exact:true}).click();
    await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    await page.evaluate(async ({venue,quality,time,weather})=>{
      const g=window.__game;
      await g.warmIdle();
      if(g.settings.time!==time || g.settings.weather!==weather)throw Error('Wrong time or weather');
      if(!g.inAnaheim || g.settings.quality!==quality)throw Error('Wrong preset or start');
      g.setCam('cockpit'); g.camBlend=1; g.traffic.reseed(7);
      const links=g.city.graph.links;
      if (venue==='stoppage') g.placeCar(links.find(l=>l.label==='Claudina Court').path(),7,0,0);
      else if (venue==='lot57') g.placeCar(links[880].path(),58,1,0);
      else {
        const road=links[632].path();
        g.placeCar(road,road.project(-5031.6,-8352,road.len/2).s,1,0);
      }
      g.stream(300);g.fastForward(1.8);g.stream(300);
      window.__gpuMem.resetPeak();
      if (!g.arriveVenue() || g.venue()?.id!==(venue==='stoppage'?'stoppage':'lot57')) throw Error('Parking refused at '+venue);
      if (venue==='studio' && g.venue().name!=='Orangewood Studio') throw Error('Wrong Studio bay');
    },{venue,quality,time,weather});
    await page.waitForFunction(()=>window.__onfoot || window.__onfootError);
    // --wait: stand parked first, as a player reads the prompt: the walk's drawn sheets go up meanwhile (lot-warmup.ts),
    // beside the parked drive's own memory
    if (args.includes('--wait')) await page.evaluate(async ()=>{ const t0=performance.now(); for(let n=0;n<90||performance.now()-t0<3000;n++) await new Promise(requestAnimationFrame); });
    const entry=await page.evaluate(async ()=>{
      if(window.__onfootError)throw Error(window.__onfootError);
      const parked=window.__gpuMem.snap().total;
      if (!await window.__game.getOut())throw Error('Step refused');
      return parked;
    });
    await page.waitForFunction(()=>window.__onfoot?.ready && window.__game.venue()?.phase==='foot');
    const data = await page.evaluate(async ()=>{
      const o=window.__onfoot;
      for(let i=0;i<6;i++){o.walk(i<3?.55:-.55,0,.1);await new Promise(requestAnimationFrame);}
      const {quality,pixelRatio,look,gtao}=o.stats();
      const {total,peak,peakBytes,tex,rb,buf,fb,lost,peakAt,top}=window.__gpuMem.snap(8);
      return {who:o.cast().avatar,car:window.__game.driving,quality,pixelRatio,ao:gtao??look?.ao,studio:window.__game.venue()?.name==='Orangewood Studio' && typeof o.house==='function',msaa:look?.msaa,
        total,peak,peakBytes,tex,rb,buf,fb,lost,peakAt,top};
    });
    console.log(venue,time,weather,viewport,reference?'DPR 1':'DPR 3',{parked:entry,...data});
    if (args.includes('--roundtrip')) {
      const seated = await page.evaluate(async () => {
        const g=window.__game;
        if (!await g.drive() || g.venue()!=null) throw Error('Drive back refused');
        for (let i=0;i<3;i++) await new Promise(requestAnimationFrame);
        const {peak,peakBytes,total,lost,peakAt}=window.__gpuMem.snap();
        return {peak,peakBytes,total,lost,peakAt};
      });
      console.log(venue,'after Drive',seated);
      assert.equal(seated.lost,0);
      assert.ok(seated.peakBytes>0 && seated.peakBytes<296*1048576, 'Round trip must stay under 296 MiB');
    }
    if (who) assert.equal(data.who,who);
    if (car) assert.equal(data.car,car);
    assert.deepEqual(errors,[]);
    assert.equal(data.lost,0);
    assert.equal(data.quality,quality);
    if (venue==='studio') assert.ok(data.studio);
    if (quality==='low') assert.equal(data.pixelRatio,reference?1:2);
    if (quality==='ultra') {
      assert.equal(data.pixelRatio,reference?1:2);
      if(venue==='stoppage') assert.ok(data.ao);
      else assert.equal(data.msaa,reference?2:0); // FXAA at a phone density
    }
    assert.ok(data.peakBytes>0 && data.peakBytes<296*1048576, 'Peak must stay under 296 MiB');
    await page.close();
  }
} finally {await browser.close();}
