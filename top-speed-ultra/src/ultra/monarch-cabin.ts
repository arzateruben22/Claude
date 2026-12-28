// The OC Monarch's cabin as seen from outside, through the smoked glass and with the door open: midnight leather, brushed gold,
// tall ivory seats in upright channels with a headrest of their own, two rows of them; warm lines of light in the ceiling,
// the dash and the doors. The driver's own cockpit is preview/cockpit-monarch.ts (another file, another day's work); both
// stand where monarch-body.ts ROOM has them, this one RAISE higher.
import * as T from 'three';
import { mat, Kit, tubeGeo, type V3 } from '../preview/car-kit';
import { rimAt, THIN_RIM, WHEEL_AT, WHEEL_TILT } from '../preview/spec';
import { bodySide, cardIn, cell as c, facing, full, gridGeo, lin, moved, RAISE, rbox, ROOM, roomX, SIDES, two, v, type Shell } from './monarch-body';

const U = RAISE, FLOOR = ROOM.floor + U;
/** a seat: `at` the hip (car frame), its size, leaning back */
function seat(k: Kit, x: number, y: number, z: number, high: boolean, wide = .5) {
  const lean = .2, n = high ? 6 : 4, w = wide - .13, M = mat(x, y, z + .1, lean), put = (g: T.BufferGeometry, m: T.Matrix4) => g.applyMatrix4(m), ch = w / n;
  // the cushion: upright channels run front to back over a rolled edge, a bolster each side
  c(k, 'ivoryDeep', rbox(wide, .13, .52, .04), mat(x, y - .1, z - .15));
  for (let i = 0; i < n; i++) c(k, 'ivory', rbox(ch - .002, .085, .5, .028), mat(x - w / 2 + ch * (i + .5), y - .032, z - .17, -.05));
  for (const s of SIDES) c(k, 'ivory', rbox(.075, .15, .5, .034), mat(x + s * (wide / 2 - .035), y - .03, z - .16, -.05));
  // the back
  c(k, 'ivoryDeep', put(rbox(wide, .6, .1, .045), mat(0, .3, .055)), M);
  for (let i = 0; i < n; i++) c(k, 'ivory', put(rbox(ch - .002, .53, .085, .028), mat(-w / 2 + ch * (i + .5), .3, 0)), M);
  for (const s of SIDES) c(k, 'ivory', put(rbox(.075, .56, .14, .034), mat(s * (wide / 2 - .035), .29, -.012)), M);
  c(k, 'ivory', put(rbox(wide - .03, .07, .13, .032), mat(0, .605, .012)), M);
  // the headrest: a block of its own on two gold posts
  c(k, 'ivory', put(rbox(.29, .185, .11, .045), mat(0, .765, .022)), M); c(k, 'ivoryDeep', put(rbox(.18, .1, .012, .005, 1), mat(0, .765, -.034)), M);
  for (const s of SIDES) c(k, 'gold', put(rbox(.014, .07, .014, .003, 1), mat(s * .07, .655, .03)), M);
}
/** the wheel in its own frame: a round rim the hands already know, two spokes in quilted leather, a gold ring in the hub */
export function wheel(k: Kit, high: boolean, m: T.Matrix4) {
  const n = high ? 56 : 24, put = (g: T.BufferGeometry) => g.applyMatrix4(m);
  c(k, 'leatherSoft', put(tubeGeo(lin(n).map((t) => rimAt(t * Math.PI * 2)), () => THIN_RIM, high ? 12 : 6, { up: v(0, 0, 1) })));
  for (const s of SIDES) c(k, 'leatherSoft', rbox(.13, .04, .016, .007), mat(s * .105, 0, -.006).premultiply(m)), c(k, 'gold', rbox(.1, .004, .003, .001, 1), mat(s * .11, 0, .0035).premultiply(m));
  c(k, 'leather', new T.CylinderGeometry(.05, .058, .03, high ? 28 : 12).rotateX(Math.PI / 2), m.clone().multiply(mat(0, 0, -.006))); c(k, 'gold', new T.TorusGeometry(.043, .0035, high ? 8 : 4, high ? 36 : 14), m.clone().multiply(mat(0, 0, .0095)));
  c(k, 'leather', new T.CylinderGeometry(.03, .04, .22, high ? 16 : 8).rotateX(Math.PI / 2), m.clone().multiply(mat(0, 0, -.13)));
}
export const WHEEL = () => mat(WHEEL_AT.x, WHEEL_AT.y + U, WHEEL_AT.z, WHEEL_TILT);

export function buildCabin(k: Kit, high: boolean) {
  for (const s of SIDES) { seat(k, s * .38, .5 + U, .16, high); seat(k, s * .4, .53 + U, 1.08, high, .54); }
  // the tub: carpet, sills, side walls under the glass behind the front doors, the bulkheads, a shelf behind the rear seats
  c(k, 'carpet', rbox(1.7, .02, 3, .006, 1), mat(0, FLOOR - .01, .5));
  for (const s of SIDES) {
    c(k, 'leather', rbox(.09, .1, 1.5, .02, 1), mat(s * .88, FLOOR - .02, -.2)); c(k, 'gold', rbox(.045, .004, 1.1, .001, 1), mat(s * .9, FLOOR + .032, -.2));
    const wall = (z0: number, z1: number, n: number) => two(gridGeo(lin(n).map((t) => { const z = z0 + (z1 - z0) * t; return [FLOOR - .03, .8, 1.02, 1.165].map((y, i) => v(s * (roomX(z, 1.18) - [.03, .045, .04, .012][i]), y, z)); })));
    c(k, 'leather', wall(.5, 2.05, high ? 14 : 5)); c(k, 'leather', wall(-1.02, -.88, 2));
    k.add('warm', full(two(gridGeo(lin(6).map((t) => { const z = .56 + .8 * t; return [1.07, 1.078].map((y) => v(s * (roomX(z, 1.18) - .05), y, z)); }))), .25));
    c(k, 'ivoryDeep', rbox(.05, .05, .6, .02, 1), mat(s * .84, .95, 1.0));
    // the pillars' inner trim and the rail over the doors
    for (const [z0, z1, d] of [[-.98, -.6, .07], [.5, .47, .08], [1.38, 1.32, .08]] as const) c(k, 'leatherSoft', two(gridGeo(lin(6).map((t) => { const y = 1.17 + .66 * t, z = z0 + (z1 - z0) * t; return [-d / 2, d / 2].map((o) => v(s * (roomX(z + (z0 < -.9 ? .1 : 0), y) - .022), y, z + o + (z0 < -.9 ? .03 : 0))); }))));
  }
  c(k, 'leather', rbox(1.62, .03, .72, .01, 1), mat(0, 1.13, 1.78)); c(k, 'gold', rbox(1.5, .004, .008, .001, 1), mat(0, 1.147, 1.45)); c(k, 'leather', rbox(1.62, .6, .03, .01, 1), mat(0, .86, 1.43));
  // the ceiling, dark, with long warm lines in it (the picture's), and the roof's console
  c(k, 'leather', facing(gridGeo(lin(8).map((t) => { const z = -.54 + 2.5 * t; return [-1, -.5, 0, .5, 1].map((q) => v(q * .77, 1.87 - .02 * q * q - .02 * Math.max(0, z - 1), z)); })), v(0, -1, 0)));
  for (const s of SIDES) for (const [z, l] of [[.02, .5], [.95, .62]] as const) k.add('warm', full(rbox(.018, .006, l, .002, 1).translate(s * .44, 1.86, z)));
  k.add('warm', full(rbox(.62, .006, .016, .002, 1).translate(0, 1.86, -.24))); k.add('warm', full(rbox(.7, .006, .016, .002, 1).translate(0, 1.856, .55)));
  // the dash: a broad leather roll, a gold line, one long curved screen that glows behind its edge
  const D = ROOM.dash, X = D.halfW, zf = (x: number) => D.faceZ + .05 * (x / X) ** 2, nx = high ? 28 : 10;
  const prof: [number, number][] = [[.42, -.2], [.5, -.06], [.6, .01], [.7, .02], [.78, .006], [.84, -.012], [.868, -.06], [.87, -.2], [.855, -.5]];
  c(k, 'leather', facing(gridGeo(lin(nx).map((t) => { const x = (2 * t - 1) * X; return prof.map(([y, z]) => v(x, y + U, zf(x) + z)); })), v(0, 1, 1)));
  for (const s of SIDES) c(k, 'leather', two(gridGeo([prof.map(([y, z]) => v(s * X, y + U, zf(X) + z)), prof.map(([y]) => v(s * (X + .06), y + U, -.95))])));
  c(k, 'gold', tubeGeo(lin(nx).map((t) => { const x = (2 * t - 1) * X; return v(x, .735 + U, zf(x) + .02); }), () => .0035, high ? 6 : 4));
  const strip = (y0: number, y1: number, w: number, o: number) => gridGeo(lin(nx).map((t) => { const x = (2 * t - 1) * w; return [y0, y1].map((y) => v(x, y + U, zf(x) + o)); }));
  k.add('warm', full(facing(strip(.868, .872, .66, -.02), v(0, 0, 1)), .3)); c(k, 'screen', two(strip(.872, .985, .64, -.03)));
  // the console between the seats, and the bulkhead under the dash
  c(k, 'leather', rbox(.22, .26, 1.1, .04), mat(0, FLOOR + .12, .06)); c(k, 'gold', rbox(.17, .005, .5, .002, 1), mat(0, FLOOR + .252, -.12)); c(k, 'ivory', rbox(.2, .05, .36, .02), mat(0, FLOOR + .27, .3));
  c(k, 'leather', two(gridGeo([[-.84, .42], [-.99, .62], [-1.0, .8]].map(([z, y]) => [-.86, 0, .86].map((x) => v(x, y + U - .12, z)))))); c(k, 'leather', two(gridGeo([[-.8, FLOOR], [-.86, FLOOR + .05], [-.97, FLOOR + .16]].map(([z, y]) => [-.86, 0, .86].map((x) => v(x, y, z))))));
  for (const [x, w] of [[-.45, .05], [-.33, .045]]) c(k, 'gold', rbox(w, .1, .012, .004, 1), mat(x, FLOOR + .11, -.86, -.5));
}
/** the inside of a front door: its card follows the panel; quilted leather, a gold pull, an armrest, the line of light */
export function doorCard(s: -1 | 1, sh: Shell, high: boolean) {
  const k = sh.leaf[s], p = sh.panel[s]; if (!p) return;
  c(k, 'leather', facing(moved(p, (q: V3) => v(-s * cardIn(q.y), 0, 0))!, v(-s, 0, 0)));
  const n = high ? 20 : 7, x = (z: number, y: number, o = 0) => s * (bodySide(z, y) - cardIn(y) - .004 - o), run = (y: number, o: number, a = -.84, b = .44) => lin(n).map((t) => { const z = a + (b - a) * t; return v(x(z, y, o), y, z); });
  k.add('warm', full(two(gridGeo(run(1.045, .001).map((q) => [q.clone().add(v(0, -.004, 0)), q.clone().add(v(0, .004, 0))]))), .2));
  c(k, 'ivoryDeep', tubeGeo(run(.86, .018, -.6), () => .024, high ? 10 : 6, { rb: () => .036, up: v(0, 1, 0) })); c(k, 'gold', tubeGeo(run(.96, .012, -.5, -.24), () => .006, high ? 8 : 4)); c(k, 'gold', tubeGeo(run(.9, .02, -.6), () => .0025, 4));
  if (high) for (let i = 0; i < 6; i++) c(k, 'leatherSoft', tubeGeo(run(.58 + i * .038, .003, -.62, .4), () => .013, 6, { rb: () => .017, up: v(0, 1, 0) }));
}
