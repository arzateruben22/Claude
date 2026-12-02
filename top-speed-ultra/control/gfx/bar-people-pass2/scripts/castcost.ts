// (bar-people graphics pass 2) The eight characters' costs at each level, in Node (no browser): triangles of LOD 0, 1
// and 2 as the bar builds them ('phone' at Low, 'high' at HD), plus each coarse level's feet and hands (the left foot's
// length and lowest point below the ankle; the triangles past each wrist within 25 cm of it). Bundle and run:
//   npx esbuild control/gfx/bar-people-pass2/scripts/castcost.ts --bundle --platform=node --format=esm \
//     --define:import.meta.env={} --outfile=<scratch>/castcost.mjs && node <scratch>/castcost.mjs [lods=1,2] [quality=phone] [ids]
import { buildPerson } from '../../../../src/onfoot/people';
import { castPerson, CAST, CAST_PACK, CastId } from '../../../../src/onfoot/cast';
import { side } from '../../../../src/onfoot/people/geo';

const [lodsArg = '1,2', qArg = 'phone', idsArg = ''] = process.argv.slice(2);
const lods = lodsArg.split(',').map(Number) as (0 | 1 | 2)[], quality = qArg as 'phone' | 'high';
const ids = (idsArg ? idsArg.split(',') : [...CAST, ...CAST_PACK.identities].map((c) => c.id)) as CastId[];
type Geo = { attributes: { position: { array: ArrayLike<number> } }; index: { array: ArrayLike<number> } | null };
const rows: Record<string, number | string>[] = [];
for (const id of ids) {
  const o = castPerson(id);
  const row: Record<string, number | string> = { id };
  for (const l of lods) {
    const t = performance.now();
    const p = buildPerson({ ...o, quality, lod: l });
    row['tris' + l] = p.stats().tris; row['ms' + l] = Math.round(performance.now() - t);
    let mesh: { geometry: Geo } | null = null;
    p.group.traverse((x) => { if (x.name === 'lod' + l) mesh = x as never; });
    if (mesh) {
      const g = (mesh as { geometry: Geo }).geometry, pos = g.attributes.position.array, idx = g.index!.array, D = p.rig.dims, wr = p.rig.wrist;
      let f0 = Infinity, f1 = -Infinity, ymin = Infinity, fv = 0;
      for (let v = 0; v < pos.length; v += 3) if (pos[v + 1] < D.ankleY - 0.01 && pos[v] > 0.01) { f0 = Math.min(f0, pos[v + 2]); f1 = Math.max(f1, pos[v + 2]); ymin = Math.min(ymin, pos[v + 1]); fv++; }
      let hand = 0;
      for (let t3 = 0; t3 < idx.length; t3 += 3) for (const W of wr) {
        let all = true;
        for (let e = 0; e < 3; e++) { const a = idx[t3 + e] * 3; if (side([pos[a], pos[a + 1], pos[a + 2]], W.p, W.n) <= 0 || Math.hypot(pos[a] - W.p[0], pos[a + 1] - W.p[1], pos[a + 2] - W.p[2]) > 0.25) all = false; }
        if (all) hand++;
      }
      row['foot' + l] = fv ? +((f1 - f0) * 100).toFixed(1) : 0;
      row['sole' + l] = fv ? +(ymin * 100).toFixed(1) : 'none';
      row['hand' + l] = hand;
    }
    p.dispose();
  }
  rows.push(row);
}
console.table(rows);
