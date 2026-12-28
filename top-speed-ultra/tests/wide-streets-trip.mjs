// npm run build && node tests/wide-streets-trip.mjs [dist/top-speed-ultra.html] [--exits=1142,124,562,573]
// One continuous Free Drive per visit. Drive at 120 Hz and sample real cockpit
// renders at each boundary. anaheim-park separately checks every transition frame.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { guardJourney } from './one-drive-guard.mjs';

const game = process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? 'dist/top-speed-ultra.html';
const ends = JSON.parse(readFileSync('src/data/anaheim/drive-exits.json', 'utf8'));
const routes = {
  1142: [9, 0, 'lot57'], 562: [8, 0, 'lot57'],       // CA-57 south / north
  124: [0, 1, 'stoppage'], 573: [1, 1, 'stoppage'], // I-5 north / south
};
const exits = (process.argv.find(arg => arg.startsWith('--exits='))?.slice(8) ?? '1142,124').split(',').map(Number);

// This is the only placement, on the mainline before the split. Ask the game
// to choose the exit and drive the ramp as it does in routed Free Drive.
async function stage({ main, exit, index }) {
  const g = window.__game;
  await g.warmIdle();
  if (g.mode !== 'free' || g.paused || g.city) throw Error('Expected Free Drive on the freeway');
  g.hold(true);
  const road = g.net.paths[main], ramp = g.net.paths[exit];
  const fork = g.net.route(road, 0, ramp)[0];
  g.traffic.clear();
  g.traffic.reseed(7);
  g.placeCar(road, fork.s - 100, g.sideOf(road, fork) === 'R' ? road.lanes - 1 : 0, 17);
  g.setCam('cockpit', true);
  g.stream(300);
  g.traffic.fill(g.view());
  if (!g.navigateTo(g.venues[index]) || g.routeTarget !== ramp || !g.setAutoDrive(true))
    throw Error('GPS missed exit ' + exit);
}

function driveToLot({ exit, end, slot }) {
  const g = window.__game, p = g.phys, dt = 1 / 120;
  const canvas = g.renderer.domElement, parent = canvas.parentNode;
  const pose = () => [p.x, p.z, p.psi];
  const log = [];
  let steps = 0, metres = 0;
  function tick() {
    const x = p.x, z = p.z;
    g.time += dt;
    g.simulate(dt);
    const move = Math.hypot(p.x - x, p.z - z);
    if (!(move < 0.5) || g.venue() || g.paused || g.over || g.inAttract)
      throw Error('Interrupted drive on ' + g.path.label + ' after ' + steps + ' ticks, moved ' + move);
    if (p.grinding)
      throw Error('Contact on ' + g.path.label + ' at ' + p.s);
    metres += move;
    if (++steps % 12 === 0) g.stream(2);
  }

  // Like anaheim-drivethrough, render the streamed geometry and moving
  // traffic in place. Check the actual pixels before the GPU discards them.
  function render(where) {
    g.stream(25);
    g.car.update(4*dt, 1, p, false, g.time, g.path);
    g.updateCamera(4*dt);
    g.camera.updateMatrixWorld(true);
    const root = g.car.root.position;
    g.traffic.render(1, g.time, root, g.aoTrafficNear, g.trafficCamera);
    g.weatherTick(4*dt);
    g.env.follow(root, g.camera, g.time, 4*dt, g.carVel.set(p.vx*Math.sin(p.psi), 0, p.vx*Math.cos(p.psi)));
    g.draw(performance.now(), 4*dt);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(canvas, 0, 0, 16, 32);
    const rgb = ctx.getImageData(0, 0, 16, 32).data.filter((_, i) => i % 4 !== 3);
    if (g.renderer.getContext().isContextLost() || !g.perfCalls || !g.perfTris || !g.traffic.cars.length ||
        Math.max(...rgb) - Math.min(...rgb) < 10)
      throw Error('Empty scene or no traffic at ' + where);
    log.push({ where, road:g.path.id, cars:g.traffic.cars.length, calls:g.perfCalls, tris:g.perfTris });
  }

  render('freeway');
  const ramp = g.net.paths[exit], cut = Math.min(ramp.end, end) - 30;
  let preview, cars;
  while (!g.city && steps < 120 * 100) {
    if (!g.autoDriving) throw Error('Auto-drive lost its route on ' + g.path.label);
    if (!preview && g.path === ramp && cut - p.s <= 1) {
      render('ramp');
      if (!g.approach?.visible) throw Error('Missing district preview');
      preview = g.approach.city;
      cars = g.approach.cars.slice();
    }
    g.autopilot(g.input.c, 18);
    tick();
  }
  if (!preview || g.city !== preview || !cars.some(c => g.traffic.cars.includes(c)) ||
      g.autoDriving || g.streetRoute?.target.id !== slot)
    throw Error('Lost preview, traffic or destination on exit ' + exit + ' at ' + g.path.label);
  render('street');

  // A route sampled from the navigator's actual directed legs (as in anaheim-network).
  // Look through each turn rather than snapping to the lane at the next junction.
  // Reverse over the last part of that same line to pull out after the walk.
  function driveAisle(g, guide, tick, reverse) {
    const p=g.phys;
    const direction=reverse ? -1 : 1;
    const gap=a=>Math.hypot(p.x-a.x,p.z-a.z);
    const limit=(v,m)=>Math.max(0,Math.min(m,v));
    let index=0, last=0;
    for(let i=0;i<guide.length*45+3600;i++) {
      const to=Math.min(guide.length,index+18);
      for(let j=index+1;j<to;j++) if(gap(guide[j])<gap(guide[index])) index=j;
      const goal=gap(guide.at(-1));
      if(index>=guide.length-5 && goal<1.35 && Math.abs(p.vx)<.8) return;
      if(gap(guide[index])>7)throw Error('Missed turn on '+g.path.label+' at '+index+', '+gap(guide[index]));
      let aim=index;
      while(aim<guide.length-1 && gap(guide[aim])<(reverse?5.5:7))aim++;
      const dx=guide[aim].x-p.x,dz=guide[aim].z-p.z;
      const k=2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/Math.max(1,dx*dx+dz*dz);
      const steer=-Math.atan(2.7*k)/p.maxDelta();
      const distance=Math.max(goal,(guide.length-1-index)*.5);
      const v=direction*p.vx;
      const target=Math.min(reverse ? 3.25 : 5,Math.sqrt(4*Math.max(0,distance-.8)));
      const c=g.input.c;
      c.steer=Math.max(-1,Math.min(1,steer));
      const gas=limit((target-v)*.5,.72);
      const brake=limit((v-target)*.5,.46);
      c.throttle=reverse ? brake : gas;
      c.brake=reverse ? (p.gear>0 ? 1 : gas) : brake;
      tick();
      last=index;
    }
    throw Error('Failed to finish street leg on '+g.path.label+' at '+last+'/'+guide.length);
  }

  function sampleLegs(g){
    const guide=[];
    let exit;
    const legs=g.streetRoute.legs;
    for (const [i,{path,end}] of legs.entries()) {
      if(i===legs.length-1) exit=guide.length;
      const road=g.city.graph.links[(-path.id-1)>>1];
      for(let s=i===0 ? g.phys.s : 0;s<end;s+=.5) {
        const d=i>0 && i<legs.length-1 && road.twoWay && path.lanes>=2 ? Math.min(1,s/15,(end-s)/15)*1.8 : 0;
        guide.push(path.at(s,d));
      }
    }
    guide.push(legs.at(-1).path.at(legs.at(-1).end,0));
    return {guide,exit};
  }

  const { guide, exit: aisle } = sampleLegs(g);
  const lot = g.streetRoute.legs.at(-1).path;
  const street = g.streetRoute.legs.at(-2).path;
  driveAisle(g, guide, tick, false);
  if (g.path !== lot || g.localVenue()?.venue.id !== slot || !g.parkSlow())
    throw Error('No Park at the end of the route on ' + g.path.label);
  render('lot');
  const trip = window.trip = { pose, depart() {
    if (g.city !== preview || g.path !== lot || canvas !== g.renderer.domElement || parent !== canvas.parentNode ||
        !g.raf || g.cam !== 'cockpit' || !g.traffic.cars.length)
      throw Error('Drive did not restore the same car and street');
    g.hold(true);
    driveAisle(g, guide.slice(aisle - 34).reverse(), tick, true);
    if (g.path !== street) throw Error('Failed to back out onto ' + street.label + ', at ' + g.path.label);
    render('departure');
    g.hold(false);
    return { steps, metres: Math.round(metres), log };
  }};
  document.addEventListener('click', function capture(e) {
    if (!e.target.closest('.venue-prompt:not(.street-prompt)')) return;
    trip.before = pose();
    trip.neighbors = g.traffic.cars.map(c => [c, c.x, c.z]);
    document.removeEventListener('click', capture, true);
  }, true);
  g.hold(false);
  return { slot, exit, log };
}

async function visit(page, exit) {
  const [main, index, slot] = routes[exit];
  await page.waitForFunction(() => !document.querySelector('#loading,.loading-screen,.loadbar'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loading-screen,.loadbar'));
  await page.evaluate(stage, { main, exit, index });
  await page.evaluate(guardJourney);
  console.log('Approach', await page.evaluate(driveToLot, { exit, end:ends[exit][2], slot }));
  await page.tap('.venue-prompt:not(.street-prompt) .vp-key');
  await page.waitForSelector('.venue-park .getout');
  const before = await page.evaluate(async slot => {
    const g = window.__game, t = window.trip, n = g.frames;
    while (g.frames === n) await new Promise(requestAnimationFrame);
    if (!t.neighbors.some(([c,x,z]) => g.traffic.cars.includes(c) && Math.hypot(c.x-x,c.z-z) > .001))
      throw Error('Park stopped all local traffic');
    if (g.venue()?.id !== slot || g.venue().phase !== 'parked' || g.phys.vx !== 0 ||
        t.pose().some((val, i) => val !== t.before[i])) throw Error('Park changed the car position');
    return t.before;
  }, slot);
  await page.tap('.venue-park .getout');
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot');
  const walk = await page.evaluate(slot => {
    if (window.__onfootError) throw Error(window.__onfootError);
    const o = window.__onfoot, start = o.pos(), desk = slot === 'lot57';
    if (!o.ready || !o.frames) throw Error('Walk failed to render');
    const goal = desk ? o.counters().find(c => c.id === 'bar').stand : o.startAt().door;
    if (!o.tap(goal.x, goal.z)) throw Error('No route on foot');
    o.sim(120, true, true);
    const p = o.pos(), metres = Math.hypot(p.x - start.x, p.z - start.z);
    if (!(metres > 5 && (desk ? Math.hypot(p.x - goal.x, p.z - goal.z) < 2 : p.indoors)))
      throw Error('Failed to walk inside from the parked car');
    return { metres, frames:o.frames, driveFrames:window.__game.frames, pose:window.trip.pose() };
  }, slot);
  assert.deepEqual(walk.pose, before);
  await page.waitForFunction(n => window.__onfoot.frames > n, walk.frames);
  await page.tap('#onfoot-host #car');
  await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
  await page.evaluate(() => window.__onfoot.sim(90, true, true));
  await page.locator('#onfoot-host #act.on').filter({ hasText:/^Drive$/ }).tap();
  await page.waitForFunction(n => !window.__game.venue() && !window.__onfoot &&
    !document.querySelector('#onfoot-host') && window.__game.frames >= n + 2, walk.driveFrames);
  const resumed = await page.evaluate(() => window.trip.pose());
  assert.ok(Math.hypot(...resumed.map((v, i) => v - before[i])) < .02, JSON.stringify({ resumed, before }));
  const drive = await page.evaluate(() => window.trip.depart());
  const audit = await page.evaluate(() => window.driveWatch());
  return { exit, slot, walked:Math.round(walk.metres), ...drive, audit };
}

const failures = [];
try {
  for (const exit of exits) {
    assert.ok(routes[exit], 'Unknown exit ' + exit);
    const { page, ctx, errors } = await open({ game, dpr:1, settings:{ density:'light' } });
    try {
      const result = await visit(page, exit);
      assert.deepEqual(errors, []);
      console.log('PASS', JSON.stringify(result));
    } catch (e) {
      console.error('FAIL', exit, e, errors);
      failures.push(exit);
    } finally {
      await ctx.close();
    }
  }
} finally {
  await close();
}
assert.deepEqual(failures, [], 'Failed freeway visits: ' + failures);
