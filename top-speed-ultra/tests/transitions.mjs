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
  const time=process.argv.find(a=>a.startsWith('--time='))?.slice(7)||'day';   // (--time=live: with the game's clock running)
  const width=process.argv.includes('--wide')?1440:375;
  const game=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.env.GAME_HTML||'dist/top-speed-ultra.html';
  const {page,errors}=await open({game,dpr:1,settings:{quality,style,density:'moderate',time}});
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
      // (from where the run stands, up to speed by itself: the journey's guard lets nothing place the car, and stays in force)
      const place = g.placeCar, loading = g.ev.loading;
      g.setPaused(false); g.apLane = 2; g.traffic.reseed(12); g.traffic.fill(g.view());
      g.pur.t = 95; g.pur.heat = 4; g.pur.free = 99; g.chase.rules.waves = false; g.fastForward(9, {}, 60); g.chase.rules.waves = true;      // (its lane follower knows no way round a roadblock)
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
      g.placeCar = place; g.ev.loading = loading; pilot.over = g.over;
    }
    // The Golden Ribbon: up from the freeway, round, and the dive back into the chase, in the same unbroken drive: no pause, no
    // loading screen, nothing put anywhere, and no step of the car longer than its speed makes it, in all three directions.
    const ribbon = { taken: 0, back: 0, jump: 0, stops: 0, placed: 0, secs: 0, top: 0 };
    {
      const place = g.placeCar, loading = g.ev.loading, p = g.phys, rules = g.chase.rules, was = { waves: rules.waves, spikes: rules.spikes, jets: rules.jets };
      rules.waves = rules.spikes = rules.jets = false;                                                // (the lane follower knows no way round a roadblock)
      g.drops.ring.on = false; g.chase.setHeat(5); g.pur.heat = 5; g.pur.free = 99; g.traffic.reseed(12); g.traffic.fill(g.view()); g.fastForward(0.5, {}, 60);      // (then the ribbon keeps its own lane free, and the follower takes it)
      g.placeCar = function (...a) { ribbon.placed++; return place.apply(this, a); };
      g.ev.loading = (...a) => { ribbon.stops++; return loading(...a); };
      ribbon.came = g.loopNow(480); const y0 = p.y, clock = g.pur.t; g.apLane = g.loop.log.at(-1)?.lane ?? 1;
      for (let k = 0, after = 0; k < 120 * 70 && !g.over; k++) {
        const x = p.x, y = p.y, z = p.z, up = g.loop.riding;
        if (up) g.simulate(1 / 120); else g.fastForward(1 / 120 - 1e-7, {}, 70);
        if (g.loop.riding && !up) { ribbon.taken++; ribbon.t0 = g.pur.t; }
        if (up && !g.loop.riding) { ribbon.back++; ribbon.clock = g.pur.t - ribbon.t0; ribbon.off = Math.abs(p.d - g.path.laneCenter(g.apLane)); ribbon.heat = g.pur.heat; }
        if (g.loop.riding) { ribbon.secs += 1 / 120; ribbon.top = Math.max(ribbon.top, p.y - y0); }
        if (g.paused) ribbon.stops++;
        ribbon.jump = Math.max(ribbon.jump, Math.hypot(p.x - x, p.y - y, p.z - z) * 120 / Math.max(1, p.vx));
        if (ribbon.back && ++after > 120) break;
      }
      ribbon.end = g.loop.log.at(-1)?.end; g.placeCar = place; g.ev.loading = loading; Object.assign(rules, was); ribbon.over = g.over; ribbon.at = [Math.round(p.vx * 2.237), +p.d.toFixed(1), g.path.label, g.apLane]; g.drops.ring.on = true;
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
    // Cops & Robbers' Diamond Boulevard stash (step 7, 2026-12-22), here at the bay the direct start parked us beside:
    // a round as the Robber, Park, Get out, walk to the stash and take it, walk back, Drive on, the round still on; then
    // left. All inside the drive (the guard counts any loading screen, veil, fade or placement). The step out and back
    // runs on the game's own frame loop, so the fixture's hold is let go for this case and put back after it, and the
    // next round's side is put back, so everything below starts as it always has.
    const stashCase={};
    {
      const wasHeld=!g.raf; g.hold(false);
      const q=g.phys, pose0=[q.x,q.z,q.psi], said=[], toast=g.ev.toast;
      g.ev.toast=(m,k,pr)=>{said.push(m);return toast(m,k,pr);};
      for(let i=0;i<60&&q.vx>1;i++)g.fastForward(.05,{brake:1});   // (to a walking pace, as for Park in tests/anaheim-park.mjs)
      g.input.clear();
      stashCase.road=g.path.label; stashCase.v=+q.vx.toFixed(2); stashCase.paused=g.paused; stashCase.raf=!!g.raf; stashCase.lot=!!g.localVenue();
      g.tagFirst=0;
      stashCase.started=g.startTag();
      g.tag.bot.hold=1e9;                     // (the Cop held: this case is about the steps, not the chase)
      stashCase.parked=g.arriveVenue();
      for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
      stashCase.out=await g.getOut();
      const o=window.__onfoot, r=g.tag?.rules, st=r?.stash, home=o?.pos();
      if(o&&st){
        o.tap(st.x,st.z); o.sim(60,true);
        const cash=r.cash[0]; g.footForward(.05);
        stashCase.cash=r.cash[0]-cash; stashCase.extra=r.extra;
        o.tap(home.x,home.z); o.sim(60,true);
      }
      stashCase.back=await g.drive();
      for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
      stashCase.live=!!g.tag && !g.tag.result && g.tag.rules.stashTaken;
      stashCase.jump=Math.hypot(q.x-pose0[0],q.z-pose0[1]);
      g.endTag(); g.tagFirst=0;
      g.ev.toast=toast; stashCase.said=said.slice(-4);
      g.navigateTo('I-5 North');              // (Park cleared the street directions planned above: as they were)
      if(wasHeld)g.hold(true);
    }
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
    // Cops & Robbers in place (2026-12-21): a round started where you are on the street, played to its result, AGAIN, and
    // left, all inside the drive (the guard above counts any loading screen, veil, fade or placement). Real display ticks
    // run between the steps so the guard samples them.
    const ticks=async(n)=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);};
    const tagCase={};
    // (here: Diamond Boulevard's Lot 57, part of the arena; the computer's car comes in from the streets)
    g.navigateTo(null);
    tagCase.here=g.tagHere;
    const at=()=>[p.x,p.z], jump=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    let before=at();
    tagCase.started=g.startTag();
    tagCase.startJump=jump(before,at());
    await ticks(3);
    g.fastForward(5,{throttle:.4});
    await ticks(2);
    tagCase.live=!!g.tag; tagCase.auto=g.autoDrive; tagCase.road=g.path.label;
    if(g.tag){g.tag.rules.t=89.95; g.fastForward(.2,{brake:1});}
    tagCase.result=!!g.tagState()?.result;
    await ticks(2);
    before=at();
    tagCase.again=g.tagAgain();
    tagCase.againJump=jump(before,at());
    tagCase.role=g.tagState()?.role;
    await ticks(3);
    g.fastForward(2,{throttle:.4});
    before=at();
    g.endTag();
    tagCase.exitJump=jump(before,at());
    tagCase.after=g.tagState()===null && g.mode==='free' && !!g.city;
    await ticks(3);
    g.leaveCity();
    g.enterPath(g.findMain('I-5 North'), 100, 0);
    g.profile.add = add;
    return { pilot,ribbon,tagCase,stashCase,counts,refused,travel,strip,contact, clean, cards, entered, local, logged, guided, grants, returned: !g.inAnaheim };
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
  assert.deepEqual([info.ribbon.came, info.ribbon.taken, info.ribbon.back, info.ribbon.end, info.ribbon.stops, info.ribbon.placed, info.ribbon.over, info.ribbon.heat], [true, 1, 1, 'landed', 0, 0, false, 5], 'the Golden Ribbon takes the car up and brings it back in one drive, still at Heat 5 ' + JSON.stringify(info.ribbon));
  assert.ok(info.ribbon.jump < 1.2 && info.ribbon.secs > 26 && info.ribbon.secs < 40 && info.ribbon.top > 150 && info.ribbon.off < 1.2 && Math.abs(info.ribbon.clock) < 0.02, 'no jump from one step to the next, up, round and down; the lane it left; the chase clock waited');
  assert.equal(info.contact, 0, 'contact must invalidate the pass in this tick');
  assert.equal(info.clean, 1, 'a clean car can score exactly once');
  assert.deepEqual(info.cards, [], 'a delayed end card belongs to its own run');
  assert.ok(info.entered && info.returned);
  assert.ok(info.guided, 'Go to from a street plans street directions and leaves the car where it is');
  assert.equal(info.logged, false, 'a city street is not a freeway');
  assert.deepEqual(info.grants, [], 'a return from a city is not a freeway interchange');
  const tc=info.tagCase;
  assert.ok(tc.here && tc.started && tc.result && tc.again && tc.role==='cop' && tc.after, 'Cops & Robbers in place, to its result, AGAIN and out: '+JSON.stringify(tc));
  assert.ok(tc.startJump<1 && tc.againJump<1 && tc.exitJump<1, 'no move of the car at the start, AGAIN or the exit: '+JSON.stringify(tc));
  const sc=info.stashCase;
  assert.ok(sc.started && sc.parked && sc.out && sc.cash===500 && sc.extra===15 && sc.back && sc.live && sc.jump<.02, 'Cops & Robbers\' stash: park, get out, take it, Drive on, in one drive: '+JSON.stringify(sc));
  console.log('PASS transitions');
} finally { await close(); }
