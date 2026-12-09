// The clean-edges pass: the geometric survey, no frames. Every terrain tile any road touches is built (near detail, and
// far detail for the ground check) and every road in it walked:
//   ground   the ground over the pavement (any road, ramps too)
//   scenery  a plant or building on the pavement
//   slit     a barrier whose back (1.4 m down) doesn't reach the ground behind it, on a road with no deck: sky under it
//   open     an edge with no barrier and no other road beside it, the ground more than 0.5 m under it
// Each as runs along a road (joined within 12 m), with the worst drop.
//   node scan.mjs <game.html> <out.json> [every]
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { writeFileSync } from 'node:fs';
const [game, out, every = '1'] = process.argv.slice(2);
const { page } = await open({ game });
const tiles = await page.evaluate(() => {
  const net = window.__game.net, T = 480, seen = new Set();
  for (const p of net.paths) for (let i = 0; i < p.n; i += 5) seen.add(`${Math.floor(p.xs[i] / T)},${Math.floor(p.zs[i] / T)}`);
  return [...seen].map((k) => k.split(',').map(Number));
});
console.log('tiles', tiles.length);
const all = { ground: [], scenery: [], slit: [], open: [], pts: 0, tiles: 0 };
const N = +every, list = tiles.filter((_t, i) => i % N === 0), t0 = Date.now();
for (let b = 0; b < list.length; b += 30) {
  const r = await page.evaluate((list) => {
    const g = window.__game, net = g.net, terrain = g.terrain, T = 480;
    const PR = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 };
    const onto = (p, x, z, guess) => { let s = guess; for (let k = 0; k < 4; k++) { p.project(x, z, s, PR); if (PR.s < 0 || PR.s > p.len) return null; p.at(PR.s, PR.d, AT); if (Math.hypot(AT.x - x, AT.z - z) < 0.25) return { s: PR.s, d: PR.d }; s = PR.s; } return null; };
    const res = { ground: [], scenery: [], slit: [], open: [], pts: 0 };
    for (const [tx, tz] of list) {
      const x0 = tx * T, z0 = tz * T, roads = [...new Set(net.near(x0 + T / 2, z0 + T / 2, T * 0.75).map((h) => h.path))];
      for (const lod of [0, 1]) {
        const t = terrain.build(tx, tz, lod), sp = lod ? 40 : 12, n = T / sp + 1;
        const mesh = t.group.children.find((o) => o.isMesh && !o.isInstancedMesh), pos = mesh.geometry.attributes.position;
        const H = (x, z) => {
          const fx = (x - x0) / sp, fz = (z - z0) / sp, i = Math.floor(fx), j = Math.floor(fz);
          if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return null;
          const u = fx - i, v = fz - j, a = pos.getY(j * n + i), b = pos.getY(j * n + i + 1), c = pos.getY((j + 1) * n + i), d = pos.getY((j + 1) * n + i + 1);
          return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
        };
        for (const p of roads) for (let s = 1; s < p.end - 1; s += 2) {
          const c = p.at(s, 0);
          if (c.x < x0 || c.x > x0 + T || c.z < z0 || c.z > z0 + T) continue;
          for (let d = p.paveL + 0.1; d <= p.paveR - 0.1; d += 0.5) {
            const a = p.at(s, d), h = H(a.x, a.z);
            if (h === null) continue;
            res.pts++;
            if (h - a.y > 0.02 && !net.covered(a.x, a.z, a.y, p, -0.25, true, 2.5)) res.ground.push([p.id, Math.round(s), +(h - a.y).toFixed(2), lod]);
          }
          if (lod) continue;
          // the edges: no deck here (Roads draws one where the road is over 2 m off the map's ground at its centre line)
          const lift = c.y - net.ground(c.x, c.z);
          const idx = Math.min(p.n - 1, Math.round(s / 2));
          for (const side of ['L', 'R']) {
            const sg = side === 'L' ? -1 : 1, w = side === 'L' ? p.wallL : p.wallR, wall = net.hasWall(p, idx, side);
            const a = p.at(s, w + 0.75 * sg), h = H(a.x, a.z);
            if (h === null) continue;
            const drop = a.y - h;
            if (net.pavedAt(a.x, a.z, a.y - 6, a.y + 2.5, p, 1.2)) continue;      // another road is right there
            if (wall && drop > 1.45 && lift <= 2.0) res.slit.push([p.id, Math.round(s), +drop.toFixed(2), side, +lift.toFixed(1)]);
            if (!wall && drop > 0.6 && lift <= 2.0) {
              const e = p.at(s, side === 'L' ? p.paveL : p.paveR);
              if (!net.covered(e.x, e.z, e.y, p, -0.25, true, 2.5)) res.open.push([p.id, Math.round(s), +drop.toFixed(2), side, +lift.toFixed(1)]);
            }
          }
        }
        if (lod === 0) for (const o of t.group.children) {
          if (!o.isInstancedMesh) continue;
          const mt = o.material, bb = (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
          const kind = Array.isArray(mt) ? 'office' : mt.alphaTest > 0 ? null : mt.map && !mt.vertexColors ? 'palm' : mt.vertexColors && mt.envMapIntensity === 0.35 ? (o.castShadow ? 'tree' : 'shrub') : mt.vertexColors ? 'house' : null;
          if (!kind) continue;
          const building = kind === 'house' || kind === 'office';
          const r0 = building ? Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.z, bb.max.z)) : Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z);
          const M = new mesh.matrix.constructor();
          for (let k = 0; k < o.count; k++) {
            o.getMatrixAt(k, M);
            const e = M.elements, x = e[12] + x0, y = e[13], z = e[14] + z0, R = r0 * Math.hypot(e[0], e[1], e[2]);
            for (const h of net.near(x, z, 40)) {
              const at = onto(h.path, x, z, h.s), p = h.path;
              if (!at || Math.abs(p.height(at.s) - y) > 3) continue;
              const gap = Math.max(p.paveL - at.d, at.d - p.paveR);
              if (gap < R) { res.scenery.push([p.id, Math.round(at.s), kind, +(R - Math.max(0, gap)).toFixed(1)]); break; }
            }
          }
        }
        terrain.drop(t);
      }
    }
    return res;
  }, list.slice(b, b + 30));
  for (const k of ['ground', 'scenery', 'slit', 'open']) all[k].push(...r[k]);
  all.pts += r.pts; all.tiles = Math.min(list.length, b + 30);
  console.log(all.tiles, '/', list.length, Math.round((Date.now() - t0) / 1000) + ' s', 'ground', all.ground.length, 'scenery', all.scenery.length, 'slit', all.slit.length, 'open', all.open.length);
  writeFileSync(out, JSON.stringify(all));
}
// runs along a road
const meta = await page.evaluate(() => Object.fromEntries(window.__game.net.paths.map((p) => [p.id, { label: p.label, main: !!p.main, len: Math.round(p.len) }])));
const runs = (rows, key = (r) => r[0]) => {
  const by = new Map();
  for (const r of rows) { const k = key(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const o = [];
  for (const [k, rs] of by) {
    rs.sort((a, b) => a[1] - b[1]);
    let cur = null;
    for (const r of rs) { if (cur && r[1] - cur.s1 <= 12) { cur.s1 = r[1]; cur.max = Math.max(cur.max, r[2]); cur.n++; } else o.push((cur = { k, id: r[0], s0: r[1], s1: r[1], max: r[2], n: 1, main: meta[r[0]].main, label: meta[r[0]].label })); }
  }
  return o.sort((a, b) => (b.main - a.main) || (b.s1 - b.s0) * b.max - (a.s1 - a.s0) * a.max);
};
all.runs = { ground: runs(all.ground), slit: runs(all.slit, (r) => r[0] + r[3]), open: runs(all.open, (r) => r[0] + r[3]) };
writeFileSync(out, JSON.stringify(all));
for (const k of ['ground', 'slit', 'open']) { const R = all.runs[k]; console.log(k, 'runs', R.length, 'on mains', R.filter((r) => r.main).length, 'metres', R.reduce((a, r) => a + r.s1 - r.s0 + 2, 0), 'on mains', R.filter((r) => r.main).reduce((a, r) => a + r.s1 - r.s0 + 2, 0)); console.log(JSON.stringify(R.slice(0, 12))); }
console.log('scenery', all.scenery.length, JSON.stringify(all.scenery.slice(0, 10)));
await close();
