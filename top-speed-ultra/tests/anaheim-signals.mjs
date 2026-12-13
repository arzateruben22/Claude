// Probe a light that looks reachable at the current speed but may change
// while coasting or gently braking. Test each build in its own browser.
// node tests/anaheim-signals.mjs path/to/top-speed-ultra.html > signals.csv
import assert from 'node:assert/strict';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

try {
  const {page,errors} = await open({game:process.argv[2], dpr:1, settings:{style:'standard', quality:'low', time:'day'}});
  await page.setViewportSize({width:375,height:812});
  const rows = await page.evaluate(async () => {
    const g = window.__game, rows = [];
    g.hold(true);
    await g.start('survival','Anaheim: Platinum Triangle','medium',{explicitStart:true});
    g.hold(true);
    g.skipIntro();
    const p = g.phys, graph = g.city.graph, chase = g.streetChase;
    // Isolate the light and tyres. tests/anaheim-pursuit.mjs drives the
    // same streets from rest with traffic and a live patrol.
    g.traffic.cars.length = g.traffic.cops.length = 0;
    g.traffic.level = {...g.traffic.level,perKmLane:0};
    g.pur.spawnT = Infinity;
    for (const street of ['Katella','Harbor']) {
      const end = graph.links[street==='Harbor' ? 34 : 667].path();
      const start = street==='Harbor' ? graph.links[33].path() : end;
      const line = end.len-18-2.5;
      const offset = start===end ? 0 : start.len;
      for (const speed of [28,32,38]) for (const brake of [0,0.1,0.2]) for (let j=0;j<=20;j++) {
        // At constant speed the car reaches the line 0–1 s before amber.
        // Advance whole cycles between cases to clear pull-away grace.
        const margin = j*0.05, amber = rows.length*36+14;
        g.city.time = amber-105/speed-margin;
        g.distance = 0;
        g.path = start;
        p.placeAt(start,offset+line-105,start.laneCenter(1),speed);
        let gap=105, peak=0, guard=0, cue=0, closed=0, steps=0;
        do {
          const v = p.vx, time = g.city.time, before = gap;
          g.fastForward(1/120-1e-7,{throttle:0,brake,steer:0});
          gap = (g.path===end ? 0 : offset)+line-p.s;
          if (v>0.1 && Math.abs(gap)<1e-6 && p.vx===0) guard++;
          if (time<amber && chase.waiting) throw Error('Green preview granted grace');
          if (time>=amber && gap<0) throw Error('Crossed during closure');
          if (!cue && chase.brakingFor>=0) cue = before;
          if (!closed && time>=amber) closed = before;
          peak = Math.max(peak,v-p.vx);
          steps++;
        } while (p.vx>0.05 && gap>=0 && steps<13*120 && !g.over);
        if (steps>=13*120 || g.over || g.collisions || g.path!==end) throw Error('Invalid approach');
        rows.push([street,speed,brake,margin.toFixed(2),cue.toFixed(2),closed.toFixed(2),guard,peak.toFixed(3),gap.toFixed(3)]);
      }
    }
    return rows;
  });
  console.log('street,speed_mps,brake,margin_s,cue_m,amber_m,moving_guard,peak_loss_mps,gap_m');
  for (const row of rows) console.log(row.join(','));
  assert.deepEqual(errors,[]);
  assert(rows.every(r=>!r[6] && +r[7]<0.18),'abrupt stop during a full approach');
} finally { await close(); }
