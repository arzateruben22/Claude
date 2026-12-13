// A booth has an open end beside the aisle. Both the camera and the displayed body
// pivot in the aisle, sit over the end of the cushion, then slide along the bench.
export interface Booth {
  x: number; z: number;        // end of the cushion, level with the sitter
  near?: number;              // which seat has to stay clear to get to the inside
}
export const FOOTREST = 0.13;
const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const boothDuration = (b: Booth) => b.near === undefined ? 1.73 : 2.45;

export function boothPose(b: Booth, time: number, sx: number, sz: number, face: number, ax: number, az: number) {
  const step = ease(time / 0.48), sit = ease((time - 0.42) / 0.54);
  const slide = ease((time - 1.00) / (boothDuration(b) - 1.00));
  // Leave room for both shoes outside the end until the knees have bent.
  const edge = 0.18 * (1 - sit), end = 0.51 * (1 - ease((time - 0.64) / 0.41));
  const dx = b.x - sx, dz = b.z - sz, length = Math.hypot(dx, dz);
  const offset = 1 - slide + end / length;
  const x = sx + dx * offset + Math.sin(face) * edge;
  const z = sz + dz * offset + Math.cos(face) * edge;
  return { x: ax + (x - ax) * step, z: az + (z - az) * step, sit, step };
}
