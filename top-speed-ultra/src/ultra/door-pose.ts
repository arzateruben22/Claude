import type { Object3D } from 'three';
// The butterfly door's motion: up and forward round a hinge at the A-pillar, tilted out. The showroom study's numbers
// (vespera.ts, the garage's "Butterfly doors" view), shared with the driver's door that opens at Get out
// (preview/car-doors.ts), so the two can never disagree. up: 0 shut .. 1 open; left: the driver's (-x) side.
export const BUTTERFLY = { up: 1.165, out: 0.324, tilt: 0.211 };
// The swing out and the tilt lead the rise (a cubic ease-out of the same 0..1), so the leaf's lower edge clears the sill
// and the body side before it lifts, as a real butterfly door's does; fully open is unchanged.
export function butterflyPose(o: Object3D, up: number, left: boolean) {
  const u = Math.min(1, Math.max(0, up)), lead = 1 - (1 - u) ** 3;
  o.rotation.set(-up * BUTTERFLY.up, (left ? -1 : 1) * lead * BUTTERFLY.out, (left ? 1 : -1) * lead * BUTTERFLY.tilt);
}
