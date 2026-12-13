// Drive the last 12 m of each mapped approach. Chase needs a short road
// behind the car, while the driver's seat can release the highway at once.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {open,close} from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const exits=JSON.parse(readFileSync('src/data/anaheim/drive-exits.json'));
try {
  const {page,errors}=await open({game:process.argv[2]??'dist/top-speed-ultra.html',dpr:1,
    settings:{quality:'low',style:'standard',adaptive:false}});
  const rows=await page.evaluate(exits=>{
    const g=window.__game, p=g.phys, rows=[];
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);
    Object.assign(g.input.c,{throttle:0,brake:0,steer:0});
    for (const [id,[,,end]] of Object.entries(exits)) {
      if (+id===339 || +id===1016) continue;
      const r=g.net.paths[id], s=Math.min(end,r.end)-30;
      for (const cam of ['chase','cockpit']) {
        g.leaveCity();g.setCam(cam);
        // Stream from upstream so the last terrain origin differs from the cut.
        g.placeCar(r,Math.max(0,s-106),0,12);g.stream(300);
        g.placeCar(r,Math.max(0,s-95),0,12);g.stream(300);
        g.placeCar(r,s-12,0,12);
        g.stream(300);
        g.placeCar(r,s-0.04,0,12);g.stream(25);
        const v=g.approach;
        if (!v?.visible) throw Error('No approach '+id);
        g.simulate(1/120);g.stream(25);
        const held=g.approach===v && v.joined && g.renderer.localClippingEnabled;
        // Move along the actual entry spline, first under the rear camera
        // and then beyond it. The same 25-tile district remains in use.
        const link=g.path, at=p.s;
        g.placeCar(link,at+4,0,12);g.stream(25);
        const mid=g.approach===v && v.joined && g.renderer.localClippingEnabled;
        g.placeCar(link,at+11,0,12);g.stream(25);
        const released=g.city===v.city && !g.approach && !g.renderer.localClippingEnabled &&
          !g.traffic.rampView && g.city.ready;
        rows.push({id,cam,held,mid,released,sea:g.terrain.sea.visible});
      }
    }
    return rows;
  },exits);
  const chase=rows.filter(r=>r.cam==='chase' && r.held && r.mid);
  const inside=rows.filter(r=>r.cam==='cockpit' && !r.held && !r.mid);
  const released=rows.filter(r=>r.released);
  console.log('Chase retained',chase.length,'cockpit immediate',inside.length,'released',released.length);
  console.log('Pacific visible after release',rows.filter(r=>r.sea).length);
  assert.deepEqual(errors,[]);
  assert.equal(rows.length,30);
  assert.equal(chase.length,15);
  assert.equal(inside.length,15);
  assert.equal(released.length,30);
  assert.deepEqual(rows.filter(r=>!r.sea).map(r=>r.id+'/'+r.cam),[], 'Freeway ocean left hidden');
} finally {await close();}
