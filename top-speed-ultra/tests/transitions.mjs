// node tests/transitions.mjs dist/top-speed-ultra.html
// Stage a pass and a follow-up contact inside one real simulation tick, then
// exercise the Anaheim / freeway handoff in the same isolated browser profile.
import {guardJourney} from './one-drive-guard.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

try {
  const quality=process.argv.find(a=>a.startsWith('--quality='))?.slice(10)||'low';
  const style=process.argv.find(a=>a.startsWith('--style='))?.slice(8)||(quality==='low'?'retro':'standard');
  const width=process.argv.includes('--wide')?1440:375;
  const game=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.GAME_HTML||'dist/top-speed-ultra.html';
  const {page,errors}=await open({game,dpr:1,settings:{quality,style,density:'moderate'}});
  await page.setViewportSize({width,height:width===375?780:810});
  console.log('Preset',quality,style,width);
  // The boot screen can still be leaving after the menu has mounted.
  // Finish each of the two explicit test starts before sending play input.
  await page.waitForFunction(()=>!document.querySelector('.loading-screen,.loadbar'),null,{timeout:900000});
  await page.evaluate(guardJourney,{menuStarts:2});
  const {strip,...info} = await page.evaluate(async ({width,quality,style}) => {
    const g = window.__game;
    g.hold(true);
    await g.start('survival', 'I-405 North');
    const t = g.traffic, step = t.step, collide = t.collide, car = { ...t.cars[0], cls: 0, touched: -99, v: 16 };
    // Traffic.step(dt, player, time, passes) fills the caller's reused array; fill it here too (and return it).
    const pass = (_dt, _player, _time, out = []) => { out.length = 0; out.push({ car, clean: true, close: true, gap: 0.5, rel: 12 }); return out; };
    t.step = pass;
    // The collision phase runs after the pass report, before points are banked.
    t.collide = () => { t.bump(car, 1, g.time); return 0; };
    const n = g.overtakes;
    g.simulate(1 / 120);
    const contact = g.overtakes - n;
    t.collide = () => 0;
    car.touched = -99;
    g.simulate(1 / 120);
    g.simulate(1 / 120);
    const clean = g.overtakes - n - contact;
    t.step = step; t.collide = collide;
    // Pursuit's Autopilot: its ring driven through takes the wheel, and ten seconds later gives it back, in one unbroken
    // drive: no pause, no loading screen, no jump of the car from one step to the next, nothing put anywhere.
    const pilot = { taken: 0, back: 0, jump: 0, stops: 0, placed: 0, secs: 0 };
    {
      const m = g.findMain('CA-91 East'), place = g.placeCar, loading = g.ev.loading;
      g.setPaused(false); g.placeCar(m, 5200, 2, 60); g.apLane = 2; g.traffic.reseed(12); g.traffic.fill(g.view());
      g.pur.t = 95; g.pur.heat = 4; g.pur.free = 99; g.fastForward(1, {}, 60);
      g.placeCar = function (...a) { pilot.placed++; return place.apply(this, a); };
      g.ev.loading = (...a) => { pilot.stops++; return loading(...a); };
      const p = g.phys; g.drops.ring.on = true; g.drops.ring.put(g.path, p.s + 90, g.path.laneOf(p.d), 90);
      for (let k = 0; k < 120 * 20 && !g.over; k++) {
        const x = p.x, z = p.z, was = g.pilot.on;
        g.fastForward(1 / 120 - 1e-7, {}, was || pilot.back ? 0 : 60);
        if (g.pilot.on && !was) pilot.taken++;
        if (was && !g.pilot.on) pilot.back++;
        if (g.pilot.on) pilot.secs += 1 / 120;
        if (g.paused) pilot.stops++;
        pilot.jump = Math.max(pilot.jump, Math.hypot(p.x - x, p.z - z) * 120 / Math.max(1, p.vx));
        if (pilot.back && ++pilot.after > 60) break;
        pilot.after ??= 0;
      }
      delete g.placeCar; g.ev.loading = loading; pilot.over = g.over;
    }
    // An immediate mode change during the 1.2 s result transition must
    // never deliver the previous run's card over a live Free Drive.
    const cards = [], over = g.ev.over;
    g.ev.over = card => cards.push(card.mode);
    g.endRun('Busted');
    await g.start('free', 'Anaheim: '+g.venues[0], null, { explicitStart: true });
    await new Promise(resolve => setTimeout(resolve, 1500));
    g.ev.over = over;
    const entered = g.inAnaheim, local = g.path.label, logged = g.visited.has(local);
    const grants = [], add = g.profile.add;
    g.profile.add = function (v) { if (v.interchange) grants.push(v); return add.call(this, v); };
    // (round 3, codex/r3-entries: Go to from the streets now gives street directions to a real ramp and never moves
    // the car; before, it jumped onto the ramp. The return is then made by leaving the city as a departure does.)
    const placed = [g.phys.x, g.phys.z];
    const guided = g.navigateTo('I-5 North') && !!g.streetRoute && g.inAnaheim && g.phys.x === placed[0] && g.phys.z === placed[1];
    // Drive through the navigation requests. Capture inside the draw callback
    // while the WebGL buffer is still valid, on successive real display ticks.
    await g.warmIdle();
    if(g.settings.quality!==quality || g.settings.style!==style)throw Error('Incorrect rendering preset');
    const film=document.createElement('canvas'), w=width===375?128:232;
    film.width=w*6; film.height=Math.round(w*innerHeight/innerWidth);
    const ctx=film.getContext('2d',{willReadFrequently:true}), p=g.phys;
    const counts=[],refused=[];
    g.setCovered(false);g.setPaused(false);g.setCam('cockpit');g.camBlend=1;
    g.fastForward(.4,{throttle:.55});
    const initial=[p.x,p.z];
    const pose=()=>[p.x,p.y,p.z,p.psi,p.vx,p.s,p.d];
    const draw=g.draw;
    let prior;
    try{
      g.draw=function(...args){
        draw.apply(this,args);
        ctx.drawImage(g.renderer.domElement,counts.length*w,0,w,film.height);
      };
      for(let i=0;i<6;i++){
        await new Promise(requestAnimationFrame);
        if(i===2 || i===4){
          const dest=i===2?'CA-73 North':'CA-261 North',before=pose(),route=g.streetRoute;
          if(g.navigateTo(dest) || g.streetRoute!==route || !g.city || pose().some((v,k)=>v!==before[k]))
            throw Error('Unreachable destination moved car or replaced route: '+dest);
          refused.push(dest);
        }
        const dt=1/30;
        g.fastForward(dt,{throttle:.45});g.stream(1);
        g.car.update(dt,1,p,false,g.time,g.path);g.updateCamera(dt);g.camera.updateMatrixWorld(true);
        g.traffic.render(1,g.time,g.car.root.position,g.aoTrafficNear,g.trafficCamera);
        g.draw(performance.now(),dt);
        const pixels=ctx.getImageData(i*w,0,w,film.height).data;
        let bright=0,delta=0;
        for(let k=0;k<pixels.length;k+=4){
          if(pixels[k]+pixels[k+1]+pixels[k+2]>90)bright++;
          if(prior)delta+=Math.abs(prior[k]-pixels[k]);
        }
        if(bright<pixels.length/80 || (prior && delta<=100))throw Error('Blank or repeated navigation frame '+i);
        prior=pixels;
        counts.push(g.traffic.cars.length);
      }
    }finally{g.draw=draw;}
    const travel=Math.hypot(p.x-initial[0],p.z-initial[1]);
    const strip=film.toDataURL('image/jpeg',.8).split(',')[1];
    g.leaveCity();
    g.enterPath(g.findMain('I-5 North'), 100, 0);
    g.profile.add = add;
    return { pilot,counts,refused,travel,strip,contact, clean, cards, entered, local, logged, guided, grants, returned: !g.inAnaheim };
  },{width,quality,style});
  const dir=process.env.PARK_OUT || 'tests/out/drive-'+quality+'-'+width;
  mkdirSync(dir,{recursive:true});writeFileSync(dir+'/navigation.jpg',Buffer.from(strip,'base64'));
  const journey=await page.evaluate(()=>window.driveWatch());
  console.log(JSON.stringify({ ...info, errors, journey }));
  assert.equal(journey.starts,2,'the two fixture starts are the only landings');
  assert.deepEqual(errors, []);
  assert.ok(journey.frames>=6 && info.counts.length===6 && Math.min(...info.counts)>0 && info.travel>.01,'six moving frames in traffic');
  assert.equal(info.refused.length,2);
  assert.deepEqual([info.pilot.taken, info.pilot.back, info.pilot.stops, info.pilot.placed, info.pilot.over], [1, 1, 0, 0, false], 'the Autopilot takes the wheel and gives it back in one drive');
  assert.ok(info.pilot.jump < 1.2 && info.pilot.secs >= 9.9 && info.pilot.secs < 11.6, 'no jump from one step to the next, for its ten seconds');
  assert.equal(info.contact, 0, 'contact must invalidate the pass in this tick');
  assert.equal(info.clean, 1, 'a clean car can score exactly once');
  assert.deepEqual(info.cards, [], 'a delayed end card belongs to its own run');
  assert.ok(info.entered && info.returned);
  assert.ok(info.guided, 'Go to from a street plans street directions and leaves the car where it is');
  assert.equal(info.logged, false, 'a city street is not a freeway');
  assert.deepEqual(info.grants, [], 'a return from a city is not a freeway interchange');
  console.log('PASS transitions');
} finally { await close(); }
