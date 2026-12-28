import fs from 'node:fs';
const f = (p) => JSON.parse(fs.readFileSync(p)).runs, [a, b] = process.argv.slice(2);
for (const w of ['weak', 'average', 'strong']) { let A, B; try { A = f(`${a}-${w}.json`); B = f(`${b}-${w}.json`); } catch { continue; }
  const s = (r) => { const h = r.filter((x) => x.h5 >= 0).map((x) => x.held).sort((p, q) => p - q), e = {}; r.forEach((x) => (e[x.end] = (e[x.end] ?? 0) + 1)); const H = r.reduce((q, x) => q + Math.max(0, x.held), 0) / 60;
    return `held mean ${(h.reduce((p, q) => p + q, 0) / h.length).toFixed(1)} median ${h[h.length >> 1]} s; 4:00 ${(100 * r.filter((x) => x.peak >= 5 && x.t >= 240).length / r.length).toFixed(1)}%; ends in H5 per min ${(r.filter((x) => x.h5 >= 0 && x.end !== 'time up').length / H).toFixed(3)}; waves/run-min ${(r.reduce((q, x) => q + x.waves, 0) / r.reduce((q, x) => q + x.t, 0) * 60).toFixed(2)}; ${Object.entries(e).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${(100 * v / r.length).toFixed(1)}`).join(', ')}`; };
  const d = A.map((x, i) => Math.max(0, x.held) - Math.max(0, B[i].held)), m = d.reduce((p, q) => p + q, 0) / d.length, sd = Math.sqrt(d.reduce((p, q) => p + (q - m) ** 2, 0) / (d.length - 1) / d.length);
  console.log(`${w}\n  ${a}: ${s(A)}\n  ${b}: ${s(B)}\n  held per run, same seed: ${m.toFixed(1)} +- ${(1.96 * sd).toFixed(1)} s`); }
