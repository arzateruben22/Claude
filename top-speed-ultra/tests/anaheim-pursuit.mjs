// node tests/anaheim-pursuit.mjs path/to/top-speed-ultra.html after [--matrix|--balance]
// Drive from the menu to both end cards. The optional matrix repeats the
// drive in each lane at two speeds. Balance tests each difficulty at 24 m/s
// with an independent seed. No warps, clock edits or traffic edits.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const [game='dist/top-speed-ultra.html', tag='after', option] = process.argv.slice(2);
const dir = 'tests/out/followup';
const routes = [['platinum','Platinum Triangle',1000],['harbor','Harbor Blvd',1600]];
mkdirSync(dir, {recursive:true});

// Sample the driver's controls at 20 Hz. Each call to fastForward steps the
// game's ordinary 120 Hz physics six times, leaving the lights to the assist.
async function drive({speed,lane,seconds,label,seed,difficulty='medium'}) {
  const g = window.__game, interval = 0.05, random = Math.random;
  try {
    if (label) {
      // Give the batch runs identical starts, independent of menu timings.
      g.hold(true);
      g.setCam('cockpit');
      let n = seed;
      Math.random = () => ((n = Math.imul(n,1664525)+1013904223 >>> 0) / 4294967296);
      await g.start('survival','Anaheim: '+label,difficulty,{explicitStart:true});
      g.hold(true);
      g.skipIntro();
    }
    const p = g.phys, graph = g.city.graph, laps = [];
    const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
    let speedLoss=0, minGap=999, slow=0, waited=0, pressure=0, peak=0;
    let exposed=0, rising=0, peakBust=0, lead=null, leadT=0;
    for (let t=0; t<seconds/interval && !g.over; t++) {
      if (laps.at(-1)?.id !== g.path.id) {
        laps.push({id:g.path.id, d:+p.d.toFixed(1), time:+g.pur.t.toFixed(2),
          v:+p.vx.toFixed(1), x:+p.x.toFixed(1), z:+p.z.toFixed(1)});
      }
      // Look ahead along the straightest legal continuation of this lane.
      const v = Math.max(4,p.vx), look = 7+v*0.62;
      let path = g.path, s = p.s+look;
      for (let i=0; i<5 && s>path.len; i++) {
        const link = graph.links[Math.floor((-path.id-1)/2)], node = path.id%2 ? link.to : link.from;
        let next = null, best = 0.5;
        for (const n of graph.nodes.get(node)) {
          if (n===link || (!n.twoWay && n.from!==node)) continue;
          const q = n.path(n.from!==node), score = Math.cos(q.heading(0)-path.heading(path.len));
          if (score>best) { best=score; next=q; }
        }
        if (!next) break;
        s -= path.len;
        path = next;
      }
      const road = graph.links[Math.floor((-path.id-1)/2)];
      const index = clamp(lane+(road.twoWay ? road.lanes/2 : 0),0,path.lanes-1);
      const target = path.at(Math.min(s,path.len),path.laneCenter(index));
      const dx = target.x-p.x, dz = target.z-p.z, sn = Math.sin(p.psi), cs = Math.cos(p.psi);
      const left = dx*cs-dz*sn, k = 2*left/Math.max(10,dx*dx+dz*dz);
      const steer = clamp(-(Math.atan(2.7*k)+0.55*(k*v-p.r)*(2.7/v))/p.maxDelta(),-1,1);

      // Follow traffic. This deliberately won't swerve around a parked car.
      let cruise = speed, front = lead ? (lead.x-p.x)*sn+(lead.z-p.z)*cs : 999;
      if (front<0 || front>65 || !g.traffic.cars.includes(lead)) { lead=null; front=999; }
      for (const c of g.traffic.cars) {
        const x = c.x-p.x, z = c.z-p.z, gap = x*sn+z*cs, lat = Math.abs(x*cs-z*sn);
        if (c.cop) minGap = Math.min(minGap,Math.hypot(x,z));
        // (the car it is braking for stays in mind for 1.5 s in a bend, where it stands off the straight line ahead: it was forgotten
        // for half a second there, and run into at 40 mph after the cars got quicker, 2026-12-22)
        if (gap>0 && (lat<2.5 || (c===lead && lat<6 && t-leadT<30)) && gap<65) {
          if (lat<2.5 && (!lead || c===lead || gap<front)) { lead=c; front=gap; leadT=t; }
          cruise = Math.min(cruise,Math.max(0,Math.min((gap-7)*1.3,Math.sqrt(Math.max(0,(gap-7)*12)))));
        }
      }
      const throttle = clamp((cruise-p.vx)*0.35+0.13,0,1), brake = clamp((p.vx-cruise)*0.3,0,1);
      if (g.streetChase.waiting) waited += interval;
      if (g.pur.near>=0 && g.pur.near<25) pressure += interval;
      if (p.vx<1) slow += interval;
      const prev = p.vx, meter = g.pur.bust, waiting = g.streetChase.waiting;
      if (!waiting && g.pur.t>8 && g.pur.near>=0 && g.pur.near<16) exposed += interval;
      g.fastForward(interval-1e-7,{steer,throttle,brake});
      if (g.pur.bust>meter) {
        if (waiting && g.streetChase.waiting) throw Error('Bust meter rose during signal grace');
        rising += interval;
      }
      peakBust = Math.max(peakBust,g.pur.bust);
      speedLoss = Math.max(speedLoss,prev-p.vx);
      peak = Math.max(peak,p.vx);
    }
    return {label,speed,lane,seed,finish:g.over,t:+g.pur.t.toFixed(2),distance:+g.distance.toFixed(1),
      bust:g.pur.bust,collisions:g.collisions,minGap:+minGap.toFixed(2),peak:+peak.toFixed(1),
      stepLoss:+speedLoss.toFixed(2),slow:+slow.toFixed(1),waited:+waited.toFixed(1),
      pressure:+pressure.toFixed(1),difficulty,exposed:+exposed.toFixed(2),
      rising:+rising.toFixed(2),peakBust:+peakBust.toFixed(3),laps};
  } finally { Math.random = random; }
}

async function matrix(page,balance) {
  await page.evaluate(()=>window.__game.hold(true));
  const runs = [];
  const cases = balance
    ? ['easy','medium','extreme'].map(difficulty=>({difficulty,speed:24,seed:405}))
    : [24,37].map(speed=>({difficulty:'medium',speed,seed:7}));
  for (const [,label] of routes) for (const lane of [0,1,2]) for (const trial of cases) {
    const run = await page.evaluate(drive,{label,lane,seconds:220,...trial});
    runs.push(run);
    console.log(JSON.stringify(run));
  }
  writeFileSync(dir+'/'+tag+(balance ? '-balance.json' : '-matrix.json'),JSON.stringify(runs,null,2)+'\n');
  assert(runs.every(r=>r.finish),'at least one run did not finish in 220 s');
  return runs.length;
}

async function throughMenu(page) {
  const click = selector=>page.locator(selector).first().evaluate(b=>b.click());
  const shot = name=>page.screenshot({path:dir+'/'+tag+'-'+name+'.png',animations:'disabled'});
  const board = ()=>page.evaluate(()=>['tsu.bests.v2','tsu.runs.v1','tsu.best.survival'].map(k=>localStorage.getItem(k)));
  const original = await board();
  await page.evaluate(()=>{ window.__game.hold(true); window.__game.resize(); });
  const runs = [];
  for (const [key,name,goal] of routes) {
    await click('.mode-cell.pursuit > [role="radio"]');
    await click('.mp-loc');
    await click('.sp-tabs [data-part="chases"]');
    await click('[data-chase="'+name+'"]');
    await page.waitForFunction(()=>!window.__game.inAttract && !window.__game.over && !document.querySelector('.loadbar'));
    const start = await page.evaluate(()=>{
      const g = window.__game;
      g.hold(true);
      g.setCam('cockpit');
      return {name:g.streetChase?.route.name,distance:g.distance,v:g.phys.vx,count:g.traffic.cops.length};
    });
    assert.deepEqual(start,{name,distance:0,v:0,count:1});
    const approach = await page.evaluate(drive,{speed:37,lane:0,seconds:4});
    // Draw exactly one frame at four seconds without advancing simulation.
    await page.evaluate(()=>{
      const g = window.__game;
      g.testHold = true; g.paused=true; g.hudT=0; g.last=performance.now()-16;
      g.frame(performance.now()); g.hold(true);
    });
    await page.waitForTimeout(1600);
    await shot(key+'-start');
    const finish = await page.evaluate(drive,{speed:37,lane:0,seconds:216});
    console.log(name,JSON.stringify({start,approach,finish}));
    assert(finish.finish && finish.distance>=goal && finish.distance<goal+2);
    assert.equal(finish.collisions,0);
    const result = await page.locator('.panel.result').innerText();
    assert.match(result,/Escaped in Anaheim/i);
    assert.match(result,/Unranked/i);
    await page.waitForTimeout(1300);
    await shot(key+'-finish');
    assert.deepEqual(await board(),original);
    assert.equal(await page.evaluate(()=>window.__game.settings.start),'I-405 North');
    runs.push({name,start,approach,finish,result});
    await click('.panel.result .btn:last-child');
  }
  writeFileSync(dir+'/'+tag+'-chases.json',JSON.stringify(runs,null,2)+'\n');
  for (const run of runs) {
    const loss = Math.max(run.approach.stepLoss,run.finish.stepLoss);
    assert(loss<1.5,run.name+' lost '+loss+' m/s in 50 ms without a collision');
  }
}

try {
  const settings = {tile:'medium',style:'standard',quality:'low',time:'day',weather:'clear',start:'I-405 North'};
  const {page,errors} = await open({game,dpr:1,settings});
  page.setDefaultTimeout(90_000);
  await page.setViewportSize({width:375,height:812});
  const count = option==='--matrix' || option==='--balance' ? await matrix(page,option==='--balance') : 0;
  if (!count) await throughMenu(page);
  assert.deepEqual(errors,[]);
  console.log(count ? 'PASS '+count+' complete street chases' : 'PASS 2 street escapes, both unranked, no abrupt stops');
} finally { await close(); }
