// node control/gfx/finish-2026-12-13/approach.mjs frozen.html before [high after.html [settled|reverse]]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
const [game, tag, quality='low', compare, focus] = process.argv.slice(2);
const out = process.env.CAPTURE_DIR ?? 'tests/out/finish';
mkdirSync(out,{recursive:true});
const exits = JSON.parse(readFileSync('src/data/anaheim/drive-exits.json','utf8'));
async function load(game) {
  const state = await open({game, landscape:true, dpr:1,
    settings:{quality,style:'standard',adaptive:false,qualityChosen:true,density:'moderate',time:'day',weather:'clear'}});
  await state.page.evaluate(()=>{
    const g=window.__game;
    g.hold(true); g.attract=false; g.mode='free'; g.setPaused(true);
  });
  return state;
}
async function measure(page) {
  return page.evaluate(()=>{
    const g=window.__game, gl=g.renderer.getContext(), pixel=new Uint8Array(4), t=performance.now();
    g.draw(1000,0);
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(gl.isContextLost()) throw Error('Lost WebGL context');
    return Math.round(performance.now()-t);
  });
}
try {
  const runs=[await load(game)];
  if (compare && compare!=='-') runs.push(await load(compare));
  const settled = focus==='settled' && quality==='high';
  const release=quality==='low' && focus==='release';
  const shots=release ? [[124,8.98,'day'],[124,9.02,'day'],[124,8.98,'night'],[124,9.02,'night'],
      [149,8.98,'day'],[149,9.02,'day'],[209,8.98,'day'],[209,9.02,'day']] : settled ? [[124,12,'day']] : quality==='ultra' ? [[124,-.02,'day'],[124,.02,'day'],[124,12,'day']] : quality==='high' ? [[124, -16,'day'],[124, -.02,'day'],[124,.02,'day'],[124,12,'day']] :
    [[124,-.02,'day'],[124,.02,'day'],
      [124,-.02,'night'],[124,.02,'night'],[209,-.02,'day'],[209,.02,'day'],[149,-.02,'day'],[149,.02,'day']];
  for(const [id,delta,time] of shots){
    for (const {page} of runs) {
      const {image,...result} = await page.evaluate(({id,t,delta,time,release})=>{
        const g=window.__game, p=g.phys, r=g.net.paths[id], s=Math.min(t,r.end)-30;
        g.leaveCity(); g.setCam('chase');
        g.env.set(time,'clear',true);
        g.placeCar(r,Math.max(0,s-130),0,10); g.traffic.reseed(7); g.traffic.fill(g.view());
        for(let i=0;i<5;i++)g.stream(600);
        for(let d=-126;d<Math.min(0,delta);d+=4) {
          if(s+d<0) continue;
          g.placeCar(r,s+d,0,10); g.stream(2);
        }
        g.placeCar(r,s+(release ? 0.02 : delta),0,10); g.stream(300);
        if(delta>0)g.enterCity({x:p.x,z:p.z,h:p.psi},id);
        if (release) {
          const e=g.city.graph.entry;
          g.placeCar(e.path(),e.arrival.station+delta,0,10);
          g.stream(25);
          if (!!g.approach !== (delta<9)) throw Error('Camera release mismatch '+id+' at '+delta);
        }
        if(g.city)g.city.traffic.step(0,g.city.time,g.traffic.cars,p.x,p.z,g.traffic.level.perKmLane);
        g.stream(300);g.env.set(time,'clear',true);g.weatherTick(0);g.env.flushEnv();
        g.car.update(0,1,p,false,0,g.path);
        const c=g.camera, pos=g.car.root.position, sn=Math.sin(p.psi),cs=Math.cos(p.psi);
        c.position.set(pos.x-6*sn,p.y+2.8,pos.z-6*cs);
        c.up.set(0,1,0); c.lookAt(pos.x+sn*32,p.y+0.6,pos.z+cs*32);
        c.fov=58;c.updateProjectionMatrix();
        g.traffic.render(1,0,g.car.root.position,g.aoTrafficNear,g.trafficCamera);
        g.env.follow(pos,c,0,0,g.carVel.set(0,0,0));
        const gl=g.renderer.getContext(),t0=performance.now(); g.draw(1000,0);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        if(gl.isContextLost())throw Error('Lost WebGL context');
        return {id,delta,time,x:p.x,y:p.y,z:p.z,city:!!g.city, traffic:g.traffic.cars.length, edges:[(g.city??g.approach?.city)?.graph.entry?.openLeft,(g.city??g.approach?.city)?.graph.entry?.openRight],preview:g.approach?.cars?.length,
          calls:g.perfCalls,tri:g.perfTris,ms:Math.round(performance.now()-t0), image:gl.canvas.toDataURL('image/png')};
      },{id,t:exits[id][2],delta,time,release});
      console.log(JSON.stringify(result));
      const prefix=page===runs[0].page ? tag : focus==='reverse' ? 'original-repeat' : 'after';
      writeFileSync(out+'/'+prefix+'-'+quality+'-'+id+'-'+time+'-'+delta+'.png',Buffer.from(image.split(',')[1],'base64'));
    }
    if (runs.length===2) {
      const ms=[[],[]];
      for (let i=0;i<(settled ? 34 : focus==='reverse' ? 14 : 8);i++) {
        for (const j of [i%2,1-i%2]) {
          const value=await measure(runs[j].page);
          if (i>=2) ms[j].push(value);
        }
      }
      console.log('ramp'+delta, JSON.stringify(ms));
    }
  }
  for(const {errors} of runs) assert.deepEqual(errors,[]);
} finally { await close(); }
