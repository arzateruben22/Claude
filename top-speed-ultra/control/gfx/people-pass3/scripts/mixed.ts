// (people pass 3) A coarse level's look boundaries left uncut: the triangles whose corners carry different colours
// (splitLooks cuts them clean while it has room; an uncut one is a blend that the Low look's toon steps draw as a
// staircase of grey bands), counted at the neck and the wrists. Bundle and run as castcost.ts:
//   npx esbuild control/gfx/people-pass3/scripts/mixed.ts --bundle --platform=node --format=esm \
//     --define:import.meta.env={} --outfile=<scratch>/mixed.mjs && node <scratch>/mixed.mjs <id> [avatar|crowd] [lod] [quality]
import { buildPerson } from '../../../../src/onfoot/people';
import { castPerson, CastId } from '../../../../src/onfoot/cast';

const [id = 'chad', av = 'crowd', lodS = '1', q = 'phone'] = process.argv.slice(2);
const o = castPerson(id as CastId);
const AV = av === 'avatar' ? { handStep: 0.016, cleanLines: true, seed: 9900 } : {};
const l = Number(lodS) as 1 | 2;
const p = buildPerson({ ...o, ...AV, quality: q as 'phone' | 'high', lod: l });
type M = { name: string; userData: { faceTris?: number }; geometry: { attributes: Record<string, { array: ArrayLike<number> }>; index: { array: ArrayLike<number> } } };
let m: M | null = null;
p.group.traverse((x) => { if (x.name === 'lod' + l) m = x as unknown as M; });
const g = (m as unknown as M).geometry, pos = g.attributes.position.array, col = g.attributes.color.array, idx = g.index.array;
const seam = p.rig.neckSeam, wr = p.rig.wrist;
const differ = (a: number, b: number) => Math.abs(col[a * 3] - col[b * 3]) + Math.abs(col[a * 3 + 1] - col[b * 3 + 1]) + Math.abs(col[a * 3 + 2] - col[b * 3 + 2]) > 0.05;
let mixed = 0, neck = 0, wrist = 0;
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2];
  if (!(differ(a, b) || differ(b, c) || differ(a, c))) continue;
  mixed++;
  const x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
  if (y > seam - 0.25 && y < seam + 0.02 && Math.abs(x) < 0.2) neck++;
  if (wr.some((W) => Math.hypot(x - W.p[0], y - W.p[1], z - W.p[2]) < 0.1)) wrist++;
}
console.log(JSON.stringify({ id, as: av, lod: l, quality: q, tris: idx.length / 3, mixed, neck, wrist, faceTris: (m as unknown as M).userData.faceTris }));
