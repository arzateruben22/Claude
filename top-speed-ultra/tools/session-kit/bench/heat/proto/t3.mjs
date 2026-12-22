// the bots on traffic alone, with a trace of the last seconds before a crash
const S = await import(process.cwd() + '/tests/max-heat-sim.mjs'), B = await import(process.cwd() + '/tests/max-heat-bots.mjs');
const M = await S.load(); const g = await S.makeGame(M);
const N = Number(process.argv[2] ?? 6), secs = Number(process.argv[3] ?? 180), trace = process.argv.includes('-t'), only = process.argv.find((a) => a.startsWith('--skill='))?.slice(8), hold = Number(process.argv.find((a) => a.startsWith('--heat='))?.slice(7) ?? 0);
for (const skill of only ? [only] : ['weak', 'average', 'strong']) {
  let tot = 0, ends = {}, crashes = 0;
  for (let r = 0; r < N; r++) {
    S.startRun(M, g, { seed: 5 + r, heat: hold || 1, v: hold ? 40 : 30 }); Object.assign(g.chase.rules, { spikes: false, nitro: false, waves: false, jets: false, light: false, fast: false }); g.pickups.on = false;
    const bot = new B.Bot(M, g, skill, 5 + r), log = []; let n = 0;
    for (; n < 120 * secs && !g.over; n++) {
      g.pur.spawnT = 99; if (hold) { g.chase.bar.bar = hold; g.pur.heat = hold; g.chase.bar.lost = 0; }
      bot.steer(g.input.c); S.step(g);
      if (trace && n % 18 === 0) { const p = g.phys, P = g.path, near = g.traffic.cars.filter((c) => c.path === P && c.s > p.s - 15 && c.s < p.s + 120).map((c) => `${(c.s - p.s).toFixed(0)}@${((c.d - P.edgeL) / 3.66 - 0.5).toFixed(1)}v${c.v.toFixed(0)}${c.t >= 0 ? '>' + c.to : ''}`).join(' '); log.push(`${g.pur.t.toFixed(1)} ${(p.vx * 2.237).toFixed(0)}mph x${((p.d - P.edgeL) / 3.66 - 0.5).toFixed(1)} want${bot.lane} br${bot.brake} T${bot.tau.map((x) => x.toFixed(1)).join()} vd${(-(p.vx*Math.sin(p.psi-p.roadH)+p.vy*Math.cos(p.psi-p.roadH))).toFixed(1)} | ${near}`); if (log.length > 22) log.shift(); }
    }
    tot += g.pur.t; const e = g.endReason || 'ran out'; ends[e] = (ends[e] ?? 0) + 1; if (g.over) crashes++;
    if (trace && g.over) console.log(`--- ${skill} ${r} ${e} at ${g.pur.t.toFixed(1)} on ${g.path.label}\n` + log.slice(-14).join('\n'));
  }
  console.log(`${skill}: driven ${tot.toFixed(0)} s, ${crashes} ends, one every ${(tot / Math.max(1, crashes)).toFixed(0)} s`, JSON.stringify(ends));
}
