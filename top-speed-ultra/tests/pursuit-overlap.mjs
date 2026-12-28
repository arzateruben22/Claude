// The police never stand in each other: Pursuit in Node (max-heat-sim.mjs), three drivers at Heat 3, 4 and 5, five one-minute seeds each.
// Counts, by where they really are (c.d and each car's own size, not its lane's number), the pairs of units that come to overlap, and the new
// units put down inside another. The limits are what v119 did in the same runs, before the units stepped round their own spike strips.
// And on the streets: a unit stepping round a strip never moves into you beside it, and finishes the step when it gets ahead of you.
//   node tests/pursuit-overlap.mjs [seeds] [--list]        about 60 s
import { DT, bundle, load, makeGame, startRun, startStreet, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
await bundle();
const M = await load(), g = await makeGame(M), seeds = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 5), list = process.argv.includes('--list');
const LIMIT = { 3: { strong: 1, average: 2, weak: 2 }, 4: { strong: 5, average: 7, weak: 15 }, 5: { strong: 5, average: 5, weak: 12 } };
let bad = 0; const say = (ok, text) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) bad++; };
for (const heat of [3, 4, 5]) for (const who of ['strong', 'average', 'weak']) {
  let born = 0, met = 0, secs = 0, units = 0; const why = {};
  for (let seed = 1; seed <= seeds; seed++) {
    startRun(M, g, { seed, heat, v: 60 }); const bot = new Bot(M, g, who, seed), T = g.traffic, was = new Map(), on = new Map();
    for (let i = 0; i < 60 / DT; i++) {
      g.over = false; g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
      bot.steer(g.input.c); step(g); const U = T.cops, now = new Set(); units += U.length;
      for (let a = 0; a < U.length; a++) for (let b = a + 1; b < U.length; b++) {
        const x = U[a], y = U[b], A = T.classes[x.cls], B = T.classes[y.cls]; if (x.path !== y.path || x.v < 0 || y.v < 0) continue;
        const ds = Math.abs(x.s - y.s) - (A.len + B.len) / 2, dd = Math.abs(x.d - y.d) - (A.wid + B.wid) / 2; if (ds > -0.3 || dd > -0.2) continue;
        const id = Math.min(x.id, y.id) + '-' + Math.max(x.id, y.id); now.add(id); secs += DT; if (on.has(id)) continue; on.set(id, i);
        const fresh = !was.has(x) || !was.has(y); if (fresh) born++; met++;
        const of = (c) => `${c.order ? 'wave' : c.aim !== undefined ? 'aim' : c.dodge ? 'back' : c.t >= 0 ? 'change' : 'lane'}`, kind = fresh ? 'new' : [of(x), of(y)].sort().join('+') + (was.get(x)?.[1] !== undefined && Math.abs(was.get(x)[0] - was.get(y)[0]) - (A.len + B.len) / 2 > -0.3 ? ' lengthways' : ' sideways');
        why[kind] = (why[kind] ?? 0) + 1;
        if (list) console.log(`      ${who} heat ${heat} seed ${seed} at ${(i * DT).toFixed(1)} s, ${(g.phys.s - x.s).toFixed(0)} m behind: ${kind}; ${[x, y].map((c) => `#${c.id} lane ${c.lane} d ${c.d.toFixed(1)} s ${(c.s - x.s).toFixed(1)} v ${c.v.toFixed(0)} aim ${c.aim?.toFixed(1)} held ${c.held}`).join(' / ')}`);
      }
      for (const id of on.keys()) if (!now.has(id)) on.delete(id);
      was.clear(); for (const c of U) was.set(c, [c.s, c.d]);
    }
  }
  const most = LIMIT[heat][who] ?? 99;
  say(!born && (seeds > 5 || met <= most), `heat ${heat}, ${who} driver: ${born} new units put down in another; ${met} pairs overlapped (v119: ${most}), ${secs.toFixed(1)} s in all; ${(units * DT / 60 / seeds).toFixed(1)} units about  ${JSON.stringify(why)}`);
}
{
  startStreet(M, g, { seed: 3 }); const T = g.traffic, p = [g.path, ...new Set(g.traffic.cars.map((c) => c.path))].find((q) => q.lanes - g.streetChase.first(q) >= 3 && q.len > 160), f = g.streetChase.first(p), L = f + 1, view = { ...g.view(), path: p, v: 14, vd: 0 };
  const put = () => { T.clear(); T.addPatrol(p, 60, L, 14); const c = T.cars[0]; T.strips = [{ live: true, path: p, s: 95, mask: ((1 << p.lanes) - 1) & ~(1 << (L + 1)), left: true, right: true }]; return c; };
  const go = (c, secs, you) => { for (let i = 0; i < secs / DT; i++) { you(c); T.aroundStrips(DT, view, f); } return c.d - p.laneCenter(L); };
  let c = put(); const free = go(c, 1.2, () => { view.s = c.s + 40; view.d = p.laneCenter(L); });
  c = put(); const beside = go(c, 1.2, () => { view.s = c.s + 1; view.d = p.laneCenter(L + 1); });
  c = put(); const half = go(c, 0.4, () => { view.s = c.s + 40; view.d = p.laneCenter(L); }), after = go(c, 3, () => { view.s = c.s - 20; view.d = p.laneCenter(L); });
  say(Math.abs(free) > 1.5, `the streets: with the way open it steps ${free.toFixed(1)} m into the open lane`);
  say(Math.abs(beside) < 0.4, `the streets: with you beside it there it moves ${beside.toFixed(1)} m toward you`);
  say(Math.abs(half) > 0.5 && Math.abs(after) < 0.05, `the streets: ahead of you half way (${half.toFixed(1)} m out) it goes back to its lane: ${after.toFixed(2)} m out 3 s later`);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
