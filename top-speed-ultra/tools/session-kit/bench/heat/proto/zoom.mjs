// one run, zoomed in: every 0.25 s between two times, who is where
const S = await import(process.cwd() + '/tests/max-heat-sim.mjs'), B = await import(process.cwd() + '/tests/max-heat-bots.mjs');
const [skill, seed, a, b, every = 0.25] = process.argv.slice(2); const M = await S.load(); const g = await S.makeGame(M);
for (const kv of (process.argv.find((x) => x.startsWith('--set=')) ?? '').slice(6).split(',').filter(Boolean)) { const [k, v] = kv.split('='); const p = k.split('.'); let t = M.CHASE; for (const w of p.slice(0, -1)) t = t[w]; t[p[p.length - 1]] = Number(v); }
S.startRun(M, g, { seed: Number(seed) }); const bot = new B.Bot(M, g, skill, Number(seed)), X = g.chase; const base = X.on; X.on = (e, i) => { base(e, i); if (X.t >= a - 3 && X.t <= b) console.log(`      ${X.t.toFixed(2)} ** ${e} ${i}`); };
let next = Number(a), wasV = 0;
while (!g.over && X.t < b) {
  bot.steer(g.input.c); S.step(g); const p = g.phys, P = g.path;
  if (X.t > a && g.traffic.contacts[0] && Math.abs(p.vx - wasV) > 1.5) { const c = g.traffic.contacts[0]; console.log(`      ${X.t.toFixed(3)} contact ${g.traffic.classes[c.car.cls].id}${c.car.cop ? '(police)' : ''} at ${c.speed.toFixed(1)} m/s n(${c.nx.toFixed(2)},${c.nz.toFixed(2)}) v ${wasV.toFixed(1)} -> ${p.vx.toFixed(1)} r ${p.r.toFixed(2)}`); }
  wasV = p.vx;
  if (X.t >= next) {
    next += Number(every); const L = (d) => ((d - P.edgeL) / 3.66 - 0.5).toFixed(1);
    const cars = g.traffic.cars.filter((c) => c.path === P && c.s > p.s - 45 && c.s < p.s + 170).sort((x, y) => x.s - y.s).map((c) => `${c.cop ? (c.order ? 'P!' : 'P') : g.traffic.classes[c.cls].id[0]}${(c.s - p.s).toFixed(0)}@${L(c.d)}v${c.v.toFixed(0)}${c.t >= 0 ? '>' + c.to : ''}${c.ram > 0 ? 'RAM' : ''}`).join(' ');
    console.log(`${X.t.toFixed(2)} ${(p.vx * 2.237).toFixed(0)}mph x${L(p.d)} want${bot.lane} T${bot.tau.map((x) => x.toFixed(1))} br${bot.brake.toFixed(1)} bust${g.pur.bust.toFixed(1)} keep${g.traffic.keep.path ? g.traffic.keep.lane : '-'} | ${cars}`);
  }
}
console.log('end', g.endReason, g.endCause, X.t.toFixed(2));
