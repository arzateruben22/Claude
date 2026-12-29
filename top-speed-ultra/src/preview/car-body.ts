// The garage cars' bodies: one parametric generator, five shapes (car-shape.ts). bodyFor(id) returns the body's
// surface functions (the cockpit fits its glass, dash and doors to them) and buildBody() files its geometry in a Kit.
//
// The shape is a handful of functions of z (the car's length): the plan width, the fender crests, the deck's centre,
// and a canopy (a superellipse in section) for the cabin, blended into the deck with a smooth max so the beltline
// fillets itself. Sections are sampled by arc length and lofted into one skin; the wheel arches are cut by starting
// each section's side at the arch edge. A smooth warp sets the nose's chin and the tail's lower half back, so the
// ends lean like a real car's instead of standing as flat walls. Glass is generated from outlines on the same
// surface, with a black frit border that hides where the paint was cut away beneath it. Shut lines are drawn by the
// paint shader (car-mats).
//
// Car frame: metres, x right, y up, the car faces -z, origin on the ground under the middle of the car.
import { finish, type Steps } from '../onfoot/engine/slices';
import * as THREE from 'three';
import { ownedTexture, ownMade, paintCanvas } from '../game/render/own-pixels';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, V3, v3, curve, clamp, lerp, sstep, gridGeo, roundPoly, roundRect, mat, tubeGeo, latheGeo, extrude } from './car-kit';
import { DECK_FRAME_U, type ShutLine } from './car-mats';
import { EYE } from './spec';
import { roventeTail } from './rovente-tail';
import { faceFoot } from './rovente-mouth';
import { bonnet, creaseX, faceCut, innerX, lampGlow, roventeNose, ventCut } from './rovente-nose';
import { CarId, ShapeParams, shapeFor, rearR, seatOffset, type HeadStyle } from './car-shape';

export interface Arch { z: number; yc: number; R: number; cut: number }
export interface BodyOptions {
  q: 'phone' | 'high';
  glass?: boolean;           // windows (and the frit); false leaves the openings to be filled by the cockpit
  clip?: (c: V3) => boolean; // keep only skin quads whose centroid passes
  extras?: boolean;          // lamps, grilles, splitter, diffuser, exhausts, wipers, badges, wing (default true)
  wipers?: boolean;          // false: none on the glass (the OC Halo's seat: ultra/atelier.ts)
  mirrors?: boolean;         // door mirrors (default true)
}
export type CarBody = ReturnType<typeof makeBody>;
const bodies = new Map<string, CarBody>();
export function bodyFor(id: CarId = 'rossini-gt'): CarBody {
  if (!bodies.has(id)) bodies.set(id, makeBody(shapeFor(id)));
  return bodies.get(id)!;
}

function smax(a: number, b: number, k: number) { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return a + (b - a) * h + k * h * (1 - h); }
// point in a convex quad (2D), shrunk by m
function inQuad(p: [number, number], q: [number, number][], m: number) {
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey);
    const cross = (ex * (p[1] - a[1]) - ey * (p[0] - a[0])) / l;
    if (cross < m) return false;
  }
  return true;
}
// how far inside a convex quad's outline a point is (2D; below 0 outside it)
function quadDepth(x: number, y: number, q: [number, number][]) {
  let m = Infinity;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1]; m = Math.min(m, (ex * (y - a[1]) - ey * (x - a[0])) / Math.hypot(ex, ey)); }
  return m;
}
const ccw = (q: [number, number][]) => {
  let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; }
  return s > 0 ? q : [...q].reverse();
};
function offsetGeo(g: THREE.BufferGeometry, d: number) {
  const p = g.attributes.position, nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nn.getX(i) * d, p.getY(i) + nn.getY(i) * d, p.getZ(i) + nn.getZ(i) * d);
  p.needsUpdate = true;
  return g;
}
// a param grid split into a frit border (black) and the clear middle
function glassPanel(kit: Kit, rows: V3[][], border: number, flip: boolean, keyGlass = 'glass', keyFrit = 'frit') {
  const ni = rows.length, nj = rows[0].length;
  const g = offsetGeo(gridGeo(rows, { flip }), 0.003);
  const idx = g.index!.array, inner: number[] = [], outer: number[] = [];
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const k = (i * (nj - 1) + j) * 6, frit = i < border || j < border || i >= ni - 1 - border || j >= nj - 1 - border;
    (frit ? outer : inner).push(...Array.from(idx.slice(k, k + 6)));
  }
  const gi = g.clone(); gi.setIndex(inner);
  const go = g.clone(); go.setIndex(outer);
  kit.add(keyGlass, gi); kit.add(keyFrit, go);
}

function makeBody(P: ShapeParams) {
  const { ZF, ZR, YSILL } = P;
  const AXLE = P.axle;
  // (archRound, the hypercar: the opening follows the circle down to the axle and drops straight to the sill from
  // there, so it reads round; the others cut it at the circle's chord through the sill, a flatter, squarer opening)
  const mkArch = (z: number, R: number, r: number): Arch => ({ z, yc: r, R, cut: P.archRound ? R : Math.sqrt(R * R - (r - YSILL) ** 2) });
  const ARCHES = [mkArch(AXLE.zF, P.arch[0], AXLE.r), mkArch(AXLE.zR, P.arch[1], rearR(P))];
  const WP = curve(P.WP), FH = curve(P.FH), CC = curve(P.CC), RH = curve(P.RH), GB = curve(P.GB);
  const { ZC0, ZC1, DROP, ROLL } = P;
  const LOWC = P.lowCarbon ?? null, NC = P.noseCarbon ?? null;
  const DIFF = P.diffuser.half;

  // the nose and tail are rounded in plan and in elevation: a superellipse quadrant of radius R and exponent p (p > 2
  // starts with zero curvature, so the rounding blends into the flanks without a crease in the reflections)
  const ends = (z: number): [number, number] => {
    const q = (R: number, t: number, p = 2) => (t > 0 ? R * (1 - Math.pow(Math.max(0, 1 - Math.pow(Math.min(R, t) / R, p)), 1 / p)) : 0);
    const n = P.nose, t = P.tail;
    return [q(n.R, ZF + n.R - z, n.p) + q(t.R, z - (ZR - t.R), t.p), q(n.Ry, ZF + n.Ry - z, 2.4) + q(t.Ry, z - (ZR - t.Ry))];
  };
  // the side intake's scallop: the door's lower half sweeps inward to feed it
  const scallop = (z: number, y: number) => {
    const S = P.scallop, zr = S.rake ? z + S.rake * (y - S.yc) : z, ramp = sstep(S.z0, S.z1, zr) * (1 - sstep(S.e0, S.e1, zr));
    const v = (S.tilt ? y - S.yc - S.tilt * sstep(S.z0, S.e1, z) : y - S.yc) / S.h;
    return S.depth * ramp * (S.pow ? Math.exp(-Math.pow(Math.abs(v), S.pow)) : Math.exp(-v * v * v * v));
  };
  // (flank, the Scarlatta: its own section in place of the scallop. Under the lip's line the side is cut to the
  // channel's depth over the lip's height (a soft fold where that is tall, an overhanging edge where it is short),
  // and from there the cut eases out to nothing at the channel's lower edge)
  const FL = P.flank ? { top: curve(P.flank.top), bot: curve(P.flank.bot), depth: curve(P.flank.depth), lip: curve(P.flank.lip) } : null;
  const flank = (z: number, y: number) => {
    const D = FL!.depth(z); if (D <= 0) return 0;
    const yt = FL!.top(z), yb = FL!.bot(z), w = FL!.lip(z);
    if (y >= yt || y <= yb) return 0;
    return D * (1 - sstep(yt - w, yt, y)) * sstep(0, 1, Math.min(1, (y - yb) / Math.max(1e-6, yt - w - yb)));
  };
  const sideRaw = (z: number, y: number, Ys: number) => {
    const w = WP(z) - ends(z)[0];
    const tuck = 0.075 * (P.fangs ? 0.2 + 0.8 * sstep(-1.75, -1.2, z) : 1) * Math.pow(1 - sstep(YSILL, 0.4, y), 1.6), tumble = 0.035 * sstep(P.fangs && z < -1.3 ? Math.min(0.55, Ys - 0.2) : 0.55, Ys, y);   // (the Rovente: its low nose leans in too; from 0.55 up alone its side stepped out 3 cm where the shoulder passes that height)
    return w * (1 - tuck - tumble) - (FL ? flank(z, y) : scallop(z, y));
  };
  const shoulderY = (z: number) => FH(z) - DROP;
  // (crown, the hypercar: the deck stays low across the middle and rises steeply into a peaked crest)
  const CROWN = P.crown ?? 0;
  // (bonnetWedge, the Scarlatta: a raised wedge down the bonnet's middle, from a point at the nose out to the screen
  // pillars' feet, its edges cut straight down over w, so two creases run from the nose to the pillars; it fades in
  // off the nose's point and out under the windscreen)
  const BW = P.bonnetWedge ?? null;
  const wedge = (z: number, a: number) => {
    const t = clamp((z - BW!.z0) / (BW!.z1 - BW!.z0), 0, 1), xp = BW!.x0 + (BW!.x1 - BW!.x0) * t;
    return a >= xp ? 0 : BW!.h * sstep(0, 0.18, t) * (1 - sstep(BW!.z1, BW!.z1 + 0.3, z)) * clamp((xp - a) / BW!.w, 0, 1);
  };
  // (noseDome, the Rovente: the bonnet's raised centre, a rounded ridge (1 - t^2)^2 across its half-width w(z), h(z) high,
  // nothing past its last key)
  const ND = P.noseDome ? { h: curve(P.noseDome.h), w: curve(P.noseDome.w), z1: P.noseDome.h[P.noseDome.h.length - 1][0] } : null;
  const dome = (z: number, a: number) => {
    if (z >= ND!.z1) return 0;
    // (fangs, the Rovente: the middle crease rounds off under the badge near the nose, so the R lies nearly flat)
    const r = P.fangs ? 0.09 * (1 - sstep(-2.32, -2.12, z)) : 0, h = ND!.h(z), t = (r ? Math.sqrt(a * a + r * r) - r : a) / ND!.w(z);
    // (fangs, the Rovente: a sharp crease down the middle, not a round crown)
    return h > 0 && t < 1 ? h * (P.fangs ? lerp((1 - t) ** 1.5, (1 - t * t) ** 2, sstep(-2.3, -2.12, z)) : (1 - t * t) ** 2) : 0;
  };
  // (hyperHood, the OC Hypercar's only (Sunday pass A): the front fenders raised over each front wheel outboard of one
  // soft crease along the front lid's shut line, fading toward the nose; over the shoulder's roll it eases back to
  // nothing at the side, so the side surface and the arches are as they were)
  // (the cars 2026-12-16 garage pass: the Rossini GT, the Folata, the Tempesta and the Vela E take their own hood block
  // too (car-shape), so from the seat their bonnets stand over the dash as the paid cars' do; the Rovente spreads HYPER's
  // keys and still never takes the hypercar's)
  const HH = P.id !== 'rossini-scarlatta' ? P.hyperHood ?? null : null;
  const lidX = (z: number) => { const L = P.frontLid, t = clamp((z - L[1][1]) / (L[2][1] - L[1][1]), 0, 1); return L[1][0] + (L[2][0] - L[1][0]) * t; };
  const hoodLift = (z: number) => HH ? HH.lift * sstep(HH.z[0], HH.z[1], z) * (1 - sstep(HH.z[2], HH.z[3], z)) : 0;
  // (the repair round, the coordinator against the owner's sightline guide: the bonnet's middle raised to a deck rising
  // toward the windscreen, so from the seat the hood reads as a band over the dash with both vents on it; nothing
  // changes behind DK.z[0], so the cowl, the windscreen's foot and the cockpit fitted to them stay as they were)
  const DK = HH?.deck ?? null;
  const deckLift = (z: number, a: number, base: number) => {
    const m = sstep(DK!.z[0], DK!.z[1], z) * (1 - sstep(DK!.z[2], DK!.z[3], z));
    if (m <= 0) return 0;
    const w = 1 - sstep(lidX(z) - DK!.inset, lidX(z) - DK!.inset + DK!.fade, a);
    if (w <= 0) return 0;
    const c = DK!.crown, t = c ? a / c[1] : 1, f = clamp((z - DK!.z[1]) / (DK!.z[2] - DK!.z[1]), 0, 1);
    // (the hood, round 2: crown[2], the spine's height at z[2], so it rises from there toward the windscreen)
    const ch = c ? (c.length > 2 ? c[0] + ((c as number[])[2] - c[0]) * f : c[0]) : 0;
    const H = DK!.h[0] + (DK!.h[1] - DK!.h[0]) * f + (c && t < 1 ? ch * (1 - t * t) ** 2 : 0);
    return m * w * (smax(base, H, DK!.soft) - base);
  };
  const deck = (z: number, a: number, Ws: number) => {
    const Fh = FH(z), Ys = Fh - DROP, xF = Ws - ROLL, C = CC(z);
    if (P.fangs && z < -0.5) return bonnet(z, a, Ws, ROLL, DROP, C, Fh, CROWN, (x) => dome(z, x));
    const hl = HH ? hoodLift(z) : 0;
    if (a <= xF) { const u = a / xF, s = CROWN ? Math.pow(u, CROWN) : 1 - (1 - u * u) ** 2; const y = C + (Fh - C) * s + (BW && z < BW.z1 + 0.3 ? wedge(z, a) : 0) + (ND ? dome(z, a) : 0) + (hl ? hl * sstep(lidX(z) + HH!.gap - 0.02, lidX(z) + HH!.gap + HH!.rise, Math.min(a, xF)) : 0); return DK ? y + deckLift(z, a, y) : y; }
    const t = Math.min(1, (a - xF) / ROLL);
    return Ys + DROP * Math.sqrt(Math.max(0, 1 - t * t)) + (hl ? hl * sstep(lidX(z) + HH!.gap - 0.02, lidX(z) + HH!.gap + HH!.rise, xF) * (1 - sstep(0, 1, t)) : 0);
  };
  const canopy = (z: number, a: number) => {
    if (z < ZC0 || z > ZC1) return -9;
    const gb = GB(z); if (a >= gb) return -9;
    const base = CC(z), h = RH(z) - base; if (h <= 0) return -9;
    return base + h * Math.sqrt(1 - Math.pow(a / gb, P.P));
  };

  const HUMPED = P.interior === 'hyper';
  const body = {
    // the shoulder: where the side meets the top (half-width and height, before the end drop)
    shoulder(z: number) { const Ys = shoulderY(z); return { Ws: sideRaw(z, Ys, Ys), Ys }; },
    // the top surface's height at half-width a (|x|)
    top(z: number, a: number) {
      const { Ws } = body.shoulder(z);
      return smax(deck(z, Math.min(a, Ws), Ws), canopy(z, a), P.K) - ends(z)[1];
    },
    // the side surface's half-width at height y (below the shoulder)
    side(z: number, y: number) { return sideRaw(z, y, shoulderY(z)); },
    // where the body's side starts: the sill, or the arch edge over a wheel
    yStart(z: number) {
      let y = YSILL;
      for (const A of ARCHES) { const dz = Math.abs(z - A.z); if (dz < A.cut) y = Math.max(y, A.yc + Math.sqrt(Math.max(0, A.R * A.R - dz * dz))); }
      return y;
    },
    // half-width of the canopy flank at height y, by bisection (the outermost crossing where the top rises again: the
    // body's extent at that height, as keepInside and the suite's skin checks read it)
    canopyX(z: number, y: number) {
      let lo = 0, hi = body.shoulder(z).Ws;
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (body.top(z, m) > y) lo = m; else hi = m; }
      return (lo + hi) / 2;
    },
    // the canopy's own flank at height y, for what stands on it (the side glass, the door cards, the sill cap)
    // (the hypercar's, 2026-11-24: its fender humps rise again outboard of the canopy's foot (the top 0.75 m at |x| 0.5,
    // 0.82 m at 0.75 by the A-pillar), so canopyX's bisection lands on the hump's outer slope there: the side glass's
    // front-bottom corner, the A-pillar's foot, the door cards' fronts and the sill cap were set 0.3 m out on the humps,
    // under the paint, and from the seat they fought it through the glass in black and white shards. Its flank is the
    // first crossing going outward, or, where the top never falls to y, the valley between the canopy and the hump.
    // The other cars: canopyX)
    flankX(z: number, y: number) {
      // (only where the canopy stands over y at the middle: ahead of the glass, over the sunken bonnet, as canopyX)
      if (!HUMPED || body.top(z, 0) <= y) return body.canopyX(z, y);
      const Ws = body.shoulder(z).Ws, N = 64; let a0 = 0, t0 = body.top(z, 0);
      for (let i = 1; i <= N; i++) {
        const a1 = (Ws * i) / N, t1 = body.top(z, a1);
        if (t1 <= y) { let lo = a0, hi = a1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (body.top(z, m) > y) lo = m; else hi = m; } return (lo + hi) / 2; }
        if (t1 > t0 && a1 > 0.2) return a0;
        a0 = a1; t0 = t1;
      }
      return Ws;
    },
    // the top surface's outward normal at (x, z)
    topNormal(x: number, z: number, out = new THREE.Vector3()) {
      const e = 0.002, a = Math.abs(x), s = Math.sign(x) || 1;
      const fa = (body.top(z, a + e) - body.top(z, Math.max(0, a - e))) / (a + e - Math.max(0, a - e)) * s;
      const fz = (body.top(z + e, a) - body.top(z - e, a)) / (2 * e);
      return out.set(-fa, 1, -fz).normalize();
    },
    halfWidth: (z: number) => WP(z),
    // a cabin point kept under the skin (car frame, moved in place): a point outside the top surface goes in across
    // its flank (where the surface stands steeper than 45 degrees) or down under the roof, a point outside the side
    // below the shoulder goes in, each to m inside. Points already inside stay exactly where they are. Returns whether
    // p moved. (The hypercar's narrow canopy over its wide sidepods: its seats' head sections, the dash's ends, the
    // carpet's edges and the door cards' lower fronts came out through the paint; car-body cabinSilhouette and
    // cockpit.ts keep their cabins in with this)
    // (2026-11-23, the owner's crop: below the shoulder only the side was tested, but the hypercar's sunken bonnet lies
    // well under its shoulder (0.62 m at the cowl's middle, the shoulder 0.78 m), so the dash's front and the door
    // cards' tops stood out over it at the windscreen's foot and read as 'inside'. Now the top is tested at every
    // height. clear: a point inside but nearer the skin than that goes to that far inside (true: m), as the skin is drawn
    // in flat facets that cut inside its curve and a face between two points just inside it can cross them; wells: a
    // point in a wheel's well (outboard of its liner, inside its arch's circle, or anywhere in its span below the axle,
    // where the liner stops at the sill) goes inboard of the liner)
    // ramp (the cockpit's pass, 2026-11-24 polish round): a point outside goes in by c plus (m - c) times how far out it
    // was over ramp metres, so the depth it lands at is continuous across the skin. Without it a point just outside went
    // to m and its neighbour just inside to c, a step of m - c between two vertices of one face: from the iPhone seat the
    // dash's and the door's edges by the A-pillar's foot read as stair-stepped shards that crawled as the head moved.
    keepInside(p: THREE.Vector3, m: number, o: { clear?: boolean | number; wells?: boolean; ramp?: number } = {}) {
      let moved = false;
      const s = Math.sign(p.x) || 1, z = p.z, Ys = shoulderY(z), c = o.clear === true ? m : o.clear || 0;
      const outK = (out: number) => o.ramp ? c + (m - c) * clamp(out / o.ramp, 0, 1) : m;
      if (o.wells) for (const A of ARCHES) {
        const d = Math.hypot(z - A.z, p.y - A.yc), inWell = d < A.R + m || (p.y < A.yc && Math.abs(z - A.z) < A.R + m);
        if (Math.abs(p.x) > 0.47 - m && inWell) { p.x = s * (0.47 - m); moved = true; }
      }
      if (p.y < Ys) { const w = body.side(z, p.y), a = Math.abs(p.x); if (a > w - c) { p.x = s * Math.max(0, w - (a > w ? outK(a - w) : c)); moved = true; } }
      const a = Math.abs(p.x), t = body.top(z, a);
      if (p.y <= t - c) return moved;
      const k = p.y > t ? outK(p.y - t) : c, n = body.topNormal(p.x, z);
      if (Math.abs(n.x) > n.y && p.y >= Ys) p.x = s * Math.max(0, body.flankX(z, p.y) - k);
      else p.y = t - k;
      return true;
    },
  };

  // a point on the nose's corner skin at half-width ax and height y (the front-facing flank ahead of the front
  // wheel), by bisection along z, and the skin's outward normal there (right side)
  const cornerZ = (ax: number, y: number) => {
    let lo = ZF, hi = ZF + P.nose.R + 0.2;
    for (let i = 0; i < 36; i++) { const m = (lo + hi) / 2; if (body.side(m, y) < ax) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const cornerN = (y: number, z: number) => {
    const e = 0.002, dz = (body.side(z + e, y) - body.side(z - e, y)) / (2 * e), dy = (body.side(z, y + e) - body.side(z, y - e)) / (2 * e);
    return v3(1, -dy, -dz).normalize();
  };
  const CORNER_Q = P.cornerIntake ? ccw(P.cornerIntake) : null;
  // (the Rovente's headlamps and nose badge) the nose's skin seen from straight ahead: whether the section at z holds the
  // point (|x|, y) as the skin draws it (sec(): the side's rows pressed down by the ends' drop, the top above them); the
  // first such z going back from the nose, by bisection; and that skin point, on the side of x, moved off along its
  // outward normal (from two neighbours). Before the warp, as the skin's own points are, so it moves with them.
  // (inside: within the side wall below the shoulder's line, and under the top wherever the top spans, which dips below
  // that line in the middle)
  const holds = (z: number, ax: number, y: number) => {
    const Ys = shoulderY(z), dy = ends(z)[1], y0 = Math.min(body.yStart(z), Ys - 0.02), ys = Ys - dy, Ws = body.shoulder(z).Ws;
    if (y < y0) return false;
    if (y <= ys ? ax > body.side(z, y0 + (y - y0) * (Ys - y0) / Math.max(1e-6, ys - y0)) : ax > Ws) return false;
    return ax >= Ws || y <= body.top(z, ax);
  };
  // (both sides of the car ask for the same points, each a search of 30 steps: buildExtras keeps them while it runs)
  let fronts: Map<number, Map<number, number>> | null = null;
  const frontAt = (ax: number, y: number) => {
    if (!fronts) return searchFront(ax, y);
    let row = fronts.get(ax); if (!row) fronts.set(ax, row = new Map());
    let z = row.get(y); if (z === undefined) row.set(y, z = searchFront(ax, y));
    return z;
  };
  const searchFront = (ax: number, y: number) => {
    let lo = P.fangs ? ZF : ZF - 0.02, hi = ZF + 0.9;   // (the Rovente's nose is closed at ZF: from ahead of it, all set into its face stood 2 cm off the paint)
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (holds(m, ax, y)) hi = m; else lo = m; }
    return P.fangs ? Math.max((lo + hi) / 2, ZF) : (lo + hi) / 2;
  };
  const frontSkin = (x: number, y: number, off: number, nOut?: V3) => {
    const ax = Math.abs(x), s = Math.sign(x) || 1, e = 0.004, a0 = Math.max(0, ax - e);
    const z = frontAt(ax, y), dzx = (frontAt(ax + e, y) - frontAt(a0, y)) / (ax + e - a0), dzy = (frontAt(ax, y + e) - frontAt(ax, y - e)) / (2 * e);
    const n = v3(s * dzx, dzy, -1).normalize();
    if (nOut) nOut.copy(n);
    return v3(x, y, z).addScaledVector(n, off);
  };

  // the ends' lean: the nose's chin and the tail's lower half are set back (a smooth warp of everything filed in the
  // body's kit; the wheels are added rigid)
  // (the hypercar's face, M1b: below its lip line and inside the fangs the nose is set back FACE.recess, over a 2.4 cm
  // step under the lip, so the lip overhangs a dark intake zone; the splitter (under YSILL + 1 cm) stays where it is)
  const FACE = P.face ?? null;
  const lipY = (ax: number) => {
    const L = FACE!.lip; if (ax <= L[0][0]) return L[0][1];
    for (let i = 1; i < L.length; i++) if (ax <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (ax - L[i - 1][0]) / (L[i][0] - L[i - 1][0]);
    return L[L.length - 1][1];
  };
  // the fang's inner edge at height y (round 4, front.png: a V, in to FACE.v[1] at the vertex's height, out at the
  // splitter and at the blade's end); without v the old upright edge at xf
  const faceXf = (y: number) => {
    const V = FACE?.v; if (!V) return FACE!.xf;
    const [yv, d, yt] = V, t = y < yv ? clamp(y / yv, 0, 1) : clamp(1 - (y - yv) / (yt - yv), 0, 1);
    return FACE!.xf - d * t;
  };
  // (faceIntakes, the Rovente: inside each intake's quad, |x| and y, the face is set back its depth more; in, a share
  // that eases from 0 on the quad's edge to 1 3.5 cm inside it, so its walls lean and the skin's rows follow them)
  const FIQ = P.faceIntakes ? ccw(P.faceIntakes.q) : null;
  const inIntake = (ax: number, y: number) => {
    let d = 1e9;
    for (let i = 0; i < 4; i++) {
      const a = FIQ![i], b = FIQ![(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey);
      d = Math.min(d, (ex * (y - a[1]) - ey * (ax - a[0])) / l);
    }
    return sstep(-0.004, 0.035, d);
  };
  const recessAt = (x: number, y: number, z: number) => {
    if (!FACE || z > ZF + 0.6) return 0;
    const ax = Math.abs(x), xf = faceXf(y), wx = 1 - sstep(xf - 0.055, xf + 0.008, ax);
    if (wx <= 0) return 0;
    const yl = lipY(ax), wy = (1 - sstep(yl - 0.03, yl - 0.006, y)) * sstep(YSILL + 0.01, YSILL + 0.03, y);
    const deep = FIQ ? P.faceIntakes!.depth * inIntake(ax, y) : 0;
    return (FACE.recess + deep) * wx * wy * (1 - sstep(ZF + 0.35, ZF + 0.6, z));
  };
  // (the hypercar's nose in plan, M1b repair: ahead of ZF + span everything moves back d * g(|x|), g a rounded V that
  // is 0 at the centre and 1 from x out, fading to nothing at ZF + span; the fins, placed rigid, take the same shift)
  const NV = P.noseV ?? null;
  const vH = (a: number) => Math.sqrt(a * a + NV!.c * NV!.c) - NV!.c;
  const vShift = (x: number, z: number) => {
    if (!NV || z >= ZF + NV.span) return 0;
    const s = Math.min(1, vH(Math.abs(x)) / vH(NV.x)), g = 1 - (1 - s) * (1 - s);
    return NV.d * g * (1 - sstep(ZF, ZF + NV.span, z));
  };
  // (planSweep, the Rovente: its face runs back from the nose's point to the wheels. The length from the arch's front edge
  // (z0) to the nose is squeezed to a share k(|x|) of itself, evenly enough that it never folds, and not at all at z0)
  const PS = P.planSweep ? { z0: P.planSweep.z0, k: curve(P.planSweep.k) } : null;
  const sweep = (x: number, z: number) => {
    const d = PS!.z0 - z; if (d <= 0) return z;
    const a = Math.abs(x), k = PS!.k(Math.sqrt(a * a + 0.01) - 0.1), u = d / (PS!.z0 - ZF);
    return PS!.z0 - d / (1 + (1 / k - 1) * u);
  };
  const warp = (p: V3) => {
    let moved = false;
    const n = P.nose, t = P.tail;
    const wn = 1 - sstep(ZF, ZF + 0.55, p.z);
    const rc = FACE ? recessAt(p.x, p.y, p.z) : 0;
    const vs = NV ? vShift(p.x, p.z) : 0;
    if (wn > 0 && n.tuck > 0 && p.y < n.tuckY) { p.z += n.tuck * wn * Math.pow(1 - sstep(YSILL - 0.03, n.tuckY, p.y), 1.6); moved = true; }
    if (rc > 0) { p.z += rc; moved = true; }
    if (vs > 0) { p.z += vs; moved = true; }
    if (PS && p.z < PS.z0) { p.z = sweep(p.x, p.z); moved = true; }
    const wt = sstep(ZR - 0.55, ZR, p.z);
    if (wt > 0 && t.tuck > 0 && p.y < t.tuckY) { p.z -= t.tuck * wt * Math.pow(1 - sstep(YSILL - 0.03, t.tuckY, p.y), 1.6); moved = true; }
    return moved;
  };

  // ---------------------------------------------------------------------------------------------- glass outlines
  const WS = P.WS;
  const wsXZ = (s: number, t: number): [number, number] => {
    const zb = WS.zb + 0.03 * s * s, zt = WS.zt + 0.025 * s * s;
    return [s * (WS.xb + (WS.xt - WS.xb) * t), zb + (zt - zb) * t];
  };
  const wsPoint = (s: number, t: number, off = 0, out = new THREE.Vector3()) => {
    const [x, z] = wsXZ(s, t), y = body.top(z, Math.abs(x));
    out.set(x, y, z);
    if (off) out.addScaledVector(body.topNormal(x, z), off);
    return out;
  };
  // side glass, in side view (z, y): corners front-bottom, rear-bottom, rear-top, front-top
  const SG = { fb: [...P.SG.fb] as number[], rb: [...P.SG.rb] as number[], rt: [...P.SG.rt] as number[], ft: [P.SG.ftZ, body.top(P.SG.ftZ, P.SG.ftA ?? 0.66) - 0.004] as number[] };
  const sgZY = (u: number, v: number): [number, number] => {
    const bz = SG.fb[0] + (SG.rb[0] - SG.fb[0]) * u, by = SG.fb[1] + (SG.rb[1] - SG.fb[1]) * u;
    const tz = SG.ft[0] + (SG.rt[0] - SG.ft[0]) * u, ty = SG.ft[1] + (SG.rt[1] - SG.ft[1]) * u;
    return [bz + (tz - bz) * v, by + (ty - by) * v];
  };
  const sgPoint = (u: number, v: number, side: 1 | -1, out = new THREE.Vector3()) => {
    const [z, y] = sgZY(u, v);
    return out.set(side * body.flankX(z, y), y, z);
  };
  // rear screen, in top view
  const RG = P.RG;
  const rgPoint = (s: number, t: number, out = new THREE.Vector3()) => {
    const x = s * (RG.x0 + (RG.x1 - RG.x0) * t), z = RG.z0 + (RG.z1 - RG.z0) * t;
    return out.set(x, body.top(z, Math.abs(x)), z);
  };
  // the glass roof (Vela E), in top view: a rectangle that narrows a little toward the back
  const RF = P.roofGlass;
  const rfPoint = (s: number, t: number, out = new THREE.Vector3()) => {
    if (!RF) return out.set(0, 0, 0);
    const z = RF.z0 + (RF.z1 - RF.z0) * t, x = s * RF.x * (1 - 0.1 * t) * Math.min(1, GB(z) / 0.8);
    return out.set(x, body.top(z, Math.abs(x)), z);
  };
  const WS_Q = ccw([wsXZ(-1, 0), wsXZ(1, 0), wsXZ(1, 1), wsXZ(-1, 1)]);
  const SG_EDGE = 0.005;   // how far inside the side glass's outline the paint ends (its black border is 9 mm wide at the narrowest)
  const SG_Q = ccw([SG.fb, SG.rb, SG.rt, SG.ft] as [number, number][]);
  const RG_Q = ccw([[-RG.x0, RG.z0], [RG.x0, RG.z0], [RG.x1, RG.z1], [-RG.x1, RG.z1]]);
  const RF_Q = RF ? ccw([[rfPoint(-1, 0).x, RF.z0], [rfPoint(1, 0).x, RF.z0], [rfPoint(1, 1).x, RF.z1], [rfPoint(-1, 1).x, RF.z1]]) : null;
  const INTAKE = P.intake, LOUVRE = P.louvre;
  const IQ = P.intakeQ ?? null;
  // the hypercar's recessed tail (M1b): its opening in the tail face (x, y), shrunk by g metres (the recess's floor
  // is the opening shrunk, so its walls lean in). Its bottom edge is the valance's top; its top edge follows the
  // tail's own upper edge TRC.lip under it, so it arches a little with the deck and drops at the corners
  const TRC = P.tailRecess ?? null;
  const recessTopY = (x: number, g = 0) => body.top(ZR, Math.min(Math.abs(x), 0.75)) - TRC!.lip - g * 0.5;
  const tailRecessOutline = (g: number): THREE.Vector2[] => {
    const T = TRC!, y0 = T.y0 + g * 0.5, n = 8, r = 0.035;
    const hx = (y: number) => body.side(ZR, Math.min(y, body.shoulder(ZR).Ys - 0.005)) - T.inset - g;
    const xr = hx(0.6), yr = recessTopY(xr, g);
    // right side, bottom to top; the top edge right to left; the left side top to bottom (counter-clockwise from +z)
    const right: THREE.Vector2[] = [];
    for (let k = 0; k <= n; k++) { const y = y0 + (yr - y0) * (k / n); right.push(new THREE.Vector2(hx(y), y)); }
    right[0].x -= r * 0.6; right[n].x -= r * 0.6; right[1].x -= r * 0.15; right[n - 1].x -= r * 0.15;
    const out = [...right];
    for (let k = 1; k < 2 * n; k++) { const x = xr - 2 * xr * (k / (2 * n)); out.push(new THREE.Vector2(x, recessTopY(x, g))); }
    for (let k = n; k >= 0; k--) out.push(new THREE.Vector2(-right[k].x, right[k].y));
    return out;
  };

  // ---------------------------------------------------------------------------------------------- shut lines
  const shutLines = (): ShutLine[] => {
    const hy = P.noseStyle === 'hyper';
    const L: ShutLine[] = [
      { plane: 'side', pts: P.door, r: 0.04 },                                                                  // doors
      ...(hy ? [] : [{ plane: 'top', pts: P.frontLid, r: 0.07 } as ShutLine]),                                 // front lid
      // (the hypercar has no bumper seams, 2026-11-23: its references show one skin from the nose to the door, and a
      // 'side' line is drawn on every face turned more than a third sideways, so on its humps' inner slopes these two
      // drew as black slashes across the bonnet and the deck, from the owner's crop)
      ...(hy ? [] : [
        { plane: 'side', pts: [[ZF + 0.58, 0.45], [ZF + 0.46, 0.655]], seg: true } as ShutLine,                  // front bumper seams
        { plane: 'side', pts: [[ZR - 0.58, 0.47], [ZR - 0.32, 0.84]], seg: true } as ShutLine,                   // rear bumper seams
      ]),
      { plane: 'side', pts: [[1.0, 0.775], [1.12, 0.775], [1.12, 0.86], [1.0, 0.86]], r: 0.015, side: 1 },     // fuel filler / charge port
      // (the Rovente: the nose's lip, a crisp crease across the chin's top between its intakes, under the badge)
      ...(P.faceIntakes && FACE ? [{ plane: 'front', pts: [[-P.faceIntakes.q[0][0], lipY(0) - 0.009], [P.faceIntakes.q[0][0], lipY(0) - 0.009]], seg: true, side: -1 } as ShutLine] : []),
    ];
    if (P.handles === 'flush') {
      // flush handles: a slot in the door's upper rear corner, both sides
      const z1 = P.door[2][0] - 0.12, z0 = z1 - 0.2, y = P.door[2][1] - 0.13;
      L.push({ plane: 'side', pts: [[z0, y], [z1, y], [z1, y + 0.026], [z0, y + 0.026]], r: 0.012 });
    }
    // the engine lid (between the haunches, round the louvres or the rear screen)
    if (hy) { /* (the hypercar: no engine lid; the deck is open either side of the spine) */ }
    else if (P.tailStyle !== 'vela') L.push({ plane: 'top', pts: [[-0.47, RG.z0 - 0.04], [0.47, RG.z0 - 0.04], [0.47, ZR - 0.36], [-0.47, ZR - 0.36]], r: 0.06 });
    else L.push({ plane: 'top', pts: [[-0.55, RG.z1 + 0.06], [0.55, RG.z1 + 0.06], [0.55, ZR - 0.2], [-0.55, ZR - 0.2]], r: 0.06 });   // the boot
    return L;
  };

  // ---------------------------------------------------------------------------------------------- the skin
  const FOOT_END = [0.4, 0.85];   // (the Rovente: where the skin's columns leave the canopy's foot, behind the side window)
  function sec(z: number, nS: number, nT: number): V3[] {
    const [, dy] = ends(z), { Ws, Ys } = body.shoulder(z), y0 = Math.min(body.yStart(z), Ys - 0.02);
    const pts: [number, number][] = [];
    for (let i = 0; i < nS; i++) {
      const y = y0 + (Ys - y0) * (i / (nS - 1));
      pts.push([body.side(z, y), y0 + (y - y0) * (Ys - dy - y0) / (Ys - y0)]);
    }
    // the top: dense samples (the roll-off by angle, then across), resampled by arc length
    const dense: [number, number][] = [], xF = Ws - ROLL;
    for (let k = 0; k <= 16; k++) { const a = xF + ROLL * Math.cos((k / 16) * Math.PI / 2); dense.push([a, body.top(z, a)]); }
    const across = Array.from({ length: 180 }, (_, k) => xF * (1 - (k + 1) / 180));
    // (fangs, the Rovente: the canopy's wall stands almost upright on the deck, up to 5 cm of it between two of those samples: it is
    // read evenly by height too, or the columns land on a chord of it that steps in and out from station to station)
    const wall = P.fangs && z > ZC0 && z < ZC1;
    if (wall) { const gb = GB(z); for (let k = 0; k < 40; k++) across.push(gb * Math.pow(1 - (k / 40) ** 2, 1 / P.P)); across.push(gb + 0.0005); across.sort((a, b) => b - a); }
    for (const a of across) if (a < xF || !wall) dense.push([a, body.top(z, a)]);
    const cum = [0];
    for (let k = 1; k < dense.length; k++) cum.push(cum[k - 1] + Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1]));
    const L = cum[cum.length - 1];
    let kk = 0;
    // (fangs, the Rovente: the bonnet's folds each keep three columns of the skin a few millimetres apart from the nose to
    // the screen, so each is one crisp line and no saw-tooth; behind it the columns ease back to even ones)
    const pins: [number, number][] = [];   // column, arc length
    if (P.fangs && z < FOOT_END[1]) {
      // (from the screen's corner back they run along the canopy's foot, past the side window's rear corner, so the pillar and the
      // black under the glass stand on one smooth fold: let go beside the window, they crossed it at a slant, and the paint's edge
      // there, drawn on those slanted faces, stood up into the black in red spikes)
      const xr = z < ZC0 ? creaseX(z) : GB(z) + 0.002, i2 = Math.round(nT * 0.64), ease = sstep(-0.9, -0.5, z), foot = sstep(FOOT_END[0], FOOT_END[1], z);
      const at = (a: number) => { const k = dense.findIndex(([q]) => q <= a); return cum[k - 1] + (cum[k] - cum[k - 1]) * (dense[k - 1][0] - a) / (dense[k - 1][0] - dense[k][0]); };
      const pin = (i: number, a: number, e = ease) => pins.push([i, lerp(at(a), L * i / nT, e)]);
      for (const [i, a] of [[i2 - 1, xr + 0.003], [i2, xr], [i2 + 1, xr - 0.003]]) pin(i, a, foot);
      // (and two more a little way up the wall, taken from the roof's middle, which is glass: they round the pillar's foot)
      if (z >= ZC0) { const s1 = at(xr - 0.003), up = Math.max(foot, 1 - sstep(ZC0, ZC0 + 0.12, z)), s9 = L * (i2 + 1) / nT, even = (k: number) => lerp(lerp(s1, L, k / (nT - i2 - 1)), s9 + L * k / nT, foot); for (const [k, d] of [[1, 0.018], [2, 0.046]]) pins.push([i2 + 1 + k, lerp(s1 + d, even(k), up)]); }
      if (z < ZC0) { const im = Math.round(nT * 0.83), xm = innerX(z); for (const k of [-1, 0, 1]) pin(im + k, xm - 0.003 * k); }
      if (z < -0.5) pin(nT - 1, 0.003);
      pins.push([nT, L]);
    }
    let pi = 0, i0 = 0, s0 = 0;
    for (let i = 1; i <= nT; i++) {
      while (pi < pins.length && i > pins[pi][0]) { [i0, s0] = pins[pi]; pi++; }
      const s = !pins.length ? (i / nT) * L : s0 + ((i - i0) / (pins[pi][0] - i0)) * (pins[pi][1] - s0);
      while (kk < cum.length - 2 && cum[kk + 1] < s) kk++;
      const f = (s - cum[kk]) / Math.max(1e-9, cum[kk + 1] - cum[kk]);
      pts.push([dense[kk][0] + (dense[kk + 1][0] - dense[kk][0]) * f, dense[kk][1] + (dense[kk + 1][1] - dense[kk][1]) * f]);
    }
    const right = pts.map(([x, y]) => v3(x, y, z));
    const left = pts.slice(0, -1).reverse().map(([x, y]) => v3(-x, y, z));
    return [...right, ...left];
  }

  const buildBody = (kit: Kit, o: BodyOptions) => finish(buildBodySteps(kit, o));
  /** the same with places to leave it (onfoot/engine/slices.ts) */
  function* buildBodySteps(kit: Kit, o: BodyOptions): Steps {
    const high = o.q === 'high';
    const nS = P.skinS ? P.skinS[high ? 0 : 1] : high ? 18 : 11, nT = P.skinT ? P.skinT[high ? 0 : 1] : high ? 44 : 26;
    const prevWarp = kit.warp;
    kit.warp = warp;
    // stations along z: a base step, finer at the ends and either side of each arch's vertical cut
    const zset = new Set<number>();
    const step = high ? 0.028 : 0.05;
    for (let z = ZF; z <= ZR + 1e-6; z += step) zset.add(+z.toFixed(4));
    for (let k = 1; k <= 12; k++) { zset.add(+(ZF + 0.3 * (k / 12) ** 2).toFixed(4)); zset.add(+(ZR - 0.18 * (k / 12) ** 2).toFixed(4)); }
    for (const A of ARCHES) for (const s of [-1, 1]) { zset.add(+(A.z + s * (A.cut - 0.0015)).toFixed(4)); zset.add(+(A.z + s * (A.cut + 0.0015)).toFixed(4)); }
    if (INTAKE) for (let z = INTAKE.z1 - 0.06; z < INTAKE.z1 + 0.12; z += 0.012) zset.add(+z.toFixed(4));
    // (the hypercar's raked scoop: its ends cross the stations diagonally, so through each end the stations are
    // finer and evenly spaced, in place of the base ones)
    // (the Scarlatta's flank: fine through the channel's rear wall, where it closes ahead of the rear wheel)
    const SC = P.scallop, zones: [number, number][] = P.flank ? [[P.flank.depth[P.flank.depth.length - 1][0] - 0.2, P.flank.depth[P.flank.depth.length - 1][0] + 0.02]]
      : SC.rake ? [[SC.z0, SC.z1], [SC.e0, SC.e1]].map(([a, b]) => [a - SC.rake! * SC.h * 1.15, b + SC.rake! * SC.h * 1.15] as [number, number]) : [];
    for (const [a, b] of zones) {
      for (const z of [...zset]) if (z > a && z < b) zset.delete(z);
      const st = high ? 0.018 : 0.03, n = Math.ceil((b - a) / st);
      for (let k = 0; k <= n; k++) zset.add(+(a + (b - a) * (k / n)).toFixed(4));
    }
    // (the hypercar's face, M1b repair: fine, even stations through the recess step where the fangs meet it, in place
    // of the base ones, so the step's turn doesn't shade the fangs in facets)
    // (the hypercar's deck, the repair round: fine stations up its ramp from the cowl, so the skin's facets follow the
    // ramp and stay under the vents' wells laid on it)
    // (the free cars' hoods, the garage pass: their ramps are 1-3 cm over 10 cm with no vents on them, so they keep the
    // base stations and their triangles)
    if (DK && HUMPED) for (let z = DK.z[1] - 0.05; z <= DK.z[0] + 0.005; z += high ? 0.01 : 0.015) zset.add(+z.toFixed(4));
    if (P.faceStations) {
      const [a, b, sh, sp] = P.faceStations, st = high ? sh : sp, n = Math.ceil((b - a) / st);
      for (const z of [...zset]) if (z > ZF + a - 1e-6 && z < ZF + b + 1e-6) zset.delete(z);
      for (let k = 0; k <= n; k++) zset.add(+(ZF + a + (b - a) * (k / n)).toFixed(4));
    }
    zset.add(ZF); zset.add(ZR);
    const zs = [...zset].filter((z) => z >= ZF && z <= ZR).sort((a, b) => a - b);

    const rows = zs.map((z) => sec(z, nS, nT));
    yield;
    // (the Rovente: its nose's front face is part of the skin, rings drawn in from the first station, so the face's openings
    // are cut from one smooth piece)
    if (P.fangs) { const r0 = rows[0], yb = r0[0].y; for (const k of high ? [0.94, 0.8, 0.6, 0.35, 0.02] : [0.9, 0.55, 0.02]) rows.unshift(r0.map((q) => v3(q.x * k, yb + (q.y - yb) * k, q.z))); }
    const nj = rows[0].length, ni = rows.length;
    // the skin, minus the openings (glass, side intakes, louvres) and anything the clip drops
    const pos = new Float32Array(ni * nj * 3), uv = new Float32Array(ni * nj * 2);
    for (let i = 0; i < ni; i++) {
      let u = 0;
      for (let j = 0; j < nj; j++) {
        const p = rows[i][j], k = i * nj + j;
        if (j > 0) u += p.distanceTo(rows[i][j - 1]);
        pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; uv[k * 2] = u; uv[k * 2 + 1] = p.z;
      }
    }
    yield;
    const idx: number[] = [], cIdx: number[] = [], c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
    const glass = o.glass ?? true;
    // the hypercar's windscreen foot cut (below): its (s, t) on the glass's grid for a point (x, z), and the triangles
    // split on t = WS_TM, their new points (on the edges, between grid points) appended after the grid's
    const WS_CLIP = HUMPED && glass, WS_LEN = wsPoint(0, 0).distanceTo(wsPoint(0, 1)), WS_TM = 0.006 / WS_LEN, WS_TM2 = 0.022 / WS_LEN;
    const wsST = (x: number, z: number): [number, number] => {
      let t = (z - WS.zb) / (WS.zt - WS.zb), s2 = 0;
      for (let k = 0; k < 5; k++) { s2 = x / (WS.xb + (WS.xt - WS.xb) * clamp(t, 0, 1)); const zb = WS.zb + 0.03 * s2 * s2, zt = WS.zt + 0.025 * s2 * s2; t = (z - zb) / (zt - zb); }
      return [s2, t];
    };
    // (the Rovente's, 2026-12-28: cut along the glass's whole outline, WS_IN inside it under its black border: how far inside that line
    // a point is, in metres. Its pillars are narrower than the skin's grid, so quads left out whole poked through the border or left a hole)
    const WS_IN = 0.013, wsIn = (k: number) => { const x = pos[k * 3], [s, t] = wsST(x, pos[k * 3 + 2]); return Math.min(t * WS_LEN, (1 - t) * WS_LEN, (1 - Math.abs(s)) * (WS.xb + (WS.xt - WS.xb) * clamp(t, 0, 1))) - WS_IN; }, wsEdge = new Set<number>();
    const xPos: number[] = [], xUv: number[] = [], NG = ni * nj, xOf: number[][] = [];
    const P3 = (k: number) => k < NG ? [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], uv[k * 2], uv[k * 2 + 1]] : [xPos[(k - NG) * 3], xPos[(k - NG) * 3 + 1], xPos[(k - NG) * 3 + 2], xUv[(k - NG) * 2], xUv[(k - NG) * 2 + 1]];
    const mid = (ka: number, kb: number, fa: number, fb: number) => {
      const A = P3(ka), Bv = P3(kb), u = fa / (fa - fb);
      for (let m = 0; m < 3; m++) xPos.push(A[m] + (Bv[m] - A[m]) * u);
      for (let m = 3; m < 5; m++) xUv.push(A[m] + (Bv[m] - A[m]) * u);
      if (P.fangs) xOf.push([ka, kb, u]);
      return NG + xPos.length / 3 - 1;
    };
    // keep the part of triangle t (its indices, their f) where f < 0, in t's winding
    const clipTri = (t: number[], f: number[], out: number[]) => {
      const poly: number[] = [];
      for (let m = 0; m < 3; m++) {
        const a0 = t[m], a1 = t[(m + 1) % 3], f0 = f[m], f1 = f[(m + 1) % 3];
        if (f0 < 0) poly.push(a0);
        if ((f0 < 0) !== (f1 < 0)) poly.push(mid(a0, a1, f0, f1));
      }
      for (let m = 1; m + 1 < poly.length; m++) out.push(poly[0], poly[m], poly[m + 1]);
    };
    // (the Rovente's cuts: a triangle one runs through is split in four first where it is large, before it is cut, so the line is
    // fine whatever the skin's own grid; its new points take their normals from the uncut skin, xOf, so no fleck shows there)
    // (an edge is halved by what lies at its own two ends, so the triangles either side of it agree and no crack opens)
    // (min 0.017, for the bonnet's ducts and the slash: halved down to there, and wherever the line may lie between an edge's ends)
    const fineTri = (a: number, b: number, c2: number, f: (ax: number, y: number, z: number) => number, min = 0.034, depth = 0): void => {
      const t = [a, b, c2], q = t.map(P3), at = (v: number[]) => f(Math.abs(v[0]), v[1], v[2]), fs = q.map(at);
      const leaf = (r: number[]) => { if (min < 0.034 && r !== t && depth < 3) return fineTri(r[0], r[1], r[2], f, min, depth + 1); const g = r.map((k) => at(P3(k))); if (g.every((v) => v < 0)) idx.push(...r); else if (g.some((v) => v < 0)) clipTri(r, g, idx); };
      const m = [0, 1, 2].map((k) => {
        const l = (k + 1) % 3, len = Math.hypot(q[k][0] - q[l][0], q[k][1] - q[l][1], q[k][2] - q[l][2]);
        const near = min < 0.034 ? Math.max(0.006, len * 0.6) : 0.012;
        return len > min && Math.min(fs[k], fs[l]) < near && Math.max(fs[k], fs[l]) > -near ? mid(t[k], t[l], 1, -1) : -1;
      });
      const n = m.filter((v) => v >= 0).length;
      if (!n) leaf(t);
      else if (n === 3) { leaf([a, m[0], m[2]]); leaf([m[0], b, m[1]]); leaf([m[2], m[1], c2]); leaf([m[0], m[1], m[2]]); }
      else {
        // turned so that the one halved edge comes first, or the one whole edge last
        const k = n === 1 ? m.findIndex((v) => v >= 0) : (m.findIndex((v) => v < 0) + 1) % 3, [A, B, C] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], M = m[k];
        if (n === 1) { leaf([A, M, C]); leaf([M, B, C]); } else { const N = m[(k + 1) % 3]; leaf([M, B, N]); leaf([A, M, N]); leaf([A, N, C]); }
      }
    };
    yield;
    // (the side glass's opening, 2026-12-27: the paint ends along one line just inside the glass's outline, under its black
    // border. Whole quads were left out before, so along the raked pillar the paint ran in steps 3 to 4 cm into the glass, past
    // the border, 1 to 2 cm wide there: a saw-tooth in the window. Where an edge of the skin's grid crosses the line, the end
    // nearer to it slides along that edge onto it: no new points, and never more than half an edge, so nothing folds.
    // sgAt: each point's depth past the line, 0 on it; sgQuads: the quads it is read for)
    const sgAt = new Map<number, number>(), sgQuads = new Set<number>(), slide = new Map<number, [number, number]>();
    {
      const was = (k: number) => rows[Math.floor(k / nj)][k % nj];
      // (stay: the corners of the quads the windscreen, the rear screen and the glass roof leave out below. Where the paint between one of
      // those and the side glass is narrower than the grid, at the foot of the Rovente's pillar on the phone's body, such a corner slid
      // away from its own glass and left a hole of 3 cm (2026-12-28). It stays, and the line cuts the triangles there instead)
      const stay = new Set<number>(), quad = (q: number) => {
        const a = was(q), b = was(q + 1), cc = was(q + nj), d = was(q + nj + 1);
        c.copy(a).add(b).add(cc).add(d).multiplyScalar(0.25);
        n.crossVectors(e2.subVectors(b, cc), e1.subVectors(d, a)).normalize();
      };
      for (let q = 0; q < (ni - 1) * nj; q++) {
        if (q % nj === nj - 1) continue; quad(q);
        if (n.y > 0.25 && (inQuad([c.x, c.z], WS_Q, 0.022) || inQuad([c.x, c.z], RG_Q, 0.022) || (RF_Q && inQuad([c.x, c.z], RF_Q, 0.035)))) for (const k of [q, q + 1, q + nj, q + nj + 1]) stay.add(k);
      }
      for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
        const q = i * nj + j; quad(q);
        if (Math.abs(c.x) <= 0.3 || !inQuad([c.z, c.y], SG_Q, -0.05)) continue;
        // (the hypercar's: only on the canopy's flank, where its glass stands (flankX), not on the fender humps beside it)
        if (Math.abs(n.x) <= 0.2 || (HUMPED && Math.abs(c.x) >= body.flankX(c.z, c.y) + 0.03)) continue;
        sgQuads.add(q);
        for (const k of [q, q + 1, q + nj, q + nj + 1]) if (!sgAt.has(k)) sgAt.set(k, quadDepth(was(k).z, was(k).y, SG_Q) - SG_EDGE);
        for (const [k, l] of [[q, q + 1], [q, q + nj], [q + 1, q + nj], [q + 1, q + nj + 1], [q + nj, q + nj + 1]]) {
          const fk = sgAt.get(k)!, fl = sgAt.get(l)!; if (fk * fl >= 0) continue;
          // (halved to the true crossing: round a corner of the glass the depth does not run evenly along the edge)
          let lo = 0, hi = 1; const pk = was(k), pl = was(l);
          for (let m = 0; m < 24; m++) { const u = (lo + hi) / 2; if ((quadDepth(lerp(pk.z, pl.z, u), lerp(pk.y, pl.y, u), SG_Q) - SG_EDGE) * fk > 0) lo = u; else hi = u; }
          const u = lo, [from, to, by] = u <= 0.5 ? [k, l, u] : [l, k, 1 - u];
          if (!stay.has(from) && by < (slide.get(from)?.[1] ?? 1)) slide.set(from, [to, by]);
        }
      }
      for (const [k, [to, by]] of slide) {
        const p = was(k), q = was(to), du = p.distanceTo(q) * by * (Math.abs(to - k) === 1 ? to - k : 0);
        pos[k * 3] = lerp(p.x, q.x, by); pos[k * 3 + 1] = lerp(p.y, q.y, by); pos[k * 3 + 2] = lerp(p.z, q.z, by);
        uv[k * 2] += du; uv[k * 2 + 1] = pos[k * 3 + 2]; sgAt.set(k, 0);
      }
    }
    yield;
    for (let i = 0; i < ni - 1; i++, i % 24 || (yield)) for (let j = 0; j < nj - 1; j++) {
      const a = rows[i][j], b = rows[i][j + 1], cc = rows[i + 1][j], d = rows[i + 1][j + 1];
      c.copy(a).add(b).add(cc).add(d).multiplyScalar(0.25);
      e1.subVectors(d, a); e2.subVectors(b, cc); n.crossVectors(e2, e1).normalize();
      if (o.clip && !o.clip(c)) continue;
      // openings
      const ax = Math.abs(c.x);
      // (the Rovente's face, rovente-nose.ts: the nose cut along its front view's outline)
      if (P.fangs && c.z < -1.5) {
        const vent = n.y > 0.3 && ventCut(ax, c.z) > -0.06, face = faceCut(ax, c.y, c.z) > -0.15;   // (wide: a cell beside a halved one must halve the edge they share, or a hairline opens)
        if (vent || face) {
          const fine = high ? 0.033 : 0.034;
          const f = (x: number, y: number, z: number) => Math.max(vent ? ventCut(x, z) : -1, face ? faceCut(x, y, z) : -1);
          fineTri(i * nj + j, i * nj + j + 1, (i + 1) * nj + j, f, fine); fineTri(i * nj + j + 1, (i + 1) * nj + j + 1, (i + 1) * nj + j, f, fine);
          continue;
        }
      }
      const wsf = P.fangs && glass && n.y > 0.05 && c.z > WS.zb - 0.1 && c.z < WS.zt + 0.1 ? [i * nj + j, i * nj + j + 1, (i + 1) * nj + j, (i + 1) * nj + j + 1].map(wsIn) : null;
      if (wsf) { if (wsf.every((v) => v >= 0)) continue; } else if (WS_CLIP && n.y > 0.25) {
        // (the hypercar's windscreen opening, 2026-11-24: cut along the glass's own curved foot, not the straight quad
        // between its corners, which left a band of paint up to 5 cm deep under the glass's middle whose stepped edge
        // showed through the glass from the seat as a white saw-tooth along the cowl. The quads across the foot are
        // split on it, so the paint ends in a clean line 6 mm under the glass, behind the frit's 1 cm band)
        const [sc0, tc] = wsST(c.x, c.z), hwc = WS.xb + (WS.xt - WS.xb) * clamp(tc, 0, 1);
        if (Math.abs(sc0) < 1 - 0.022 / hwc && tc < 1 - WS_TM2 && tc > -0.2) {
          const q = [i * nj + j, i * nj + j + 1, (i + 1) * nj + j, (i + 1) * nj + j + 1], f = q.map((k) => wsST(pos[k * 3], pos[k * 3 + 2])[1] - WS_TM);
          if (f.every((v) => v >= 0)) continue;
          if (f.some((v) => v > 0)) { for (const [x0, x1, x2] of [[0, 1, 2], [1, 3, 2]]) clipTri([q[x0], q[x1], q[x2]], [f[x0], f[x1], f[x2]], idx); continue; }
        }
      } else if (n.y > 0.25 && inQuad([c.x, c.z], WS_Q, 0.022)) continue;
      if (n.y > 0.25 && inQuad([c.x, c.z], RG_Q, 0.022)) continue;
      if (RF_Q && n.y > 0.25 && inQuad([c.x, c.z], RF_Q, 0.035)) continue;
      const sgf = sgQuads.has(i * nj + j) ? [i * nj + j, i * nj + j + 1, (i + 1) * nj + j, (i + 1) * nj + j + 1].map((k) => sgAt.get(k)!) : null;
      if (sgf && sgf.every((v) => v >= 0)) continue;
      if (wsf && wsf.some((v) => v > 0)) {   // (on the windscreen's line, and on the pillar perhaps on the side glass's too)
        const q = [i * nj + j, i * nj + j + 1, (i + 1) * nj + j, (i + 1) * nj + j + 1], left: number[] = [];
        for (const k of q) wsEdge.add(k);
        for (const t of [[0, 1, 2], [1, 3, 2]]) clipTri(t.map((m) => q[m]), t.map((m) => wsf[m]), left);
        if (!sgf) idx.push(...left);
        else for (let m = 0; m < left.length; m += 3) { const t = left.slice(m, m + 3); clipTri(t, t.map((k) => { if (k < NG) return sgAt.get(k)!; const v = P3(k); return quadDepth(v[2], v[1], SG_Q) - SG_EDGE; }), idx); }
        continue;
      }
      if (INTAKE && Math.abs(n.x) > 0.3 && c.z > INTAKE.z0 + 0.012 && c.z < INTAKE.z1 - 0.012 && c.y > INTAKE.y0 + 0.012 && c.y < INTAKE.y1 - 0.012) continue;
      if (CORNER_Q && n.z < -0.15 && c.z < ZF + 0.7 && inQuad([ax, c.y], CORNER_Q, 0.008)) continue;
      if (LOUVRE && n.y > 0.3 && ax < LOUVRE.x - 0.012 && c.z > LOUVRE.z0 + 0.012 && c.z < LOUVRE.z1 - 0.012) continue;
      const ia = i * nj + j, ib = ia + 1, ic = ia + nj, id = ic + 1;
      // a carbon roof panel (Corsa): the canopy's top between the windscreen header and the rear screen
      const carbon = P.carbonRoof && n.y > 0.55 && c.z > WS.zt + 0.04 && c.z < RG.z0 - 0.03 && ax < GB(c.z) * 0.8 && c.y > 1.1;
      // two-tone (the hypercar): the skin ahead of the front wheels and behind the rears is carbon low down
      // (by row of the side, counted up from the sill, so the line runs smoothly along the body)
      const row = j < nS - 1 ? j : j >= nj - nS ? nj - 2 - j : 1e9;
      const low = LOWC && ((c.z < ARCHES[0].z - ARCHES[0].cut + 0.01 && row < Math.round(LOWC[0] * (nS - 1))) || (c.z > ARCHES[1].z + ARCHES[1].cut - 0.01 && row < Math.round(LOWC[1] * (nS - 1))) ||
        // (the hypercar's nose, judge round 1: ahead of NC.z the side-facing skin is carbon up to NC.share of the side,
        // so from the side the dark fin zone shows under a thin pearl lip and ends at the fender's upright front edge, as
        // in the references; the corners' forward faces, the fangs, stay pearl)
        (NC !== null && c.z < ZF + NC.z && Math.abs(n.x) > 0.25 && row < Math.round(NC.share * (nS - 1))));
      if (sgf && sgf.some((v) => v >= 0)) {   // (on the side glass's line: the triangles outside it)
        const q = [ia, ib, ic, id];
        for (const t of [[0, 1, 2], [1, 3, 2]]) if (t.some((m) => sgf[m] < 0)) {
          if (t.every((m) => sgf[m] <= 0)) (carbon || low ? cIdx : idx).push(...t.map((m) => q[m])); else clipTri(t.map((m) => q[m]), t.map((m) => sgf[m]), carbon || low ? cIdx : idx);
        }
        continue;
      }
      // through the scoop's diagonal ends (the hypercar), each quad is split along the diagonal that lies closer to
      // the surface: along the crease, not across it (a cross split shades the crease as a zigzag)
      if (zones.length && row < 1e8 && zones.some(([za, zb]) => c.z > za && c.z < zb)) {
        const yc = (a.y + b.y + cc.y + d.y) / 4, xt = body.side(c.z, yc);
        const ebc = Math.abs((Math.abs(b.x) + Math.abs(cc.x)) / 2 - xt), ead = Math.abs((Math.abs(a.x) + Math.abs(d.x)) / 2 - xt);
        if (ead < ebc) { (carbon || low ? cIdx : idx).push(ia, ib, id, ia, id, ic); continue; }
      }
      (carbon || low ? cIdx : idx).push(ia, ib, ic, ib, id, ic);
    }
    yield;
    const mkSkin = (ix: number[]) => {
      const skin = new THREE.BufferGeometry();
      const pAll = new Float32Array(pos.length + xPos.length); pAll.set(pos); pAll.set(xPos, pos.length);
      const uAll = new Float32Array(uv.length + xUv.length); uAll.set(uv); uAll.set(xUv, uv.length);
      skin.setAttribute('position', new THREE.BufferAttribute(pAll, 3));
      skin.setAttribute('uv', new THREE.BufferAttribute(uAll, 2));
      skin.setIndex(ix); skin.computeVertexNormals();
      if (P.fangs) {
        const whole = new THREE.BufferGeometry(), wi: number[] = [];
        for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) { const k = i * nj + j; wi.push(k, k + 1, k + nj, k + 1, k + nj + 1, k + nj); }
        whole.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); whole.setIndex(wi); whole.computeVertexNormals();
        const from = whole.attributes.normal, to = skin.attributes.normal;
        for (let k = 0; k < NG; k++) if (pos[k * 3 + 2] < -1.5) to.setXYZ(k, from.getX(k), from.getY(k), from.getZ(k));
      }
      // (along the side glass the points shade as the uncut skin there, so the pillar's shine runs on straight to its edge)
      const whole = new THREE.BufferGeometry(), wp = new Float32Array(NG * 3), wi: number[] = [], to = skin.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
      rows.forEach((row, i) => row.forEach((p, j) => p.toArray(wp, (i * nj + j) * 3)));
      for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) { const k = i * nj + j; wi.push(k, k + 1, k + nj, k + 1, k + nj + 1, k + nj); }
      whole.setAttribute('position', new THREE.BufferAttribute(wp, 3)); whole.setIndex(wi); whole.computeVertexNormals();
      const from = whole.attributes.normal;
      for (const k of sgAt.keys()) { v.fromBufferAttribute(from, k); const s = slide.get(k); if (s) v.lerp(w.fromBufferAttribute(from, s[0]), s[1]).normalize(); to.setXYZ(k, v.x, v.y, v.z); }
      for (const k of wsEdge) if (!sgAt.has(k)) to.setXYZ(k, from.getX(k), from.getY(k), from.getZ(k));
      xOf.forEach(([ka, kb, u], k) => { v.fromBufferAttribute(to, ka).lerp(w.fromBufferAttribute(to, kb), u).normalize(); to.setXYZ(NG + k, v.x, v.y, v.z); });
      return skin;
    };
    yield;
    {
      // normals from the whole skin (so the carbon roof's edge shades like the paint round it)
      const all = mkSkin([...idx, ...cIdx]);
      const paintG = all.clone(); paintG.setIndex(idx);
      kit.add('paint', paintG);
      if (cIdx.length) {
        const cg = all.clone(); cg.setIndex(cIdx); const cu = cg.attributes.uv as THREE.BufferAttribute, cp = cg.attributes.position, cn = cg.attributes.normal;
        // the weave in plan (the roof); the two-tone's sides and ends take it in their own planes
        for (let k = 0; k < cu.count; k++) {
          if (!LOWC) { cu.setXY(k, cp.getX(k), cp.getZ(k)); continue; }
          const sc = 1 / (P.noseStyle === 'hyper' ? 0.4 : 0.15);   // the same weave as the splitter and the skirts
          if (Math.abs(cn.getY(k)) > 0.6) cu.setXY(k, cp.getX(k) * sc, cp.getZ(k) * sc);
          else if (Math.abs(cn.getX(k)) > Math.abs(cn.getZ(k))) cu.setXY(k, cp.getZ(k) * sc, cp.getY(k) * sc);
          else cu.setXY(k, cp.getX(k) * sc, cp.getY(k) * sc);
        }
        kit.add('carbon', cg);
      }
    }

    const keep = (p: V3) => !o.clip || o.clip(p);
    // the nose and tail faces, with their openings
    const capShape = (z: number, notch: boolean) => {
      const r = sec(z, nS, nT), s = new THREE.Shape();
      s.moveTo(r[0].x, r[0].y);
      for (let j = 1; j < r.length; j++) s.lineTo(r[j].x, r[j].y);
      if (notch) { const w = DIFF, wt = P.diffuser.top ?? DIFF; s.lineTo(-w, YSILL); s.lineTo(-wt, P.diffuser.h); s.lineTo(wt, P.diffuser.h); s.lineTo(w, YSILL); }
      s.closePath();
      return s;
    };
    yield;
    const intakeF = roundPoly(P.noseIntake, 0.04);
    const M = P.rearMesh;
    const meshR = M ? roundRect(M.w, M.h, 0.04, 0, M.cy) : null;
    if (!P.fangs && keep(v3(0, 0.3, ZF))) {
      const s = capShape(ZF, false); s.holes.push(intakeF);
      const g = new THREE.ShapeGeometry(s, 6); g.rotateY(Math.PI); g.translate(0, 0, ZF);
      // (the Rovente's lower nose is red, lowCarbon[0] 0: its nose's cap in paint)
      const capC = LOWC && LOWC[0] > 0;
      kit.add(capC ? 'carbon' : 'paint', g, null, capC ? 0.15 : 1);
    }
    if (P.tailStyle !== 'rovente' && keep(v3(0, 0.3, ZR))) {
      const s = capShape(ZR, true);
      if (TRC) s.holes.push(new THREE.Path(tailRecessOutline(0)));
      else if (meshR) s.holes.push(meshR);
      const g = new THREE.ShapeGeometry(s, 6); g.translate(0, 0, ZR);
      kit.add('paint', g, null, 1);
    }

    // arch lips (the skin's edge turned in) and the wheel-well liners
    const hyperWell = P.noseStyle === 'hyper';
    yield;
    for (const A of ARCHES) {
      if (!keep(v3(0.9, 0.6, A.z))) continue;
      for (const sd of [1, -1]) {
        const lip: V3[][] = [];
        for (const z of zs) {
          const dz = Math.abs(z - A.z); if (dz > A.cut - 0.001) continue;
          const y = body.yStart(z), x = body.side(z, y) * sd;
          const dir = v3(0, A.yc - y, A.z - z).normalize();
          lip.push([v3(x, y, z), v3(x - sd * 0.04, y, z).addScaledVector(dir, 0.006)]);
        }
        // the vertical edges either side, from the sill to the arch
        const edge = (z: number, s2: number) => {
          const rowsE: V3[][] = [];
          for (let k = 0; k <= 8; k++) { const y = YSILL + (A.yc + Math.sqrt(Math.max(0, A.R * A.R - A.cut * A.cut)) - YSILL) * (k / 8), x = body.side(z, y) * sd; rowsE.push([v3(x, y, z), v3(x - sd * 0.04, y, z + s2 * 0.006)]); }
          return rowsE;
        };
        const add = (r: V3[][], flip: boolean) => kit.add('paint', gridGeo(r, { flip }), null, 1);
        add(lip, sd < 0);
        add(edge(A.z - A.cut, 1), sd < 0);
        add(edge(A.z + A.cut, -1), sd > 0);
        // (the hypercar, 2026-11-23: its round arch's liner stops at the sill, short of the arch's upright edges, so low
        // down ahead of and behind the wheel the well was open to the cabin, whose footwell's carpet and nappa showed
        // through the gap between the tyre and the arch from the side; a liner wall in each edge's plane, from the
        // edge's inner side to the well's inner wall, closes it)
        if (hyperWell) for (const [z, s2] of [[A.z - A.cut, 1], [A.z + A.cut, -1]] as [number, number][]) {
          const yT = A.yc + Math.sqrt(Math.max(0, A.R * A.R - A.cut * A.cut)) + 0.02, rowsW: V3[][] = [];
          for (let k = 0; k <= 4; k++) { const y = YSILL - 0.01 + (yT - YSILL + 0.01) * (k / 4); rowsW.push([v3(sd * (body.side(z, Math.max(y, YSILL)) - 0.035), y, z + s2 * 0.005), v3(sd * 0.47, y, z + s2 * 0.005)]); }
          for (const f of [false, true]) kit.add('liner', gridGeo(rowsW, { flip: f }), null, 0.2);
        }
        // liner: a partial cylinder round the wheel, open toward it
        const phc = Math.asin((YSILL - A.yc) / A.R), rowsL: V3[][] = [];
        for (let k = 0; k <= 24; k++) {
          const ph = phc + (Math.PI - 2 * phc) * (k / 24), z = A.z + Math.cos(ph) * (A.R + 0.004), y = A.yc + Math.sin(ph) * (A.R + 0.004);
          const xo = body.side(z, Math.max(YSILL, Math.min(y, 0.7))) - 0.03;
          // (the hypercar: its sunken bonnet runs lower than the well's top by the humps' inner sides, so the liner
          // stays under the skin there, or it stood up through the bonnet as a dark wall, seen from the seat too)
          const cap = (x: number, yy: number) => (hyperWell ? Math.min(yy, body.top(z, x) - 0.012) : yy);
          // (fangs, the Rovente: columns between, so only the liner's inner edge follows the bonnet down beside its ridge and
          // the rest stays clear of the turned tyre)
          rowsL.push((P.fangs && A.z < 0 ? [xo, 0.66, 0.6, 0.55, 0.51, 0.47] : [xo, 0.47]).map((x) => v3(sd * x, cap(x, y), z)));
        }
        kit.add('liner', gridGeo(rowsL, { flip: sd > 0 }), null, 0.2);
        // inner wall of the well
        const wall = new THREE.CircleGeometry(A.R + 0.004, 24, phc, Math.PI - 2 * phc); 
        // (the Rovente's front: the slice's open notch closed to a level edge at the sill, or its tip hung as a black corner ahead of the tyre)
        if (P.fangs && A.z < 0) wall.setIndex([...wall.index!.array, 0, 25, 1]);
        wall.rotateY(sd * Math.PI / 2); wall.translate(sd * 0.47, A.yc, A.z);
        // (capped 4 mm under the bonnet, 2026-11-23: at 12 mm the gap over its top, seen through the arch's top, showed
        // the footwell's nappa behind it on Ultra's hero camera)
        if (hyperWell) { const wp = wall.attributes.position; for (let k = 0; k < wp.count; k++) wp.setY(k, Math.min(wp.getY(k), body.top(wp.getZ(k), 0.47) - 0.004)); }
        kit.add('liner', wall, null, 0.2);
      }
    }
    // underside: the floor between the wheels and the sill bottoms
    if (keep(v3(0, 0.13, 0))) {
      const f0 = AXLE.zF - 0.55, f1 = P.diffuser.z0;
      const floor = new THREE.PlaneGeometry(1.4, f1 - f0); floor.rotateX(Math.PI / 2); floor.translate(0, YSILL + 0.005, (f0 + f1) / 2);
      kit.add('dark', floor, null, 0.5);
      for (const sd of [1, -1]) {
        const r: V3[][] = [];
        for (const z of zs) { if (body.yStart(z) > YSILL + 1e-4 || z < ZF + 0.2 || z > f1) { if (r.length > 1) { kit.add('dark', gridGeo(r, { flip: sd < 0 }), null, 0.5); } r.length = 0; continue; } r.push([v3(sd * body.side(z, YSILL), YSILL, z), v3(sd * 0.7, YSILL + 0.005, z)]); }
        if (r.length > 1) kit.add('dark', gridGeo(r, { flip: sd < 0 }), null, 0.5);
      }
    }

    yield;
    if (glass) buildGlass(kit, keep);
    yield;
    if (o.extras ?? true) yield* buildExtras(kit, keep, intakeF, meshR, sec(ZR, nS, nT), high, o.wipers ?? true);
    kit.warp = prevWarp;
    yield;
    if (o.mirrors ?? true) for (const sd of [1, -1] as const) mirrorParts(kit, sd, true);
  }

  // ---------------------------------------------------------------------------------------------- glass
  const windscreenRows = (ns: number, nt: number, off = 0) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= nt; i++) { const r: V3[] = []; for (let j = 0; j <= ns; j++) r.push(wsPoint(-1 + 2 * (j / ns), i / nt, off)); rows.push(r); }
    return rows;
  };
  const sideGlassRows = (side: 1 | -1, nu: number, nv: number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= nu; j++) r.push(sgPoint(j / nu, i / nv, side)); rows.push(r); }
    return rows;
  };
  const roofRows = (ns: number, nt: number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= nt; i++) { const r: V3[] = []; for (let j = 0; j <= ns; j++) r.push(rfPoint(-1 + 2 * (j / ns), i / nt)); rows.push(r); }
    return rows;
  };
  function buildGlass(kit: Kit, keep: (p: V3) => boolean) {
    if (keep(v3(0, 1, -0.6))) glassPanel(kit, windscreenRows(30, 18), 1, false);
    for (const sd of [1, -1] as const) if (keep(v3(sd * 0.8, 1, 0))) glassPanel(kit, sideGlassRows(sd, 24, 10), 1, sd < 0);
    if (keep(v3(0, 1.2, 0.6))) {
      const nt = Math.max(8, Math.round((RG.z1 - RG.z0) / 0.04)), rows: V3[][] = [];
      for (let i = 0; i <= nt; i++) { const r: V3[] = []; for (let j = 0; j <= 14; j++) r.push(rgPoint(-1 + 2 * (j / 14), i / nt)); rows.push(r); }
      glassPanel(kit, rows, 1, false);
    }
    if (RF && keep(v3(0, 1.3, 0.2))) glassPanel(kit, roofRows(16, 14), 1, false);
  }

  // ---------------------------------------------------------------------------------------------- door mirrors
  // a wedge-nosed pod on a blade from the door's top front corner; the glass faces back, flush in its rim
  const MS = P.mirrorScale ?? 1;
  const MIRROR = { at: v3(...P.mirrorAt), w: 0.205 * MS, h: 0.094 * MS, d: 0.12 * MS, glass: [0.172 * MS, 0.074 * MS] as [number, number] };
  // the headlamp beams' origin, right side (PlayerCar mirrors it): the blade's middle on the hypercar, set when its
  // lamps are built; the other cars keep the game's fixed lamp point
  const beamAt = v3(0.62, 0.55, -2.2);
  // this car's driver's eye (the hypercar's driver sits lower, further in and forward: car-shape seatOffset)
  const eye = EYE.clone().add(v3(...seatOffset(P)));
  // Each mirror is aimed for the driver, as a driver would set it: the glass's normal halves the angle between the
  // eye and the view it should show (straight back, so the inboard edge just shows the flank)
  const mirrorQ = (side: 1 | -1) => {
    const c = v3(side * MIRROR.at.x, MIRROR.at.y, MIRROR.at.z + MIRROR.d / 2);
    const view = v3(side * 0.05, -0.02, 1).normalize();
    const nn = eye.clone().sub(c).normalize().add(view).normalize();
    const x = v3(0, 1, 0).cross(nn).normalize(), y = nn.clone().cross(x);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, nn));
  };
  const mirrorGlassPlacement = (side: 1 | -1, inset = 0.006) => {
    const q = mirrorQ(side);
    const p = v3(0, 0, MIRROR.d / 2 - inset).applyQuaternion(q).add(v3(side * MIRROR.at.x, MIRROR.at.y, MIRROR.at.z));
    return { p, q };
  };
  // superellipse section of the housing at t (0 nose .. 1 back face)
  const podSection = (t: number, nn: number, side: 1 | -1): V3[] => {
    const s = Math.sqrt(1 - (1 - t) ** 2.2), out: V3[] = [];
    for (let j = 0; j < nn; j++) {
      const a = (j / nn) * Math.PI * 2, cc = Math.cos(a), sn = Math.sin(a);
      const x = Math.sign(cc) * Math.pow(Math.abs(cc), 2 / 3.2) * MIRROR.w / 2 * s, y = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / 3.2) * MIRROR.h / 2 * s;
      out.push(v3(side * x * (1 - 0.08 * Math.max(0, cc)), y * (y < 0 ? 0.85 : 1), -MIRROR.d / 2 + MIRROR.d * t));
    }
    return out;
  };
  // (the hypercar's housing and stalk in gloss black, judge round 2: in its 'high' carbon, a light grey twill, they read
  // as polished silver from above; the references' mirrors are black)
  function mirrorParts(kit: Kit, side: 1 | -1, withGlass: boolean, housingKey = P.id === 'oc-hyper' ? 'trim' : P.id === 'rossini-corsa' ? 'carbon' : 'mirrorPaint') {
    const q = mirrorQ(side), c = v3(side * MIRROR.at.x, MIRROR.at.y, MIRROR.at.z);
    const m = new THREE.Matrix4().compose(c, q, v3(1, 1, 1));
    const rows: V3[][] = [];
    for (let i = 0; i <= 10; i++) rows.push(podSection(i / 10, 40, side));
    // (every car's shell faces out, 2026-12-27. All but the Rovente's faced in: from ahead you looked through one mirror as
    // through an empty ring, and into the other's black back)
    kit.add(housingKey, gridGeo(rows, { closeU: true, flip: side > 0 }), m, housingKey === 'carbon' ? 0.06 : 0.3);
    // the back: a black rim, then the glass a few mm in
    const back = podSection(1, 40, side), inner = back.map((p) => v3(p.x * 0.9, p.y * 0.86, p.z - 0.0085));   // (sloping in to the back behind the glass: no slit between them)
    kit.add('trim', gridGeo([back, inner], { closeU: true, flip: side > 0 }), m, 0.1);
    const cup = new THREE.ShapeGeometry(new THREE.Shape(back.map((p) => new THREE.Vector2(p.x * 0.985, p.y * 0.985))), 1);
    // (a shape's face always looks along +z, whichever way round its outline goes: turned over on one side of the car it
    // left a gap round that mirror's glass that you saw the road through. It reaches the housing's wall, close
    // behind the glass)
    cup.translate(0, 0, MIRROR.d / 2 - 0.008);
    kit.add('dark', cup, m, 0.1);
    if (withGlass) { const g = new THREE.PlaneGeometry(MIRROR.glass[0], MIRROR.glass[1]), c4 = g.attributes.position; for (const i of [2, 3]) c4.setXY(i, c4.getX(i) * 0.8, c4.getY(i) * 0.9);   /* (its lower corners in: they stood out through the housing) */ const gp = mirrorGlassPlacement(side); g.applyQuaternion(gp.q); g.translate(gp.p.x, gp.p.y, gp.p.z); kit.add('mirror', g, null, 0.2); }
    // the stalk to the door: a thin body-coloured aerofoil (about 70 mm chord, 14 mm thick) that rises out of the
    // door's shoulder, below the side glass, and flares at both ends
    const A = MIRROR.at, path: V3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, e = t * t * (3 - 2 * t);
      const L = P.mirrorStalk ?? 1;   // (the hypercar: a longer stalk, judge round 1)
      path.push(v3(side * (A.x - 0.143 * L + 0.118 * t * (L > 1 ? 1 + (L - 1) * 0.8 : 1)), A.y - 0.147 * L + 0.132 * e * (L > 1 ? 1 + (L - 1) * 0.9 : 1), A.z + 0.032 - 0.022 * t));
    }
    const flare = (i: number) => 1 + 0.35 * Math.max(0, 1 - i / 2) + 0.25 * Math.max(0, (i - 6) / 2);
    kit.add(housingKey, tubeGeo(path, (i) => 0.0068 * flare(i), 10, { rb: (i) => 0.034 * flare(i), up: v3(0, 1, 0) }), null, 0.1);
  }

  // ---------------------------------------------------------------------------------------------- vents
  // An applied vent on a top surface (bonnet, front fenders): a dark well a hair proud of the paint, a raised frame
  // and angled blades, so it never opens a hole in the skin. Region in top view: x0..x1 (signed), z0..z1.
  // tf (the hypercar's centre vent): the outline's width at z0 as a share of its width at z1 (a trapezoid narrowing
  // toward the nose, about its own centre line); slatKey: the blades' material (the hypercar's satin 'slat')
  function topVent(kit: Kit, x0: number, x1: number, z0: number, z1: number, n: number, frameKey = 'carbon', tf = 1, slatKey = 'trim') {
    const Y = (x: number, z: number) => body.top(z, Math.abs(x));
    const xm = (x0 + x1) / 2, W = (z: number) => tf + (1 - tf) * clamp((z - z0) / (z1 - z0), 0, 1);
    const X = (x: number, z: number) => xm + (x - xm) * W(z);
    const nx = 10, nz = slatKey === 'slat' ? 36 : 12, well: V3[][] = [];   // (the hypercar's: 36 rows, so the well follows its deck's ramp, the repair round)
    for (let i = 0; i <= nz; i++) { const z = z0 + (z1 - z0) * (i / nz), r: V3[] = []; for (let j = 0; j <= nx; j++) { const x = X(x0 + (x1 - x0) * (j / nx), z); r.push(v3(x, Y(x, z) + 0.002, z)); } well.push(r); }
    // (the hypercar's, 2026-11-23: the well in the scoop's dark, drawn a few depth steps nearer, so the skin's flat
    // facets, which stand over its curved well in the sunken bonnet's hollow, no longer tear through its edges)
    // (round 4, front.png: the centre vent reads as a black well crossed by a few bold carbon slats and a centre rib;
    // the well in the darker satin 'slat' (which draws a few depth steps nearer, like the scoop), the slats in carbon)
    const sk = slatKey === 'slat';
    // (the car graphics pass, 2026-12-07: the hypercar's wells carry a fine dark mesh, the owner's sightline guide, mapped
    // flat in metres across x and z so its cells keep their size up the deck's ramp; car.ts 'slat')
    const wg = gridGeo(well, { flip: false });
    if (sk) { const pa = wg.attributes.position, ua = wg.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < pa.count; k++) ua.setXY(k, pa.getX(k), pa.getZ(k)); }
    kit.add(sk ? 'slat' : 'dark', wg, null, sk ? 'keep' : 0.2);
    // the frame: a 14 mm band round the outline, 4 mm proud, with an inner wall down to the well
    const ring = (grow: number, lift: number) => {
      const r: V3[] = [], k = slatKey === 'slat' ? 24 : 8;
      const P2 = (x: number, z: number) => { const xx = tf === 1 ? x : xm + (x - xm) * W(z) + Math.sign(x - xm) * grow * (1 - W(z)); return v3(xx, Y(xx, z) + lift, z); };
      const a0 = x0 - grow, a1 = x1 + grow, b0 = z0 - grow, b1 = z1 + grow;
      for (let j = 0; j < k; j++) r.push(P2(a0 + (a1 - a0) * j / k, b0));
      for (let j = 0; j < k; j++) r.push(P2(a1, b0 + (b1 - b0) * j / k));
      for (let j = 0; j < k; j++) r.push(P2(a1 - (a1 - a0) * j / k, b1));
      for (let j = 0; j < k; j++) r.push(P2(a0, b1 - (b1 - b0) * j / k));
      return r;
    };
    // (the hypercar's frame in 'louvreFrame', its blades and rib in 'louvre': both a step nearer than the well, car.ts)
    kit.add(sk ? 'louvreFrame' : frameKey, gridGeo([ring(0.016, 0.0015), ring(0.006, 0.0045), ring(0, 0.0045), ring(0, 0.002)], { closeU: true, flip: true }), null, 0.06);
    // blades across x, leaning back, their tops just under the frame's lip
    // (the hypercar's, the polish round: horizontal louvres that rise toward the rear, front edge 2 mm and rear edge
    // 8 mm over the well, so their faces turn up toward the driver and the front and read as bars, not edge-on dots)
    const nb = tf === 1 ? 8 : 16;
    for (let b = 0; b < n; b++) {
      const z = z0 + (z1 - z0) * ((b + 0.5) / n), r0: V3[] = [], r1: V3[] = [];
      for (let j = 0; j <= nb; j++) { const x = X(x0 + 0.004 + (x1 - x0 - 0.008) * (j / nb), z); r0.push(v3(x, Y(x, z) + (sk ? 0.003 : 0.004), z - (sk ? 0.018 : 0.012))); r1.push(v3(x, Y(x, z) + (sk ? 0.0085 : 0.002), z + (sk ? 0.02 : 0.016))); }
      kit.add(sk ? 'louvre' : slatKey, gridGeo([r0, r1], { flip: false }), null, sk ? 0.4 : 0.2);
    }
    if (sk && x0 < 0 && x1 > 0) {
      // the centre rib, front to back over the slats (a vent across the centre line only)
      const r0: V3[] = [], r1: V3[] = [];
      for (let i = 0; i <= 8; i++) { const z = z0 + (z1 - z0) * (i / 8); r0.push(v3(xm - 0.008, Y(xm, z) + 0.009, z)); r1.push(v3(xm + 0.008, Y(xm, z) + 0.009, z)); }
      kit.add('louvreFrame', gridGeo([r0, r1], { flip: true }), null, 0.4);
    }
  }

  // the same as a quad on the top surface (x, z: inner-front, outer-front, outer-rear, inner-rear, for the right side;
  // sd = -1 mirrors it), the blades across its length, with a slight inward bow (the hypercar's cowl vents)
  function topVentQ(kit: Kit, Q: [number, number][], sd: 1 | -1, n: number, frameKey = 'carbon', slatKey = 'trim') {
    const at = (u: number, v: number, lift: number) => {
      const ax = Q[0][0] + (Q[1][0] - Q[0][0]) * u, az = Q[0][1] + (Q[1][1] - Q[0][1]) * u;
      const bx = Q[3][0] + (Q[2][0] - Q[3][0]) * u, bz = Q[3][1] + (Q[2][1] - Q[3][1]) * u;
      const x = ax + (bx - ax) * v - 0.03 * Math.sin(Math.PI * v), z = az + (bz - az) * v;
      return v3(sd * x, body.top(z, Math.abs(x)), z).addScaledVector(body.topNormal(sd * x, z), lift);
    };
    const fl = sd < 0;
    const grid = (lift: number, nu: number, nv: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
      const rr: V3[][] = [];
      for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= nu; j++) r.push(at(u0 + (u1 - u0) * (j / nu), v0 + (v1 - v0) * (i / nv), lift)); rr.push(r); }
      return rr;
    };
    kit.add(slatKey === 'slat' ? 'scoop' : 'dark', gridGeo(grid(0.003, 6, 16), { flip: fl }), null, 0.2);
    // the frame: a band round the outline, proud of the paint, with an inner lip
    const ring = (g: number, lift: number) => {
      const r: V3[] = [], k = 6, kv = 16, a0 = -g * 6, a1 = 1 + g * 6, b0 = -g, b1 = 1 + g;
      for (let j = 0; j < k; j++) r.push(at(a0 + (a1 - a0) * (j / k), b0, lift));
      for (let j = 0; j < kv; j++) r.push(at(a1, b0 + (b1 - b0) * (j / kv), lift));
      for (let j = 0; j < k; j++) r.push(at(a1 - (a1 - a0) * (j / k), b1, lift));
      for (let j = 0; j < kv; j++) r.push(at(a0, b1 - (b1 - b0) * (j / kv), lift));
      return r;
    };
    const sk = slatKey === 'slat';
    kit.add(sk ? 'louvreFrame' : frameKey, gridGeo([ring(0.025, 0.002), ring(0.012, 0.0055), ring(0, 0.0055), ring(0, 0.003)], { closeU: true, flip: !fl }), null, 0.06);
    // blades across the vent, leaning back
    // (the hypercar's in 'louvre', a step nearer than the well: they had the well's own offset, 0.5-2.5 mm over it,
    // and from the seat the two interleaved)
    for (let b = 0; b < n; b++) {
      const v = (b + 0.5) / n, r0: V3[] = [], r1: V3[] = [];
      for (let j = 0; j <= 6; j++) { const u = 0.04 + 0.92 * (j / 6); r0.push(at(u, v - 0.018, 0.0055)); r1.push(at(u, v + 0.03, sk ? 0.0045 : 0.0035)); }
      kit.add(sk ? 'louvre' : slatKey, gridGeo([r0, r1], { flip: fl }), null, 0.2);
    }
  }

  // ---------------------------------------------------------------------------------------------- lamps, grilles, aero
  function* buildExtras(kit: Kit, keep: (p: V3) => boolean, intakeF: THREE.Shape, meshR: THREE.Shape | null, tailSec: V3[], high = true, wipers = true): Steps {
    fronts = new Map();
    const HEAD = P.head;
    const hyper = P.noseStyle === 'hyper', racy = P.noseStyle === 'corsa' || hyper;   // carbon frames and trims
    // (the hypercar's carbon, judge round 2: one weave scale on every part, box-mapped 0.4 m a UV unit, so its 5 cm map
    // tile (car.ts) lays a 2 cm texture with a twill that reads at the owner's cameras; its parts had seven scales, from
    // a 3 mm weave on the splitter to one in metres on the wing)
    const CU = (s: number | 'keep'): number | 'keep' => (hyper ? 0.4 : s);
    // an LED strip (the hypercar's ice blue): a ribbon w wide centred on the path, facing nrm(i), lifted off the
    // surface; u runs along it, v across it (the LED map's core and halo). key: the turn signals' amber overlays
    // ('sigL', 'sigR') use the same ribbon under their own keys
    const ledStrip = (pts: V3[], nrm: (i: number) => V3, w: number, lift = 0.0015, key = 'led', taper = false) => {
      if (!P.led || pts.length < 2) return;
      const rows: V3[][] = [];
      for (let i = 0; i < pts.length; i++) {
        const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), n = nrm(i);
        const sd = n.clone().cross(t).normalize().multiplyScalar(taper && (i === 0 || i === pts.length - 1) ? w * .08 : w / 2), c = pts[i].clone().addScaledVector(n, lift);
        rows.push([c.clone().sub(sd), c.clone().add(sd)]);
      }
      let g = gridGeo(rows, { flip: false });
      const gn = g.attributes.normal, n0 = nrm(0);
      if (gn.getX(0) * n0.x + gn.getY(0) * n0.y + gn.getZ(0) * n0.z < 0) g = gridGeo(rows, { flip: true });
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < rows.length; i++) for (let j = 0; j < 2; j++) uv.setXY(i * 2 + j, i / (rows.length - 1), j);
      // each vertex's half-width vector from the centre line (car-mats led: a minimum width on screen)
      const ac = new Float32Array(rows.length * 6);
      for (let i = 0; i < rows.length; i++) { const h = rows[i][1].clone().sub(rows[i][0]).multiplyScalar(0.5); ac.set([-h.x, -h.y, -h.z, h.x, h.y, h.z], i * 6); }
      g.setAttribute('across', new THREE.BufferAttribute(ac, 3));
      kit.add(key, g);
    };
    yield;
    // the Rovente's headlamps (headBlocks, the owner's sheet): on each fender pod's front a dark rounded housing laid on the
    // skin (gloss black, a fan of rings from its centre to its outline, so it follows the curve), two warm-white blocks
    // standing a few millimetres over it (the lamp material: they light at night, PlayerCar.setHeadlights), and the turn
    // signal along the housing's lower edge (amber, shown by PlayerCar when it blinks). PlayerCar's beams start from the
    // upper block.
    // (the Rovente: a black strip under the skin's edge at the screen's foot: from the seat one looked over the dash through
    // that slit and under the bonnet to the road)
    if (P.fangs && keep(v3(0, 0.6, WS.zb))) for (const flip of [false, true]) {
      const g = gridGeo([[0.012, 0.003], [-0.004, 0.03], [-0.03, 0.075]].map(([t, d]) => Array.from({ length: 25 }, (_, i) => { const [x, z] = wsXZ(-1.04 + 2.08 * i / 24, t); return v3(x, body.top(z, Math.abs(x)) - d, z); })), { flip }), q = g.attributes.normal;
      for (let c = 0; c < q.count; c++) q.setXYZ(c, 0, 0.05, 0.999);
      kit.add('rubber', g, null, 0.24);
    }
    yield;
    if (P.fangs) {
      if (keep(v3(0, 0.3, ZF))) kit.rigid(() => faceFoot(kit, (ax, y) => { const q = frontSkin(ax, Math.max(y, 0.086), 0); warp(q); return q.z; }, body.side, v3(0, ARCHES[0].yc, ARCHES[0].z), ARCHES[0].z - ARCHES[0].cut, high));
      if (keep(v3(0, 0.3, ZF))) kit.rigid(() => roventeNose(kit, (ax, y) => { const q = frontSkin(ax, y, 0); warp(q); return q.z; }, (ax, z) => { const q = v3(ax, body.top(z, ax), z); warp(q); return q; }, high, ledStrip, beamAt, v3(ARCHES[0].R + 0.018, ARCHES[0].yc, ARCHES[0].z)));
    }
    else if (P.headBlocks) { if (keep(v3(0.6, 0.6, ZF + 0.3))) for (const sd of [1, -1]) {
      const H = P.headBlocks, off = high ? 0.005 : 0.008, NO = high ? 48 : 28, NR = high ? 7 : 4, [cx, cy] = H.c, hw = H.w / 2, hh = H.h / 2;
      // the outline, counter-clockwise from the outer side's middle in (|x|, y): a rounded rectangle whose upper part leans
      // in by `lean` at the top
      const outline: [number, number][] = [];
      const corners: [number, number, number][] = [[hw - H.r, hh - H.r, 0], [-hw + H.r, hh - H.r, Math.PI / 2], [-hw + H.r, -hh + H.r, Math.PI], [hw - H.r, -hh + H.r, Math.PI * 1.5]];
      for (let k = 0; k < NO; k++) {
        const t = k / NO, q = Math.floor(t * 4), f = t * 4 - q, [ux, uy, a0] = corners[q], a = a0 + f * Math.PI / 2;
        const u = ux + H.r * Math.cos(a), v = uy + H.r * Math.sin(a);
        outline.push([cx + u - H.lean * (v / H.h + 0.5) * (u > 0 ? 1 : 0.3), cy + v]);
      }
      // (cars pass 2: tilt, the housing turned about its centre, its outer end up by that many radians)
      if (H.tilt) { const c = Math.cos(H.tilt), s = Math.sin(H.tilt); for (const o of outline) { const dx = o[0] - cx, dy = o[1] - cy; o[0] = cx + dx * c - dy * s; o[1] = cy + dx * s + dy * c; } }
      const at = (ax: number, y: number, o: number, n?: V3) => frontSkin(sd * ax, y, o, n);
      const rows: V3[][] = [];
      for (let j = 0; j <= NR; j++) { yield; const f = j / NR; rows.push(outline.map(([x, y]) => at(cx + (x - cx) * f, cy + (y - cy) * f, off))); }
      const nC = v3(0, 0, -1); at(cx, cy, 0, nC);
      const facing = (g: THREE.BufferGeometry, k: number) => { const n = g.attributes.normal as THREE.BufferAttribute; return n.getX(k) * nC.x + n.getY(k) * nC.y + n.getZ(k) * nC.z; };
      let hg = gridGeo(rows, { closeU: true });
      if (facing(hg, (NR + 1) * (NO + 1) - 3) < 0) hg = gridGeo(rows, { closeU: true, flip: true });
      kit.add('trim', hg, null, 0.05);
      // the blocks: slanted parallelograms (their tops `slant` further out), 3 mm over the housing, mapped 0..1 on the lamp's map
      for (const [b, [bx, by, bw, bh]] of H.blocks.entries()) {
        yield;
        const br: V3[][] = [], nu = high ? 12 : 6;
        for (let i = 0; i <= 2; i++) {
          const v = i / 2, r: V3[] = [];
          for (let k = 0; k <= nu; k++) { const u = k / nu; r.push(at(bx - bw / 2 + bw * u + H.slant * (v - 0.5), by - bh / 2 + bh * v, off + 0.003)); }
          br.push(r);
        }
        let g = gridGeo(br, {});
        if (facing(g, nu) < 0) g = gridGeo(br, { flip: true });
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i <= 2; i++) for (let k = 0; k <= nu; k++) uv.setXY(i * (nu + 1) + k, k / nu, i / 2);
        kit.add('lamp', g);
        if (sd > 0 && b === 0) { const c = at(bx, by, off + 0.003); beamAt.set(c.x, c.y, c.z - 0.03); beamAt.z += vShift(beamAt.x, beamAt.z); }
      }
      // (cars pass 2, the Folata's and the Tempesta's own lamps) dots: round lit lenses [|x|, y, r], a fan of rings, the
      // lamp map's core at the centre and its edge at the rim; strokes: lit ribbons along a polyline in the front view,
      // w[0] wide at its first point to w[1] at its last (mitred at the bends), the map's core band along the middle and
      // its edges at the sides. Both 3 mm over the housing; PlayerCar's beams start from the first of them when there are
      // no blocks.
      const lit = off + 0.003;
      for (const [b, [dx, dy, dr]] of (H.dots ?? []).entries()) {
        yield;
        const nu = high ? 32 : 18, nr = 3, dRows: V3[][] = [];
        for (let i = 0; i <= nr; i++) { const f = i / nr, r: V3[] = []; for (let k = 0; k < nu; k++) { const a = (k / nu) * Math.PI * 2; r.push(at(dx + dr * f * Math.cos(a), dy + dr * f * Math.sin(a), lit)); } dRows.push(r); }
        let g = gridGeo(dRows, { closeU: true });
        if (facing(g, (nr + 1) * (nu + 1) - 3) < 0) g = gridGeo(dRows, { closeU: true, flip: true });
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i <= nr; i++) for (let k = 0; k <= nu; k++) uv.setXY(i * (nu + 1) + k, k / nu, 0.5 - 0.48 * (i / nr));
        kit.add('lamp', g);
        if (sd > 0 && b === 0 && !H.blocks.length) { const c = at(dx, dy, lit); beamAt.set(c.x, c.y, c.z - 0.03); beamAt.z += vShift(beamAt.x, beamAt.z); }
      }
      for (const [b, st] of (H.strokes ?? []).entries()) {
        yield;
        // the path resampled every 1 cm (2 cm on phone), keeping its corners; each point's mitred normal in the front view
        const seg = high ? 0.01 : 0.02, pts: [number, number][] = [], corner: boolean[] = [];
        for (let i = 0; i < st.p.length - 1; i++) {
          const [x0, y0] = st.p[i], [x1, y1] = st.p[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / seg));
          for (let k = 0; k < n; k++) { pts.push([x0 + (x1 - x0) * (k / n), y0 + (y1 - y0) * (k / n)]); corner.push(k === 0 && i > 0); }
        }
        pts.push(st.p[st.p.length - 1]); corner.push(false);
        const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const L = cum[cum.length - 1], A: V3[] = [], B: V3[] = [];
        const dir = (i: number, j: number) => { const x = pts[j][0] - pts[i][0], y = pts[j][1] - pts[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
        for (let i = 0; i < pts.length; i++) {
          if (i % 8 === 0) yield;
          const din = dir(Math.max(0, i - 1), Math.max(1, i)), dout = dir(Math.min(i, pts.length - 2), Math.min(i + 1, pts.length - 1));
          let nx = -(din[1] + dout[1]), ny = din[0] + dout[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const miter = corner[i] ? 1 / Math.max(0.35, nx * -dout[1] + ny * dout[0]) : 1;
          const w = (st.w[0] + (st.w[1] - st.w[0]) * (cum[i] / L)) / 2 * miter;
          A.push(at(pts[i][0] + nx * w, pts[i][1] + ny * w, lit)); B.push(at(pts[i][0] - nx * w, pts[i][1] - ny * w, lit));
        }
        let g = gridGeo([A, B]);
        if (facing(g, 1) < 0) g = gridGeo([A, B], { flip: true });
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < pts.length; i++) { uv.setXY(i, cum[i] / L, 0); uv.setXY(pts.length + i, cum[i] / L, 1); }
        kit.add('lamp', g);
        if (sd > 0 && b === 0 && !H.blocks.length && !H.dots?.length) { const m = pts[Math.floor(pts.length / 2)], c = at(m[0], m[1], lit); beamAt.set(c.x, c.y, c.z - 0.03); beamAt.z += vShift(beamAt.x, beamAt.z); }
      }
      // the turn signal: an amber line just inside the housing's lower edge, under the lower block
      const sp: V3[] = [], sn: V3[] = [];
      for (let k = 0; k <= 10; k++) { const n = v3(0, 0, -1), ax = cx - hw * 0.62 + hw * 1.24 * (k / 10), p = at(ax - H.lean * 0.1, cy - hh + 0.024, off + 0.002, n); sp.push(p); sn.push(n); }
      ledStrip(sp, (i) => sn[i], 0.012, 0.001, sd < 0 ? 'sigL' : 'sigR');
    } }
    // the hypercar's blades (M2): a lit face standing on the nose along the head quad's swept front edge round the
    // fender's corner (from blade.x0 along the black lower nose's top edge first, when set), narrowing to a point at
    // its inner tip; over it a dark lamp socket (the smoked lens, the module at its outer end) runs back to the skin,
    // rising blade.socket metres in the FRONT view. All in the lamp material (face and lens are two bands of its map),
    // with a gloss-black cap at each end. PlayerCar's beams start from beamAt.
    else if (P.blade && keep(v3(0.6, 0.6, ZF + 0.3))) for (const sd of [1, -1]) {
      const BL = P.blade, xh = HEAD[0][0], xo = HEAD[1][0], yh = body.top(HEAD[0][1], xh);
      // the foot in plan: dense, then resampled by length
      const foot: [number, number][] = [];
      if (BL.x0 !== undefined && BL.x0 < xh - 0.01) for (let k = 0; k < 30; k++) {
        const x0 = BL.x0, y0 = BL.y0 ?? yh, x = x0 + (xh - x0) * (k / 30), y = y0 + (yh - y0) * (k / 30);
        let lo = ZF, hi = HEAD[0][1] + 0.05;
        for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (body.top(m, x) < y) lo = m; else hi = m; }
        foot.push([x, (lo + hi) / 2]);
      }
      foot.push([xh, HEAD[0][1]]);
      for (let k = 1; k <= 40; k++) {
        const u = k / 40, sw = P.bladeSweep ?? 0, z = HEAD[0][1] + (HEAD[1][1] - HEAD[0][1]) * u + sw * u * u * u;
        foot.push([Math.min(xh + (xo - xh) * u, body.shoulder(z).Ws - 0.01), z]);
      }
      const cum = [0];
      for (let k = 1; k < foot.length; k++) cum.push(cum[k - 1] + Math.hypot(foot[k][0] - foot[k - 1][0], foot[k][1] - foot[k - 1][1]));
      const L = cum[cum.length - 1], N = high ? 44 : 26, at = (d: number): [number, number] => {
        let k = 1; while (k < cum.length - 1 && cum[k] < d) k++;
        const t = (d - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
        return [foot[k - 1][0] + (foot[k][0] - foot[k - 1][0]) * t, foot[k - 1][1] + (foot[k][1] - foot[k - 1][1]) * t];
      };
      const F: V3[] = [], T: V3[] = [], S: V3[] = [], us: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, [x, z] = at(L * u), [xa, za] = at(L * Math.max(0, u - 0.01)), [xb, zb] = at(L * Math.min(1, u + 0.01));
        let tx = xb - xa, tz = zb - za; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;                                      // across the blade in plan: back and in
        const f = v3(sd * x, body.top(z, x), z).addScaledVector(body.topNormal(sd * x, z), high ? 0.004 : 0.006);
        // (the face narrows to a point at the inner tip: its top edge comes down over the first blade.tip of its length)
        const t = f.clone().add(v3(0, BL.h * (BL.tip ? 0.25 + 0.75 * sstep(0, BL.tip, u) : 1), 0));
        // the socket's back edge: on along the plan normal until the skin stands blade.socket over the face's top
        const rise = BL.socket[0] + (BL.socket[1] - BL.socket[0]) * Math.pow(u, 1.4);
        // (and no deeper in plan than 2 cm at the tip to 24 cm at the outer end, so the lens tapers to a point at the
        // tip, as on the sheet, and stays a slash, not a panel, where the skin behind it is nearly flat)
        let d = 0.004, sx = x, sz = z;
        for (const dmax = 0.02 + 0.22 * Math.pow(u, 1.3); d < dmax; d += 0.003) { sx = x + nx * d; sz = z + nz * d; if (body.top(sz, Math.min(sx, body.shoulder(sz).Ws - 0.01)) >= t.y + rise) break; }
        sx = Math.min(sx, body.shoulder(sz).Ws - 0.01);
        F.push(f); T.push(t); us.push(u);
        S.push(v3(sd * sx, body.top(sz, sx), sz).addScaledVector(body.topNormal(sd * sx, sz), high ? 0.003 : 0.005));
      }
      // the face (map rows 2..46 of 128) and the lens (rows 54..126), each turned to face out of the skin
      const k = Math.floor(N / 2), [xm, zm] = at(L * 0.5), outN = body.topNormal(sd * xm, zm);
      const band = (a: V3[], b: V3[], v0: number, v1: number) => {
        let g = gridGeo([a, b], { flip: false });
        const n = g.attributes.normal as THREE.BufferAttribute;
        if (n.getX(k) * outN.x + n.getY(k) * outN.y + n.getZ(k) * outN.z < 0) g = gridGeo([a, b], { flip: true });
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i <= N; i++) { uv.setXY(i, us[i], v0); uv.setXY(N + 1 + i, us[i], v1); }
        return g;
      };
      kit.add('lamp', band(F, T, 1 - 46 / 128, 1 - 2 / 128));
      // the lens in five rows from the face's top to the skin, each kept a few mm over the skin (judge round 2: as one
      // straight span its middle dipped under the curved skin at the socket's top inner corner, and the paint stood
      // through it as white triangular shards)
      {
        const R = 5, rows: V3[][] = [], off = high ? 0.003 : 0.005;
        for (let r = 0; r <= R; r++) rows.push(T.map((t, i) => {
          const p = t.clone().lerp(S[i], r / R), ax = Math.min(Math.abs(p.x), body.shoulder(p.z).Ws - 0.01), sk = body.top(p.z, ax) + off;
          if (r > 0 && r < R && p.y < sk) p.y = sk;
          return p;
        }));
        let g = gridGeo(rows, { flip: false });
        const n = g.attributes.normal as THREE.BufferAttribute;
        if (n.getX(k) * outN.x + n.getY(k) * outN.y + n.getZ(k) * outN.z < 0) g = gridGeo(rows, { flip: true });
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let r = 0; r <= R; r++) for (let i = 0; i <= N; i++) uv.setXY(r * (N + 1) + i, us[i], 1 - (54 + (126 - 54) * (r / R)) / 128);
        kit.add('lamp', g);
      }
      // the ends: a gloss-black cap closing the wedge, facing along the blade (in at the inner end, back at the outer)
      for (const i of [0, N]) {
        const j = i ? N - 1 : 1, along = F[i].clone().sub(F[j]).normalize();
        const cap = new THREE.BufferGeometry().setFromPoints([F[i], T[i], S[i]]); cap.setIndex([0, 1, 2]); cap.computeVertexNormals();
        const cn = cap.attributes.normal as THREE.BufferAttribute;
        if (cn.getX(0) * along.x + cn.getY(0) * along.y + cn.getZ(0) * along.z < 0) { cap.setIndex([0, 2, 1]); cap.computeVertexNormals(); }
        kit.add('trim', cap, null, 0.05);
      }
      if (sd > 0) { beamAt.copy(F[Math.round(N * 0.55)]).lerp(T[Math.round(N * 0.55)], 0.5).add(v3(0, 0, -0.03)); beamAt.z += vShift(beamAt.x, beamAt.z); }
    }
    // headlamps: a param patch on the fender tops, a hair proud of the paint
    else if (keep(v3(0.6, 0.6, ZF + 0.3))) for (const sd of [1, -1]) {
      const rows: V3[][] = [];
      for (let i = 0; i <= 6; i++) {
        const r: V3[] = [];
        for (let j = 0; j <= 16; j++) {
          const u = j / 16, vv = i / 6;
          const ax = HEAD[0][0] + (HEAD[1][0] - HEAD[0][0]) * u;
          let az = HEAD[0][1] + (HEAD[1][1] - HEAD[0][1]) * u;
          let bx = HEAD[3][0] + (HEAD[2][0] - HEAD[3][0]) * u, bz = HEAD[3][1] + (HEAD[2][1] - HEAD[3][1]) * u;
          if (P.bladeSweep) {
            // the hypercar's blade bends back up the fender's corner (z += sweep u^3 along its front edge); its rear
            // edge is the front edge moved back square to it in plan, so the lens doesn't shear where it turns
            const sw = P.bladeSweep, tx = HEAD[1][0] - HEAD[0][0], tz = HEAD[1][1] - HEAD[0][1] + 3 * sw * u * u, tl = Math.hypot(tx, tz);
            const dep = Math.hypot(HEAD[3][0] - HEAD[0][0], HEAD[3][1] - HEAD[0][1]) * (1 - u) + Math.hypot(HEAD[2][0] - HEAD[1][0], HEAD[2][1] - HEAD[1][1]) * u;
            az += sw * u * u * u; bx = ax - (tz / tl) * dep; bz = az + (tx / tl) * dep;
          }
          let x = ax + (bx - ax) * vv; const z = az + (bz - az) * vv;
          x = Math.min(x, body.shoulder(z).Ws - 0.01);
          if (hyper) r.push(v3(sd * x, body.top(z, x), z).addScaledVector(body.topNormal(sd * x, z), high ? 0.005 : 0.008));   // (the steep nose: along the normal)
          else r.push(v3(sd * x, body.top(z, x) + 0.004, z));
        }
        rows.push(r);
      }
      const g = gridGeo(rows, { flip: sd < 0 });
      const uvA = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i <= 6; i++) for (let j = 0; j <= 16; j++) uvA.setXY(i * 17 + j, j / 16, 1 - i / 6);
      kit.add('lamp', g);
    }
    yield;
    // (the hypercar's blades have no field round them: the dark below them is the corner intakes and the carbon
    // lower nose, so nothing is laid over the paint there)
    // the Vela's light bar: a thin lit line across the nose between the headlamps, set in a gloss-black channel
    if (P.noseStyle === 'vela' && keep(v3(0, 0.5, ZF))) {
      const xe = HEAD[0][0] + 0.01, z0 = HEAD[0][1] + 0.02, rowsB: V3[][] = [], rowsC: V3[][] = [];
      for (let j = 0; j <= 24; j++) {
        const x = -xe + 2 * xe * (j / 24), z = z0 + (HEAD[0][1] - z0) * Math.abs(x / xe) ** 2 - 0.004;
        const y = body.top(z, Math.abs(x)), nrm = body.topNormal(x, z);
        rowsB.push([v3(x, y, z).addScaledVector(nrm, 0.003), v3(x, y, z + 0.012).addScaledVector(nrm, 0.003)]);
        rowsC.push([v3(x, y, z - 0.008).addScaledVector(nrm, 0.0015), v3(x, y, z + 0.02).addScaledVector(nrm, 0.0015)]);
      }
      const tr = (r: V3[][]) => r[0].map((_, k) => r.map((row) => row[k]));
      kit.add('trim', gridGeo(tr(rowsC), { flip: true }), null, 0.1);
      const bar = gridGeo(tr(rowsB), { flip: true }), bu = bar.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < bu.count; k++) bu.setXY(k, 0.5, 1 - 17 / 128);
      kit.add('lamp', bar);
    }
    yield;
    // front intake: frame, tunnel, honeycomb, dark back
    if (!P.fangs && keep(v3(0, 0.25, ZF))) {
      const pts = intakeF.getPoints(6);
      const cy = (Math.min(...pts.map((p) => p.y)) + Math.max(...pts.map((p) => p.y))) / 2;
      const frame = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x * 1.03, cy + (p.y - cy) * 1.1)));
      frame.holes.push(new THREE.Path(pts));
      const fg = new THREE.ShapeGeometry(frame, 4); fg.rotateY(Math.PI); fg.translate(0, 0, ZF - 0.003);
      kit.add(racy ? 'carbon' : 'trim', fg, null, 0.06);
      const tunnel: V3[][] = [pts.map((p) => v3(p.x, p.y, ZF)), pts.map((p) => v3(p.x, p.y, ZF + 0.09))];
      kit.add('dark', gridGeo(tunnel, { flip: false }), null, 0.2);
      const back = new THREE.ShapeGeometry(intakeF, 6); back.rotateY(Math.PI); back.translate(0, 0, ZF + 0.09);
      kit.add('dark', back, null, 0.2);
      // (the Tempesta's, the free cars' round 2, audit item 11: its honeycomb 7.5 cm in, behind the strakes' faces: at
      // 2.5 cm it crossed its two body-colour strakes and speckled them through its cells on the stage)
      const hc = new THREE.ShapeGeometry(intakeF, 6); hc.rotateY(Math.PI); hc.translate(0, 0, ZF + (P.noseStyle === 'corsa' ? 0.075 : 0.025));
      kit.add('grille', hc, null, 1);
      // strakes split the opening into a centre duct and two radiator ducts
      // (the hypercar: vertical carbon blades at +-0.25 m and a centre fin)
      const strakes = P.noseStyle === 'corsa' ? [-0.3, -0.11, 0.11, 0.3] : P.noseStyle === 'gt' ? [-0.205, 0.205] : hyper && !FACE ? [-0.25, 0, 0.25] : [];
      for (const x of strakes) {
        const st = new THREE.BoxGeometry(hyper ? 0.02 : 0.026, 0.2, 0.1, 1, 1, 1); st.translate(x, cy, ZF + 0.045);
        kit.add((Math.abs(x) < 0.2 && P.noseStyle === 'corsa') || hyper ? 'carbon' : 'paint', st, null, 0.2);
      }
      // the hypercar's face (M1b): angular carbon fins standing in the recessed intake zone, from the splitter up under
      // the lip (a central divider and a pair each side, the outer ones leaning in at the top). Placed by hand in the
      // warped frame: their front edges run from just behind the lip's edge down to the splitter, their backs sink
      // into the nose
      if (FACE) kit.rigid(() => {
        const zLip = (ax: number) => { const y = lipY(ax); let lo = ZF - 0.05, hi = ZF + 0.6; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (body.top(m, ax) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
        for (const [fx, lean] of FACE.fins) for (const sd of fx ? [-1, 1] : [1]) {
          const yB = YSILL + 0.012, yT = lipY(fx) - 0.02, zT = zLip(fx) + 0.05, zBf = ZF + 0.1 - (P.finFwd ?? 0), zBack = ZF + 0.42;
          const sh = new THREE.Shape(); sh.moveTo(zBf, yB); sh.lineTo(zBack, yB); sh.lineTo(zBack, yT); sh.lineTo(zT, yT); sh.lineTo(zT - 0.02, yT - 0.05); sh.closePath();
          const g = new THREE.ExtrudeGeometry(sh, { depth: 0.024, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(sd * fx + 0.012, 0, 0);
          const gp = g.attributes.position;
          for (let k = 0; k < gp.count; k++) gp.setX(k, gp.getX(k) - sd * lean * clamp((gp.getY(k) - yB) / (yT - yB), 0, 1));
          // (and the nose's plan V, as the warp moves the skin round them)
          if (NV) for (let k = 0; k < gp.count; k++) gp.setZ(k, gp.getZ(k) + vShift(gp.getX(k), gp.getZ(k)));
          g.computeVertexNormals();
          kit.add('carbon', g, null, CU(0.15));
        }
        // (round 4, front.png: a carbon cross bar behind the blades' tops, under the lip, from fang to fang)
        if (FACE.v && FACE.bar !== false) {
          const top: V3[] = [], bot: V3[] = [], xe = faceXf(lipY(0.6) - 0.07) - 0.03;
          for (let k = 0; k <= 24; k++) {
            const x = -xe + 2 * xe * (k / 24), ax = Math.abs(x), y = lipY(ax) - 0.065, z = zLip(ax) + 0.07;
            const p0 = v3(x, y, z), p1 = v3(x, y - 0.03, z + 0.004);
            if (NV) { p0.z += vShift(x, p0.z); p1.z += vShift(x, p1.z); }
            top.push(p0); bot.push(p1);
          }
          kit.add('carbon', gridGeo([top, bot], { flip: true }), null, CU(0.15));
        }
      });
      // the Scarlatta's face (the owner's sheet): the nose's point carried down between the two intakes as a painted keel,
      // and in each intake a stack of fins lit along their front edges. Both stand in the recess, placed rigid: the
      // nose's skin as it would stand without the recess (the chin's tuck and the plan V applied by hand), and the
      // recessed face behind it
      if (FACE && (FACE.keel || FACE.stack)) kit.rigid(() => {
        const z0At = (ax: number, y: number) => {
          let z = cornerZ(ax, y);
          if (body.top(z, ax) < y) { let lo = ZF, hi = ZF + 0.8; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (body.top(m, ax) < y) lo = m; else hi = m; } z = (lo + hi) / 2; }
          return z;
        };
        const tuckAt = (y: number, z: number) => { const n = P.nose; return n.tuck > 0 && y < n.tuckY ? n.tuck * (1 - sstep(ZF, ZF + 0.55, z)) * Math.pow(1 - sstep(YSILL - 0.03, n.tuckY, y), 1.6) : 0; };
        const noseZ = (x: number, y: number) => { const z = z0At(Math.abs(x), y); return z + tuckAt(y, z) + vShift(x, z); };
        const faceZ = (x: number, y: number) => { const z = z0At(Math.abs(x), y); return z + tuckAt(y, z) + vShift(x, z) + recessAt(x, y, z); };
        const yB = YSILL + 0.008;
        if (FACE.keel) {
          // sections from under the lip down to the splitter: back-left, front-left, a centre line 8 mm proud, front-right,
          // back-right; its sides run back into the dark face
          const K = FACE.keel, yT = lipY(0) - 0.002, rows: V3[][] = [], n = 14;
          for (let i = 0; i <= n; i++) {
            const t = i / n, y = yT + (yB - yT) * t, w = K.w1 + (K.w0 - K.w1) * Math.pow(1 - t, 1.5);
            const zf = noseZ(w, y) - 0.003, zc = noseZ(0, y) - 0.011, zb = faceZ(w + 0.02, Math.min(y, lipY(w) - 0.04)) + 0.03;
            rows.push([v3(-w, y, zb), v3(-w, y, zf), v3(0, y, zc), v3(w, y, zf), v3(w, y, zb)]);
          }
          let g = gridGeo(rows, { flip: false });
          if ((g.attributes.normal as THREE.BufferAttribute).getZ(2) > 0) g = gridGeo(rows, { flip: true });
          kit.add('paint', g, null, 1);
        }
        if (FACE.stack) for (const sd of [-1, 1]) {
          const S = FACE.stack, yLo = YSILL + 0.04;
          const yHi = (ax: number) => lipY(ax) - 0.04;
          for (let j = 0; j < S.n; j++) {
            const v = (j + 0.5) / S.n, pts: V3[] = [], nrm: V3[] = [], fin: V3[][] = [];
            for (let k = 0; k <= 26; k++) {
              const ax = S.x0 + (0.74 - S.x0) * (k / 26), y = yLo + (yHi(ax) - yLo) * v;
              if (ax > faceXf(y) - 0.075) break;
              const zf = faceZ(sd * ax, y), front = v3(sd * ax, y, zf - S.depth);
              // a blade 6 mm thick standing out of the face: back-top, front-top, front-bottom, back-bottom
              fin.push([v3(sd * ax, y + 0.003, zf + 0.01), v3(sd * ax, y + 0.003, zf - S.depth), v3(sd * ax, y - 0.003, zf - S.depth), v3(sd * ax, y - 0.003, zf + 0.01)]);
              pts.push(front); nrm.push(v3(0, 0, -1));
            }
            if (pts.length < 3) continue;
            kit.add('carbon', gridGeo(fin, { closeU: true, flip: sd < 0 }), null, CU(0.15));
            ledStrip(pts, (i) => nrm[i], 0.011, 0.0015);
          }
        }
      });
      // splitter: a carbon blade under the nose, proud of it, with a turned-up lip at each end
      const S = P.splitter;
      // (the nose's plan V, M1b repair: the warp moves each vertex, so a straight edge with points only at its ends would
      // stay straight and sit 0.13 m back across the middle; the front edges of the splitter and its step, and its LED,
      // get a point every 4 cm (only the front edge: the sides lie where the V is already whole, the back behind it)
      const vDense = (s: THREE.Shape) => {
        if (!NV) return s;
        const pts = s.getPoints(10), out: THREE.Vector2[] = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length], L = a.distanceTo(b);
          if (L < 1e-6) continue;
          const n = a.y < 0 && Math.abs(a.y - b.y) < 1e-4 ? Math.ceil(L / 0.04) : 1;
          for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, k / n));
        }
        return new THREE.Shape(out);
      };
      const sp = vDense(roundRect(S.w, S.d, Math.min(0.2, S.d * 0.4), 0, 0)); const sg = new THREE.ExtrudeGeometry(sp, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 10 });
      sg.rotateX(Math.PI / 2); sg.translate(0, YSILL - 0.008, ZF + S.d / 2 - S.proud);
      kit.add('carbon', sg, null, CU(0.15));
      if (!hyper) for (const sd of [-1, 1]) {
        const fin = new THREE.BoxGeometry(0.01, 0.06, 0.2); fin.translate(sd * (S.w / 2 - 0.07), YSILL + 0.02, ZF + 0.06 - S.proud * 0.5);
        kit.add('carbon', fin, null, CU(0.15));
      }
      if (hyper) {
        // the hypercar's splitter: a second, raised tier set back from the blade (the step), tall end plates that
        // rise to the corner intakes, and an LED along the blade's leading edge
        const T = P.splitterStep;
        if (T) {
          const st = new THREE.ExtrudeGeometry(vDense(roundRect(T.w, T.d, Math.min(0.16, T.d * 0.4), 0, 0)), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 8 });
          st.rotateX(Math.PI / 2); st.translate(0, YSILL - 0.008 + T.h, ZF - S.proud + 0.06 + T.d / 2);
          kit.add('carbon', st, null, CU(0.15));
        }
        for (const sd of [-1, 1]) {
          // (M1b: small, 0.22 m long and 0.1 m tall at the back: they no longer stand up the corners as walls)
          // (splitterFence, the Scarlatta: longer, taller fences)
          const [fl, fh] = P.splitterFence ?? [0.22, 0.1];
          if (fl <= 0) continue;   // (the Rovente's thin splitter: none)
          const ep = new THREE.Shape(); ep.moveTo(0, 0); ep.lineTo(fl, 0); ep.lineTo(fl, fh); ep.lineTo(0.07, P.splitterFence ? fh * 0.75 : 0.075); ep.closePath();
          const eg = new THREE.ExtrudeGeometry(ep, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
          eg.rotateY(-Math.PI / 2); eg.translate(sd * (S.w / 2 - 0.03) + 0.006, YSILL - 0.01, ZF - S.proud + 0.02);
          kit.add('carbon', eg, null, CU(0.06));
        }
        const rr = Math.min(0.2, S.d * 0.4), out = vDense(roundRect(S.w, S.d, rr, 0, 0)).getPoints(10), z0 = ZF + S.d / 2 - S.proud;
        const front = out.filter((q) => q.y < -S.d / 2 + rr + 0.02).map((q) => v3(q.x, YSILL - 0.016, q.y + z0)).sort((a, b) => a.x - b.x)
          .filter((q, i, A) => i === 0 || q.distanceTo(A[i - 1]) > 1e-4);
        const nOut = (i: number) => {
          const a = front[Math.max(0, i - 1)], b = front[Math.min(front.length - 1, i + 1)];
          const n = v3(b.z - a.z, 0, -(b.x - a.x)).normalize();
          return n.z > 0 ? n.negate() : n;
        };
        ledStrip(front.map((q, i) => q.clone().addScaledVector(nOut(i), 0.004)), nOut, 0.012, 0);
      }
      // canards: two dive planes on each corner of the bumper, rooted in the skin
      const CAN: [number, number, number][] = hyper ? [[0.2, 0.17, ZF + 0.36], [0.3, 0.12, ZF + 0.27]] : [[0.24, 0.2, ZF + 0.3], [0.33, 0.15, ZF + 0.2]];
      if (S.canards) for (const sd of [-1, 1]) for (const [y, len, z] of CAN) {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0.05); sh.lineTo(len, 0.075); sh.lineTo(0, 0.06); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false });
        // in the plate's frame: x outward-forward along the corner, y back; laid nearly flat, tilted 14 degrees
        g.rotateX(Math.PI / 2); g.rotateZ(sd * -0.24);
        const root = v3(sd * (body.side(z, y) - 0.015), y, z);
        const m4 = new THREE.Matrix4().makeRotationY(sd > 0 ? -0.5 : Math.PI + 0.5);
        g.applyMatrix4(m4); g.translate(root.x, root.y, root.z);
        kit.add('carbon', g, null, CU(0.06));
      }
    }
    yield;
    // corner intakes: an opening in each front corner under the lamp, with a frame that wraps the skin's cut edge,
    // a mesh set 20 mm back and a dark plenum behind it
    if (P.cornerIntake && keep(v3(0.6, 0.3, ZF + 0.1))) for (const sd of [1, -1] as const) {
      const Q = P.cornerIntake, nu = 12, nv = 6;
      const gu = 1 / Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), gv = 1 / Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]);
      const at = (u: number, v: number, d: number) => {
        const ax0 = Q[0][0] + (Q[1][0] - Q[0][0]) * u, y0 = Q[0][1] + (Q[1][1] - Q[0][1]) * u;
        const ax1 = Q[3][0] + (Q[2][0] - Q[3][0]) * u, y1 = Q[3][1] + (Q[2][1] - Q[3][1]) * u;
        const ax = ax0 + (ax1 - ax0) * v, y = y0 + (y1 - y0) * v, z = cornerZ(ax, y), nn = cornerN(y, z);
        return v3(sd * (ax + nn.x * d), y + nn.y * d, z + nn.z * d);
      };
      const grid = (d: number) => { const rr: V3[][] = []; for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= nu; j++) r.push(at(j / nu, i / nv, d)); rr.push(r); } return rr; };
      // the outline (counter-clockwise in u, v), grown outward by g metres
      const ring = (d: number, g: number) => {
        const r: V3[] = [], k = 8, a0 = -g * gu, a1 = 1 + g * gu, b0 = -g * gv, b1 = 1 + g * gv;
        for (let j = 0; j < k; j++) r.push(at(a0 + (a1 - a0) * (j / k), b0, d));
        for (let j = 0; j < k; j++) r.push(at(a1, b0 + (b1 - b0) * (j / k), d));
        for (let j = 0; j < k; j++) r.push(at(a1 - (a1 - a0) * (j / k), b1, d));
        for (let j = 0; j < k; j++) r.push(at(a0, b1 - (b1 - b0) * (j / k), d));
        return r;
      };
      const fl = sd < 0;
      const rl = hyper ? (high ? 0.005 : 0.008) : 0.003;
      kit.add(racy ? 'carbon' : 'trim', gridGeo([ring(rl, 0.012), ring(rl, -0.009)], { closeU: true, flip: fl }), null, 0.06);
      // the hypercar: an LED down the intake's outer edge (just outside its frame), from under the blade's outer end
      // to the splitter, then forward along the splitter's top to its corner
      if (hyper && P.led) {
        const pts: V3[] = [], ns: V3[] = [];
        // (M1b, the face: on the fang's own front face along its inner edge, 5 cm outside the intake, from just under
        // the lip down to the splitter, so it shows from the front three-quarter too, not only head on)
        const o = (FACE ? 0.05 : 0.02) * gu, vTop = FACE ? 1.55 : 1.12;
        // (judge round 1: points over the skin's top at their x are dropped, where the strip's upper end stood in the air
        // beside the far corner, seen from the front three-quarter)
        if (FACE?.v) {
          // (round 4, front.png: the strip follows the fang's V just outside the dark zone, from the blade's end in to the
          // vertex and out again to the splitter)
          const yT = FACE.v[2] - 0.01, yB = YSILL + 0.03;
          for (let k = 0; k <= 20; k++) {
            const y = yT + (yB - yT) * (k / 20), ax = faceXf(y) + 0.017;
            let z = cornerZ(ax, y), nn = v3(sd, 1, 1).multiply(cornerN(y, z));
            // (over the corner's top at this x, the strip runs on up the nose's front slope to the blade's end)
            if (body.top(z, ax) < y + 0.004) {
              let lo = ZF, hi = ZF + 0.8;
              for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (body.top(m, ax) < y) lo = m; else hi = m; }
              z = (lo + hi) / 2; nn = body.topNormal(sd * ax, z).clone();
            }
            pts.push(v3(sd * ax, y, z).addScaledVector(nn, rl + 0.002)); ns.push(nn);
          }
        } else for (let k = 0; k <= 14; k++) { const p = at(1 + o, vTop - vTop * (k / 14), rl + 0.002), z = p.z, nn = cornerN(p.y, z); if (FACE && p.y > body.top(z, Math.abs(p.x)) - 0.006) continue; pts.push(p); ns.push(v3(sd * nn.x, nn.y, nn.z)); }
        const S = P.splitter, last = pts[pts.length - 1], yS = YSILL - 0.003;
        for (let k = 1; k <= 5; k++) { const t = k / 5; pts.push(v3(last.x + sd * 0.07 * t, last.y + (yS - last.y) * Math.min(1, t * 2.5), last.z - (S.proud - 0.08) * t)); ns.push(v3(sd * 0.6, 0.8, -0.2).normalize()); }
        ledStrip(pts, (i) => ns[i], 0.012, 0.002);
        // the front turn signal: the corner LED's upper two thirds turn amber (PlayerCar shows it when it blinks)
        ledStrip(pts.slice(0, FACE?.v ? 9 : 10), (i) => ns[i], 0.014, 0.0035, sd < 0 ? 'sigL' : 'sigR');
      }
      kit.add('dark', gridGeo([ring(hyper ? rl - 0.002 : 0.001, -0.009), ring(-0.07, -0.009)], { closeU: true, flip: fl }), null, 0.2);
      const hc = gridGeo(grid(-0.02), { flip: fl }), hu = hc.attributes.uv as THREE.BufferAttribute, hp = hc.attributes.position;
      for (let k = 0; k < hu.count; k++) hu.setXY(k, hp.getX(k) - hp.getZ(k) * sd, hp.getY(k));
      kit.add('grille', hc);
      kit.add('dark', gridGeo(grid(-0.07), { flip: fl }), null, 0.2);
    }
    yield;
    // the bonnet's centre vent and the front fenders' louvres (Corsa)
    // (the free cars' round 2, audit item 9: its blades in carbon, not the gloss black trim: from the hood camera the
    // vent fills the view's lower half, and its black blades over the black well drew as a dark slab on Retro and, on
    // Ultra, mirrored the sky in wavy blue-black stripes; carbon's lighter weave bands them as slats over the well)
    if (P.bonnetVent && keep(v3(0, 0.7, -1.8))) topVent(kit, -0.34, 0.34, ZF + 0.5, ZF + 0.84, 6, 'carbon', 1, 'carbon');
    yield;
    // the hypercar: one sunken, black louvred section down the bonnet's centre (2026-11-23 judge: the two panels either
    // side of a painted spine, its crease and the small carbon fin at the cowl read from the seat as a red X and a spike,
    // and from outside as stuck-on decals; the references have one bold black vented centre), its satin slats dark
    // enough not to read grey head on; x[0] 0 makes the one centre panel, otherwise a panel each side as before
    if (P.bonnetVents && keep(v3(0.4, 0.6, -1.8))) {
      const V = P.bonnetVents;
      if (V.x[0] <= 0) topVent(kit, -V.x[1], V.x[1], V.z[0], V.z[1], V.n, 'carbon', V.taper ?? 1, hyper ? 'slat' : 'trim');
      // (a pair: the hypercar's since Sunday pass A, in its satin wells, carbon slats and taper)
      else for (const sd of [-1, 1]) topVent(kit, sd > 0 ? V.x[0] : -V.x[1], sd > 0 ? V.x[1] : -V.x[0], V.z[0], V.z[1], V.n, 'carbon', V.taper ?? 1, hyper ? 'slat' : 'trim');
    }
    yield;
    // the hypercar: louvred vents on the front fenders' humps (quads, mirrored)
    if (P.ventsQ && keep(v3(0.5, 0.7, -1.5))) for (const Q of P.ventsQ) for (const sd of [-1, 1] as const) topVentQ(kit, Q, sd, 9, 'carbon', hyper ? 'slat' : 'trim');
    yield;
    if (P.fenderVents && keep(v3(0.7, 0.8, -1.2))) for (const sd of [-1, 1]) {
      const a = 0.56, b = Math.min(0.79, body.shoulder(AXLE.zF).Ws - ROLL - 0.02);
      topVent(kit, sd > 0 ? a : -b, sd > 0 ? b : -a, AXLE.zF - 0.02, AXLE.zF + 0.3, 7);
    }

    yield;
    // rear: lamps, mesh, exhausts, diffuser, wordmark
    if (P.tailStyle === 'rovente') {
      if (keep(v3(0, 0.5, ZR))) roventeTail(kit, P, tailSec, high, ledStrip);
    } else if (keep(v3(0, 0.5, ZR))) {
      // the tail's half-width at height y (where its face ends)
      const tailX = (y: number) => body.side(ZR, Math.min(y, body.shoulder(ZR).Ys - 0.005));
      const yTop = body.shoulder(ZR).Ys - ends(ZR)[1];
      const yl = yTop - 0.075;                                 // the lamps' line, just under the tail's top edge
      const bar = (w: number, h: number, y: number, z = ZR + 0.004, u0 = 0, u1 = 0.5) => {
        const g = new THREE.PlaneGeometry(w, h); g.translate(0, y, z);
        const uvA = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uvA.count; k++) uvA.setX(k, u0 + (u1 - u0) * uvA.getX(k));
        return g;
      };
      // the Scarlatta Crimson's tail lamps (P.yLamps), on either tail: an oval gloss-black lens each side with a chrome rim,
      // three red Y lights in it (the tail's red LED, so they brighten on the brakes), an amber signal at its outer end, and
      // the brake haze over each lamp
      const yLampPods = (yc0: number) => {
        const Y = P.yLamps!;
        for (const sd of [-1, 1]) {
          const cx = sd * Y.cx, yc = yc0 + (Y.dy ?? 0);
          const lens = new THREE.Shape(); lens.absellipse(cx, yc, Y.w / 2, Y.h / 2, 0, Math.PI * 2, false, 0);
          const lg2 = new THREE.ShapeGeometry(lens, 24); lg2.translate(0, 0, ZR + 0.006); kit.add('trim', lg2, null, 0.1);
          const rim = new THREE.Shape(); rim.absellipse(cx, yc, Y.w / 2 + 0.008, Y.h / 2 + 0.008, 0, Math.PI * 2, false, 0);
          rim.holes.push(new THREE.Path().absellipse(cx, yc, Y.w / 2, Y.h / 2, 0, Math.PI * 2, true, 0));
          const rg = new THREE.ShapeGeometry(rim, 24); rg.translate(0, 0, ZR + 0.0062); kit.add('chrome', rg, null, 0.05);
          const s = Y.h * 0.78, t = 0.013;
          for (const k of [-1, 0, 1]) {
            const x0 = cx + k * Y.w * 0.27, y0 = yc + s * 0.06;
            for (const [ax, ay, len] of [[-0.62, 0.78, 0.52], [0.62, 0.78, 0.52], [0, -1, 0.34]] as [number, number, number][]) {
              const a0 = v3(x0, y0, ZR + 0.0075), a1 = v3(x0 + ax * s * len, y0 + ay * s * len, ZR + 0.0075);
              ledStrip([a0, a0.clone().lerp(a1, 0.5), a1], () => v3(0, 0, 1), t, 0.001, 'ledTail');
            }
          }
          const arc: V3[] = [];
          for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + Math.PI * (k / 10); arc.push(v3(cx + sd * (Y.w / 2 - 0.018 + 0.012 * Math.cos(a)), yc + (Y.h / 2 - 0.012) * Math.sin(a), ZR + 0.008)); }
          ledStrip(arc, () => v3(0, 0, 1), 0.006, 0.001, sd < 0 ? 'sigL' : 'sigR');
          const gw = new THREE.PlaneGeometry(Y.w + 0.08, Y.h + 0.05); gw.translate(cx, yc, ZR + 0.009); kit.add('brakeGlow', gw);
        }
      };
      if (P.tailStyle === 'gt' || P.tailStyle === 'corsa') {
        // a gloss-black band across the tail; in it a thin LED line, and at each end a lamp that turns down
        // (the Scarlatta Crimson: its oval Y lamps instead)
        const hw = tailX(yl) - 0.02;
        if (P.yLamps) yLampPods(yl - 0.01);
        else if (P.id === 'rossini-corsa') {
          // (the cars 2026-12-16 garage pass, the audit's item 5: the Tempesta's tail was the GT's, the same band, line and
          // swept clusters, so the track car read as the starter car from behind. Its own: a carbon panel across the tail
          // in place of the gloss band, and in it each side its headlamps' bolt as the tail lamp, a lit stroke running out
          // from the inner end, cutting back down and out again to the corner, thickening as it goes; no centre line (the
          // rain light in the diffuser is its centre). Under the carbon and lamp keys: triangles only)
          const band = new THREE.ShapeGeometry(roundRect(hw * 2, 0.12, 0.016, 0, yl - 0.012), 4); band.translate(0, 0, ZR + 0.002);
          kit.add('carbon', band, null, 0.2);
          for (const sd of [-1, 1]) {
            const path: [number, number][] = [[0.27, yl - 0.004], [0.53, yl + 0.026], [0.455, yl - 0.022], [hw - 0.018, yl + 0.012]];
            const w0 = 0.022, w1 = 0.042, seg = 0.02, pts: [number, number][] = [], corner: boolean[] = [];
            for (let i = 0; i < path.length - 1; i++) {
              const [x0, y0] = path[i], [x1, y1] = path[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / seg));
              for (let k = 0; k < n; k++) { pts.push([x0 + (x1 - x0) * (k / n), y0 + (y1 - y0) * (k / n)]); corner.push(k === 0 && i > 0); }
            }
            pts.push(path[path.length - 1]); corner.push(false);
            const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
            const L = cum[cum.length - 1], A: V3[] = [], B: V3[] = [];
            const dir = (i: number, j: number) => { const x = pts[j][0] - pts[i][0], y = pts[j][1] - pts[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
            for (let i = 0; i < pts.length; i++) {
              const din = dir(Math.max(0, i - 1), Math.max(1, i)), dout = dir(Math.min(i, pts.length - 2), Math.min(i + 1, pts.length - 1));
              let nx = -(din[1] + dout[1]), ny = din[0] + dout[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
              const miter = corner[i] ? 1 / Math.max(0.35, nx * -dout[1] + ny * dout[0]) : 1;
              const w = (w0 + (w1 - w0) * (cum[i] / L)) / 2 * miter;
              A.push(v3(sd * (pts[i][0] + nx * w), pts[i][1] + ny * w, ZR + 0.005)); B.push(v3(sd * (pts[i][0] - nx * w), pts[i][1] - ny * w, ZR + 0.005));
            }
            let g = gridGeo([A, B]);
            if ((g.attributes.normal as THREE.BufferAttribute).getZ(0) < 0) g = gridGeo([A, B], { flip: true });
            const uv = g.attributes.uv as THREE.BufferAttribute;
            for (let i = 0; i < pts.length; i++) { uv.setXY(i, 0.25, 0.38); uv.setXY(pts.length + i, 0.25, 0.58); }
            kit.add('tail', g);
          }
        } else {
        const band = new THREE.ShapeGeometry(roundRect(hw * 2, 0.1, 0.022, 0, yl - 0.004), 4); band.translate(0, 0, ZR + 0.002);
        kit.add('trim', band, null, 0.2);
        kit.add('tail', bar(hw * 2 - 0.5, 0.012, yl + 0.016));
        // a lamp cluster at each end: a swept lens standing 14 mm proud of the band (its sides catch the light),
        // the outer end turned down, a reflector strip under it
        for (const sd of [-1, 1]) {
          const L = 0.3, H = 0.06, xo = sd * (hw - 0.012), xi = xo - sd * L, y0 = yl - 0.034, y1 = y0 + H;
          const sh = new THREE.Shape();
          const pts: [number, number][] = [[xi + sd * 0.035, y0], [xo, y0 - 0.012], [xo, y1], [xi, y1]];
          sh.moveTo(pts[0][0], pts[0][1]); for (const pp of pts.slice(1)) sh.lineTo(pp[0], pp[1]); sh.closePath();
          const lens = extrude(sh, 0.014, 0.004, 4); lens.translate(0, 0, ZR + 0.001);
          const lu = lens.attributes.uv as THREE.BufferAttribute, lp = lens.attributes.position, xmin = Math.min(xi, xo);
          for (let k = 0; k < lu.count; k++) lu.setXY(k, clamp((lp.getX(k) - xmin) / L, 0, 1) * 0.5, clamp((lp.getY(k) - (y0 - 0.012)) / (H + 0.012), 0, 1));
          lens.computeVertexNormals();
          kit.add('tail', lens);
          const refl = new THREE.ShapeGeometry(roundRect(0.16, 0.008, 0.003, xo - sd * 0.1, y0 - 0.026), 1); refl.translate(0, 0, ZR + 0.0035);
          const ru = refl.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < ru.count; k++) ru.setXY(k, 0.02, 0.1);
          kit.add('tail', refl);
        }
        }
        // the GT's ducktail: a carbon lip along the deck's trailing edge, kicked up 30 mm
        if (P.tailStyle === 'gt') {
          const half = body.shoulder(ZR).Ws - 0.14, rowsD: V3[][] = [];
          for (let k = 0; k <= 32; k++) {
            const x = -half + 2 * half * (k / 32), a = Math.abs(x), e = Math.min(1, (half - a) / 0.05);
            const zb = ZR - 0.09, yb = body.top(zb, a) - ends(zb)[1] * 0 - 0.002, ye = body.top(ZR - 0.012, a);
            rowsD.push([v3(x, yb, zb), v3(x, Math.max(ye, yb - 0.02) + 0.03 * e, ZR + 0.012), v3(x, Math.max(ye, yb - 0.02) + 0.03 * e - 0.009 - 0.003 * e, ZR + 0.014), v3(x, ye - 0.006, ZR - 0.008)]);
          }
          kit.add('carbon', gridGeo(rowsD, { closeU: true, flip: true }), null, CU(0.1));
        }
      } else if (P.tailStyle === 'brio') {
        // two round lamps a side in a body-coloured tail, each in a chrome ring
        const hw = tailX(yl);
        for (const sd of [-1, 1]) for (const k of [0, 1]) {
          const x = sd * (hw - 0.1 - k * 0.17), y = yl - 0.01, r = 0.056;
          const lamp = new THREE.CircleGeometry(r, 32); lamp.translate(x, y, ZR + 0.005);
          const lu = lamp.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < lu.count; i++) lu.setX(i, 0.5 + 0.5 * lu.getX(i));
          kit.add('tail', lamp);
          const ring = new THREE.TorusGeometry(r + 0.004, 0.005, 6, 32); ring.translate(x, y, ZR + 0.004); kit.add('chrome', ring, null, 0.05);
          const cupG = latheGeo([[r + 0.004, -0.02], [r + 0.004, 0.004]], 32, 'z'); cupG.translate(x, y, ZR); kit.add('dark', cupG, null, 0.05);
        }
      } else if (P.tailStyle === 'hyper' && TRC) {
        // the hypercar (M1b): the tail between the valance and the blades is a recess TRC.depth deep: the silver
        // haunches wrap round its sides and over its top, its walls lean in to a gloss-black floor that carries the
        // mesh, the plate and the reversing lamps
        // (judge round 1, the owner's references: a black fascia, not a white frame round a small mesh panel: the walls
        // carbon, the opening out to 2.5 cm of the tail's sides, the hex mesh over the whole floor; two bold ice-blue
        // blades along its top edge kicking down round the corners, and no red in sight: the stop lamp is a lens on the
        // underside of the recess's top wall, out of sight from above and level, and the red haze over the fascia's top
        // lights on the brakes)
        const zb = ZR - TRC.depth, o0 = tailRecessOutline(0), o1 = tailRecessOutline(0.03);
        const wall: V3[][] = [[...o0, o0[0]].map((q) => v3(q.x, q.y, ZR + 0.001)), [...o1, o1[0]].map((q) => v3(q.x, q.y, zb))];
        // (its faces turned into the recess: at the right side's middle the normal points to -x)
        let wg = gridGeo(wall, { flip: false });
        if ((wg.attributes.normal as THREE.BufferAttribute).getX(5) > 0) wg = gridGeo(wall, { flip: true });
        kit.add('carbon', wg, null, CU(0.15));
        const floor = new THREE.Shape(o1);
        const fg = new THREE.ShapeGeometry(floor, 4); fg.translate(0, 0, zb); kit.add('trim', fg, null, 0.2);
        // the hex mesh over the floor, 6 mm proud, mapped in metres
        const hg = new THREE.ShapeGeometry(new THREE.Shape(tailRecessOutline(0.032)), 4); hg.translate(0, 0, zb + 0.006);
        { const hu = hg.attributes.uv as THREE.BufferAttribute, hp = hg.attributes.position; for (let k = 0; k < hu.count; k++) hu.setXY(k, hp.getX(k), hp.getY(k)); }
        kit.add('scoopMesh', hg);
        // the stop lamp (the tail material, so it brightens on the brakes): a 1.6 cm strip on the underside of the top
        // wall, at the floor's end, facing down
        {
          const xr = Math.max(...o1.map((q) => q.x)) - 0.06, rowsL: V3[][] = [];
          const wy = (x: number, z: number) => { const t = (ZR - z) / (ZR - zb); return recessTopY(x) + (recessTopY(x, 0.03) - recessTopY(x)) * t - 0.002; };
          for (let k = 0; k <= 24; k++) { const x = -xr + 2 * xr * (k / 24); rowsL.push([v3(x, wy(x, zb + 0.004), zb + 0.004), v3(x, wy(x, zb + 0.02), zb + 0.02)]); }
          let lg = gridGeo(rowsL, { flip: false });
          if ((lg.attributes.normal as THREE.BufferAttribute).getY(0) > 0) lg = gridGeo(rowsL, { flip: true });
          const lu = lg.attributes.uv as THREE.BufferAttribute;
          for (let i = 0; i < rowsL.length; i++) for (let j = 0; j < 2; j++) lu.setXY(i * 2 + j, 0.5 * (i / (rowsL.length - 1)), j ? 0.7 : 0.3);
          kit.add('tail', lg);
        }
        // the blades: Bh tall, their lower edge 4 mm over the opening's top edge, out to the tail's side, then round the
        // corner on the haunch's skin, kicking down 5 cm as they go (the wrap is sampled densely where the tail's plan
        // rounding turns, so its chords stay on the skin)
        const Bh = P.bar?.h ?? 0.02, barY = (x: number) => recessTopY(x) + 0.004 + Bh / 2;
        const hw = tailX(barY(0.8)) - 0.004, ye = barY(hw) - 0.008;
        const path: { p: V3; n: V3 }[] = [], wrap = P.bar?.wrap ?? 0.13, nw = 16, kick = P.bar?.kick ?? 0.05, gap = P.bar?.gap ?? 0.11;
        const wrapPt = (sd: number, k: number) => {
          const t = k / nw, y = ye - kick * Math.pow(t, 1.4), z = ZR - wrap * Math.pow(t, 2.2), x = body.side(z, y), e = 0.0005;
          const dz = (body.side(z + e, y) - body.side(z - e, y)) / (2 * e);
          return { p: v3(sd * (x + 0.0045), y, z), n: v3(sd, 0, -dz).normalize() };   // (4.5 mm proud since the blades grew to 38 mm: the taller strip's foot met the skin's facets in a ragged edge)
        };
        for (let k = nw; k >= 0; k--) path.push(wrapPt(-1, k));
        for (let k = 0; k <= 32; k++) { const x = -hw + 2 * hw * (k / 32); path.push({ p: v3(x, barY(x) - 0.008 * sstep(hw - 0.06, hw, Math.abs(x)), ZR + 0.005), n: v3(0, 0, 1) }); }
        for (let k = 0; k <= nw; k++) path.push(wrapPt(1, k));
        if (P.yLamps) yLampPods(barY(P.yLamps.cx) + P.yLamps.h * 0.22)
        else if (P.led) for (const sd of [-1, 1]) {
          const sel = path.filter((q) => sd * q.p.x > gap);
          if (sd < 0) sel.reverse();
          // (red, the owner's pick over the references' ice blue, 2026-11-24: "I like the red"; car.ts ledTail)
          if (sel.length > 1) ledStrip(sel.map((q) => q.p), (i) => sel[i].n, Bh, 0.0015, 'ledTail');
          // the rear turn signals: each blade's outer 0.26 m and its wrap turn amber, a hair proud (PlayerCar shows them)
          const outer = sel.filter((q) => Math.abs(q.p.x) > hw - 0.26 || q.p.z < ZR - 0.001);
          if (outer.length > 1) ledStrip(outer.map((q) => q.p), (i) => outer[i].n, Bh + 0.002, 0.003, sd < 0 ? 'sigL' : 'sigR');
        }
        // (the Scarlatta: the brand's badge on the lip's face between the two halves of the light line)
        if (P.tailBadge) { const bd = new THREE.CircleGeometry(0.036, 32); bd.translate(0, barY(0) + 0.004, ZR + 0.0065); kit.add('badge', bd); }
        // the stop light's haze (PlayerCar shows it on the brakes): a soft quad 0.11 m tall over the fascia's top
        if (!P.yLamps) { const gw = new THREE.PlaneGeometry(hw * 2 + 0.12, 0.11); gw.translate(0, recessTopY(0.4) - 0.01, ZR + 0.008); kit.add('brakeGlow', gw); }
      } else if (P.tailStyle === 'hyper') {
        // (a hypercar tail without the recess, as before M1b) one thin, full-width red bar under the deck's trailing
        // edge (the tail material, so it brightens on the brakes), tapered at its ends, in a gloss-black channel
        const Bh = P.bar?.h ?? 0.02, yb = yTop - 0.045, hw = Math.min((P.bar?.len ?? 1.66) / 2, tailX(yb) - 0.03);
        const ch = new THREE.ShapeGeometry(roundRect(hw * 2 + 0.04, Bh + 0.026, 0.013, 0, yb), 4); ch.translate(0, 0, ZR + 0.002);
        kit.add('trim', ch, null, 0.2);
        const bs = new THREE.Shape(), tp = 0.16;
        bs.moveTo(-hw, yb); bs.lineTo(-hw + tp, yb - Bh / 2); bs.lineTo(hw - tp, yb - Bh / 2); bs.lineTo(hw, yb); bs.lineTo(hw - tp, yb + Bh / 2); bs.lineTo(-hw + tp, yb + Bh / 2); bs.closePath();
        const bg = new THREE.ShapeGeometry(bs, 1); bg.translate(0, 0, ZR + 0.005);
        const bu = bg.attributes.uv as THREE.BufferAttribute, bp = bg.attributes.position;
        for (let k = 0; k < bu.count; k++) bu.setXY(k, 0.5 * (bp.getX(k) + hw) / (2 * hw), 0.3 + 0.4 * (bp.getY(k) - (yb - Bh / 2)) / Bh);
        kit.add('tail', bg);
        // the rear turn signals: the bar's outer 0.26 m each side, amber, a hair proud (shown by PlayerCar when lit)
        for (const sd of [-1, 1]) {
          const ss = new THREE.Shape(), x0 = hw - 0.26, h2 = Bh / 2 + 0.001;
          ss.moveTo(x0, yb - h2); ss.lineTo(hw - tp, yb - h2); ss.lineTo(hw + 0.002, yb); ss.lineTo(hw - tp, yb + h2); ss.lineTo(x0, yb + h2); ss.closePath();
          const sg = new THREE.ShapeGeometry(ss, 1); if (sd < 0) { sg.scale(-1, 1, 1); const ix = sg.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
          sg.translate(0, 0, ZR + 0.0065); sg.computeVertexNormals();
          kit.add(sd < 0 ? 'sigL' : 'sigR', sg, null, 0.05);
        }
        // the stop light's haze (PlayerCar shows it on the brakes): a soft quad 0.11 m tall over the bar and its channel
        const gw = new THREE.PlaneGeometry(hw * 2 + 0.12, 0.11); gw.translate(0, yb, ZR + 0.008); kit.add('brakeGlow', gw);
      } else {
        // Vela: one lit line across the whole tail, wrapping round the corners, over a gloss-black band
        // (the cars 2026-12-16 garage pass, the audit's item 4: from the chase camera the tail was a plain white panel with
        // a red hairline: the 22 mm bar mapped the lamp map's whole height, whose lit core is a quarter of it, so 5 mm of
        // it lit, a pixel or two at the chase camera's distance. Now a 9 cm gloss-black glass band carries a 30 mm bar lit
        // across its whole height, wrapping round the corners as before, and under each end of it five matrix cells, the
        // nose's 'sail' language; all under the band's and the lamps' own keys)
        const hw = tailX(yl) - 0.006, yb = yl + 0.008, BH = 0.03;
        const band = new THREE.ShapeGeometry(roundRect(hw * 2, 0.09, 0.02, 0, yl - 0.01), 4); band.translate(0, 0, ZR + 0.002);
        kit.add('trim', band, null, 0.2);
        const lit = (g: THREE.BufferGeometry, v0 = 0.38, v1 = 0.58) => {
          const uA = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uA.count; k++) uA.setY(k, v0 + (v1 - v0) * uA.getY(k));
          return g;
        };
        kit.add('tail', lit(bar(hw * 2 - 0.02, BH, yb)));
        for (const sd of [-1, 1]) {
          // round the corner: a strip on the side skin just ahead of the tail
          const rowsW: V3[][] = [];
          for (let k = 0; k <= 6; k++) { const z = ZR - 0.16 * (k / 6), x = sd * (body.side(z, yb) + 0.003); rowsW.push([v3(x, yb - BH / 2, z), v3(x, yb + BH / 2, z)]); }
          const wg = gridGeo(rowsW, { flip: sd > 0 }), wu = wg.attributes.uv as THREE.BufferAttribute;
          for (let k = 0; k < wu.count; k++) wu.setXY(k, 0.25, k % 2 ? 0.58 : 0.38);
          kit.add('tail', wg);
          // the five matrix cells under the bar's end, from 4 cm in from the corner inward
          for (let k = 0; k < 5; k++) {
            const cg = lit(bar(0.024, 0.016, yl - 0.032, ZR + 0.004, 0.25, 0.25));
            cg.translate(sd * (hw - 0.052 - k * 0.036), 0, 0); kit.add('tail', cg);
          }
        }
      }
      if (meshR && TRC) {
        // (the recessed tail: its hex mesh covers the whole floor, above)
      } else if (meshR) {
        const pts = meshR.getPoints(6), M = P.rearMesh!;
        kit.add('dark', gridGeo([pts.map((p) => v3(p.x, p.y, ZR)), pts.map((p) => v3(p.x, p.y, ZR - 0.1))], { flip: true }), null, 0.2);
        const back = new THREE.ShapeGeometry(meshR, 6); back.translate(0, 0, ZR - 0.1); kit.add('dark', back, null, 0.2);
        const hc = new THREE.ShapeGeometry(meshR, 6); hc.translate(0, 0, ZR - 0.03); kit.add('grille', hc, null, 1);
        const frame = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x * 1.012, M.cy + (p.y - M.cy) * 1.07)));
        frame.holes.push(new THREE.Path(pts));
        const fg = new THREE.ShapeGeometry(frame, 4); fg.translate(0, 0, ZR + 0.002); kit.add('trim', fg, null, 0.2);
      }
      // exhausts: thick-walled titanium tips with a rolled lip, sooty inside
      const tips: [number, number, number, number][] = P.exhaust === 'twin' ? [[0.135, 0.54, 1, 0.058], [-0.135, 0.54, 1, 0.058]]
        // (the garage pass, item 5: the Tempesta's pair drew as the GT's twin; now a centre-exit pair set close and higher
        // in its mesh, as a track car's)
        : P.exhaust === 'high' ? (P.id === 'rossini-corsa' ? [[0.08, P.rearMesh!.cy + 0.045, 1, 0.062], [-0.08, P.rearMesh!.cy + 0.045, 1, 0.062]] : [[0.11, P.rearMesh!.cy + 0.02, 1, 0.066], [-0.11, P.rearMesh!.cy + 0.02, 1, 0.066]])
          : P.exhaust === 'single' ? [[0, 0.4, 1.55, 0.05]]
            : [];
      // (round 4, the owner's 2026-11-23 rear34.png: three rounded-square outlets side by side on the centre line, out of
      // the honeycomb fascia; dark titanium walls with a sooty back)
      if (P.exhaust === 'centre') for (const x of [-0.125, 0, 0.125]) {
        const ow = 0.108, oh = 0.074, sh = roundRect(ow, oh, 0.02, 0, 0);
        sh.holes.push(new THREE.Path(roundRect(ow - 0.014, oh - 0.014, 0.014, 0, 0).getPoints(4).reverse()));
        const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.17, bevelEnabled: false, curveSegments: 4 }); tg.translate(x, 0.452, ZR - 0.14);
        kit.add('exhaustOC', tg);
        const bk = new THREE.ShapeGeometry(roundRect(ow - 0.012, oh - 0.012, 0.014, 0, 0), 4); bk.translate(x, 0.452, ZR - 0.12); kit.add('dark', bk, null, 0.1);
      }
      for (const [x, y, sx, r] of tips) {
        const k = r / 0.058;
        const tip = latheGeo([[0.058 * k, ZR - 0.12], [0.064 * k, ZR - 0.02], [0.067 * k, ZR + 0.022], [0.0635 * k, ZR + 0.034], [0.0575 * k, ZR + 0.026], [0.0565 * k, ZR - 0.16]], 40, 'z', { vScale: 0.1 });
        tip.scale(sx, 1, 1); tip.translate(x, y, 0);
        kit.add('exhaust', tip);
        const inner = new THREE.CircleGeometry(0.057 * k, 24); inner.scale(sx, 1, 1); inner.translate(x, y, ZR - 0.15); kit.add('dark', inner, null, 0.1);
      }
      // the lower tail: a carbon valance below the lamps' line, cut round the diffuser's mouth
      {
        const yv = P.tailLower ?? (P.tailStyle === 'brio' ? 0.36 : P.tailStyle === 'vela' ? 0.4 : hyper ? P.diffuser.h + 0.02 : 0.43), rightPts: [number, number][] = [];
        for (const p of tailSec) { if (p.x > 0 && p.y <= yv) rightPts.push([p.x, p.y]); }
        rightPts.sort((a, b) => a[1] - b[1]);
        if (rightPts.length) {
          const xAt = (y: number) => { let best = rightPts[0]; for (const p of rightPts) if (p[1] <= y) best = p; return best[0]; };
          const sh = new THREE.Shape(), Dh = P.diffuser.h;
          sh.moveTo(DIFF, YSILL); sh.lineTo(rightPts[0][0], rightPts[0][1]);
          for (const p of rightPts) sh.lineTo(p[0], p[1]);
          sh.lineTo(xAt(yv), yv); sh.lineTo(-xAt(yv), yv);
          for (const p of [...rightPts].reverse()) sh.lineTo(-p[0], p[1]);
          const DT = P.diffuser.top ?? DIFF;
          sh.lineTo(-DIFF, YSILL); sh.lineTo(-DT, Dh); sh.lineTo(DT, Dh); sh.closePath();
          const g = new THREE.ShapeGeometry(sh, 4); g.translate(0, 0, ZR + 0.004);
          kit.add(P.tailStyle === 'brio' || P.tailStyle === 'vela' ? 'trim' : 'carbon', g, null, 0.2);
          // the hypercar: the tail between the valance and the bar is gloss black, framed by the silver, with the
          // mesh and the plate set in it
          if (hyper && !TRC && P.tailStyle === 'hyper') {
            const yt = yTop - 0.045 - (P.bar?.h ?? 0.02) / 2 - 0.013, inset = 0.045, side: [number, number][] = [];
            for (const p of tailSec) if (p.x > 0 && p.y > yv && p.y < yt) side.push([p.x - inset, p.y]);
            side.sort((a, b) => a[1] - b[1]);
            const ps = new THREE.Shape();
            ps.moveTo(-(xAt(yv) - inset), yv); ps.lineTo(xAt(yv) - inset, yv);
            for (const q of side) ps.lineTo(q[0], q[1]);
            const xt = side.length ? side[side.length - 1][0] : xAt(yv) - inset;
            ps.lineTo(xt, yt); ps.lineTo(-xt, yt);
            for (const q of [...side].reverse()) ps.lineTo(-q[0], q[1]);
            ps.closePath();
            if (meshR) ps.holes.push(new THREE.Path(meshR.getPoints(6)));
            const pg = new THREE.ShapeGeometry(ps, 4); pg.translate(0, 0, ZR + 0.003);
            kit.add('trim', pg, null, 0.2);
          }
        }
      }
      // diffuser: a ramp up from the floor with strakes
      const D = P.diffuser, ramp: V3[][] = [];
      const yr = (t: number) => YSILL + 0.005 + (D.h - YSILL - 0.005) * (t * t * (3 - 2 * t));
      for (let k = 0; k <= 8; k++) { const t = k / 8, z = D.z0 + (ZR - D.z0) * t; ramp.push([v3(-DIFF, yr(t), z), v3(DIFF, yr(t), z)]); }
      kit.add('dark', gridGeo(ramp, { flip: true }), null, 1);
      // (a trapezoid mouth, the hypercar: the outer strakes are cut down to its slanted sides)
      const DT = D.top ?? DIFF, capY = (x: number) => Math.abs(x) <= DT ? D.h : YSILL + 0.005 + (D.h - YSILL - 0.005) * Math.max(0, (DIFF - Math.abs(x)) / (DIFF - DT));
      for (const x of D.fins) {
        const s = new THREE.Shape(), k0 = (capY(x) - YSILL - 0.005) / (D.h - YSILL - 0.005);
        // (finTail, the OC Hypercar's fins after the owner's references: tall carbon blades whose trailing edge stands
        // D.finTail behind the tail, raked forward from the floor up to the mouth's top, 12 mm thick; ported from the
        // unjudged G1 lane)
        const ft = D.finTail ?? 0, th = D.finW ?? (ft ? 0.012 : 0.008);
        s.moveTo(D.z0, YSILL + 0.005);
        // (judge round 2: their square tops read as flat cards hung under the tail; the references' fins rake: a short
        // upright trailing edge, then the top edge climbing forward to the mouth's top at the tail's face)
        if (ft) { s.lineTo(ZR + ft, YSILL - 0.02); s.lineTo(ZR + ft, YSILL + 0.1); s.lineTo(ZR + 0.012, (k0 >= 1 ? D.h : capY(x)) - 0.004); }
        else s.lineTo(ZR + 0.02, YSILL + 0.005);
        for (let k = 8; k >= 0; k--) { const t = k / 8; s.lineTo(D.z0 + (ZR - D.z0) * t, k0 >= 1 ? yr(t) : YSILL + 0.005 + (yr(t) - YSILL - 0.005) * k0); }
        const fin = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); fin.rotateY(-Math.PI / 2); fin.translate(x + th / 2, 0, 0);
        // (the hypercar's fins, judge round 1: a 2 cm twill that reads at the owner's matched cameras; the splitter's
        // 7.5 mm one averages to flat grey on a blade this size)
        kit.add(hyper ? 'carbon' : 'dark', fin, null, hyper ? 0.4 : 1);
        // (round 4, rear34.png: each block's top and trailing edge lit ice blue)
        if (hyper && ft && D.finW) {
          const yTop = (k0 >= 1 ? D.h : capY(x)) - 0.004, a = v3(x, yTop, ZR + 0.012), b = v3(x, YSILL + 0.1, ZR + ft), c = v3(x, YSILL - 0.015, ZR + ft);
          const slope = v3(0, b.z - a.z, -(b.y - a.y)).normalize(); if (slope.y < 0) slope.negate();
          const lp: V3[] = [], ln: V3[] = [];
          for (let j = 0; j <= 6; j++) { lp.push(a.clone().lerp(b, j / 6)); ln.push(slope); }
          for (let j = 1; j <= 3; j++) { lp.push(b.clone().lerp(c, j / 3)); ln.push(v3(0, 0, 1)); }
          ledStrip(lp, (i) => ln[i], 0.014, 0.002);
        }
      }
      // (2026-12-21, prize cars: the Tempesta's strip round its diffuser's mouth, as the hypercar's)
      if (P.id === 'rossini-corsa') {
        const e = 0.008, m = [v3(-DIFF - e, YSILL + 0.012, 0), v3(-DT - e, D.h + e, 0), v3(DT + e, D.h + e, 0), v3(DIFF + e, YSILL + 0.012, 0)], lp: V3[] = [];
        for (let k = 0; k < 3; k++) for (let j = 0; j < 8; j++) lp.push(m[k].clone().lerp(m[k + 1], j / 8).setZ(ZR + 0.008));
        lp.push(m[3].clone().setZ(ZR + 0.008)); ledStrip(lp, () => v3(0, 0, 1), 0.01, 0);
      }
      if (hyper) {
        // the plate (the OC mark), an LED outlining the diffuser's mouth and a small lit centre accent in it, and
        // two small cold-gas nozzles set into the diffuser between its centre strakes (dark: unseen at a glance)
        if (P.plate) {
          // (on the recess's floor when the tail is recessed)
          const zp = TRC ? ZR - TRC.depth + 0.004 : ZR;
          const pl = new THREE.PlaneGeometry(P.plate.w, P.plate.h); pl.translate(0, P.plate.y, zp + 0.014);
          kit.add('plate', pl);
          const pb = new RoundedBoxGeometry(P.plate.w + 0.02, P.plate.h + 0.02, 0.012, 2, 0.004); pb.translate(0, P.plate.y, zp + 0.007);
          kit.add('trim', pb, null, 0.1);
          // the reversing lamps: a slim lens either side of the plate in a gloss-black housing; the lit face
          // ('reverse') is shown by PlayerCar while the car is in reverse
          for (const sd of [-1, 1]) {
            const x = sd * (P.plate.w / 2 + 0.11);
            const hb = new RoundedBoxGeometry(0.15, 0.034, 0.012, 2, 0.005); hb.translate(x, P.plate.y, zp + 0.007); kit.add('trim', hb, null, 0.1);
            const lf = new THREE.PlaneGeometry(0.13, 0.016); lf.translate(x, P.plate.y, zp + 0.0135); kit.add('reverse', lf);
          }
        }
        // the LED outlines the mouth on the valance just outside it: across its top, down its slanted sides, and out
        // along the floor to the tail's corners (the sheet's REAR: the outline angles up from the corners)
        const Dh = D.h, DT = D.top ?? DIFF, yb = YSILL + 0.012, xc = body.side(ZR, yb) - 0.04, e = 0.009;
        const mouth = [v3(-xc, yb, 0), v3(-DIFF - e, yb, 0), v3(-DT - e * 0.7, Dh + e * 0.7, 0), v3(DT + e * 0.7, Dh + e * 0.7, 0), v3(DIFF + e, yb, 0), v3(xc, yb, 0)];
        const lp: V3[] = [];
        for (let k = 0; k < mouth.length - 1; k++) for (let j = 0; j < 8; j++) lp.push(mouth[k].clone().lerp(mouth[k + 1], j / 8).setZ(ZR + 0.006));
        lp.push(mouth[mouth.length - 1].clone().setZ(ZR + 0.006));
        ledStrip(lp, () => v3(0, 0, 1), 0.011, 0);
        // (round 4: the small lit accent in the mouth's middle is gone; rear34.png lights the fins' edges instead)
        if (P.thrusters) for (const sd of [-1, 1]) {
          const T = P.thrusters, x = sd * T.x;
          const noz = latheGeo([[T.r * 0.82, ZR - 0.12], [T.r, ZR - 0.05], [T.r, ZR - 0.012], [T.r * 0.86, ZR - 0.008], [T.r * 0.7, ZR - 0.03]], 24, 'z', { flip: true });
          noz.translate(x, T.y, 0); kit.add('trim', noz, null, 0.05);
          const nozIn = noz.clone(); { const ix = nozIn.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
          nozIn.computeVertexNormals(); kit.add('dark', nozIn, null, 0.05);
          const back = new THREE.CircleGeometry(T.r * 0.72, 20); back.translate(x, T.y, ZR - 0.06); kit.add('dark', back, null, 0.05);
        }
      }
      // the centre brake light (Corsa: a rain light in the diffuser, as on a race car)
      if (P.tailStyle === 'corsa') { const rl = bar(0.07, 0.03, YSILL + 0.1, ZR - 0.05); kit.add('tail', rl); }
    }
    yield;
    // side skirts: a carbon blade along each sill between the arches, flaring out at its foot (a dark band under
    // the paint, so the body reads lower and thinner from the side)
    if (keep(v3(0.9, 0.15, 0))) for (const sd of [1, -1]) {
      const z0 = ARCHES[0].z + ARCHES[0].cut + 0.012, z1 = ARCHES[1].z - ARCHES[1].cut - 0.012, rowsS: V3[][] = [];
      const fl = P.id === 'rossini-corsa' ? 0.05 : hyper ? 0.065 : 0.03;
      for (let k = 0; k <= 40; k++) {
        const z = z0 + (z1 - z0) * (k / 40), e = Math.min(1, Math.min(z - z0, z1 - z) / 0.05), f = Math.sqrt(e);
        const x = (y: number) => body.side(z, y);
        // (the hypercar's skirt stands taller: the sheet's dark band under the door's scoop)
        const yT = hyper ? 0.29 : 0.255, yM = hyper ? 0.21 : 0.19;
        rowsS.push([v3(sd * (x(yT) + 0.0015), yT, z), v3(sd * (x(yM) + 0.013 * f), yM, z), v3(sd * (x(YSILL) + fl * f), YSILL + 0.006, z), v3(sd * (x(YSILL) + (fl - 0.004) * f), YSILL - 0.006, z), v3(sd * (x(YSILL) - 0.01), YSILL - 0.008, z)]);
      }
      kit.add(P.id === 'vela-e' ? 'trim' : 'carbon', gridGeo(rowsS, { flip: sd > 0 }), null, 0.15);
      // (2026-12-21, prize cars: the Tempesta's light strips, the paid cars' two sill lines in its own warm gold)
      if (P.id === 'rossini-corsa') {
        const foot: V3[] = [], edge: V3[] = [];
        for (let k = 1; k < 40; k++) { const z = z0 + (z1 - z0) * (k / 40); foot.push(v3(sd * (body.side(z, YSILL) + fl + 0.001), YSILL, z)); }
        for (let k = 0; k <= 24; k++) { const z = z0 + 0.06 + (z1 - z0 - 0.12) * (k / 24); edge.push(v3(sd * (body.side(z, 0.262) + 0.004), 0.262, z)); }
        ledStrip(foot, () => v3(sd, 0, 0), 0.011, 0.0015); ledStrip(edge, () => v3(sd, 0, 0), 0.008, 0.002);
      }
      // the hypercar: an ice-blue LED along the skirt's outer foot
      if (hyper) {
        const lp: V3[] = [];
        for (let k = 1; k < 40; k++) { const z = z0 + (z1 - z0) * (k / 40); lp.push(v3(sd * (body.side(z, YSILL) + fl + 0.001), YSILL + 0.0, z)); }
        ledStrip(lp, () => v3(sd, 0, 0), P.face || P.fangs ? 0.013 : 0.01, 0.0015);
        // and a second line under the scoop, along the skirt's top edge (the sheet's upper sill light)
        const lu: V3[] = [];
        // (M1b: the length of the skirt under the door and the scoop, and wider, so it reads in the SIDE view)
        const za = P.flankBlade?.z0 ?? (P.face || P.fangs ? -0.95 : -0.55), zz = P.flankBlade?.z1 ?? (P.face || P.fangs ? 0.92 : 0.15), nn = P.face || P.fangs ? 30 : 16;
        // (judge round 1: under the side intake it stands 5 mm further out, clear of the intake's carbon frame, where
        // the two fought and the strip looked dashed)
        for (let k = 0; k <= nn; k++) { const z = za + (zz - za) * (k / nn), y = 0.272, o = IQ ? 0.005 * sstep(IQ[0][0] - 0.12, IQ[0][0], z) : 0; lu.push(v3(sd * (body.side(z, y) + 0.0125 + o), y, z)); }
        ledStrip(lu, () => v3(sd, 0, 0), P.face || P.fangs ? 0.016 : 0.008, 0.002);
      }
    }
    yield;
    // side intakes: an opening at the end of the scallop, with a gloss frame, honeycomb and a dark plenum
    if (INTAKE && keep(v3(0.9, 0.5, 0.7))) for (const sd of [1, -1]) {
      const I = INTAKE, nz = 10, ny = 8;
      const conf = (z: number, y: number, d: number) => v3(sd * (body.side(z, y) + d), y, z);
      const grid = (d: number, m = 0) => { const rr: V3[][] = []; for (let i = 0; i <= ny; i++) { const r: V3[] = []; for (let j = 0; j <= nz; j++) r.push(conf(I.z0 + m + (I.z1 - I.z0 - 2 * m) * (j / nz), I.y0 + m + (I.y1 - I.y0 - 2 * m) * (i / ny), d)); rr.push(r); } return rr; };
      const hc = gridGeo(grid(-0.012), { flip: sd < 0 });
      const huv = hc.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < huv.count; k++) huv.setXY(k, hc.attributes.position.getZ(k), hc.attributes.position.getY(k));
      kit.add('grille', hc);
      kit.add('dark', gridGeo(grid(-0.09), { flip: sd < 0 }), null, 0.2);
      const ring = (d: number, grow: number) => { const r: V3[] = []; const z0 = I.z0 - grow, z1 = I.z1 + grow, y0 = I.y0 - grow, y1 = I.y1 + grow; const k = 6;
        for (let j = 0; j < k; j++) r.push(conf(z0 + (z1 - z0) * (j / k), y0, d)); for (let j = 0; j < k; j++) r.push(conf(z1, y0 + (y1 - y0) * (j / k), d));
        for (let j = 0; j < k; j++) r.push(conf(z1 - (z1 - z0) * (j / k), y1, d)); for (let j = 0; j <= k; j++) r.push(conf(z0, y1 - (y1 - y0) * (j / k), d)); return r; };
      kit.add('dark', gridGeo([ring(0.001, 0), ring(-0.09, 0)], { flip: sd < 0 }), null, 0.2);
      kit.add(racy ? 'carbon' : 'trim', gridGeo([ring(0.003, 0.016), ring(0.003, 0)], { flip: sd < 0 }), null, 0.06);
    }
    yield;
    // a side intake shaped as a quad (the hypercar's deep intake under the haunch, at the end of the scoop): laid
    // on the skin rather than cut through it (a diagonal cut would step along the skin's quads), a dark plenum
    // in a slim carbon frame
    if (IQ && keep(v3(0.9, 0.45, 0.4))) for (const sd of [1, -1]) {
      const Q = IQ, nu = 14, nv = 10, fl = sd < 0;
      const zy = (u: number, v: number): [number, number] => {
        const bz = Q[0][0] + (Q[1][0] - Q[0][0]) * u, by = Q[0][1] + (Q[1][1] - Q[0][1]) * u;
        const tz = Q[3][0] + (Q[2][0] - Q[3][0]) * u, ty = Q[3][1] + (Q[2][1] - Q[3][1]) * u;
        return [bz + (tz - bz) * v, by + (ty - by) * v];
      };
      const conf = (u: number, v: number, d: number) => { const [z, y] = zy(u, v); return v3(sd * (body.side(z, y) + d), y, z); };
      const grid = (d: number) => { const rr: V3[][] = []; for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= nu; j++) r.push(conf(j / nu, i / nv, d)); rr.push(r); } return rr; };
      const gu = 1 / Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), gv = 1 / Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]);
      const ring = (d: number, g: number) => {
        const r: V3[] = [], k = 8, a0 = -g * gu, a1 = 1 + g * gu, b0 = -g * gv, b1 = 1 + g * gv;
        for (let j = 0; j < k; j++) r.push(conf(a0 + (a1 - a0) * (j / k), b0, d));
        for (let j = 0; j < k; j++) r.push(conf(a1, b0 + (b1 - b0) * (j / k), d));
        for (let j = 0; j < k; j++) r.push(conf(a1 - (a1 - a0) * (j / k), b1, d));
        for (let j = 0; j < k; j++) r.push(conf(a0, b1 - (b1 - b0) * (j / k), d));
        return r;
      };
      // (no mesh: the sheet's intake reads as a black opening). It stands off the analytic side (14 mm, 24 on the
      // coarser phone skin): the skin's chords cut across the scoop's crease and would show through anything closer
      const dI = high ? 0.014 : 0.024;
      // (the hypercar's own 'scoop' material, M1b repair: the dark of the others, drawn a few depth steps nearer, so the
      // skin under it can't fight through at any distance: at the lineup's 180 m one depth step is about 10 cm)
      kit.add(P.face ? 'scoop' : 'dark', gridGeo(grid(dI), { flip: fl }), null, 0.2);
      // (2026-11-23, the owner's references: a honeycomb mesh over it, 3 mm out, mapped in metres along the side)
      if (P.face) {
        const mg = gridGeo(grid(dI + 0.003), { flip: fl }), mu = mg.attributes.uv as THREE.BufferAttribute, mp = mg.attributes.position;
        for (let k = 0; k < mu.count; k++) mu.setXY(k, mp.getZ(k) * sd, mp.getY(k));
        kit.add('scoopMesh', mg);
      }
      kit.add('carbon', gridGeo([ring(0.003, 0.02), ring(dI + 0.003, 0.006), ring(dI + 0.003, -0.006), ring(dI - 0.006, -0.008)], { closeU: true, flip: fl }), null, CU(0.06));
      // (the Scarlatta, the owner's sheet: a stack of lit fins along the intake, fanning from its front corner to the rear)
      if (P.intakeFins) for (let j = 0; j < P.intakeFins; j++) {
        const v = (j + 0.6) / (P.intakeFins + 0.4), lp: V3[] = [];
        for (let k = 0; k <= 14; k++) lp.push(conf(0.08 + 0.78 * (1 - 0.45 * v) * (k / 14), v, dI + 0.022));
        ledStrip(lp, () => v3(sd, 0, 0), 0.01, 0.001);
      }
    }
    yield;
    // the Scarlatta's flank (pass 3, with flank() above): the channel's floor dark from behind the front wheel to its
    // rear wall, laid on the skin as the quad intake is: gloss carbon, a honeycomb mesh over its deep rear part (the
    // intake, its rear wall with it), a comb of gold-lit gills leaning back along that part, each as tall as the
    // channel is there, and a gold pinstripe under the lip
    if (FL && P.flankBlade && keep(v3(0.9, 0.45, 0.4))) for (const sd of [1, -1]) {
      const B = P.flankBlade, nu = high ? 72 : 36, nv = high ? 8 : 5, fl = sd < 0, dI = high ? 0.012 : 0.02;
      const zy = (u: number, v: number): [number, number] => { const z = B.z0 + (B.z1 - B.z0) * u, yb = FL.bot(z) + 0.012, yt = FL.top(z) - 0.01 - 0.3 * FL.lip(z); return [z, yb + (yt - yb) * v]; };
      const conf = (u: number, v: number, d: number) => { const [z, y] = zy(u, v); return v3(sd * (body.side(z, y) + d), y, z); };
      const grid = (d: number, u0: number, u1: number, n: number) => { const rr: V3[][] = []; for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= n; j++) r.push(conf(u0 + (u1 - u0) * (j / n), i / nv, d)); rr.push(r); } return rr; };
      kit.add('scoop', gridGeo(grid(dI, 0, 1, nu), { flip: fl }), null, 0.2);
      const mg = gridGeo(grid(dI + 0.003, 0, 1, nu), { flip: fl }), mu = mg.attributes.uv as THREE.BufferAttribute, mp = mg.attributes.position;
      for (let k = 0; k < mu.count; k++) mu.setXY(k, mp.getZ(k) * sd, mp.getY(k));
      kit.add('scoopMesh', mg);
      for (let j = 0; j < B.gills; j++) {
        const z0 = THREE.MathUtils.lerp(B.gillZ[0], B.gillZ[1], j / (B.gills - 1));
        const u0 = (z0 - B.z0) / (B.z1 - B.z0), lp: V3[] = [];
        for (let k = 0; k <= 8; k++) { const v = 0.12 + 0.7 * (k / 8); lp.push(conf(u0 + 0.05 * (v - 0.12), v, dI + 0.018)); }
        ledStrip(lp, () => v3(sd, 0, 0), 0.014, 0.001);
      }
      const pin: V3[] = []; for (let k = 0; k <= 60; k++) pin.push(conf(0.02 + 0.95 * (k / 60), 1.04, 0.004));
      ledStrip(pin, () => v3(sd, 0, 0), 0.007, 0.001);
    }
    yield;
    // engine-cover louvres between the haunches: dark well, gloss blades
    if (LOUVRE && keep(v3(0, 1.0, 1.3))) {
      const L = LOUVRE, well: V3[][] = [];
      for (let i = 0; i <= 12; i++) { const z = L.z0 + (L.z1 - L.z0) * (i / 12), r: V3[] = []; for (let j = 0; j <= 8; j++) { const x = -L.x + 2 * L.x * (j / 8); r.push(v3(x, body.top(z, Math.abs(x)) - 0.05, z)); } well.push(r); }
      kit.add('dark', gridGeo(well, { flip: false }), null, 0.2);
      const edge: V3[] = [];
      const k = 10; for (let j = 0; j <= k; j++) edge.push(v3(-L.x + 2 * L.x * j / k, 0, L.z0)); for (let j = 1; j <= k; j++) edge.push(v3(L.x, 0, L.z0 + (L.z1 - L.z0) * j / k));
      for (let j = 1; j <= k; j++) edge.push(v3(L.x - 2 * L.x * j / k, 0, L.z1)); for (let j = 1; j <= k; j++) edge.push(v3(-L.x, 0, L.z1 - (L.z1 - L.z0) * j / k));
      const top = edge.map((p) => v3(p.x, body.top(p.z, Math.abs(p.x)) + 0.001, p.z)), bot = edge.map((p) => v3(p.x, body.top(p.z, Math.abs(p.x)) - 0.05, p.z));
      kit.add('dark', gridGeo([top, bot], { flip: false }), null, 0.2);
      // a flange round the opening, on the paint, that covers the skin's stepped edge
      const fl = edge.map((p) => { const d = v3(Math.sign(p.x) * (Math.abs(Math.abs(p.x) - L.x) < 1e-4 ? 1 : 0), 0, Math.abs(p.z - L.z0) < 1e-4 ? -1 : Math.abs(p.z - L.z1) < 1e-4 ? 1 : 0); const q = p.clone().addScaledVector(d, 0.022); return v3(q.x, body.top(q.z, Math.abs(q.x)) + 0.002, q.z); });
      kit.add('trim', gridGeo([fl, top.map((p) => p.clone().setY(p.y + 0.001))], { flip: false }), null, 0.1);
      // (the free cars' round 2, audit item 8: from the chase camera the panel drew as one flat dark slab, gloss black
      // blades over a black well. The blades now in the body's paint, so it
      // reads as a slatted engine lid; and down its middle, between two banks of blades, the engine's top under them:
      // the GT's two cam covers, the Folata's one, the Tempesta's carbon plenum, each a step under the skin)
      const cw = L.engine === 'twin' ? 0.19 : L.engine === 'one' ? 0.1 : L.engine === 'carbon' ? 0.13 : 0;
      for (let b = 0; b < L.n; b++) {
        const z = L.z0 + 0.06 + (L.z1 - L.z0 - 0.12) * (b / (L.n - 1));
        for (const [xa, xb, nj] of (cw ? [[-L.x + 0.01, -cw, 5], [cw, L.x - 0.01, 5]] : [[-L.x + 0.01, L.x - 0.01, 10]]) as [number, number, number][]) {
          const r0: V3[] = [], r1: V3[] = [];
          const r2: V3[] = [];
          for (let j = 0; j <= nj; j++) { const x = xa + (xb - xa) * (j / nj), y = body.top(z, Math.abs(x)); r0.push(v3(x, y - 0.002, z - 0.03)); r1.push(v3(x, y - 0.03, z + 0.03)); r2.push(v3(x, y - 0.0235, z + 0.016)); }
          kit.add(L.blade ?? 'trim', gridGeo([r0, r1], { flip: false }), null, 0.2);
          // (a painted blade's shadowed rear edge, a hair over it: the gaps between them hide from the chase camera)
          if (L.blade) kit.add('dark', gridGeo([r2.map((p) => v3(p.x, p.y + 0.0012, p.z)), r1.map((p) => v3(p.x, p.y + 0.0012, p.z))], { flip: false }), null, 0.2);
        }
      }
      if (cw) {
        const key = L.engine === 'carbon' ? 'carbon' : 'exhaust', za = L.z0 + 0.03, zb = L.z1 - 0.03;
        const banks: [number, number][] = L.engine === 'twin' ? [[-0.1, 0.075], [0.1, 0.075]] : [[0, cw - 0.015]];
        for (const [cx, hw] of banks) {
          const row = (z: number) => { const lo = body.top(z, Math.abs(cx)) - 0.048, hi = body.top(z, Math.abs(cx)) - 0.01;
            return [v3(cx - hw, lo, z), v3(cx - hw + 0.012, hi, z), v3(cx - hw + 0.03, hi + 0.004, z), v3(cx + hw - 0.03, hi + 0.004, z), v3(cx + hw - 0.012, hi, z), v3(cx + hw, lo, z)]; };
          const rows: V3[][] = []; for (let i = 0; i <= 10; i++) rows.push(row(za + (zb - za) * (i / 10)));
          kit.add(key, gridGeo(rows, { flip: false }), null, 0.2);
          // its rear end, square to the chase camera
          const e = row(zb); kit.add(key, gridGeo([e, e.map((p) => v3(p.x, body.top(zb, Math.abs(cx)) - 0.048, p.z))], { flip: false }), null, 0.2);
          // (the cam covers' ribs: three raised bars across each)
          if (L.engine === 'twin') for (let r = 0; r < 3; r++) {
            const z = za + 0.18 + (zb - za - 0.36) * (r / 2), y = body.top(z, Math.abs(cx)) - 0.004;
            kit.add(key, gridGeo([[v3(cx - hw + 0.02, y - 0.006, z - 0.02), v3(cx + hw - 0.02, y - 0.006, z - 0.02)], [v3(cx - hw + 0.02, y, z), v3(cx + hw - 0.02, y, z)], [v3(cx - hw + 0.02, y - 0.006, z + 0.02), v3(cx + hw - 0.02, y - 0.006, z + 0.02)]], { flip: false }), null, 0.2);
          }
        }
      }
    }
    yield;
    // the roof scoop (Corsa): a carbon periscope on the roof's crown, its mouth facing forward over the windscreen
    if (P.scoop && keep(v3(0, 1.3, 0.4))) {
      const z0 = 0.18, z1 = 0.8, rowsS: V3[][] = [], nA = 14;
      const hAt = (z: number) => 0.095 * (1 - sstep(z0 + 0.12, z1, z)) * sstep(z0 - 0.02, z0 + 0.03, z), wAt = (z: number) => 0.16 - 0.05 * sstep(z0, z1, z);
      const zsS: number[] = []; for (let k = 0; k <= 22; k++) zsS.push(z0 + (z1 - z0) * (k / 22));
      for (const z of zsS) {
        const r: V3[] = [], w = wAt(z), h = hAt(z);
        for (let j = 0; j <= nA; j++) {
          const a = Math.PI * (j / nA), cx = Math.cos(a), sy = Math.sin(a);
          const x = Math.sign(cx) * Math.pow(Math.abs(cx), 0.45) * w, base = body.top(z, Math.abs(x)) - 0.004;
          r.push(v3(x, base + Math.pow(sy, 0.35) * (h + 0.004), z));
        }
        rowsS.push(r);
      }
      if (P.chevrons) {
        // Keep the forward intake, open the back of its shell above three
        // transverse slats laid on the canopy itself.
        rowsS.length = 10;
        const last = rowsS[rowsS.length - 1];
        const lip = last.map(p => v3(.88*p.x, THREE.MathUtils.lerp(last[0].y,p.y,.8),p.z-.004));
        kit.add('carbon', gridGeo([last,lip], { flip:true }), null, CU(.06));
        const back = new THREE.ShapeGeometry(new THREE.Shape(lip.map(p=>new THREE.Vector2(p.x,p.y))));
        kit.add('scoopMesh',back.translate(0,0,lip[0].z-.001),null,.86);
        for (let j=0;j<3;j++) {
          const z=.704+.145*j, w=.181-.019*j;
          const slat=(dz:number,dy:number)=>Array.from({length:13},(_,i)=>{
            const x=w*(i/6-1);
            return v3(x,body.top(z+dz,Math.abs(x))+dy,z+dz);
          });
          kit.add('rubber',gridGeo([slat(0,.004),slat(.07,.025),slat(.076,.005)]),null,.05);
        }
      }
      kit.add('carbon', gridGeo(rowsS, { flip: false }), null, CU(0.06));
      // the mouth: a dark face with a mesh, framed by the shell's lip
      const r0 = rowsS[0].map((p) => p.clone()), r1 = rowsS[2].map((p) => p.clone());
      const mouth = new THREE.Shape(r1.map((p) => new THREE.Vector2(p.x * 0.88, r0[0].y + (p.y - r0[0].y) * 0.85)));
      const mg = new THREE.ShapeGeometry(mouth, 2); mg.rotateY(Math.PI); mg.translate(0, 0, zsS[2] - 0.003); mg.scale(-1, 1, 1);
      kit.add('grille', mg, null, 1);
      const lip = gridGeo([r0, r0.map((p) => v3(p.x * 0.88, r0[0].y + (p.y - r0[0].y) * 0.85, p.z + 0.03))], { flip: true });
      kit.add('carbon', lip, null, CU(0.06));
    }
    yield;
    // the rear wing (Corsa): an inverted, cambered main plane with a gurney flap, end plates and swan-neck mounts
    // that hang it from above (the underside, which does the work, stays clean)
    if (P.wing && keep(v3(0, 1.2, ZR - 0.2))) {
      const W = P.wing, aoa = 0.12, nC = 18;
      const sect: [number, number][] = [];
      // a 12 % section with 6 % camber, curved down (inverted): points round from the trailing edge, over the top
      for (let k = 0; k <= nC; k++) { const t = 1 - k / nC, xc = t, th = 0.12 * 5 * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4), cm = -0.06 * 4 * xc * (1 - xc); sect.push([xc, cm + th]); }
      for (let k = 1; k <= nC; k++) { const t = k / nC, xc = t, th = 0.12 * 5 * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4), cm = -0.06 * 4 * xc * (1 - xc); sect.push([xc, cm - th]); }
      // chord along +z (leading edge forward = -z), tilted trailing edge up
      const toCar = (xc: number, yc: number, x: number) => {
        const zz = (xc - 0.3) * W.chord, yy = yc * W.chord;
        return v3(x, W.y + yy * Math.cos(aoa) + zz * Math.sin(aoa), W.z + zz * Math.cos(aoa) - yy * Math.sin(aoa));
      };
      const xsW: number[] = []; for (let k = 0; k <= 16; k++) xsW.push(-W.span / 2 + W.span * (k / 16));
      const wingRows = xsW.map((x) => sect.map(([a, b]) => toCar(a, b, x)));
      kit.add('carbon', gridGeo(wingRows, { flip: true }), null, CU('keep'));
      // gurney flap along the trailing edge
      const te0 = toCar(1, 0, -W.span / 2), te1 = toCar(1, 0, W.span / 2);
      const gf = new THREE.BoxGeometry(W.span, 0.022, 0.004); gf.translate(0, (te0.y + te1.y) / 2 + 0.01, te0.z + 0.001); kit.add('trim', gf, null, 0.05);
      // end plates
      for (const sd of [-1, 1]) {
        const ep = new THREE.Shape(); const zc = W.z, yc = W.y;
        // W.plate (the hypercar): bigger, swept plates [length, height] whose trailing edge stands just behind the
        // wing's, with an LED along it
        const PL = W.plate, x1 = zc + W.chord * 0.78, x0 = PL ? x1 - PL[0] : 0, H = PL ? PL[1] : 0;
        if (PL) { ep.moveTo(x0, yc - H * 0.3); ep.lineTo(x1 - 0.06, yc - H * 0.58); ep.lineTo(x1, yc + H * 0.42); ep.lineTo(x0 + 0.16, yc + H * 0.2); ep.closePath(); }
        else { ep.moveTo(zc - W.chord * 0.45, yc - 0.1); ep.lineTo(zc + W.chord * 0.85, yc - 0.12); ep.lineTo(zc + W.chord * 0.85, yc + 0.11); ep.lineTo(zc - W.chord * 0.2, yc + 0.06); ep.closePath(); }
        const eg = new THREE.ExtrudeGeometry(ep, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
        eg.rotateY(-Math.PI / 2); eg.translate(sd * (W.span / 2 + 0.004) + (sd > 0 ? 0.008 : 0), 0, 0);
        kit.add('carbon', eg, null, CU(0.05));
        if (PL) {
          const xo = sd * (W.span / 2 + 0.0145), a = v3(xo, yc - H * 0.58 + 0.01, x1 - 0.06 - 0.012), b = v3(xo, yc + H * 0.42 - 0.012, x1 - 0.012);
          const lp: V3[] = []; for (let k = 0; k <= 6; k++) lp.push(a.clone().lerp(b, k / 6));
          ledStrip(lp, () => v3(sd, 0, 0), 0.01, 0.001);
        }
      }
      // an LED along the flap's top edge (the hypercar)
      if (W.plate) { const y = (te0.y + te1.y) / 2 + 0.021, z = te0.z + 0.0035; ledStrip([v3(-W.span / 2 + 0.01, y, z), v3(0, y, z), v3(W.span / 2 - 0.01, y, z)], () => v3(0, 0.3, 1).normalize(), 0.006, 0.0005); }
      // swan necks: from the deck behind the louvres, up and back over the wing, down onto its upper surface
      for (const sd of [-1, 1]) {
        const x = sd * W.mountX, zb = W.z - 0.42, yb = body.top(zb, Math.abs(x)) - 0.01;
        const top = toCar(0.45, 0.05, x);
        const pts: V3[] = [];
        for (let k = 0; k <= 14; k++) {
          const t = k / 14;
          // a smooth hook: rise steeply, arc over, drop onto the wing
          const zz = zb + (top.z - zb) * Math.sin(t * Math.PI / 2) ** 0.8, yy = yb + (top.y + 0.1 - yb) * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) - (t > 0.8 ? (t - 0.8) / 0.2 * 0.1 : 0);
          pts.push(v3(x, yy, zz));
        }
        pts[pts.length - 1].copy(top).setY(top.y + 0.005);
        // (the hypercar, judge round 1: slim single blades, 3.6 cm deep tapering to 2.4 cm at the wing, as the
        // references' swan necks; the Corsa keeps its 6.4 cm struts)
        // (judge round 2: at 4.5 mm by 1.8 cm they read as wire hooks at every angle; the references' necks are broad flat
        // blades: 7 cm of chord in the car's own plane tapering to 4 cm at the wing, 8 mm thick, a flat section)
        const sl = P.wing.plate ? 1 : 0;
        // (round 4, the owner's 2026-11-23 side.png and rear34.png: broader still, 15 cm of chord at the deck tapering to
        // 9 cm at the wing, so from behind they read as plates, not hooks)
        kit.add('carbon', tubeGeo(pts, () => (sl ? 0.005 : 0.006), sl ? 14 : 8, { rb: (i) => (sl ? 0.075 - 0.03 * (i / 14) : 0.032), up: v3(1, 0, 0) }), null, CU(0.05));
        const foot = new RoundedBoxGeometry(sl ? 0.026 : 0.04, 0.02, sl ? 0.16 : 0.1, 2, 0.006); foot.translate(x, yb + 0.006, zb + 0.01); kit.add('trim', foot);
      }
    }
    yield;
    // the hypercar's twin fins: thin blades standing on the rear deck either side of the spine, rising toward the
    // back and dropping off over the tail
    if (P.fins && keep(v3(0.5, 1.0, 1.4))) for (const sd of [-1, 1]) {
      const F = P.fins, rowsF: V3[][] = [], n = 28;
      for (let k = 0; k <= n; k++) {
        const t = k / n, z = F.z[0] + (F.z[1] - F.z[0]) * t, x = sd * (F.x[0] + (F.x[1] - F.x[0]) * t);
        const h = F.h * sstep(0, 0.55, t) * (1 - 0.85 * sstep(0.88, 1, t)), base = body.top(z, Math.abs(x)) - 0.008;
        const th = 0.012 * (1 - 0.4 * t), top = base + 0.008 + h;
        rowsF.push([v3(x - th, base, z), v3(x - th * 0.5, top, z), v3(x + th * 0.5, top, z), v3(x + th, base, z)]);
      }
      kit.add('paint', gridGeo(rowsF, { flip: true }), null, 1);
    }
    yield;
    // the hypercar's rear deck under the wing (M1b): a louvred vent either side of the spine
    if (P.deckVents && keep(v3(0.3, 0.8, 1.9))) for (const sd of [-1, 1]) {
      const V = P.deckVents;
      topVent(kit, sd > 0 ? V.x[0] : -V.x[1], sd > 0 ? V.x[1] : -V.x[0], V.z[0], V.z[1], V.n);
    }
    yield;
    // (Sunday's cars pass B, the owner 2026-12-03: "all the intricate details of a usual exotic hypercar") the Rovente's
    // engine cover: a vent either side of the black spine's middle (P.deckMesh), the dark hex mesh of its flank's intake
    // laid 3 mm over the deck between z[0] and z[1], from x[0] off the centre out to the spine's edge less x[1], in a metal
    // frame (the rear grille's metal, its uv on a wire crossing) 8 mm wide; the chase camera looks down on it
    if (P.deckMesh && keep(v3(0.2, 0.8, 1.6))) for (const sd of [-1, 1]) {
      const DM = P.deckMesh, [z0, z1] = DM.z, edge = (z: number) => DM.edge[0] + (DM.edge[1] - DM.edge[0]) * clamp((z - DM.edgeZ[0]) / (DM.edgeZ[1] - DM.edgeZ[0]), 0, 1) - DM.x[1];
      const at = (u: number, z: number, lift: number) => { const x = DM.x[0] + (edge(z) - DM.x[0]) * u; return v3(sd * x, body.top(z, x) + lift, z); };
      const NZ = 14, NU = 6, rows: V3[][] = [];
      for (let k = 0; k <= NZ; k++) { const z = z0 + (z1 - z0) * (k / NZ), row: V3[] = []; for (let j = 0; j <= NU; j++) row.push(at(j / NU, z, 0.003)); rows.push(row); }
      let mg = gridGeo(rows, { flip: sd > 0 });
      if ((mg.attributes.normal as THREE.BufferAttribute).getY(0) < 0) mg = gridGeo(rows, { flip: sd < 0 });
      { const mu = mg.attributes.uv as THREE.BufferAttribute, mp = mg.attributes.position; for (let k = 0; k < mu.count; k++) mu.setXY(k, mp.getX(k), mp.getZ(k)); }
      kit.add('scoopMesh', mg);
      // the frame: a strip round the panel's edge, 8 mm wide, 4 mm over the deck
      const ring: { p: V3; o: V3 }[] = [], w = 0.008;
      for (let j = 0; j <= NU; j++) ring.push({ p: at(j / NU, z0, 0.004), o: v3(0, 0, -1) });
      for (let k = 1; k <= NZ; k++) { const z = z0 + (z1 - z0) * (k / NZ); ring.push({ p: at(1, z, 0.004), o: v3(sd, 0, 0) }); }
      for (let j = NU - 1; j >= 0; j--) ring.push({ p: at(j / NU, z1, 0.004), o: v3(0, 0, 1) });
      for (let k = NZ - 1; k >= 1; k--) { const z = z0 + (z1 - z0) * (k / NZ); ring.push({ p: at(0, z, 0.004), o: v3(-sd, 0, 0) }); }
      const fr = gridGeo([[...ring, ring[0]].map((r) => r.p), [...ring, ring[0]].map((r) => { const q = r.p.clone().addScaledVector(r.o, w); q.y = body.top(q.z, Math.abs(q.x)) + 0.004; return q; })], { flip: sd > 0 });
      let fg = fr; if ((fg.attributes.normal as THREE.BufferAttribute).getY(0) < 0) fg = gridGeo([[...ring, ring[0]].map((r) => r.p), [...ring, ring[0]].map((r) => { const q = r.p.clone().addScaledVector(r.o, w); q.y = body.top(q.z, Math.abs(q.x)) + 0.004; return q; })], { flip: sd < 0 });
      // (cars round 2: its uv a whole number of tiles out along u, DECK_FRAME_U, the same wire crossing as (0, 0): the toon
      // twin reads it as the vents' frame and draws it dark, car-mats metalMesh)
      { const fu = fg.attributes.uv as THREE.BufferAttribute, fx = DECK_FRAME_U * 0.15; for (let k = 0; k < fu.count; k++) fu.setXY(k, fx, 0); }
      kit.add('grilleMesh', fg);
    }
    yield;
    // (before M1b: arched ribs across each opening beside the spine)
    if (P.deckRibs && keep(v3(0.5, 0.9, 1.4))) for (const sd of [-1, 1]) for (const z of P.deckRibs.z) {
      const [x0, x1] = P.deckRibs.x, path: V3[] = [];
      for (let k = 0; k <= 10; k++) { const t = k / 10, x = x0 + (x1 - x0) * t; path.push(v3(sd * x, body.top(z, x) - 0.004 + 0.045 * Math.sin(Math.PI * t) ** 0.7, z)); }
      kit.add('chrome', tubeGeo(path, () => 0.007, 8, { rb: () => 0.012 }), null, 0.1);
    }
    yield;
    // the glass roof's frit is part of the panel; flush handles get a satin strip in the slot
    if (P.handles === 'flush' && keep(v3(0.9, 0.8, 0))) for (const sd of [1, -1]) {
      const z1 = P.door[2][0] - 0.12, z0 = z1 - 0.2, y = P.door[2][1] - 0.13 + 0.013, rowsH: V3[][] = [];
      for (let k = 0; k <= 6; k++) { const z = z0 + 0.01 + (z1 - z0 - 0.02) * (k / 6); rowsH.push([v3(sd * (body.side(z, y - 0.006) + 0.0012), y - 0.006, z), v3(sd * (body.side(z, y + 0.006) + 0.0012), y + 0.006, z)]); }
      kit.add('chrome', gridGeo(rowsH, { flip: sd > 0 }), null, 0.05);
    }
    yield;
    // wipers parked along the base of the windscreen (not on the hypercar: its narrow screen's wiper would park under
    // the cowl, out of sight, and isn't modelled; the two standard ones reached past its glass and lay across the
    // driver's view of the road as two dark bars)
    if (wipers && P.noseStyle !== 'hyper' && keep(v3(0, 0.9, WS.zb + 0.05))) for (const [px, len] of [[-0.06, 0.6], [0.6, 0.5]] as [number, number][]) {
      const path: V3[] = [];
      for (let k = 0; k <= 10; k++) { const x = px - len * (k / 10), z = WS.zb + 0.05 + 0.012 * (k / 10); path.push(v3(x, body.top(z, Math.abs(x)) + 0.016, z)); }
      kit.add('dark', tubeGeo(path, () => 0.007, 6, { rb: () => 0.004 }), null, 0.1);
      const blade = path.map((p) => p.clone().add(v3(0, -0.008, -0.012)));
      kit.add('rubber', tubeGeo(blade, () => 0.004, 5, { rb: () => 0.006 }), null, 0.1);
    }
    yield;
    // badges: the R (or the V) on the nose, the wordmark on the tail (the hypercar's OC sits on the silver just above
    // the bonnet's leading edge, the black lower nose below it)
    // (noseBadge, the Rovente: on the nose's front face at that height, facing along the skin's normal there)
    if (P.noseBadge && keep(v3(0, 0.5, ZF + 0.1))) {
      const nrm = v3(0, 0, -1), p = frontSkin(0, P.noseBadge.y, P.fangs ? -0.0002 : 0.0035, nrm);
      // (fangs: flat on the bonnet's middle crease, square to its line)
      if (P.fangs) { const zb = -2.366; p.set(0, body.top(zb, 0) + 0.0005, zb); nrm.set(0, 1, -(body.top(zb + 0.06, 0) - body.top(zb, 0)) / 0.06).normalize(); }
      const disc = new THREE.CircleGeometry(P.noseBadge.r, 40);
      // (its up the world's up laid on the skin, its face along the normal: upright and unmirrored seen from ahead)
      const up = v3(0, 1, 0).addScaledVector(nrm, -nrm.y).normalize(), right = up.clone().cross(nrm).normalize();
      disc.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, nrm)); disc.translate(p.x, p.y, p.z);
      // (fangs: a flat medal set on the bonnet's crease, gold over black, its black side running back into the paint)
      if (P.fangs) {
        disc.translate(nrm.x * 0.002, nrm.y * 0.002, nrm.z * 0.002);
        const ring = (r: number, d: number) => Array.from({ length: 41 }, (_, k) => { const a = k / 40 * Math.PI * 2; return p.clone().addScaledVector(right, r * Math.cos(a)).addScaledVector(up, r * Math.sin(a)).addScaledVector(nrm, d); });
        const R = P.noseBadge.r;
        // (rigid: the plan sweep would bend the round medal into a shield)
        kit.rigid(() => { for (const flip of [false, true]) kit.add('trim', gridGeo([ring(0, 0.001), ring(R + 0.003, 0.001), ring(R + 0.004, -0.05)], { flip }), null, 0.1); });
      }
      const put = () => kit.add(P.goldBadge ? 'emblem' : 'badge', disc);
      if (P.fangs) kit.rigid(put); else put();
    } else if (keep(v3(0, 0.5, ZF + 0.1))) {
      const z = P.noseStyle === 'vela' ? ZF + 0.16 : hyper ? ZF + 0.13 : ZF + 0.1, y = body.top(z, 0), nrm = body.topNormal(0, z);
      const disc = new THREE.CircleGeometry(hyper ? 0.034 : 0.03, 32);
      const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), nrm);
      disc.applyQuaternion(q); disc.translate(0, y + 0.0025, z);
      kit.add('badge', disc);
    }
    yield;
    if (!hyper && keep(v3(0, 0.86, ZR))) {
      const yw = P.tailStyle === 'brio' ? 0.5 : P.tailStyle === 'vela' ? body.shoulder(ZR).Ys - ends(ZR)[1] - 0.165 : body.shoulder(ZR).Ys - ends(ZR)[1] - 0.03;
      const w = new THREE.PlaneGeometry(0.36, 0.045); w.translate(0, P.tailStyle === 'gt' || P.tailStyle === 'corsa' ? Math.min(yw, 0.885) : yw, ZR + 0.003); kit.add('word', w);
    }
    fronts = null;
  }

  // ---------------------------------------------------------------------------------------------- a cabin seen through the glass
  // for outside views only: the shapes of the cockpit (dash and binnacle, the wheel, two bucket seats with their
  // bolsters and head sections, the console, the bulkhead) in flat materials, so the windows look into a cabin
  function cabinSilhouette(kit: Kit) {
    // a car whose driver sits lower (the hypercar's seatDrop) has its seats, wheel and hoop lowered with them (and,
    // seated further forward, its seats, wheel and dash moved forward: seatFwd; the hoop and bulkhead stay)
    const drop = P.seatDrop ?? 0, fwd = P.seatFwd ?? 0;
    // (the hypercar's: every point outside its skin moved 4.5 cm under it (like the roll hoop), body.keepInside: its dash's box and its seats' head
    // sections came out through the paint at the windscreen's foot and behind the side windows)
    const tuck = (g: THREE.BufferGeometry) => {
      if (P.interior !== 'hyper') return g;
      const pa = g.attributes.position as THREE.BufferAttribute, q = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) { q.fromBufferAttribute(pa, i); if (body.keepInside(q, 0.045, { clear: true, wells: true })) pa.setXYZ(i, q.x, q.y, q.z); }
      return g;
    };
    const put = (key: string, g: THREE.BufferGeometry, m: THREE.Matrix4) => kit.add(key, tuck(drop || fwd ? g.applyMatrix4(m).translate(0, -drop, -fwd) : g.applyMatrix4(m)), null, 0.3);
    const rb = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);
    const D = P.cabinW;
    // (the hypercar's dash is a fine grid, so its top can follow the sunken bonnet's rear and the cowl under it, and only
    // as wide as its windscreen's foot: as one rounded box door to door its top stood out over the bonnet in front of
    // the glass, a dark rim round the glass's foot, and its corners showed in the front wheel wells)
    put('interior', P.interior === 'hyper' ? new THREE.BoxGeometry(2 * (WS.xb + 0.03), 0.2, 0.46, 24, 4, 12) : rb(D * 2 - 0.01, 0.2, 0.46, 0.06), mat(0, 0.755, -0.88, -0.08));
    put('interior', rb(P.interior === 'vela' ? 0.9 : 0.5, 0.11, 0.2, 0.04), mat(-(P.seatX ?? 0.37) + (P.interior === 'vela' ? 0.2 : 0), 0.86, -0.66, -0.3));
    put('interior', rb(0.24, 0.34, 1.0, 0.04), mat(0, 0.28, -0.15));
    // the bulkhead follows the canopy, so nothing pokes out through the roof
    {
      const z = 0.56, pts: THREE.Vector2[] = [new THREE.Vector2(D - 0.02, 0.45)];
      for (let k = 0; k <= 14; k++) { const y = 0.82 + (body.top(z, 0) - 0.06 - 0.82) * (k / 14); pts.push(new THREE.Vector2(Math.max(0.02, body.canopyX(z, y) - 0.04), y)); }
      const all = [...pts, ...pts.slice().reverse().map((p) => new THREE.Vector2(-p.x, p.y))];
      const g = new THREE.ShapeGeometry(new THREE.Shape(all), 2); g.rotateY(Math.PI); g.translate(0, 0, z);
      kit.add('interior', g, null, 0.3);
    }
    put('interior', new THREE.TorusGeometry(0.178, 0.022, 8, 32), mat(-(P.seatX ?? 0.37), 0.8, -0.42, -0.38));
    put('interior', rb(0.2, 0.13, 0.06, 0.03), mat(-(P.seatX ?? 0.37), 0.8, -0.43, -0.38));
    const SX = P.seatX ?? 0.37;
    for (const sx of [-SX, SX]) {
      put('seatSil', rb(0.5, 0.11, 0.5, 0.045), mat(sx, 0.29, 0.03));
      const tilt = -0.38;
      put('seatSil', rb(0.34, 0.6, 0.1, 0.04), mat(sx, 0.62, 0.38, tilt));
      for (const s of [-1, 1]) put('seatSil', rb(0.08, 0.56, 0.16, 0.035), mat(sx + s * 0.2, 0.6, 0.39, tilt, 0, s * 0.08));
      put('seatSil', rb(0.27, 0.2, 0.11, 0.05), mat(sx, 1.02, 0.52, tilt));
    }
    // the Corsa's roll hoop behind the seats: a half-circle lowered with the driver, each point kept 4.5 cm (a disc
    // that size) inside the canopy's flank and top, like the bulkhead. The hypercar's canopy meets its deck in a notch
    // at the hoop's shoulders, which the plain circle pierced once its driver sat 0.15 m low (a dark lozenge on the
    // rear flank behind the side window; 0.03 m from the tube's axis to the skin now, 0.022 m tube). The Corsa's
    // points stay where they were
    if (P.interior === 'corsa' || P.interior === 'hyper') {
      const z = 0.5, M = 0.045, hoop: V3[] = [];
      const off = (f: (d: number) => number) => { let v = 9; for (let j = -6; j <= 6; j++) { const d = M * j / 6; v = Math.min(v, f(d) - Math.sqrt(Math.max(0, M * M - d * d))); } return v; };
      for (let k = 0; k <= 40; k++) {
        const a = Math.PI * k / 40, s = -Math.cos(a), y0 = 0.3 + Math.sin(a) * 0.86 - drop;
        const x = Math.min(Math.abs(s) * 0.7, off((d) => body.canopyX(z, y0 + d))), y = Math.min(y0, off((d) => body.top(z, Math.max(0, x + d))));
        hoop.push(v3(Math.sign(s) * x, y, z));
      }
      kit.add('interior', tubeGeo(hoop, () => 0.022, 8), null, 0.1);
    }
  }

  // the hypercar's two cold-gas nozzles (their mouths, in the car's frame, before the tail's lean), for the jets
  const thrusters = P.thrusters ? [-1, 1].map((sd) => v3(sd * P.thrusters!.x, P.thrusters!.y, ZR - 0.01)) : [];
  return {
    thrusters, beamAt, eye, P, ZF, ZR, YSILL, AXLE, ARCHES, body, frontSkin, WS, wsXZ, wsPoint, SG, sgZY, sgPoint, RG, rgPoint, RF, rfPoint, MIRROR, mirrorGlassPlacement,
    mirrorParts, shutLines, buildBody, buildBodySteps, cabinSilhouette, windscreenRows, sideGlassRows, roofRows, warp,
  };
}

// ------------------------------------------------------------------------------------------------ lamps
const ICE_NEUTRAL: Record<string, string> = { '#5eb8ff': '#f4f6f8', '#8fd0ff': '#c9ced6', '#e8f6ff': '#ffffff', '#0c4fb8': '#8a929c', '#2a7ae0': '#b4bbc4', '#9fc6ee': '#c4c9d0' };
// The lamp textures for each car's style, drawn in code: housings, projector lenses, light guides; the tail atlas
// has a bar lens on its left half and a round lens on its right.
function lampTex(kind: 'head' | 'tail', style: HeadStyle, neutral = false) {
  // the standard OC Hypercar's blade is neutral white where the Founder Edition's is Founder Ice blue (the ice colours map to greys)
  const ice = (c: string) => (neutral ? ICE_NEUTRAL[c] ?? c : c);
  const w = kind === 'head' ? 512 : 1024, h = 128;
  const mk = () => paintCanvas(w, h, false);
  const [c, g] = mk(), [ce, ge] = mk();
  ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
  const projector = (x: number, y: number, r: number) => {
    const rg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r * 1.35);
    rg.addColorStop(0, '#f4f6f8'); rg.addColorStop(0.5, '#8b9096'); rg.addColorStop(1, '#2a2c2f');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r * 1.3, 0, Math.PI * 2); g.fill();
    const lg = g.createRadialGradient(x - r * 0.25, y - r * 0.3, 1, x, y, r);
    lg.addColorStop(0, '#9fb4d8'); lg.addColorStop(0.35, '#1b2533'); lg.addColorStop(1, '#05070a');
    g.fillStyle = lg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    ge.fillStyle = 'rgba(160,180,210,0.25)'; ge.beginPath(); ge.arc(x, y, r * 0.7, 0, Math.PI * 2); ge.fill();
  };
  if (kind === 'head') {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a2d31'); gr.addColorStop(0.5, '#141619'); gr.addColorStop(1, '#0a0b0c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // the reflector's faint sparkle
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    if (style === 'twin') {
      g.fillStyle = '#5a3a10'; g.fillRect(8, 34, 90, 26);
      for (const cx of [0.5, 0.74]) projector(cx * w, h * 0.58, h * 0.27);
      for (const [ctx, col] of [[g, '#e8eef6'], [ge, '#ffffff']] as const) {
        ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(110, 17); ctx.lineTo(w - 26, 17); ctx.quadraticCurveTo(w - 10, 18, w - 12, 50); ctx.lineTo(w - 14, 96); ctx.stroke();
      }
    } else if (style === 'round') {
      g.fillStyle = '#5a3a10'; g.fillRect(14, 52, 70, 30);
      const x = w * 0.6, y = h * 0.55, r = h * 0.3;
      projector(x, y, r);
      for (const [ctx, col] of [[g, '#e8eef6'], [ge, '#ffffff']] as const) { ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(x, y, r * 1.55, r * 1.5, 0, 0, Math.PI * 2); ctx.stroke(); }
      projector(w * 0.86, h * 0.55, h * 0.13);
    } else if (style === 'blade') {
      // blade (the OC Hypercar, M2): two bands. Rows 0-48: the lit face, a narrow ice-white core inside an ice-blue
      // body (the sheet's HEADLIGHT DETAIL), a little brighter toward the outer end. Rows 50-128: the lamp socket's smoked
      // lens over a dark reflector with faint chrome ribs, and the three-cell projector module at its outer end.
      // The emissive map holds the car's LED family as material colours (car-shape HYPER.led: 0x0c4fb8 glow, 0x1e6fd8
      // body, 0x5eb8ff core): at the lamp's 2.4x (5.4x at the game's night) a pale ice would tone-map to white; these
      // read as the reference's ice blue with a white-blue centre
      // (M1b repair: the white-blue core fills the middle 44% of the face, was 20%, and burns a little hotter, so from the
      // sheet's low hero camera the blade reads as its long lit bar, not a blue line)
      g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h);
      for (const [ctx, edge, body, core] of [[g, ice('#5eb8ff'), ice('#8fd0ff'), ice('#e8f6ff')], [ge, ice('#0c4fb8'), ice('#2a7ae0'), ice('#8fd0ff')]] as const) {
        const fg = ctx.createLinearGradient(0, 2, 0, 46);
        fg.addColorStop(0, edge); fg.addColorStop(0.12, body); fg.addColorStop(0.28, core); fg.addColorStop(0.72, core); fg.addColorStop(0.88, body); fg.addColorStop(1, edge);
        ctx.fillStyle = fg; ctx.fillRect(0, 2, w, 44);
      }
      const lift = ge.createLinearGradient(0, 0, w, 0); lift.addColorStop(0, 'rgba(0,0,0,0.25)'); lift.addColorStop(0.5, 'rgba(0,0,0,0)'); lift.addColorStop(1, 'rgba(0,0,0,0)');
      ge.fillStyle = lift; ge.fillRect(0, 2, w, 44);
      const lg = g.createLinearGradient(0, 50, 0, h); lg.addColorStop(0, '#0e141b'); lg.addColorStop(0.5, '#080b0f'); lg.addColorStop(1, '#030405');
      g.fillStyle = lg; g.fillRect(0, 50, w, h - 50);
      // the blade's light spilling up into the lens over it (the socket band starts at row 54): blue, fading out
      // over the first fifth of the socket, as the sheet's HEADLIGHT DETAIL glows into its recess. Mostly light (the
      // emissive map), hardly paint: the lens stays smoked by day, so from the hood camera, which looks down on the
      // sockets, they read as dark glass with a glow along the blade, not as blue panels
      for (const [ctx, a] of [[g, 0.12], [ge, 0.5]] as const) {
        const sp = ctx.createLinearGradient(0, 54, 0, 72); sp.addColorStop(0, neutral ? `rgba(170,178,188,${a})` : `rgba(30,111,216,${a})`); sp.addColorStop(1, neutral ? 'rgba(170,178,188,0)' : 'rgba(30,111,216,0)');
        ctx.fillStyle = sp; ctx.fillRect(0, 54, w, 18);
      }
      for (let x = 14; x < w - 110; x += 18) { g.fillStyle = 'rgba(150,170,195,0.12)'; g.fillRect(x, 56, 2, 66); }
      g.fillStyle = 'rgba(190,205,225,0.3)'; g.fillRect(0, 52, w, 2);
      for (let k = 0; k < 3; k++) {
        const x = w - 92 + k * 30, y = 90;
        g.fillStyle = '#5d646c'; g.fillRect(x - 12, y - 22, 24, 44);
        const cg = g.createLinearGradient(x, y - 18, x, y + 18); cg.addColorStop(0, ice('#9fc6ee')); cg.addColorStop(0.45, '#14202e'); cg.addColorStop(1, '#05070a');
        g.fillStyle = cg; g.fillRect(x - 9, y - 18, 18, 36);
        ge.fillStyle = neutral ? 'rgba(170,178,188,0.45)' : 'rgba(30,111,216,0.45)'; ge.fillRect(x - 6, y - 10, 12, 20);
      }
    } else if (style === 'block') {
      // block (the Rovente's arrows, rovente-nose.ts): the left half a light tube's section, a white-hot core between
      // warm rounded edges; the right half the soft warm glow round it on the bowl's black
      for (const [ctx, stops] of [[g, ['#6e4a2a', '#c9a57c', '#fffdf8']], [ge, ['#331503', '#7d3f12', '#ffffff']]] as const) {
        const fg = ctx.createLinearGradient(0, 0, 0, h);
        [0, 0.12, 0.27, 0.73, 0.88, 1].forEach((t, i) => fg.addColorStop(t, stops[Math.min(i, 5 - i)]));
        ctx.fillStyle = fg; ctx.fillRect(0, 0, w / 2, h);
      }
      g.fillStyle = '#050505'; g.fillRect(w / 2, 0, w / 2, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) { const a = lampGlow((x + 0.5) / (w / 2), 1 - (y + 0.5) / h); if (a > 0.01) { ge.fillStyle = `rgb(${Math.round(165 * a)},${Math.round(104 * a)},${Math.round(58 * a)})`; ge.fillRect(w / 2 + x, y, 1, 1); } }
    } else if (style === 'gust' || style === 'bolt' || style === 'sail') {
      // (cars pass 2) the Folata's ('gust') and the Tempesta's ('bolt') lit dots and strokes: an LED light guide over the
      // whole map, across it (v) an edge, a body and a hot core band down the middle, a little dimmer at its ends (u); the
      // Folata's a cool ice white, the Tempesta's a plain white
      // (Sunday's cars pass B: the Vela E's 'sail', a cool white with a faint blue edge, its own)
      const cols = style === 'gust' ? [['#9db8dc', '#e4eefc', '#ffffff'], ['#2c4a78', '#a6c2ea', '#eef5ff']] : style === 'sail' ? [['#a9c4e4', '#eaf2fb', '#ffffff'], ['#3b6ea8', '#c4dcf5', '#f6fbff']] : [['#b9bec6', '#eef0f3', '#ffffff'], ['#45484e', '#d4d8de', '#fffdf8']];
      for (const [ctx, [edge, body, core]] of [[g, cols[0]], [ge, cols[1]]] as const) {
        const fg = ctx.createLinearGradient(0, 0, 0, h);
        fg.addColorStop(0, edge); fg.addColorStop(0.2, body); fg.addColorStop(0.42, core); fg.addColorStop(0.58, core); fg.addColorStop(0.8, body); fg.addColorStop(1, edge);
        ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
      }
      const ends = ge.createLinearGradient(0, 0, w, 0); ends.addColorStop(0, 'rgba(0,0,0,0.25)'); ends.addColorStop(0.05, 'rgba(0,0,0,0)'); ends.addColorStop(0.95, 'rgba(0,0,0,0)'); ends.addColorStop(1, 'rgba(0,0,0,0.25)');
      ge.fillStyle = ends; ge.fillRect(0, 0, w, h);
    } else {
      // slim: a light guide along the top edge, five matrix cells under it
      for (const [ctx, col] of [[g, '#eef2f8'], [ge, '#ffffff']] as const) { ctx.fillStyle = col; ctx.fillRect(0, 12, w, 10); }
      for (let k = 0; k < 5; k++) {
        const x = 150 + k * 66, y = 62;
        g.fillStyle = '#7d8288'; g.fillRect(x - 24, y - 22, 48, 44);
        const lg = g.createLinearGradient(x, y - 18, x, y + 18); lg.addColorStop(0, '#8fa3c4'); lg.addColorStop(0.4, '#172030'); lg.addColorStop(1, '#05070a');
        g.fillStyle = lg; g.fillRect(x - 20, y - 18, 40, 36);
        ge.fillStyle = 'rgba(160,180,210,0.2)'; ge.fillRect(x - 12, y - 10, 24, 20);
      }
      g.fillStyle = '#5a3a10'; g.fillRect(20, 40, 90, 22);
    }
  } else if (style === 'blade') {
    // the hypercar's full-width bar (u 0..0.5, v 0.3..0.7 of this map): a smoked lens that reads dark red when the
    // bar is only a tail light, over a light guide whose emissive fills the band with a hotter core. The diffuse is
    // kept dark so the sun doesn't light the bar as if it were on, and the brake level (lampMaterials' levels) shows
    // as a clear step in daylight, not only at night
    g.fillStyle = '#120103'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? '#2a0407' : '#1c0205'; g.fillRect(x, h * 0.3, 4, h * 0.4); }
    const eg = ge.createLinearGradient(0, h * 0.3, 0, h * 0.7);
    eg.addColorStop(0, '#5a0408'); eg.addColorStop(0.3, '#ff2626'); eg.addColorStop(0.5, '#ff5a50'); eg.addColorStop(0.7, '#ff2626'); eg.addColorStop(1, '#5a0408');
    ge.fillStyle = eg; ge.fillRect(0, h * 0.3, w, h * 0.4);
  } else {
    // left half: a bar lens (vertical optics, a bright core band); right half: a round lens (rings, a bright ring)
    const W2 = w / 2;
    g.fillStyle = '#2a0204'; g.fillRect(0, 0, W2, h);
    for (let x = 0; x < W2; x += 6) { g.fillStyle = x % 12 ? '#5a0a0e' : '#40060a'; g.fillRect(x, 0, 3, h); }
    for (const [ctx, col, a] of [[g, '#ff3b3b', 0.9], [ge, '#ff2020', 1]] as const) { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(0, h * 0.36, W2, h * 0.24); ctx.globalAlpha = 1; }
    const cx = W2 + h / 2 + (W2 - h) / 2, cy = h / 2;
    g.fillStyle = '#1e0103'; g.fillRect(W2, 0, W2, h);
    for (let r = 62; r > 4; r -= 5) { g.strokeStyle = r % 10 ? '#5c0a0f' : '#3f0509'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
    for (const [ctx, col] of [[g, '#ff4040'], [ge, '#ff2424']] as const) { ctx.strokeStyle = col; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.stroke(); }
    ge.fillStyle = 'rgba(255,40,40,0.35)'; ge.beginPath(); ge.arc(cx, cy, 30, 0, Math.PI * 2); ge.fill();
    // the round lens texture is drawn centred in the right half; the round lamps map u 0.5..1 onto it
    void style;
  }
  const t = ownedTexture(c), te = ownedTexture(ce, 0);
  t.colorSpace = te.colorSpace = THREE.SRGBColorSpace; t.anisotropy = te.anisotropy = 8;
  return { map: t, emissiveMap: te };
}
const lampCache = new Map<string, { lamp: THREE.Material; tail: THREE.Material }>();
// the tail material's emissive level as a tail light and on the brakes (PlayerCar reads them from the material's
// userData.levels): 1.6 and 5 for every car's lamps, and for the hypercar's thin bar a dim tail light and a bright
// stop, because a 2 cm bar of saturated red reads the same at 1.6 and 5 once the tone map has clipped it
const TAIL_LEVELS: Record<'std' | 'blade', [number, number]> = { std: [1.6, 5], blade: [0.5, 6] };
export function lampMaterials(style: HeadStyle = 'twin', neutral = false) {
  const key = neutral ? style + '-neutral' : style;
  if (!lampCache.has(key)) {
    const head = ownMade(() => lampTex('head', style, neutral)), tail = ownMade(() => lampTex('tail', style));
    lampCache.set(key, {
      // (the blade's socket is a smoked lens in a black recess: it keeps a third of the sky's reflection, so it reads
      // dark over the lit face as on the sheet, not as a pale ledge)
      lamp: new THREE.MeshPhysicalMaterial({ map: head.map, emissive: 0xffffff, emissiveMap: head.emissiveMap, emissiveIntensity: 2.4, metalness: style === 'blade' ? 0.1 : style === 'block' ? 0 : 0.4, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: style === 'blade' ? 0.3 : style === 'block' ? 0.15 : 1 }),
      tail: new THREE.MeshPhysicalMaterial({ map: tail.map, emissive: 0xffffff, emissiveMap: tail.emissiveMap, emissiveIntensity: TAIL_LEVELS[style === 'blade' ? 'blade' : 'std'][0], roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 }),
    });
    // (the Rovente's lamps are white glass: parked and off they keep just enough to read as white, not as lit)
    if (style === 'block') lampCache.get(key)!.lamp.userData.parkedGlow = 0.3;
    lampCache.get(key)!.tail.userData.levels = TAIL_LEVELS[style === 'blade' ? 'blade' : 'std'];
  }
  return lampCache.get(key)!;
}

// The GT's numbers and functions, for code written against the single-car module (car-wheel, older tests)
const GT = bodyFor('rossini-gt');
export const ZF = GT.ZF, ZR = GT.ZR, YSILL = GT.YSILL, AXLE = GT.AXLE, ARCHES = GT.ARCHES;
