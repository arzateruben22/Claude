// (people pass 3) A shoe's side profile: the LOD 0 shoe mesh's top (cm above the ground) along the left foot, every 2 cm
// from the heel to the toe. Bundle and run as castcost.ts: node <scratch>/shoeprof.mjs [id]
import { buildPerson } from '../../../../src/onfoot/people';
import { castPerson, CastId } from '../../../../src/onfoot/cast';

if (typeof (globalThis as { document?: unknown }).document === 'undefined') {
  const any: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => any }) };
}
const id = (process.argv[2] ?? 'chad') as CastId;
const p = buildPerson({ ...castPerson(id), quality: 'high', lod: 0 });
type M = { name: string; geometry: { attributes: { position: { array: ArrayLike<number> } } } };
let m: M | null = null;
p.group.traverse((x) => { if (/^cloth-(oxfords|sneakers|stilettos|lowHeels|sandals|deckShoes|chunkySneakers|loafers|boots|workBoots|heels|flats)$/.test(x.name)) m = x as unknown as M; });
const pos = (m as unknown as M).geometry.attributes.position.array, an = p.rig.limb.ankle, ground = -p.rig.heel;
let z0 = 1e9, z1 = -1e9;
for (let v = 0; v < pos.length; v += 3) if (pos[v] > 0) { z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]); }
const top: number[] = [];
for (let z = Math.ceil(z0 * 50) / 50; z <= z1; z += 0.02) {
  let t = -1e9;
  for (let v = 0; v < pos.length; v += 3) if (pos[v] > 0 && Math.abs(pos[v + 2] - z) < 0.006 && pos[v + 1] < an[1] + 0.02) t = Math.max(t, pos[v + 1]);
  top.push(+((t - ground) * 100).toFixed(1));
}
console.log(JSON.stringify({ id, shoe: (m as unknown as M).name, ankleZcm: +(an[2] * 100).toFixed(1), fromCm: +(z0 * 100).toFixed(1), toCm: +(z1 * 100).toFixed(1), topCm: top }));
