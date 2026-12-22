const S = await import(process.cwd() + '/tests/max-heat-sim.mjs'), B = await import(process.cwd() + '/tests/max-heat-bots.mjs');
if (!process.argv.includes('--nobuild')) await S.bundle(); const M = await S.load();
const g = await S.makeGame(M);
const N = Number(process.argv[2] ?? 6), verbose = process.argv.includes('-v'), only = process.argv.find((a) => a.startsWith('--skill='))?.slice(8);
for (const skill of only ? [only] : ['weak', 'average', 'strong']) {
  const rows = [];
  for (let r = 0; r < N; r++) {
    S.startRun(M, g, { seed: 5 + r });
    const ev = []; const base = g.chase.on; g.chase.on = (e, i) => { base(e, i); ev.push(`${g.chase.t.toFixed(1)} ${e}${i ? ' ' + i : ''}`); };
    const bot = new B.Bot(M, g, skill, 5 + r); let n = 0;
    for (; n < 120 * 420 && !g.over; n++) { bot.steer(g.input.c); S.step(g); }
    const X = g.chase;
    rows.push({ t: g.pur.t, h5: X.bar.reachedAt, held: X.bar.held });
    console.log(`${skill} ${r}: ${g.pur.t.toFixed(0)} s, H5 at ${X.bar.reachedAt.toFixed(0)}, held ${X.bar.held.toFixed(0)}, heat ${X.heat}, score ${Math.round(g.score)}, passes ${g.overtakes}/${g.nearMisses}, hits ${X.strips.hits}/${X.strips.laid}, cans ${X.cans.stats.taken}/${X.cans.stats.placed}, cools ${X.bar.cools}: ${g.endReason || 'ran out'} ${g.endCause}`);
    if (verbose) { console.log('  ' + ev.join(' | ')); console.log('  waves ' + X.squad.log.map((w) => `${w.t.toFixed(1)}:H${w.heat} ` + w.rows.map((k) => `${k.kind}[${[...Array(k.lanes)].map((_, i) => k.mask >> i & 1 ? 'x' : i === k.open ? 'O' : '-').join('')}]e${k.planned}m${k.metAt}w${k.ways}c${k.clear}`).join(' + ')).join('\n        ')); }
  }
  const avg = (f) => (rows.reduce((a, x) => a + f(x), 0) / rows.length).toFixed(1);
  console.log(`== ${skill}: mean run ${avg((x) => x.t)} s, H5 reached ${rows.filter((x) => x.h5 >= 0).length}/${N} at ${(rows.filter((x) => x.h5 >= 0).reduce((a, x) => a + x.h5, 0) / Math.max(1, rows.filter((x) => x.h5 >= 0).length)).toFixed(1)}, held ${avg((x) => x.held)}`);
}
