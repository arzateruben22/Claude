// node tests/ca241-profile.mjs after npm run levels. No browser or GPU required.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: "export { Network } from './src/game/world/Network'; export { STEP } from './src/game/world/Path';", resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { Network, STEP } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const baked = await Network.load(), fresh = await Network.load(true);

// Check individual height samples as well as the 10 m grade and the slope
// used by Physics. A single kink can disappear into the longer average.
function profile(p, from = 0, to = p.len) {
  let grade = 0, slope = 0, short = 0, curve = 0;
  for (let i = Math.ceil(from / STEP); i < p.n && i * STEP <= to; i++) {
    const y = p.ys;
    if (i >= 5) grade = Math.max(grade, Math.abs(y[i] - y[i-5]) / (5 * STEP));
    if (i) short = Math.max(short, Math.abs(y[i] - y[i-1]) / STEP);
    slope = Math.max(slope, Math.abs(p.ss[i]));
    if (i && i + 1 < p.n) curve = Math.max(curve, Math.abs(y[i-1] - 2*y[i] + y[i+1]) / STEP ** 2);
  }
  return { grade, short, slope, curve };
}

function gap(p, q, from, to, hint) {
  let worst = 0;
  for (let s = from; s <= to; s++) {
    const a = p.at(s, 0);
    hint = q.project(a.x, a.z, hint).s;
    worst = Math.max(worst, Math.abs(a.y - q.height(hint)));
  }
  return worst;
}

// Survey the middle and both outside edges of the upper travel lanes.
// These are pavement-to-pavement gaps. The triangle survey checks headroom.
function crossing(net, upper, lower, from, to) {
  const p = net.paths[upper], q = net.paths[lower];
  let min = Infinity;
  for (let s = from; s <= to; s++) for (const d of [p.edgeL, 0, p.edgeR]) {
    const a = p.at(s, d);
    for (const h of net.near(a.x, a.z, 0)) {
      if (h.path === q && h.s >= 0 && h.s <= q.end) min = Math.min(min, a.y - q.height(h.s));
    }
  }
  assert(Number.isFinite(min), 'missing crossing ' + upper + '/' + lower);
  return min;
}

function survey(net) {
  const north = net.paths[16], south = net.paths[17], link = net.paths[140];
  const west = net.paths[1072], east = net.paths[311], next = link.next;
  assert.equal(next.id, 4);
  const join = link.out.find(j => j.to === next);
  const grades = [profile(north, 33000), profile(south, 0, 7200), profile(link), profile(west), profile(east)];
  const adj = gap(link, north, 0, 1550, 36643);
  const opposite = gap(north, south, 33000, 37800, 5100);
  const clear = [739, 844, 1258].map(id => crossing(net, 140, id, 2100, 2550));
  clear.push(crossing(net, 1072, 16, 1600, 1700), crossing(net, 1072, 74, 840, 945));
  const merge = gap(link, next, 3160, link.len, join.toS - 38);
  let returning = 0;
  for (let k = 0; k <= 100; k++) {
    returning = Math.max(returning, Math.abs(west.height(west.len - k) - east.height(east.len - k)));
  }
  const curves = [profile(link, 3110).curve, profile(west, 840, 960).curve];
  const fmt = xs => xs.map(v => +v.toFixed(5));
  console.log(net.loadMs.baked ? 'baked' : 'computed', {
    gradePct: fmt(grades.map(v => v.grade * 100)), slopePct: fmt(grades.map(v => v.slope * 100)),
    adjacent: adj, opposite, clearance: fmt(clear), merge, returning, curvature: fmt(curves),
  });
  for (const [i, p] of grades.entries()) {
    assert(p.grade < [.08, .08, .09, .095, .095][i], '10 m grade on ' + [16, 17, 140, 1072, 311][i]);
    assert(Math.max(p.short, p.slope) < (i < 2 ? .08 : .10), 'local grade');
  }
  assert(adj < .1 && opposite < .25 && clear.every(v => v > 6.9), 'shared ridge or clearance');
  assert(Math.abs(link.height(link.len) - next.height(join.toS)) < .01, 'eastbound handoff');
  assert(west.next === south && east.next === south && returning < .1, 'southbound merge');
  assert(merge < .01, 'ramp 140 must meet the 91 East surface before the merge');
  assert(curves.every(k => k * 50 ** 2 < 9.81), 'sharp vertical curve at the merge or the return over 74');
}

survey(fresh);
assert(baked.loadMs.baked > 0, 'stale height data, run npm run levels');
survey(baked);
let error = 0;
for (const id of [16, 17, 140, 1072, 311]) {
  const p = fresh.paths[id], q = baked.paths[id];
  for (let i = 0; i < p.n; i++) error = Math.max(error, Math.abs(p.ys[i] - q.ys[i]));
}
assert(error < .001, 'height bake diverged');
console.log('PASS CA-241 ridge, five crossings and two merges, max bake error', error, 'm');
