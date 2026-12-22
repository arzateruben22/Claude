// node tests/cops-robbers-stash.mjs [dist/top-speed-ultra.html] [--frames]
// Cops & Robbers' Diamond Boulevard stash (the brief's step 7, owner-refs/briefs/cops-and-robbers-2026-12-21.md, "The
// Diamond Boulevard stash (on foot)"), headless, in one continuous drive watched by the one-drive guard (no loading
// screen, veil, fade or placement from the round's start to the last check):
//   A. a round as the Robber: park at Diamond Boulevard, get out, walk to the stash, take it, walk back, Drive on and
//      finish the round: +$500 and +15 s, exactly once (walked in step with the round's clock: a prompt player is back
//      in the car before the Cop's 25 s are up). Left standing in the lot after that, the bag goes at 20 s;
//      Since 2026-12-22 the walking page steps the round with the walk and the computer gets out as well
//      (tests/cops-robbers-foot.mjs, tests/foot-chase.mjs): here its lobs are sent wide, so what is measured stays the
//      clock and the cash;
//   B. the Cop at the lot entrance, now only where the computer has no way in (g.tagNoPath): on foot for the Cop's trip there and 5 s more, the Cop takes the bag (+$100, roles
//      flip), the stash goes, and back in the car the Cop is at that entrance;
//   C. the player as the Cop: no stash on the HUD, no Park in the round, nothing to take.
// With --frames, afterwards (the guard closed: frames may place the car) four proof frames at 390 x 844, deviceScaleFactor
// 2, in control/ui/cops-robbers-2026-12-21/: the stash chevron while driving, parked at the lot, on foot at the stash,
// back in the car with the bonus shown.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { guardJourney } from './one-drive-guard.mjs';
import { open, close, ROOT } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const game = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html');
const FRAMES = process.argv.includes('--frames');
const OUT = path.join(ROOT, 'control', 'ui', 'cops-robbers-2026-12-21');
const { page, errors } = await open({ game, dpr: FRAMES ? 2 : 1, settings: { quality: 'low', style: 'standard', time: 'sunset' } });
const ticks = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
try {
  await page.evaluate(async () => {
    const g = window.__game;
    await g.start('free', 'Anaheim: Diamond Boulevard', null, { explicitStart: true });
  });
  await page.waitForFunction(() => !document.querySelector('.loading-screen,.loadbar') && window.__game.inAnaheim, null, { timeout: 900000 });
  await page.evaluate(() => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; });
  await page.evaluate(guardJourney);

  // ------------------------------------------------------------------------------------------------ A. the stash
  const A = await page.evaluate(async () => {
    const g = window.__game, p = g.phys, out = {};
    const pose = () => [p.x, p.z, p.psi];
    const events = [], tagEvent = g.tagEvent;
    g.tagEvent = function (e) { events.push(e.kind + (e.door ? ':door' : e.why ? ':' + e.why : '')); return tagEvent.call(this, e); };
    window.__stashEvents = events;
    g.tagFirst = 0;
    out.started = g.startTag();
    const s0 = g.tagState();
    out.role = s0.role; out.offered = !!s0.stashAt; out.stashMetres = s0.stashAt?.metres; out.canPark = g.tagCanPark;
    out.parked = g.arriveVenue();
    out.phaseParked = g.venue()?.phase;
    out.livePark = !!g.tag;
    const before = pose();
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    out.got = await g.getOut();
    g.tag.paint.scatter[1] = 40;
    out.phase = g.venue()?.phase; out.held = !g.raf; out.liveFoot = !!g.tag;
    const o = window.__onfoot, r = g.tag.rules, st = r.stash;
    out.stripShown = !!document.querySelector('[data-tag-foot]');
    const cash0 = r.cash[0], rival0 = r.cash[1], left0 = r.left, t0 = r.t;
    // the round's own timer runs on foot (nothing here steps it)
    for (let i = 0; i < 100 && r.t - t0 < 0.25; i++) await new Promise((f) => setTimeout(f, 100));   // (the page's own frames: a slow machine draws few)
    out.timerRan = +(r.t - t0).toFixed(3); out.strip0 = document.querySelector('[data-tag-foot]')?.textContent;
    // from here the walk and the round are stepped together, 0.1 s at a time (the timer held, so a slow machine's wall
    // clock is not the measure): how long a prompt player is out of the car
    clearInterval(g.tagFootTimer);
    const walkIt = () => { let s = 0; for (let i = 0; i < 600; i++) { o.sim(0.1); g.footForward(0.1); s += 0.1; if (!o.pos().moving) break; } return +s.toFixed(1); };
    const start = o.pos();
    const there = o.tap(st.x, st.z);
    out.walkTo = there?.length ?? null;
    out.footTo = walkIt();
    const at = o.pos();
    out.atStash = +Math.hypot(at.x - st.x, at.z - st.z).toFixed(2);
    out.taken = r.stashTaken; out.holderAtStash = r.holder;
    out.cashDelta = +(r.cash[0] - cash0).toFixed(3);
    out.rivalDelta = +(r.cash[1] - rival0).toFixed(3);
    out.extra = r.extra;
    out.leftDelta = +(r.left - left0).toFixed(3); out.tDelta = +(r.t - t0).toFixed(3);
    out.stripText = document.querySelector('[data-tag-foot]')?.textContent;
    // a second touch: nothing
    o.go(st.x, st.z); g.footForward(0.5);
    out.cashAfterSecond = +(r.cash[0] - cash0).toFixed(3); out.extraAfterSecond = r.extra;
    const back = o.tap(start.x, start.z);
    out.walkBack = back?.length ?? null;
    out.footBack = walkIt(); out.holderAtCar = r.holder;
    out.droveOn = await g.drive();
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    out.afterPhase = g.venue(); out.raf = !!g.raf; out.live = !!g.tag && !g.tag.result;
    out.poseJump = +Math.hypot(pose()[0] - before[0], pose()[1] - before[1]).toFixed(4);
    out.bonus = g.tagState()?.bonus;
    out.hudBonus = !!document.querySelector('[data-tag-bonus]');
    out.holderBack = r.holder;
    // the rest of the round in the car, standing at the bay (no pedals: brake held at a standstill is reverse) (the Cop held off, so it does not shove the car out of the lot
    // before B: what is measured here is the clock and the cash)
    g.tag.bot.hold = 1e9;
    g.fastForward(1, { throttle: 0, brake: 0 }); g.sendHud?.();
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    out.lotChip = document.querySelector('[data-tag-lot]')?.textContent ?? '';
    g.fastForward(r.left + 0.5, { throttle: 0, brake: 0 });
    out.finalYou = +r.cash[0].toFixed(3);
    out.campEvents = events.filter((e) => e === 'handover:camp').length;
    out.result = !!g.tagState()?.result;
    out.roundSeconds = +r.t.toFixed(3); out.extraEnd = r.extra;
    out.stashEvents = events.filter((e) => e === 'stash').length;
    out.secondTry = r.takeStash(0).length;
    g.tagEvent = tagEvent;
    g.endTag();
    return out;
  });
  console.log('A', JSON.stringify(A));
  assert.ok(A.started && A.role === 'robber' && A.offered && A.canPark && A.parked && A.phaseParked === 'parked' && A.livePark, 'park in a round as the Robber');
  assert.ok(A.got && A.phase === 'foot' && A.held && A.liveFoot && A.stripShown, 'out on foot, the round live, its strip up');
  assert.ok(A.atStash < 1.6, 'walked to the stash');
  assert.ok(A.timerRan > 0.2 && A.timerRan < 5, 'the round runs by itself while you are on foot: ' + A.timerRan);
  assert.equal(A.taken, true);
  assert.ok(A.holderAtStash === 0 && A.holderAtCar === 0 && A.footTo + A.footBack < 25, `a prompt player keeps the bag: ${A.footTo} s there, ${A.footBack} s back`);
  assert.equal(A.cashDelta, 500, '+$500');
  assert.equal(A.rivalDelta, 0);
  assert.equal(A.extra, 15, '+15 s');
  assert.ok(Math.abs(A.leftDelta - (15 - A.tDelta)) < 1e-6 && A.tDelta > 0, 'the clock ran on foot and gained 15 s');
  assert.equal(A.cashAfterSecond, 500, 'once'); assert.equal(A.extraAfterSecond, 15, 'once');
  assert.ok(A.droveOn && A.afterPhase === null && A.raf && A.live && A.poseJump < 0.02, 'Drive on: the same car, the round going on');
  assert.ok(A.bonus > 0 && A.hudBonus, 'the bonus shown back in the car');
  assert.ok(A.result && Math.abs(A.roundSeconds - 105) < 1e-6 && A.extraEnd === 15 && A.stashEvents === 1 && A.secondTry === 0, 'the round ran 1:45, one stash');
  assert.equal(A.finalYou, 500, 'finished with the stash, nothing banked standing in the lot');
  assert.ok(A.campEvents === 1 && A.lotChip, 'left standing in the lot, the bag goes once, its count shown');

  // ---------------------------------------------------------------------------------------- B. the Cop at the gate
  const B = await page.evaluate(async () => {
    const g = window.__game, out = {};
    g.tagFirst = 0; g.tagNoPath = true;
    out.started = g.startTag();
    out.parked = g.arriveVenue();
    out.got = await g.getOut();
    if (!out.got) return { ...out, venue: g.venue(), road: g.path.label, at: [g.phys.x, g.phys.z], v: g.phys.vx, here: g.tagHere, canPark: g.tagCanPark };
    const r = g.tag.rules, o = window.__onfoot;
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const shown = () => o.breakdown(400, true).some((m) => m.name === 'tag-stash-bag');
    out.stashShown = shown();
    const s = g.footForward(0.05);
    out.eta = s.foot.copEta;
    const cash = [...r.cash];
    g.footForward(out.eta + 4.8);
    out.holderAt48 = r.holder;
    g.footForward(0.5);
    const after = g.tagState();
    out.holder = r.holder; out.role = after.role; out.lost = after.foot.lost;
    out.copDelta = +(r.cash[1] - cash[1]).toFixed(3); out.youDelta = +(r.cash[0] - cash[0]).toFixed(3);
    out.stashAt = after.stashAt; out.stashOpen = r.canStash(0);
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    out.stashShownAfter = shown();
    out.stripText = document.querySelector('[data-tag-foot]')?.textContent;
    const door = g.lotDoorFor();
    out.droveOn = await g.drive();
    g.fastForward(0.05);
    const u = g.tag.bot.unit;
    out.botRole = g.tag.bot.role;
    out.botFromDoor = u ? +Math.hypot(u.x - door.x, u.z - door.z).toFixed(2) : null;
    g.endTag(); g.tagNoPath = false;
    return out;
  });
  console.log('B', JSON.stringify(B));
  assert.ok(B.started && B.parked && B.got && B.stashShown, 'out on foot with the stash shown');
  assert.ok(B.eta > 18 && B.eta <= 20, 'the Cop has its 20 s trip to the entrance: ' + B.eta);
  assert.equal(B.holderAt48, 0, 'not before 5 s at the entrance');
  assert.ok(B.holder === 1 && B.role === 'cop' && B.lost, 'the Cop took the bag at the entrance');
  assert.equal(B.copDelta, 100, '+$100 to the Cop'); assert.equal(B.youDelta, 0);
  assert.ok(B.stashAt === null && !B.stashOpen && !B.stashShownAfter, 'no stash once you are the Cop');
  assert.ok(B.droveOn && B.botRole === 'robber' && B.botFromDoor !== null && B.botFromDoor < 8, 'back in the car, the Robber bot sets off from the lot entrance');

  // --------------------------------------------------------------------------------------------- C. the player Cop
  const C = await page.evaluate(() => {
    const g = window.__game, out = {};
    g.tagFirst = 1;
    out.started = g.startTag();
    const s = g.tagState();
    out.role = s.role; out.stashAt = s.stashAt; out.canPark = g.tagCanPark;
    out.parked = g.arriveVenue(); out.venue = g.venue();
    out.take = g.tag.rules.takeStash(0).length; out.cash = g.tag.rules.cash[0];
    g.fastForward(1, { throttle: 0, brake: 0 });
    out.hudStash = !!document.querySelector('[data-tag-stash]');
    g.endTag();
    return out;
  });
  console.log('C', JSON.stringify(C));
  assert.ok(C.started && C.role === 'cop' && C.stashAt === null && !C.canPark && !C.parked && C.venue === null && C.take === 0 && C.cash === 0 && !C.hudStash, 'no stash for the Cop');

  const journey = await page.evaluate(() => window.driveWatch());
  console.log('Journey', JSON.stringify(journey));
  assert.deepEqual(errors, []);
  console.log('PASS stash: A +$500 +15 s once; B the Cop at the entrance; C none for the Cop; one drive');

  if (FRAMES) {
    mkdirSync(OUT, { recursive: true });
    const shot = async (name) => { await ticks(4); await page.screenshot({ path: path.join(OUT, name + '-390x844.png') }); console.log('frame', name); };
    // 1. the stash chevron while driving: on South Dupont Drive toward the lot entrance, the beam over the yard
    await page.evaluate(() => {
      const g = window.__game;
      window.__home = { path: g.path, s: g.phys.s, d: g.phys.d };
      g.tagFirst = 0; g.startTag();
      g.tag.bot.hold = 1e9;   // (the Cop waits for the frames)
      const d = g.lotDoorFor();
      g.placeCar(d.path, Math.max(5, d.s - 55), 0, 9); g.setCam('chase'); g.camBlend = 1;
      g.fastForward(0.6, { throttle: 0.3 });
    });
    await shot('stash-drive');
    // 2. parked at the lot
    await page.evaluate(() => {
      const g = window.__game, h = window.__home;
      g.placeCar(h.path, h.s, 0, 0); g.setCam('cockpit'); g.camBlend = 1; g.fastForward(0.1, { throttle: 0, brake: 0 });
      if (!g.arriveVenue()) throw Error('no park for the frame');
    });
    await shot('stash-parked');
    // 3. on foot at the stash, a few steps short of it, facing it
    await page.evaluate(async () => {
      const g = window.__game;
      if (!await g.getOut()) throw Error('no get out for the frame');
      const o = window.__onfoot, st = g.tag.rules.stash;
      o.tap(st.x, st.z + 3); o.sim(60, true); o.look(180, -6);
    });
    await page.waitForFunction(() => !document.querySelector('#onfoot-host #loading')?.getBoundingClientRect().width);
    await page.evaluate(async () => { const o = window.__onfoot, f = o.frames; while (o.frames < f + 4) await new Promise(requestAnimationFrame); });
    await page.screenshot({ path: path.join(OUT, 'stash-foot-390x844.png') }); console.log('frame stash-foot');
    // 4. back in the car with the bonus shown
    await page.evaluate(async () => {
      const g = window.__game, o = window.__onfoot, st = g.tag.rules.stash;
      o.go(st.x, st.z); g.footForward(0.05);
      if (!g.tag.rules.stashTaken) throw Error('stash not taken for the frame');
      const car = o.yourCar().door; o.tap(car.x, car.z); o.sim(60, true);
      if (!await g.drive()) throw Error('no drive for the frame');
    });
    await shot('stash-back');
    const b = await page.evaluate(() => ({ bonus: window.__game.tagState()?.bonus, chip: document.querySelector('[data-tag-bonus]')?.textContent }));
    console.log('back', JSON.stringify(b));
    assert.ok(b.chip, 'the bonus chip in the back-in-the-car frame');
    assert.deepEqual(errors, []);
  }
} finally { await close(); }
