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
import { DOOR_TIMES, type CabinStep } from '../../game/CabinStep';
import { bayLimit, leafDistance, type CarDoor } from '../../preview/car-doors';
import { distTo, type Collider, type ColliderSet, type Hit } from '../lot57/collide';

export const HOLD_M = 2.4;
const smooth = (x: number) => x * x * (3 - 2 * x);

/** third person beside your own car: the camera looks over its roof (ROOF m, eased down past the car's edge), never
 *  through the cabin */
const ROOF = 1.42, roofHit: Hit = { d: 0, nx: 0, nz: 0 };
export function overRoof(cam: THREE.Camera, own: Collider) {
  distTo(own, cam.position.x, cam.position.z, roofHit);
  cam.position.y = Math.max(cam.position.y, ROOF - 1.3 * Math.max(0, roofHit.d));
}
/** and the step's camera starts (Drive on: ends) at your own eyes, so your character is drawn only once it is this far
 *  from them: the lens never passes through your shoulders */
export const BODY_M = 1;
export const insideBody = (cam: THREE.Camera, x: number, z: number) => Math.hypot(cam.position.x - x, cam.position.z - z) < BODY_M;

export function walkDoor(door: CarDoor | null, car: THREE.Object3D, o: {
  crossing?: CabinStep; sound?: ((open: boolean) => void) | null; reduced: boolean;
  set?: ColliderSet; own?: Collider;
}) {
  let ticked = 0, hold = 0, shown = -1, holdT = 0, primed = false, seeded = false;   // (shown -1: the first frame takes the door as it is, no latch)
  const h: Hit = { d: 0, nx: 0, nz: 0 }, near: Collider[] = [], wp = new THREE.Vector3();
  /** whether a point of the leaf (car frame) is in another collider than your own car (a neighbour, a post) */
  const blocked = (x: number, z: number) => {
    wp.set(x, 0, z).applyMatrix4(car.matrixWorld);
    o.set!.query(wp.x - 0.5, wp.z - 0.5, wp.x + 0.5, wp.z + 0.5, near);
    return near.some((c) => c !== o.own && c.on && c.tag !== 'gate' && distTo(c, wp.x, wp.z, h).d < 0.1);
  };
  // the bay's limit, once the page's parked cars are in (while it warms behind the parked drive, before Get out): the
  // leaf's outline and its mirror at each opening against every collider near it but your own car's
  const prime = (again = false) => {
    if ((primed && !again) || !door || !o.set) return;
    // (the first time, while the page warms: the door a hair open, so its skin, card, glass and opening are drawn by the
    // warm-up's compile and shadow passes and their programs are not linked inside the first walking frame; the
    // first update() sets the door as the crossing has it)
    if (!primed && door.amount === 0) door.set(1e-3);
    primed = true;
    car.updateMatrixWorld(true);
    door.limit = bayLimit(door, blocked);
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
      ticked += dt;
      prime();
      const c = o.crossing;
      // the crossing's door clock (it keeps running after the step: the door may still be shutting behind you)
      if (c) c.tickDoor(dt);
      // Drive on: the crossing's door starts from the door as it stands (a butterfly held open beside the car)
      if (c?.returning && !seeded) { seeded = true; c.seedDoor(Math.max(0, shown)); }
      const line = c ? c.door : 0;
      if (door.kind === 'butterfly') {
        const want = Math.hypot(px - dx, pz - dz) < HOLD_M ? 1 : 0;
        // during the crossing the hold follows the timeline's door, so it is already open when the crossing ends
        if (c?.active) holdT = Math.max(holdT, line >= 1 ? 1 : 0);
        // (the crossing's own times, CabinStep DOOR_TIMES: one door, one speed; reduced motion keeps it, a door is no
        // vestibular motion)
        const rate = want > holdT ? 1 / DOOR_TIMES.butterfly.open : 1 / DOOR_TIMES.butterfly.close;
        holdT = want > holdT ? Math.min(want, holdT + rate * dt) : Math.max(want, holdT - rate * dt);
        hold = smooth(holdT);
      }
      const a = posed ?? Math.max(line, hold);
      if (shown === 0 && a > 0) o.sound?.(true);
      else if (shown > 0 && a === 0) o.sound?.(false);
      shown = a;
      door.set(a);
      if (c) { door.lighten(c.sky); (car.userData.stepSky as ((k: number) => void) | undefined)?.(c.sky); }   // (the patch under the car as the drive scene had it at the swap)
    },
    /** (clock: the seconds the door's own ticks have been given, so a test times the door by the page's clock) */
    state() { return door ? { ...door.state(), hold: +hold.toFixed(3), clock: +ticked.toFixed(4) } : null; },
    /** test hook: the leaf's least distance over its travel to a person standing at (x, z) in the page's frame */
    clearOf(x: number, z: number) {
      if (!door) return null;
      car.updateMatrixWorld(true);
      const p = new THREE.Vector3(x, 0, z).applyMatrix4(car.matrixWorld.clone().invert());
      return leafDistance(door, p.x, p.z);
    },
    /** test hook: a neighbour parked close on the driver's side: the bay's limit again, and whether any point of the
     *  leaf or its mirror enters a collider over the limited travel */
    neighbour() {
      if (!door || !o.set) return null;
      prime(true);
      let inside = 0;
      for (let i = 1; i <= 10; i++) for (const p of [...door.pointsAt(door.limit * i / 10), ...door.mirrorAt(door.limit * i / 10)]) if (blocked(p.x, p.z)) inside++;
      return { limit: door.limit, inside };
    },
  };
}
