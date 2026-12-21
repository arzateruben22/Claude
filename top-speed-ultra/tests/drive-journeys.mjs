// Full game only. GAME_HTML=... node tests/drive-journeys.mjs [--wide] [--high|--ultra]
// Place two fixtures just before the last gate. From those points the actual
// game, inputs, traffic and renderer must continue without another placement.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {venueBrowser} from './venue-browser.mjs';

const width=process.argv.includes('--wide')?1440:375;
const quality=process.argv.includes('--ultra')?'ultra':process.argv.includes('--high')?'high':'low';
const path=pathToFileURL(resolve(process.env.GAME_HTML||'dist/top-speed-ultra.html')).href;
const out=process.env.JOURNEY_OUT||'tests/out/drive-journeys';
mkdirSync(out,{recursive:true});
const browser=await venueBrowser();
try{
  const pg=await browser.newPage({viewport:{width,height:width===375?812:810},hasTouch:true});
  pg.setDefaultTimeout(1200000);
  const errors=[];
  pg.on('pageerror',e=>errors.push(e.message));
  await pg.addInitScript(({quality})=>{
    localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality,style:quality==='low'?'retro':'standard',
      adaptive:false,qualityChosen:true,start:'CA-57 North',density:'moderate',time:'day',weather:'clear',tile:'free'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-16',rounds:[]}));
    window.observeJourney=()=>{
      const g=window.__game,p=g.phys;
      const state=window.journey={forbidden:[],messages:[],frames:g.frames,steps:g.steps,x:p.x,z:p.z,
        time:g.time,traffic:g.traffic.cars.map(c=>[c,c.x,c.z]),city:g.city?.time,restore:[]};
      const wrap=(o,k,before)=>{
        const f=o[k];if(typeof f!=='function')throw Error('Missing '+k);
        o[k]=function(...args){before(...args);return f.apply(this,args);};
        state.restore.push(()=>{o[k]=f;});
      };
      for(const [o,k] of [[g,'placeCar'],[g.car,'teleport'],[g,'endRun'],[g.audio,'suspend'],[g.input,'clear']]){
        wrap(o,k,()=>state.forbidden.push(k));
      }
      wrap(g,'setPaused',v=>{if(v)state.forbidden.push('pause');});
      wrap(g.ev,'loading',v=>{if(v)state.forbidden.push('loading');});
      wrap(g.ev,'toast',msg=>state.messages.push(msg));
      const sample=()=>{
        if(window.journey!==state)return;
        const blockers=[...document.querySelectorAll('[data-veil],.loadbar,.loading-screen,.result,dialog[open],.panel.paused')];
        for(const b of blockers)if(b.getBoundingClientRect().width>0 && Number(getComputedStyle(b).opacity)>0)
          state.forbidden.push(b.className||b.tagName);
        requestAnimationFrame(sample);
      };
      sample();
    };
    window.finishJourney=()=>{
      const g=window.__game,s=window.journey;
      for(const reset of s.restore)reset();
      window.journey=null;
      return {forbidden:s.forbidden,messages:s.messages,frames:g.frames-s.frames,steps:g.steps-s.steps,
        time:g.time-s.time,city:s.city===undefined?null:g.city.time-s.city,
        moved:Math.hypot(g.phys.x-s.x,g.phys.z-s.z),running:!g.paused&&!g.over&&!g.inAttract,
        traffic:s.traffic.filter(([c,x,z])=>g.traffic.cars.includes(c)&&Math.hypot(c.x-x,c.z-z)>.01).length};
    };
  },{quality});
  await pg.goto(path);
  await pg.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await pg.locator('button[aria-label=More]').first().evaluate(b=>b.click());
  await pg.locator('[data-activities]').evaluate(b=>b.click());
  await pg.locator('[data-activity="harbor"]').evaluate(b=>b.click());
  await pg.waitForFunction(()=>window.__game?.outing?.route.id==='harbor' && !window.__game.paused &&
    !window.__game.warming && !document.querySelector('.overlay.menu,.loadbar,.loading-screen'));
  const verify=(name,s)=>{
    assert.deepEqual(s.forbidden,[],name+' interrupted');
    assert.ok(s.running&&s.time>0&&s.frames>=2&&s.steps>24&&s.moved>1,JSON.stringify(s));
    assert.ok(s.traffic>0,JSON.stringify(s));
    if(s.city!==null)assert.ok(s.city>0,'city stopped');
    console.log('PASS',quality,width,name,s.frames,'frames',s.steps,'steps',s.traffic,'moving cars');
  };
  const shot=name=>pg.screenshot({path:resolve(out,name+'-'+quality+'-'+width+'.jpg'),quality:80});
  await pg.evaluate(async()=>{
    const g=window.__game;await g.warmIdle();
    const run=g.outing,end=run.route.points.at(-1),loc=g.city.graph.locate(end.x,end.z,end.h);
    g.placeCar(loc.path,loc.s,loc.path.laneOf(loc.d),9);
    g.traffic.reseed(78);g.city.traffic.seedAt=0;g.stream(300);
    g.fastForward(.04,{throttle:.25,brake:0});
    // Pre-complete the earlier gates, never the final crossing or settlement.
    run.phase='driving';run.index=run.route.points.length-1;run.elapsed=42;run.travelled=run.route.metres;
    window.beforeCredits=g.profile.p.credits;
    window.observeJourney();
    g.fastForward(.32,{throttle:.25,brake:0});
    if(g.activity?.phase!=='complete')throw Error('Missed the finish');
    window.stoppedClock=g.activity.elapsed;
  });
  await pg.waitForSelector('.activity-result');
  await pg.waitForFunction(()=>window.__game.frames>=window.journey.frames+2);
  await shot('sprint');
  const result=await pg.evaluate(()=>{
    const g=window.__game,card=document.querySelector('.activity-result');
    const frozen=g.activity?.elapsed===window.stoppedClock,reward=g.profile.p.credits-window.beforeCredits;
    card.querySelector('button:last-child').click();
    return {frozen,reward,cleared:g.activity===null,state:window.finishJourney()};
  });
  assert.ok(result.frozen&&result.reward>=45&&result.cleared,JSON.stringify(result));
  verify('sprint',result.state);
  await pg.waitForSelector('.activity-result',{state:'detached'});

  // Independent direct landing. Staging the errand on its mapped exit avoids
  // spending six real minutes on the approach. The next tick must deliver.
  await pg.evaluate(async()=>{
    const g=window.__game,p=g.profile.p;
    p.story={done:['sal-1'],read:[]};p.xp=Math.max(p.xp,400);
    g.setErrand({kind:'errand',key:'brea-print',road:'CA-57 North',exit:'Imperial Highway',seconds:360,what:'a parcel'});
    await g.start('free','CA-57 North');
    await g.warmIdle();
    if (!g.errand) throw Error('Expected the Imperial Highway delivery');
  });
  await pg.waitForFunction(()=>!window.__game.paused&&!document.querySelector('.loadbar,.loading-screen'));
  await pg.evaluate(()=>{
    const g=window.__game,p=g.profile.p,ramp=g.errand.sign.ramp;
    g.placeCar(ramp,20,0,9);g.stream(300);
    g.traffic.reseed(39);g.traffic.fill(g.view());
    window.beforeCredits=p.credits;
    window.observeJourney();
    g.fastForward(.4,{throttle:.25,brake:0});
  });
  await pg.waitForFunction(()=>window.__game.frames>=window.journey.frames+2);
  await shot('delivery');
  const delivery=await pg.evaluate(()=>{
    const g=window.__game,p=g.profile.p;
    return {done:p.story.done.filter(id=>id==='sal-e1').length,cleared:g.errand===null,
      earned:p.credits-window.beforeCredits,state:window.finishJourney()};
  });
  verify('errand',delivery.state);
  assert.ok(delivery.done===1&&delivery.cleared&&delivery.earned>=1400,JSON.stringify(delivery));
  assert.equal(delivery.state.messages.filter(t=>/Delivered for Sal/.test(t)).length,1);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
