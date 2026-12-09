// The garage cars' built geometry as numbers, no rendering: for each car and quality, its meshes (one draw call each
// when in view, shadows aside), triangles, the bounds of everything it builds, and a hash of every mesh's name, vertex
// positions and indices (FNV-1a over the float bits), so a change to one car can be shown to leave another exactly as it
// was. ?cars=id,id (default all) &q=phone,high (default both) &part=cockpit (the interior the game builds from the seat,
// buildCockpit with body: false, its steering wheel included, in place of the car outside). Prints one console.warn line
// per car and quality.
//   node tools/preview-shoot.mjs src/preview/test-car-geo.ts out.png --size=320x200 --query="cars=oc-hyper"
import * as THREE from 'three';
import { buildCar } from './car';
import { buildCockpit } from './cockpit';
import { CAR_IDS, CarId } from './car-shape';

const q = new URLSearchParams(location.search);
const cars = (q.get('cars') ?? CAR_IDS.join(',')).split(',') as CarId[];
const quals = (q.get('q') ?? 'phone,high').split(',') as ('phone' | 'high')[];
const part = q.get('part') === 'cockpit' ? 'cockpit' : 'car';
const rows: Record<string, unknown>[] = [];
try {
  for (const car of cars) for (const quality of quals) {
    const g = part === 'cockpit' ? buildCockpit({ car, quality, body: false }).group : buildCar({ car, quality });
    g.updateMatrixWorld(true);
    let meshes = 0, tris = 0, h = 0x811c9dc5;
    const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
    const mix = (v: number) => { h ^= v & 0xff; h = Math.imul(h, 0x01000193); h ^= (v >>> 8) & 0xff; h = Math.imul(h, 0x01000193); h ^= (v >>> 16) & 0xff; h = Math.imul(h, 0x01000193); h ^= v >>> 24; h = Math.imul(h, 0x01000193); };
    const box = new THREE.Box3(), byKey: Record<string, number> = {};
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      const geo = m.geometry, p = geo.attributes.position, ix = geo.index;
      const t = ix ? ix.count / 3 : p.count / 3;
      tris += t; byKey[m.name] = (byKey[m.name] ?? 0) + t;
      for (const c of m.name) mix(c.charCodeAt(0));
      for (let i = 0; i < p.count * p.itemSize; i++) { f32[0] = (p.array as Float32Array)[i]; mix(u32[0]); }
      if (ix) for (let i = 0; i < ix.count; i++) mix(ix.getX(i));
      if (m.name !== 'contact-shadow') { geo.computeBoundingBox(); box.union(geo.boundingBox!.clone().applyMatrix4(m.matrixWorld)); }
    });
    const r = (v: number) => Math.round(v * 1e4) / 1e4;
    const row = { car, part, quality, meshes, tris, hash: (h >>> 0).toString(16).padStart(8, '0'), min: box.min.toArray().map(r), max: box.max.toArray().map(r), byKey };
    rows.push(row);
    console.warn('[geo] ' + JSON.stringify(row));
  }
  (window as unknown as { __geo: unknown }).__geo = rows;
  window.__previewReady = true;
} catch (e) { window.__previewError = String(e); }
