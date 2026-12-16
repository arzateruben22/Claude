// node tests/anaheim-rear-views.mjs path/to/top-speed-ultra.html [--baseline]
// Frozen shots use the mapped lane after a real 120 Hz transfer. This isolates
// rear visibility from steering error. The continuous drives are a separate test.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const game=process.argv[2]??'dist/top-speed-ultra.html';
const baseline=process.argv.includes('--baseline');
const out='tests/out/r3/rear/'+(baseline?'base':'entries');
mkdirSync(out,{recursive:true});
try {
  const {page,errors}=await open({game,dpr:1,settings:{quality:'ultra',style:'standard',density:'none'}});
  await page.evaluate(async()=>{
    const g=window.__game;
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);g.setCam('chase');
    if(g.settings.quality!=='ultra') g.updateSettings({...g.settings,quality:'ultra',adaptive:false});
    await g.warmIdle();
  });
  for (const id of [944,384]) {
    const width=id===944?375:1440;
    await page.setViewportSize({width,height:width===375?812:810});
    const {img,...row}=await page.evaluate(id=>{
      const g=window.__game,p=g.phys,r=g.net.paths[id],inbound=id===384;
      g.leaveCity();g.setRoute(null);g.traffic.clear();g.traffic.reseed(7);g.resize();
      g.env.set(inbound?'night':'day','clear',true);g.weatherTick(0);g.env.flushEnv();
      if(inbound){
        g.placeCar(r,17,0,12);g.stream(200);
        const station=g.approach.station;
        g.placeCar(r,station-0.04,0,12);g.stream(30);
      } else {
        g.enterCity(r.at(0,0));
        for(const s of [61,69.96]){
          const a=r.at(s,0),q=g.city.graph.locate(a.x,a.z,a.h);
          g.placeCar(q.path,q.s,0,12);
          p.x=p.px=a.x;p.z=p.pz=a.z;p.psi=p.ppsi=a.h;p.d=q.d;
          g.updateDeparture();g.stream(100);
        }
      }
      const v=g.approach??g.departure;
      g.simulate(1/120);g.stream(1);
      if(inbound!==!!g.city || !v?.joined) throw Error('missing transfer '+id);
      const anchor=v.anchor;
      if(inbound) {
        const graph=g.city.graph;
        // The exit splits Harbor at the true ramp terminal. Look up its
        // outgoing carriageway independently of the baked link count.
        const next=graph.nodes.get(graph.entry.to).find(road=>road!==graph.entry && road.from===graph.entry.to);
        g.placeCar(next.path(),155,0,12);
      }
      else g.placeCar(r,260,0,12);
      const distance=Math.hypot(p.x-anchor.x,p.z-anchor.z);
      g.car.update(0,1,p,false,0,g.path);
      const c=g.camera,pos=g.car.root.position;
      c.position.set(pos.x,p.y+2.1,pos.z);c.up.set(0,1,0);
      c.lookAt(pos.x+anchor.x-p.x,anchor.y+0.5,pos.z+anchor.z-p.z);
      c.fov=40;c.updateProjectionMatrix();c.updateMatrixWorld(true);
      g.stream(1);
      g.traffic.render(1,0,pos,g.aoTrafficNear,c);
      g.env.follow(pos,c,0,0,g.carVel.set(0,0,0));g.draw(1000,0);
      const proof={id,distance,quality:g.settings.quality,active:!!g.traffic.rampView,
        pose:[p.x,p.y,p.z,...c.quaternion.toArray()],tiles:v.city.active.size,
        img:g.renderer.domElement.toDataURL()};
      g.leaveCity();
      if(g.renderer.localClippingEnabled||g.traffic.rampView||g.approach||g.departure||v.city.group.parent)
        throw Error('retained overlap '+id);
      return proof;
    },id);
    console.log(JSON.stringify(row));
    writeFileSync(out+'/'+id+'.png',Buffer.from(img.split(',')[1],'base64'));
    assert(row.distance>150 && row.distance<250 && row.pose.every(Number.isFinite));
    assert.equal(row.quality,'ultra');
    assert.equal(row.active,!baseline);
    if(row.active)assert.equal(row.tiles,25);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS both rear views and cleanup');
}finally{await close()}
