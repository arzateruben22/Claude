// The people's level-of-detail costs in triangles, built in Node (no browser): random guests and the cast at each
// level asked for. Bundle and run:
//   npx esbuild control/gfx/bar-people-pass1/scripts/lodcost.ts --bundle --platform=node --format=esm \
//     --define:import.meta.env={} --outfile=<scratch>/lodcost.mjs && node <scratch>/lodcost.mjs [lods=2] [quality=phone] [n=12]
import { buildPerson, randomPerson } from '../../../../src/onfoot/people';
import { driverPerson } from '../../../../src/onfoot/lot57/driver';
import { castPerson, crowdPerson } from '../../../../src/onfoot/cast';

// [who=random]: 'random' (the builder's random guests, Lot 57's) or 'crowd' (the bar's guests: the cast's bodies in
// other clothes, crowdPerson, as crowd.ts builds them)
const [lodsArg = '2', qArg = 'phone', nArg = '12', whoArg = 'random'] = process.argv.slice(2);
const lods = lodsArg.split(',').map(Number) as (0 | 1 | 2)[];
const quality = qArg as 'phone' | 'high';
const N = Number(nArg);
const who: { name: string; opts: ReturnType<typeof randomPerson> }[] = [];
for (let i = 0; i < N; i++) who.push(whoArg === 'crowd' ? { name: 'guest crowd ' + (4000 + i * 13) + '/' + (i % 6), opts: crowdPerson(4000 + i * 13, i % 6) } : { name: 'guest ' + (1000 + i * 7), opts: randomPerson(1000 + i * 7) });
for (const pres of ['m', 'f']) {
  const d = driverPerson({ id: 'closer', pres, skin: 1, car: 'rossini-gt', name: 'x', character: null } as never);
  who.push({ name: 'driver closer ' + pres, opts: d });
  if (!d.look.cleanLod) who.push({ name: 'driver closer ' + pres + ' +cleanLod', opts: { ...d, look: { ...d.look, cleanLod: true } } });
  for (const hs of [0.012, 0.016]) who.push({ name: `driver closer ${pres} hands ${hs * 1000} mm`, opts: { ...d, handStep: hs } });
  who.push({ name: `driver closer ${pres} lines`, opts: { ...d, cleanLines: true } });
  who.push({ name: `driver closer ${pres} lines+hands 16`, opts: { ...d, cleanLines: true, handStep: 0.016 } });
}
for (const id of ['mateo-reyes', 'leila-farahani']) { try { who.push({ name: 'cast ' + id, opts: castPerson(id as never) }); } catch { /* not a cast id here */ } }
/** the lower legs of a level's mesh in the rest pose: 8 slices from just above the ankle to just below the knee, each
 *  leg's width across (x) where the mesh crosses the slice, the slices it doesn't cross at all (a gap), and the feet's
 *  length (z) below the ankle */
function legs(p: ReturnType<typeof buildPerson>, l: number) {
  let mesh: { geometry: { attributes: { position: { array: ArrayLike<number> } }; index: { array: ArrayLike<number> } | null } } | null = null;
  p.group.traverse((o) => { if (o.name === 'lod' + l) mesh = o as never; });
  if (!mesh) return null;
  const P = (mesh as NonNullable<typeof mesh>).geometry.attributes.position.array, I = (mesh as NonNullable<typeof mesh>).geometry.index!.array;
  const D = p.rig.dims, widths: number[] = [];
  let gaps = 0;
  for (let k = 0; k < 8; k++) {
    const y = D.ankleY + 0.015 + (k / 7) * (D.kneeY - D.ankleY - 0.03);
    for (const sg of [1, -1]) {
      let lo = Infinity, hi = -Infinity;
      for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = I[t + e] * 3, b = I[t + ((e + 1) % 3)] * 3, ya = P[a + 1], yb = P[b + 1];
        if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
        const f = (y - ya) / (yb - ya), x = P[a] + (P[b] - P[a]) * f;
        if (x * sg < 0.01) continue;
        lo = Math.min(lo, x); hi = Math.max(hi, x);
      }
      if (hi > lo) widths.push(hi - lo); else { widths.push(0); gaps++; }
    }
  }
  let f0 = Infinity, f1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] < D.ankleY - 0.01 && P[i] > 0.01) { f0 = Math.min(f0, P[i + 2]); f1 = Math.max(f1, P[i + 2]); }
  return { widths, gaps, foot: f1 > f0 ? f1 - f0 : 0 };
}
const rows: Record<string, number | string>[] = [];
const sum: Record<string, number> = {};
let gapsAll = 0, ratioSum = 0, ratioN = 0, ratioMin = Infinity, footSum = 0, footN = 0;
for (const w of who) {
  const row: Record<string, number | string> = { who: w.name };
  const L: Record<number, ReturnType<typeof legs>> = {};
  for (const l of lods) {
    const t = performance.now();
    const p = buildPerson({ ...w.opts, quality, lod: l });
    row['lod' + l] = p.stats().tris; row['ms' + l] = Math.round(performance.now() - t);
    if (w.name.startsWith('guest')) sum['lod' + l] = (sum['lod' + l] ?? 0) + p.stats().tris;
    if (l > 0) { L[l] = legs(p, l); if (L[l]) { row['gaps' + l] = L[l]!.gaps; row['foot' + l] = +(L[l]!.foot * 100).toFixed(1); } }
    p.dispose();
  }
  // the far level's leg widths against LOD 1's, slice by slice (LOD 1, 34 mm on 'phone', reads right on a phone)
  if (L[1] && L[2]) {
    const r = L[2]!.widths.map((v, i) => (L[1]!.widths[i] > 0 ? v / L[1]!.widths[i] : 1));
    row.width2vs1 = +(r.reduce((a, b) => a + b, 0) / r.length).toFixed(2);
    row.min2vs1 = +Math.min(...r).toFixed(2);
    row.max2vs1 = +Math.max(...r).toFixed(2);
    row.ankle2vs1 = +((r[0] + r[1]) / 2).toFixed(2);
    if (w.name.startsWith('guest')) { ratioSum += row.width2vs1 as number; ratioN++; ratioMin = Math.min(ratioMin, row.min2vs1 as number); gapsAll += L[2]!.gaps; footSum += L[1]!.foot > 0 ? L[2]!.foot / L[1]!.foot : 1; footN++; }
  }
  rows.push(row);
}
console.table(rows);
for (const [k, v] of Object.entries(sum)) console.log(`guests' mean ${k}: ${(v / N).toFixed(0)} triangles`);
if (ratioN) console.log(`guests' far level against LOD 1 below the knee: mean width ${(ratioSum / ratioN).toFixed(2)}, narrowest slice ${ratioMin.toFixed(2)}, ${gapsAll} slices with no leg (of ${ratioN * 16}), feet ${(footSum / footN).toFixed(2)} of LOD 1's length`);
