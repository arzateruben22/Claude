// node --experimental-strip-types --no-warnings --test tests/splash.mjs
// Cops & Robbers' paint rules (src/game/splash.ts), without a browser.
// Brief: owner-refs/briefs/cops-robbers-pov-2026-12-21.md, "Build plan" 1 and 8.
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { outputFiles } = await build({
  stdin: { contents: "export * from './src/game/copsRobbers'; export * from './src/game/splash'; export { TagBot, TUNE, FIRST_TUNE } from './src/game/anaheim/TagBot'", loader: 'ts', resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const { TagRules, TAG, Splash, SPLASH, TagBot, TUNE } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const DT = 1 / 120, RING = { x: 0, z: 0, r: 5000 };
const body = (x, z, v = 0, h = 0, more = {}) => ({ x, y: 0, z, v, h, ...more });
const lcg = (n) => { let r = n >>> 0; return () => ((r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296); };
const make = (holder = 1, scatter = 0) => { const r = new TagRules(holder, RING); r.mode = 'splash'; const s = new Splash(r, lcg(7)); s.scatter[0] = s.scatter[1] = scatter; return s; };
/** both sides move along their heading; `hold` as Splash.step; `turn(t, bodies)` may steer */
const run = (s, seconds, bodies, hold = [false, false], turn, clear = true) => {
  const ev = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    turn?.(t, bodies);
    for (const b of bodies) if (b) { b.x += Math.sin(b.h) * b.v * DT; b.z += Math.cos(b.h) * b.v * DT; }
    ev.push(...s.step(DT, bodies, hold, clear));
  }
  return ev;
};
const kinds = (ev, k, by) => ev.filter((e) => e.kind === k && (by === undefined || e.by === by));

test('flight and lead: a ball to a car at steady speed and heading lands on it, at any reach', () => {
  for (const [d, v, h] of [[5, 0, 0], [20, 15, 0], [38, 20, 0], [30, 12, 1.2]]) {
    const s = make(); s.tap(0);
    const ev = run(s, 1.4, [body(0, 0, 15), body(0, d, v, h)]);
    assert.equal(kinds(ev, 'splash', 0).length, 1, `${d} m, ${v} m/s, heading ${h}`);
  }
  assert.ok(Math.abs(Splash.flight(40) - 1.05) < 1e-9); assert.ok(Math.abs(Splash.flight(12, true) - 0.9) < 1e-9);
});

test('a turn dodges, a hard brake dodges: the ball never bends', () => {
  let s = make(); s.tap(0);
  let ev = run(s, 1.4, [body(0, 0, 18), body(0, 36, 18)], undefined, (t, b) => { if (t > 0.1) b[1].h += 0.9 * DT; });
  assert.equal(kinds(ev, 'splash').length, 0, 'a turn'); assert.equal(kinds(ev, 'land').length, 1);
  s = make(); s.tap(0);
  ev = run(s, 1.4, [body(0, 0, 18), body(0, 36, 18)], undefined, (t, b) => { b[1].v = Math.max(0, b[1].v - 9 * DT); });
  assert.equal(kinds(ev, 'splash').length, 0, 'a brake');
});

test('reach and cone edges, in the car and on foot; the bag holder also reaches behind', () => {
  const at = (d, deg) => body(Math.sin(deg * Math.PI / 180) * d, Math.cos(deg * Math.PI / 180) * d);
  const me = body(0, 0), foot = body(0, 0, 0, 0, { foot: true });
  assert.ok(Splash.inReach(me, at(39.9, 0), false)); assert.ok(!Splash.inReach(me, at(40.1, 0), false));
  assert.ok(Splash.inReach(me, at(20, 39), false)); assert.ok(!Splash.inReach(me, at(20, 41), false));
  assert.ok(!Splash.inReach(me, at(20, 180), false), 'the Cop does not reach behind'); assert.ok(Splash.inReach(me, at(20, 145), true)); assert.ok(!Splash.inReach(me, at(20, 135), true));
  assert.ok(Splash.inReach(foot, at(11.9, 59), false)); assert.ok(!Splash.inReach(foot, at(12.1, 0), false)); assert.ok(!Splash.inReach(foot, at(5, 61), false));
  assert.ok(!Splash.inReach(me, { ...at(10, 0), y: 6 }, false), 'a deck above');
});

test('the tank: 4 balls, 0.5 s apart, one back every 0.9 s; holding repeats only with the other side in reach', () => {
  const s = make();
  let ev = run(s, 1.95, [body(0, 0), body(0, 30)], [true, false]);
  assert.equal(kinds(ev, 'launch', 0).length, 4, 'the first four');
  const long = make(0);   // (as the bag holder, so nothing pops and interrupts it)
  ev = run(long, 20, [body(0, 0), body(0, 30)], [true, false]);
  const n = kinds(ev, 'launch', 0).length;
  assert.ok(n >= 24 && n <= 27, `${n} in 20 s`);   // 4 + 20 / 0.9
  const far = make();
  ev = run(far, 5, [body(0, 0), body(0, 200)], [true, false]);
  assert.equal(ev.length, 0, 'held with nobody in reach keeps the tank full'); assert.equal(far.tank[0], SPLASH.TANK);
  far.tap(0); ev = run(far, 1, [body(0, 0), body(0, 200)]);
  assert.deepEqual(kinds(ev, 'launch', 0).map((e) => e.fair), [false], 'a tap always lobs one'); assert.equal(kinds(ev, 'splash').length, 0);
  const wall = make();
  ev = run(wall, 3, [body(0, 0), body(0, 30)], [true, false], undefined, false);
  assert.equal(ev.length, 0, 'nothing is lobbed through a wall');
});

test('three splashes pop the bag; nobody banks and nothing hands it over while it is loose; a grab is +$100 and flips the roles', () => {
  const s = make(1), r = s.rules;
  const b = [body(0, 0, 10), body(0, 20, 10)];
  const ev = [];
  while (!r.loose && ev.length < 60) ev.push(...run(s, DT, b, [true, false]));
  assert.deepEqual(kinds(ev, 'splash', 0).map((e) => e.count), [1, 2, 3]); assert.equal(kinds(ev, 'pop', 0).length, 1);
  const bag = s.bag, gap = Math.hypot(bag.x - b[1].x, bag.z - b[1].z);
  assert.ok(gap < 8.01, `lands ${gap.toFixed(1)} m from the holder`); assert.ok(bag.z < b[1].z, 'toward the splasher');
  const cash = r.cash[1];
  r.step(1, [{ x: 9e3, z: 0, y: 0, v: 10, venue: false }, { x: 9e3, z: 0, y: 0, v: 10, venue: false }]);
  assert.equal(r.cash[1], cash, 'nothing banked'); assert.equal(r.out, 0, 'no hand-over while loose');
  const got = run(s, 4, b);
  assert.deepEqual(kinds(got, 'tag'), [{ kind: 'tag', by: 0 }]);
  assert.equal(r.holder, 0); assert.equal(r.cash[0], TAG.TAG_BONUS); assert.equal(r.loose, false); assert.equal(r.swaps, 1); assert.equal(s.count, 0);
});

test('no splash counts in the 3 s after a swap; the count drops one after 15 s without a splash', () => {
  const s = make(1); s.rules.grace = 3; s.tap(0);
  let ev = run(s, 1.2, [body(0, 0), body(0, 20)]);
  assert.deepEqual(kinds(ev, 'splash', 0).map((e) => e.count), [0]); assert.equal(s.count, 0);
  s.rules.grace = 0; s.tap(0); run(s, 1, [body(0, 0), body(0, 20)]); s.tap(0); run(s, 1, [body(0, 0), body(0, 20)]);
  assert.equal(s.count, 2);
  run(s, 13.5, [body(0, 0), body(0, 200)]); assert.equal(s.count, 2);
  run(s, 1.5, [body(0, 0), body(0, 200)]); assert.equal(s.count, 1);
  run(s, 15, [body(0, 0), body(0, 200)]); assert.equal(s.count, 0);
});

const popped = (bodies) => { const s = make(1); s.count = 2; s.tap(0); while (!s.rules.loose) run(s, DT, bodies); return s; };
test('the loose bag: it slides to a splasher within 12 m; the old holder is locked out 3 s, then may take it back unpaid; 5 s ends it', () => {
  let s = popped([body(0, 0), body(0, 30)]);
  const z = s.bag.z;
  run(s, 1, [body(0, z - 10), body(0, 200)]);
  assert.ok(s.bag.on === false || s.bag.z < z - 1, 'slid');
  s = popped([body(0, 0), body(0, 30)]);
  let ev = run(s, 2.9, [body(0, 0), body(0, s.bag.z)]);
  assert.equal(ev.length, 0, 'locked out');
  ev = run(s, 0.2, [body(0, 0), body(0, s.bag.z)]);
  assert.deepEqual(kinds(ev, 'back'), [{ kind: 'back', by: 1 }]); assert.deepEqual(s.rules.cash, [0, 0]); assert.equal(s.rules.holder, 1); assert.equal(s.rules.grace, 3);
  s = popped([body(0, 0), body(0, 30)]);
  ev = run(s, 4.9, [body(0, -300), body(0, 300)]); assert.equal(ev.length, 0);
  ev = run(s, 0.2, [body(0, -300), body(0, 300)]);
  assert.deepEqual(kinds(ev, 'tag'), [{ kind: 'tag', by: 0 }], 'after 5 s it goes to the splasher'); assert.equal(s.rules.cash[0], 100);
});

test('a splashed Cop is slowed for 1 s, then cannot be for 5 s; it never loses anything else', () => {
  const s = make(0), b = [body(0, 0), body(0, -20)]; s.tap(0);
  let ev = run(s, 0.8, b);
  assert.deepEqual(kinds(ev, 'splash', 0), [{ kind: 'splash', by: 0, count: 0, slow: true }]); assert.ok(s.slow[1] > 0.7);
  run(s, 1.1, b); assert.equal(s.slow[1], 0);
  s.tap(0); ev = run(s, 0.8, b);
  assert.equal(kinds(ev, 'splash', 0)[0].slow, false); assert.equal(s.slow[1], 0);
  run(s, 4.2, b); s.tap(0); ev = run(s, 0.8, b); assert.equal(kinds(ev, 'splash', 0)[0].slow, true);
  assert.equal(s.count, 0); assert.equal(s.rules.holder, 0);
});

test('only the two sides are ever tested: the rules take two bodies and nothing else', () => {
  // (a guest standing in the ball's way is not an input at all; a ball that misses the mark leaves paint on the ground)
  const s = make(1); s.tap(0);
  const ev = run(s, 1.5, [body(0, 0), body(0, 30)], undefined, (t, b) => { b[1].x = t > 0.05 ? 50 : 0; });
  assert.equal(kinds(ev, 'splash').length, 0); assert.equal(kinds(ev, 'land', 0).length, 1);
  assert.equal(s.marks.filter((m) => m.life > 0 && m.on === -1).length, 1);
  assert.equal(Splash.prototype.step.length, 3);
});

test('the same result with the sides exchanged', () => {
  const play = (flip) => {
    const s = make(flip ? 0 : 1), log = [], A = body(0, 0, 14), B = body(3, 22, 13);
    for (let t = 0; t < 30; t += DT) {
      A.h = Math.sin(t * 0.7) * 0.2; B.h = Math.sin(t * 0.9 + 1) * 0.3;
      for (const b of [A, B]) { b.x += Math.sin(b.h) * b.v * DT; b.z += Math.cos(b.h) * b.v * DT; }
      const hold = [true, false];
      for (const e of s.step(DT, flip ? [B, A] : [A, B], flip ? [false, true] : hold)) log.push([Math.round(t * 120), e.kind, flip ? 1 - e.by : e.by]);
      s.rules.step(DT, [0, 1].map((i) => { const b = (flip ? 1 - i : i) ? B : A; return { x: b.x, y: 0, z: b.z, v: b.v, venue: false }; }));
    }
    return { log, cash: flip ? [...s.rules.cash].reverse() : [...s.rules.cash] };
  };
  const a = play(false), b = play(true);
  assert.ok(a.log.length > 20); assert.deepEqual(a.log, b.log); assert.deepEqual(a.cash.map((n) => +n.toFixed(6)), b.cash.map((n) => +n.toFixed(6)));
});

test('contact is just contact in this mode; the touch rule is untouched without it', () => {
  const a = [{ x: 0, z: 0, y: 0, v: 10, venue: false }, { x: 2, z: 0, y: 0, v: 10, venue: false }];
  const s = make(1); s.rules.step(1, a); assert.equal(s.rules.holder, 1);
  const t = new TagRules(1, RING); t.step(1 / 60, a); assert.equal(t.holder, 0);
});

test('the round always ends, with the bag loose too: no end bonus then, one end, nothing after it', () => {
  const r0 = make(1); const s = popped([body(0, 0), body(0, 30)]);
  const r = s.rules; r.t = 89.9;
  const a = [{ x: 0, z: 0, y: 0, v: 0, venue: false }, { x: 0, z: 100, y: 0, v: 0, venue: false }];
  const ev = r.step(0.2, a);
  assert.equal(ev.filter((e) => e.kind === 'end').length, 1); assert.deepEqual(r.cash, [0, 0]); assert.ok(r.done);
  assert.equal(run(s, 6, [body(0, 0), body(0, 30)], [true, true]).filter((e) => e.kind !== 'land').length, 0, 'paint in the air lands, nothing else');
  assert.deepEqual(r.grab(0), []); assert.deepEqual(r.cash, [0, 0]); assert.ok(r0);
});

test('fixed pools: 10,000 steps with both sides lobbing grow nothing', () => {
  const s = make(1, 0.6), balls = s.balls, marks = s.marks, ids = new Set([...balls, ...marks]);
  for (let i = 0; i < 10000; i++) { s.step(DT, [body(0, 0), body(0, 20, 0, Math.PI)], [true, true]); s.rules.grace = 0; }
  assert.equal(s.balls.length, SPLASH.BALLS); assert.equal(s.marks.length, SPLASH.MARKS);
  assert.ok([...s.balls, ...s.marks].every((m) => ids.has(m))); assert.ok(s.pops > 3);
});

test('the computer driver: its button only with you in reach, about every 0.8 s as Cop and 3 s as Robber, never while it waits', () => {
  const bot = (role) => { const b = new TagBot({ graph: {}, traffic: {} }, { cars: [], cops: [], addPatrol: () => false }, role, RING); b.hold = 0; return b; };
  const count = (b, s, fair = true) => { let n = 0; for (let t = 0; t < s; t += DT) n += b.splash(DT, fair) ? 1 : 0; return n; };
  assert.equal(count(bot('cop'), 20, false), 0);
  const c = count(bot('cop'), 120), r = count(bot('robber'), 120);
  assert.ok(Math.abs(c - 120 / TUNE.copEvery) < 15, `${c}`); assert.ok(Math.abs(r - 120 / TUNE.robberEvery) < 8, `${r}`);
  const w = bot('cop'); w.hold = 1e9; assert.equal(count(w, 20), 0);
});

test('on foot: a wall stops the ball, the bag lands where you can stand, and only the two sides are ever splashed', () => {
  const foot = (x, z, h = 0) => body(x, z, 0, h, { foot: true });
  // a wall across the line at 3 m
  const s = make(0, 0.5); s.scatter[0] = 0; s.rules.grace = 0; s.wall = (ax, az, bx, bz) => (az < 3 && bz > 3 ? (3 - az) / (bz - az) : 1);
  s.tap(0); const ev = run(s, 2, [foot(0, 0), foot(0, 8, Math.PI)]);
  assert.equal(ev.filter((e) => e.kind === 'splash').length, 0); assert.equal(ev.filter((e) => e.kind === 'land').length, 1);
  assert.ok(s.marks[s.lastMark].z <= 3.01, `it lands at the wall, ${s.marks[s.lastMark].z}`);
  // no wall: the same lob lands on the other side
  const o = make(0, 0.5); o.scatter[0] = 0; o.rules.grace = 0; o.tap(0);
  assert.equal(run(o, 2, [foot(0, 0), foot(0, 8, Math.PI)]).filter((e) => e.kind === 'splash').length, 1);
  // three splashes on the holder: the bag goes to the nearest place you can stand
  const b = make(1, 0.5); b.scatter[0] = 0; b.rules.grace = 0; b.stand = () => [40, 41];
  for (let i = 0; i < 3; i++) { b.tank[0] = 4; b.tap(0); run(b, 1.2, [foot(0, 0), foot(0, 8, Math.PI)]); b.rules.grace = 0; }
  assert.ok(b.bag.on); assert.deepEqual([b.bag.x, b.bag.z], [40, 41]);
});

test('getting out and in keeps the splash count and the tanks; only the paint left behind goes', () => {
  const s = make(0); s.rules.grace = 0; s.count = 2; s.tank[0] = 1.5; s.balls[0].on = true; s.marks[0].life = 3;
  s.fresh();
  assert.equal(s.count, 2); assert.equal(s.tank[0], 1.5); assert.ok(s.balls.every((b) => !b.on)); assert.ok(s.marks.every((m) => m.life <= 0));
});

test('on foot: someone jogging up to you stops short, so the lead does not fall short of them', () => {
  const s = make(0, 0.5); s.scatter[0] = 0; s.rules.grace = 0; s.tap(0);
  const me = body(0, 0, 0, 0, { foot: true }), it = body(0, 5.4, 2.7, Math.PI, { foot: true });
  let hit = 0;
  for (let t = 0; t < 1.2; t += DT) { if (it.z > 5) it.z -= 2.7 * DT; else it.v = 0; for (const e of s.step(DT, [me, it], [false, false])) if (e.kind === 'splash') hit++; }
  assert.equal(hit, 1);
  // and it still leads someone crossing in front of you
  const o = make(0, 0.5); o.scatter[0] = 0; o.rules.grace = 0; o.tap(0);
  const x = body(-1, 8, 2.7, Math.PI / 2, { foot: true }); hit = 0;
  for (let t = 0; t < 1.2; t += DT) { x.x += 2.7 * DT; for (const e of o.step(DT, [me, x], [false, false])) if (e.kind === 'splash') hit++; }
  assert.equal(hit, 1);
});
