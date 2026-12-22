// The Schefller, inside: the grey bay's works, shared by every storey. One stair module (an entry landing, a flight
// up, a half landing with a window, a flight back) stands on each storey and the page draws the ones you can see
// from: yours, the one above, the one below. One lift cab, its leaves, and the strip of shaft that passes the glass
// slit in its door. Heights are per storey, so nothing here is built twice.
import { Room, NUMERAL, PICTURE, TERRAZZO, SLATS, GLYPH } from './room';
import { UV } from './atlas';
import { LIFT, type Stair } from './levels';
import { SCHEFLLER } from './plan';

export const WHITE = 0xf4f0e6, CREAM = 0xe8dfcc, CONCRETE = 0xb9b4a9, DARK = 0x24282c, OAK = 0xc08b57, STEEL = 0xaab0b4, LAMP = 0xffe9c4;
/** the storeys' colours (the balconies outside): the lobby, 2 red, 3 yellow, 4 blue, 5 teal, the roof */
export const ACCENT = [0xe06a1c, 0xc9252b, 0xecb51f, 0x2a62b8, 0x1c9a98, 0xc21550];
/** a wall facing +z or -z, x or -x, with openings cut in it: [from, to, sill, head] along it */
export type Hole = [number, number, number, number];
export function wall(r: Room, axis: 'x' | 'z', at: number, face: 1 | -1, a0: number, a1: number, y0: number, y1: number, hex: number, holes: Hole[] = [], o: Parameters<Room['quad']>[5] = {}) {
  // cut into columns at the holes' sides, then draw what is above and below each hole
  const cuts = [a0, a1, ...holes.flatMap((h) => [h[0], h[1]])].filter((v) => v >= a0 && v <= a1).sort((p, q) => p - q);
  const put = (p0: number, p1: number, q0: number, q1: number) => {
    if (p1 - p0 < 1e-4 || q1 - q0 < 1e-4) return;
    const P = (a: number, y: number) => (axis === 'z' ? [a, y, at] : [at, y, a]), flip = axis === 'z' ? face > 0 : face < 0;
    if (flip) r.quad(P(p0, q0), P(p1, q0), P(p1, q1), P(p0, q1), hex, o); else r.quad(P(p1, q0), P(p0, q0), P(p0, q1), P(p1, q1), hex, o);
  };
  for (let i = 0; i + 1 < cuts.length; i++) {
    const m = (cuts[i] + cuts[i + 1]) / 2, h = holes.find((k) => m > k[0] && m < k[1]);
    if (!h) put(cuts[i], cuts[i + 1], y0, y1); else { put(cuts[i], cuts[i + 1], y0, Math.max(y0, h[2])); put(cuts[i], cuts[i + 1], Math.min(y1, h[3]), y1); }
  }
}

// ------------------------------------------------------------------------------------------------- the stairs
/** the stair door's clear height, and the landing window: its sill above the half landing, its head above the next
 *  storey's floor, half its width */
export const STAIR_DOOR = 2.15, LANDING_WINDOW = { sill: 0.45, over: 0.7, half: 1.45 };
/**
 * One storey of a stair, `h` metres to the next. It is drawn in the stair's own frame (its door at z 0, in is +z, the
 * climbing flight at x < 0), so stair B is stair A turned about. y is 0 at the storey's floor.
 */
export function stairModule(s: Stair, h: number, view: boolean) {
  const r = new Room(`stair-${s.id}-${h}`, 0.42, 0.14), W = 2.4, E = s.entry, R = s.run, D = E + R + s.half, n = Math.round(h / 2 / 0.178), rise = h / 2 / n, go = R / n, mid = h / 2, T = 0.18;
  r.at(s.mid, 0, s.door, s.dir > 0 ? 0 : Math.PI, () => {
    // landings: the top, its nosing and the underside
    const slab = (y: number, z0: number, z1: number, edge: number) => {
      r.flat(-W, z0, W, z1, y, 0xffffff, { kind: TERRAZZO, step: 0.8 }); r.flat(-W, z0, W, z1, y - T, WHITE, { step: 1.2 }, false);
      if (edge > 0) r.quad([W, y - T, edge], [-W, y - T, edge], [-W, y, edge], [W, y, edge], CREAM); else r.quad([-W, y - T, -edge], [W, y - T, -edge], [W, y, -edge], [-W, y, -edge], CREAM);
      r.block(-W, y - T, z0, W, y, z1);
    };
    slab(0, 0, E, -E); slab(mid, E + R, D, E + R);
    for (let i = 0; i < n; i++) {
      const up = i * rise, z0 = E + i * go, dn = mid + i * rise, z1 = E + R - i * go;
      // the flight up, away from the door (a coloured nosing on every step, so an edge can always be seen)
      r.quad([-0.06, up, z0], [-W, up, z0], [-W, up + rise, z0], [-0.06, up + rise, z0], 0xffffff, { accent: 0.85 });
      r.flat(-W, z0, -0.06, z0 + go, up + rise, 0xffffff, { kind: TERRAZZO });
      // the flight back
      r.quad([0.06, dn, z1], [W, dn, z1], [W, dn + rise, z1], [0.06, dn + rise, z1], 0xffffff, { accent: 0.85 });
      r.flat(0.06, z1 - go, W, z1, dn + rise, 0xffffff, { kind: TERRAZZO });
      if (i % 3 === 1) { r.block(-W, up - 0.3, z0 - go, -0.06, up + rise, z0 + 2 * go); r.block(0.06, dn - 0.3, z1 - 2 * go, W, dn + rise, z1 + go); }
    }
    // their soffits
    r.quad([-W, -T, E], [-0.06, -T, E], [-0.06, mid - T, E + R], [-W, mid - T, E + R], WHITE, { step: 1.2 });
    r.quad([0.06, h - T, E], [W, h - T, E], [W, mid - T, E + R], [0.06, mid - T, E + R], WHITE, { step: 1.2 });
    // the wall between the flights, and the walls round them
    wall(r, 'x', -0.06, -1, E, E + R, 0, h, WHITE, [], { step: 0.9 }); wall(r, 'x', 0.06, 1, E, E + R, 0, h, WHITE, [], { step: 0.9 });
    wall(r, 'z', E, -1, -0.06, 0.06, 0, h, 0xffffff, [], { accent: 1 }); wall(r, 'z', E + R, 1, -0.06, 0.06, 0, h, 0xffffff, [], { accent: 1 });
    r.block(-0.06, 0, E, 0.06, h, E + R);
    wall(r, 'x', -W, 1, 0, D, 0, h, WHITE, [], { step: 0.9 }); wall(r, 'x', W, -1, 0, D, 0, h, WHITE, [], { step: 0.9 });
    const L = LANDING_WINDOW, w0 = mid + L.sill, w1 = h + L.over;
    if (view) { const low = h > 4 ? 0 : L.over; if (low) wall(r, 'z', D, -1, -W, W, 0, low, WHITE, [[-L.half, L.half, 0, low]], { step: 0.9 }); wall(r, 'z', D, -1, -W, W, low, h, WHITE, [[-L.half, L.half, w0, h]], { step: 0.9 }); } else wall(r, 'z', D, -1, -W, W, 0, h, WHITE, [], { step: 0.9 });
    wall(r, 'z', 0.13, 1, -W, W, 0, h, WHITE, [[-0.7, 0.7, 0, STAIR_DOOR]], { step: 0.9 });
    r.block(-W - 0.2, 0, -0.1, -0.7, h, 0.12); r.block(0.7, 0, -0.1, W + 0.2, h, 0.12); r.block(-0.7, STAIR_DOOR, -0.1, 0.7, h, 0.12);
    r.block(-W - 0.2, 0, 0, -W, h, D); r.block(W, 0, 0, W + 0.2, h, D);
    // the door's reveal
    r.quad([-0.7, 0, 0.13], [-0.7, 0, 0], [-0.7, STAIR_DOOR, 0], [-0.7, STAIR_DOOR, 0.13], DARK); r.quad([0.7, 0, 0], [0.7, 0, 0.13], [0.7, STAIR_DOOR, 0.13], [0.7, STAIR_DOOR, 0], DARK);
    r.flat(-0.7, 0, 0.7, 0.13, STAIR_DOOR, DARK, {}, false);
    if (view) {
      // the window over Diamond Boulevard: a deep white reveal, an oak sill you could lean on
      const out = D + 1.38;
      r.flat(-L.half, D - 0.14, L.half, out, w0, OAK, { step: 0.8 }); r.quad([L.half, w0 - 0.07, D - 0.14], [-L.half, w0 - 0.07, D - 0.14], [-L.half, w0, D - 0.14], [L.half, w0, D - 0.14], OAK);
      r.flat(-L.half, D, L.half, out, w1, WHITE, {}, false);
      r.quad([-L.half, w0, D], [-L.half, w0, out], [-L.half, w1, out], [-L.half, w1, D], WHITE); r.quad([L.half, w0, out], [L.half, w0, D], [L.half, w1, D], [L.half, w1, out], WHITE);
      for (const x of [-L.half, -0.025, L.half - 0.05]) r.quad([x + 0.05, w0, out - 0.02], [x, w0, out - 0.02], [x, w1, out - 0.02], [x + 0.05, w1, out - 0.02], DARK);
      r.openings.push({ p: r.world([-L.half, w0, D]), u: r.turned([2 * L.half, 0, 0]), v: [0, w1 - w0, 0], n: r.turned([0, 0, -1]), i: 3.4 });
      r.plant(-1.1, D + 0.35, w0, 0.34, 0xc21550, 7, 3);
    } else {
      // stair B has no street to look at: a picture under its own lamp
      r.box(-1.0, mid + 0.75, D - 0.05, 1.0, mid + 2.1, D, DARK, { faces: 'udew', light: false });
      r.quad([0.95, mid + 0.79, D - 0.055], [-0.95, mid + 0.79, D - 0.055], [-0.95, mid + 2.06, D - 0.055], [0.95, mid + 2.06, D - 0.055], 0xffffff, { kind: PICTURE, uv: UV.pictureA, emit: 0.1 });
      r.plant(-1.9, D - 0.4, mid, 0.9, 0x2a62b8, 9, 5);
    }
    // handrails in the storey's colour, along both flights
    const rail = (x: number, x1: number, a: number[], b: number[]) => {
      for (const [dy, up] of [[0.05, 1], [0, 0]] as [number, number][]) { const p = [[x, a[0] + dy, a[1]], [x1, a[0] + dy, a[1]], [x1, b[0] + dy, b[1]], [x, b[0] + dy, b[1]]]; if (up) r.quad(p[3], p[2], p[1], p[0], 0xffffff, { accent: 1 }); else r.quad(p[0], p[1], p[2], p[3], 0xffffff, { accent: 1 }); }
      const side = x1 > x && x > 0 ? x : x1; const s2 = side > 0 ? [b, a] : [a, b];
      r.quad([side, s2[0][0], s2[0][1]], [side, s2[1][0], s2[1][1]], [side, s2[1][0] + 0.05, s2[1][1]], [side, s2[0][0] + 0.05, s2[0][1]], 0xffffff, { accent: 1 });
    };
    rail(-W + 0.03, -W + 0.08, [0.95, E - 0.1], [mid + 0.95, E + R]); rail(W - 0.08, W - 0.03, [h + 0.95, E - 0.1], [mid + 0.95, E + R]);
    // the storey's colour up the walls to the handrail, landing to landing, so the way up reads at a glance
    const K = 0.9, e = 0.008, P = { accent: 1, step: 0.9 };
    const slope = (x: number, f: 1 | -1, y0: number, y1: number) => { const a = [x, y0, E], b = [x, y1, E + R], t = [x, y1 + K, E + R], u = [x, y0 + K, E]; if (f < 0) r.quad(a, b, t, u, 0xffffff, P); else r.quad(b, a, u, t, 0xffffff, P); };
    slope(-W + e, 1, 0, mid); slope(-0.06 - e, -1, 0, mid); slope(0.06 + e, 1, h, mid); slope(W - e, -1, h, mid);
    for (const [x, f] of [[-W + e, 1], [W - e, -1]] as [number, 1 | -1][]) { wall(r, 'x', x, f, 0.13, E, 0, K, 0xffffff, [], P); wall(r, 'x', x, f, E + R, D, mid, mid + K, 0xffffff, [], P); }
    wall(r, 'z', 0.13 + e, 1, -W, W, 0, K, 0xffffff, [[-0.7, 0.7, 0, STAIR_DOOR]], P); wall(r, 'z', D - e, -1, -W, W, mid, mid + K, 0xffffff, view ? [[-L.half, L.half, w0 - 0.07, h]] : [], P);
    // the storey's numeral on the wall by the door, the next one's by the half landing's lamp
    r.quad([W - 0.012, 1.15, 0.22], [W - 0.012, 1.15, 0.9], [W - 0.012, 2.15, 0.9], [W - 0.012, 2.15, 0.22], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1 });
    // beside the door, where a climb ends and you face the wall: the numeral on a plate of its colour one side, a picture
    // the other
    r.quad([0.82, 1.08, 0.142], [1.68, 1.08, 0.142], [1.68, 2.37, 0.142], [0.82, 2.37, 0.142], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1, emit: 0.1 });
    r.box(-1.76, 1.26, 0.13, -0.8, 2.0, 0.16, OAK, { faces: 'udew', light: false }); r.quad([-1.73, 1.29, 0.162], [-0.83, 1.29, 0.162], [-0.83, 1.965, 0.162], [-1.73, 1.965, 0.162], 0xffffff, { kind: PICTURE, uv: view ? UV.pictureB : UV.pictureA, emit: 0.08 });
    // lamps: a round one on each landing's ceiling, a bracket over each flight
    const lamp = (x: number, y: number, z: number, i: number) => { r.cyl(x, z, y - 0.07, y, 0.17, 0.2, 10, 0xffffff, { emit: 1, cap: false, light: false }); r.flat(x - 0.12, z - 0.12, x + 0.12, z + 0.12, y - 0.071, 0xffffff, { emit: 1 }, false); r.lampAt(x, y - 0.25, z, i, 6); };
    lamp(0, h - T, 0.62, 1.4); lamp(0, h + mid - T - (h > 4 ? 0.75 : 0), E + R + 0.65, 1.6);
    r.lampAt(0, mid - T - 0.45, E + R + 0.65, 1.25, 5);
  });
  return r;
}
/** the wall that closes a flight there is no storey for (under the lobby's stair, over the fifth floor until the roof
 *  is open): a plain door in it, nothing promised. `side` 1 closes the climbing half, -1 the half that goes down */
export function stairCloser(s: Stair, side: 1 | -1, h: number) {
  const r = new Room(`closer-${s.id}`, 0.42, 0.14), E = s.entry;
  r.at(s.mid, 0, s.door, s.dir > 0 ? 0 : Math.PI, () => {
    const a = side > 0 ? -2.4 : 0.06, b = side > 0 ? -0.06 : 2.4, m = (a + b) / 2;
    wall(r, 'z', E - 0.02, -1, a, b, 0, h - 0.18, WHITE, [], { step: 0.8 });
    r.quad([m + 0.5, 0, E - 0.03], [m - 0.5, 0, E - 0.03], [m - 0.5, 2.1, E - 0.03], [m + 0.5, 2.1, E - 0.03], DARK);
    r.quad([m + 0.45, 0.02, E - 0.04], [m - 0.45, 0.02, E - 0.04], [m - 0.45, 2.05, E - 0.04], [m + 0.45, 2.05, E - 0.04], 0x7d8286, { step: 0.7 });
    r.box(m - 0.38, 0.98, E - 0.1, m - 0.26, 1.02, E - 0.04, STEEL, { light: false });
    r.lampAt(0, h - 0.45, 0.62, 1.7, 6);
  });
  return r;
}
/** the stair door: one leaf in the storey's colour, with a slot of glass; it slides into the wall as you come up to it.
 *  Its own frame: shut at x -0.7..0.7, z 0.065 */
export function stairLeaf() {
  const r = new Room('stair-leaf', 0.85, 0.1), o = { accent: 1, step: 0.8 };
  for (const [z, f] of [[0.05, -1], [0.08, 1]] as [number, 1 | -1][]) {
    wall(r, 'z', z, f, -0.7, 0.7, 0.01, STAIR_DOOR, 0xf0f0f0, [], o);
    const y = 1.0, g = 0.012 * f, q = (x0: number, x1: number, y0: number, y1: number, hex: number, k: Parameters<Room['quad']>[5] = {}) => { const a = f > 0 ? x0 : x1, b = f > 0 ? x1 : x0; r.quad([a, y0, z + g], [b, y0, z + g], [b, y1, z + g], [a, y1, z + g], hex, k); };
    q(0.36, 0.5, y, 1.8, 0x2f4148, { emit: 0.05 }); q(-0.55, -0.47, 0.85, 1.25, STEEL); q(-0.3, 0.2, 1.38, 1.62, 0xffffff, { kind: GLYPH, uv: UV.stairsWord, accent: 1 });
  }
  return r;
}

// ------------------------------------------------------------------------------------------------- the lift
/** the cab, in its own frame: y 0 its floor; x and z are the building's */
export function cab() {
  const r = new Room('cab', 0.5, 0), { x0, x1, z0, z1, dx0, dx1, tall } = LIFT, H = 2.5, o = { step: 0.6 };
  r.flat(x0, z0, x1, z1, 0, 0xffffff, { kind: TERRAZZO, step: 0.6 }); r.flat(x0, z0, x1, z1, H, WHITE, o, false);
  r.flat(dx0, LIFT.door + 0.02, dx1, z0, 0, STEEL, {});
  // oak ribs on the sides, a mirror-dark steel back with the building's name in it
  wall(r, 'x', x0, 1, z0, z1, 0, H, 0xc99663, [], { kind: SLATS, step: 0.6 }); wall(r, 'x', x1, -1, z0, z1, 0, H, 0xc99663, [], { kind: SLATS, step: 0.6 });
  wall(r, 'z', z1, -1, x0, x1, 0, H, 0x8f989c, [], o); wall(r, 'z', z0, 1, x0, x1, 0, H, 0xcfd3d3, [[dx0, dx1, 0, tall]], o);
  r.quad([x1 - 0.35, 1.55, z1 - 0.01], [x0 + 0.35, 1.55, z1 - 0.01], [x0 + 0.35, 1.83, z1 - 0.01], [x1 - 0.35, 1.83, z1 - 0.01], 0x8f989c, { kind: GLYPH, uv: UV.name });
  for (const [a, b] of [[x0 + 0.05, x0 + 0.1], [x1 - 0.1, x1 - 0.05]]) r.box(a, 0.92, z0 + 0.3, b, 0.97, z1 - 0.1, STEEL, { light: false });
  r.box(x0 + 0.1, 0.92, z1 - 0.1, x1 - 0.1, 0.97, z1 - 0.05, STEEL, { light: false });
  // the light: a warm panel, floating off the ceiling
  r.flat(x0 + 0.4, z0 + 0.4, x1 - 0.4, z1 - 0.4, H - 0.05, LAMP, { emit: 1 }, false); r.lamps.push({ x: (x0 + x1) / 2, y: H - 0.5, z: (z0 + z1) / 2, i: 1.45, reach: 5 });
  // the storey you are at, over the door; the panel of buttons beside it
  r.quad([-4.78, tall + 0.0, z0 + 0.015], [-4.42, tall + 0.0, z0 + 0.015], [-4.42, H - 0.0, z0 + 0.015], [-4.78, H - 0.0, z0 + 0.015], DARK, { emit: 0.02 });
  r.quad([-5.72, 1.62, z0 + 0.03], [-5.28, 1.62, z0 + 0.03], [-5.28, 2.24, z0 + 0.03], [-5.72, 2.24, z0 + 0.03], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1, emit: 0.5 });
  r.box(-5.66, 0.86, z0, -5.34, 1.52, z0 + 0.025, STEEL, { faces: 'snewu', light: false });
  ['L', '2', '3', '4', '5'].forEach((c, i) => { const y = 0.92 + i * 0.115, z = z0 + 0.03; r.quad([-5.54, y, z], [-5.46, y, z], [-5.46, y + 0.1, z], [-5.54, y + 0.1, z], ACCENT[i], { kind: GLYPH, uv: c === 'L' ? UV.L : UV.digit(+c), emit: 0.25 }); });
  return r;
}
/** a lift leaf, 0.6 m wide, shut at x 0..0.6 from its meeting edge outward (`hand` 1: to the east). The cab's leaves
 *  carry a slot of clear glass by the meeting edge: the storeys' colours go by in it. The landing's are solid */
export function liftLeaf(hand: 1 | -1, slot: boolean) {
  const r = new Room('leaf', 0.8, 0.05), H = LIFT.tall, o = slot ? { step: 0.8 } : { accent: 0.55, step: 0.8 }, hex = slot ? 0xc4c9ca : 0xe4e4e2;
  const strip = (a: number, b: number, y0: number, y1: number) => { const x0 = hand > 0 ? a : -b, x1 = hand > 0 ? b : -a; for (const f of [1, -1] as const) wall(r, 'z', f * 0.018, f, x0, x1, y0, y1, hex, [], o); };
  if (slot) { strip(0.13, 0.6, 0, H); strip(0, 0.03, 0, H); strip(0.03, 0.13, 0, 0.35); strip(0.03, 0.13, 2.1, H); }
  else { strip(0, 0.6, 0, H); strip(0.0, 0.012, 0, H); for (const f of [1, -1] as const) wall(r, 'z', f * 0.02, f, hand > 0 ? 0.02 : -0.05, hand > 0 ? 0.05 : -0.02, 0.3, 2.1, DARK, []); }
  return r;
}
/** what passes the slot while the cab moves: each storey's landing doors in its colour, bare shaft with a lamp between */
export function shaft() {
  const r = new Room('shaft', 1, 0), F = [...SCHEFLLER.floors, SCHEFLLER.deck], z = -97.9, { dx0, dx1, tall } = LIFT;
  F.forEach((y, i) => {
    wall(r, 'z', z, 1, dx0, dx1, y, y + tall, ACCENT[i], [], { emit: 0.42 });
    const top = F[i + 1]; if (top === undefined) return;
    wall(r, 'z', z, 1, dx0, dx1, y + tall, top, 0x34383b, []); wall(r, 'z', z + 0.005, 1, dx0, dx1, y + tall + 0.28, y + tall + 0.36, LAMP, [], { emit: 1 });
  });
  return r;
}
/** the lift's and the stairs' surrounds on a landing's south wall (z -98, facing north): both levels' halls draw them */
export function landingWall(r: Room, x0: number, x1: number, h: number, o: { stairs: Stair | null; holes?: Hole[] }) {
  const z = LIFT.door, L: Hole = [LIFT.dx0, LIFT.dx1, 0, LIFT.tall], S = o.stairs, holes = [L, ...(S ? [[S.dx0, S.dx1, 0, STAIR_DOOR] as Hole] : []), ...(o.holes ?? [])];
  wall(r, 'z', z, -1, x0, x1, 0, h, 0xffffff, holes, { accent: 1, step: 1 });
  // a steel portal round the lift, its sign over it; the same for the stairs in dark paint
  const frame = (a: number, b: number, top: number, hex: number) => { r.box(a - 0.09, 0, z - 0.05, a, top + 0.09, z, hex, { faces: 'newu', light: false }); r.box(b, 0, z - 0.05, b + 0.09, top + 0.09, z, hex, { faces: 'newu', light: false }); r.box(a, top, z - 0.05, b, top + 0.09, z, hex, { faces: 'nud', light: false }); };
  frame(L[0], L[1], L[3], STEEL); const zi = LIFT.z0; r.quad([L[0], 0, zi], [L[0], 0, z], [L[0], L[3], z], [L[0], L[3], zi], STEEL); r.quad([L[1], 0, z], [L[1], 0, zi], [L[1], L[3], zi], [L[1], L[3], z], STEEL); r.flat(L[0], z, L[1], zi, L[3], STEEL, {}, false); if (S) frame(S.dx0, S.dx1, STAIR_DOOR, DARK);
  const sign = (x: number, y: number, uv: readonly number[], w: number, hh: number) => r.quad([x + w, y, z - 0.012], [x - w, y, z - 0.012], [x - w, y + hh, z - 0.012], [x + w, y + hh, z - 0.012], 0xffffff, { kind: GLYPH, uv, accent: 1, emit: 0.12 });
  // (the call plate with its two lit buttons)
  r.box(-3.82, 1.02, z - 0.02, -3.7, 1.3, z, STEEL, { faces: 'newu', light: false });
  for (const y of [1.08, 1.19]) r.quad([-3.73, y, z - 0.025], [-3.79, y, z - 0.025], [-3.79, y + 0.06, z - 0.025], [-3.73, y + 0.06, z - 0.025], LAMP, { emit: 0.9 });
  return sign;
}
