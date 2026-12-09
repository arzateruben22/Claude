// (people pass 3: pass 2's script; a fourth argument 'avatar' builds them as the bar builds your own on Low: seed 9900,
// 16 mm hands and clean lines, main.ts buildAvatar. LOD 0 builds with a stand-in canvas, below)
// (bar-people graphics pass 2) The eight characters' costs at each level, in Node (no browser): triangles of LOD 0, 1
// and 2 as the bar builds them ('phone' at Low, 'high' at HD), plus each coarse level's feet and hands (the left foot's
// length and lowest point below the ankle; the triangles past each wrist within 25 cm of it). Bundle and run:
//   npx esbuild control/gfx/people-pass3/scripts/castcost.ts --bundle --platform=node --format=esm \
//     --define:import.meta.env={} --outfile=<scratch>/castcost.mjs && node <scratch>/castcost.mjs [lods=1,2] [quality=phone] [ids] [avatar]
import { buildPerson } from '../../../../src/onfoot/people';
import { castPerson, CAST, CAST_PACK, CastId } from '../../../../src/onfoot/cast';
import { side } from '../../../../src/onfoot/people/geo';

// (pass 3) LOD 0 in Node: a stand-in canvas for the lash, brow and hair-card textures (drawn nowhere; only the
// geometry is measured)
if (typeof (globalThis as { document?: unknown }).document === 'undefined') {
  const any: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => any }) };
}
const [lodsArg = '1,2', qArg = 'phone', idsArg = '', avArg = ''] = process.argv.slice(2);
const AV = avArg === 'avatar' ? { handStep: 0.016, cleanLines: true, seed: 9900 } : {};
const lods = lodsArg.split(',').map(Number) as (0 | 1 | 2)[], quality = qArg as 'phone' | 'high';
const ids = (idsArg ? idsArg.split(',') : [...CAST, ...CAST_PACK.identities].map((c) => c.id)) as CastId[];
type Geo = { attributes: { position: { array: ArrayLike<number> } }; index: { array: ArrayLike<number> } | null };
const rows: Record<string, number | string>[] = [];
for (const id of ids) {
  const o = castPerson(id);
  const row: Record<string, number | string> = { id };
  for (const l of lods) {
    const t = performance.now();
    const p = buildPerson({ ...o, ...AV, quality, lod: l });
    row['tris' + l] = p.stats().tris; row['ms' + l] = Math.round(performance.now() - t);
    // (pass 3) PARTS=1: each mesh of the level, its name (or its order) and triangles
    if (process.env.PARTS) { const parts: string[] = []; let k = 0; p.group.traverse((x) => { const m = x as unknown as { isMesh?: boolean; geometry: Geo; name: string; visible: boolean }; if (m.isMesh && m.visible) parts.push(`${m.name || '#' + k}:${(m.geometry.index ? m.geometry.index.array.length : m.geometry.attributes.position.array.length / 3) / 3}`); k++; }); console.log(id, 'LOD', l, parts.join(' ')); }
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
      // (pass 3) WHITE=1: the white (shirt) pieces of the coarse level's one mesh, as connected sets of triangles whose
      // three corners are all near white (linear > 0.55), at the neck (from 13 cm under the neck seam up) and at the
      // wrists (within 12 cm of a wrist seam): how many pieces, and their sizes (one clean band is one piece)
      const col = (g as unknown as { attributes: { color?: { array: ArrayLike<number> } } }).attributes.color?.array;
      if (process.env.WHITE && col) {
        const white = (v: number) => col[v * 3] > 0.55 && col[v * 3 + 1] > 0.55 && col[v * 3 + 2] > 0.55;
        const seam = p.rig.neckSeam, par = new Map<number, number>();
        const find = (a: number): number => { let r = a; while (par.get(r) !== r) r = par.get(r)!; par.set(a, r); return r; };
        const pieces = (inZone: (x: number, y: number, z: number) => boolean) => {
          par.clear(); const tris: number[] = [];
          for (let t3 = 0; t3 < idx.length; t3 += 3) {
            const a = idx[t3], b = idx[t3 + 1], c = idx[t3 + 2];
            if (!white(a) || !white(b) || !white(c)) continue;
            const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
            if (!inZone(cx, cy, cz)) continue;
            tris.push(t3);
            for (const v of [a, b, c]) if (!par.has(v)) par.set(v, v);
            // (corners at the same place, a cut's two sides, count as one)
            par.set(find(b), find(a)); par.set(find(c), find(a));
          }
          // vertices at the same position (splitLooks' cut points) joined
          const at = new Map<string, number>();
          for (const v of par.keys()) { const k = `${pos[v * 3].toFixed(4)},${pos[v * 3 + 1].toFixed(4)},${pos[v * 3 + 2].toFixed(4)}`; const w = at.get(k); if (w === undefined) at.set(k, v); else par.set(find(v), find(w)); }
          const size = new Map<number, number>();
          for (const t3 of tris) { const r = find(idx[t3]); size.set(r, (size.get(r) ?? 0) + 1); }
          const s2 = [...size.values()].sort((x, y) => y - x);
          return `${s2.length} [${s2.slice(0, 8).join(',')}${s2.length > 8 ? ',..' : ''}]`;
        };
        row['neckW' + l] = pieces((_x, y) => y > seam - 0.13);
        row['cuffW' + l] = pieces((x, y, z) => wr.some((W) => Math.hypot(x - W.p[0], y - W.p[1], z - W.p[2]) < 0.12));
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
