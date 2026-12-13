// node control/gfx/return-2026-12-13/pursuit/braking.mjs path/to/top-speed-ultra.html
// Late starts deliberately inside the normal braking distance. For full drives
// without any placement or clock edits use tests/anaheim-pursuit.mjs --matrix.
import assert from 'node:assert/strict';
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';

try {
  const {page,errors} = await open({game:process.argv[2], dpr:1, settings:{style:'standard', quality:'low', time:'day'}});
  await page.setViewportSize({width:375,height:812});
  const rows = await page.evaluate(async () => {
    const g = window.__game, rows = [];
    g.hold(true);
    await g.start('survival','Anaheim: Platinum Triangle','medium',{explicitStart:true});
    g.hold(true);
    g.skipIntro();
    const p = g.phys, graph = g.city.graph;
    for (const name of ['Katella','Harbor']) for (const approach of [105,35,20,10]) {
      for (const speed of [16,21,28,32,38]) {
        const end = graph.links[name==='Harbor' ? 34 : 667].path();
        const line = end.len-18-2.5;
        const path = line < approach ? graph.links[33].path() : end;
        const offset = path === end ? 0 : path.len;
        g.traffic.cars.length = g.traffic.cops.length = 0;
        g.city.time = 18;
        g.distance = 0; // independent trials must not add up to a route finish
        g.path = path;
        p.placeAt(path,offset+line-approach,path.laneCenter(1),speed);
        const collisions = g.collisions;
        let peak = 0, clamp = 0, gap, steps = 0;
        do {
          const before = p.vx;
          g.fastForward(1/120-1e-7,{throttle:1,brake:0,steer:0});
          gap = (g.path===end ? 0 : offset)+line-p.s;
          if (before>0.1 && Math.abs(gap)<1e-6 && p.vx===0) clamp++;
          peak = Math.max(peak,before-p.vx);
          steps++;
        } while (p.vx>0.05 && steps < 13*120 && !g.over);
        rows.push([name,approach,speed,steps,clamp,+peak.toFixed(3),+gap.toFixed(3),g.collisions-collisions,!!g.over]);
      }
    }
    return rows;
  });
  console.log('street,approach_m,speed_mps,steps,moving_guard,peak_loss_mps,gap_m,collisions,ended');
  for (const row of rows) console.log(row.join(','));
  assert.deepEqual(errors,[]);
  assert(rows.every(r=>r[3]<13*120 && r[6]>=0 && r[6]<1 && !r[7] && !r[8]));
} finally { await close(); }
