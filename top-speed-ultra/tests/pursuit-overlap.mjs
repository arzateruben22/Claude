// The police never stand in each other: Pursuit in Node (max-heat-sim.mjs), three drivers at Heat 2, 3, 4 and 5, twenty one-minute seeds each.
// By where they really are (c.d and each car's own size, not its lane's number): no two units overlap by more than a hand's breadth (HAND m)
// for longer than MOST s, at any speed, and none is put down inside another. And how they get there is a movement a car can make: no jump
// along the road, no faster back than a walk, nobody goes sideways faster than a dodge, or at all while it stands.
// And on the streets: a unit stepping round a strip never moves into you beside it, and finishes the step when it gets ahead of you.
//   node tests/pursuit-overlap.mjs [seeds] [--heat=2,3,4,5] [--who=weak,average,strong] [--jobs=4] [--from=1] [--list]        about 3 min on four cores
// Before 2026-12-28 the longest was 21.4 s (Heat 4, weak, seed 16, 25.7 s in): a unit that had braked too late stopped inside a bumped one.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DT, bundle, load, makeGame, startRun, startStreet, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
const HAND = 0.1, MOST = 1 / 3, arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (!process.env.OVERLAP_WORKER) await bundle();
const M = await load(), g = await makeGame(M), seeds = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 20), list = process.argv.includes('--list');
let bad = 0; const say = (ok, text) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) bad++; };

function play({ heat, who, seed }) {
  const R = { met: 0, secs: 0, long: 0, worst: 0, born: 0, jump: 0, back: 0, side: 0, slid: 0, units: 0, lines: [] };
  startRun(M, g, { seed, heat, v: 60 }); const bot = new Bot(M, g, who, seed), T = g.traffic, was = new Map(), on = new Map();
  const end = (e) => { R.worst = Math.max(R.worst, e.secs); if (e.secs > MOST) R.long++; if (e.secs > MOST || e.fresh) R.lines.push(`${who} heat ${heat} seed ${seed} at ${e.t.toFixed(1)} s, ${e.back.toFixed(0)} m behind, for ${e.secs.toFixed(2)} s, ${e.deep.toFixed(2)} m deep${e.fresh ? ', new' : ''}: ${e.what}`); };
  for (let i = 0; i < 60 / DT; i++) {
    g.over = false; g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
    bot.steer(g.input.c); step(g); const U = T.cops, now = new Set(); R.units += U.length;
    for (let a = 0; a < U.length; a++) for (let b = a + 1; b < U.length; b++) {
      const x = U[a], y = U[b], A = T.classes[x.cls], B = T.classes[y.cls]; if (x.path !== y.path || x.v < 0 || y.v < 0) continue;
      const deep = Math.min((A.len + B.len) / 2 - Math.abs(x.s - y.s), (A.wid + B.wid) / 2 - Math.abs(x.d - y.d)); if (deep <= HAND) continue;
      const id = Math.min(x.id, y.id) + '-' + Math.max(x.id, y.id); now.add(id); R.secs += DT; let e = on.get(id);
      if (!e) {
        const of = (c) => `#${c.id} ${c.order ? 'wave' : c.aim !== undefined ? 'round a strip' : c.t >= 0 ? 'lane change' : 'lane'} ${c.lane} at ${c.v.toFixed(0)} m/s`;
        on.set(id, e = { t: i * DT, secs: 0, deep: 0, back: g.phys.s - x.s, fresh: !was.has(x) || !was.has(y), what: `${of(x)}, ${of(y)}` }); R.met++; if (e.fresh) R.born++;
      }
      e.secs += DT; e.deep = Math.max(e.deep, deep);
    }
    for (const [id, e] of on) if (!now.has(id)) { end(e); on.delete(id); }
    for (const c of U) {
      const w = was.get(c); if (!w || w[2] !== c.path || c.v < 0) continue;
      const along = (c.s - w[0]) / DT, side = Math.abs(c.d - w[1]) / DT;
      R.jump = Math.max(R.jump, along - Math.max(c.v, w[3])); R.back = Math.max(R.back, -along); R.side = Math.max(R.side, side); if (Math.abs(along) < 0.5 && side > 0.4) R.slid += DT;
    }
    was.clear(); for (const c of U) was.set(c, [c.s, c.d, c.path, c.v]);
  }
  for (const e of on.values()) end(e);
  return R;
}
if (process.env.OVERLAP_WORKER) { process.on('message', (job) => (job ? process.send(play(job)) : process.exit(0))); process.send('ready'); await new Promise(() => {}); }

const groups = arg('heat', '2,3,4,5').split(',').flatMap((heat) => arg('who', 'strong,average,weak').split(',').map((who) => ({ heat: +heat, who, runs: [] })));
const jobs = groups.flatMap((G) => Array.from({ length: seeds }, (_, i) => ({ G, job: { heat: G.heat, who: G.who, seed: i + +arg('from', 1) } })));
await Promise.all(Array.from({ length: Math.min(+arg('jobs', 4), jobs.length) }, () => new Promise((done, fail) => {
  const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { env: { ...process.env, OVERLAP_WORKER: '1' } }); let mine = null;
  c.on('message', (m) => { if (m !== 'ready') mine.G.runs.push(m); mine = jobs.shift(); c.send(mine?.job ?? null); });
  c.on('exit', (code) => (code || mine ? fail(new Error(`a worker died (${code})`)) : done()));
})));
for (const { heat, who, runs } of groups) {
  const sum = (k) => runs.reduce((a, r) => a + r[k], 0), top = (k) => Math.max(...runs.map((r) => r[k]));
  say(!sum('long') && !sum('born'), `heat ${heat}, ${who} driver: ${sum('long')} pairs in each other for over a third of a second, the longest ${top('worst').toFixed(2)} s; ${sum('met')} touched, ${sum('secs').toFixed(1)} s in all; ${sum('born')} put down in another; ${(sum('units') * DT / 60 / runs.length).toFixed(1)} units about`);
  if (list || sum('long') || sum('born')) for (const r of runs) for (const l of r.lines) console.log('          ' + l);
}
{
  const all = groups.flatMap((G) => G.runs), top = (k) => Math.max(...all.map((r) => r[k])), slid = all.reduce((a, r) => a + r.slid, 0) / all.length;
  say(top('jump') <= 1.7 && top('back') <= 1.7, `nobody jumps: ${top('jump').toFixed(2)} m/s over its own speed at most, ${top('back').toFixed(2)} m/s backward`);
  say(top('side') <= 8, `nobody goes sideways faster than a dodge: ${top('side').toFixed(1)} m/s at most`);
  say(slid < 0.001, `nobody slides sideways while it stands: ${slid.toFixed(3)} s a minute, all units together`);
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
