// The clean-edges pass: every barrier's back against the ground actually built under it. Every road chunk is built,
// each barrier's back foot (the profile's last point, 0.6 m behind the face) found in its mesh, and the near terrain
// tile under it built: a foot more than 5 cm over the ground, with no other road's pavement under it, is a barrier
// hanging in the air (the sky shows under it from a lower road). Not on a bridge (the road's centre more than 4.5 m over
// the map's ground: the terrain leaves the ground under those, and Roads gives them a deck and columns).
//   node backs.mjs <game.html> <out.json> [every] [margin]   (margin: how near another road's pavement excuses a foot, 1.2 m)
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { writeFileSync } from 'node:fs';
const [game, out, every = '1', margin = '1.2'] = process.argv.slice(2);
const { page } = await open({ game });
const n = await page.evaluate(() => window.__game.roads.descs.length);
const all = { hang: [], feet: 0, chunks: 0, tris: 0 }, t0 = Date.now();
export const BACKS = (from, to, every, margin) => {
  const g = window.__game, net = g.net, roads = g.roads, terrain = g.terrain, M = roads.m, T = 480;
  const V3 = g.camera.position.constructor, A = new V3(), PR = { s: 0, d: 0 };
  const tiles = (window.__tiles ??= new Map());
  const H = (x, z) => {
    const tx = Math.floor(x / T), tz = Math.floor(z / T), k = tx + ',' + tz;
    let t = tiles.get(k);
    if (!t) {
      if (tiles.size > 12) { for (const o of tiles.values()) terrain.drop(o.t); tiles.clear(); }
      const b = terrain.build(tx, tz, 0);
      tiles.set(k, (t = { t: b, pos: b.group.children.find((o) => o.isMesh && !o.isInstancedMesh).geometry.attributes.position }));
    }
    const sp = 12, nn = T / sp + 1, fx = (x - tx * T) / sp, fz = (z - tz * T) / sp, i = Math.min(nn - 2, Math.floor(fx)), j = Math.min(nn - 2, Math.floor(fz));
    const u = fx - i, v = fz - j, pos = t.pos, a = pos.getY(j * nn + i), b = pos.getY(j * nn + i + 1), c = pos.getY((j + 1) * nn + i), d = pos.getY((j + 1) * nn + i + 1);
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const res = { hang: [], feet: 0, chunks: 0, tris: 0 };
  for (let di = from; di < Math.min(to, roads.descs.length); di += every) {
    const desc = roads.descs[di], p = desc.path;
    if (!p) continue;
    const b = roads.buildChunk(desc);
    res.chunks++;
    b.group.updateMatrixWorld(true);
    const OX = b.ox - b.group.position.x, OZ = b.oz - b.group.position.z;
    b.group.traverse((o) => {
      if (!o.isMesh) return;
      res.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      if (o.material !== M.jersey && o.material !== M.wall) return;
      const pos = o.geometry.attributes.position;
      let s = desc.k * 160 + 80;
      const seen = new Set();
      for (let i = 0; i < pos.count; i++) {
        A.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const x = A.x + OX, z = A.z + OZ;
        p.project(x, z, s, PR); p.project(x, z, PR.s, PR);
        if (PR.s < 0 || PR.s > p.len) continue;
        s = PR.s;
        const side = PR.d < 0 ? 'L' : 'R', w = side === 'L' ? p.wallL - 0.6 : p.wallR + 0.6;
        if (Math.abs(PR.d - w) > 0.03) continue;
        const yr = p.height(PR.s);
        if (A.y > yr - 0.2) continue;                       // (the top of a sound wall's back, not its foot)
        const key = side + Math.round(PR.s * 2);
        if (seen.has(key)) continue; seen.add(key);
        const c = p.at(PR.s, 0), lift = yr - net.ground(c.x, c.z);
        if (lift > 4.5) continue;                           // (a bridge: the ground is left under it)
        res.feet++;
        const gap = A.y - H(x, z);
        if (gap > 0.05 && !net.pavedAt(x, z, A.y - 60, A.y, p, margin)) res.hang.push([p.id, Math.round(PR.s), +gap.toFixed(2), side, +(yr - A.y).toFixed(2), +lift.toFixed(1)]);
      }
    });
    roads.drop(b);
  }
  return res;
};
if (process.argv[1].endsWith('backs.mjs')) {
  for (let b = 0; b < n; b += 200) {
    const r = await page.evaluate(`(${BACKS.toString()})(${b}, ${b + 200}, ${+every}, ${+margin})`);
    all.hang.push(...r.hang); all.feet += r.feet; all.chunks += r.chunks; all.tris += r.tris;
    console.log(Math.min(n, b + 200), '/', n, Math.round((Date.now() - t0) / 1000) + ' s', 'chunks', all.chunks, 'feet', all.feet, 'hanging', all.hang.length, 'tris', all.tris);
    writeFileSync(out, JSON.stringify(all));
  }
  const meta = await page.evaluate(() => Object.fromEntries(window.__game.net.paths.map((p) => [p.id, { label: p.label, main: !!p.main }])));
  const by = new Map();
  for (const r of all.hang) { const k = r[0] + r[3]; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const runs = [];
  for (const [k, rs] of by) { rs.sort((a, b) => a[1] - b[1]); let cur = null; for (const r of rs) { if (cur && r[1] - cur.s1 <= 12) { cur.s1 = r[1]; cur.max = Math.max(cur.max, r[2]); } else runs.push((cur = { k, id: r[0], s0: r[1], s1: r[1], max: r[2], main: meta[r[0]].main, label: meta[r[0]].label, depth: r[4], lift: r[5] })); } }
  runs.sort((a, b) => (b.main - a.main) || (b.s1 - b.s0 + 2) * b.max - (a.s1 - a.s0 + 2) * a.max);
  all.runs = runs;
  writeFileSync(out, JSON.stringify(all));
  const m = (R) => R.reduce((a, r) => a + r.s1 - r.s0 + 2, 0);
  console.log('hanging runs', runs.length, 'metres', m(runs), '| carriageways', runs.filter((r) => r.main).length, 'metres', m(runs.filter((r) => r.main)), '| over 0.3 m:', runs.filter((r) => r.max > 0.3).length, 'metres', m(runs.filter((r) => r.max > 0.3)));
  for (const r of runs.slice(0, 10)) console.log(JSON.stringify(r));
  for (const r of runs.filter((r) => !r.main).slice(0, 8)) console.log(JSON.stringify(r));
  await close();
}
