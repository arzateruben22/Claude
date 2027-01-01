// How long a driver lasts in Unstoppable Heat: from its start to the first crash (what a player gets; unstoppable-heat-runs.mjs drives on
// after one, slow and out of place). Many short runs in the real rules.
//   node tests/unstoppable-heat-first.mjs [--seeds=60] [--skill=average,strong] [--jobs=2] [--set=six.charge.share=0]
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const S = await import('./max-heat-sim.mjs');
if (process.env.U6) {
  const o = JSON.parse(process.env.U6), M = await S.load(), g = await S.makeGame(M), { Bot } = await import('./max-heat-bots.mjs');
  for (const kv of o.set) { const [k, v] = kv.split('='), p = k.split('.'); let t = M.CHASE; for (const w of p.slice(0, -1)) t = t[w]; if (!(p.at(-1) in t)) throw Error('no ' + k); t[p.at(-1)] = +v; }
  for (let seed = 1 + o.i; seed <= o.seeds; seed += o.n) {
    S.startRun(M, g, { heat: 5, seed: seed * 7, v: 98 }); const bot = new Bot(M, g, o.skill, seed), X = g.chase; let t = 0, v = 0, n = 0, inside = 0, by = ''; X.goSix(); g.pur.free = 7;
    while (t < 90 && !by) {
      // (the road starts out clear near you, as it is for a player who has just lived through Heat 5; from 6 s on it is the game's own)
      if (t < 6) { const T = g.traffic; for (let i = T.cars.length - 1; i >= 0; i--) { const c = T.cars[i], d = c.s - g.phys.s; if (!c.cop && d > -60 && d < 330) T.cars.splice(i, 1); } }
      bot.steer(g.input.c); g.over = false; g.pur.bust = 0; g.collisions = 0; S.step(g); t += S.DT; v += g.phys.vx; n++;
      const T = g.traffic, wall = X.wall.list.some((w) => w.hit && w.live && Math.abs(w.s - g.phys.s) < 40);
      if (g.over || g.collisions || wall) { let b = null, d = 1e9; for (const c of T.cars) { const m = Math.hypot(c.x - g.phys.x, c.z - g.phys.z); if (m < d) { d = m; b = c; } } by = wall ? 'wall' : b?.roll !== undefined ? 'wrong way' : b?.parked ? 'parked' : b?.cop ? 'police' : 'traffic'; }
      if (n % 12 === 0) for (const c of T.cops) if (c.parked) for (const q of T.cars) if (q !== c && q.path === c.path && !(q.parked && !q.roll && !c.roll) && Math.abs(q.s - c.s) < 4.2 && Math.abs(q.d - c.d) < 1.8) { inside++; if (process.argv.includes('--say')) console.log(seed, t.toFixed(1), c.roll, q.cop, q.parked, q.v.toFixed(0), (c.s - g.phys.s).toFixed(0)); }
    }
    process.send({ t, by: by || 'none in 90 s', v: v / n, rows: X.parked.log.filter((l) => l.s < g.phys.s).length, wrong: X.parked.log.filter((l) => l.charge && l.s < g.phys.s).length, inside });
  }
  process.exit(0);
}
await S.bundle(); const n = +opt('jobs', 2), seeds = +opt('seeds', 60), set = opt('set', '').split(',').filter(Boolean);
await Promise.all(opt('skill', 'average,strong').split(',').map(async (skill) => {
  const R = []; await Promise.all([...Array(n).keys()].map((i) => new Promise((ok, no) => { const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2).filter((a) => a === '--say'), { env: { ...process.env, U6: JSON.stringify({ i, n, seeds, skill, set }) } }); c.on('message', (m) => R.push(m)); c.on('exit', (x) => (x ? no(Error('exit ' + x)) : ok())); })));
  const by = {}; for (const r of R) by[r.by] = (by[r.by] ?? 0) + 1; const T = R.map((r) => r.t).sort((a, b) => a - b), min = T.reduce((a, b) => a + b, 0) / 60, sum = (k) => R.reduce((a, r) => a + r[k], 0);
  console.log(`${skill}: ${(R.filter((r) => r.by !== 'none in 90 s').length / min).toFixed(2)} crashes a minute, half crash by ${T[T.length >> 1].toFixed(0)} s; ${(sum('v') / R.length * 2.237).toFixed(0)} mph; ${(sum('rows') / min).toFixed(1)} rows a minute, ${(sum('wrong') / min).toFixed(1)} of them the wrong way; inside one another ${sum('inside')}; ${JSON.stringify(by)}`);
}));
