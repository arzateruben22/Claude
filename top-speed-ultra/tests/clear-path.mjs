// Clear Path throws the traffic aside (owner, 2026-12-28; src/game/traffic/toss.ts): the real roads and the real traffic in Node, your car held
// in its lane at 90, 180 and 300 mph on freeways of 2 to 5 lanes, in every lane, many seeds each. While it lasts and after it:
// nobody it threw is in your lane again, or anybody at all within 60 m once it has had the time to go; no two boxes overlap (as they really
// stand, turned); nobody leaves the road; nobody vanishes in view; the same run gives the same cars the same way; and it turns them 1 to 2 times.
//   node tests/clear-path.mjs [seeds] [--list]        about 20 s
import { DT, MPH, bundle, load, makeGame } from './max-heat-sim.mjs';
await bundle(); const M = await load(), g = await makeGame(M), T = g.traffic, list = process.argv.includes('--list'), seeds = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 12);
let bad = 0; const say = (ok, t) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${t}`); if (!ok) bad++; };
const LEN = 4.72, WID = 2.04, AT = { x: 0, y: 0, z: 0, h: 0 }, SETTLE = 1.6;
const box = (c) => { const k = T.classes[c.cls], a = c.toss ? c.toss.yaw : 0; return [c.s, c.d, a, k.len, k.wid]; };
// two turned boxes in their road's frame: m they are in each other
function deep([s, d, a, l, w], [s2, d2, b, l2, w2]) {
  let least = 1e9; for (const q of [a, a + Math.PI / 2, b, b + Math.PI / 2]) {
    const c = Math.cos(q), n = Math.sin(q), r = (y, L, W) => (L * Math.abs(Math.cos(y - q)) + W * Math.abs(Math.sin(y - q))) / 2;
    least = Math.min(least, r(a, l, w) + r(b, l2, w2) - Math.abs((s2 - s) * c + (d2 - d) * n));
  } return least;
}
const roads = [2, 3, 4, 5].map((n) => g.net.mains.filter((p) => p.lanes === n && p.end > 2500).sort((a, b) => b.end - a.end).slice(0, 4)).map((l, i) => [i + 2, l]).filter(([, l]) => l.length);
function play(p, lane, mph, seed, calm = false) {
  const v = mph / MPH, R = { thrown: 0, lane: 0, near: 0, hit: 0, pair: 0, off: 0, gone: 0, turns: [], sign: '', lines: [], first: [], ms: 0 };
  T.level = { perKmLane: 9, bold: 0.05, speed: 1 }; T.scale = T.share = T.heatPace = 1; T.reseed(seed);
  let s = Math.min(300 + seed * 37, p.end - v * 13 - 200); s = Math.max(60, s); const d = p.laneCenter(lane), me = { path: p, s, d, v, vd: 0, rel: 0, len: LEN, wid: WID, x: 0, z: 0, y: 0, psi: 0, wx: 0, wz: 0, px: 0, pz: 0, ppsi: 0, altitude: 0 };
  const put = () => { p.at(me.s, d, AT); me.px = me.x; me.pz = me.z; me.x = AT.x; me.z = AT.z; me.y = AT.y; me.psi = me.ppsi = AT.h; };
  put(); T.fill(me); T.step(DT, me, 0); T.clearPath(6, calm); const since = new Map(), was = new Set(); let prev = new Map();
  const log = (k, t, x) => { R[k]++; if (R.lines.length < 6) R.lines.push(`${p.lanes} lanes, lane ${lane}, ${mph} mph, seed ${seed}, ${t.toFixed(2)} s: ${k} ${x}`); };
  for (let i = 1; i < 9 / DT && me.s < p.end - 60; i++) {
    const t = i * DT; me.s += v * DT; put(); const m0 = performance.now(); T.step(DT, me, t); R.ms = Math.max(R.ms, performance.now() - m0);
    const on = T.cars.filter((c) => c.path === p), mine = [me.s, d, 0, LEN, WID];
    for (const c of on) if (c.toss && !since.has(c)) { since.set(c, t); R.thrown++; R.turns.push(Math.abs(c.toss.turn) / 2 / Math.PI); R.sign += `${c.id}:${c.toss.d1.toFixed(3)},${c.toss.turn.toFixed(2)};`; R.first.push(c.s - me.s); }
    for (const c of on) {
      const b = box(c), m = c.s - me.s, there = Math.abs(c.d - d) < (WID + b[4]) / 2, k = T.classes[c.cls];
      if (deep(mine, b) > 0.02 && !was.has(c) && (t < 6 || since.has(c))) { was.add(c); log('hit', t, `#${c.id} ${k.id} ${since.has(c) ? `thrown ${(t - since.get(c)).toFixed(2)} s ago` : 'not thrown'} lane ${c.lane} to ${c.to}`); }
      if (since.has(c) && t - since.get(c) > SETTLE && m > -5 && there) log('lane', t, `#${c.id} ${m.toFixed(0)} m ahead`);
      if (t > SETTLE && t < 6 && m > 0 && m < 60 && there && !(since.has(c) && t - since.get(c) <= SETTLE)) log('near', t, `#${c.id} ${k.id} ${m.toFixed(0)} m ahead, ${c.toss ? 'thrown' : 'not thrown'}`);
      if (since.has(c)) { const w = (Math.abs(Math.sin(b[2])) * k.len + Math.abs(Math.cos(b[2])) * k.wid) / 2; if (c.d - w < p.paveL || c.d + w > p.paveR) log('off', t, `#${c.id}`); }
    }
    for (const c of since.keys()) if (c.s > me.s - 100 && c.path === p && !T.cars.includes(c)) { log('gone', t, `#${c.id}`); since.delete(c); }
    // (each pair counts once, and only what this did: one of the two was thrown)
    for (const c of since.keys()) if (c.path === p) for (const o of on) if (o !== c && Math.abs(o.s - c.s) < 20 && deep(box(c), box(o)) > 0.02) { const id = Math.min(c.id, o.id) + '-' + Math.max(c.id, o.id); if (!prev.has(id)) { prev.set(id, t); log('pair', t, `${id} ${o.cop ? 'police' : o.toss ? 'both thrown' : `the other lane ${o.lane} to ${o.to}`} by ${deep(box(c), box(o)).toFixed(2)} m, it ${(o.s - c.s).toFixed(1)} m on and ${(o.d - c.d).toFixed(1)} across, ${c.v.toFixed(0)} and ${o.v.toFixed(0)} m/s, ${T.classes[c.cls].id} ${c.toss ? c.toss.rest ? 'at rest' : 'on its way ' + (c.toss.t / c.toss.T).toFixed(2) : 'driving on'} and ${T.classes[o.cls].id}, ${(t - since.get(c)).toFixed(2)} s after`); } }
  }
  return R;
}
const all = [];
for (const [n, ps] of roads) for (const mph of [90, 180, 300]) {
  const runs = []; for (let k = 0; k < seeds; k++) runs.push(play(ps[k % ps.length], k % n, mph, 100 + k)); all.push(...runs);
  const sum = (k) => runs.reduce((a, r) => a + r[k], 0);
  say(sum('thrown') > seeds && !['lane', 'near', 'hit', 'pair', 'off', 'gone'].some(sum), `${n} lanes at ${mph} mph: ${sum('thrown')} thrown in ${seeds} runs; in your lane again ${sum('lane')}, within 60 m in it ${sum('near')}, hit by you ${sum('hit')}, in each other ${sum('pair')}, off the road ${sum('off')}, vanished ${sum('gone')}`);
  if (list || sum('hit') + sum('pair') + sum('near') + sum('lane') + sum('off') + sum('gone')) for (const r of runs) for (const l of r.lines.slice(0, 3)) console.log('          ' + l);
}
{ const t = all.flatMap((r) => r.turns), spun = t.filter((x) => x > 0.5); say(spun.length > t.length * 0.7 && spun.every((x) => x >= 1 && x <= 2), `${spun.length} of ${t.length} spin round, 1 to 2 times (the lorries only slide); thrown ${Math.min(...all.flatMap((r) => r.first)).toFixed(0)} to ${Math.max(...all.flatMap((r) => r.first)).toFixed(0)} m ahead`); }
{ const p = roads.at(-1)[1][0], a = play(p, 2, 180, 5), b = play(p, 2, 180, 5), c = play(p, 2, 180, 5, true); say(a.sign === b.sign && a.thrown > 2, `the same run, the same way: ${a.thrown} cars`); say(c.thrown > 2 && c.turns.every((x) => !x) && !c.hit && !c.pair, `reduced motion: ${c.thrown} slide over, none spins`); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
