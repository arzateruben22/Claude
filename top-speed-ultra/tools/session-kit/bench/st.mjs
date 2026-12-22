import { load } from './lib.mjs';
const M = await load(`export { buildStreets } from './src/onfoot/lot57/data'; export { Kit } from './src/onfoot/lot57/geom'; import * as THREE from 'three'; export {THREE};`, 'st');
const mats = new Proxy({}, { get: (_, k) => new M.THREE.MeshStandardMaterial() });
const kit = new M.Kit(); const s = M.buildStreets(kit, mats);
for (const c of s.colliders) if (c.maxx > -62 && c.minx < 20 && c.maxz > -96 && c.minz < -58) console.log(c.tag, c.k, c.minx.toFixed(1), c.maxx.toFixed(1), c.minz.toFixed(1), c.maxz.toFixed(1));
for (const [n, l] of [['side', s.sidewalks], ['cross', s.crosswalks]]) for (const w of l) if (w.some(([x, z]) => x > -62 && x < 20 && z < -45 && z > -100)) console.log(n, w.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '));
for (const e of kit.entries) if (/schef|backdrop/.test(e.name)) console.log(e.name, e.batch.vertices / 3);
