// How hard Unstoppable Heat is with the parked police: drivers of three skills play it in the real rules (max-heat-sim.mjs). A crash is
// counted and they drive on, so one unlucky car at the start does not hide the rest.
//   node tests/unstoppable-heat-runs.mjs [--seeds=5] [--secs=70] [--skill=strong] [--none]   (--none: without the parked rows)
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3), none = process.argv.includes('--none');
const S = await import('./max-heat-sim.mjs'); await S.bundle(); const M = await S.load(), g = await S.makeGame(M), { DT } = S, { Bot } = await import('./max-heat-bots.mjs');
for (const skill of opt('skill', 'strong,average').split(',')) {
  let rows = 0, met = 0, inside = 0, walled = 0, most = 0, stuck = 0, tail = 0, n = 0, hits = { parked: 0, wall: 0, traffic: 0, police: 0 }, v = 0; const gaps = [], clean = [];
  for (let seed = 1; seed <= +opt('seeds', 5); seed++) {
    S.startRun(M, g, { heat: 5, seed: seed * 7, v: 95 }); const bot = new Bot(M, g, skill, seed), X = g.chase; let t = 0, quiet = 0, since = 0;
    X.goSix(); g.pur.free = 7;
    while (t < +opt('secs', 70)) {
      bot.steer(g.input.c); if (none) X.sixT = Math.min(X.sixT, 3.7); g.over = false; g.pur.bust = 0; g.collisions = 0; S.step(g); t += DT; n++; quiet -= DT; since += DT; v += g.phys.vx;
      const T = g.traffic, P = T.cops.filter((c) => c.parked); most = Math.max(most, P.length); if (g.pur.tail > 0) tail++;
      const wall = X.wall.list.some((w) => w.hit && w.live && Math.abs(w.s - g.phys.s) < 40);
      if ((g.over || g.collisions || wall) && quiet <= 0) { quiet = 3; if (t > 4) { clean.push(since); let b = null, d = 1e9; for (const c of T.cars) { const m = Math.hypot(c.x - g.phys.x, c.z - g.phys.z); if (m < d) { d = m; b = c; } } hits[wall ? 'wall' : b?.parked ? 'parked' : b?.cop ? 'police' : 'traffic']++; } since = 0; }
      if (Math.round(t / DT) % 12 === 0) for (const c of P) for (const o of T.cars) if (o !== c && !o.parked && o.path === c.path && Math.abs(o.s - c.s) < 4.2 && Math.abs(o.d - c.d) < 1.8) { inside++; if (process.argv.includes('--say')) console.log(`inside: seed ${seed} ${t.toFixed(1)} s, ${c.roll !== undefined ? 'wrong way ' + c.roll.toFixed(0) : 'parked'} with ${o.cop ? 'unit' : 'car'} v ${o.v.toFixed(0)} ${(o.s - c.s).toFixed(1)} m, ${(c.s - g.phys.s).toFixed(0)} m from you`); }
      for (const w of X.wall.list) if (w.live) for (const c of T.cops) if (!c.parked && c.path === w.path && c.v > 1 && c.s > w.s + 1 && c.s < w.s + 20 && Math.abs(c.d - w.d) < w.wid / 2 + 0.5) { walled++; if (process.argv.includes('--say')) console.log(`seed ${seed} ${t.toFixed(1)} s: ${(c.s - w.s).toFixed(1)} m in, d ${c.d.toFixed(1)} of ${w.d.toFixed(1)}, lane ${c.lane} aim ${c.aim} order ${JSON.stringify(c.order)} v ${c.v.toFixed(0)}`); }
      if (Math.round(t / DT) % 60 === 0) stuck += T.cars.filter((c) => !c.cop && c.v < 5).length; }
    rows += X.parked.count; gaps.push(...X.parked.log.map((l) => l.gap).filter(Boolean)); met += X.wall.count;
  }
  gaps.sort((a, b) => a - b); clean.sort((a, b) => a - b); const min = n * DT / 60;
  console.log(`${skill}${none ? ' (none)' : ''}: ${((hits.parked + hits.wall + hits.traffic + hits.police) / min).toFixed(1)} crashes a minute ${JSON.stringify(hits)}, ${(v / n * 2.237).toFixed(0)} mph; ${(rows / min).toFixed(0)} rows a minute, every ${(gaps[gaps.length >> 1] ?? 0).toFixed(1)} s, ${(met / min).toFixed(1)} walls a minute, most parked at once ${most}; inside one another ${inside}, police steps in a SWAT wall ${walled}, standing traffic ${(stuck / (n * DT)).toFixed(2)}; a unit behind you ${Math.round(100 * tail / n)}%`);
}
