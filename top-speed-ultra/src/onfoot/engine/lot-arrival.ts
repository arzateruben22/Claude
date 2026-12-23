// Local Free Drive only. The two walking scenes translate their worlds but
// keep east and south aligned with the district, even at the angled bar.
import * as THREE from 'three';
import { COURT_CARS, type LotArrival } from '../../game/anaheim/VenueLots';
import { box, type Collider } from './collide';

type Origin = readonly [number, number];
type Model = {kind: string; len: number; wid: number};
export type ParkedInstance = {id?: string; k: number; m: THREE.Matrix4; c: THREE.Color; x: number; z: number};

/** where you stand after Get out, in the car's frame (x left is -x, z back): 1.55 m out from the centre line, SPAWN_BACK
 *  behind the centre. (Repair round, 2026-12-21: 0.55 m back, the closing swing door's rear edge passed 0.07-0.2 m from
 *  a person standing there, at hip height; at 0.95 m every car's leaf, both kinds, stays clear: tests/getout-doors.mjs
 *  leafDistance) */
export const SPAWN_SIDE = 1.55, SPAWN_BACK = 0.95;
export function driverDoor(a: LotArrival, [ox, oz]: Origin) {
  const x = a.x - ox, z = a.z - oz, face = a.face;
  const c = Math.cos(face), s = Math.sin(face);
  const left = (back: number) => ({ x: x - SPAWN_SIDE * c + back * s, z: z + SPAWN_SIDE * s + back * c });
  // yourCar pulls in 15 cm on the walking map. Keep the actual car centre,
  // independent of the reserved bay used by automatic freeway arrivals.
  return { stall: {x, z: z + 0.15, face}, door: left(0.75), spawn: left(SPAWN_BACK) };
}

export function fillArrival(a: LotArrival, [ox, oz]: Origin, models: Model[], cars: ParkedInstance[], solids: Collider[]) {
  for (const car of COURT_CARS[a.site]) {
    const k = models.findIndex(model => model.kind === car.kind);
    const x = car.x - ox, z = car.z - oz;
    const m = new THREE.Matrix4().makeRotationY(car.face).setPosition(x, 0, z);
    cars.push({id: car.id, k, m, x, z, c: new THREE.Color(car.paint)});
    solids.push(box(x, z, models[k].wid + 0.1, models[k].len + 0.1, car.face, 'car', true, true));
  }
}

// Inspect the actual matrices, model selections and paint submitted to the
// instancers, independently of the court data used by the driving renderer.
export function placements([ox, oz]: Origin, models: Model[], cars: ParkedInstance[]) {
  return cars.map(({id, m, c, k}) => ({
    id, x: m.elements[12] + ox, z: m.elements[14] + oz, face: Math.atan2(m.elements[8], m.elements[0]),
    kind: models[k].kind, paint: c.getHex(),
  }));
}
