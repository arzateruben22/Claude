// Your car's driver's door on the walking pages (2026-12-21, the owner: "make sure the animations when getting out the
// car and parking is super smooth and butterfly doors work accordingly"; preview/car-doors.ts builds it).
//   - Get out and Drive on: the door follows the crossing's timeline (CabinStep.door), the same numbers the drive scene
//     used on its side of the swap, so the two scenes show the same door at the hand-over.
//   - A butterfly door also holds open while you are beside the car (within HOLD_M of its door), shuts as you walk
//     away and opens again as you walk back (the Rovente's brief: "walking up to your Scarlatta's driver door opens
//     it, Drive closes it as you get in"), eased like a gas strut (0.9 s up, 0.7 s down). An ordinary door shuts
//     behind you and opens only at Drive on.
//   - The bay: the leaf never opens into another parked car or a post (bayLimit against the page's colliders, the
//     page's own car left out), and the drive scene takes the same limit through the crossing.
import * as THREE from 'three';
import type { CabinStep } from '../../game/CabinStep';
import { bayLimit, type CarDoor } from '../../preview/car-doors';
import { distTo, type Collider, type ColliderSet, type Hit } from '../lot57/collide';

export const HOLD_M = 2.4;
const smooth = (x: number) => x * x * (3 - 2 * x);

export function walkDoor(door: CarDoor | null, car: THREE.Object3D, o: {
  crossing?: CabinStep; sound?: ((open: boolean) => void) | null; reduced: boolean;
  set?: ColliderSet; own?: Collider;
}) {
  let hold = 0, shown = -1, holdT = 0, primed = false;   // (shown -1: the first frame takes the door as it is, no latch)
  // the bay's limit, once the page's parked cars are in (while it warms behind the parked drive, before Get out): the
  // leaf's outline at each opening against every collider near it but your own car's
  const prime = () => {
    if (primed || !door || !o.set) return;
    primed = true;
    car.updateMatrixWorld(true);
    const m = car.matrixWorld, p = new THREE.Vector3(), h: Hit = { d: 0, nx: 0, nz: 0 }, near: Collider[] = [];
    door.limit = bayLimit(door, (x, z) => {
      p.set(x, 0, z).applyMatrix4(m);
      o.set!.query(p.x - 0.5, p.z - 0.5, p.x + 0.5, p.z + 0.5, near);
      return near.some((c) => c !== o.own && c.on && c.tag !== 'gate' && distTo(c, p.x, p.z, h).d < 0.1);
    });
    if (o.crossing) o.crossing.doorLimit = door.limit;
  };
  let posed: number | null = null;
  return {
    prime,
    /** test hook (proof shots): hold the door at an opening; null lets it go */
    pose(a: number | null) { posed = a; },
    get limit() { return door?.limit ?? 1; },
    /** this frame: the player at (px, pz), the door point at (dx, dz) */
    update(dt: number, px: number, pz: number, dx: number, dz: number) {
      if (!door) return;
      prime();
      const c = o.crossing;
      const line = c && c.active ? c.door : 0;
      if (door.kind === 'butterfly') {
        const want = Math.hypot(px - dx, pz - dz) < HOLD_M ? 1 : 0;
        // during the crossing the hold follows the timeline's door, so it is already open when the crossing ends
        if (c?.active) holdT = Math.max(holdT, line >= 1 ? 1 : 0);
        const rate = (want > holdT ? 1 / 0.9 : 1 / 0.7) * (o.reduced ? 2 : 1);
        holdT = want > holdT ? Math.min(want, holdT + rate * dt) : Math.max(want, holdT - rate * dt);
        hold = smooth(holdT);
      }
      const a = posed ?? Math.max(line, hold);
      if (shown === 0 && a > 0) o.sound?.(true);
      else if (shown > 0 && a === 0) o.sound?.(false);
      shown = a;
      door.set(a);
    },
    state() { return door ? { ...door.state(), hold: +hold.toFixed(3) } : null; },
  };
}
