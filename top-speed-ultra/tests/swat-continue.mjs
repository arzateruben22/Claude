// The app build's "watch an ad to continue", at a SWAT wall and at a bust, in the real game without a browser: the app switch on, and
// the real frame loop driving it (fastForward stops at the card by itself, so it can't see what the rest of a frame does after it).
//   node tests/swat-continue.mjs
import { headlessGame } from './headless-game.mjs';
const { M } = await headlessGame({ define: { __IOS_APP__: 'true' }, extra: `export { adHooks } from './src/ads/hooks'; export { CHASE } from './src/game/pursuit/table';` });
const toasts = [], ev = Object.fromEntries(['hud', 'over', 'stage', 'loading', 'graphics', 'hudToggle', 'corner'].map((k) => [k, () => {}])); ev.toast = (x) => { toasts.push(String(x)); };
const host = document.createElement('div'); host.parentElement = document.createElement('div');
const g = new M.Game(host, { ...M.loadSettings(), quality: 'low', style: 'standard', adaptive: false, owner: true }, ev), H = M.adHooks, S = M.CHASE.swat;
const DONE = {};
await g.init(); g.stream = () => { throw DONE; };      // (a frame's steps are over there: the rest of it is the picture)
let now = performance.now(), pass = 0, fail = 0;
const frame = (fps) => { now += 1000 / fps; g.last = now - 1000 / fps; try { g.frame(now); } catch (e) { if (e !== DONE) throw e; } };
const check = async (name, fn) => { try { const r = await fn(); pass++; console.log(`  PASS  ${name}${r ? `: ${r}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
let cards = 0; H.bust = () => { cards++; return true; };
const p = g.net.mains.find((m) => m.label === 'CA-91 East');

// a Heat 5 chase on CA-91 East at a place a wall may stand, the wall `m` ahead of the car
async function run(m, v, lane, seed = 1) {
  await g.start('survival', 'CA-91 East', 'medium'); g.skipIntro?.(); g.over = false; g.why = ''; cards = 0; toasts.length = 0;
  delete g.endRun; const end = g.endRun; g.endRun = (why) => { g.why = why; g.over = true; void end; };
  let s = 13750; while (g.chase.wall.fit(p, s, g.net)) s += 25;
  g.placeCar(p, s - m, lane, v); g.traffic.clear(); g.traffic.share = 0; g.chase.reset({ seed, heat: 5, top: g.chase.top, mass: 1480 }); for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = k === 'swat';
  Object.assign(g.pur, { t: 60, heat: 5, bust: 0, under: 0, free: 0, spawnT: 99, warnT: 0 }); g.chase.wall.arm(true);
  return g.chase.wall.put(g.chase.wall.list[0], p, s, 0, m);
}
const hold = (v) => { g.phys.placeAt(p, g.phys.s, g.phys.d, v); };

await check('a SWAT wall, at 134, 174 and 224 mph and at 60, 30 and 15 frames a second: the card holds the run, which never ends behind it; the continue puts you past that wall, in lane 3, at your speed, still driving 5 s later, and it pays no near miss', async () => {
  const rows = [];
  for (const mph of [134, 174, 224]) for (const fps of [60, 30, 15]) {
    const v = mph / 2.236936, w = await run(120, v, 0); let n = 0;
    while (!H.run.hold && !g.over && n++ < 400) { hold(v); frame(fps); }
    expect(H.run.hold && cards === 1, `${mph} mph at ${fps}: no card (${g.why})`); for (let i = 0; i < 40; i++) frame(fps);
    expect(!g.over, `${mph} mph at ${fps} frames: the run ended behind the card: ${g.why}`);
    H.game.continueChase(); const near = g.nearMisses, lane = p.laneOf(g.phys.d), at = g.phys.s - w.s, mph2 = g.phys.vx * 2.236936; toasts.length = 0;
    for (let i = 0; i < 5 * fps; i++) { hold(Math.max(g.phys.vx, v)); frame(fps); }
    expect(at > S.long + 30 && lane === 2 && Math.abs(mph2 - mph) < 8, `${mph} mph at ${fps}: put back ${at.toFixed(0)} m past it, lane ${lane + 1}, ${mph2.toFixed(0)} mph`);
    expect(!g.over, `${mph} mph at ${fps}: over again: ${g.why}`); expect(g.nearMisses === near && !toasts.some((t) => /Near miss/.test(t)), `the wall paid: ${toasts.join('; ')}`);
    if (fps === 60) rows.push(`${mph} mph: ${at.toFixed(0)} m past it at ${mph2.toFixed(0)}`);
  }
  return rows.join(', ');
});
await check('its side brushed from the lane beside it: the same', async () => {
  const v = 78, w = await run(60, v, 1); let n = 0; while (!H.run.hold && !g.over && n++ < 200) { const m = w.s - g.phys.s; g.phys.placeAt(p, g.phys.s, p.laneCenter(1) - (m < -2 ? Math.min(3, (-m - 2) * 0.4) : 0), v); frame(60); }
  expect(H.run.hold, `no card (${g.why})`); expect(w.gap < 1, `not a brush: ${w.gap}`); H.game.continueChase(); const near = g.nearMisses; for (let i = 0; i < 120; i++) { hold(v); frame(60); }
  expect(!g.over && g.nearMisses === near, `${g.why} near misses ${near} to ${g.nearMisses}`);
});
await check('a bust: the card holds the run too, at 60 and 30 frames a second, and after it the chase goes on', async () => {
  for (const fps of [60, 30]) for (const extra of [0, 0.004]) {
    const v = 60; await run(9000, v, 2); g.chase.wall.list.forEach((w) => { w.live = false; }); for (let i = 0; i < 20; i++) { hold(110); frame(fps); }
    g.pur.t = 200; g.pur.free = 0; g.acc = extra; let n = 0; while (!H.run.hold && !g.over && n++ < 60 * fps) { hold(18); g.pur.free = 0; frame(fps); }
    expect(H.run.hold, `${fps}: no card (${g.why || 'never busted'}, ${g.pur.bust.toFixed(1)})`); for (let i = 0; i < 40; i++) frame(fps); expect(!g.over && cards === 1, `${fps} frames: the run ended behind the card: ${g.why}`);
    // (nobody steers here: the drivers on the road are drawn at random and one in this lane would end about one run in five. The police stay)
    H.game.continueChase(); for (let i = 0; i < fps; i++) { g.traffic.cars = g.traffic.cars.filter((c) => c.cop); hold(110); frame(fps); } expect(!g.over && g.pur.bust < 0.1, `over again: ${g.why}`);
  }
});
await check('put back before a wall you had passed: it is called again', async () => {
  const w = await run(200, 78, 1); for (let i = 0; i < 60 * 5 && !w.passed; i++) { hold(78); frame(60); } expect(w.passed, 'not passed'); const s0 = w.s - 381;
  Object.assign(H.run, { hold: true, offered: true }); Object.assign(H.run.snap, { path: p, s: s0, d: p.laneCenter(0), v: 78, ok: true }); H.game.continueChase();
  let said = 0; for (let i = 0; i < 30; i++) { hold(78); frame(60); if (w.called) said++; } expect(said > 0 && g.chase.wall.next(g.view()) === w, `called ${w.called}, passed ${w.passed}`);
  expect(g.chase.radio.log.filter((l) => l.id === 'wall').length === 2, 'its radio line did not come again');
});
console.log(`${pass} of ${pass + fail} passed`); process.exit(fail ? 1 : 0);
