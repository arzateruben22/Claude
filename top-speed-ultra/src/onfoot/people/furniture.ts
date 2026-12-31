// The plate belongs to the stool. Its rear edge crosses the centre post.
import type { Batch } from '../lot57/geom';

export const STOOL_TREAD = 0.465;
export function stoolTread(b: Batch, x: number, floor: number, z: number, face: number, colour: number) {
  b.box(x + 0.13 * Math.sin(face), floor + STOOL_TREAD - 0.0125, z + 0.13 * Math.cos(face),
    0.40, 0.025, 0.30, colour, face);
}

const smooth = (v: number) => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
export const MOUNT_SECONDS = 1.9;
export const isStool = (kind: string | undefined) => kind === 'stool' || kind === 'hightop';

// A stool is above hip height for the short rigs. Step beside it first, rise
// on the foot plate and only then shift across the seat. Reverse on exit.
export function mountPose(t: number, x: number, z: number, yaw: number, ax: number, az: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = ax - x, dz = az - z;
  const side = dx * c - dz * s < -0.02 ? -1 : 1;
  // Carry the hips towards the plate while the leading foot lifts.
  // Waiting until after the lift leaves both feet beside the plate.
  // Camera and skeleton use this same path and the same total time.
  const across = smooth((t - 0.30) / 0.51);
  const step = smooth((t - 0.16) / 0.36), lift = smooth((t - 0.40) / 0.36);
  const offset = (side * 0.39 - (dx * c - dz * s) * (1 - step)) * smooth(t / 0.26) * (1 - across);
  return { x: x + dx * (1 - step) + c * offset, z: z + dz * (1 - step) - s * offset, step, sit: lift, side };
}

// Lot 57's backless tables are approached from behind. Both the actor and
// the view rise over the bench, then settle when the trailing shoe is clear.
export const BENCH_TREAD = 0.18;
export const BENCH_SECONDS = 1.95;
export function benchTread(b: Batch, x: number, z: number, face: number, width: number) {
  const wood = 0x805535;
  b.box(x + 0.26 * Math.sin(face), BENCH_TREAD / 2, z + 0.26 * Math.cos(face),
    width, BENCH_TREAD, 0.34, wood, face, (_nx, _nz, ny) => ny < 0 ? null : wood);
}

export function benchPose(t: number) {
  const step = smooth((t - 0.10) / 0.54), turn = smooth(t / 0.2);
  const sit = smooth((t - 0.57) / 0.36);
  const rise = 0.265 * smooth((t - 0.22) / 0.23) * (1 - smooth((t - 0.55) / 0.32));
  return { step, turn, sit, rise };
}
