// The Schefller, inside: the grey bay's works, shared by every storey. One stair module (an entry landing, a flight
// up, a half landing with a window, a flight back) stands on each storey and the page draws the ones you can see
// from: yours, the one above, the one below. One lift cab, its leaves, and the strip of shaft that passes the glass
// slit in its door. Heights are per storey, so nothing here is built twice.
import { Room, NUMERAL, PICTURE, TERRAZZO, SLATS, GLYPH, CUT, FANS, WASH, WOOD, PLANK, METAL, SHADE, COVE, STONE, LINEN, BEAD } from './room';
import { UV } from './atlas';
import { LIFT, type Stair } from './levels';
import { SCHEFLLER } from './plan';

export const WHITE = 0xf2dcb8, CREAM = 0xe8dfcc, CONCRETE = 0xb9b4a9, DARK = 0x24282c, OAK = 0xc08b57, STEEL = 0xaab0b4, LAMP = 0xffe0ae;
/** the timbers and the brass everything in here is trimmed with */
export const SAND = 0xe6bf8c, PALE = 0xeccfa0, WALNUT = 0x7a4a2a, OAKS = 0xc99459, BRASS = 0xd8a850, STEELS = 0xd2c8ba, STONES = 0xe2c096;
/** the storeys' colours (the balconies outside): the lobby, 2 red, 3 yellow, 4 blue, 5 teal, the roof */
export const ACCENT = [0xe06a1c, 0xc9252b, 0xecb51f, 0x2a62b8, 0x1c9a98, 0xc21550];
/** a wall facing +z or -z, x or -x, with openings cut in it: [from, to, sill, head] along it */
export type Hole = [number, number, number, number];
export function wall(r: Room, axis: 'x' | 'z', at: number, face: 1 | -1, a0: number, a1: number, y0: number, y1: number, hex: number, holes: Hole[] = [], o: Parameters<Room['quad']>[5] = {}, /** wall lights on it, [along, height]: the pool of light round each is drawn by the pixel (WASH and its kin) */ lights: readonly (readonly [number, number])[] = []) {
  // cut into columns at the holes' sides (and half way between two lights, so each column has its own light), then draw
  // what is above and below each hole
  const L = lights.map((l) => l[0]).sort((p, q) => p - q), cuts = [a0, a1, ...holes.flatMap((h) => [h[0], h[1]]), ...L.slice(1).map((v, i) => (v + L[i]) / 2)].filter((v) => v >= a0 && v <= a1).sort((p, q) => p - q);
  const put = (p0: number, p1: number, q0: number, q1: number) => {
    if (p1 - p0 < 1e-4 || q1 - q0 < 1e-4) return;
    const P = (a: number, y: number) => (axis === 'z' ? [a, y, at] : [at, y, a]), flip = axis === 'z' ? face > 0 : face < 0;
    let k = o; if (lights.length) { const c = (p0 + p1) / 2, l = lights.reduce((m, v) => (Math.abs(v[0] - c) < Math.abs(m[0] - c) ? v : m)); k = { ...o, uv: flip ? [p0 - l[0], q0 - l[1], p1 - l[0], q1 - l[1]] : [p1 - l[0], q0 - l[1], p0 - l[0], q1 - l[1]] }; }
    if (flip) r.quad(P(p0, q0), P(p1, q0), P(p1, q1), P(p0, q1), hex, k); else r.quad(P(p1, q0), P(p0, q0), P(p0, q1), P(p1, q1), hex, k);
  };
  for (let i = 0; i + 1 < cuts.length; i++) {
    const m = (cuts[i] + cuts[i + 1]) / 2, h = holes.find((k) => m > k[0] && m < k[1]);
    if (!h) put(cuts[i], cuts[i + 1], y0, y1); else { put(cuts[i], cuts[i + 1], y0, Math.max(y0, h[2])); put(cuts[i], cuts[i + 1], Math.min(y1, h[3]), y1); }
  }
}

// ------------------------------------------------------------------------------------------------- the lights
export const SCONCE_Y = 1.98;
/** a wall light, in a frame facing off the wall (+z): a brass plate and a linen shade, lit up and down */
export function sconce(r: Room, x: number, y = SCONCE_Y, i = 0.5) {
  r.box(x - 0.035, y - 0.13, 0, x + 0.035, y + 0.13, 0.018, BRASS, { faces: 'sew', kind: METAL, up: true, light: false }); r.box(x - 0.012, y - 0.02, 0.018, x + 0.012, y + 0.02, 0.05, BRASS, { faces: 'ud', light: false });
  r.cyl(x, 0.1, y - 0.1, y + 0.1, 0.062, 0.062, 6, LAMP, { kind: SHADE, emit: 0.85, cap: false, light: false }); r.disc(x, y + 0.1, 0.1, 0.05, 6, LAMP, { emit: 1 }); r.disc(x, y - 0.1, 0.1, 0.05, 6, LAMP, { emit: 1 }, false);
  if (i) r.lampAt(x, y, 0.34, i, 3.2);
}
/** a drum shade against the ceiling, a brass ring round its foot */
export function drum(r: Room, x: number, z: number, y: number, rad = 0.24, i = 1.5, reach = 6.5) {
  r.cyl(x, z, y - 0.13, y, rad, rad, 12, LAMP, { kind: SHADE, emit: 0.8, cap: false, light: false }); r.disc(x, y - 0.125, z, rad * 0.97, 12, LAMP, { emit: 0.95 }, false); r.cyl(x, z, y - 0.15, y - 0.12, rad + 0.012, rad + 0.012, 12, BRASS, { cap: false, light: false });
  if (i) r.lampAt(x, y - 0.32, z, i, reach, 0.25);
}
/** a table lamp: a turned foot and a linen shade */
export function tableLamp(r: Room, x: number, y: number, z: number, foot: number, k = 1, i = 0.5) {
  r.cyl(x, z, y, y + 0.05 * k, 0.09 * k, 0.05 * k, 8, foot, { light: false }); r.cyl(x, z, y + 0.05 * k, y + 0.2 * k, 0.085 * k, 0.03 * k, 8, foot, { cap: false, light: false }); r.cyl(x, z, y + 0.27 * k, y + 0.52 * k, 0.2 * k, 0.14 * k, 12, LAMP, { kind: SHADE, emit: 0.85, cap: false, light: false }); r.disc(x, y + 0.5 * k, z, 0.13 * k, 6, LAMP, { emit: 0.9 }); r.cyl(x, z, y + 0.2 * k, y + 0.3 * k, 0.012, 0.012, 4, BRASS, { cap: false, light: false });
  if (i) r.lampAt(x, y + 0.42 * k, z, i, 3.4);
}

// ------------------------------------------------------------------------------------------------- the stairs
/** the stair door's clear height, and the landing window: its sill above the half landing, its head above the next
 *  storey's floor, half its width */
const GLOWS = [0.95, 0, 0.95, 1] as const;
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
      r.flat(-W, z0, W, z1, y, 0xf6e6cc, { kind: TERRAZZO, step: 0.8 }); r.flat(-W, z0, W, z1, y - T, WHITE, { step: 1.2, kind: COVE, uv: GLOWS }, false);
      if (edge > 0) r.quad([W, y - T, edge], [-W, y - T, edge], [-W, y, edge], [W, y, edge], CREAM); else r.quad([-W, y - T, -edge], [W, y - T, -edge], [W, y, -edge], [-W, y, -edge], CREAM);
      r.block(-W, y - T, z0, W, y, z1);
    };
    slab(0, 0, E, -E); slab(mid, E + R, D, E + R);
    for (let i = 0; i < n; i++) {
      const up = i * rise, z0 = E + i * go, dn = mid + i * rise, z1 = E + R - i * go;
      // the flight up, away from the door (a coloured nosing on every step, so an edge can always be seen)
      r.quad([-0.06, up, z0], [-W, up, z0], [-W, up + rise, z0], [-0.06, up + rise, z0], 0xffffff, { accent: 0.85 });
      r.flat(-W, z0, -0.06, z0 + go, up + rise, OAKS, { kind: WOOD });
      // the flight back
      r.quad([0.06, dn, z1], [W, dn, z1], [W, dn + rise, z1], [0.06, dn + rise, z1], 0xffffff, { accent: 0.85 });
      r.flat(0.06, z1 - go, W, z1, dn + rise, OAKS, { kind: WOOD });
      if (i % 3 === 1) { r.block(-W, up - 0.3, z0 - go, -0.06, up + rise, z0 + 2 * go); r.block(0.06, dn - 0.3, z1 - 2 * go, W, dn + rise, z1 + go); }
    }
    // their soffits
    r.quad([-W, -T, E], [-0.06, -T, E], [-0.06, mid - T, E + R], [-W, mid - T, E + R], 0xcf9a62, { step: 1.2, kind: SLATS });
    r.quad([0.06, h - T, E], [W, h - T, E], [W, mid - T, E + R], [0.06, mid - T, E + R], 0xcf9a62, { step: 1.2, kind: SLATS });
    // the wall between the flights, and the walls round them
    // (a wall light half way up each flight, on its outer wall, and two on the half landing. The flight from the storey
    // below comes up along this storey's own wall at x W, so its light is here)
    const zm = E + R / 2, yU = mid * 0.5 + 1.75, yD = 0.9, Y = { kind: FANS, step: 0.9, accent: 0.12 }, zl = E + R + 0.62, yL = mid + 1.72;
    wall(r, 'x', -0.06, -1, E, E + R, 0, h, PALE, [], Y); wall(r, 'x', 0.06, 1, E, E + R, 0, h, PALE, [], Y);
    wall(r, 'z', E, -1, -0.06, 0.06, 0, h, OAKS, [], { kind: WOOD, up: true }); wall(r, 'z', E + R, 1, -0.06, 0.06, 0, h, OAKS, [], { kind: WOOD, up: true });
    r.block(-0.06, 0, E, 0.06, h, E + R);
    wall(r, 'x', -W, 1, 0, D, 0, h, PALE, [], Y, [[zm, yU], [zl + 0.03, yL]]); wall(r, 'x', W, -1, 0, D, 0, h, PALE, [], Y, [[zm, yD], [zl + 0.03, yL]]);
    for (const [x, t, y, z] of [[-W, Math.PI / 2, yU, zm], [W, -Math.PI / 2, yD, zm], [-W, Math.PI / 2, yL, zl], [W, -Math.PI / 2, yL, zl]]) r.at(x, 0, z, t, () => sconce(r, 0, y, 0.55));
    const L = LANDING_WINDOW, w0 = mid + L.sill, w1 = h + L.over;
    if (view) { const low = h > 4 ? 0 : L.over; if (low) wall(r, 'z', D, -1, -W, W, 0, low, PALE, [[-L.half, L.half, 0, low]], Y); wall(r, 'z', D, -1, -W, W, low, h, PALE, [[-L.half, L.half, w0, h]], Y); } else wall(r, 'z', D, -1, -W, W, 0, h, PALE, [], Y);
    wall(r, 'z', 0.13, 1, -W, W, 0, h, PALE, [[-0.7, 0.7, 0, STAIR_DOOR]], Y);
    { const c = 0.05; r.box(-0.7 - c, 0, 0.13, -0.7, STAIR_DOOR + c, 0.155, WALNUT, { faces: 'sew', light: false, kind: WOOD, up: true }); r.box(0.7, 0, 0.13, 0.7 + c, STAIR_DOOR + c, 0.155, WALNUT, { faces: 'sew', light: false, kind: WOOD, up: true }); r.box(-0.7, STAIR_DOOR, 0.13, 0.7, STAIR_DOOR + c, 0.155, WALNUT, { faces: 'su', light: false, kind: WOOD }); }
    r.block(-W - 0.2, 0, -0.1, -0.7, h, 0.12); r.block(0.7, 0, -0.1, W + 0.2, h, 0.12); r.block(-0.7, STAIR_DOOR, -0.1, 0.7, h, 0.12);
    r.block(-W - 0.2, 0, 0, -W, h, D); r.block(W, 0, 0, W + 0.2, h, D);
    // the door's reveal
    r.quad([-0.7, 0, 0.13], [-0.7, 0, 0], [-0.7, STAIR_DOOR, 0], [-0.7, STAIR_DOOR, 0.13], DARK); r.quad([0.7, 0, 0], [0.7, 0, 0.13], [0.7, STAIR_DOOR, 0.13], [0.7, STAIR_DOOR, 0], DARK);
    r.flat(-0.7, 0, 0.7, 0.13, STAIR_DOOR, DARK, {}, false);
    if (view) {
      // the window over Diamond Boulevard: a deep white reveal, an oak sill you could lean on
      const out = D + 1.38;
      r.flat(-L.half, D - 0.14, L.half, out, w0, OAKS, { step: 0.8, kind: PLANK }); r.quad([L.half, w0 - 0.07, D - 0.14], [-L.half, w0 - 0.07, D - 0.14], [-L.half, w0, D - 0.14], [L.half, w0, D - 0.14], OAK);
      r.flat(-L.half, D, L.half, out, w1, WHITE, {}, false);
      r.quad([-L.half, w0, D], [-L.half, w0, out], [-L.half, w1, out], [-L.half, w1, D], WHITE); r.quad([L.half, w0, out], [L.half, w0, D], [L.half, w1, D], [L.half, w1, out], WHITE);
      for (const x of [-L.half, -0.025, L.half - 0.05]) r.quad([x + 0.05, w0, out - 0.02], [x, w0, out - 0.02], [x, w1, out - 0.02], [x + 0.05, w1, out - 0.02], DARK);
      r.openings.push({ p: r.world([-L.half, w0, D]), u: r.turned([2 * L.half, 0, 0]), v: [0, w1 - w0, 0], n: r.turned([0, 0, -1]), i: 3.4 });
      r.plant(-1.1, D + 0.4, w0, 0.36, 0xc21550, 7, 3); r.plant(1.12, D + 0.55, w0, 0.26, 0x1c9a98, 6, 1);
      // a small picture of leaves on each side of it
      for (const x of [-(W + L.half) / 2, (W + L.half) / 2]) { const k = Math.min(0.2, (W - L.half) / 2 - 0.06); if (k > 0.1) r.at(x, mid + 1.62, D, Math.PI, () => { r.box(-k, -k * 1.2, 0, k, k * 1.2, 0.022, WALNUT, { faces: 'udsew', light: false }); r.quad([-k + 0.02, -k * 1.2 + 0.02, 0.025], [k - 0.02, -k * 1.2 + 0.02, 0.025], [k - 0.02, k * 1.2 - 0.02, 0.025], [-k + 0.02, k * 1.2 - 0.02, 0.025], 0xffffff, { uv: UV.leaves, emit: 0.05 }); }); }
      // a cushion and two books somebody means to come back for
      r.at(0.55, w0, D + 0.42, 0.3, () => { r.box(-0.24, 0, -0.2, 0.24, 0.11, 0.2, 0xd9673a, { faces: 'unsew', kind: LINEN, light: false }); }); r.at(-0.35, w0, D + 0.3, 0.5, () => { r.box(-0.13, 0, -0.09, 0.13, 0.035, 0.09, 0x27527f, { light: false }); r.box(-0.11, 0.035, -0.08, 0.12, 0.065, 0.08, 0xe9dcc0, { light: false }); });
    } else {
      // stair B has no street to look at: a picture under its own lamp
      r.box(-1.0, mid + 0.75, D - 0.05, 1.0, mid + 2.1, D, OAKS, { faces: 'udewn', light: false, kind: WOOD });
      r.quad([0.95, mid + 0.79, D - 0.055], [-0.95, mid + 0.79, D - 0.055], [-0.95, mid + 2.06, D - 0.055], [0.95, mid + 2.06, D - 0.055], 0xffffff, { kind: PICTURE, uv: UV.pictureA, emit: 0.1 });
      r.plant(-1.95, D - 0.36, mid, 0.95, 0x2a62b8, 9, 5); r.plant(2.0, D - 0.34, mid, 0.55, 0xd9673a, 7, 2);
      // a chair nobody uses for sitting: books and a cardigan's worth of cushion
      r.at(1.45, mid, D - 0.32, Math.PI + 0.25, () => { r.box(-0.2, 0.4, -0.2, 0.2, 0.44, 0.2, OAKS, { kind: WOOD, light: false }); for (const [a, b] of [[-0.19, -0.19], [0.15, -0.19], [-0.19, 0.15], [0.15, 0.15]]) r.box(a, 0, b, a + 0.04, 0.4, b + 0.04, WALNUT, { faces: 'nsew', light: false }); r.box(-0.14, 0.44, -0.11, 0.14, 0.49, 0.1, 0x27527f, { light: false }); r.box(-0.12, 0.49, -0.1, 0.13, 0.53, 0.09, 0xd99a2b, { light: false }); });
    }
    // timber handrails along both flights
    const rail = (x: number, x1: number, a: number[], b: number[]) => {
      const O = { kind: WOOD }, p = (dy: number) => [[x, a[0] + dy, a[1]], [x1, a[0] + dy, a[1]], [x1, b[0] + dy, b[1]], [x, b[0] + dy, b[1]]], t = p(0.05), u = p(0); r.quad(t[3], t[2], t[1], t[0], WALNUT, { ...O, up: true }); r.quad(u[0], u[1], u[2], u[3], WALNUT, { ...O, up: true });
      const side = x1 > x && x > 0 ? x : x1; const s2 = side > 0 ? [b, a] : [a, b];
      r.quad([side, s2[0][0], s2[0][1]], [side, s2[1][0], s2[1][1]], [side, s2[1][0] + 0.05, s2[1][1]], [side, s2[0][0] + 0.05, s2[0][1]], WALNUT, O);
    };
    rail(-W + 0.04, -W + 0.1, [0.95, E - 0.1], [mid + 0.95, E + R]); rail(W - 0.1, W - 0.04, [h + 0.95, E - 0.1], [mid + 0.95, E + R]);
    // the storey's colour up the walls to the handrail, landing to landing, so the way up reads at a glance
    const K = 0.9, e = 0.008, P = { accent: 1, step: 0.9 };
    const slope = (x: number, f: 1 | -1, y0: number, y1: number) => { const a = [x, y0, E], b = [x, y1, E + R], t = [x, y1 + K, E + R], u = [x, y0 + K, E]; if (f < 0) r.quad(a, b, t, u, 0xffffff, P); else r.quad(b, a, u, t, 0xffffff, P); };
    slope(-W + e, 1, 0, mid); slope(-0.06 - e, -1, 0, mid); slope(0.06 + e, 1, h, mid); slope(W - e, -1, h, mid);
    for (const [x, f] of [[-W + e, 1], [W - e, -1]] as [number, 1 | -1][]) { wall(r, 'x', x, f, 0.13, E, 0, K, 0xffffff, [], P); wall(r, 'x', x, f, E + R, D, mid, mid + K, 0xffffff, [], P); }
    wall(r, 'z', 0.13 + e, 1, -W, W, 0, K, 0xffffff, [[-0.7, 0.7, 0, STAIR_DOOR]], P); wall(r, 'z', D - e, -1, -W, W, mid, mid + K, 0xffffff, view ? [[-L.half, L.half, w0 - 0.07, h]] : [], P);
    // a pale line along the top of the colour, and two pictures up each outer wall, stepping with the stair
    const cap = (x: number, f: 1 | -1, y0: number, y1: number) => { const a = [x, y0 + K, E], b = [x, y1 + K, E + R], t = [x, y1 + K + 0.03, E + R], u = [x, y0 + K + 0.03, E]; if (f < 0) r.quad(a, b, t, u, OAKS); else r.quad(b, a, u, t, OAKS); };
    cap(-W + e, 1, 0, mid); cap(-0.06 - e, -1, 0, mid); cap(0.06 + e, 1, h, mid); cap(W - e, -1, h, mid);
    const hang = (x: number, z: number, y: number, uv: readonly number[], w: number) => r.at(x, 0, z, x > 0 ? -Math.PI / 2 : Math.PI / 2, () => { const q = w * 0.75; r.box(-w - 0.03, y - q - 0.03, 0, w + 0.03, y + q + 0.03, 0.025, WALNUT, { faces: 'udsew', light: false }); r.quad([-w, y - q, 0.028], [w, y - q, 0.028], [w, y + q, 0.028], [-w, y + q, 0.028], 0xffffff, { uv, kind: PICTURE, emit: 0.05 }); });
    // (and on the wall between the flights, at eye height as you pass)
    for (const [z, k] of [[zm - 0.75, 0], [zm + 0.75, 1]]) { const t = (z - E) / R * mid; for (const [x, y] of [[-0.06, t + 1.62], [0.06, h - t + 1.62 - (k ? 0 : 0.12)]]) if (y + 0.3 < h) r.at(x, y, z, x > 0 ? Math.PI / 2 : -Math.PI / 2, () => { r.box(-0.25, -0.2, 0, 0.25, 0.2, 0.022, k ? OAKS : WALNUT, { faces: 'udsew', light: false }); r.quad([-0.225, -0.17, 0.025], [0.225, -0.17, 0.025], [0.225, 0.17, 0.025], [-0.225, 0.17, 0.025], 0xffffff, { uv: k ? UV.leaves : UV.pictureB, kind: k ? 0 : PICTURE, emit: 0.05 }); }); }
    hang(W, zm - 0.95, yD + 0.44, UV.pictureA, 0.27); hang(-W, zm + 0.95, yU + 0.4, UV.pictureB, 0.27);
    // the storey's numeral on the wall by the door, the next one's by the half landing's lamp
    r.quad([W - 0.012, 1.15, 0.22], [W - 0.012, 1.15, 0.9], [W - 0.012, 2.15, 0.9], [W - 0.012, 2.15, 0.22], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1 });
    // beside the door, where a climb ends and you face the wall: the numeral on a plate of its colour one side, a picture
    // the other
    r.quad([0.82, 1.08, 0.142], [1.68, 1.08, 0.142], [1.68, 2.37, 0.142], [0.82, 2.37, 0.142], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1, emit: 0.1 });
    r.box(-1.76, 1.26, 0.13, -0.8, 2.0, 0.16, WALNUT, { faces: 'udews', light: false, kind: WOOD }); r.quad([-1.73, 1.29, 0.162], [-0.83, 1.29, 0.162], [-0.83, 1.965, 0.162], [-1.73, 1.965, 0.162], 0xffffff, { kind: PICTURE, uv: view ? UV.pictureB : UV.pictureA, emit: 0.08 });
    // lamps: a round one on each landing's ceiling, a bracket over each flight
    const lamp = (x: number, y: number, z: number, i: number) => { drum(r, x, z, y, 0.2, 0); r.lampAt(x, y - 0.3, z, i, 6); };
    lamp(0, h - T, 0.62, 1.4); lamp(0, h + mid - T - (h > 4 ? 0.75 : 0), E + R + 0.65, 1.6);
    r.lampAt(0, mid - T - 0.45, E + R + 0.65, 1.25, 5);
    // the lights of the storeys over and under this one, so the walls carry on without a line where two modules meet
    { const own = [[0, h - T - 0.3, 0.62, 1.4], [0, h + mid - T - 0.3 - (h > 4 ? 0.75 : 0), zl, 1.6], [-W + 0.34, yU, zm, 0.55], [W - 0.34, yD, zm, 0.55], [-W + 0.34, yL, zl, 0.55], [W - 0.34, yL, zl, 0.55]]; for (const [x, y, z, i] of own) for (const d of [3.2, -h]) if (d > 0 || i !== 1.6) r.lampAt(x, y + d, z, i, i > 1 ? 6 : 3.2); r.block(-W, h - T, 0, W, h, E); r.block(-W, mid - h - T, E + R, W, mid - h, D); r.block(-W, h + mid - T, E + R, W, h + mid, D); }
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
    q(0.33, 0.53, y - 0.03, 1.83, OAKS, { kind: WOOD, up: true }); r.at(0, 0, 0.004 * f, 0, () => q(0.36, 0.5, y, 1.8, 0xffd99a, { emit: 0.28 })); q(-0.57, -0.45, 0.83, 1.27, BRASS, { kind: METAL, up: true }); q(-0.7, 0.7, 0.01, 0.2, BRASS, { kind: METAL }); q(-0.4, 0.26, 1.33, 1.67, 0xffffff, { accent: 0.6 }); r.at(0, 0, 0.004 * f, 0, () => q(-0.3, 0.2, 1.38, 1.62, 0xffffff, { kind: GLYPH, uv: UV.stairsWord, accent: 0.6 }));
  }
  return r;
}

// ------------------------------------------------------------------------------------------------- the lift
/** the cab, in its own frame: y 0 its floor; x and z are the building's. Timber to the rail, bronze glass above it, a
 *  brushed front, and a warm panel floating under the ceiling */
export function cab(buttons: readonly string[] = ['L', '2', '3', '4', '5', 'R']) {
  const r = new Room('cab', 0.55, 0), { x0, x1, z0, z1, dx0, dx1, tall } = LIFT, H = 2.5, M = { kind: METAL }, mx = (dx0 + dx1) / 2, RAIL = 0.98;
  r.flat(x0, z0, x1, z1, 0, STONES, { kind: STONE, step: 0.6 }); r.flat(x0 + 0.3, z0 + 0.3, x1 - 0.3, z1 - 0.3, 0.004, 0xffffff, { kind: 5, accent: 0.55, step: 0.6 }); r.flat(x0, z0, x1, z1, H, WHITE, { kind: COVE, step: 0.6, uv: [0.35, 0, 0.35, 0] }, false);
  r.flat(dx0, LIFT.door + 0.02, dx1, z0, 0, STEELS, M);
  // the sides and the back: ribs of oak up to the rail, then panels of dark bronze with a bright edge, the light in them
  const side = (axis: 'x' | 'z', at: number, f: 1 | -1, a: number, b: number) => {
    wall(r, axis, at, f, a, b, 0.1, RAIL, 0xc98f55, [], { kind: SLATS, step: 0.6 }); wall(r, axis, at + f * 0.01, f, a, b, 0, 0.1, STEELS, [], M); wall(r, axis, at + f * 0.012, f, a, b, RAIL - 0.02, RAIL + 0.02, BRASS, [], M);
    const n = Math.max(2, Math.round((b - a) / 0.8)), w = (b - a) / n; wall(r, axis, at, f, a, b, RAIL + 0.02, H, 0x3c2a1e, [], M); for (let i = 0; i < n; i++) wall(r, axis, at + f * 0.012, f, a + i * w + 0.025, a + (i + 1) * w - 0.025, RAIL + 0.05, H - 0.1, 0x9c6e48, [], M);
  };
  side('x', x0, 1, z0, z1); side('x', x1, -1, z0, z1); side('z', z1, -1, x0, x1);
  // the front: brushed steel either side of the doors and over them
  wall(r, 'z', z0, 1, x0, x1, 0, H, STEELS, [[dx0, dx1, 0, tall]], { ...M, step: 0.6 }); for (const [a, b] of [[dx0 - 0.05, dx0], [dx1, dx1 + 0.05]]) r.box(a, 0, z0, b, tall + 0.05, z0 + 0.03, BRASS, { faces: 'sew', kind: METAL, up: true, light: false }); r.box(dx0, tall, z0, dx1, tall + 0.04, z0 + 0.03, BRASS, { faces: 'sd', kind: METAL, light: false });
  // the building's name on the back wall, on a plate of its own red
  r.box(x0 + 0.5, 1.5, z1 - 0.04, x1 - 0.5, 1.86, z1 - 0.012, 0x7e1230, { faces: 'nudew', light: false }); r.quad([x1 - 0.55, 1.53, z1 - 0.045], [x0 + 0.55, 1.53, z1 - 0.045], [x0 + 0.55, 1.83, z1 - 0.045], [x1 - 0.55, 1.83, z1 - 0.045], 0x7e1230, { kind: GLYPH, uv: UV.name, emit: 0.45 });
  // a round timber rail on brass posts
  for (const [a, b] of [[x0 + 0.06, x0 + 0.11], [x1 - 0.11, x1 - 0.06]]) { r.box(a, 0.86, z0 + 0.3, b, 0.91, z1 - 0.06, WALNUT, { light: false, kind: WOOD, up: true }); for (const z of [z0 + 0.5, z1 - 0.5]) r.box(Math.min(a, a < mx ? x0 : b), 0.87, z, Math.max(b, a < mx ? a : x1), 0.9, z + 0.03, BRASS, { faces: 'udns', light: false }); }
  r.box(x0 + 0.11, 0.86, z1 - 0.11, x1 - 0.11, 0.91, z1 - 0.06, WALNUT, { light: false, kind: WOOD });
  // the light: a warm panel in a timber frame, floating off the ceiling, and its glow above it
  r.box(x0 + 0.3, H - 0.1, z0 + 0.3, x1 - 0.3, H - 0.04, z1 - 0.3, OAKS, { faces: 'nsewd', kind: WOOD, light: false }); r.flat(x0 + 0.38, z0 + 0.38, x1 - 0.38, z1 - 0.38, H - 0.104, LAMP, { emit: 0.92 }, false); for (let i = 1; i < 4; i++) { const x = x0 + 0.38 + i * (x1 - x0 - 0.76) / 4; r.flat(x - 0.012, z0 + 0.38, x + 0.012, z1 - 0.38, H - 0.106, OAKS, {}, false); }
  r.lampAt((x0 + x1) / 2, H - 0.55, (z0 + z1) / 2, 1.35, 5); for (const x of [x0 + 0.25, x1 - 0.25]) r.lampAt(x, H - 0.3, z1 - 0.3, 0.3, 2.4);
  // the storey you are at, by the door: a lit plate in its colour; under it the buttons, each in its storey's
  r.box(-5.74, 1.6, z0, -5.27, 2.26, z0 + 0.026, BRASS, { faces: 'snewud', kind: METAL, light: false }); r.quad([-5.72, 1.62, z0 + 0.03], [-5.29, 1.62, z0 + 0.03], [-5.29, 2.24, z0 + 0.03], [-5.72, 2.24, z0 + 0.03], 0xffffff, { kind: NUMERAL, uv: UV.numeral, accent: 1, emit: 0.5 });
  const n = buttons.length, top = 0.92 + n * 0.115; r.box(-5.68, 0.84, z0, -5.33, top + 0.05, z0 + 0.022, 0x3a3d40, { faces: 'snewu', kind: METAL, light: false });
  buttons.forEach((c, i) => { const y = 0.9 + i * 0.115, z = z0 + 0.026; r.at(-5.505, y + 0.05, z, 0, () => { const ring = (q: number, zz: number, hex: number, o: object) => { for (let k = 0; k < 10; k += 2) { const P = (j: number) => [Math.sin(-j * 0.6283) * -q, Math.cos(j * 0.6283) * q, zz]; r.quad([0, 0, zz], P(k + 2), P(k + 1), P(k), hex, o); } }; ring(0.05, 0, LAMP, { emit: 0.8 }); ring(0.044, 0.003, ACCENT[c === 'R' ? 5 : i], {}); r.quad([-0.028, -0.04, 0.006], [0.028, -0.04, 0.006], [0.028, 0.04, 0.006], [-0.028, 0.04, 0.006], ACCENT[c === 'R' ? 5 : i], { kind: GLYPH, uv: c === 'L' ? UV.L : c === 'R' ? UV.R : UV.digit(+c), emit: 0.3 }); }); });
  // the way it is going, over the doors
  r.quad([mx - 0.2, tall + 0.05, z0 + 0.034], [mx + 0.2, tall + 0.05, z0 + 0.034], [mx + 0.2, H - 0.01, z0 + 0.034], [mx - 0.2, H - 0.01, z0 + 0.034], DARK); for (const [k, x] of [-0.1, 0, 0.1].entries()) r.quad([mx + x - 0.02, tall + 0.075, z0 + 0.037], [mx + x + 0.02, tall + 0.075, z0 + 0.037], [mx + x + 0.02, H - 0.035, z0 + 0.037], [mx + x - 0.02, H - 0.035, z0 + 0.037], [0xffb347, 0xffd27a, 0xffb347][k], { emit: 0.8 });
  return r;
}
/** a lift leaf, 0.6 m wide, shut at x 0..0.6 from its meeting edge outward (`hand` 1: to the east). Brushed steel: a
 *  raised panel below, a brass band at the hand, a kick plate. The cab's leaves have a tall window by the meeting edge
 *  (the storeys' colours go by in it); the landing's carry the storey's colour in the same place */
export function liftLeaf(hand: 1 | -1, slot: boolean) {
  const r = new Room('leaf', 0.8, 0.05), H = LIFT.tall, W0 = 0.12, W1 = 0.34, Y0 = 1.12, Y1 = 2.06, M = { kind: METAL, up: true, step: 1.2 };
  const strip = (a: number, b: number, y0: number, y1: number, out = 0, hex = STEELS, o: Parameters<Room['quad']>[5] = M) => { const x0 = hand > 0 ? a : -b, x1 = hand > 0 ? b : -a; for (const f of [1, -1] as const) wall(r, 'z', f * (0.018 + out), f, x0, x1, y0, y1, hex, [], o); };
  strip(0, W0, 0, H); strip(W1, 0.6, 0, H); strip(W0, W1, 0, Y0); strip(W0, W1, Y1, H);
  // the window's gasket, and its sides through the door's thickness
  const g = 0.022; strip(W0 - g, W0, Y0 - g, Y1 + g, 0.003, 0x1b1d1f, {}); strip(W1, W1 + g, Y0 - g, Y1 + g, 0.003, 0x1b1d1f, {}); strip(W0, W1, Y0 - g, Y0, 0.003, 0x1b1d1f, {}); strip(W0, W1, Y1, Y1 + g, 0.003, 0x1b1d1f, {});
  if (!slot) for (const f of [1, -1] as const) { const x0 = hand > 0 ? W0 : -W1, x1 = hand > 0 ? W1 : -W0; wall(r, 'z', f * 0.012, f, x0, x1, Y0, Y1, 0xffffff, [], { accent: 1, emit: 0.05, step: 0.5, kind: SHADE }); wall(r, 'z', f * 0.0125, f, x0 + 0.03, x0 + 0.055, Y0 + 0.05, Y1 - 0.05, 0xffe9c4, [], { emit: 0.12 }); }
  // the raised panel, its lit top edge and dark foot; the brass band; the kick plate; the soft edge where the leaves meet
  strip(0.07, 0.54, 0.26, 0.92, 0.004, 0x8f9496, {}); strip(0.078, 0.532, 0.268, 0.912, 0.006, 0xdcd4c8, { ...M, up: false }); strip(0, 0.6, 1.0, 1.045, 0.005, BRASS, { kind: METAL }); strip(0, 0.6, 0, 0.16, 0.005, 0x9a9d9c, { kind: METAL }); strip(0, 0.008, 0, H, 0.006, 0x1b1d1f, {});
  return r;
}
/** what passes the slot while the cab moves: each storey's landing doors in its colour, bare shaft with a lamp between */
export function shaft() {
  const r = new Room('shaft', 1, 0), F = [...SCHEFLLER.floors, SCHEFLLER.deck], z = -97.9, { dx0, dx1, tall } = LIFT;
  F.forEach((y, i) => {
    wall(r, 'z', z, 1, dx0, dx1, y, y + tall, ACCENT[i], [], { emit: 0.5, kind: SHADE });
    const top = F[i + 1]; if (top === undefined) return;
    wall(r, 'z', z, 1, dx0, dx1, y + tall, top, 0x34383b, []); wall(r, 'z', z + 0.005, 1, dx0, dx1, y + tall + 0.28, y + tall + 0.36, LAMP, [], { emit: 1 });
  });
  return r;
}
/** the lift's and the stairs' surrounds on a landing's south wall (z -98, facing north): both levels' halls draw them */
export function landingWall(r: Room, x0: number, x1: number, h: number, o: { stairs: Stair | null; holes?: Hole[] }) {
  const z = LIFT.door, L: Hole = [LIFT.dx0, LIFT.dx1, 0, LIFT.tall], S = o.stairs, holes = [L, ...(S ? [[S.dx0, S.dx1, 0, STAIR_DOOR] as Hole] : []), ...(o.holes ?? [])];
  // the storey's colour, a light each side of the lift, tongue and groove to the rail
  const lights = [[-5.78, SCONCE_Y], [-3.42, SCONCE_Y], ...(S ? [[1.0, SCONCE_Y]] : [])] as [number, number][];
  wall(r, 'z', z, -1, x0, x1, 1.05, h, 0xffffff, holes, { accent: 1, step: 1, kind: WASH }, lights); wall(r, 'z', z, -1, x0, x1, 0, 1.05, 0xffffff, holes, { accent: 1, step: 1, kind: BEAD }, lights); wall(r, 'z', z - 0.014, -1, x0, x1, 1.03, 1.075, OAKS, holes, { kind: WOOD }); wall(r, 'z', z - 0.014, -1, x0, x1, 0, 0.12, WALNUT, holes, { kind: WOOD });
  for (const [x, y] of lights) r.at(x, 0, z, Math.PI, () => sconce(r, 0, y, 0.55));
  // a deep brass and steel portal round the lift, lit from inside its head; the same for the stairs in walnut
  const frame = (a: number, b: number, top: number, hex: number, kind: number, w: number, d: number) => { r.box(a - w, 0, z - d, a, top + w, z, hex, { faces: 'newu', light: false, kind, up: true }); r.box(b, 0, z - d, b + w, top + w, z, hex, { faces: 'newu', light: false, kind, up: true }); r.box(a, top, z - d, b, top + w, z, hex, { faces: 'nud', light: false, kind }); };
  frame(L[0], L[1], L[3], STEELS, METAL, 0.13, 0.07); frame(L[0] - 0.13, L[1] + 0.13, L[3] + 0.13, BRASS, METAL, 0.025, 0.08); const zi = LIFT.z0; r.quad([L[0], 0, zi], [L[0], 0, z], [L[0], L[3], z], [L[0], L[3], zi], STEELS, { kind: METAL, up: true }); r.quad([L[1], 0, z], [L[1], 0, zi], [L[1], L[3], zi], [L[1], L[3], z], STEELS, { kind: METAL, up: true }); r.flat(L[0], z, L[1], zi, L[3], LAMP, { emit: 0.7 }, false); if (S) frame(S.dx0, S.dx1, STAIR_DOOR, WALNUT, WOOD, 0.09, 0.05);
  const sign = (x: number, y: number, uv: readonly number[], w: number, hh: number) => r.quad([x + w, y, z - 0.012], [x - w, y, z - 0.012], [x - w, y + hh, z - 0.012], [x + w, y + hh, z - 0.012], 0xffffff, { kind: CUT, uv, emit: 0.12 });
  // (the call plate with its two lit buttons)
  r.box(-3.77, 1.1, z - 0.025, -3.62, 1.44, z, BRASS, { faces: 'newud', light: false, kind: METAL, up: true });
  for (const y of [1.17, 1.3]) { r.quad([-3.655, y - 0.01, z - 0.028], [-3.735, y - 0.01, z - 0.028], [-3.735, y + 0.07, z - 0.028], [-3.655, y + 0.07, z - 0.028], DARK); r.quad([-3.665, y, z - 0.031], [-3.725, y, z - 0.031], [-3.725, y + 0.06, z - 0.031], [-3.665, y + 0.06, z - 0.031], LAMP, { emit: 0.9 }); }
  return sign;
}
