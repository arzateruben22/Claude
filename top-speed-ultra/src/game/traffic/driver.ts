// Who drives a patrol car, where its windows are painted shut (Retro, Low, Medium: one opaque sheet of glass): a head with a
// cap, shoulders and hands on the wheel, cut flat and laid a finger's width over the glass it is seen through: the windscreen,
// the rear window, both front doors. 60 triangles, one geometry for every car of its kind, plain colours in the trim's own
// material. The detailed cars of High and Ultra have a solid one behind clear glass instead (hero.ts, hCabin).
// Our own: no department, no badge, no lettering. Frame as the traffic's: -z forward, the driver at x -0.37.
import type * as THREE from 'three';
import { BLACK, BLUE, Build, RED } from '../pursuit/show/groundModels';

type RGB = readonly [number, number, number];
const SKIN: RGB = [0.5, 0.29, 0.19], CAP: RGB = [0.035, 0.055, 0.13], PEAK: RGB = [0.01, 0.011, 0.014], SHIRT: RGB = [0.065, 0.085, 0.15], HAIR: RGB = [0.05, 0.03, 0.02], WHEEL: RGB = [0.012, 0.013, 0.015], SEAT: RGB = [0.03, 0.032, 0.036];
/** the glass of each body as it is built (trafficParts): z of the windscreen and of the rear window, x of the front door's, by height
 * over the waistline; `head`: where along the car the driver's head is; its doors: x, and z and y from and to */
const GLASS = {
  patrol: { belt: 0.92, front: (y: number) => -0.8 + 1.09 * y, rear: (y: number) => 1.39 - 1.25 * y, side: (y: number) => 0.83 - 0.35 * y, head: -0.12, wide: 0.82, door: [-0.84, 0.86, 0.36, 0.88] },
  suv: { belt: 1.08, front: (y: number) => -0.9 + 0.85 * y, rear: (y: number) => 2.09 - 0.37 * y, side: (y: number) => 0.86 - 0.32 * y, head: -0.16, wide: 0.84, door: [-0.86, 0.72, 0.46, 1.03] },
} as const;

export function driverGeometry(kind: keyof typeof GLASS): THREE.BufferGeometry {
  const G = GLASS[kind], b = new Build(), X = -0.37, UP = 0.02;
  // a slab with straight sides: from half width w0 at y0 to w1 at y1 about `m`, `k` steps proud of the glass
  const front = (m: number, w0: number, y0: number, w1: number, y1: number, k: number, col: RGB) => { const p = (x: number, y: number) => [X + m + x, G.belt + y, G.front(y) - UP - k * 0.006]; b.quad(p(-w0, y0), p(-w1, y1), p(w1, y1), p(w0, y0), col); };
  const rear = (m: number, w0: number, y0: number, w1: number, y1: number, k: number, col: RGB) => { const p = (x: number, y: number) => [X + m + x, G.belt + y, G.rear(y) + UP + k * 0.006]; b.quad(p(w0, y0), p(w1, y1), p(-w1, y1), p(-w0, y0), col); };
  // seen from the front: shoulders, neck and face, dark glasses, the peak, the cap, both hands on the rim of the wheel
  front(0, 0.235, 0.045, 0.165, 0.15, 0, SHIRT); front(0, 0.045, 0.14, 0.084, 0.2, 1, SKIN); front(0, 0.084, 0.2, 0.084, 0.3, 1, SKIN); front(0, 0.074, 0.232, 0.076, 0.262, 2, PEAK);
  front(0, 0.1, 0.284, 0.104, 0.312, 2, PEAK); front(0, 0.104, 0.31, 0.12, 0.35, 2, CAP); front(0, 0.12, 0.35, 0.085, 0.395, 2, CAP);
  front(0, 0.17, 0.05, 0.13, 0.092, 2, WHEEL); for (const s of [-1, 1]) front(s * 0.145, 0.036, 0.05, 0.03, 0.112, 3, SKIN);
  // from behind: the seat, the shoulders on either side of it, the neck under the cap
  rear(0, 0.225, 0.07, 0.16, 0.15, 0, SHIRT); rear(0, 0.12, 0.07, 0.11, 0.165, 1, SEAT); rear(0, 0.05, 0.16, 0.08, 0.2, 1, SKIN); rear(0, 0.08, 0.2, 0.084, 0.295, 1, HAIR); rear(0, 0.1, 0.29, 0.12, 0.345, 2, CAP); rear(0, 0.12, 0.345, 0.085, 0.395, 2, CAP);
  // from either side: chest, face and hair, the cap with its peak forward, an arm out to the wheel
  for (const s of [-1, 1]) {
    const q = (z0: number, y0: number, z1: number, y1: number, z2: number, y2: number, z3: number, y3: number, k: number, col: RGB) => {      // (its corners as seen from the car's left: the foot forward, the foot back, the top back, the top forward)
      const p = (z: number, y: number) => [s * (G.side(y) + UP + k * 0.006), G.belt + y, G.head + z], A = p(z0, y0), B = p(z1, y1), C = p(z2, y2), D = p(z3, y3); if (s < 0) b.quad(A, B, C, D, col); else b.quad(D, C, B, A, col);
    };
    q(-0.1, 0.05, 0.17, 0.05, 0.12, 0.155, -0.06, 0.155, 0, SHIRT); q(-0.08, 0.15, 0.03, 0.15, 0.03, 0.3, -0.09, 0.3, 1, SKIN); q(0.02, 0.17, 0.085, 0.19, 0.09, 0.3, 0.02, 0.3, 1, HAIR);
    q(-0.19, 0.278, -0.08, 0.284, -0.08, 0.312, -0.18, 0.294, 2, PEAK); q(-0.1, 0.29, 0.1, 0.29, 0.09, 0.365, -0.08, 0.385, 2, CAP);
    q(-0.33, 0.06, -0.02, 0.07, -0.02, 0.135, -0.33, 0.105, 2, SHIRT); q(-0.385, 0.055, -0.32, 0.055, -0.32, 0.12, -0.385, 0.12, 3, SKIN);
  }
  // and on the white doors (convoy.ts, shape()) what the detailed cars have there: a blue band over a red one, and the white cut off
  // slantwise at its front
  const [z0, z1, y0, y1] = G.door, x = G.wide + 0.022;
  for (const s of [-1, 1]) {
    const band = (lo: number, hi: number, col: RGB) => { const A = [s * x, lo, z1], B = [s * x, lo, z0], C = [s * x, hi, z0], D = [s * x, hi, z1]; if (s > 0) b.quad(A, B, C, D, col); else b.quad(D, C, B, A, col); };
    band(y1 - 0.075, y1 - 0.035, BLUE); band(y1 - 0.125, y1 - 0.085, RED);
    const P = [s * x, y0 - 0.005, z0 - 0.005], Q = [s * x, y0 - 0.005, z0 + 0.34], R = [s * x, y1 - 0.15, z0 - 0.005]; if (s > 0) b.tri(Q, P, R, BLACK); else b.tri(R, P, Q, BLACK);
  }
  return b.done();
}
