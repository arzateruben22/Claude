// From the game root, node <this file> <frozen-build.html> <report.json>
// Use the same 59 chunks before and after, including both at a chunk boundary.
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [game, dest] = process.argv.slice(2);
const { hang: original } = JSON.parse(readFileSync(new URL('../../finish-2026-12-12/backs.json', import.meta.url)));
const scan = readFileSync('tests/regression.mjs', 'utf8').match(/const BACKS_SCAN = ([\s\S]*?\n});/)[1];
const { page, errors } = await open({game, dpr: 1});
const indices = await page.evaluate(rows => {
  const g = window.__game;
  g.hold(true);
  return g.roads.descs.flatMap(({path, k}, i) => path && rows.some(([id, s]) =>
    id === path.id && k * 160 <= s && s <= (k + 1) * 160) ? [i] : []);
}, original);
const report = { chunks: 0, feet: 0, tris: 0, hang: [] };
for (const i of indices) {
  const r = await page.evaluate(`(${scan})(${i}, ${i + 1}, 1, 1.2)`);
  report.hang.push(...r.hang);
  for (const k of ['chunks', 'feet', 'tris']) report[k] += r[k];
}
// Keep the raw flags intact. Look independently for a lower stretch of the
// same path, which the original survey excludes when it calls pavedAt.
report.details = await page.evaluate(rows => {
  const {net, roads} = window.__game;
  return rows.map(([id, s, gap, side]) => {
    const p = net.paths[id], d = side === 'L' ? p.wallL - 0.6 : p.wallR + 0.6, a = p.at(s, d);
    // A folded path can project a face vertex on the other arm as a foot.
    // Locate the physical vertex on ramp 846 independently of that guess.
    if (id === 846 && s === 340) {
      const b = roads.buildChunk(roads.descs.find(v => v.path === p && v.k === 2));
      let face = false, depth = 0;
      const target = p.at(446, p.wallL), back = p.at(446, p.wallL - 0.6);
      for (const o of b.group.children) if (o.material === roads.m.jersey) {
        const pos = o.geometry.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          const x = pos.getX(j) + b.ox, y = pos.getY(j), z = pos.getZ(j) + b.oz;
          if (Math.hypot(x - target.x, y - target.y, z - target.z) < 0.01) {
            const pr = p.project(x, z, 340);
            face = Math.abs(pr.d - d) < 0.03 && Math.round(pr.s) === s && p.height(pr.s) - y > 0.2;
          }
          if (Math.hypot(x - back.x, z - back.z) < 0.01) depth = Math.max(depth, back.y - y);
        }
      }
      roads.drop(b);
      if (face && depth > 1.4) return ['projected face', 446, +depth.toFixed(2)];
    }
    for (let i = 0; i < p.n; i += 4) {
      if (Math.abs(i * 2 - s) < 60 || Math.hypot(p.xs[i] - a.x, p.zs[i] - a.z) > 15) continue;
      const pr = p.project(a.x, a.z, i * 2), q = p.at(pr.s, pr.d);
      if (Math.abs(pr.s - s) < 60 || Math.hypot(q.x - a.x, q.z - a.z) > 0.5 || q.y >= a.y - 0.05) continue;
      const edge = Math.max(p.paveL - pr.d, pr.d - p.paveR, -pr.s, pr.s - p.len);
      if (edge <= 1.2) return ['loop', +pr.s.toFixed(1), +(a.y - q.y).toFixed(2), +edge.toFixed(2)];
    }
    const desc = roads.descs.find(v => v.path === p && v.k === Math.floor(s / 160));
    const b = roads.buildChunk(desc);
    let left = false, right = false;
    for (const o of b.group.children) if (o.material === roads.m.under && !o.userData.cutSide) {
      const pos = o.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const pr = p.project(pos.getX(j) + b.ox, pos.getZ(j) + b.oz, s);
        if (Math.abs(pr.s - s) > 2.1 || Math.abs(pr.d - d) > 0.04 || p.height(pr.s) - pos.getY(j) <= 1.39) continue;
        if (pr.s <= s + 0.01) left = true;
        if (pr.s >= s - 0.01) right = true;
      }
    }
    roads.drop(b);
    return [left && right ? 'deck' : 'review'];
  });
}, report.hang);
const totals = {};
for (const [label] of report.details) totals[label] = (totals[label] || 0) + 1;
console.log(report.chunks, 'chunks', report.feet, 'feet', report.tris, 'triangles', report.hang.length, 'raw flags', totals, errors);
writeFileSync(dest, JSON.stringify(report));
await close();
