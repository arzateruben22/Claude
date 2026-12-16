// node tests/anaheim-entries.mjs dist/top-speed-ultra.html
// Measure the exact simulation boundary separately from the timed I-5 drive.
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const game = process.argv[2] ?? 'dist/top-speed-ultra.html';
const exits = JSON.parse(readFileSync('src/data/anaheim/drive-exits.json','utf8'));
try {
  const {page,errors} = await open({game,dpr:1,settings:{quality:'low',style:'standard'}});
  const result = await page.evaluate(exits => {
    const g = window.__game;
    g.hold(true); g.attract=false; g.setPaused(true); g.mode='free'; g.traffic.cars.length=0;
    const rows = [];
    for (const [id,[,,end]] of Object.entries(exits)) {
      const r = g.net.paths[id], s = Math.min(r.end,end)-30;
      g.placeCar(r,s,0,22);
      const p = g.phys, a = {x:p.x,y:p.y,z:p.z,h:p.psi,v:p.vx};
      g.stream(100);
      if (!g.approach?.visible) throw Error('Missing preview on '+id);
      g.enterCity(a,+id);
      const dxz = Math.hypot(p.x-a.x,p.z-a.z), dy = Math.abs(p.y-a.y), dv = Math.abs(p.vx-a.v);
      const yaw = Math.abs(Math.atan2(Math.sin(p.psi-a.h),Math.cos(p.psi-a.h)));
      const name = g.path.label, count = g.city.active.size;
      g.simulate(1/120);
      rows.push({id,name,dxz,dy,yaw,dv,count,dyTick:Math.abs(p.y-a.y)});
      g.leaveCity();
    }
    return rows;
  },exits);
  console.log(JSON.stringify({result,errors},null,2));
  assert.deepEqual(errors,[]);
  assert.equal(result.length,22);
  for (const id of [339,1016]) assert(!(id in exits),'CA-22 must use its tested freeway return');
  for (const row of result) {
    assert.equal(row.count,25);
    assert.equal(row.dxz+row.dy+row.yaw+row.dv,0,'pose or speed reset on exit '+row.id);
    assert(row.dyTick<0.01,'height step on exit '+row.id);
  }
} finally { await close(); }
