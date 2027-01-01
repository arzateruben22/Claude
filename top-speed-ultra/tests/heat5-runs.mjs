// How hard Heat 5 is to live through: drivers of three skills start at Heat 5 in the real rules (max-heat-sim.mjs) and play until the run
// ends or Unstoppable Heat begins (CHASE.six.after). Says what share gets there, and how many runs end a minute of Heat 5.
//   node tests/heat5-runs.mjs [--seeds=40] [--from=1] [--skill=weak,average,strong] [--set=hold.outrun=1.05,game.heat5Traffic=1.9,...] [--jobs=3]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const S = await import('./max-heat-sim.mjs');
if (process.env.H5) {
  const o = JSON.parse(process.env.H5), M = await S.load(), g = await S.makeGame(M), { Bot } = await import('./max-heat-bots.mjs');
  for (const kv of o.set) { const [k, v] = kv.split('='), p = k.split('.'); let t = p[0] === 'game' ? g : M.CHASE; if (p[0] === 'game') p.shift(); for (const w of p.slice(0, -1)) t = t[w]; if (!(p.at(-1) in t)) throw Error('no ' + k); t[p.at(-1)] = +v; }
  for (let seed = o.from + o.i; seed < o.from + o.seeds; seed += o.n) {
    S.startRun(M, g, { heat: 5, seed: seed * 7, v: 84 }); const bot = new Bot(M, g, o.skill, seed), X = g.chase; let t = 0;
    while (!g.over && !X.six && t < 150) { bot.steer(g.input.c); S.step(g); t += S.DT; }
    const c = g.traffic.contacts[0]?.car; process.send({ t, six: X.six ? 1 : 0, cools: X.bar.cools, cuts: X.cut.count, braked: X.cut.done, end: X.six ? 'heat 6' : !g.over ? 'time up' : g.endReason === 'Busted' ? (g.endCause === 'floor' ? 'too slow' : 'caught') : g.endReason === 'Stopped by SWAT' ? 'swat' : g.endReason === 'Hit the wall' ? 'wall' : c?.cop ? 'police' : 'traffic' });
  }
  process.exit(0);
}
await S.bundle(); const n = +opt('jobs', 3), seeds = +opt('seeds', 40), from = +opt('from', 1), set = opt('set', '').split(',').filter(Boolean);
for (const skill of opt('skill', 'weak,average,strong').split(',')) {
  const R = []; await Promise.all([...Array(n).keys()].map((i) => new Promise((ok, no) => { const c = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, H5: JSON.stringify({ i, n, seeds, from, skill, set }) } }); c.on('message', (m) => R.push(m)); c.on('exit', (e) => (e ? no(Error('a worker died')) : ok())); })));
  const ends = {}; for (const r of R) ends[r.end] = (ends[r.end] ?? 0) + 1; const T = R.map((r) => r.t).sort((a, b) => a - b), min = T.reduce((a, b) => a + b, 0) / 60, lost = R.filter((r) => !r.six && r.end !== 'time up').length;
  console.log(`${skill}: ${(100 * R.filter((r) => r.six).length / R.length).toFixed(0)}% of ${R.length} get to Heat 6; ${(lost / min).toFixed(2)} runs end a minute; median ${T[T.length >> 1].toFixed(0)} s, interceptors ${(R.reduce((a, r) => a + r.cuts, 0) / min).toFixed(1)} a minute, ${(R.reduce((a, r) => a + r.braked, 0) / min).toFixed(1)} got to brake; ${JSON.stringify(ends)}`);
}
