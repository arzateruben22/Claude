// node tests/pursuit-autopilot.mjs [--n=500] [--heats=2,3,4,5] [--seed=1] [--only=drives,walls,hands,rings,rules] [--held=40] [--kind=free|lean|brake]
// The Autopilot's proof (owner-refs/briefs/pursuit-drops-2026-12-21.md), in the real game without a browser (headless-game.mjs):
//   drives  n seeded activations at each heat, on every freeway a ring can stand on, four cars, the police on you: hands off,
//           leaning, braking out, in the hotter Pursuit's own rules (2026-12-22), nothing of them switched off: from Heat 3 its waves
//           (roadblocks, the truck, the wedge, spikes; on three drives in four one goes out just as it takes the wheel), nitro on
//           the road, the jets parting the traffic. No crash, no touch, no spike, no other road;
//           the hand-over straight, in a lane, clear ahead; and nothing hit in the second and a half after with no hand on it
//   walls   Heat 5's SWAT walls (2026-12-27), 2.5 to 10 s ahead as it takes the wheel, from any lane, the one they shut included, hands
//           off: past every one without a touch, and never handed over in its lane with less than 6 s to it (3 s until 2026-12-28)
//   hands   a thumb that leans already as it lets go (full or 0.6, let go a quarter or half a second later): never a crash more than
//           with no hand on it; one that never lets go takes the wheel gently; a fresh lean at once; a foot already on the brake
//   rings   whole runs: when rings come, where, that they come after another pickup and never to a player who stopped steering
//   rules   Founders' Road's clock, the police floor, gems and silver, restarts, a run an ad continued, Free Drive
import assert from 'node:assert/strict';
import { headlessGame } from './headless-game.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const N = +arg('n', 500), HEATS = arg('heats', '2,3,4,5').split(',').map(Number), SEED = +arg('seed', 1), ONLY = arg('only', 'drives,walls,hands,rings,rules').split(','), WHY = process.argv.includes('--why'), ONE = +arg('one', -1), KIND = arg('kind', ''), TRACE = process.argv.includes('--trace');
const MPH = 2.236936, DT = 1 / 120;
const { M } = await headlessGame({ extra: `export { cleanStretch, roomToSlow } from './src/game/pursuit/ring'; export { DROPS } from './src/game/pursuit/drops-table'; export { CHASE } from './src/game/pursuit/table';` });
const D = M.DROPS, A = D.autopilot;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const toasts = [], ev = Object.fromEntries(['hud', 'over', 'stage', 'loading', 'graphics', 'hudToggle', 'corner'].map((k) => [k, () => {}])); ev.toast = (x) => { toasts.push(x); };
const host = document.createElement('div'); host.parentElement = document.createElement('div');
const g = new M.Game(host, { ...M.loadSettings(), quality: 'low', style: 'standard', adaptive: false, owner: true }, ev);
await g.init();
// a wallet that has room, or not: what finds.ts asks of the real one (tests/pursuit-gems.mjs proves that one)
const purse = { road: 1e9, ride: 40, wallet: 'w', claims: [], cash: 0 };
g.drops.finds.left = () => ({ road: purse.road, ride: purse.ride, wallet: purse.wallet });
g.drops.finds.send = (c, done) => { purse.claims.push(c); done(Math.min(c.gems, purse.road)); };
g.drops.finds.pay = (n) => { purse.cash += n; };
let touches = 0; { const T = g.traffic, col = T.collide.bind(T); T.collide = (...a) => { const n = col(...a); touches += n; if (n && WHY && !told) { told = true; const p = g.phys, P = g.drops.pilot; for (const c of T.cars) { if (Math.hypot(c.x - p.x, c.z - p.z) < 7.5) console.log(`     touch at ${P.t.toFixed(2)} s (${P.on ? 'driving' : 'after'}): ${c.cop ? 'patrol car' : c.kind ?? ''} ds ${(c.s - p.s).toFixed(1)} d ${c.d.toFixed(2)} v ${c.v.toFixed(1)} t ${c.t?.toFixed?.(2)} ${c.from}>${c.to} cut ${c.lane}; mine d ${p.d.toFixed(2)} v ${p.vx.toFixed(1)}, lanes ${g.path.lanes}`); } } return n; }; }
let told = false;
const MAINS = g.net.mains.filter((m) => m.lanes >= D.ring.lanes), CARS = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e'];
const events = []; { const on = g.drops.on; g.drops.on = (e, n) => { events.push(e); on(e, n); }; }

async function chase(heat, seed, car, waves = false) {
  const r = rng(seed); Math.random = rng(seed + 7);
  localStorage.setItem('tsu.ownerCar', car); g.ownerPick = car;
  await g.start('survival', 'I-405 North', 'medium');
  delete g.endRun; g.why = ''; g.endRun = (why) => { g.over = true; g.why = why; };
  g.drops.quietRing = true; g.floorRule = false;
  let m, s; do { m = MAINS[Math.floor(r() * MAINS.length)]; s = 300 + r() * (m.end - 2000); } while (!M.cleanStretch(g.net, m, s, D.ring.room + 450));
  const v0 = (g.api.FLOOR_MPH[heat] + r() * 60) / MPH, lane = Math.floor(r() * m.lanes);
  g.placeCar(m, s, lane, v0); g.apLane = lane;
  g.traffic.reseed(seed); g.chase.reset({ seed, heat: 1, top: g.chase.top, mass: M.SPEC.mass }); g.traffic.share = heat >= 5 ? M.CHASE.thin[5] : 1; g.traffic.fill(g.view());
  const hp = heat >= 5 ? g.heat5Traffic : heat === 4 ? g.heat4Traffic : 1; for (const c of g.traffic.cars) c.v = c.v0 * hp;
  Object.assign(g.pur, { t: 60, bust: 0, spawnT: 0, free: 99, under: 0 }); g.chase.setHeat(heat); g.pur.heat = heat; g.copTune(); g.traffic.share = g.chase.thin;
  g.chase.rules.waves = waves;                                   // (the lane follower that drives up to the start knows no way round a roadblock)
  g.fastForward(5, {}, Math.max(30, v0 * 0.8));                 // the chase finds the car
  g.phys.vx = Math.max(g.phys.vx, v0);
  return r;
}

// as a ring is met: nobody just ahead in the lane, the car under control (a ring lies over a lane no car is about to reach)
// (nor is it a start when the car already drifts so fast at somebody beside it that no grip there is could stop it in time)
const ready = (heat) => {
  const q = g.phys, P = g.path, h = (P.heading(q.s - 7) + P.heading(q.s) + P.heading(q.s + 7)) / 3, rel = Math.sin(q.psi - h), bend = Math.asin(Math.sin(P.heading(q.s + 14) - P.heading(q.s - 14))) / 28 * q.vx * q.vx, vd = -q.vx * rel - q.vy, on = (w) => q.d + w * (0.3 + Math.abs(w) / 26), ends = [q.d, on(vd), on(vd + (bend - q.vx * q.r) * 0.26)], a = Math.min(...ends), b = Math.max(...ends);      // (as it moves now, and as it is being steered)
  return !g.drops.ring.shut(g.view(), g.drops.pilot.lying(P, q), g.chase, q.s, P.laneOf(q.d), ...D.ring.keep) && g.chase.tyres.flat <= 0 && g.drops.pilot.clearAhead(q, g.path, g.traffic) > 1.5 && Math.abs(q.vy) < 1.5 && Math.abs(bend) < D.ring.push && M.roomToSlow(P, q.s, q.vx) && Math.abs(vd) < 4 && q.vx > g.api.FLOOR_MPH[heat] / MPH * 0.8 && Math.abs(q.d - g.path.laneCenter(g.path.laneOf(q.d))) < 1.3
    && !g.traffic.cars.some((c) => { const ds = c.s - q.s; return c.path === g.path && ds > -6 && ds < Math.max(0, q.vx - c.v) * 1.2 + 6 && c.d > a - 2 && c.d < b + 2; });
};

if (ONLY.includes('drives')) for (const heat of HEATS) {
  const bad = [], sum = { v: 0, near: 0, pass: 0, lc: 0, off: 0, clear: 99, rel: 0, blind: 0, touch: 0, none: 0, more: 0, over: 0, strips: 0, room: 9, jets: 0, cans: 0, rows: {} };
  const kinds = { free: { n: 0, got: 0, laid: 0 }, lean: { n: 0, got: 0, laid: 0, branch: 0, branchGot: 0 }, brake: { n: 0, got: 0, laid: 0 } };
  const t0 = performance.now(); let done = 0, skipped = 0, used = new Set();
  for (let n = 0; done < (ONE >= 0 ? 1 : N) && skipped < 200; n++) {
    if (ONE >= 0) n = ONE;
    const seed = SEED * 1000003 + heat * 100000 + n, r = await chase(heat, seed, CARS[n % 4], n % 4 === 3);       // (one in four meets whatever the chase was at already)
    for (let i = 0; i < 24 && !g.over && !ready(heat); i++) g.fastForward(0.25, {}, 50);
    if (!g.over && !ready(heat)) { skipped++; if (ONE >= 0) break; continue; }
    if (g.over || g.path.main && !M.cleanStretch(g.net, g.path, g.phys.s, Math.min(g.path.end - g.phys.s - 1, D.ring.room)) || g.path.end - g.phys.s < D.ring.room || !g.path.main || g.path.lanes < D.ring.lanes) { skipped++; if (ONE >= 0) break; continue; }
    done++;
    const p = g.phys, road = g.path, kind = KIND || (n % 10 < 5 ? 'free' : n % 10 < 9 ? 'lean' : 'brake'), K = kinds[kind];
    used.add(road.label);
    // the police's own next wave on three drives in four, as it takes the wheel; the jets over it on some of Heat 5's, a nitro now on a third
    const P = g.drops.pilot, X = g.chase, Q = X.squad; X.rules.waves = true;
    if (heat >= 3 && n % 4 !== 3) { Q.air = 0; Q.wait = 0; Q.first = n % 8 === 0; }          // (its heat's first one, or any of its deck)
    if (heat >= 5 && n % 5 === 1) { X.jets.next = X.t + M.CHASE.jets.warn + r() * 5; X.jets.called = false; }
    if (n % 3 === 1) X.cans.next = X.t;
    const hits0 = g.collisions, near0 = g.nearMisses, over0 = g.overtakes, touch0 = touches, brakeAt = kind === 'brake' ? 1 + r() * 8 : 99;
    let lean = 0, leanT = 0, k = 0, vs = 0, last = road.laneOf(p.d), lc = 0, wrong = '';
    const spikes0 = X.strips.hits, passes0 = X.jets.passes, cans0 = X.burn.taken, t0r = X.t;
    told = false; g.pilotTake();
    while (P.on && !g.over && k < (A.secs + A.more + A.wall + 0.1) * 120) {
      if (kind === 'lean' && (leanT -= DT) <= 0) { lean = 0.7 * [-1, 0, 1, g.drops.line.side || 0][Math.floor(r() * 4)]; leanT = 0.6 + r() * 1.6; }
      if (heat < 5) X.bar.bar = Math.min(X.bar.bar, heat + 0.9);                                                    // (this heat's drives stay at it)
      g.fastForward(DT, { steer: lean, brake: k * DT > brakeAt ? 1 : 0 }); k++; vs += p.vx;
      if (TRACE && (k % 30 === 0 || k < 6)) console.log(`     ${P.t.toFixed(2)} d ${p.d.toFixed(2)} vd ${(P.vd ?? 0).toFixed(1)} v ${p.vx.toFixed(1)} prof ${P.plan.profile} blind ${P.seen.blind} off ${P.seen.off.toFixed(2)} | ` + g.traffic.cars.filter((c) => c.path === g.path && c.s - p.s > -12 && c.s - p.s < 160).sort((a, b) => a.s - b.s).slice(0, 9).map((c) => `${(c.s - p.s).toFixed(0)}:${c.d.toFixed(1)}@${c.v.toFixed(0)}${c.order ? 'O' : c.cop ? 'P' : c.leanBy ? 'L' : ''}${c.t >= 0 ? '>' + g.path.laneCenter(c.to).toFixed(0) : ''}`).join(' ') + ' | ' + P.hazards.map((h) => `${(h.s - p.s).toFixed(0)}m ${(h.d - h.hw).toFixed(1)}..${(h.d + h.hw).toFixed(1)}`).join(';'));
      const l = g.path.laneOf(p.d); if (l !== last) { lc++; last = l; }
      if (g.path !== road && g.path !== road.next) wrong = g.path.label || 'a ramp';
    }
    const rel = Math.abs(Math.atan2(Math.sin(p.psi - g.path.heading(p.s)), Math.cos(p.psi - g.path.heading(p.s)))) * 57.3, clear = P.clearAhead(p, g.path, g.traffic), secs = k * DT, L = g.drops.line;
    const mid = Math.abs(p.d - g.path.laneCenter(g.path.laneOf(p.d)));
    const walled = X.wall.list.map((w) => (w.live && w.path === g.path && w.s > p.s && (w.s - p.s) / p.vx < A.wallIn && p.d + Math.min(0, -p.vx * Math.sin(p.psi - g.path.heading(p.s)) * 0.5) < w.d + w.wid / 2 + 1.2 ? `a wall ${((w.s - p.s) / p.vx).toFixed(1)} s ahead in its lane` : '')).find(Boolean);
    const why = g.why;
    for (const w of Q.log) for (const q of w.rows) if (q.metAt >= t0r) sum.rows[q.kind] = (sum.rows[q.kind] ?? 0) + 1;
    sum.jets += X.jets.passes - passes0; sum.cans += X.burn.taken - cans0;
    if (!g.over) g.fastForward(1.5, kind === 'brake' ? { steer: 0, throttle: 0, brake: 0.5 } : { steer: 0, throttle: 1, brake: 0 });        // nobody at the wheel
    const spike = X.strips.hits - spikes0, hits = g.collisions - hits0, touch = touches - touch0, over = g.over;
    const say = [over && 'over: ' + (why || g.why + ' after it'), hits && hits + ' hits', touch && touch + ' touches', spike && 'spikes', wrong && 'wrong road ' + wrong, P.on && 'still on', !over && rel > 2 && 'crooked ' + rel.toFixed(1), !over && kind !== 'brake' && clear < 1.5 && 'not clear ' + clear.toFixed(1), !over && kind !== 'brake' && walled].filter(Boolean).join(', ');
    if (say) bad.push(`#${n} ${road.label} ${kind}: ${say}`);
    if (WHY && (say || ONE >= 0)) console.log(`  #${n} ${road.label} ${CARS[n % 4]} ${kind} ${secs.toFixed(1)} s ${(vs / k * MPH).toFixed(0)} mph: ${say} (blind ${P.seen.blind}, off ${P.seen.off.toFixed(2)})`);
    K.n++; K.got += L.taken; K.laid += L.laid; if (kind === 'lean' && L.side) { K.branch++; }
    sum.v += vs / k; sum.near += g.nearMisses - near0; sum.pass += g.overtakes - over0; sum.lc += lc; sum.off = Math.max(sum.off, P.seen.off); sum.blind += P.seen.blind; sum.touch += touch; sum.rel = Math.max(sum.rel, rel);
    if (kind !== 'brake') { sum.clear = Math.min(sum.clear, clear); sum.more = Math.max(sum.more, secs - A.secs); } sum.mid = Math.max(sum.mid ?? 0, mid);
  }
  const f = (x) => `${(x.got / x.n).toFixed(2)} of ${(x.laid / x.n).toFixed(2)}`;
  if (!done) { console.log('(no such start)'); continue; }
  console.log(`Heat ${heat}: ${done} activations on ${used.size} carriageways, ${bad.length} bad; mean ${(sum.v / done * MPH).toFixed(0)} mph, ${(sum.pass / done).toFixed(1)} passes, ${(sum.near / done).toFixed(1)} near misses, ${(sum.lc / done).toFixed(1)} lanes changed; met and passed: ${['strip', 'block', 'truck', 'wedge'].map((q) => `${sum.rows[q] ?? 0} ${q}${(sum.rows[q] ?? 0) === 1 ? '' : 's'}`).join(', ')}, the jets ${sum.jets} times; nitro taken ${sum.cans}; plans with no clear way ${sum.blind}; `
    + `gems taken hands off ${f(kinds.free)}, leaning ${f(kinds.lean)}, braked out ${f(kinds.brake)}; hand-over: at most ${sum.rel.toFixed(2)} degrees off, ${sum.mid.toFixed(2)} m off its lane, at least ${sum.clear.toFixed(1)} s clear, at most ${sum.more.toFixed(1)} s late; ${skipped} starts passed over (wrecked before it, or no driver could have); ${((performance.now() - t0) / done).toFixed(0)} ms each`);
  for (const b of bad.slice(0, 40)) console.log('   ' + b);
  if (done >= 10 && sum.pass < done) { console.log(`   NOT OK - an empty road: ${sum.pass} cars passed in ${done} rides`); process.exitCode = 1; }      // (it was empty once, unnoticed: the made-up Environment lacked a field that Traffic reads)
  if (bad.length) process.exitCode = 1;
}

let fails = 0; const test = async (name, fn) => { try { const more = await fn(); console.log(`ok - ${name}${more ? ': ' + more : ''}`); } catch (e) { fails++; process.exitCode = 1; console.log(`NOT OK - ${name}: ${e.message}`); } };
if (ONLY.includes('walls')) await test('Heat 5: the SWAT walls, hands off', async () => {
  const n = +arg('walls', 60), bad = [], from = [0, 0], S = M.CHASE.swat; let k = 0, least = 99, soon = 99;
  for (let i = 0; k < n && i < n * 8; i++) {
    const seed = 9000003 + i, r = await chase(5, seed, CARS[i % 4]); for (let q = 0; q < 24 && !g.over && !ready(5); q++) g.fastForward(0.25, {}, 50);
    const p = g.phys, road = g.path, X = g.chase, W = X.wall; if (g.over || !ready(5) || !road.main || road.lanes < 4) continue;
    let s = p.s + p.vx * (2.5 + r() * 5); const end = p.s + p.vx * 10; while (s < end && W.fit(road, s, g.net)) s += 10; if (s >= end) continue;
    for (const w of W.list) w.live = false; const w = W.put(W.list[0], road, s, X.t, s - p.s); for (const c of g.traffic.cars) if (c.path === road && (c.lane === 0 || c.to === 0) && c.s > s - 150 && c.s < s + 40) c.v = -1;      // (in a run it has stood there for a mile: nobody is left in its lane)
    k++; from[road.laneOf(p.d) ? 1 : 0]++; X.rules.waves = true; g.pilotTake(); const P = g.drops.pilot; let held = 0;
    while (!g.over && g.path === road && p.s < s + S.long + 30 && held < 1.5) { const on = P.on; g.fastForward(DT, { steer: 0, throttle: 1, brake: 0 }); if (!P.on) { if (on && road.laneOf(p.d) === 0 && p.s < s) soon = Math.min(soon, (s - p.s) / p.vx); held += DT; } }
    if (g.why) bad.push(`#${i} ${road.label}: ${g.why}, ${P.on ? 'driving' : 'after it'}, ${(s - p.s).toFixed(0)} m before it`); else if (w.passed) least = Math.min(least, w.gap);
  }
  assert.ok(k >= n * 0.8, `only ${k} starts`); assert.ok(!bad.length, `${bad.length} of ${k}: ${bad.slice(0, 5).join('; ')}`); assert.ok(soon >= A.wallIn, `handed over ${soon.toFixed(1)} s before one, in its lane`);
  return `${k} walls, ${from[0]} from the lane they shut, ${from[1]} from another: none touched, ${least.toFixed(2)} m the nearest${soon < 99 ? `; handed over in its lane ${soon.toFixed(1)} s before one at the soonest` : ''}`;
});
if (ONLY.includes('hands')) for (const heat of HEATS) {
  // n starts as a ring is met; the lean is held from 2 s before the hand-over until `rel` s after it. What came of it in the 2.5 s after
  const n = +arg('held', 40), drive = async (s, rel) => {
    const o = { crash: 0, soon: 0, yaw: 0, at: [0, 0, 0] };
    for (let i = 0, k = 0; k < n; i++) {
      const seed = 7000003 + heat * 100000 + i; await chase(heat, seed, CARS[i % 4]);
      for (let q = 0; q < 24 && !g.over && !ready(heat); q++) g.fastForward(0.25, {}, 50);
      if (g.over || !ready(heat) || !g.path.main || g.path.lanes < D.ring.lanes || !M.cleanStretch(g.net, g.path, g.phys.s, D.ring.room)) continue;
      k++; g.chase.rules.waves = true; g.pilotTake(); const P = g.drops.pilot, p = g.phys, d = i % 2 ? 1 : -1, pad = (on) => ({ steer: on ? s * d : 0, throttle: 1, brake: 0 });
      while (P.on && !g.over) g.fastForward(DT, pad(P.left < 2));
      if (g.over) continue;                                          // (the drives above are the proof of the ride itself)
      const d0 = p.d, road = g.path;
      for (let j = 1; j <= 300 && !g.over; j++) {
        g.fastForward(DT, pad(j * DT <= rel)); if (j <= 60) o.yaw = Math.max(o.yaw, Math.abs(p.r)); if (g.over && j < 120) o.soon++;
        if ([60, 120, 180].includes(j) && g.path === road) o.at[j / 60 - 1] += (p.d - d0) * d / n;
      }
      if (g.over) o.crash++;
    }
    return o;
  };
  await test(`Heat ${heat}: a thumb still leaning as it lets go`, async () => {
    const off = await drive(0, 0), said = [];
    for (const [s, rel] of [[0.75, 0.25], [0.75, 0.5], [0.6, 0.25], [0.6, 0.5]]) { const o = await drive(s, rel); said.push(o.crash); // (let go within a quarter second: as with no hand on it. Half a second is steering now: a crash in twenty more, at most)
      assert.ok(o.crash <= off.crash + (rel > 0.3 ? n / 20 : 0), `held ${s}, let go ${rel} s after: ${o.crash} of ${n} crash, hands off ${off.crash}`); }
    // never let go: gently in the first half second, then the car goes his way, more and more
    const on = await drive(0.75, 9), [a, b, c] = on.at;
    assert.ok(on.soon <= off.soon + n / 20 && on.yaw <= off.yaw + 0.15, `never let go: ${on.soon} crash within a second, ${on.yaw.toFixed(2)} rad/s in the first half`); assert.ok(Math.abs(a) < 0.5 && b > a + 0.5 && c > b + 1, `${on.at.map((x) => x.toFixed(1))} m his way`);
    return `hands off ${off.crash} of ${n} crash in the 2.5 s after, held and let go ${said.join(', ')}; never let go: ${on.at.map((x) => x.toFixed(1)).join(', ')} m his way after 0.5, 1 and 1.5 s`;
  });
}
if (ONLY.includes('rings')) {
  // whole runs at a steady heat, driven by the game's own lane follower with its steering counted as the player's
  const run = async (seed, secs, steers, want = 'ring', heat = 5) => {
    await chase(heat, seed, CARS[seed % 4], heat < 5); g.drops.quietRing = false;
    const R = g.drops.ring; R.reset(true, seed); g.collisions = 0; let last = null; const out = [];
    for (let k = 0; k < secs * 120 && true; k++) {
      if (g.over) { g.over = false; g.traffic.clearAround(g.phys.x, g.phys.z); }        // (the lane follower is no hero: the clock is what is looked at)
      g.pur.bust = 0; if (heat < 5) g.chase.bar.bar = Math.min(g.chase.bar.bar, heat + 0.9);
      const ring = R.live && R.path === g.path ? R : null; if (ring && want === 'ring') g.apLane = ring.lane;
      if (g.drops.pilot.on) g.fastForward(DT, {}); else { g.fastForward(DT, {}, 62); g.drops.ownSteer = steers; }
      const l = R.log[R.log.length - 1]; if (l && l !== last) { last = l; out.push(l); }
    }
    return { log: out, why: { ...R.why }, others: g.pickups.stats };
  };
  await test('a ring about every 60 to 75 s for a player who drives', async () => {
    const gaps = [], first = []; let taken = 0, rings = 0;
    for (let i = 0; i < 12; i++) {
      const o = await run(9000 + i, 300, true); rings += o.log.length;
      o.log.forEach((l, j) => { if (l.end === 'taken') taken++; if (!j) first.push(l.placedT); else if (o.log[j - 1].end !== 'police') gaps.push(l.placedT - o.log[j - 1].reachedT - (o.log[j - 1].end === 'taken' ? A.secs : 0)); });
    }
    gaps.sort((a, b) => a - b); const q = (x) => gaps[Math.floor(x * (gaps.length - 1))].toFixed(0);
    assert.ok(rings > 20 && gaps[0] > 53, `soonest ${q(0)}`);
    return `${rings} rings in 12 runs of 5 minutes, ${taken} driven through; from the end of one to the next: ${q(0)} s at least, half within ${q(0.5)} s, nine in ten within ${q(0.9)} s; the first at ${Math.min(...first).toFixed(0)} s at the soonest`;
  });
  await test('a ring that is up stays up: traffic never takes it, the police seldom, never close by, and none leads into a lane they close', async () => {
    let up = 0, out = 0, near = 1e9, late = 0, shut = 0; const R = g.drops.ring, tick = R.tick.bind(R);
    // (as each is driven through: is police hardware in its lane within the next seconds?)
    R.tick = (dt, v, ...a) => { const was = R.live, gap = R.s - v.s, took = tick(dt, v, ...a); if (was && !R.live && R.log.at(-1).end === 'police') { out++; near = Math.min(near, gap); } if (took && R.shut(v, a[6], g.chase, R.s, R.lane, 0, 4.4)) shut++;   // (4.5 s, one step's rounding less)
      return took; };
    for (const h of HEATS) for (let i = 0; i < 10; i++) { const o = await run(9300 + i + h * 50, 150, true, 'ring', h); up += o.log.filter((l) => l.end).length; late = Math.max(late, ...o.log.map((l) => l.placedT)); }
    delete R.tick;
    assert.ok(up > 30 && out <= up * 0.12, `${out} of ${up} went out`); assert.ok(near > 100, `one went out ${near.toFixed(0)} m ahead`); assert.equal(shut, 0);
    return `${out} of ${up} went out before they were reached${out ? `, the nearest ${near.toFixed(0)} m ahead` : ''}`;
  });
  await test('never a second one for a player who stopped steering', async () => {
    let second = 0, rode = 0;
    for (let i = 0; i < 6; i++) { const o = await run(9100 + i, 240, false); const t = o.log.findIndex((l) => l.end === 'taken'); if (t >= 0) { rode++; second += o.log.length - t - 1; } }
    assert.ok(rode > 0); assert.equal(second, 0); return `${rode} rides in 6 runs, ${second} rings after them`;
  });
}
if (ONLY.includes('rules')) {
  const ride = (secs = 13, c = {}) => { let k = 0; g.pilotTake(); while (g.drops.pilot.on && !g.over && k++ < secs * 120) g.fastForward(DT, c); };
  const fresh = async (seed) => { for (let i = 0; ; i++) { await chase(5, seed + i * 17, 'rossini-gt'); if (!g.over) return; } };
  await test("Founders' Road's 4:00 leaves out the seconds it drove", async () => {
    await fresh(4242); const pr = g.progress, was = pr.chase.bind(pr), seen = []; pr.chase = (t, h) => { seen.push(t); was(t, h); };
    g.pur.t = 100; g.fastForward(0.5, {}, 60); const a = seen.at(-1), n = seen.length; g.pilotTake(); let k = 0; while (g.drops.pilot.on) { g.fastForward(DT, {}); k++; }
    assert.ok(seen.length - n <= 1, 'not credited while it drives (the step it lets go in is the player\'s)'); g.fastForward(1, {}, 60); pr.chase = was; delete pr.chase;
    const d = seen.at(-1) - a; assert.ok(!g.over, g.why); assert.ok(Math.abs(d - 1) < 0.05, `the clock moved ${d}`); return `${(k * DT).toFixed(1)} s driven by it, the clock moved ${d.toFixed(2)} s for the 1 s after`;
  });
  await test('hands off: the path\'s gems are taken, written once when the run ends', async () => {
    await fresh(43); purse.claims.length = 0; ride(); const F = g.drops.finds, L = g.drops.line; g.fastForward(1, {}, 60);
    const n = L.taken; assert.ok(n >= 3, `${n}`); assert.equal(purse.claims.length, 0, 'nothing written on the way'); assert.equal(F.run.gems, n);
    g.drops.settle(); g.drops.settle(); assert.deepEqual(purse.claims.map((c) => [c.from, c.gems]), [['road', n]]); return `${n} of ${L.laid}`;
  });
  await test('past the day\'s limit the same line is silver, and pays cash', async () => {
    await fresh(44); purse.road = 2; purse.claims.length = 0; purse.cash = 0; g.drops.finds.begin(true); events.length = 0; ride(); const n = g.drops.line.taken; g.drops.settle(); purse.road = 1e9;
    const gold = events.filter((e) => e === 'gem').length, silver = events.filter((e) => e === 'silver').length;
    assert.equal(gold + silver, n); assert.ok(gold <= 2 && silver >= 1); assert.equal(purse.cash, silver * 10); return `${gold} gems, ${silver} silver, ${purse.cash} cash`;
  });
  await test('a run an ad continued, Free Drive and a street chase lay no gems', async () => {
    await fresh(45); g.drops.close(); ride(); assert.equal(g.drops.line.laid, 0); assert.equal(g.drops.ring.on, true);
    await g.start('free', 'I-405 North'); assert.equal(g.drops.ring.on, false); assert.equal(g.drops.finds.open, false);
  });
  await test('the brake gives the car back within half a second (or as soon as it is past whoever it is going round)', async () => {
    let worst = 0; for (let i = 0; i < 20; i++) { await fresh(500 + i * 1000); g.pilotTake(); g.fastForward(1 + i * 0.4, {}); if (!g.drops.pilot.on) continue; let k = 0; while (g.drops.pilot.on && k < 240) { g.fastForward(DT, { brake: 1 }); k++; } worst = Math.max(worst, k * DT); assert.equal(g.drops.pilot.ended, 'brake'); assert.equal(g.phys.handling, g.settings.handling); }
    assert.ok(worst <= A.give + A.giveMore + 0.02, `${worst}`); return `${worst.toFixed(2)} s at most`;
  });
  await test('a brake held already as it takes the wheel asks for nothing; let go and pressed again, it gives the car back', async () => {
    const P = g.drops.pilot; await fresh(61); g.fastForward(0.1, { brake: 1 }); g.pilotTake(); g.fastForward(3, { brake: 1 }); assert.ok(P.on, `the ride ended after ${P.t.toFixed(2)} s: ${P.ended}`);
    g.fastForward(0.2, { brake: 0 }); assert.ok(P.on); let k = 0; while (P.on && k < 240) { g.fastForward(DT, { brake: 1 }); k++; }
    assert.equal(P.ended, 'brake'); return `still driving after 3 s, then the car back in ${(k * DT).toFixed(2)} s`;
  });
  await test('a fresh lean after it is the player\'s at once: let go and lean again, the other way, or further', async () => {
    for (const [held, then] of [[0.75, [0, 1]], [0.75, [-1]], [0.4, [1]], [0, [0.6]]]) {
      await fresh(62); g.chase.rules.waves = false; ride(13, { steer: held }); assert.ok(!g.over && g.drops.pilot.coast >= 0); g.fastForward(DT, { steer: held }); assert.ok(g.drops.pilot.coast >= 0, 'held on: not yet');
      for (const s of then) g.fastForward(DT, { steer: s }); assert.equal(g.drops.pilot.coast, -1, `${held} then ${then}`); assert.equal(g.input.c.steer, then.at(-1));
    }
  });
  await test('the wheel pushed hard over takes the car back in half a second; a tap or a light lean does not', async () => {
    const P = g.drops.pilot; let worst = 0;
    for (let i = 0; i < 12; i++) {
      const d = i % 2 ? 1 : -1; await fresh(700 + i * 1000); g.chase.rules.waves = false; g.pilotTake(); g.fastForward(1 + i * 0.5, {}); if (!P.on) continue;
      g.fastForward(0.3, { steer: d }); assert.ok(P.on, 'a tap'); g.fastForward(0.1, { steer: 0 }); g.fastForward(0.7, { steer: 0.6 * d }); assert.ok(P.on || P.ended === 'done', 'a light lean'); if (!P.on) continue;
      let k = 0; while (P.on && k < 240) { g.fastForward(DT, { steer: d }); k++; } assert.equal(P.ended, 'steer'); assert.equal(g.phys.handling, g.settings.handling);
      while (g.drops.pilot.coast >= 0 && k < 240) { g.fastForward(DT, { steer: d }); k++; } assert.ok(Math.abs(g.input.c.steer - d) < 0.05, `the wheel is at ${g.input.c.steer}`); worst = Math.max(worst, k * DT);
    }
    assert.ok(worst > 0 && worst <= A.takeFor + A.heldIn + 0.05, `${worst}`); return `all his ${worst.toFixed(2)} s after he pushes, at most`;
  });
  await test('hard over already as it takes the wheel: it drives; let up and pushed again, or its time up, the car is his', async () => {
    const P = g.drops.pilot; await fresh(61); g.chase.rules.waves = false; g.fastForward(0.05, { steer: 1 }); g.pilotTake(); g.fastForward(2, { steer: 1 }); assert.ok(P.on, `${P.t} ${P.ended}`);
    g.fastForward(0.1, { steer: 0 }); g.fastForward(0.5, { steer: 1 }); assert.equal(P.ended, 'steer');
    await fresh(62); g.chase.rules.waves = false; g.fastForward(0.05, { steer: 1 }); g.pilotTake(); let k = 0; while (P.on && k < 2400) { g.fastForward(DT, { steer: 1 }); k++; } assert.ok(k * DT <= A.secs + A.takeFor + 0.05, `${k * DT}`);
  });
  await test('a setting changed in the middle of a ride leaves its handling alone, and the new one is the player\'s after it', async () => {
    await fresh(63); const was = g.settings; g.updateSettings({ ...was, handling: 0 }); g.pilotTake(); g.fastForward(1, {}); g.setPaused(true);
    g.updateSettings({ ...g.settings, music: 0.3 }); assert.equal(g.phys.handling, A.handling); g.updateSettings({ ...g.settings, handling: 1 }); assert.equal(g.phys.handling, A.handling);
    g.paused = false; ride(0); let k = 0; while (g.drops.pilot.on && !g.over && k++ < 1600) g.fastForward(DT, {}); assert.ok(!g.over, g.why); assert.equal(g.phys.handling, 1);
    g.updateSettings({ ...g.settings, handling: 0.5 }); assert.equal(g.phys.handling, 0.5); g.updateSettings(was);
  });
  await test('no unit\'s meter fills for the four seconds after it, and it does again from then on', async () => {
    await fresh(51); g.chase.rules.waves = false; ride(); assert.ok(g.drops.mercy > A.free - 0.1); g.pur.bust = 0; let during = 0, k = 0;
    const slow = () => { g.phys.vx = Math.min(g.phys.vx, 20); let c = g.traffic.cops[0]; if (!c) { g.traffic.addKind('patrol', g.path, g.phys.s - 40, g.path.laneOf(g.phys.d), 20); c = g.traffic.cops[0]; } if (c) { c.path = g.path; c.s = c.ps = g.phys.s - 12; c.d = c.pd = g.phys.d; c.v = 20; } g.fastForward(DT, {}); };
    while (g.drops.mercy > 0.02 && !g.over && k++ < 600) { slow(); during = Math.max(during, g.pur.bust); }
    let after = 0; for (k = 0; k < 240 && !g.over; k++) { slow(); after = Math.max(after, g.pur.bust); }
    assert.equal(during, 0); assert.ok(after > 0 || g.over, 'the meter is back'); return `0 in ${A.free} s, then ${after.toFixed(2)}`;
  });
  await test('what it asks of the road and the police ends with it: cars, spikes, the losing clock, the radio line', async () => {
    await fresh(52); const X = g.chase, T = g.traffic; assert.deepEqual([T.steady, X.squad.fair, X.pilot], [0, null, false], 'nothing before it');
    X.radio.reset(); g.pilotTake(); assert.equal(X.radio.id, 'pilot'); g.fastForward(1, {}); assert.ok(T.steady === A.steady && X.squad.fair && X.pilot);
    ride(); let k = 0; while ((g.drops.pilot.coast >= 0 || X.pilot) && !g.over && k++ < 400) g.fastForward(DT, {}); g.fastForward(DT * 2, {}); assert.deepEqual([T.steady, X.squad.fair, X.pilot, T.cop.ease], [0, null, false, 0], 'nothing after it');
  });
  await test('a reset, a crash or a new run takes it off and leaves nothing behind', async () => {
    await fresh(47); g.pilotTake(); g.fastForward(1, {}); g.resetCar(); assert.equal(g.drops.pilot.on, false); assert.equal(g.phys.handling, g.settings.handling);
    await fresh(48); g.pilotTake(); g.fastForward(1, {}); await fresh(49); assert.equal(g.drops.pilot.on, false); assert.equal(g.drops.driven, 0); assert.equal(g.drops.gems.list.length, 0); assert.equal(g.traffic.cop.ease, 0);
  });
}
console.log(process.exitCode ? 'FAILED' : 'PASS pursuit-autopilot');
process.exit(process.exitCode ?? 0);
