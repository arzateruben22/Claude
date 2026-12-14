// node tests/anaheim.mjs tests/out/anaheim/after/top-speed-ultra.html after
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const [game = 'dist/top-speed-ultra.html', tag = 'after'] = process.argv.slice(2);
const out = 'tests/out/anaheim';
mkdirSync(out, { recursive: true });
try {
  const { page, errors } = await open({ game, dpr: 1, settings: { quality: 'low', style: 'standard' } });
  page.on('console', msg => {
    if (msg.type() === 'error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(msg.text())) errors.push(msg.text());
  });
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true);
    g.attract = false;
    g.setPaused(true);
    g.setCam('chase');
    g.traffic.cars.length = 0;
    const r = g.net.paths[124]; // I-5 northbound, Katella
    g.placeCar(r, r.end - 46, 0, 10);
    for (let i = 0; i < 10; i++) g.stream(500);
  });
  const snap = async (name, city, widths = [375,1440]) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 810 });
      for (const time of ['day', 'night']) {
        const { img, ...proof } = await page.evaluate(({ time, city }) => {
          const g = window.__game, p = g.phys;
          g.resize();
          g.env.set(time, 'clear', true);
          g.env.flushEnv();
          g.stream(500);
          const sn = Math.sin(p.psi), cs = Math.cos(p.psi);
          g.car.update(0, 1, p, false, 0, g.path);
          g.traffic.render(1, 0, g.car.root.position, false);
          const c = g.camera, x = city ? g.car.root.position.x : p.x - Math.round(p.x), z = city ? g.car.root.position.z : p.z - Math.round(p.z);
          c.position.set(x - sn * 8, p.y + 3.5, z - cs * 8);
          c.up.set(0, 1, 0);
          c.lookAt(x + sn * 33, p.y + 0.5, z + cs * 33);
          c.fov = 58;
          c.updateProjectionMatrix();
          g.env.follow(g.car.root.position, c, 0, 0, g.carVel.set(0, 0, 0));
          g.draw(1000, 0);
          const gl = g.renderer.getContext();
          if (gl.isContextLost()) throw Error('Lost context');
          return { x: p.x, z: p.z, path: g.path.label, district: !!g.city, calls: g.perfCalls,
            tris: g.perfTris, gpu: g.renderer.info.memory, img: gl.canvas.toDataURL('image/png') };
        }, { time, city });
        const file = out + '/' + tag + '-' + name + '-' + width + '-' + time + '.png';
        writeFileSync(file, Buffer.from(img.split(',')[1], 'base64'));
        console.log(file, JSON.stringify(proof));
        assert.equal(proof.district, city);
      }
    }
  };
  await snap('exit', false);
  console.log('Leaving exit', await page.evaluate(() => {
    const g = window.__game;
    g.mode = 'free';
    g.setPaused(false);
    g.fastForward(3, {}, 10);
    g.setPaused(true);
    return [g.path.id, g.path.label, g.phys.x, g.phys.z, !!g.city];
  }));
  if (tag !== 'before') {
    await snap('katella', true);
    for (const [name,label] of [['harbor','Harbor Blvd'], ['platinum','Platinum Triangle'], ['lot','Diamond Boulevard']]) {
      const start = await page.evaluate(async label => {
        const g = window.__game;
        await g.start('free','Anaheim: ' + label);
        g.fastForward(0.25); g.setPaused(true);
        return { label:g.path.label, x:g.phys.x, z:g.phys.z, parked:g.localVenue()?.venue.name,
          cars:g.traffic.cars.length, tiles:g.city?.active.size };
      }, label);
      console.log('Spawn',label,start);
      assert.equal(start.tiles,25);
      assert(start.cars>0);
      if (name === 'lot') assert.equal(start.parked,'Diamond Boulevard');
      await snap(name,true,[375]);
    }
    const back = await page.evaluate(() => {
      const g = window.__game;
      const p=g.phys, start=[p.x,p.z,p.psi,p.vx,g.path.id];
      const ok=g.navigateTo('I-5 North');
      const legs=g.streetRoute?.legs, chosen=legs?.at(-1)?.path;
      const entry=chosen && g.city.graph.links[(-chosen.id-1)>>1].departure;
      const cv=document.createElement('canvas');
      g.drawMap(cv);
      const route=g.routeName, points=g.routeDrawn, auto=g.setAutoDrive(true);
      const linked=entry && !!g.net.route(entry.ramp,entry.station,g.net.mains.find(m=>m.label===route));
      const cancelled=g.navigateTo(null) && !g.streetRoute && !g.routeName;
      return {ok,street:g.inAnaheim,start,after:[p.x,p.z,p.psi,p.vx,g.path.id],route,legs:legs?.length,
        leads:entry?.ramp.label,linked,points,auto,cancelled};
    });
    console.log('Return', back);
    // Go to used to place the car on a ramp. Now the driver must take it.
    assert(back.ok && back.street && back.legs>2 && back.leads==='I-5 North');
    assert(back.linked && back.route==='I-5 North' && back.points>0);
    assert.deepEqual(back.after,back.start);
    assert(!back.auto && back.cancelled);
    const join=await page.evaluate(() => {
      const g=window.__game, p=g.phys;
      g.navigateTo('I-5 North');
      const chosen=g.streetRoute.legs.at(-1).path;
      const {ramp,station}=g.city.graph.links[(-chosen.id-1)>>1].departure;
      // Isolate the exact transfer tick as in anaheim-return.mjs, this
      // time with a real destination and the freeway navigator attached.
      const a=ramp.at(station-0.04,0),q=g.city.graph.locate(a.x,a.z,a.h);
      g.placeCar(q.path,q.s,0,12);
      p.x=p.px=a.x; p.z=p.pz=a.z; p.psi=p.ppsi=a.h; p.d=q.d;
      Object.assign(g.input.c,{throttle:0,brake:0,steer:0});
      g.updateDeparture(); g.stream(100);
      g.simulate(1/120); g.stream(1);
      const joined=!g.city && !g.streetRoute && g.path===ramp;
      const travel=Math.hypot(p.x-a.x,p.z-a.z),to=g.routeName;
      const auto=g.setAutoDrive(true);
      let t=0;
      while(t<90 && g.routeTarget) { g.fastForward(0.5); t+=0.5; }
      return {joined,travel,to,auto,t,arrived:g.path.label,clear:!g.routeName && !g.autoDriving};
    });
    console.log('Routed transfer',join);
    assert(join.joined && join.travel>0.098 && join.travel<0.102);
    assert(join.to==='I-5 North' && join.auto && join.arrived===join.to && join.clear);
  }
  assert.deepEqual(errors, []);
} finally { await close(); }
