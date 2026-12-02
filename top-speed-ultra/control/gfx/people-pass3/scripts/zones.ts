// (people pass 3) A coarse level's triangles by zone: the face (in front of the head's frame, as person.ts' inFace), the
// rest of the head and the hair above the neck seam, the hands past the wrists, and the rest of the body; the eight at
// 'phone'. Bundle and run as castcost.ts: node <scratch>/zones.mjs [lod]
import { buildPerson } from '../../../../src/onfoot/people';
import { castPerson, CAST, CAST_PACK, CastId } from '../../../../src/onfoot/cast';
import { side } from '../../../../src/onfoot/people/geo';

const l = Number(process.argv[2] ?? 1) as 1 | 2;
type M = { geometry: { attributes: { position: { array: ArrayLike<number> } }; index: { array: ArrayLike<number> } } };
const rows: string[] = [];
for (const c of [...CAST, ...CAST_PACK.identities]) {
  const p = buildPerson({ ...castPerson(c.id as CastId), quality: 'phone', lod: l });
  let m: M | null = null;
  p.group.traverse((x) => { if (x.name === 'lod' + l) m = x as unknown as M; });
  const pos = (m as unknown as M).geometry.attributes.position.array, idx = (m as unknown as M).geometry.index.array, hf = p.rig.head, seam = p.rig.neckSeam;
  const z = { face: 0, head: 0, hands: 0, body: 0 };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, cc = idx[t + 2] * 3;
    const P: [number, number, number] = [(pos[a] + pos[b] + pos[cc]) / 3, (pos[a + 1] + pos[b + 1] + pos[cc + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[cc + 2]) / 3];
    const q = hf.toLocal(P);
    if (P[1] > seam - 0.014 && q[2] > -0.012 && q[1] > -0.128 && q[1] < 0.058) z.face++;
    else if (P[1] > seam - 0.014) z.head++;
    else if (p.rig.wrist.some((W) => side(P, W.p, W.n) > 0 && Math.hypot(P[0] - W.p[0], P[1] - W.p[1], P[2] - W.p[2]) < 0.25)) z.hands++;
    else z.body++;
  }
  rows.push(`${c.id} ${idx.length / 3}: face ${z.face}, head ${z.head}, hands ${z.hands}, body ${z.body}`);
  p.dispose();
}
console.log(rows.join('\n'));
