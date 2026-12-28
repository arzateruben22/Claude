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
  delete g.endRun; const end = g.endRun; g.endRun = (why, wait = 1200) => { g.why = why; g.wait = wait; g.over = true; void end; };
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
await check('the crash is seen first: 0.6 to 1 s of it with the sound on before the card, the car standing at the wall by then, and nothing counts in it (no clock, no metre, no point, no near miss); where no ad is ready the results come 1.2 s after the touch, as ever', async () => {
  const rows = []; let quiet = 0; const off = g.audio.suspend; g.audio.suspend = function (...a) { quiet++; return off?.apply(this, a); };
  try {
    for (const [how, lane, mph] of [['front', 0, 174], ['front', 0, 250], ['side', 1, 174]]) for (const fps of [60, 30]) {
      const v = mph / 2.236936, w = await run(60, v, lane); let n = 0; quiet = 0;
      while (!g.walled && !g.over && n++ < 200) { const m = w.s - g.phys.s; if (lane) g.phys.placeAt(p, g.phys.s, p.laneCenter(1) - (m < -2 ? Math.min(3, (-m - 2) * 0.4) : 0), v); else hold(v); frame(fps); }
      expect(g.walled && !H.run.hold && !g.over && !quiet, `${how} at ${mph}: no crash before the card (${H.run.hold ? 'the card at once' : g.why || 'not touched'})`);
      const at = [g.pur.t, g.distance, g.score, g.nearMisses, g.overtakes, g.time], t0 = g.time; let far = -99, t = 0;
      while (!H.run.hold && !g.over && t++ < 200) { frame(fps); far = Math.max(far, g.phys.s + 2.3 - w.s); }
      const dt = t / fps; expect(H.run.hold && cards === 1 && dt > 0.6 && dt < 1.05, `${how} at ${mph}: the card after ${dt.toFixed(2)} s (${g.why})`);
      expect(quiet === 1, `${how}: the sound went off ${quiet} times`); expect(Math.abs(g.phys.vx) < 1.5, `${how} at ${mph}: still ${(g.phys.vx * 2.237).toFixed(0)} mph as the card comes`);
      const now = [g.pur.t, g.distance, g.score, g.nearMisses, g.overtakes]; expect(now.every((x, i) => Math.abs(x - at[i]) < 1e-6), `${how} at ${mph}: something counted: ${at.slice(0, 5).map((x) => x.toFixed(1))} to ${now.map((x) => x.toFixed(1))}`);
      expect(far < S.long, `${how} at ${mph}: its nose ${far.toFixed(1)} m along the wall`); void t0; if (fps === 60) rows.push(`${how} at ${mph} mph: the card after ${dt.toFixed(2)} s`);
    }
    // no ad: the run ends by itself
    H.bust = () => false; const v = 78; await run(60, v, 0); let n = 0; while (!g.walled && n++ < 200) { hold(v); frame(60); } expect(!g.over, 'over at the touch'); let t = 0; while (!g.over && t++ < 200) frame(60);
    expect(g.over && /SWAT/.test(g.why) && t / 60 > 0.6 && t / 60 < 1.05, `no ad: ${g.why} after ${(t / 60).toFixed(2)} s`); expect(Math.abs(t / 60 * 1000 + g.wait - 1200) < 60, `no ad: the results ${(t / 60 * 1000 + g.wait).toFixed(0)} ms after the touch`);
  } finally { g.audio.suspend = off; H.bust = () => { cards++; return true; }; }
  return rows.join(', ');
});
await check('the continue never puts you in a car: into traffic in the lane it would take, in several, and in all of them', async () => {
  const rows = [];
  for (const [name, lanes] of [['nobody', []], ['the lane', [2]], ['two lanes', [1, 2]], ['all', [...Array(p.lanes).keys()]]]) for (const off of [-6, 0, 5, 18]) {
    const v = 78, w = await run(60, v, 0); let n = 0; while (!H.run.hold && !g.over && n++ < 300) { hold(v); frame(60); } expect(H.run.hold, `no card (${g.why})`);
    const at = w.s + S.long + S.past, seed = g.traffic; seed.clear(); seed.share = 1; seed.fill(g.view()); const pool = seed.cars.filter((c) => c.path === p && !c.cop); expect(pool.length >= lanes.length, `only ${pool.length} cars`);
    seed.cars = lanes.map((l, i) => Object.assign(pool[i], { lane: l, from: l, to: l, t: -1, d: p.laneCenter(l), pd: p.laneCenter(l), s: at + off, v: 28, ps: at + off })); for (const c of seed.cars) { const o = p.at(c.s, c.d); c.x = o.x; c.z = o.z; }
    H.game.continueChase(); const lane = p.laneOf(g.phys.d), near = Math.min(99, ...seed.cars.filter((c) => Math.abs(c.d - g.phys.d) < 2.2).map((c) => Math.abs(c.s - g.phys.s)));
    expect(lane > 0, `${name}: back in the walls' lane`); expect(near > 40 || !lanes.length, `${name} ${off}: a car ${near.toFixed(0)} m from it in lane ${lane + 1}`); if (!lanes.length) expect(lane === 2, `an empty road: lane ${lane + 1}`);
    for (let i = 0; i < 60; i++) { hold(v); frame(60); } expect(!g.over, `${name} ${off}: over again: ${g.why}`); if (!off) rows.push(`${name}: lane ${lane + 1}`);
  }
  return rows.join(', ');
});
await check('a bust, 20 of them at 60 and at 30 frames a second: the card holds the run too, and after it the road is clear round you and the chase goes on, never into a car', async () => {
  const bad = []; let near = 999, all = 0;
  for (const fps of [60, 30]) for (let seed = 1; seed <= 20; seed++) {
    const v = 60; await run(9000, v, 1 + seed % (p.lanes - 1), seed); g.chase.wall.list.forEach((w) => { w.live = false; }); for (let i = 0; i < 20; i++) { hold(110); frame(fps); }
    g.traffic.share = 1; g.pur.t = 200; g.pur.free = 0; g.acc = seed % 2 ? 0 : 0.004; let n = 0; while (!H.run.hold && !g.over && n++ < 60 * fps) { hold(18); g.pur.free = 0; frame(fps); }
    expect(H.run.hold, `${fps}, ${seed}: no card (${g.why || 'never busted'}, ${g.pur.bust.toFixed(1)})`); for (let i = 0; i < 40; i++) frame(fps); expect(!g.over && cards === 1, `${fps} frames, ${seed}: the run ended behind the card: ${g.why}`);
    g.traffic.fill(g.view()); H.game.continueChase(); all++; near = Math.min(near, ...g.traffic.cars.map((c) => Math.hypot(c.x - g.phys.x, c.z - g.phys.z)));
    const hits = g.collisions; for (let i = 0; i < fps; i++) { hold(110); frame(fps); } if (g.over || g.pur.bust >= 0.1 || g.collisions > hits) bad.push(`${fps} frames, ${seed}: ${g.why || `a car hit (${g.collisions - hits})`}`);
  }
  expect(!bad.length, `${bad.length} of ${all}: ${bad.slice(0, 4).join('; ')}`); expect(near >= 120, `a car ${near.toFixed(0)} m from it`); return `${all} of ${all}, the nearest car ${near < 999 ? near.toFixed(0) + ' m' : 'out of sight'}`;
});
await check('put back before a wall you had passed: it is called again', async () => {
  const w = await run(200, 78, 1); for (let i = 0; i < 60 * 5 && !w.passed; i++) { hold(78); frame(60); } expect(w.passed, 'not passed'); const s0 = w.s - 381;
  Object.assign(H.run, { hold: true, offered: true }); Object.assign(H.run.snap, { path: p, s: s0, d: p.laneCenter(0), v: 78, ok: true }); H.game.continueChase();
  let said = 0; for (let i = 0; i < 30; i++) { hold(78); frame(60); if (w.called) said++; } expect(said > 0 && g.chase.wall.next(g.view()) === w, `called ${w.called}, passed ${w.passed}`);
  expect(g.chase.radio.log.filter((l) => l.id === 'wall').length === 2, 'its radio line did not come again');
});
await check('a nitro that burns at the end of a run goes out: at a SWAT wall from the touch on, before the card and after it, and at any other end', async () => {
  for (const fps of [60, 30]) { const v = 78; await run(60, v, 0); let n = 0; while (!g.walled && n++ < 200) { g.chase.burn.left = 3; g.chase.burn.link = 2; hold(v); frame(fps); } const B = g.chase.burn;
    expect(g.walled && !H.run.hold, 'no crash'); expect(B.left === 0 && B.link === 0 && !B.grips, `at the touch it burns on: ${B.left.toFixed(1)} s`); while (!H.run.hold && !g.over && n++ < 400) frame(fps); expect(B.left === 0, 'it burns behind the card'); }
  await run(9000, 60, 2); g.chase.burn.fire(); expect(g.chase.burn.left > 1, 'not lit'); delete g.endRun; g.endRun('Busted'); expect(g.over && g.chase.burn.left === 0, `behind the results: ${g.chase.burn.left.toFixed(1)} s`);
});
await check('a bust with a roadblock, a truck or a wedge on its way: they are gone with the police, so the HUD warns of nothing after the continue, and the next wave comes as ever', async () => {
  const rows = [];
  for (const kind of ['block', 'truck', 'wedge']) {
    let out = null, Q = null; for (let seed = 1; seed <= 12 && !out; seed++) {
      await run(9000, 60, 2, seed); g.chase.wall.list.forEach((w) => { w.live = false; }); g.chase.wall.arm(false); g.chase.rules.waves = true; g.pur.spawnT = 0; Q = g.chase.squad;
      for (let i = 0; i < 40 * 60 && !out; i++) { Q.deck.length = 0; Q.deck.push([kind]); Q.first = false; hold(80); g.pur.bust = g.pur.under = 0; frame(60); const h = g.chase.hazard(g.view(), g.traffic); if (h?.kind === kind && h.secs > 2.5) out = h; }
    }
    expect(out, `no ${kind} in twelve runs`); g.traffic.addPatrol(p, g.phys.s - 25, 2, 18); g.traffic.cars.at(-1).lane = 2; g.pur.t = 200; g.pur.free = 0; g.pur.bust = 0.97; let n = 0; while (!H.run.hold && !g.over && n++ < 240) { hold(18); g.pur.bust = Math.max(g.pur.bust, 0.97); g.pur.free = 0; frame(60); }
    expect(H.run.hold && g.chase.hazard(g.view(), g.traffic)?.kind === kind, `${kind}: ${H.run.hold ? 'nothing ahead at the card' : 'no card'} (${g.why})`); H.game.continueChase();
    let ghost = 0, said = ''; for (let i = 0; i < 90; i++) { hold(80); frame(60); const h = g.chase.hazard(g.view(), g.traffic), row = Q.next; if (h && h.kind !== 'strip' && !(row && row.units.some((u) => g.traffic.cars.includes(u)))) { ghost++; said = `${h.kind} in ${h.secs.toFixed(1)} s`; } }
    expect(!ghost, `${kind}: ${(ghost / 60).toFixed(1)} s of warning of a ${said} with no car there`); let next = 0; for (let i = 0; i < 25 * 60 && !next; i++) { Object.assign(g.pur, { bust: 0, under: 0 }); hold(80); frame(60); if (Q.next) next = i / 60 + 1.5; } expect(next, `${kind}: no wave in 25 s after it`); rows.push(`${kind}: the next wave after ${next.toFixed(1)} s`);
  }
  return rows.join(', ');
});
await check('a bust in the far left lane 2 to 11 s before a SWAT wall: never put back in that lane, by a clear road or in traffic; with no wall near it is yours again', async () => {
  const rows = [], v = 82;
  for (const secs of [2, 4, 8, 11, 30]) for (const busy of [false, true]) {
    const w = await run(60 + v * secs, v, 0); for (let i = 0; i < 6; i++) { hold(v); g.pur.bust = g.pur.under = 0; frame(60); } expect(H.run.snap.ok && p.laneOf(H.run.snap.d) === 0, `the place it goes back to is lane ${p.laneOf(H.run.snap.d) + 1}`);
    const sn = H.run.snap, ahead = (w.s - sn.s) / v; g.pur.t = 200; g.pur.free = 0; let n = 0; g.traffic.addPatrol(p, g.phys.s - 25, 1, 18);
    while (!H.run.hold && !g.over && n++ < 600) { hold(8); g.pur.free = 0; g.pur.bust = Math.max(g.pur.bust, 0.97); sn.s = w.s - ahead * v; frame(60); }
    expect(H.run.hold, `${secs} s: no card (${g.why || `the meter at ${g.pur.bust.toFixed(2)}`})`); sn.d = p.laneCenter(0); sn.s = w.s - ahead * v; sn.v = v;
    if (busy) { g.traffic.share = 1; const c = g.traffic.addKind('patrol', p, sn.s + 6, 1, 28); if (c) c.cop = false; }
    H.game.continueChase(); const lane = p.laneOf(g.phys.d); expect(secs > 12 && !busy ? lane === 0 : secs > 12 || lane > 0, `${ahead.toFixed(1)} s before a wall${busy ? ', in traffic' : ''}: put back in lane ${lane + 1}`);
    if (secs <= 11) { for (let i = 0; i < (secs + 2) * 60 && !g.over; i++) { g.pur.bust = 0; hold(v); frame(60); } expect(!g.over && w.passed, `${secs} s: over again: ${g.why}, passed ${w.passed}`); }
    if (!busy) rows.push(`${ahead.toFixed(1)} s: lane ${lane + 1}`);
  }
  return rows.join(', ');
});
await check('a bust on the rims: the continue gives you tyres again, and your speed stays yours', async () => {
  const rows = [];
  for (const mph of [120, 170, 190]) {
    const v = mph / 2.236936; await run(9000, 82, 2); g.chase.wall.list.forEach((w) => { w.live = false; }); g.chase.wall.arm(false); for (let i = 0; i < 6; i++) { hold(82); g.pur.bust = g.pur.under = 0; frame(60); }
    const sn = H.run.snap; expect(sn.ok, 'no place to go back to'); g.traffic.addPatrol(p, g.phys.s - 25, 2, 18); g.pur.t = 200; g.pur.free = 0; g.chase.tyres.hit(8); let n = 0;
    while (!H.run.hold && !g.over && n++ < 240) { hold(18); g.pur.free = 0; g.pur.bust = Math.max(g.pur.bust, 0.97); frame(60); }
    expect(H.run.hold && g.chase.tyres.flat > 2, `no card on the rims (${g.why}, ${g.chase.tyres.flat.toFixed(1)} s left)`); sn.v = v; H.game.continueChase(); const v0 = g.phys.vx * 2.236936; let low = v0;
    const up = g.input.update; g.input.update = () => { Object.assign(g.input.c, { throttle: 1, brake: 0, steer: 0 }); }; for (let i = 0; i < 180 && !g.over; i++) { g.pur.bust = 0; frame(60); low = Math.min(low, g.phys.vx * 2.236936); } g.input.update = up;
    expect(!(g.chase.tyres.flat > 0), `${mph} mph: ${g.chase.tyres.flat.toFixed(1)} s on the rims still to go 3 s after the continue`); expect(low > v0 - 12, `${mph} mph: from ${v0.toFixed(0)} down to ${low.toFixed(0)} by itself`); rows.push(`${v0.toFixed(0)} mph, never under ${low.toFixed(0)}`);
  }
  return rows.join(', ');
});
await check('a bust just past a spike strip: the strip you had driven over is not on the road ahead again, one you had not reached still is, and it bites', async () => {
  const v = 82; await run(9000, 82, 2); g.chase.wall.list.forEach((w) => { w.live = false; }); g.chase.wall.arm(false); for (let i = 0; i < 6; i++) { hold(82); g.pur.bust = g.pur.under = 0; frame(60); }
  const X = g.chase, sn = H.run.snap, s0 = sn.s, all = (1 << p.lanes) - 1; expect(sn.ok, 'no place to go back to');
  const old = X.strips.lay(p, g.phys.s + 20, all, false, false, 'wave', g.view(), X.t), next = X.strips.lay(p, g.phys.s + 230, all, false, false, 'wave', g.view(), X.t); let n = 0; while (!old.passed && n++ < 60) { hold(v); g.pur.bust = g.pur.under = 0; frame(60); }
  expect(old.passed && old.live, 'the strip was not driven over'); g.traffic.addPatrol(p, g.phys.s - 25, 2, 18); g.pur.t = 200; g.pur.free = 0; n = 0; while (!H.run.hold && !g.over && n++ < 240) { hold(12); g.pur.free = 0; g.pur.bust = Math.max(g.pur.bust, 0.97); frame(60); }
  expect(H.run.hold && old.live, `no card with the strip still there (${g.why})`); sn.s = s0; sn.v = v; H.game.continueChase(); hold(v); frame(60);
  const ahead = X.strips.list.filter((k) => k.live && k.passed && k.s > g.phys.s); expect(!ahead.length, `a used strip burns ${ahead[0] && (ahead[0].s - g.phys.s).toFixed(0)} m ahead of you`);
  expect(next.live && !next.passed, 'the strip further on went too'); for (let i = 0; i < 6 * 60 && !next.passed; i++) { g.pur.bust = 0; hold(v); frame(60); } expect(next.hit && X.tyres.flat > 0, 'the strip further on did not bite'); return `the next one, ${(next.s - s0).toFixed(0)} m on, bites`;
});
console.log(`${pass} of ${pass + fail} passed`); process.exit(fail ? 1 : 0);
