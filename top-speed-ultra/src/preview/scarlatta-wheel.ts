// The Rossini Scarlatta's steering wheel, built to the owner's wheel reference (owner-refs/images/car2/wheel/
// wheel-ref-1.webp; owner, 2026-11-30: "Make this the steering wheel for the car too", then "make it look exactly like
// the reference image"). Its own geometry, for this car only: cockpit.ts builds it in place of the shared wheel when
// the car is the Scarlatta, so every other car's wheel is untouched. Our own shapes, laid out to the picture's
// measurements (taken off it at 0.325 mm a pixel, the wheel 0.40 m across, the hub's middle the origin); the emblem is
// the code's blade emblem in bronze (the picture's orbit emblem is not used).
//   addScarlattaWheel(wk, o)     the wheel into a Kit, in the wheel's frame (x right, y up, z toward the driver):
//     the rim      a six-sided loop (RIM): a slim flat carbon bar across the top with a red lit line inset at 12
//                  o'clock; crimson leather from its ends: a thick shoulder each side (the thumb rest), the grip
//                  narrowing to the loop's widest point a little under the hub, a slim lower side, a thick lower
//                  corner and a flat bottom; stitched seams along the leather's front edges
//     the castings one polished bronze casting a side: a slim frame round the touch pad (the pad sits inside it), its
//                  outer corner run out to a point in the grip at the loop's widest; a wedge from the hub's upper
//                  corner along the pad's top (the upper arm), a bar under the pad (the lower arm); a broad lower
//                  spoke from the hub's flank, tapering to the flat bottom's middle, with a fin along the bottom
//                  leather; a fine line down the lower side between the leather and its carbon insert. Every limb is
//                  crowned, so the polish shades across it
//     the pads     a wide, low gloss-black touch pad in each frame, four thin white line icons toward its hub end
//     the hub      a six-sided shield (a flat top, cut corners, sides leaning in to a flat foot) in dark leather,
//                  pillowed, in a slim bronze bezel, the blade emblem in bronze at its middle
//     the V        under the hub a crimson panel, then a carbon strip between the two lower spokes with a red lit
//                  line down it; a carbon insert in each lower window's outer corner
//   addScarlattaPaddles(kit, m)  the two paddles (fixed to the column, not the wheel): bronze blades standing on the
//                  upper arms, leaning in at the top, minus on the left one and plus on the right one
//   scarlattaWheelMats(q)        the materials for those keys
// NOT fitted yet: the driver's hands (hands.ts) hold the shared rim's section and path. Before this car drives in the
// game the hands need this rim's grips (RIM.at, RIM.dims).
import * as THREE from 'three';
import { Kit, V3, v3, gridGeo, roundPoly, curve, sstep } from './car-kit';
import { canvas, canvasTex, once } from './car-tex';
import * as M from './car-mats';
import { facetEmblem } from './wheel-sport';
import { polishedBronze, bladeBronze, satinBronze, cabinGlow } from './scarlatta-cabin';
import { GRIP, rimAt } from './spec';

type Quality = 'phone' | 'high';
type P2 = [number, number];

// ------------------------------------------------------------------------------------------------ helpers
// a smooth closed outline through pts (centripetal Catmull-Rom), n points
function smooth(pts: P2[], n: number): THREE.Vector2[] {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  return c.getSpacedPoints(n).slice(0, n).map((p) => new THREE.Vector2(p.x, p.y));
}
// an open smooth line through pts, n + 1 points
function line(pts: P2[], n: number, sd = 1): THREE.Vector2[] {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(sd * x, y, 0)), false, 'centripetal');
  return c.getSpacedPoints(n).map((p) => new THREE.Vector2(p.x, p.y));
}
const mirror = (pts: P2[], sd: number): P2[] => (sd > 0 ? pts : pts.map(([x, y]) => [-x, y] as P2).reverse());
const se = (v: number, n: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
// a chamfered plate from an outline with holes: d deep, every edge cut back bv (the face is the outline less bv, the
// walls stand on the outline), its face at z
function plate(outline: THREE.Vector2[], holes: THREE.Vector2[][], d: number, bv: number, z: number, segs: number) {
  const s = new THREE.Shape(outline);
  for (const h of holes) s.holes.push(new THREE.Path(h));
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: segs, curveSegments: 1 });
  g.translate(0, 0, z - d - bv);
  return g;
}
// a strip of stitching along pts (its dashes 32 mm a repeat, as the shared rim's), w wide across `across`, lifted
// off the surface along `lift`
function stitches(pts: V3[], across: V3[], lift: V3[], w: number, closed = false) {
  const rows: V3[][] = pts.map((p, i) => { const c = p.clone().addScaledVector(lift[i], 0.0006); return [c.clone().addScaledVector(across[i], -w / 2), c.clone().addScaledVector(across[i], w / 2)]; });
  if (closed) rows.push(rows[0].map((p) => p.clone()));
  const g = gridGeo(rows), uv = g.attributes.uv as THREE.BufferAttribute;
  let len = 0;
  for (let i = 0; i < rows.length; i++) { if (i) len += rows[i][0].distanceTo(rows[i - 1][0]); uv.setXY(i * 2, len / 0.032, 0); uv.setXY(i * 2 + 1, len / 0.032, 1); }
  return g;
}
// a closed outline moved out by d along its own normals (out is away from its middle)
function grow(pts: THREE.Vector2[], d: number) {
  const N = pts.length, c = pts.reduce((s, p) => s.add(p), new THREE.Vector2()).multiplyScalar(1 / N);
  return pts.map((p, i) => {
    const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize(), n = new THREE.Vector2(t.y, -t.x);
    if (n.dot(new THREE.Vector2(p.x - c.x, p.y - c.y)) < 0) n.negate();
    return new THREE.Vector2(p.x + n.x * d, p.y + n.y * d);
  });
}

// ------------------------------------------------------------------------------------------------ the rim
// the centreline's right half, from 12 o'clock down to 6 (x, y in metres; the middle of the picture's outer and inner
// edges): the carbon bar, the shoulder running down and out, the grip, the loop's widest point at y -0.046, the slim
// lower side running back in, the lower corner, the flat bottom
const RIM_KEYS: P2[] = [[0, 0.1365], [0.045, 0.1365], [0.085, 0.134], [0.103, 0.112], [0.118, 0.082], [0.143, 0.064], [0.1604, 0.05], [0.1675, 0.029], [0.182, -0.024], [0.195, -0.046], [0.181, -0.083], [0.1555, -0.1265], [0.141, -0.146], [0.118, -0.1535], [0.09, -0.1535], [0.045, -0.156], [0, -0.158]];
// the section along it (u: the share of the half loop from 12 o'clock): half-width a across the wheel's plane, b toward
// the driver, squareness n (2 an ellipse, higher boxier)
// (2026-12-01, the owner from the seat: "fix the hand to not get mixed into the car". From the shoulder's lower end to the
// loop's widest point the section is the hands' hold: measured in the game, the skin of the shared hands comes within 15 mm
// of the centreline across the wheel's plane and within 21 to 24 mm toward and away from the driver, and the grip as first
// built, 18 x 28 mm and boxy, stood up to 7.9 mm inside the fingers. Here it is 14.2 x 21.5 mm and round, the shoulder ends
// higher, and the section thins under the heel of the hand; scarlattaRimDepth and the suite's check hold it there.)
const DIM_A = curve([[0, 0.0095], [0.13, 0.0095], [0.17, 0.012], [0.203, 0.018], [0.245, 0.0255], [0.285, 0.0235], [0.315, 0.0165], [0.34, 0.0142], [0.49, 0.0142], [0.515, 0.0095], [0.541, 0.0075], [0.612, 0.008], [0.702, 0.0105], [0.746, 0.0195], [0.789, 0.0195], [0.839, 0.0185], [0.92, 0.0155], [1, 0.013]]);
const DIM_B = curve([[0, 0.014], [0.13, 0.014], [0.17, 0.016], [0.203, 0.022], [0.245, 0.027], [0.275, 0.0265], [0.295, 0.0248], [0.312, 0.0235], [0.335, 0.0215], [0.49, 0.0215], [0.505, 0.017], [0.52, 0.0135], [0.545, 0.016], [0.58, 0.0195], [0.612, 0.02], [0.702, 0.021], [0.746, 0.023], [0.789, 0.022], [0.839, 0.021], [0.92, 0.019], [1, 0.018]]);
const DIM_N = curve([[0, 6], [0.13, 6], [0.17, 5], [0.203, 3.6], [0.245, 3.4], [0.29, 3.0], [0.32, 2.2], [0.5, 2.2], [0.541, 3.2], [0.612, 3.2], [0.702, 3.4], [0.746, 3.8], [0.8, 4.6], [1, 5]]);
const JOIN = 0.16;   // where the carbon bar ends and the leather begins
export const RIM = (() => {
  const c = new THREE.CatmullRomCurve3([...RIM_KEYS, ...RIM_KEYS.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)].map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  // f: the share of the whole loop from 12 o'clock, clockwise (0.25 is about 3 o'clock); u: the same as a share of its
  // own half (0 at 12, 1 at 6, either side)
  const at = (f: number, out = new THREE.Vector3()) => c.getPointAt(((f % 1) + 1) % 1, out);
  const uOf = (f: number) => { const g = ((f % 1) + 1) % 1; return g <= 0.5 ? g * 2 : (1 - g) * 2; };
  const dims = (u: number) => ({ a: DIM_A(u), b: DIM_B(u), n: DIM_N(u), thumb: 0.16 * Math.exp(-(((u - 0.28) / 0.05) ** 2)), roll: 0.42 * (1 - sstep(0.1, 0.2, u)) });
  const frame = (f: number) => {
    const p = at(f), t = at(f + 0.0015).sub(at(f - 0.0015)).normalize();
    return { p, n: v3(-t.y, t.x, 0) };   // (clockwise from 12 o'clock: the normal points out of the loop)
  };
  // a point of the section at f: th from the outward direction (0) toward the driver (pi / 2); k grows the section
  const on = (f: number, th: number, k = 1, F = frame(f)) => {
    const D = dims(uOf(f)), g = k * (1 + D.thumb * Math.exp(-(((th - 2.55) / 0.6) ** 2)));
    // (roll: the section turned about the rim's own line, its driver's face tipping up)
    const x = D.a * g * se(Math.cos(th), D.n), z = D.b * g * se(Math.sin(th), D.n), cr = Math.cos(D.roll), sr = Math.sin(D.roll);
    return F.p.clone().addScaledVector(F.n, x * cr + z * sr).add(v3(0, 0, z * cr - x * sr));
  };
  return { at, uOf, dims, frame, on };
})();

/** How deep a point of the wheel's own frame (x right, y up, z toward the driver; metres) is inside the rim: over 0
 *  inside the leather or the carbon bar, by about that many metres along the line from the rim's centreline; 0 or
 *  under, outside. For the checks that the driver's hands hold the rim and are not sunk into it. */
export function scarlattaRimDepth(x: number, y: number, z: number, at?: { u: number; sx: number; sz: number }): number {
  let best = 0, bd = Infinity;
  const q = v3(0, 0, 0);
  for (let i = 0; i < 600; i++) { const f = i / 600; RIM.at(f, q); const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = f; } }
  for (let k = 0, h = 1 / 600; k < 12; k++, h /= 2) for (const f of [best - h, best + h]) { RIM.at(f, q); const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = f; } }
  const F = RIM.frame(best), D = RIM.dims(RIM.uOf(best));
  const X = (x - F.p.x) * F.n.x + (y - F.p.y) * F.n.y, cr = Math.cos(D.roll), sr = Math.sin(D.roll);
  const sx = X * cr - z * sr, sz = X * sr + z * cr, r = Math.hypot(sx, sz);
  if (at) { at.u = RIM.uOf(best); at.sx = sx; at.sz = sz; }   // (the section's own coordinates: across the wheel's plane, out of the loop positive; toward the driver)
  if (r < 1e-6) return Math.min(D.a, D.b);
  const th = Math.atan2(sz / D.b, sx / D.a), g = 1 + D.thumb * Math.exp(-(((th - 2.55) / 0.6) ** 2));
  const L = Math.pow(Math.pow(Math.abs(sx) / (D.a * g), D.n) + Math.pow(Math.abs(sz) / (D.b * g), D.n), 1 / D.n);
  return r * (1 / L - 1);
}

function addRim(wk: Kit, high: boolean) {
  const NP = high ? 260 : 140, NS = high ? 30 : 16;
  const sweep = (f0: number, f1: number, n: number, k: (u: number) => number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= n; i++) {
      const f = f0 + (f1 - f0) * (i / n), F = RIM.frame(f), kk = k(RIM.uOf(f)), row: V3[] = [];
      // (the seam at the back of the rim, away from the driver)
      for (let j = 0; j <= NS; j++) row.push(RIM.on(f, -Math.PI / 2 + (j / NS) * Math.PI * 2, kk, F));
      rows.push(row);
    }
    let g = gridGeo(rows, { flip: false });
    // faces out of the tube: the vertex on the driver's side of the first section must face the driver
    if ((g.attributes.normal as THREE.BufferAttribute).getZ(Math.round(NS / 2)) < 0) g = gridGeo(rows, { flip: true });
    return g;
  };
  const j = JOIN / 2;   // the join as a share of the whole loop
  // (the carbon bar keeps its own slim section under the leather's first centimetres)
  wk.add('carbon', sweep(-j - 0.012, j + 0.012, Math.round(NP * (2 * j + 0.024)), (u) => Math.min(1, 0.0098 / DIM_A(u))), null, 0.1);
  wk.add('alcW', sweep(j, 1 - j, Math.round(NP * (1 - 2 * j)), () => 1));
  // the leather's seams: a double row of stitching along its inner front edge and its outer front edge, down the
  // shoulder and the grip, and again from the lower side round the corner
  for (const sd of [1, -1]) for (const [u0, u1] of [[0.2, 0.5], [0.575, 0.93]]) for (const th of [2.1, 1.03]) {
    const pts: V3[] = [], across: V3[] = [], lift: V3[] = [], n = Math.round((high ? 150 : 76) * (u1 - u0));
    for (let i = 0; i <= n; i++) {
      const u = u0 + (u1 - u0) * (i / n), f = sd > 0 ? u / 2 : 1 - u / 2, F = RIM.frame(f);
      const p = RIM.on(f, th, 1, F), q = RIM.on(f, th + 0.02, 1, F), r = RIM.on(f, th - 0.02, 1, F), c = RIM.on(f, th, 0.5, F);
      pts.push(p); across.push(q.sub(r).normalize()); lift.push(p.clone().sub(c).normalize());
    }
    wk.add('stitch', stitches(pts, across, lift, 0.0012));
  }
  // the red line at 12 o'clock, inset: a gloss channel let into the carbon bar's face and the lit bar in it
  const D = RIM.dims(0), y = RIM.at(0).y, tip = new THREE.Matrix4().makeTranslation(0, y, 0).multiply(new THREE.Matrix4().makeRotationX(-D.roll));
  const ch = new THREE.BoxGeometry(0.0074, 0.0172, 0.002); ch.translate(0, 0, D.b - 0.0007); wk.add('gloss', ch, tip, 0.05);
  const bar = new THREE.BoxGeometry(0.0034, 0.0158, 0.0012); bar.translate(0, 0, D.b + 0.0001); wk.add('stripeW', bar, tip, 0.05);
}

// ------------------------------------------------------------------------------------------------ the castings
// (right side; mirrored for the left) the touch pad's outline, and the limbs' lines
const PAD: P2[] = [[0.08, 0.0065], [0.14, 0.0], [0.17, -0.034], [0.165, -0.0455], [0.0754, -0.0406], [0.0673, -0.0325]];
const UPPER: P2[] = [[0.056, 0.036], [0.074, 0.019], [0.106, 0.0125], [0.142, 0.0065]];           // the wedge from the hub's corner along the pad's top
const TIP: P2[] = [[0.15, -0.006], [0.172, -0.03], [0.1905, -0.0455]];                             // the frame's outer corner, run out to a point in the grip
const LOWER: P2[] = [[0.05, -0.043], [0.085, -0.0475], [0.13, -0.05], [0.172, -0.05], [0.19, -0.046]];   // the bar under the pad
const SPOKE: P2[] = [[0.052, -0.036], [0.043, -0.0536], [0.0354, -0.0666], [0.0273, -0.0894], [0.0208, -0.112], [0.0143, -0.138], [0.0094, -0.172]];
const FIN: P2[] = [[0.021, -0.118], [0.046, -0.1285], [0.08, -0.137]];                             // off the spoke along the bottom leather
const INSERT: P2[] = [[0.18, -0.057], [0.142, -0.06], [0.135, -0.105], [0.146, -0.124], [0.175, -0.087]];   // the carbon in the lower window's outer corner
const WEB: P2[] = [[0.05, 0.04], [0.082, 0.024], [0.112, 0.0185], [0.146, 0.012], [0.176, -0.026], [0.193, -0.0465], [0.172, -0.0565], [0.13, -0.0575], [0.085, -0.0555], [0.058, -0.052], [0.03, -0.035], [0.04, 0.0]];
const CAST = { top: -0.002, crown: 0.0042, depth: 0.011 };
// the lower spokes, the carbon V and its line rise toward the driver over their lower half, to stand over the bottom
// leather as the picture's do
const RISE = (t: number) => 0.0265 * sstep(0.34, 0.78, t);
// the hub's shield (right half): a flat top, a cut corner, a side leaning in to a flat foot
const SHIELD: P2[] = [[0, 0.051], [0.0465, 0.051], [0.0785, 0.023], [0.0255, -0.051], [0, -0.051]];
const SHIELD_C: P2 = [0, 0.004];
const shield = (k: number): P2[] => [...SHIELD.slice(1, -1), ...SHIELD.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)].map(([x, y]) => [SHIELD_C[0] + (x - SHIELD_C[0]) * k, SHIELD_C[1] + (y - SHIELD_C[1]) * k] as P2);

// a limb along pts (in the wheel's plane): w(t) its half-width; closed joins its ends; crown its top's rise
function limb(pts: THREE.Vector2[], closed: boolean, w: (t: number) => number, segs: number, crown = CAST.crown, lift: (t: number) => number = () => 0) {
  const N = pts.length, rows: V3[][] = [];
  for (let ii = 0; ii < (closed ? N + 1 : N); ii++) {
    const i = ii % N, p = pts[i], a = pts[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
    const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl;
    const t = closed ? i / N : i / (N - 1), hw = w(t), zs = CAST.top - crown + lift(t), row: V3[] = [v3(p.x - nx * hw, p.y - ny * hw, zs - CAST.depth - lift(t))];
    for (let j = 0; j <= segs; j++) { const ph = Math.PI * (1 - j / segs), c = se(Math.cos(ph), 2.6), sn = se(Math.sin(ph), 2.6); row.push(v3(p.x + nx * hw * c, p.y + ny * hw * c, zs + crown * sn)); }
    row.push(v3(p.x + nx * hw, p.y + ny * hw, zs - CAST.depth - lift(t)));
    rows.push(row);
  }
  let g = gridGeo(rows, { flip: false });
  // (its top must face the driver)
  if ((g.attributes.normal as THREE.BufferAttribute).getZ(1 + Math.round(segs / 2)) < 0) g = gridGeo(rows, { flip: true });
  return g;
}

// (Sunday's cars pass B, the owner 2026-12-03 from the seat: "the hand still seems to be warped into the car right
// there") where each casting's outer corner meets the rim under the hand (the pad's frame, the web and the tip), the
// driver's fingers wrap round the rim's inner side behind the wheel's face: they stood up to 8.7 mm inside the bronze,
// their nails 2.2 mm (control/gfx/sunday-cars hands-probe.mjs; the suite's whole-cabin hands check). There the castings'
// backs are drawn up to GRIP_BACK behind the face, so the fingertips pass behind them; the faces, which are what the seat
// sees, are as before
const GRIP_BACK = CAST.top - 0.0028;
function clearGrip(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  let moved = false;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i); if (z >= GRIP_BACK) continue;
    const x = Math.abs(p.getX(i)), y = p.getY(i), k = sstep(0.118, 0.134, x) * sstep(-0.054, -0.04, y) * (1 - sstep(0.022, 0.036, y));
    if (k > 0) { p.setZ(i, z + (GRIP_BACK - z) * k); moved = true; }
  }
  if (moved) { p.needsUpdate = true; g.computeVertexNormals(); }
  return g;
}

function addCastings(wk: Kit, high: boolean) {
  const n = high ? 72 : 38, segs = high ? 10 : 5, L = high ? 26 : 14;
  for (const sd of [1, -1]) {
    const pad = roundPoly(mirror(PAD, sd), 0.006).getPoints(high ? 6 : 3);
    wk.add('bronze', clearGrip(plate(roundPoly(mirror(WEB, sd), 0.004).getPoints(high ? 4 : 2), [grow(pad, 0.002)], 0.008, 0.0016, CAST.top - 0.0022, high ? 2 : 1)), null, 0.1);
    // the slim frame round the pad (its inner wall is the pad's edge), the wedge along its top from the hub's corner,
    // the bar under it, and its outer corner run out to a point in the grip
    wk.add('bronze', clearGrip(limb(grow(smooth(pad.map((p) => [p.x, p.y] as P2), n), 0.0046), true, () => 0.0046, segs, 0.0034)), null, 0.1);
    wk.add('bronze', clearGrip(limb(line(UPPER, L, sd), false, (t) => 0.0095 - 0.005 * t, segs)), null, 0.1);
    wk.add('bronze', clearGrip(limb(line(LOWER, L, sd), false, (t) => 0.0078 - 0.004 * t ** 3, segs)), null, 0.1);
    wk.add('bronze', clearGrip(limb(line(TIP, L, sd), false, (t) => 0.0062 - 0.0044 * t, segs)), null, 0.1);
    // the broad lower spoke, from the hub's flank to the flat bottom's middle, and its fin along the bottom leather
    wk.add('bronze', limb(line(SPOKE, high ? 34 : 18, sd), false, (t) => 0.0033 + 0.0167 * (1 - t) ** 1.6, segs, 0.0052, RISE), null, 0.1);
    wk.add('bronze', limb(line(FIN, L, sd), false, (t) => 0.0048 - 0.0034 * t, segs, 0.003), null, 0.1);
    // a fine bronze line down the lower side, between the leather and the carbon insert
    const edge: THREE.Vector2[] = [], m = high ? 26 : 14;
    for (let i = 0; i <= m; i++) {
      const u = 0.552 + (0.735 - 0.552) * (i / m), f = sd > 0 ? u / 2 : 1 - u / 2, F = RIM.frame(f), D = RIM.dims(u);
      edge.push(new THREE.Vector2(F.p.x - F.n.x * (D.a + 0.0012), F.p.y - F.n.y * (D.a + 0.0012)));
    }
    wk.add('bronze', limb(edge, false, () => 0.0019, segs, 0.0018), null, 0.1);
    // the carbon insert in the lower window's outer corner, let in under the bronze
    const ins = plate(roundPoly(mirror(INSERT, sd), 0.004).getPoints(high ? 4 : 2), [], 0.004, 0.0008, CAST.top - CAST.crown - 0.0012, 1);
    wk.add('scarCarbon', ins, null, 0.026);
    // the touch pad: a gloss-black face inside the frame; its picture one half of the atlas, kept square (the pad's box
    // fitted into the half)
    const g = new THREE.ShapeGeometry(new THREE.Shape(pad), 1), p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (const q of pad) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, S = Math.max(x1 - x0, y1 - y0);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (sd > 0 ? 0.75 : 0.25) + ((p.getX(i) - cx) / S) * 0.5, 0.5 + (p.getY(i) - cy) / S);
    g.translate(0, 0, CAST.top - 0.0055);
    wk.add('scarPad', g);
  }
  // under the hub: a crimson panel between the spokes' roots, then the carbon V with its red lit line in a gloss channel
  const zv = CAST.top - CAST.crown - 0.0015;
  const panel = plate(roundPoly([[-0.03, -0.04], [0.03, -0.04], [0.018, -0.09], [-0.018, -0.09]], 0.003).getPoints(4), [], 0.005, 0.001, zv - 0.0005, 1);
  wk.add('scarPanel', panel, null, 1);
  // (strips along the centre line, rising with the spokes: t 0 at the hub's foot, 1 at the wheel's bottom edge, as SPOKE)
  const down = (y0: number, y1: number) => { const o: THREE.Vector2[] = []; for (let i = 0; i <= 20; i++) o.push(new THREE.Vector2(0, y0 + (y1 - y0) * (i / 20))); return o; };
  const tOf = (y: number) => (y + 0.036) / (-0.172 + 0.036);   // SPOKE's share at height y
  const strip = (y0: number, y1: number, w: (y: number) => number, crown: number, dz: number) => {
    const g = limb(down(y0, y1), false, (t) => w(y0 + (y1 - y0) * t), 3, crown, (t) => RISE(tOf(y0 + (y1 - y0) * t)) + dz);
    return g;
  };
  wk.add('scarCarbon', strip(-0.0875, -0.1715, (y) => 0.0165 - 0.0103 * ((y + 0.0875) / -0.084), 0.0006, -0.0022), null, 0.026);
  wk.add('gloss', strip(-0.1, -0.162, () => 0.0028, 0.0004, -0.0014), null, 0.05);
  wk.add('hubAccent', strip(-0.1015, -0.1605, () => 0.0013, 0.0004, -0.0007), null, 0.05);
}

function addHub(wk: Kit, high: boolean) {
  const cs = high ? 6 : 3;
  // the body, back toward the column
  const body = plate(roundPoly(shield(1), 0.008).getPoints(cs), [], 0.03, 0.003, -0.0005, 1); wk.add('gloss', body, null, 0.05);
  // the slim bronze bezel
  const bz = plate(roundPoly(shield(1), 0.008).getPoints(cs), [roundPoly(shield(0.93), 0.0074).getPoints(cs)], 0.0026, 0.0014, 0.003, high ? 3 : 1); wk.add('hubBezel', bz, null, 0.1);
  // the cover: a smooth pillow, the shield's own outline rising gently to its middle
  const rows: V3[][] = [];
  for (const [k, z] of [[0.93, 0.0002], [0.89, 0.0014], [0.8, 0.0024], [0.62, 0.0031], [0.36, 0.0035], [0.06, 0.0036]]) { const r = roundPoly(shield(k), 0.0074 * k).getPoints(cs).map((q) => v3(q.x, q.y, z)); r.push(r[0].clone()); rows.push(r); }
  let cover = gridGeo(rows, { flip: false });
  if ((cover.attributes.normal as THREE.BufferAttribute).getZ(rows[0].length * 3) < 0) cover = gridGeo(rows, { flip: true });
  wk.add('hubCover', cover, null, 1);
  // the blade emblem in bronze on the cover's middle
  for (const g of facetEmblem(0, 0)) { g.scale(0.6, 0.6, 1); g.translate(SHIELD_C[0], SHIELD_C[1] - 0.002, 0.0038); wk.add('badgeHub', g); }
}

/** the Scarlatta's wheel into wk (the wheel's frame) */
export function addScarlattaWheel(wk: Kit, o: { high: boolean }) {
  addRim(wk, o.high);
  addCastings(wk, o.high);
  addHub(wk, o.high);
}

/** the paddles into kit, placed by m (the wheel mount's matrix: they are fixed to the column) */
export function addScarlattaPaddles(kit: Kit, m: THREE.Matrix4 | null, o: { high: boolean }) {
  // The picture's paddle (pass 3; measured off it at 0.325 mm a pixel): a blade cut on the slant across its top, its
  // point up and in toward the hub, leaning out as it runs down behind the spoke; a polished bevel all round a satin
  // face, the - and + engraved through the face and filled cream. Here: a bevelled plate in the polished bronze, the
  // satin face a thin inlay on it with the mark cut through, the mark's floor cream; the whole blade thins toward its
  // point and leans toward the driver's fingers (both straight down its length, so its flat faces stay flat).
  const Y0 = 0.012, Y1 = 0.0585, ZF = -0.02;
  // a convex outline moved in by d: each edge along its inward normal, the corners where the moved edges meet
  const inset = (pts: P2[], d: number): P2[] => {
    const n = pts.length, cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n;
    const E = pts.map((p, i) => {
      const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      let nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
      if (nx * (cx - p[0]) + ny * (cy - p[1]) < 0) { nx = -nx; ny = -ny; }
      return { x: p[0] + nx * d, y: p[1] + ny * d, dx: q[0] - p[0], dy: q[1] - p[1] };
    });
    return E.map((L, i) => { const K = E[(i - 1 + n) % n], t = ((L.x - K.x) * L.dy - (L.y - K.y) * L.dx) / (K.dx * L.dy - K.dy * L.dx); return [K.x + K.dx * t, K.y + K.dy * t] as P2; });
  };
  const blade = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - Y0) / (Y1 - Y0))); p.setZ(i, ZF + (p.getZ(i) - ZF) * (1 - 0.5 * t) + 0.005 * t); }
    g.computeVertexNormals();
    return g;
  };
  for (const sd of [-1, 1]) {
    const X = (pts: P2[]) => pts.map(([x, y]) => [sd * x, y] as P2);
    const BL = X([[0.1168, Y0], [0.1425, 0.0125], [0.1296, 0.0445], [0.1115, Y1]]);
    const out = roundPoly(BL, 0.0032).getPoints(o.high ? 5 : 2);
    kit.add('bronze', blade(plate(out, [], 0.005, 0.0022, ZF, o.high ? 4 : 1)), m, 0.1);
    // the mark: a bar, or a cross, as one outline
    const cx = sd * 0.1222, cy = 0.0392, L = 0.0046, T = 0.00062;
    const mark = (sd > 0 ? [[-T, -L], [T, -L], [T, -T], [L, -T], [L, T], [T, T], [T, L], [-T, L], [-T, T], [-L, T], [-L, -T], [-T, -T]] : [[-L, -T], [L, -T], [L, T], [-L, T]]).map(([x, y]) => new THREE.Vector2(cx + x, cy + y));
    // (the face: a 0.8 mm inlay, square-edged, so the mark's cut keeps its width)
    const face = roundPoly(inset(BL, 0.0029), 0.0014); face.holes.push(new THREE.Path(mark));
    const inlay = new THREE.ExtrudeGeometry(face, { depth: 0.0008, bevelEnabled: false, curveSegments: 1 }); inlay.translate(0, 0, ZF - 0.0001);
    kit.add('scarBlade', blade(inlay), m, 0.03);
    const floor = new THREE.ShapeGeometry(new THREE.Shape(grow(mark, 0.0005)), 1); floor.translate(0, 0, ZF + 0.00015);
    kit.add('scarMark', blade(floor), m, 0.05);
    const arm = plate(roundPoly(X([[0.04, 0.008], [0.05, -0.002], [0.13, 0.016], [0.124, 0.028]]), 0.003).getPoints(o.high ? 4 : 2), [], 0.004, 0.001, -0.026, 1);
    kit.add('anod', arm, m, 0.1);
  }
}

/** where the driver's hands hold this rim (hands.ts HandGrip): nine and three, on the straight grips above the
 *  spokes, the thumbs over the spokes' upper edges. The shared hands are shaped round the shared rim at ten and two
 *  (a 20 x 25 mm half-section); this rim's grip there is 18.5 x 28 mm, so they are moved onto it as they are: turned
 *  to the grip's line, their grip's middle put on its centreline, a little toward the driver and a little larger, so
 *  the palm lies on the leather. */
export function scarlattaGrip(): { turn: number; shift: [number, number, number]; scale: number } {
  const F = RIM.frame(GRIP_U / 2), a0 = (GRIP.right.deg * Math.PI) / 180, turn = Math.atan2(F.n.y, F.n.x) - a0, s = 1.05;
  const g = rimAt(a0), c = Math.cos(turn), sn = Math.sin(turn);
  return { turn, shift: [F.p.x - s * (g.x * c - g.y * sn), F.p.y - s * (g.x * sn + g.y * c), 0.0015], scale: s };
}
export const GRIP_U = 0.43;   // (exported for the blocky hands: their grip on this rim, src/onfoot/blocky/arms.ts)

// ------------------------------------------------------------------------------------------------ materials
// the touch pads' picture: two square halves (left pad, right pad), four thin white line icons each on gloss black,
// toward the pad's hub end as the picture's (the pad's box is 103 mm: 2.5 px a millimetre at 256)
function padTex(q: Quality) {
  const S = q === 'high' ? 256 : 128, [c, g] = canvas(S * 2, S), k = S / 256;
  g.fillStyle = '#050608'; g.fillRect(0, 0, S * 2, S);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(240,243,248,0.95)'; g.fillStyle = 'rgba(240,243,248,0.95)'; g.lineWidth = 2.3;
  const at = (half: number, cx: number, cy: number, draw: () => void) => { g.save(); g.translate(half * S, 0); g.scale(k, k); g.translate(cx, cy); g.scale(0.74, 0.74); draw(); g.restore(); };
  const Y0 = 107, Y1 = 157;
  // left pad (its hub end is on the right): back and forward chevrons, a target, a handset
  at(0, 120, Y0, () => { g.beginPath(); g.moveTo(8, -13); g.lineTo(-7, 0); g.lineTo(8, 13); g.stroke(); });
  at(0, 184, Y0, () => { g.beginPath(); g.moveTo(-8, -13); g.lineTo(7, 0); g.lineTo(-8, 13); g.stroke(); });
  at(0, 120, Y1, () => { g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.moveTo(-18, 0); g.lineTo(18, 0); g.moveTo(0, -18); g.lineTo(0, 18); g.stroke(); });
  at(0, 184, Y1, () => { g.beginPath(); g.moveTo(-11, -12); g.quadraticCurveTo(-13, 11, 12, 13); g.stroke(); g.fillRect(-16, -17, 8, 9); g.fillRect(8, 8, 9, 8); });
  // right pad (its hub end is on the left): a hexagon, a car, three sliders, a camera
  at(1, 72, Y0, () => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; if (i) g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); else g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); } g.closePath(); g.stroke(); });
  at(1, 136, Y0, () => { g.beginPath(); g.moveTo(-19, 6); g.lineTo(-19, 0); g.lineTo(-10, -2); g.lineTo(-4, -9); g.lineTo(8, -9); g.lineTo(13, -2); g.lineTo(19, 0); g.lineTo(19, 6); g.closePath(); g.stroke(); });
  at(1, 72, Y1, () => { for (const [y, x] of [[-10, 6], [0, -6], [10, 2]]) { g.beginPath(); g.moveTo(-15, y); g.lineTo(15, y); g.stroke(); g.fillRect(x - 2.5, y - 5, 5, 10); } });
  at(1, 136, Y1, () => { g.beginPath(); g.roundRect(-17, -9, 24, 18, 3); g.moveTo(7, -3); g.lineTo(18, -8); g.lineTo(18, 8); g.lineTo(7, 3); g.stroke(); });
  return canvasTex(c, true);
}
export function scarlattaWheelMats(q: Quality): Record<string, THREE.Material> {
  return once('scarWheelMats' + q, () => {
    // polished bronze: a warm copper-gold mirror under a clear coat. It mirrors the cabin's own light, not the sky's
    // (scarlatta-cabin.ts: why it read as flat tan by day, and the fix)
    const bronze = polishedBronze();
    const pad = padTex(q);
    const lit = (name: string) => new THREE.MeshStandardMaterial({ color: 0x120202, emissive: 0xff0500, emissiveIntensity: 1.5, roughness: 0.35, name });
    return {
      alcW: cabinGlow(M.leather(q, 0x7e0d17, { tile: 0.07, sheen: 0.55 }), 0.06),
      carbon: M.carbon(q, 0.03, { tint: 0x22252a, env: 1.3, cc: 1 }),
      scarCarbon: M.carbon(q, 0.026, { tint: 0x6a6f78, env: 0.7, cc: 0.8 }),
      scarMark: new THREE.MeshStandardMaterial({ color: 0xf3ead8, emissive: 0xf3ead8, emissiveIntensity: 0.4, roughness: 0.5, name: 'paddle-mark' }),
      stitch: M.stitch(0x3a0609),
      stripeW: lit('stripeW'), hubAccent: lit('hub-accent'),
      gloss: M.gloss(),
      bronze, hubBezel: bronze,
      // the paddles' satin faces
      scarBlade: satinBronze(),
      scarPad: new THREE.MeshPhysicalMaterial({ map: pad, emissive: 0xffffff, emissiveMap: pad, emissiveIntensity: 0.45, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, name: 'pad' }),
      hubCover: M.leather(q, 0x161617, { tile: 0.06, sheen: 0.3, rough: 0.9 }),
      scarPanel: cabinGlow(M.leather(q, 0x4a080d, { tile: 0.07, sheen: 0.3 }), 0.06),
      // the blade emblem in bronze
      badgeHub: bladeBronze(),
      anod: M.brushed(q, 0x3c3f45, { rough: 1.25, aniso: 0.6, key: 'anod' }),
    };
  });
}
