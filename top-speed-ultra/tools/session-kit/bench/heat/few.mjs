// a few runs, one after the other, no rebuild: node few.mjs <bot> <seed0> <n> [--set=a.b=1,...] [--secs=420] [--camp=shoulder|lane]
const root = process.cwd();
const S = await import(root + '/tests/max-heat-sim.mjs'), R = await import(root + '/tests/max-heat-runs.mjs');
const [bot, seed0, n] = process.argv.slice(2);
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
if (process.argv.includes('--build')) await S.bundle();
const M = await S.load(), g = await S.makeGame(M, { car: arg('car', 'rossini-gt') });
for (const kv of arg('set', '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); const p = k.split('.'); let t = M.CHASE; for (const w of p.slice(0, -1)) t = t[w]; t[p[p.length - 1]] = Number(v); }
const t0 = Date.now();
for (let i = 0; i < Number(n); i++) {
  const r = await R.playRun(M, g, { bot, seed: Number(seed0) + i, secs: Number(arg('secs', 420)), camp: arg('camp', ''), off: arg('off', '').split(',').filter(Boolean) });
  console.log(`${bot} ${r.seed}: ${r.t}s ${r.end}${r.fail ? ' (' + r.fail + ')' : ''} H${r.heat} h5@${r.h5} held ${r.held} score ${r.score} | ${r.why} | heats ${r.h.slice(2).join('/')} | hits ${r.hits} cans ${r.cans.taken} waves ${r.waves} jets ${r.jets} mean ${r.mean}mph`);
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
