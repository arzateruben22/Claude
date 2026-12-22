// The Schefller, phase 1 "Outside": the one plan both scenes build from (owner, 2026-12-21;
// owner-refs/briefs/schefller-exterior-2026-12-21.md and the build plan in
// owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md, sections 1 and 12; the owner's pictures are in
// owner-refs/images/schefller-2026-12-21/). Three things are drawn from here: the building's shell on the real
// 17.3 m block across Orangewood from Diamond Boulevard, the big R sign (version 2) in the lot beyond it, and the
// ballpark as a backdrop. The walking page (./shell.ts) and the drive (src/game/anaheim/Schefller.ts, RSign.ts,
// Ballpark.ts) each hand a Sink to the same three functions, so a wall can't be in one scene and not the other.
//
// Everything is in Lot 57's local metres (x east, y up, z south; lot57/coords.ts). No Three.js and no scene types
// in this file: it also runs in Node (tests/schefller-budget.mjs counts its faces against the plan's budgets).
// Our own marks only: THE SCHEFLLER (the owner's spelling) and the R. No team, league or broadcaster.

/** what a face is made of; each scene decides how that looks by day and after dark */
export type Kind =
  | 'wall'     // render, panel, steel, stone: lit by the scene
  | 'glass'    // dark window glass
  | 'trim'     // a thin dark frame, joint or door lying on another face
  | 'lit'      // a window with the light on after dark (hex is the light's colour)
  | 'neon'     // a tube: bright day and night
  | 'glow'     // a sign face that lights itself after dark
  | 'wash';    // stone under floodlights after dark
/** 0: on every preset. 1: what HD and Ultra add on top. 2: what Ultra alone adds. Layers only ever add faces. */
export type Layer = 0 | 1 | 2;
/** corners are counter-clockwise seen from outside: 12 numbers for a quad (bottom left, bottom right, top right,
 *  top left wherever that makes sense), 9 for a triangle */
export interface Sink { quad(kind: Kind, hex: number, v: number[]): void; tri(kind: Kind, hex: number, v: number[]): void }

export const SCHEFLLER = {
  /** the block: x -56..14, z -270..-91, its Orangewood front on z -91 */
  x0: -56, x1: 14, z0: -270, z1: -91,
  /** finished floor levels of the five storeys, and the roof deck */
  floors: [0.15, 4.8, 8.0, 11.2, 14.4], deck: 17.6,
  /** the lobby behind the glass front, under the sign box (phase 2 builds the room) */
  lobby: { x0: -34, x1: -6, z0: -104, z1: -92 },
  /** the sliding doors under the sign: shut in phase 1 */
  doors: { x0: -21.6, x1: -18.4, top: 2.7 },
  /** lift and stair A: the grey recessed bay beside the sign box */
  stair: { x0: -6, x1: 2 },
  /** unit 516, the teal corner */
  unit516: { x0: 2, x1: 14, z0: -98, z1: -91 },
  /** the two-storey magenta box over the shopfronts, and how far it stands out */
  signBox: { x0: -40, x1: -6, y0: 4.8, y1: 11.2, out: 1.2 },
  /** parapet heights: taller blocks at the ends, a lower middle */
  tops: { west: 19.4, middle: 18.4, stair: 18.0, corner: 19.6, north: 19.2, core: 20.4 },
};
/** the big R, version 2: in the lot between the building and the ballpark, 30 m to its top, facing 200 degrees (a
 *  little west of south) so it reads from the lawn, from the roof deck and from Orangewood */
export const R_SIGN = { x: 200, z: -250, bearing: 200, height: 30, plinth: 3, depth: 2.4 };
/** the ballpark: the mapped bowl's centre and the ellipse the drive has always drawn it on, 32 bays, the main gate
 *  in bay -3 (28 degrees west of south: between the lawn's line of sight and the roof deck's) */
export const BALLPARK = { x: 233.15, z: -524.55, rx: 102, rz: 94, bays: 32, gateBay: -3, wall: 12, roof: 28.5, towers: 52 };
/** the bays the walking page can ever see (it stays south of z -104): from the south-west round to the south-east */
export const WALK_BAYS: [number, number] = [-13, 10];

/** the building's outline for colliders and for keeping trees and lamps off it */
export const schefllerRing = (): [number, number][] => [[SCHEFLLER.x0, SCHEFLLER.z0], [SCHEFLLER.x1, SCHEFLLER.z0], [SCHEFLLER.x1, SCHEFLLER.z1], [SCHEFLLER.x0, SCHEFLLER.z1]];
/** is a mapped building's centre on the block? (lot57/data.ts and the drive ask before they draw their own) */
export const onBlock = (x: number, z: number) => x > SCHEFLLER.x0 && x < SCHEFLLER.x1 && z > SCHEFLLER.z0 && z < SCHEFLLER.z1;
/** is a point on the ballpark's grounds (the bowl and its plaza)? */
export const onBallpark = (x: number, z: number) => ((x - BALLPARK.x) / 175) ** 2 + ((z - BALLPARK.z) / 160) ** 2 < 1;

// ---------------------------------------------------------------------------------------------- colours (sRGB)
const WHITE = 0xf2efe8, GREY = 0x8b9094, GREY_D = 0x6c7175, DARK = 0x1f2327, GLASS = 0x26323c, WARM = 0xffd9a0;
const PLINTH = 0x9a9a96, SOFFIT = 0xd9d6cf, SLAB = 0x8a8d90, ROOF = 0xb5b2aa;
const RED = 0xc9252b, YELLOW = 0xecb51f, BLUE = 0x2a62b8, TEAL = 0x1c9a98, MAGENTA = 0xc21550, ORANGE = 0xe06a1c, ORANGE_D = 0xa94d12;
const TUBE = 0xff3b52, CORE = 0xfff0ee, LETTER = 0xffe2ea;   // (the box's letters are white tubes, as in the owner's picture: they read on the magenta by day)
const R_RED = 0xd31f2b, NAVY = 0x141d3a, SILVER = 0xcdd2d6, STEEL = 0x2b2f34, BOLT = 0x9aa0a6;
const STONE = 0xe7dcc0, STONE_D = 0xcdc1a3, GREEN = 0x1f5e40, GREEN_D = 0x174a32, SHADE = 0x23292d, FLAG = 0xcf1f2a;
const TRUNK = 0x7a6a55, FROND = 0x3f7a3a;

const mul = (hex: number, k: number) => (Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k) & 0xffffff;
/** a steady yes or no from two numbers (which windows have the light on) */
const pick = (a: number, b: number, share: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) < share; };

/**
 * A wall plane to draw on: `a` runs along it from its left end as you face it, `y` is height, `out` is metres proud
 * of it (negative goes back into the wall). `lean` tips the plane back by that many metres per metre of height.
 */
export class Face {
  constructor(readonly s: Sink, readonly ox: number, readonly oz: number, readonly ux: number, readonly uz: number, readonly base = 0, readonly lean = 0) {}
  p(a: number, y: number, out = 0): number[] {
    const d = out - this.lean * y;
    return [this.ox + this.ux * a - this.uz * d, this.base + y, this.oz + this.uz * a + this.ux * d];
  }
  quad(kind: Kind, hex: number, a: number[], b: number[], c: number[], d: number[]) { this.s.quad(kind, hex, [...a, ...b, ...c, ...d]); }
  rect(kind: Kind, hex: number, a0: number, a1: number, y0: number, y1: number, out = 0) {
    this.quad(kind, hex, this.p(a0, y0, out), this.p(a1, y0, out), this.p(a1, y1, out), this.p(a0, y1, out));
  }
  /** the same rectangle seen from behind the wall */
  back(kind: Kind, hex: number, a0: number, a1: number, y0: number, y1: number, out = 0) {
    this.quad(kind, hex, this.p(a1, y0, out), this.p(a0, y0, out), this.p(a0, y1, out), this.p(a1, y1, out));
  }
  /** a face across the wall at station a, between two depths, looking along the wall (plus) or back along it */
  side(kind: Kind, hex: number, a: number, y0: number, y1: number, d0: number, d1: number, plus: boolean) {
    const lo = Math.min(d0, d1), hi = Math.max(d0, d1);
    if (plus) this.quad(kind, hex, this.p(a, y0, hi), this.p(a, y0, lo), this.p(a, y1, lo), this.p(a, y1, hi));
    else this.quad(kind, hex, this.p(a, y0, lo), this.p(a, y0, hi), this.p(a, y1, hi), this.p(a, y1, lo));
  }
  /** a level face at height y between two depths, looking up or down */
  flat(kind: Kind, hex: number, a0: number, a1: number, y: number, d0: number, d1: number, up: boolean) {
    const lo = Math.min(d0, d1), hi = Math.max(d0, d1);
    if (up) this.quad(kind, hex, this.p(a0, y, lo), this.p(a0, y, hi), this.p(a1, y, hi), this.p(a1, y, lo));
    else this.quad(kind, hex, this.p(a0, y, hi), this.p(a0, y, lo), this.p(a1, y, lo), this.p(a1, y, hi));
  }
  /** an opening going back into the wall: its back, two cheeks, soffit and (unless null) floor */
  recess(a0: number, a1: number, y0: number, y1: number, depth: number, back: number, cheek: number, soffit: number, floor: number | null) {
    this.rect('wall', back, a0, a1, y0, y1, -depth);
    this.side('wall', cheek, a0, y0, y1, -depth, 0, true); this.side('wall', cheek, a1, y0, y1, -depth, 0, false);
    this.flat('wall', soffit, a0, a1, y1, -depth, 0, false);
    if (floor !== null) this.flat('wall', floor, a0, a1, y0, -depth, 0, true);
  }
  /** a block standing out from d0 to d1: its front (which may be a sign face), two ends, top and underside */
  box(hex: number, a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, o: { top?: boolean; under?: boolean; front?: Kind; back?: boolean } = {}) {
    this.rect(o.front ?? 'wall', hex, a0, a1, y0, y1, d1);
    this.side('wall', hex, a0, y0, y1, d0, d1, false); this.side('wall', hex, a1, y0, y1, d0, d1, true);
    if (o.top ?? true) this.flat('wall', hex, a0, a1, y1, d0, d1, true);
    if (o.under) this.flat('wall', hex, a0, a1, y0, d0, d1, false);
    if (o.back) this.back('wall', hex, a0, a1, y0, y1, d0);
  }
  /** a flat strip along a line drawn on the wall (pairs of station and height), `half` wide each side, square ends */
  line(kind: Kind, hex: number, pts: number[], half: number, out: number, cap = half) {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      let a0 = pts[i], y0 = pts[i + 1], a1 = pts[i + 2], y1 = pts[i + 3];
      const l = Math.hypot(a1 - a0, y1 - y0) || 1, da = (a1 - a0) / l, dy = (y1 - y0) / l;
      a0 -= da * cap; y0 -= dy * cap; a1 += da * cap; y1 += dy * cap;
      const la = -dy * half, ly = da * half;                 // to the left of the way the line runs
      this.quad(kind, hex, this.p(a0 - la, y0 - ly, out), this.p(a1 - la, y1 - ly, out), this.p(a1 + la, y1 + ly, out), this.p(a0 + la, y0 + ly, out));
    }
  }
}

// A stick alphabet for tube letters: strokes in a unit cell (x right, y up).
const FONT: Record<string, number[][]> = {
  T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]],
  E: [[1, 1, 0, 1, 0, 0, 1, 0], [0, 0.5, 0.8, 0.5]],
  S: [[1, 0.84, 0.8, 1, 0.2, 1, 0, 0.84, 0, 0.62, 0.2, 0.5, 0.8, 0.5, 1, 0.38, 1, 0.16, 0.8, 0, 0.2, 0, 0, 0.16]],
  C: [[1, 0.82, 0.8, 1, 0.25, 1, 0, 0.8, 0, 0.2, 0.25, 0, 0.8, 0, 1, 0.18]],
  F: [[1, 1, 0, 1, 0, 0], [0, 0.5, 0.75, 0.5]],
  L: [[0, 1, 0, 0, 1, 0]],
  R: [[0, 0, 0, 1, 0.75, 1, 1, 0.85, 1, 0.62, 0.75, 0.5, 0, 0.5], [0.45, 0.5, 1, 0]],
};
/** tube lettering on a wall: each letter w wide and h tall, from station a, baseline y */
function letters(f: Face, kind: Kind, hex: number, text: string, a: number, y: number, w: number, h: number, gap: number, half: number, out: number) {
  for (const ch of text) {
    for (const stroke of FONT[ch] ?? []) f.line(kind, hex, stroke.map((v, i) => (i % 2 ? y + v * h : a + v * w)), half, out);
    a += w + gap;
  }
}

// ------------------------------------------------------------------------------------------------ the building
/**
 * The shell: five storeys of white render with stepped parapets; recessed balcony stacks in red, yellow, blue and
 * teal with dark rails; the magenta sign box with THE SCHEFLLER in tube letters over the lobby's glass front; the
 * orange block and piers; the grey stair bay at x -6..2; the long east wing of windows over shopfronts. The doors
 * are shut and nothing is behind the glass yet (phase 2).
 */
export function shell(s: Sink, layer: Layer) {
  const { x0, x1, z0, z1, deck, tops: T } = SCHEFLLER, F = SCHEFLLER.floors, G = F[1];
  const base = layer === 0, hd = layer === 1;
  // each front is drawn left to right as you face it: Orangewood (a = x + 56), the east wing (a = metres north of
  // the corner), the back (a = metres west of the north-east corner), Rampart Street (a = metres south of the north-west corner)
  const south = new Face(s, x0, z1, 1, 0), east = new Face(s, x1, z1, 0, -1), north = new Face(s, x1, z0, -1, 0), west = new Face(s, x0, z0, 0, 1);
  const W = x1 - x0, D = z1 - z0;

  const pane = (f: Face, a0: number, a1: number, y0: number, y1: number, out: number, share = 0.3) => {
    const on = pick(a0 + f.ox * 0.37 + f.oz * 0.11, y0, share);
    f.rect(on ? 'lit' : 'glass', on ? WARM : GLASS, a0, a1, y0, y1, out);
  };
  /** one window: the pane, and on HD its dark frame and mullion */
  const win = (f: Face, a: number, y: number, out = 0, w = 2, h = 1.6) => {
    if (base) pane(f, a - w / 2, a + w / 2, y, y + h, out + 0.04);
    else if (hd) {
      const t = 0.09, o = out + 0.07, l = a - w / 2, r = a + w / 2;
      f.rect('trim', DARK, l - t, r + t, y + h, y + h + t, o); f.rect('trim', DARK, l - t, r + t, y - t, y, o);
      f.rect('trim', DARK, l - t, l, y, y + h, o); f.rect('trim', DARK, r, r + t, y, y + h, o);
      f.rect('trim', DARK, a - 0.035, a + 0.035, y, y + h, o);
    }
  };
  const column = (f: Face, a: number, out = 0, from = 1) => { for (let i = from; i <= 4; i++) win(f, a, F[i] + 0.95, out); };
  /** a shopfront bay: kerb, tall glass, the fascia over it; on HD the dark frame, transom and mullions */
  const shop = (f: Face, a0: number, a1: number) => {
    if (base) { f.rect('wall', PLINTH, a0, a1, 0, 0.4); f.rect('glass', GLASS, a0, a1, 0.4, 4.1); f.rect('wall', WHITE, a0, a1, 4.1, G); }
    else if (hd) {
      const o = 0.05, n = Math.max(1, Math.round((a1 - a0) / 1.8));
      f.rect('trim', DARK, a0, a1, 3.98, 4.1, o); f.rect('trim', DARK, a0, a1, 0.4, 0.5, o); f.rect('trim', DARK, a0, a1, 2.95, 3.03, o);
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; f.rect('trim', DARK, Math.max(a0, a - 0.05), Math.min(a1, a + 0.05), 0.5, 3.98, o); }
    }
  };
  /** an orange panelled pier (or block) standing proud of the shopfronts */
  const pier = (f: Face, a0: number, a1: number, out = 0.25) => {
    if (base) f.box(ORANGE, a0, a1, 0, G, 0, out, { top: false });
    else if (hd) {
      for (const y of [1.6, 3.2]) f.rect('trim', ORANGE_D, a0, a1, y - 0.03, y + 0.03, out + 0.02);
      for (let a = a0 + 2.6; a < a1 - 1; a += 2.6) f.rect('trim', ORANGE_D, a - 0.03, a + 0.03, 0, G, out + 0.02);
    }
  };
  /** a stack of recessed balconies in one strong colour, floors `from`..5, with dark rails */
  const stack = (f: Face, a0: number, a1: number, hex: number, top: number, from = 1) => {
    for (let i = from; i <= 4; i++) {
      const y0 = F[i], next = i < 4 ? F[i + 1] : deck, y1 = next - 0.45, mid = (a0 + a1) / 2;
      if (base) {
        f.recess(a0, a1, y0, y1, 1.8, hex, mul(hex, 0.8), SOFFIT, SLAB);
        f.rect('wall', WHITE, a0, a1, y1, i < 4 ? next : top);                          // the slab's edge (at the top, the parapet)
        pane(f, a0 + 0.7, a1 - 0.7, y0 + 0.05, y0 + 2.25, -1.76, 0.4);                  // the balcony's sliding door
        f.rect('wall', DARK, a0, a1, y0 + 1.0, y0 + 1.08, -0.06); f.rect('wall', DARK, a0, a1, y0 + 0.1, y0 + 0.16, -0.06);
      } else if (hd) {
        const n = Math.max(1, Math.round((a1 - a0) / 1.2));
        f.rect('wall', DARK, a0, a1, y0 + 0.55, y0 + 0.6, -0.06);
        for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; f.rect('wall', DARK, Math.max(a0, a - 0.03), Math.min(a1, a + 0.03), y0 + 0.16, y0 + 1.0, -0.06); }
        f.rect('trim', DARK, a0 + 0.62, a1 - 0.62, y0 + 2.25, y0 + 2.33, -1.73); f.rect('trim', DARK, mid - 0.04, mid + 0.04, y0 + 0.05, y0 + 2.25, -1.73);
      }
    }
  };
  const wall = (f: Face, a0: number, a1: number, y0: number, y1: number, hex = WHITE) => { if (base) f.rect('wall', hex, a0, a1, y0, y1); };

  // ---- the Orangewood front, west to east
  wall(south, 0, 2, G, T.west); stack(south, 2, 10, RED, T.west); wall(south, 10, 16, G, T.west); column(south, 13);
  stack(south, 16, 26, YELLOW, T.middle, 3);                 // its lower two balconies are behind the sign box
  wall(south, 26, 50, 11.2, T.middle); column(south, 33.5, 0, 3); column(south, 43, 0, 3);
  wall(south, 58, 59, G, T.corner); stack(south, 59, 63.6, BLUE, T.corner); wall(south, 63.6, 64.4, G, T.corner);
  stack(south, 64.4, 68, TEAL, T.corner); wall(south, 68, 70, G, T.corner);
  // the ground floor: shopfronts between orange piers, the orange block, the lobby's glass front, the corner's panel
  pier(south, 0, 1.2); shop(south, 1.2, 8); pier(south, 8, 9); shop(south, 9, 16);
  pier(south, 16, 22, 0.5);
  pier(south, 58, 63.5, 0.3); shop(south, 63.5, 69); pier(south, 69, 70);
  const L0 = SCHEFLLER.lobby.x0 - x0, L1 = SCHEFLLER.lobby.x1 - x0, d0 = SCHEFLLER.doors.x0 - x0, d1 = SCHEFLLER.doors.x1 - x0, dt = SCHEFLLER.doors.top;
  if (base) {
    south.rect('wall', PLINTH, L0, L1, 0, 0.15);
    south.rect('glass', GLASS, L0, L1, 0.15, 3.0); south.rect('lit', WARM, L0, L1, 3.0, 4.5);   // the lobby's lights show in the top lights after dark
    south.rect('wall', DARK, L0, L1, 4.5, G);
    // the sliding doors, shut: a dark frame round two leaves
    south.rect('trim', DARK, d0 - 0.14, d1 + 0.14, dt, dt + 0.16, 0.03);
    south.rect('trim', DARK, d0 - 0.14, d0, 0.15, dt, 0.03); south.rect('trim', DARK, d1, d1 + 0.14, 0.15, dt, 0.03);
  } else if (hd) {
    const mid = (d0 + d1) / 2;
    south.rect('trim', DARK, L0, L1, 2.96, 3.04, 0.04); south.rect('trim', DARK, L0, L1, 0.15, 0.27, 0.04);
    for (let a = L0; a <= L1 + 0.01; a += 2.8) if (a < d0 - 0.5 || a > d1 + 0.5) south.rect('trim', DARK, Math.max(L0, a - 0.05), Math.min(L1, a + 0.05), 0.27, 4.5, 0.04);
    south.rect('trim', DARK, mid - 0.05, mid + 0.05, 0.15, dt, 0.05);                             // where the two leaves meet
    for (const a of [d0 + 0.04, mid + 0.05]) south.rect('trim', DARK, a, a + (d1 - d0) / 2 - 0.09, 0.15, 0.33, 0.05);
    for (const a of [mid - 0.22, mid + 0.16]) south.rect('trim', SILVER, a, a + 0.06, 0.95, 1.55, 0.07);   // pull handles
  }
  // the grey stair bay (lift and stair A): open landings behind rails, the stair's door at the pavement
  const s0 = SCHEFLLER.stair.x0 - x0, s1 = SCHEFLLER.stair.x1 - x0;
  if (base) {
    south.recess(s0, s1, 0, T.stair - 0.4, 1.2, GREY, GREY_D, SOFFIT, null);
    south.rect('wall', GREY, s0, s1, T.stair - 0.4, T.stair);
    south.rect('trim', GREY_D, s0 + 1.2, s0 + 2.8, 0, 2.3, -1.17);                               // the stair door, shut
    for (let i = 1; i <= 4; i++) {
      south.rect('wall', WHITE, s0, s1, F[i] - 0.3, F[i]); south.flat('wall', SLAB, s0, s1, F[i], -1.2, 0, true); south.flat('wall', SOFFIT, s0, s1, F[i] - 0.3, -1.2, 0, false);
      south.rect('wall', DARK, s0, s1, F[i] + 1.0, F[i] + 1.08, -0.06); south.rect('wall', DARK, s0, s1, F[i] + 0.1, F[i] + 0.16, -0.06);
      pane(south, s0 + 4.6, s1 - 0.8, F[i] + 0.5, F[i] + 2.5, -1.16, 0.6);
    }
  } else if (hd) {
    for (let i = 1; i <= 4; i++) {
      south.rect('wall', DARK, s0, s1, F[i] + 0.55, F[i] + 0.6, -0.06);
      for (let a = s0; a <= s1 + 0.01; a += 1) south.rect('wall', DARK, Math.max(s0, a - 0.03), Math.min(s1, a + 0.03), F[i] + 0.16, F[i] + 1.0, -0.06);
    }
    south.rect('trim', DARK, s0 + 1.14, s0 + 2.86, 2.3, 2.38, -1.15); south.rect('trim', SILVER, s0 + 2.5, s0 + 2.58, 0.95, 1.2, -1.14);
  }
  // the sign box and its tube letters: THE over SCHEFLLER
  const B = SCHEFLLER.signBox, b0 = B.x0 - x0, b1 = B.x1 - x0, wide = b1 - b0;
  if (base) south.box(MAGENTA, b0, b1, B.y0, B.y1, 0, B.out, { under: true, front: 'glow' });
  else if (hd) {
    for (let k = 1; k < 8; k++) south.rect('trim', mul(MAGENTA, 0.72), b0 + wide * k / 8 - 0.03, b0 + wide * k / 8 + 0.03, B.y0, B.y1, B.out + 0.02);
    south.rect('trim', mul(MAGENTA, 0.72), b0, b1, (B.y0 + B.y1) / 2 - 0.03, (B.y0 + B.y1) / 2 + 0.03, B.out + 0.02);
  }
  const big = { w: 2.3, h: 2.9, gap: 0.75 }, small = { w: 1.0, h: 1.15, gap: 0.42 };
  const bigA = b0 + (wide - (9 * big.w + 8 * big.gap)) / 2, smallA = b0 + (wide - (3 * small.w + 2 * small.gap)) / 2;
  if (base) {
    letters(south, 'neon', LETTER, 'SCHEFLLER', bigA, B.y0 + 0.95, big.w, big.h, big.gap, 0.15, B.out + 0.1);
    letters(south, 'neon', LETTER, 'THE', smallA, B.y0 + 4.65, small.w, small.h, small.gap, 0.085, B.out + 0.1);
  } else if (hd) {
    letters(south, 'neon', CORE, 'SCHEFLLER', bigA, B.y0 + 0.95, big.w, big.h, big.gap, 0.05, B.out + 0.13);
    letters(south, 'neon', CORE, 'THE', smallA, B.y0 + 4.65, small.w, small.h, small.gap, 0.03, B.out + 0.13);
  }

  // ---- the east wing: the teal corner, then four storeys of windows with grey recessed bays over shopfronts
  wall(east, 0, 2, G, T.corner); stack(east, 2, 7, TEAL, T.corner); wall(east, 7, 8, G, T.corner);
  for (let k = 0; k < 22; k++) { pier(east, k * 8, k * 8 + 1); shop(east, k * 8 + 1, k * 8 + 8); }
  pier(east, 176, 177); wall(east, 177, D, 0, G);
  for (let k = 1; k <= 21; k++) {
    const a = k * 8, bay = k % 5 === 0, top = a >= 167 ? T.north : T.middle;
    if (bay) {                                                 // a grey recessed bay, its windows set back
      wall(east, a, a + 1, G, top); wall(east, a + 7, a + 8, G, top);
      if (base) { east.recess(a + 1, a + 7, G, deck - 0.35, 0.8, GREY, GREY_D, SOFFIT, SLAB); east.rect('wall', WHITE, a + 1, a + 7, deck - 0.35, top); }
      column(east, a + 2.5, -0.8); column(east, a + 5.5, -0.8);
    } else {
      wall(east, a, k === 21 ? D : a + 8, G, top); column(east, a + 2.5);
      if (a + 6.5 < D - 1) column(east, a + 6.5);
    }
  }
  // ---- Rampart Street: windows over a plain base, the car park's entrance, shopfronts at the Orangewood corner
  wall(west, 0, 11, G, T.north); wall(west, 11, 163, G, T.middle); wall(west, 163, D, G, T.west);
  for (let a = 2.5; a < D - 1; a += 4) column(west, a);
  wall(west, 0, 82, 0, G); wall(west, 88.5, 163, 0, G);
  if (base) { west.recess(82, 88.5, 0, 3.3, 2.5, 0x15181b, 0x2a2e33, 0x1b1e22, null); west.rect('wall', WHITE, 82, 88.5, 3.3, G); }
  else if (hd) west.rect('trim', ORANGE, 82, 88.5, 3.3, 3.75, 0.03);
  shop(west, 163, 171); pier(west, 171, 172); shop(west, 172, 178); pier(west, 178, D);
  // ---- the back
  wall(north, 0, W, 0, T.north);
  for (let a = 5; a < W - 2; a += 5) column(north, a);

  // ---- the roof: the deck's level, the taller end blocks and the lift's overrun (the deck itself is phase 4)
  if (!base) return;
  s.quad('wall', ROOF, [x0, deck, z1, x1, deck, z1, x1, deck, z0, x0, deck, z0]);
  const crown = (bx0: number, bx1: number, bz0: number, bz1: number, top: number, hex = WHITE, all = false) => {
    s.quad('wall', hex, [bx0, top, bz1, bx1, top, bz1, bx1, top, bz0, bx0, top, bz0]);
    if (all || bz1 < z1) s.quad('wall', hex, [bx0, deck, bz1, bx1, deck, bz1, bx1, top, bz1, bx0, top, bz1]);
    if (all || bx1 < x1) s.quad('wall', hex, [bx1, deck, bz1, bx1, deck, bz0, bx1, top, bz0, bx1, top, bz1]);
    if (all || bz0 > z0) s.quad('wall', hex, [bx1, deck, bz0, bx0, deck, bz0, bx0, top, bz0, bx1, top, bz0]);
    if (all || bx0 > x0) s.quad('wall', hex, [bx0, deck, bz0, bx0, deck, bz1, bx0, top, bz1, bx0, top, bz0]);
  };
  // the parapet's inner face and coping, so the walls have a back from the deck, the freeway and the air
  crown(x0, x1, z1 - 0.3, z1, T.middle); crown(x1 - 0.3, x1, z0, z1, T.middle); crown(x0, x0 + 0.3, z0, z1, T.middle);
  crown(x0, x0 + 16, z1 - 16, z1, T.west); crown(SCHEFLLER.unit516.x0, x1, z1 - 8, z1, T.corner); crown(x0, x1, z0, z0 + 11, T.north);
  crown(SCHEFLLER.stair.x0, SCHEFLLER.stair.x1, z1 - 12, z1 - 1.2, T.core, GREY, true);
}

// ---------------------------------------------------------------------------------------------- the big R sign
/**
 * Version 2: a giant italic red R with a long pointed swoosh off its top left, bevelled faces, a dark navy return,
 * a red-white tube round the letter, three silver speed slashes on the stem, on two dark bolted steel plinths. No
 * ring. The letter is drawn in its own upright units (U right, V up) and slanted as it is placed.
 */
export function rSign(s: Sink, layer: Layer) {
  const { x, z, plinth, depth } = R_SIGN, t = R_SIGN.bearing * Math.PI / 180;
  const nx = Math.sin(t), nz = -Math.cos(t), ux = nz, uz = -nx;        // it faces n; u is its left-to-right
  const f = new Face(s, x - ux * 9.6, z - uz * 9.6, ux, uz);
  const SLANT = 0.22, BEVEL = 0.55, RISE = 0.3, FRONT = depth / 2;
  const P = (q: number[], out: number) => f.p(q[0] + SLANT * q[1], plinth + q[1], out);
  const arc = (r: number) => Array.from({ length: 11 }, (_, k) => { const a = (90 - k * 18) * Math.PI / 180; return [9.5 + r * Math.cos(a), 18.75 + r * Math.sin(a)]; });
  const outer = arc(8.25), inner = arc(4.05);
  // each stroke as its left and right edges along the way it runs
  const strokes: [number[][], number[][]][] = [
    [[[0, 0], [0, 27]], [[4.4, 0], [4.4, 27]]],                                                    // the stem
    [[[4, 27], ...outer, [4, 10.5]], [[4, 22.8], ...inner, [4, 14.7]]],                            // the bowl
    [[[12.4, 13], [19.3, 0]], [[7.6, 13], [14.5, 0]]],                                             // the leg
    [[[0.6, 22.6], [-4, 23.2], [-8, 24.15], [-12, 25.3], [-16.5, 26.85]], [[0.6, 27], [-4, 26.7], [-8, 26.55], [-12, 26.6], [-16.5, 26.95]]],   // the swoosh
  ];
  if (layer === 0) {
    for (const [L, R] of strokes) {
      const n = L.length - 1, q = (kind: Kind, hex: number, a: number[], b: number[], c: number[], d: number[]) => s.quad(kind, hex, [...a, ...b, ...c, ...d]);
      const inset = (i: number) => {
        const l = L[i], r = R[i], k = Math.min(0.5, BEVEL / (Math.hypot(r[0] - l[0], r[1] - l[1]) || 1));
        return [[l[0] + (r[0] - l[0]) * k, l[1] + (r[1] - l[1]) * k], [r[0] + (l[0] - r[0]) * k, r[1] + (l[1] - r[1]) * k]];
      };
      for (let i = 0; i < n; i++) {
        const [li0, ri0] = inset(i), [li1, ri1] = inset(i + 1), top = FRONT + RISE;
        q('glow', R_RED, P(ri0, top), P(ri1, top), P(li1, top), P(li0, top));                       // the flat of the face
        q('glow', R_RED, P(li0, top), P(li1, top), P(L[i + 1], FRONT), P(L[i], FRONT));             // its two bevels
        q('glow', R_RED, P(R[i], FRONT), P(R[i + 1], FRONT), P(ri1, top), P(ri0, top));
        q('wall', NAVY, P(L[i], FRONT), P(L[i + 1], FRONT), P(L[i + 1], -FRONT), P(L[i], -FRONT)); // the navy return
        q('wall', NAVY, P(R[i + 1], FRONT), P(R[i], FRONT), P(R[i], -FRONT), P(R[i + 1], -FRONT));
        q('wall', NAVY, P(L[i], -FRONT), P(L[i + 1], -FRONT), P(R[i + 1], -FRONT), P(R[i], -FRONT)); // the back
      }
      q('wall', NAVY, P(R[0], FRONT), P(L[0], FRONT), P(L[0], -FRONT), P(R[0], -FRONT));
      q('wall', NAVY, P(L[n], FRONT), P(R[n], FRONT), P(R[n], -FRONT), P(L[n], -FRONT));
    }
    // three silver speed slashes on the stem
    for (const v of [3.2, 5.8, 8.4]) s.quad('wall', SILVER, [...P([0.5, v], FRONT + RISE + 0.4), ...P([3.9, v + 0.9], FRONT + RISE + 0.4), ...P([3.9, v + 2.1], FRONT + RISE + 0.4), ...P([0.5, v + 1.2], FRONT + RISE + 0.4)]);
    // two dark steel plinths, under the stem and under the leg
    for (const [a0, a1] of [[-0.8, 5.2], [13.9, 19.9]]) f.box(STEEL, a0, a1, 0, plinth, -1.9, 1.9, { back: true });
  } else if (layer === 1) {
    for (const [a0, a1] of [[-0.8, 5.2], [13.9, 19.9]]) for (const a of [a0 + 0.35, a1 - 0.6]) for (const y of [0.35, plinth - 0.6]) {
      f.rect('wall', BOLT, a, a + 0.25, y, y + 0.25, 2.2); f.back('wall', BOLT, a, a + 0.25, y, y + 0.25, -2.2);
    }
  }
  // the tube round the letter: the outline, the two inside edges, the counter
  const lines: number[][][] = [
    [[0, 0], [0, 22.6], [-4, 23.2], [-8, 24.15], [-12, 25.3], [-16.5, 26.9], [-12, 26.6], [-8, 26.55], [-4, 26.7], [0, 27], [4.4, 27], ...outer.slice(0, 9), [13.2, 11.35], [19.3, 0]],
    [[14.5, 0], [8.93, 10.5], [4.4, 10.5], [4.4, 0]],
    [[4.4, 14.7], ...inner.slice().reverse(), [4.4, 22.8], [4.4, 14.7]],
  ];
  const tube = layer === 0 ? { hex: TUBE, half: 0.26, out: FRONT + RISE + 0.45 } : layer === 1 ? { hex: CORE, half: 0.09, out: FRONT + RISE + 0.7 } : null;
  if (tube) for (const l of lines) f.line('neon', tube.hex, l.flatMap((q) => [q[0] + SLANT * q[1], plinth + q[1]]), tube.half, tube.out, tube.half * 0.5);
}
/** the two plinths' outlines (centre, size, turn) for colliders: the collider is what is drawn */
export function rSignPlinths(): { x: number; z: number; w: number; d: number; rot: number }[] {
  const t = R_SIGN.bearing * Math.PI / 180, nx = Math.sin(t), nz = -Math.cos(t), ux = nz, uz = -nx;
  return [2.2, 16.9].map((a) => ({ x: R_SIGN.x + ux * (a - 9.6), z: R_SIGN.z + uz * (a - 9.6), w: 6, d: 3.8, rot: Math.atan2(-uz, ux) }));
}

// ------------------------------------------------------------------------------------------------ the ballpark
/**
 * A classic ballpark seen from outside: a two-tier cream stone arcade under a green steel roof, red banners between
 * the columns, red pennants on the roofline, a green lattice arch over the main gate, a giant red cap with our R on a
 * plinth either side of it, palms along the front and four light towers. Bays run round the ellipse from due south
 * towards the east; `from`..`to` draws only the bays a scene can see. It can't be entered.
 */
export function ballpark(s: Sink, layer: Layer, from = -BALLPARK.bays / 2, to = BALLPARK.bays / 2) {
  const { x, z, rx, rz, bays, gateBay, wall: R0 } = BALLPARK, base = layer === 0, hd = layer === 1;
  // a point on the wall: bays are flat between their columns, so everything on a bay lies in its plane
  const P = (bay: number, r: number, y: number) => {
    const i = Math.floor(bay), k = bay - i, a0 = i * 2 * Math.PI / bays, a1 = (i + 1) * 2 * Math.PI / bays;
    return [x + (rx + r) * (Math.sin(a0) * (1 - k) + Math.sin(a1) * k), y, z + (rz + r) * (Math.cos(a0) * (1 - k) + Math.cos(a1) * k)];
  };
  const band = (kind: Kind, hex: number, b0: number, b1: number, r: number, y0: number, y1: number, r1 = r) => s.quad(kind, hex, [...P(b0, r, y0), ...P(b1, r, y0), ...P(b1, r1, y1), ...P(b0, r1, y1)]);
  const BAY = 2 * Math.PI * (rx + rz + 2 * R0) / 2 / bays;      // about 21 m of wall a bay
  /** a thin strip from one point on the wall to another (bays and heights), `half` metres wide each side */
  const strip = (kind: Kind, hex: number, b0: number, y0: number, b1: number, y1: number, r: number, half: number, r1 = r) => {
    const da = (b1 - b0) * BAY, dy = y1 - y0, l = Math.hypot(da, dy) || 1, lb = -dy / l * half / BAY, ly = da / l * half;
    s.quad(kind, hex, [...P(b0 - lb, r, y0 - ly), ...P(b1 - lb, r1, y1 - ly), ...P(b1 + lb, r1, y1 + ly), ...P(b0 + lb, r, y0 + ly)]);
  };
  const tiers = [[0, 7.0, 9.2, 10.5], [11.5, 16.6, 18.8, 23]];   // each tier: foot, the arches' spring line, their crown, the top of its wall
  for (let i = from; i < to; i++) {
    if (i === gateBay) continue;
    if (base) {
      // the arcades' shade; the concourse lights show in every other bay after dark
      band(i % 2 ? 'lit' : 'wall', i % 2 ? WARM : SHADE, i, i + 1, R0 - 1.6, 0, 10.5); band('wall', SHADE, i, i + 1, R0 - 1.6, 11.5, 20.5);
      band('wash', STONE_D, i, i + 1, R0, 10.5, 11.5);                                             // the string course between the tiers
      band('wall', GREEN, i, i + 1, R0, 23, 25.4, R0 + 1.2);                                       // green steel flaring out to the roof's edge
      band('wall', i % 2 ? GREEN : GREEN_D, i, i + 1, R0 + 1.2, 25.4, BALLPARK.roof, R0 - 13);     // the roof
      band('glow', FLAG, i + 0.46, i + 0.54, R0 + 0.9, 12.4, 17.6);                               // a banner on the column between the arches
      s.tri('wall', FLAG, [...P(i + 0.5, R0 + 1.2, 31), ...P(i + 0.5, R0 + 1.2, 29.6), ...P(i + 0.59, R0 + 1.2, 30.3)]);   // a pennant
    } else if (hd) {
      strip('wall', STEEL, i + 0.5, 25.4, i + 0.5, 31, R0 + 1.2, 0.07);                            // the pennant's pole
      for (let k = 0; k < 4; k++) strip('wall', GREEN_D, i + k / 4, k % 2 ? 25.2 : 23.2, i + (k + 1) / 4, k % 2 ? 23.2 : 25.2, R0 + (k % 2 ? 1.85 : 0.85), 0.1, R0 + (k % 2 ? 0.85 : 1.85));   // the truss in the green steel
    }
    for (const [foot, spring, crown, top] of tiers) {
      for (const c of [0.25, 0.75]) {
        const h = 0.19, l = i + c - h, r = i + c + h;
        if (base) {
          // an arch's two shoulders
          s.tri('wash', STONE, [...P(l, R0, spring), ...P(l + h / 2, R0, crown), ...P(l, R0, crown)]);
          s.tri('wash', STONE, [...P(r, R0, spring), ...P(r, R0, crown), ...P(r - h / 2, R0, crown)]);
        } else if (hd) {
          // rounder arches, a keystone, and a rail in the upper openings
          const m = spring + (crown - spring) * 0.62;
          s.tri('wash', STONE, [...P(l, R0, spring - 1.1), ...P(l + h * 0.2, R0, m), ...P(l, R0, spring)]);
          s.tri('wash', STONE, [...P(l + h / 2, R0, crown), ...P(l + h * 0.2, R0, m), ...P(l + h * 0.85, R0, crown + 0.001)]);
          s.tri('wash', STONE, [...P(r, R0, spring - 1.1), ...P(r, R0, spring), ...P(r - h * 0.2, R0, m)]);
          s.tri('wash', STONE, [...P(r - h / 2, R0, crown), ...P(r - h * 0.85, R0, crown + 0.001), ...P(r - h * 0.2, R0, m)]);
          band('wash', STONE_D, i + c - 0.02, i + c + 0.02, R0 + 0.8, crown - 0.7, crown + 0.5);
          if (foot > 0) band('wall', GREEN_D, l, r, R0 - 0.4, foot + 0.9, foot + 1.05);
        }
      }
      if (base) {
        band('wash', STONE, i, i + 1, R0, crown, top);                                             // the wall over the arches
        band('wash', STONE, i - 0.06, i + 0.06, R0, foot, crown); band('wash', STONE, i + 0.44, i + 0.56, R0, foot, crown);   // the columns
      } else if (hd) {
        for (const b of [i, i + 0.5]) band('wash', STONE_D, b - 0.075, b + 0.075, R0 + 0.8, spring - 0.45, spring);   // their capitals
      }
    }
  }
  // the main gate: a stone portal with a tall arched opening, under a green lattice arch
  if (gateBay >= from && gateBay < to) {
    const g0 = gateBay, g1 = gateBay + 1, gc = gateBay + 0.5, RG = R0 + 5, o0 = gc - 0.28, o1 = gc + 0.28, H = 27;
    const curve = (k: number, scale: number) => { const u = k / 12; return [gc + (2.2 * u - 1.1) * scale, 34 * 4 * u * (1 - u) * scale]; };
    if (base) {
      s.quad('wash', STONE, [...P(g0, R0, 0), ...P(g0, RG, 0), ...P(g0, RG, H), ...P(g0, R0, H)]);
      s.quad('wash', STONE, [...P(g1, RG, 0), ...P(g1, R0, 0), ...P(g1, R0, H), ...P(g1, RG, H)]);
      s.quad('wall', STONE_D, [...P(g0, R0, H), ...P(g0, RG, H), ...P(g1, RG, H), ...P(g1, R0, H)]);
      band('wash', STONE, g0, o0, RG, 0, H); band('wash', STONE, o1, g1, RG, 0, H); band('wash', STONE, o0, o1, RG, 18, H);
      s.tri('wash', STONE, [...P(o0, RG, 14), ...P(o0 + 0.14, RG, 18), ...P(o0, RG, 18)]);
      s.tri('wash', STONE, [...P(o1, RG, 14), ...P(o1, RG, 18), ...P(o1 - 0.14, RG, 18)]);
      band('lit', WARM, o0, o1, RG - 1.5, 0, 18);
      for (let k = 0; k < 12; k++) {
        const i0 = curve(k, 0.9), i1 = curve(k + 1, 0.9), q0 = curve(k, 1), q1 = curve(k + 1, 1);
        s.quad('wall', k % 2 ? GREEN : GREEN_D, [...P(i0[0], RG + 1, i0[1]), ...P(i1[0], RG + 1, i1[1]), ...P(q1[0], RG + 1, q1[1]), ...P(q0[0], RG + 1, q0[1])]);
      }
    } else if (hd) {
      for (let k = 0; k < 12; k++) {
        const i0 = curve(k, 0.9), i1 = curve(k + 1, 0.9), q0 = curve(k, 1), q1 = curve(k + 1, 1);
        strip('wall', 0x0f3323, i0[0], i0[1], q1[0], q1[1], RG + 1.9, 0.14); strip('wall', 0x0f3323, q0[0], q0[1], i1[0], i1[1], RG + 1.9, 0.14);
      }
      band('wash', STONE_D, o0 - 0.03, o1 + 0.03, RG + 0.8, 18, 18.6);
    }
    // a giant red cap with our R on a plinth either side of the gate, and palms along the front
    for (const side of [-1, 1]) {
      const c = P(gc + side * 1.15, R0 + 17, 0), l = Math.hypot(c[0] - x, c[2] - z), ox = (c[0] - x) / l, oz = (c[2] - z) / l;   // (ox, oz): out from the bowl
      const f = new Face(s, c[0] - oz * 4 + ox * 4, c[2] + ox * 4 + oz * 4, oz, -ox);
      const RAD = 5.2, TALL = 4.6, Y = 3;
      const dome = (az: number, el: number) => { const h = Math.cos(el) * RAD; return [c[0] + oz * Math.cos(az) * h + ox * Math.sin(az) * h, Y + Math.sin(el) * TALL, c[2] - ox * Math.cos(az) * h + oz * Math.sin(az) * h]; };
      if (base) {
        f.box(STONE, 0, 8, 0, Y, -8, 0, { back: true });
        const els = [0, 0.56, 1.08];
        for (let k = 0; k < 8; k++) {
          const a0 = k * Math.PI / 4, a1 = (k + 1) * Math.PI / 4;
          for (let e = 0; e < 2; e++) s.quad('glow', R_RED, [...dome(a1, els[e]), ...dome(a0, els[e]), ...dome(a0, els[e + 1]), ...dome(a1, els[e + 1])]);
          s.tri('glow', R_RED, [...dome(a1, els[2]), ...dome(a0, els[2]), c[0], Y + TALL, c[2]]);
        }
        // the brim, out towards the plaza
        const brim = [0.35, 0.95, Math.PI / 2, Math.PI - 0.95, Math.PI - 0.35].map((a) => { const k = 1 + 0.85 * Math.sin(a) ** 2; return [c[0] + (oz * Math.cos(a) + ox * Math.sin(a)) * RAD * k, Y + 0.6, c[2] + (-ox * Math.cos(a) + oz * Math.sin(a)) * RAD * k]; });
        const hub = [c[0], Y + 0.6, c[2]];
        for (let k = 0; k < 4; k++) { s.tri('wall', mul(R_RED, 0.8), [...hub, ...brim[k + 1], ...brim[k]]); s.tri('wall', mul(R_RED, 0.55), [...hub, ...brim[k], ...brim[k + 1]]); }
      }
      // our R on the cap's front, leaning back with the crown
      const rf = new Face(s, c[0] - oz * 1.25 + ox * 6.0, c[2] + ox * 1.25 + oz * 6.0, oz, -ox, Y + 0.9, 0.65);
      if (base) letters(rf, 'glow', 0xf6f1e8, 'R', 0, 0, 2.5, 2.7, 0, 0.3, 0);
    }
    if (base) for (let k = 0; k < 12; k++) {
      const b = gc + (k < 6 ? -1 : 1) * (0.72 + 0.62 * (k % 6)), c = P(b, R0 + 23, 0), tall = 10 + ((k * 7) % 4), w = 0.3;
      const l = Math.hypot(c[0] - x, c[2] - z), ox = (c[0] - x) / l, oz = (c[2] - z) / l;
      for (const sgn of [-1, 1]) {
        const tx = (oz + sgn * ox) * w, tz = (-ox + sgn * oz) * w;
        s.quad('wall', TRUNK, [c[0] - tx, 0, c[2] - tz, c[0] + tx, 0, c[2] + tz, c[0] + tx * 0.6, tall, c[2] + tz * 0.6, c[0] - tx * 0.6, tall, c[2] - tz * 0.6]);
      }
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3 + k, dx = Math.cos(a) * 3.4, dz = Math.sin(a) * 3.4, tip = [c[0] + dx, tall - 1.3, c[2] + dz], hi = [c[0], tall + 0.55, c[2]], lo = [c[0], tall - 0.45, c[2]];
        s.tri('wall', j % 2 ? FROND : mul(FROND, 0.8), j % 2 ? [...hi, ...lo, ...tip] : [...hi, ...tip, ...lo]);
      }
    }
  }
  // four light towers, standing through the roof: a tapering mast and a rack of lamps turned to the field
  if (base) for (const off of [-4.4, 4.4, -11.5, 11.5]) {
    const m = P(gateBay + 0.5 + off, R0 - 6, 0), l = Math.hypot(m[0] - x, m[2] - z), ox = (m[0] - x) / l, oz = (m[2] - z) / l, top = BALLPARK.towers;
    for (const [tx, tz] of [[oz, -ox], [ox, oz]]) for (const sgn of [-1, 1]) {
      const a = 1.7 * sgn, b = 0.9 * sgn;
      s.quad('wall', STEEL, [m[0] - tx * a, 20, m[2] - tz * a, m[0] + tx * a, 20, m[2] + tz * a, m[0] + tx * b, top - 3, m[2] + tz * b, m[0] - tx * b, top - 3, m[2] - tz * b]);
    }
    const rack = (d: number, y: number, w: number) => [m[0] + oz * w - ox * d, y, m[2] - ox * w - oz * d];
    s.quad('lit', 0xfff4d6, [...rack(-0.5, top - 6.5, 6.5), ...rack(-0.5, top - 6.5, -6.5), ...rack(0.9, top + 0.5, -6.5), ...rack(0.9, top + 0.5, 6.5)]);
    s.quad('wall', STEEL, [...rack(-1.7, top - 6.5, -6.5), ...rack(-1.7, top - 6.5, 6.5), ...rack(-0.3, top + 0.5, 6.5), ...rack(-0.3, top + 0.5, -6.5)]);
  }
}
