// The parked cars' stand-ins (lot57/lot.ts ParkedCars): triangles per kind, and every face's normal against the way
// out from the car's middle (a face turned inward would show its back). Bundle and run like lodcost.ts:
//   npx esbuild control/gfx/bar-people-pass1/scripts/standins.ts --bundle --platform=node --format=esm \
//     --define:import.meta.env={} --outfile=<scratch>/standins.mjs && node <scratch>/standins.mjs
import * as THREE from 'three';
import { ParkedCars } from '../../../../src/onfoot/lot57/lot';

const pc = new ParkedCars([{ x: 0, z: 0, face: 0, row: 0, mine: false, ada: false }], 'phone', 4);
for (const m of pc.group.children) {
  if (!m.name.endsWith('-far')) continue;
  const g = (m as THREE.Mesh).geometry, P = g.attributes.position.array as ArrayLike<number>, n = P.length / 9;
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  let inward = 0;
  for (let t = 0; t < n; t++) {
    const a = new THREE.Vector3(P[t * 9], P[t * 9 + 1], P[t * 9 + 2]), b = new THREE.Vector3(P[t * 9 + 3], P[t * 9 + 4], P[t * 9 + 5]), d = new THREE.Vector3(P[t * 9 + 6], P[t * 9 + 7], P[t * 9 + 8]);
    const nrm = b.clone().sub(a).cross(d.clone().sub(a)), mid = a.clone().add(b).add(d).multiplyScalar(1 / 3);
    // (a wheel's faces point out from the wheel's own middle: those are judged against the axle's line instead)
    const out = mid.clone().sub(c); if (mid.y < 0.75 && Math.abs(mid.x) > 0.6) out.set(Math.sign(mid.x), 0, 0).add(new THREE.Vector3(0, 0, 0));
    if (nrm.length() > 1e-9 && nrm.dot(out) < 0 && !(mid.y < 0.75 && Math.abs(mid.x) > 0.6)) inward++;
  }
  console.log(m.name, 'triangles', n, 'faces turned inward (body)', inward);
}
