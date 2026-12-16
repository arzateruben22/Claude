// node tests/transitions.mjs dist/top-speed-ultra.html
// Stage a pass and a follow-up contact inside one real simulation tick, then
// exercise the Anaheim / freeway handoff in the same isolated browser profile.
import {guardJourney} from './one-drive-guard.mjs';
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
  await page.evaluate(guardJourney);
  const info = await page.evaluate(async () => {
    const g = window.__game;
    g.hold(true);
    await g.start('survival', 'I-405 North');
    const t = g.traffic, step = t.step, collide = t.collide, car = { ...t.cars[0], cls: 0, touched: -99, v: 16 };
    // Traffic writes to a caller-owned buffer since the pacing pass.
    const pass = (_dt,_view,_time,out) => {
      out.length=0;
      out.push({ car, clean:true,close:true,gap:0.5,rel:12 });
      return out;
    };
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
    g.leaveCity();
    g.enterPath(g.findMain('I-5 North'), 100, 0);
    g.profile.add = add;
    return { contact, clean, cards, entered, local, logged, guided, grants, returned: !g.inAnaheim };
  });
  const journey=await page.evaluate(()=>window.driveWatch());
  console.log(JSON.stringify({ ...info, errors, journey }));
  assert.deepEqual(errors, []);
  assert.equal(info.contact, 0, 'contact must invalidate the pass in this tick');
  assert.equal(info.clean, 1, 'a clean car can score exactly once');
  assert.deepEqual(info.cards, [], 'a delayed end card belongs to its own run');
  assert.ok(info.entered && info.returned);
  assert.ok(info.guided, 'Go to from a street plans street directions and leaves the car where it is');
  assert.equal(info.logged, false, 'a city street is not a freeway');
  assert.deepEqual(info.grants, [], 'a return from a city is not a freeway interchange');
  console.log('PASS transitions');
} finally { await close(); }
