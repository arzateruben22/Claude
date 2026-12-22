// node --experimental-strip-types --no-warnings --test tests/cops-robbers.mjs
// Cops & Robbers' rules (src/game/copsRobbers.ts) and the computer Robber's choices on the real Anaheim street graph
// (LocalTraffic.flee), without a browser. Brief: owner-refs/briefs/cops-and-robbers-2026-12-21.md, "Tests required".
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { outputFiles } = await build({
  stdin: { contents: "export * from './src/game/copsRobbers'; export { StreetGraph } from './src/game/anaheim/StreetGraph'; export { LocalTraffic } from './src/game/anaheim/LocalTraffic'; export { TagBot, walk, BOT, lotDoor } from './src/game/anaheim/TagBot'; export { CITY_STARTS } from './src/game/settings'; export { LOT_START } from './src/onfoot/lot57/coords'; export { isVenueRoad, LOT57_ROAD, BAR_ROAD } from './src/game/venue-names'; export { rng } from './src/game/util'; export { COURTS } from './src/game/anaheim/LotSurface'; export { Player, WALK, JOG } from './src/onfoot/lot57/player'; export { WalkGrid } from './src/onfoot/lot57/walkgrid'; export { ColliderSet } from './src/onfoot/lot57/collide'", loader: 'ts', resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const { TagRules, TAG, handsOver, money, clock, StreetGraph, LocalTraffic, CITY_STARTS, LOT_START, isVenueRoad, LOT57_ROAD, BAR_ROAD, rng } = M;

const DT = 1 / 120;
const ring = { x: 0, z: 0, r: 500 };
const actor = (x, z = 0, v = 10, extra = {}) => ({ x, z, y: 0, v, venue: false, ...extra });
const run = (r, seconds, a, b) => { const ev = []; for (let t = 0; t < seconds - 1e-9; t += DT) ev.push(...r.step(DT, [typeof a === 'function' ? a(r) : a, typeof b === 'function' ? b(r) : b])); return ev; };
const near = (a, b, e = 0.05) => Math.abs(a - b) <= e;

test('cash: $10 a second while moving, nothing standing still or for the Cop', () => {
  const r = new TagRules(0, ring);
  run(r, 10, actor(0, 0, 10), actor(200, 0, 10));
  assert.ok(near(r.cash[0], 100), `robber ${r.cash[0]}`);
  assert.equal(r.cash[1], 0);
  const still = new TagRules(0, ring);
  run(still, 5, actor(0, 0, 1), actor(200));
  assert.equal(still.cash[0], 0, 'under 5 mph banks nothing');
});

test('HOT (Cop within 25 m) doubles, the last 15 s double, and they stack to x4', () => {
  const r = new TagRules(0, ring);
  run(r, 10, actor(0), actor(20));     // HOT, not last
  assert.ok(near(r.cash[0], 200), `hot ${r.cash[0]}`);
  assert.equal(r.hot, true);
  const l = new TagRules(0, ring);
  const ev = run(l, 75, actor(0), actor(300));    // 75 s plain: 750
  ev.push(...run(l, 5, actor(0), actor(300)));   // last 15: x2
  assert.ok(ev.some((e) => e.kind === 'last'), 'the last-15 event');
  assert.ok(near(l.cash[0], 750 + 100, 0.2), `last ${l.cash[0]}`);
  run(l, 5, actor(0), actor(20));       // last + HOT: x4
  assert.ok(near(l.cash[0], 850 + 200, 0.4), `x4 ${l.cash[0]}`);
  assert.equal(l.rate(true, true), 40);
});

test('a touch at 5 m moves the bag (+$100), not at 6 m; nor across a 3 m height difference', () => {
  const r = new TagRules(0, ring);
  let ev = r.step(DT, [actor(0), actor(6)]);
  assert.equal(r.holder, 0, 'no tag at 6 m');
  ev = r.step(DT, [actor(0), actor(5)]);
  assert.deepEqual(ev.find((e) => e.kind === 'tag'), { kind: 'tag', by: 1 });
  assert.equal(r.holder, 1); assert.equal(r.cash[1], 100); assert.equal(r.swaps, 1);
  const deck = new TagRules(0, ring);
  deck.step(DT, [actor(0), actor(2, 0, 10, { y: 3.5 })]);
  assert.equal(deck.holder, 0, 'a car on the deck above is no touch');
});

test('3 s grace: no tag-back for 3 s after a swap', () => {
  const r = new TagRules(0, ring);
  r.step(DT, [actor(0), actor(4)]);
  assert.equal(r.holder, 1);
  run(r, 2.9, actor(0), actor(4));
  assert.equal(r.holder, 1, 'tag-back inside the grace');
  run(r, 0.2, actor(0), actor(4));
  assert.equal(r.holder, 0, 'tag-back after the grace');
  assert.equal(r.swaps, 2); assert.ok(r.cash[0] >= 100 && r.cash[0] < 105, `${r.cash[0]}`);   // +$100, then 0.1 s HOT as Robber
});

test('bounds: 3 s outside the ring hands the bag over without the $100', () => {
  const r = new TagRules(0, ring);
  run(r, 2.9, actor(520), actor(0));
  assert.equal(r.holder, 0);
  const ev = run(r, 0.2, actor(520), actor(0));
  assert.deepEqual(ev.find((e) => e.kind === 'handover'), { kind: 'handover', to: 1, why: 'ring' });
  assert.equal(r.holder, 1); assert.ok(r.cash[1] < 5, 'no tag bonus');   // (a tenth of a second banked as the new Robber)
});

test('the lot rule: 3 s on Vega & Vinnie\'s aisle hands over; Diamond Boulevard\'s lot does not (the stash, step 7)', () => {
  assert.equal(handsOver(BAR_ROAD), true);
  assert.equal(handsOver(LOT57_ROAD), false);
  assert.equal(handsOver('State College Boulevard'), false);
  const r = new TagRules(0, ring);
  const ev = run(r, 3.05, actor(0, 0, 10, { venue: handsOver(BAR_ROAD) }), actor(300));
  assert.ok(ev.some((e) => e.kind === 'handover' && e.why === 'lot'), JSON.stringify(ev));
  const d = new TagRules(0, ring);
  run(d, 10, actor(0, 0, 10, { venue: handsOver(LOT57_ROAD) }), actor(300));
  assert.equal(d.holder, 0, 'Diamond Boulevard keeps the bag');
});

test('the cash drop: +$150 to the Robber driving through it; the Cop cannot take it', () => {
  const r = new TagRules(0, ring);
  r.drop = { x: 100, z: 0 };
  run(r, 1, actor(0), actor(100));   // the Cop sits on the drop
  assert.ok(r.drop, 'the Cop took the drop');
  const ev = r.step(DT, [actor(97), actor(300)]);
  assert.deepEqual(ev.find((e) => e.kind === 'drop'), { kind: 'drop', by: 0 });
  assert.equal(r.drop, null);
  assert.ok(near(r.cash[0], 10 + 150, 0.2), `${r.cash[0]}`);
});

test('ends at exactly 90 s with +$50 to the holder; nothing after', () => {
  const r = new TagRules(0, ring);
  let end = null, at = -1;
  for (let i = 0; i < 120 * 100 && !end; i++) { const ev = r.step(DT, [actor(0), actor(300)]); end = ev.find((e) => e.kind === 'end'); at = r.t; }
  assert.ok(end, 'no end');
  assert.ok(near(at, 90, 1e-6), `ended at ${at}`);
  assert.ok(near(r.cash[0], 750 + 300 + 50, 0.5), `cash ${r.cash[0]}`);   // 75 s x1 + 15 s x2 + 50
  assert.equal(end.winner, 0);
  const before = r.cash[0];
  assert.deepEqual(r.step(DT, [actor(0), actor(300)]), []);
  assert.equal(r.cash[0], before);
});

test('a tie goes to the bag holder', () => {
  const r = new TagRules(1, ring);
  r.cash = [500, 450];
  r.t = TAG.ROUND - DT / 2;
  const ev = r.step(DT, [actor(0, 0, 0), actor(300, 0, 0)]);   // standing still: only the +$50
  assert.deepEqual(r.cash, [500, 500]);
  assert.equal(ev.find((e) => e.kind === 'end').winner, 1);
});

test('the same results with the actors swapped (one rule for both)', () => {
  const script = (t) => [actor(Math.min(200, t * 12), 0, 12), actor(Math.max(0, 260 - t * 20), 3, 20)];
  const a = new TagRules(0, ring), b = new TagRules(1, ring);
  const ea = [], eb = [];
  for (let i = 0; i < 120 * 95; i++) {
    const [p, q] = script(a.t);
    ea.push(...a.step(DT, [p, q])); eb.push(...b.step(DT, [q, p]));
  }
  assert.ok(near(a.cash[0], b.cash[1], 1e-6) && near(a.cash[1], b.cash[0], 1e-6), `${a.cash} vs ${b.cash}`);
  assert.equal(a.swaps, b.swaps); assert.ok(a.swaps >= 1);
  assert.equal(a.winner, 1 - b.winner);
  assert.deepEqual(ea.map((e) => e.kind), eb.map((e) => e.kind));
});

test('formats: money and clock', () => {
  assert.equal(money(2340), '$2,340');
  assert.equal(clock(90), '1:30'); assert.equal(clock(72.2), '1:13'); assert.equal(clock(0), '0:00');
  assert.equal(TAG.CREDITS_WIN, 40); assert.equal(TAG.CREDITS_LOSS, 20);
});

// ------------------------------------------------------------------------------------------------ flee, real graph
const graph = new StreetGraph();
const local = new LocalTraffic(graph);
const pt = CITY_STARTS.find((s) => s.label === 'Anaheim: Platinum Triangle');
const arena = { ...M.ARENA, r: TAG.RING };
const endOf = (p) => ({ x: p.xs[p.n - 1], z: p.zs[p.n - 1] });

test('the arena holds the Platinum Triangle start, the round\'s start and the whole Diamond Boulevard lot', () => {
  assert.ok(Math.hypot(pt.x - arena.x, pt.z - arena.z) < arena.r - 80);
  assert.ok(Math.hypot(M.ARENA_START.x - arena.x, M.ARENA_START.z - arena.z) < arena.r - 200);
  const lot = M.COURTS.find((c) => c.road === LOT57_ROAD);
  for (const [x, z] of lot.ring) assert.ok(Math.hypot(x - arena.x, z - arena.z) < arena.r - 40, `lot corner ${x},${z} at ${Math.hypot(x - arena.x, z - arena.z).toFixed(0)} m`);
  assert.ok(Math.hypot(LOT_START.x - arena.x, LOT_START.z - arena.z) < arena.r - 80);
});

test('flee on the real graph: 200 poses, never a venue road, in the arena when it can be, distance grows in 80 %+', () => {
  const R = rng(2112);
  const roads = graph.links.filter((l) => !isVenueRoad(l.label) && !l.departure && l.path().len > 40 &&
    Math.hypot(l.path().xs[0] - arena.x, l.path().zs[0] - arena.z) < arena.r);
  let poses = 0, grew = 0, inside = 0, couldStay = 0;
  for (let k = 0; k < 2000 && poses < 200; k++) {
    const road = roads[Math.floor(R() * roads.length)];
    const p = road.path(road.twoWay && R() > 0.5);
    const choices = local.turnsFrom(p, road);
    if (!choices.length) continue;
    // the player 30-80 m behind the bot on its road
    const back = 30 + 50 * R(), at = p.at(Math.max(0, p.len - back), 0), e0 = endOf(p);
    const from = { x: at.x, z: at.z, ring: arena, drop: null, straight: 0 };
    const q = local.fleeChoice(choices, from, R);
    poses++;
    assert.ok(!isVenueRoad(q.street.label), `chose ${q.street.label}`);
    const e = endOf(q.path);
    if (choices.some((c) => { const x = endOf(c.path); return Math.hypot(x.x - arena.x, x.z - arena.z) <= arena.r; })) {
      couldStay++;
      if (Math.hypot(e.x - arena.x, e.z - arena.z) <= arena.r) inside++;
    }
    if (Math.hypot(e.x - from.x, e.z - from.z) > Math.hypot(e0.x - from.x, e0.z - from.z)) grew++;
  }
  assert.equal(poses, 200);
  assert.equal(inside, couldStay, `left the arena ${couldStay - inside} times of ${couldStay}`);
  assert.ok(grew >= 160, `distance grew in ${grew} of 200`);
  console.log(`  flee: 200 poses, ${grew} grew (${(grew / 2).toFixed(0)} %), in the arena ${inside}/${couldStay}`);
});

test('mercy: the straight way at the next two junctions', () => {
  const road = graph.links.find((l) => !isVenueRoad(l.label) && local.turnsFrom(l.path(), l).length >= 2 && Math.abs(local.turnsFrom(l.path(), l)[0].angle) < 0.35);
  const choices = local.turnsFrom(road.path(), road);
  const from = { x: 0, z: 0, ring: arena, drop: null, straight: 2 };
  assert.equal(local.fleeChoice(choices, from, () => 0.99), choices[0]);
  assert.equal(local.fleeChoice(choices, from, () => 0.99), choices[0]);
  assert.equal(from.straight, 0);
});

// ------------------------------------------------------------------------------------- the Diamond Boulevard stash (step 7)
test('the stash: +$500 and +15 s once, to the Robber only; the round then ends 15 s later', () => {
  const r = new TagRules(0, ring);
  r.stash = { x: 10, z: 0 };
  assert.equal(r.canStash(1), false, 'the Cop may not take it');
  assert.deepEqual(r.takeStash(1), []);
  assert.equal(r.cash[1], 0);
  const ev = r.takeStash(0);
  assert.deepEqual(ev, [{ kind: 'stash', by: 0 }]);
  assert.equal(r.cash[0], TAG.STASH); assert.equal(TAG.STASH, 500);
  assert.equal(r.extra, 15); assert.equal(r.left, 105);
  assert.deepEqual(r.takeStash(0), [], 'once a round');
  assert.equal(r.cash[0], 500); assert.equal(r.extra, 15);
  const end = run(r, 104.9, actor(0, 0, 0), actor(300, 0, 0));
  assert.ok(!end.some((e) => e.kind === 'end'), 'not over at 1:30');
  const fin = run(r, 0.2, actor(0, 0, 0), actor(300, 0, 0));
  assert.ok(fin.some((e) => e.kind === 'end'));
  assert.ok(near(r.t, 105, 0.01), `ended at ${r.t}`);
  const none = new TagRules(0, ring);
  assert.equal(none.canStash(0), false, 'no stash placed: nothing to take');
});

test('on foot: the clock runs, nothing is banked, and a Cop 5 s at the lot entrance takes the bag (+$100)', () => {
  const r = new TagRules(0, ring);
  const me = actor(0, 0, 0), cop = actor(60, 0, 0);
  const step = (s, door) => { const ev = []; for (let t = 0; t < s - 1e-9; t += DT) ev.push(...r.footStep(DT, [me, cop], 0, door)); return ev; };
  let ev = step(10, false);
  assert.ok(near(r.t, 10, 0.02)); assert.equal(r.cash[0], 0, 'no cash on foot'); assert.equal(ev.length, 0);
  ev = step(4.9, true);
  assert.equal(r.holder, 0, 'not before 5 s');
  ev = step(0.2, true);
  assert.deepEqual(ev.find((e) => e.kind === 'tag'), { kind: 'tag', by: 1, door: true });
  assert.equal(r.holder, 1); assert.equal(r.cash[1], 100); assert.equal(r.swaps, 1);
  assert.equal(r.canStash(0), false);
  // the door clock restarts when the Cop leaves, and never runs for a walker who is the Cop
  const q = new TagRules(0, ring);
  for (let t = 0; t < 4; t += DT) q.footStep(DT, [me, cop], 0, true);
  for (let t = 0; t < 0.1; t += DT) q.footStep(DT, [me, cop], 0, false);
  for (let t = 0; t < 4; t += DT) q.footStep(DT, [me, cop], 0, true);
  assert.equal(q.holder, 0, 'the wait restarts');
  const c = new TagRules(1, ring);
  for (let t = 0; t < 10; t += DT) c.footStep(DT, [me, cop], 0, true);
  assert.equal(c.holder, 1, 'a walking Cop gives nothing away');
});

test('Diamond Boulevard\'s lot is no hideout: nothing banked in it, and 20 s there in the car hands the bag over, no bonus', () => {
  assert.equal(TAG.LOT_S, 20);
  const inLot = actor(0, 0, 10, { lot: true }), cop = actor(300);
  const r = new TagRules(0, ring);
  let ev = run(r, 19.9, inLot, cop);
  assert.equal(r.cash[0], 0, 'nothing banked in the lot'); assert.equal(r.holder, 0); assert.equal(ev.length, 0);
  ev = run(r, 0.2, inLot, cop);
  assert.deepEqual(ev, [{ kind: 'handover', to: 1, why: 'camp' }]);
  assert.equal(r.holder, 1); assert.ok(r.cash[1] <= 0.1 * TAG.RATE + 1e-9, `no bonus (only the new Robber's own rate since): ${r.cash[1]}`);
  // leaving the lot starts the clock over, and cash is banked on the street again
  const q = new TagRules(0, ring);
  run(q, 15, inLot, cop); run(q, 1, actor(0, 0, 10, { lot: false }), cop); run(q, 15, inLot, cop);
  assert.equal(q.holder, 0); assert.ok(near(q.cash[0], 10, 0.2), `${q.cash[0]}`);
  // held while the Robber is out of the car (the Cop at the entrance is the risk then), and over again with the stash
  const f = new TagRules(0, ring); f.stash = { x: 5, z: 0 };
  run(f, 15, inLot, cop);
  for (let t = 0; t < 10; t += DT) f.footStep(DT, [actor(0, 0, 0), cop], 0, false);
  assert.ok(near(f.camp, 15, 0.02), `held at ${f.camp}`);
  f.takeStash(0);
  run(f, 19.9, inLot, cop);
  assert.equal(f.holder, 0, 'time to drive out with the stash');
  // sat parked, where no paint reaches you: the lot's clock runs TAG.PARKED times as fast, so a lead can't be sat out there
  const p = new TagRules(0, ring), parked = actor(0, 0, 0, { lot: true, parked: true });
  run(p, TAG.LOT_S / TAG.PARKED - 0.1, parked, cop); assert.equal(p.holder, 0);
  run(p, 0.2, parked, cop); assert.equal(p.holder, 1, 'parked hands the bag over sooner');
  // the same rule for either side
  const b = new TagRules(1, ring);
  run(b, 20.05, cop, inLot);
  assert.equal(b.holder, 0);
});

test('on foot: the Cop\'s trip and its wait leave a prompt player time for the stash and back', () => {
  assert.equal(TAG.DOOR_TRIP + TAG.DOOR_S, 25);
});

test('on foot: a tap to the stash and back at a jog fits the Cop\'s 25 s; at a walk it does not (why a round sets tapPace)', () => {
  // (open ground and one corner over the 29.32 m the walking page measured from the bay to the stash; the real page, its
  // fence and people are tests/cops-robbers-stash.mjs)
  const there = (pace) => {
    const grid = new M.WalkGrid(-40, -40, 40, 40); grid.region.fill(1); grid.free.fill(1);
    const p = new M.Player(new M.ColliderSet(), grid, () => false);
    p.x = -5; p.z = 8; p.tapPace = pace;
    p.path = [[-5, 8], [-5, 24], [-18.32, 24]]; p.pathI = 1; p.lastProgress = Infinity;   // (as goTo() starts a walk)
    let n = 0; while (p.path && n < 6000) { p.step({ x: 0, y: 0, run: false }); n++; }
    assert.ok(!p.lastGaveUp && Math.hypot(p.x + 18.32, p.z - 24) < 0.3, `arrived: ${p.x}, ${p.z}`);
    return n / 60;
  };
  const jog = there(M.JOG), walk = there(M.WALK), cop = TAG.DOOR_TRIP + TAG.DOOR_S;
  console.log(`# stash one way: jog ${jog.toFixed(1)} s, walk ${walk.toFixed(1)} s`);
  assert.ok(jog * 2 < cop - 2, `jog ${jog}`); assert.ok(walk < cop && walk * 2 > cop, `walk ${walk}`);
});

test('the stash and the lot entrance on the real graph: the stash in the arena, the entrance on a street', () => {
  assert.ok(Math.hypot(M.STASH_AT.x - arena.x, M.STASH_AT.z - arena.z) < arena.r - 60);
  const door = M.lotDoor(graph, LOT57_ROAD, LOT_START);
  assert.ok(door, 'an entrance');
  const link = graph.links[Math.floor((-door.path.id - 1) / 2)];
  assert.ok(!isVenueRoad(link.label), link.label);
  const d = Math.hypot(door.x - LOT_START.x, door.z - LOT_START.z);
  assert.ok(d > 15 && d < 140, `entrance ${d.toFixed(0)} m from the bay`);
  console.log(`  lot entrance: ${link.label}, ${d.toFixed(0)} m from the bay; stash ${Math.hypot(M.STASH_AT.x - LOT_START.x, M.STASH_AT.z - LOT_START.z).toFixed(0)} m from it`);
});

test('shaking the Cop off: right on you, then well behind inside 5 s pays the Robber once; slowly, on foot, by a jump or past the limit it does not', () => {
  const go = (r, far, v = 20) => { const ev = []; for (let d = 10; d < far; d += v / 60) ev.push(...r.step(1 / 60, [actor(0, 0, 20), actor(d, 0, 20)])); return ev.filter((e) => e.kind === 'shake'); };
  const a = new TagRules(0, ring); a.mode = 'splash';
  assert.deepEqual(go(a, 40), [{ kind: 'shake', by: 0 }]); assert.equal(a.shakes[0], 1);
  for (let i = 0; i < 9; i++) go(a, 40);
  assert.equal(a.shakes[0], TAG.SHAKES, 'at most this many a round');
  const pay = (v, lot) => { const r = new TagRules(0, ring); r.mode = 'splash'; r.step(1 / 60, [actor(0, 0, 20, { lot, parked: lot }), actor(10, 0, 20)]); const n = go(r, 40, v).length; return n; };
  assert.equal(pay(2), 0, 'drifting apart over 6 s is no shake'); assert.equal(pay(20), 1);
  const j = new TagRules(0, ring); j.mode = 'splash';
  assert.equal([...j.step(1 / 60, [actor(0, 0, 20), actor(10, 0, 20)]), ...j.step(1 / 60, [actor(0, 0, 20), actor(90, 0, 20)]), ...j.step(1 / 60, [actor(0, 0, 20), actor(30, 0, 20)])].filter((e) => e.kind === 'shake').length, 0, 'the computer car coming back from another street is no shake');
  const c = new TagRules(1, ring); c.mode = 'splash'; assert.equal(go(c, 40)[0].by, 1, 'the same rule for the computer');
});
