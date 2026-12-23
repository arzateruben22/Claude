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
  | 'mark'     // a sign's solid letter, lit from inside: as bright in shade as in sun, and after dark
  | 'board'    // the face such letters stand on: lit from inside too, a sign face's glow after dark
  | 'wash'     // stone under floodlights after dark
  // The night's light, owner-refs/briefs/schefller-from-the-car-2026-12-22.md fix 2. By day each of these is the plain
  // face it would be without it (paint or glass); after dark:
  | 'warm'     // a painted recess under its own lamp: it glows in its own colour (a balcony)
  | 'line'     // a thin line of light (a parapet's edge, a balcony's slab)
  | 'flood'    // a wall washed from the pavement, brightest at its foot (the orange piers)
  | 'shop';    // shop and lobby glass with the lights on inside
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
  /**
   * The corner sign (owner, 2026-12-22 4:21 PM PT, "2.) yes", owner-refs/DECISIONS.md): a tall blade standing out
   * from the white strip of wall between the stair bay and the teal corner, SCHEFLLER down each face, so the name
   * faces the traffic both ways on Orangewood. `a` is its middle along the front (from x0), `out` how far it stands
   * from the wall. Its lowest solid part is 4.84 m up: above the first floor line and far over any head beneath it.
   */
  // (second pass, 2026-12-22 evening: it rises past the parapet and stands further out, and its letters are solid cream:
  //  at 200 m a letter 1.2 m tall was under 3 px on a phone, and red tube on magenta did not carry by day)
  // (3.8 m out, it hid the wall sign from the kerb lane heading west. A stroke runs `half` past its ends: the gap
  //  between letters, 0.34 m, is kept near the 0.53 m between an E's bars so the stack does not read as a ladder.)
  blade: { a: 58.75, thick: 0.5, y0: 5.0, y1: 26.6, out: 2.8, letter: { w: 2.2, h: 1.7, half: 0.16 } },
  /** parapet heights: taller blocks at the ends, a lower middle */
  tops: { west: 19.4, middle: 18.4, stair: 18.0, corner: 19.6, north: 19.2, core: 20.4, wing: 20.0 },
  /** the east wing's balcony stacks (fix 3 of schefller-from-the-car-2026-12-22.md): metres north of the corner */
  wingStacks: [] as number[],   // (none: the long east wing stays as the owner's target 2 shows it; the colour stacks are Dupont's)
  /** and the Dupont Drive side's (the west face): metres south of the north-west corner */
  dupontStacks: [56, 136],
};
/** The sign on the plaza and the bowl behind it, measured from the Diamond Boulevard lawn. */
export const R_SIGN = { x: 74, z: -108, bearing: 188, height: 41, plinth: 3.6, depth: 3.4 };
// Landmark fan palm rooted in the plaza behind the west shoe, clear of the curb and entrance arch.
export const PLAZA_PALM = { x: 59.9, z: -116.4, height: 58, spread: 3.75 };
export const BALLPARK = { x: 182, z: -356, rx: 128, rz: 118, bays: 32, gateBay: -5, wall: 12, roof: 50, towers: 82 };
/** the bays the walking page can ever see (it stays south of z -104): from the south-west round to the south-east */
export const WALK_BAYS: [number, number] = [-13, 10];

/**
 * Fix 1 of owner-refs/briefs/schefller-from-the-car-2026-12-22.md, "the sign reads from the car": the strip of
 * Orangewood's north side that lies between a car in either lane and the sign box while the name can be read (the
 * building's own frontage and the approach on each side). The drive plants nothing at the sign's height there: no
 * shade trees, pylons, totems or lamp banners, and its kerb carries no palms (SIGN_CLEAR; they were the tall slim ones of the walking page), their
 * crowns above the parapet (Blocks.streetside, Blocks.verge). Everything else along the street is as it was.
 */
// (x was -150..104: the corner sign is read from 200 m each way, and a kerb palm or pylon near the car covers it)
export const SIGN_VIEW = { x0: -215, x1: 215, z0: -92, z1: -70.5 };
export const inSignView = (x: number, z: number) => x > SIGN_VIEW.x0 && x < SIGN_VIEW.x1 && z > SIGN_VIEW.z0 && z < SIGN_VIEW.z1;
/**
 * The middle of that strip, where a kerb trunk stands on the sight line itself: the name lies flat along the street,
 * so from the lane it is a narrow band and one palm trunk half way to it hides a third of it. For the three seconds
 * before the sign leaves the screen the lines from both lanes, both ways, cross the kerb between these two x. The
 * drive plants no palm there at all (the lamp masts stay: they are slim).
 */
// (x1 was 58: the corner sign is read from 200 m, and from there the line from the lane crosses the kerb as far east as 104)
// (second pass: the whole view. A trunk 30 m ahead of the car is as wide on screen as the corner sign 150 m off.)
export const SIGN_CLEAR = { x0: -215, x1: 215 };
export const inSignClear = (x: number, z: number) => inSignView(x, z) && x > SIGN_CLEAR.x0 && x < SIGN_CLEAR.x1;

/** the building's outline for colliders and for keeping trees and lamps off it */
export const schefllerRing = (): [number, number][] => [[SCHEFLLER.x0, SCHEFLLER.z0], [SCHEFLLER.x1, SCHEFLLER.z0], [SCHEFLLER.x1, SCHEFLLER.z1], [SCHEFLLER.x0, SCHEFLLER.z1]];
/** is a mapped building's centre on the block? (lot57/data.ts and the drive ask before they draw their own) */
export const onBlock = (x: number, z: number) => x > SCHEFLLER.x0 && x < SCHEFLLER.x1 && z > SCHEFLLER.z0 && z < SCHEFLLER.z1;
/** is a point on the ballpark's grounds (the bowl and its plaza)? */
export const MAPPED_PARK = { x: 233.15, z: -524.55, rx: 175, rz: 160 };
export const onBallpark = (x: number, z: number) =>
  ((x - BALLPARK.x) / 175) ** 2 + ((z - BALLPARK.z) / 160) ** 2 < 1 ||
  ((x - MAPPED_PARK.x) / MAPPED_PARK.rx) ** 2 + ((z - MAPPED_PARK.z) / MAPPED_PARK.rz) ** 2 < 1;

// ---------------------------------------------------------------------------------------------- colours (sRGB)
const WHITE = 0xf2efe8, GREY = 0x8b9094, GREY_D = 0x6c7175, DARK = 0x1f2327, GLASS = 0x26323c, WARM = 0xffd9a0;
// the rooms' lamps: most warm, some pale, a dim one, a screen's cool light (each scene reads the colour's brightness)
const ROOMS = [WARM, WARM, 0xffe4bb, WARM, 0xe9b877, 0xffd9a0, 0xb9c6de, 0xffcf90];
const LINE = 0xffe6bd;
const PLINTH = 0x9a9a96, SOFFIT = 0xd9d6cf, SLAB = 0x8a8d90, ROOF = 0xb5b2aa;
const RED = 0xde1921, YELLOW = 0xffb20c, BLUE = 0x0965b9, TEAL = 0x04b4b3, MAGENTA = 0xc31949, ORANGE = 0xff7010, ORANGE_D = 0xbc4412;
const CORE = 0xfff0ee;
const R_RED = 0xa50e11, NAVY = 0x141d3a, SILVER = 0xcdd2d6, STEEL = 0x2b2f34, BOLT = 0x9aa0a6;
const STONE = 0xc5a67b, STONE_D = 0xb09069, GREEN = 0x205939, GREEN_D = 0x133b2a, FLAG = 0xcf1f2a;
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
  recess(a0: number, a1: number, y0: number, y1: number, depth: number, back: number, cheek: number, soffit: number, floor: number | null, kind: Kind = 'wall') {
    this.rect(kind, back, a0, a1, y0, y1, -depth);
    this.side(kind, cheek, a0, y0, y1, -depth, 0, true); this.side(kind, cheek, a1, y0, y1, -depth, 0, false);
    this.flat(kind, soffit, a0, a1, y1, -depth, 0, false);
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

  const pane = (f: Face, a0: number, a1: number, y0: number, y1: number, out: number, share = 0.46) => {
    const k = a0 + f.ox * 0.37 + f.oz * 0.11, on = pick(k, y0, share);
    f.rect(on ? 'lit' : 'glass', on ? ROOMS[Math.floor(Math.abs(Math.sin(k * 7.13 + y0 * 3.7)) * 7.99)] : GLASS, a0, a1, y0, y1, out);
  };
  /** one window: the pane, and on HD its dark frame and mullion */
  const win = (f: Face, a: number, y: number, out = 0, w = 2, h = 1.6) => {
    if (base) {
      // The nearest banks of windows need a dark reveal even at distance on Low.
      if (f === south || (f === east && a < 60)) f.rect('wall', DARK, a - w / 2 - 0.12, a + w / 2 + 0.12, y - 0.09, y + h + 0.15, out + 0.01);
      pane(f, a - w / 2, a + w / 2, y, y + h, out + 0.04);
    }
    else if (hd) {
      const t = 0.09, o = out + 0.07, l = a - w / 2, r = a + w / 2;
      f.rect('trim', DARK, l - t, r + t, y + h, y + h + t, o); f.rect('trim', DARK, l - t, r + t, y - t, y, o);
      f.rect('trim', DARK, l - t, l, y, y + h, o); f.rect('trim', DARK, r, r + t, y, y + h, o);
      f.rect('trim', DARK, a - 0.035, a + 0.035, y, y + h, o);
      // The side wall's windows sit in a surround that stands proud of the render: a head, a sill and two jambs with
      // real returns, so the wall has depth from the car (the grey bays' windows are already 0.8 m back).
      if ((f === east || f === west) && out === 0) {
        const d = 0.16, g = 0.2, L = l - t, R = r + t, B = y - t, T2 = y + h + t;
        f.rect('wall', GREY_D, L - g, R + g, T2, T2 + g, d); f.rect('wall', GREY_D, L - g, R + g, B - g, B, d);
        f.rect('wall', GREY_D, L - g, L, B, T2, d); f.rect('wall', GREY_D, R, R + g, B, T2, d);
        f.flat('wall', GREY, L - g, R + g, T2 + g, 0, d, true); f.flat('wall', DARK, L - g, R + g, B - g, 0, d, false);
        f.side('wall', GREY_D, L - g, B - g, T2 + g, 0, d, false); f.side('wall', GREY, R + g, B - g, T2 + g, 0, d, true);
        f.flat('wall', DARK, L, R, T2, 0.05, d, false); f.side('wall', DARK, L, B, T2, 0.05, d, true); f.side('wall', DARK, R, B, T2, 0.05, d, false);
      }
    }
  };
  const column = (f: Face, a: number, out = 0, from = 1) => {
    for (let i = from; i <= 4; i++) {
      // The paired windows running away from the corner need a readable reveal even on the far bays.
      if (f === east) win(f, a, F[i] + 0.67, out, 2.18, 1.96);
      // (Rampart Street and the back: wide windows at half the count, the front's own 3.6 m pane)
      else if (f === west || f === north) win(f, a, F[i] + 0.8, out, 3.4, 1.85);
      else win(f, a, F[i] + 0.95, out);
    }
  };
  // Broken skyline and palm silhouettes in the shop windows. Keep these in the pane batch,
  // between the reflected sky and the mullions. No reflection pass or extra texture on a phone.
  const palm = (f: Face, a: number, y: number, radius: number) => {
    const ink = 0x15232b;
    f.line('trim', ink, [a - 0.12, 0.5, a, y], 0.095, 0.03, 0);
    for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      const width = side * radius * [0.52, 0.94, 1, 0.68][k], lift = radius * (0.65 - 0.43 * k);
      const u = a + width * 0.57, v = y + lift * 0.62 + 0.22;
      f.quad('trim', ink, f.p(u, v - 0.14 * side, 0.03), f.p(a + width, y + lift - 0.13, 0.03),
        f.p(u, v + 0.14 * side, 0.03), f.p(a, y, 0.03));
    }
  };
  const glazing = (f: Face, l: number, r: number, bottom: number, top: number, lobby = false) => {
    const transom = 3;
    if (base) {
      f.rect('shop', 0x3a6783, l, r, bottom, transom);
      f.rect(lobby ? 'lit' : 'shop', lobby ? WARM : 0x39586d, l, r, transom, top);
      f.rect('trim', 0x233839, l, r, bottom, 1.08, 0.01);
      f.rect('trim', DARK, l, r, transom - 0.065, transom + 0.065, 0.055);
      f.rect('trim', DARK, l, r, top - 0.12, top, 0.055);
    } else if (hd) {
      for (let a = l + 0.4; a < r - 1.5; a += 2.5)
        f.rect('trim', 0x263c43, a, a + 1.35, 1.08, pick(a, r, 0.4) ? 1.44 : 1.23, 0.02);
    }
  };
  /** A shopfront bay. The side wing's distant mullions are close-up trim. */
  const shop = (f: Face, a0: number, a1: number) => {
    const near = f === south || (f === east && a0 < 100);
    if (base) {
      f.rect('wall', PLINTH, a0, a1, 0, 0.4);
      f.rect('wall', WHITE, a0, a1, 4.1, G);
      if (!near) f.rect('shop', f === east ? 0x345266 : GLASS, a0, a1, 0.4, 4.1);
      if (near && a1 - a0 > 5) palm(f, (a0 + a1) / 2, 2.66, 1.42);
    }
    if (near) glazing(f, a0, a1, 0.4, 4.1);
    if (near ? base : hd) {
      const o = 0.07, n = Math.max(1, Math.round((a1 - a0) / 1.8));
      if (!near) {
        f.rect('trim', DARK, a0, a1, 3.98, 4.1, o);
        f.rect('trim', DARK, a0, a1, 2.95, 3.03, o);
      }
      f.rect('trim', DARK, a0, a1, 0.4, 0.5, o);
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; f.rect('trim', DARK, Math.max(a0, a - 0.06), Math.min(a1, a + 0.06), 0.5, 3.98, o); }
    }
  };
  /** an orange panelled pier (or block) standing proud of the shopfronts */
  const pier = (f: Face, a0: number, a1: number, out = 0.25) => {
    if (base) f.box(ORANGE, a0, a1, 0, G, 0, out, { top: false, front: 'flood' });
    if ((f === south || a0 < 9) ? base : hd) {
      for (const y of [1.6, 3.2]) f.rect('trim', ORANGE_D, a0, a1, y - 0.03, y + 0.03, out + 0.02);
      for (let a = a0 + 2.6; a < a1 - 1; a += 2.6) f.rect('trim', ORANGE_D, a - 0.03, a + 0.03, 0, G, out + 0.02);
    }
  };
  /** Recessed balconies. Paint returns around each recess and across the dividing slabs. */
  // (`side`: a stack on one of the long sides. It is passed along its wall, where a recess can't be seen, so its
  // colour comes out to meet the car on two fins that stand 0.6 m proud of the render, coloured on their returns.
  // Its rail posts and door frames are close-up trim, so the faces saved pay for the fins and the extra stacks.)
  const stack = (f: Face, a0: number, a1: number, hex: number, top: number, from = 1, side = false) => {
    if (base && side) for (const a of [a0 - 0.45, a1]) {
      f.rect('wall', WHITE, a, a + 0.45, G, top, 0.56);
      f.side('warm', hex, a, G, top, 0, 0.56, false); f.side('warm', hex, a + 0.45, G, top, 0, 0.56, true);
    }
    for (let i = from; i <= 4; i++) {
      const y0 = F[i], next = i < 4 ? F[i + 1] : deck, y1 = next - 0.42, mid = (a0 + a1) / 2;
      const colour = hex === TEAL && i >= 3 ? BLUE : hex;
      const halfDoor = Math.min(1.6, (a1 - a0) * 0.28);
      if (base) {
        f.recess(a0, a1, y0, y1, 1.8, colour, mul(colour, 0.83), mul(colour, 0.64), SLAB, 'warm');
        f.rect('wall', side && i === 4 ? colour : WHITE, a0, a1, y1, i < 4 ? next : top);   // (a side stack's parapet block in its colour)
        f.rect('line', LINE, a0, a1, y1 - 0.3, y1, -0.03);        // a strip of light under the slab's edge
        pane(f, mid - halfDoor, mid + halfDoor, y0 + 0.05, y0 + 2.22, -1.76, 0.52);
        if (!side) {
          f.rect('trim', DARK, mid - halfDoor - 0.09, mid + halfDoor + 0.09, y0 + 2.22, y0 + 2.36, -1.73);
          f.rect('trim', DARK, mid - 0.05, mid + 0.05, y0 + 0.05, y0 + 2.22, -1.73);
        }
        // Smoky infill leaves a slit above the slab. The top rail and steel posts stand proud.
        f.rect('glass', 0x27323a, a0, a1, y0 + 0.15, y0 + 1.02, -0.10);
        f.rect('wall', DARK, a0, a1, y0 + 1.02, y0 + 1.14, -0.05);
        f.rect('wall', DARK, a0, a1, y0 + 0.05, y0 + 0.15, -0.05);
        f.rect('trim', DARK, a0, a1, y1, y1 + 0.07, 0.01);
        const n = side ? 0 : Math.ceil((a1 - a0) / 1.75);
        for (let k = 1; k < n; k++) {
          const a = a0 + (a1 - a0) * k / n;
          f.rect('trim', DARK, a - 0.055, a + 0.055, y0 + 0.15, y0 + 1.02, -0.05);
        }
      } else if (hd) {
        if (side) {
          f.rect('trim', DARK, mid - halfDoor - 0.09, mid + halfDoor + 0.09, y0 + 2.22, y0 + 2.36, -1.73);
          f.rect('trim', DARK, mid - 0.05, mid + 0.05, y0 + 0.05, y0 + 2.22, -1.73);
          for (let k = 1; k < 4; k++) { const a = a0 + (a1 - a0) * k / 4; f.rect('trim', DARK, a - 0.055, a + 0.055, y0 + 0.15, y0 + 1.02, -0.05); }
        }
        for (const a of [mid - halfDoor, mid + halfDoor]) f.rect('trim', DARK, a - 0.065, a + 0.065, y0, y0 + 2.22, -1.73);
        f.rect('trim', SILVER, a0, a1, y0 + 1.12, y0 + 1.15, -0.045);
      }
    }
  };
  const wall = (f: Face, a0: number, a1: number, y0: number, y1: number, hex = WHITE) => { if (base) f.rect('wall', hex, a0, a1, y0, y1); };

  // ---- the Orangewood front, west to east
  wall(south, 0, 2, G, T.west);
  stack(south, 2, 8.1, RED, T.west); wall(south, 8.1, 8.8, G, T.west);
  stack(south, 8.8, 15, RED, T.west); wall(south, 15, 16, G, T.west);
  // The yellow pair rises directly above the sign, with one bank of windows to the right.
  wall(south, 16, 17, G, T.middle);
  stack(south, 17, 28, YELLOW, T.middle, 3); wall(south, 28, 28.7, 11.2, T.middle, YELLOW);
  stack(south, 28.7, 39.7, YELLOW, T.middle, 3);
  wall(south, 39.7, 50, 11.2, T.middle);
  for (let i = 3; i <= 4; i++) win(south, 44.6, F[i] + 0.67, 0, 3.6, 1.93);
  wall(south, 58, 59.5, G, T.corner); stack(south, 59.5, 68, TEAL, T.corner); wall(south, 68, 70, G, T.corner);
  // the ground floor: shopfronts between orange piers, the orange block, the lobby's glass front, the corner's panel
  pier(south, 0, 1.2); shop(south, 1.2, 8); pier(south, 8, 9); shop(south, 9, 16);
  pier(south, 16, 22, 0.5);
  shop(south, 58, 63); pier(south, 63, 70, 0.3);
  const L0 = SCHEFLLER.lobby.x0 - x0, L1 = SCHEFLLER.lobby.x1 - x0, d0 = SCHEFLLER.doors.x0 - x0, d1 = SCHEFLLER.doors.x1 - x0, dt = SCHEFLLER.doors.top;
  glazing(south, L0, L1, 0.15, 4.5, true);
  if (base) {
    south.rect('wall', PLINTH, L0, L1, 0, 0.15);
    for (const a of [27.1, 33, 41.2, 47.4]) palm(south, a, a === 33 ? 2.7 : 2.93, 1.74);
    south.rect('wall', DARK, L0, L1, 4.5, G);
    // the sliding doors, shut: a dark frame round two leaves
    south.rect('trim', DARK, d0 - 0.14, d1 + 0.14, dt, dt + 0.16, 0.03);
    south.rect('trim', DARK, d0 - 0.14, d0, 0.15, dt, 0.03); south.rect('trim', DARK, d1, d1 + 0.14, 0.15, dt, 0.03);
    const mid = (d0 + d1) / 2;
    south.rect('trim', DARK, L0, L1, 0.15, 0.27, 0.04);
    for (let a = L0; a <= L1 + 0.01; a += 2.8) if (a < d0 - 0.5 || a > d1 + 0.5) south.rect('trim', DARK, Math.max(L0, a - 0.05), Math.min(L1, a + 0.05), 0.27, 4.5, 0.04);
    south.rect('trim', DARK, mid - 0.05, mid + 0.05, 0.15, dt, 0.05);                             // where the two leaves meet
  } else if (hd) {
    const mid = (d0 + d1) / 2;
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
      pane(south, s0 + 1.7, s1 - 1.7, F[i] + 0.35, F[i] + 2.48, -1.16, 0.8);
      south.rect('trim', DARK, s0 + 1.57, s1 - 1.57, F[i] + 2.48, F[i] + 2.63, -1.13);
      south.rect('trim', DARK, s0 + 3.94, s0 + 4.06, F[i] + 0.35, F[i] + 2.48, -1.13);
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
  if (base) {
    south.box(MAGENTA, b0, b1, B.y0, B.y1, 0, B.out, { under: true, front: 'glow' });
    // The capping runs around three sides of the panel. The narrow return below it is in shade.
    south.box(WHITE, b0 - 0.88, b1 + 0.88, B.y1, B.y1 + 0.56, 0, B.out + 0.09, { under: true });
    for (const a of [b0 - 0.88, b1]) south.box(WHITE, a, a + 0.88, B.y0, B.y1, 0, B.out + 0.09, { under: true, top: false });
    south.rect('wall', 0x751232, b0, b1, B.y1 - 0.12, B.y1, B.out + 0.025);
    south.rect('wall', DARK, b0, b1, B.y0, B.y0 + 0.12, B.out + 0.025);
  } else if (hd) {
    const seam = 0x94163b;
    for (let k = 1; k < 12; k++) south.rect('wall', seam, b0 + wide * k / 12 - 0.024, b0 + wide * k / 12 + 0.024, B.y0, B.y1, B.out + 0.01);
    for (const y of [7, 9.2]) south.rect('wall', seam, b0, b1, y - 0.022, y + 0.022, B.out + 0.01);
  }
  // Raised channel letters. Extrude each stroke from the panel, with burgundy metal returns
  // behind the solid red face. Both scenes reuse these in the wall batch, even on Low.
  const casing = new Face({
    tri: (kind, hex, v) => s.tri(kind, hex, v),
    quad(kind, hex, v) {
      s.quad(kind, hex, v);
      const back = z1 + B.out + 0.025;
      for (let i = 0; i < 12; i += 3) {
        const j = (i + 3) % 12;
        s.quad('wall', 0x5b0916, [v[i], v[i+1], v[i+2], v[i], v[i+1], back,
          v[j], v[j+1], back, v[j], v[j+1], v[j+2]]);
      }
    },
  }, x0, z1, 1, 0);
  const tubes = (text: string, y: number, w: number, h: number, gap: number, scale: number) => {
    const x = b0 + (wide - text.length * w - (text.length - 1) * gap) / 2;
    if (base) {
      letters(south, 'wall', 0x47071d, text, x + 0.23 * scale, y - 0.31 * scale, w, h, gap, 0.345 * scale, B.out + 0.02);
      letters(casing, 'glow', 0xcd0016, text, x, y, w, h, gap, 0.315 * scale, B.out + 0.15);
      letters(south, 'neon', 0xff6040, text, x, y, w, h, gap, 0.224 * scale, B.out + 0.17);
    } else if (hd) {
      letters(south, 'neon', 0xffe2be, text, x, y, w, h, gap, 0.115 * scale, B.out + 0.19);
    }
  };
  tubes('SCHEFLLER', B.y0 + 1.05, 1.93, 2.92, 1.16, 1);
  tubes('THE', B.y0 + 4.64, 0.97, 1.22, 0.81, 0.59);

  // ---- the corner sign: a blade in the sign box's magenta, white edges, SCHEFLLER down both faces in the tube's colour
  {
    const K = SCHEFLLER.blade, a0 = K.a - K.thick / 2, a1 = K.a + K.thick / 2, n = 9, L = K.letter;
    // its two faces, each read from the street: the west one by cars heading east, the east one by cars heading west
    const faces = [new Face(s, x0 + a0, z1, 0, 1), new Face(s, x0 + a1, z1 + K.out, 0, -1)];
    const cell = (K.y1 - K.y0 - 0.4) / n, left = (K.out - L.w) / 2, face = mul(MAGENTA, 1.15);   // (a stroke runs `half` past its ends: a clear gap between letters)
    if (base) {
      for (const f of faces) f.rect('board', face, 0, K.out, K.y0, K.y1);
      south.box(WHITE, a0 - 0.07, a1 + 0.07, K.y0 - 0.16, K.y1 + 0.16, K.out, K.out + 0.2, { under: true });   // the outer edge
      south.box(WHITE, a0 - 0.07, a1 + 0.07, K.y1, K.y1 + 0.16, 0, K.out, { top: true, under: false });          // the cap
      south.box(WHITE, a0 - 0.07, a1 + 0.07, K.y0 - 0.16, K.y0, 0, K.out, { top: false, under: true });          // the foot
      // above the parapet its wall-side end shows from behind the building: closed
      new Face(s, x0 + a1 + 0.07, z1, -1, 0).rect('wall', WHITE, 0, K.thick + 0.14, SCHEFLLER.deck, K.y1 + 0.16);   // (from the deck's floor up: its glass rail shows it)
    }
    [...'SCHEFLLER'].forEach((ch, i) => {
      const y = K.y1 - 0.2 - (i + 1) * cell + (cell - L.h) / 2;
      for (const f of faces) {
        if (base) letters(f, 'mark', 0xfff0d2, ch, left, y, L.w, L.h, 0, L.half, 0.12);   // (solid cream, well proud of the face: no shimmer at 200 m)
      }
    });
  }

  // ---- the east wing: the teal corner, then four storeys of windows with grey recessed bays over shopfronts
  wall(east, 0, 2, G, T.corner); stack(east, 2, 7, TEAL, T.corner); wall(east, 7, 8, G, T.corner);
  // Closer shopfront rhythm at the corner, larger storefronts down the rest of the block.
  // (an orange block under each of the wing's balcony stacks, as under the corner's)
  const stacks = SCHEFLLER.wingStacks, hues = [YELLOW, RED, TEAL];
  for (let a = 0; a < 176;) {
    const end = a + (a === 0 ? 1.2 : 1.85), next = Math.min(176, a + (a < 48 ? 9.6 : 16));
    const st = stacks.find((q) => q + 8 > end && q < next);
    if (st === undefined) { pier(east, a, end, 0.32); shop(east, end, next); }
    else if (st <= end + 0.5) { pier(east, a, st + 8, 0.32); if (st + 8 < next) shop(east, st + 8, next); }
    else { pier(east, a, end, 0.32); shop(east, end, st); pier(east, st, st + 8, 0.32); if (st + 8 < next) shop(east, st + 8, next); }
    a = next;
  }
  pier(east, 176, 177); wall(east, 177, D, 0, G);
  for (let k = 1; k <= 21; k++) {
    const a = k * 8, bay = k % 3 === 2, top = a >= 167 ? T.north : T.middle, st = stacks.indexOf(a);
    if (st >= 0) {                                             // a balcony stack in colour under a taller parapet
      wall(east, a, a + 1, G, T.wing); stack(east, a + 1, a + 7, hues[st], T.wing, 1, true); wall(east, a + 7, a + 8, G, T.wing);
    } else if (bay) {                                                 // a grey recessed bay, its windows set back
      wall(east, a, a + 1, G, top); wall(east, a + 7, a + 8, G, top);
      if (base) { east.recess(a + 1, a + 7, G, deck - 0.35, 0.8, GREY, GREY_D, SOFFIT, SLAB); east.rect('wall', WHITE, a + 1, a + 7, deck - 0.35, top); }
      column(east, a + 2.5, -0.8); column(east, a + 5.5, -0.8);
    } else {
      wall(east, a, k === 21 ? D : a + 8, G, top); column(east, a + 2.5);
      if (a + 6.5 < D - 1) column(east, a + 6.5);
    }
  }
  // Crisp coping and shadow lines continue around the corner. Keep the panel joints fine on HD.
  if (base) {
    const coping = (f: Face, l: number, r: number, top: number) => {
      f.rect('trim', DARK, l, r, top - 0.09, top, 0.02);
      f.rect('trim', GREY_D, l, r, top - 0.8, top - 0.74, 0.02);
      if (f !== east || r - l < 9 || l < 1) f.rect('line', LINE, l, r, top - 0.42, top - 0.11, 0.03);   // the parapet's line of light
    };
    coping(south, 0, 16, T.west); coping(south, 16, 50, T.middle); coping(south, 58, W, T.corner);
    coping(east, 0, 8, T.corner); coping(east, 8, 168, T.middle); coping(east, 168, D, T.north);
    for (const a of stacks) coping(east, a, a + 8, T.wing);
    { let a = 8; for (const q of [...stacks, 168]) { east.rect('line', LINE, a, q, T.middle - 0.42, T.middle - 0.11, 0.03); a = q + 8; } }
    for (const a of [2, 15, 39.7, 50, 58, 59.5, 68, W - 0.05])
      south.rect('trim', DARK, a - 0.045, a + 0.045, a === 39.7 ? B.y1 : G, deck, 0.04);
    east.rect('trim', DARK, 0, D, G - 0.12, G, 0.06);
    south.rect('trim', DARK, 58, W, G - 0.12, G, 0.06);
  } else if (hd) {
    for (let i = 2; i <= 4; i++) {
      east.rect('trim', 0xbbb8ae, 8, D, F[i], F[i] + 0.038, 0.025);
      if (i === 4) south.rect('trim', 0xbbb8ae, 39.7, 50, F[i], F[i] + 0.038, 0.025);
    }
    for (let a = 8; a < D; a += 8) east.rect('trim', 0xaaa79e, a, a + 0.055, G, deck, 0.025);
  }
  // ---- Rampart Street: windows over a plain base, the car park's entrance, shopfronts at the Orangewood corner
  // (fix 3: the side a car on South Dupont Drive passes. Two balcony stacks in colour over orange blocks, the roofline
  // stepping up over each, slim orange piers along the plain base; wide windows between them)
  const ds = SCHEFLLER.dupontStacks, dh = [YELLOW, TEAL];
  wall(west, 0, 11, G, T.north); wall(west, 11, ds[0], G, T.middle); wall(west, ds[0] + 8, ds[1], G, T.middle); wall(west, ds[1] + 8, 163, G, T.middle); wall(west, 163, D, G, T.west);
  ds.forEach((a, i) => { wall(west, a, a + 1, G, T.wing); stack(west, a + 1, a + 7, dh[i], T.wing, 1, true); wall(west, a + 7, a + 8, G, T.wing); pier(west, a, a + 8, 0.55); });
  for (let a = 4.5; a < D - 1; a += 8) if (!ds.some((q) => a > q - 2 && a < q + 10)) column(west, a);
  wall(west, 0, ds[0], 0, G); wall(west, ds[0] + 8, 82, 0, G); wall(west, 88.5, ds[1], 0, G); wall(west, ds[1] + 8, 163, 0, G);
  for (const a of [8, 24, 40, 72, 104, 120, 152]) {
    pier(west, a, a + 1.85, 0.55);
    // each pier carries a slim blade to the parapet, white to the street, orange on its returns: what a car passing
    // 5 m from this wall sees of it is what stands out of it
    if (base) { west.rect('wall', WHITE, a + 0.7, a + 1.15, G, T.middle, 0.55); west.side('warm', ORANGE, a + 0.7, G, T.middle, 0, 0.55, false); west.side('warm', ORANGE, a + 1.15, G, T.middle, 0, 0.55, true); }
  }
  if (base) { west.recess(82, 88.5, 0, 3.3, 2.5, 0x15181b, 0x2a2e33, 0x1b1e22, null); west.rect('wall', WHITE, 82, 88.5, 3.3, G); }
  else if (hd) west.rect('trim', ORANGE, 82, 88.5, 3.3, 3.75, 0.03);
  shop(west, 163, 171); pier(west, 171, 172); shop(west, 172, 178); pier(west, 178, D);
  // ---- the back
  wall(north, 0, W, 0, T.north);
  for (let a = 5; a < W - 2; a += 10) column(north, a);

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
  for (const a of stacks) crown(x1 - 6, x1, z1 - a - 8, z1 - a, T.wing);   // the wing's roofline steps up over each stack
  for (const a of SCHEFLLER.dupontStacks) crown(x0, x0 + 6, z0 + a, z0 + a + 8, T.wing);
}

// ---------------------------------------------------------------------------------------------- the big R sign
// Two solid shoes shared by the model and the collision map.
const SHOES = [[-18, -8], [9, 20]], SHOE_DEPTH = 4.4;

/** One continuous routed border, even where the leg meets the stem. The counter has its own closed tube.
 * Coordinates are measured from the steel base. The paired arcs also divide the enamel into curved facets. */
export function rSign(s: Sink, layer: Layer) {
  if (layer === 2) return;
  const { x, z, plinth, depth, height } = R_SIGN, t = R_SIGN.bearing * Math.PI / 180;
  const f = new Face(s, x, z, -Math.cos(t), -Math.sin(t), plinth);
  const d = depth / 2, rise = 0.54, n = 12;
  // Deep lacquer on the large enamel panels. Leave the cap fabric and neon at their own brightness.
  const enamel = 0x7c0509;
  const arc = (rx: number, ry: number) => Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI * i / n;
    return [6 + rx * Math.sin(a), 24.1 - (ry + .6) * Math.cos(a)];
  });
  const outside = [[-17, 0], [-9, 0], [-5.4, 13], [10, 0], [19, 0], ...arc(10.6, 10), [-28, height - plinth], [-9, 28.5]];
  const hole = [[-4, 18], ...arc(4.6, 4.5), [-1.2, 28.5]];
  // Miter each corner once, so adjacent facets share their edge. Limit the miter at the sharp point.
  function rim(poly: number[][], inner: boolean) {
    const len = poly.length;
    const normal = (a: number[], b: number[]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], k = (inner ? -1 : 1) / Math.hypot(dx, dy);
      return [-dy * k, dx * k];
    };
    const inset = poly.map((p, i) => {
      const a = normal(poly[(i + len - 1) % len], p), b = normal(p, poly[(i + 1) % len]);
      const m = Math.max(0.03, 1 + a[0] * b[0] + a[1] * b[1]);
      return [(a[0] + b[0]) / m, (a[1] + b[1]) / m];
    });
    const ring = (offset: number, out: number) => poly.map(([u,v], i) => f.p(u + offset * inset[i][0], v + offset * inset[i][1], out));
    const edge = ring(0, d), face = ring(1.4, d + rise);
    // The navy return widens above the shoes, then tapers into the needle tip.
    const back = poly.map(([u,v]) => u === -28 ? f.p(u+2, v-.7, d-.4) : f.p(u, v * .967, -d - Math.min(2.6, v * .23)));
    const l = ring(.36, d + .33), h = ring(.98, d + .56), lip = ring(.19, d + .14);
    const c = ring(.54, d + .49), w = ring(.78, d + .58);
    for (let i = 0; i < len; i++) {
      const j = (i + 1) % len, a = inner ? j : i, b = inner ? i : j;
      if (!layer) {
        f.quad('wall', NAVY, back[a], back[b], edge[b], edge[a]);
        const k = normal(poly[i],poly[j]);
        f.quad('glow', mul(enamel, .77 + .34 * k[0] - .32 * k[1]), edge[a], edge[b], face[b], face[a]);
        f.quad('neon', 0xff182a, l[a], l[b], h[b], h[a]);
        f.quad('neon', CORE, c[a], c[b], w[b], w[a]);
      } else {
        f.quad('glow', 0x730817, edge[a], edge[b], lip[b], lip[a]);
      }
    }
    return { face, back };
  }
  const outer = rim(outside, false), inner = rim(hole, true);
  if (!layer) {
    for (const front of [true, false]) {
      const O = front ? outer.face : outer.back, I = front ? inner.face : inner.back;
      const panel = (shade: number, ...points: number[][]) => {
        const v = (front ? points : points.reverse()).flat(), kind = front ? 'glow' : 'wall', colour = front ? mul(enamel, shade) : NAVY;
        if (points.length === 3) s.tri(kind, colour, v); else s.quad(kind, colour, v);
      };
      const shoulder = O[n+7], tip = O[n+6];
      panel(1.02, O[0], O[1], O[2], shoulder);
      panel(.89, shoulder, O[2], I[0]);
      panel(.83, shoulder, I[0], I[n+2]);
      panel(.81, O[2], O[3], O[4], O[5]);
      panel(.93, O[2], O[5], I[0]);
      panel(1.12, I[0], O[5], I[1]);
      for (let i = 0; i < n; i++) panel(.93 + .13 * Math.cos(i * .68), O[i+5], O[i+6], I[i+2], I[i+1]);
      panel(.86, I[n+1], O[n+5], I[n+2]);
      panel(.73, shoulder, I[n+2], tip);
      panel(1.04, tip, I[n+2], O[n+5]);
    }
    for (const y of [12.6,15.2,17.8]) {
      const a = -17 + y * .28;
      f.line('wall', NAVY, [a-.55,y,a+6,y+2], .62, d+.72, 0);
      f.line('wall', SILVER, [a-.68,y+.32,a+6,y+2.32], .28, d+.82, 0);
    }
  }
  const front = SHOE_DEPTH / 2;
  for (const [a,b] of SHOES) {
    if (!layer) f.box(STEEL, a,b,-plinth,0,-front,front,{back:true, front:'wash'});
    for (const u of [a+1.2,(a+b)/2,b-1.2]) {
      const y = -1.08;
      if (!layer) {
        f.rect('wall', NAVY,u-.52,u+.52,y-.52,y+.52,front+.024);
        f.rect('wash', BOLT,u-.33,u+.33,y-.33,y+.33,front+.048);
      } else {
        f.back('wall', BOLT,u-.34,u+.34,y-.34,y+.34,-front-.072);
        f.rect('wall', STEEL,u-.2,u+.2,y-.2,y+.2,front+.072);
      }
    }
  }
}

export function rSignPlinths() {
  const t = R_SIGN.bearing * Math.PI / 180, ux = -Math.cos(t), uz = -Math.sin(t);
  return SHOES.map(([a,b]) => ({x:R_SIGN.x + ux*(a+b)/2, z:R_SIGN.z + uz*(a+b)/2,
    w:b-a, d:SHOE_DEPTH + .144, rot:Math.atan2(-uz,ux)}));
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
  if (!base && !hd) return;
  const H = BALLPARK.roof, cornice = H - 14, lower = 16;
  const gc = gateBay + 0.91;
  // The upper stand rakes back into shade. The concourses have a real setback,
  // with open arches below each deck and columns continuous across both levels.
  for (let i = from; i < to; i++) {
    // Spend the extra faces on the street side, where the openings are seen head-on.
    // At the ellipse's tangents the two arches overlap in projection. Spend
    // those faces on the recessed glazing along the eight bays facing the lawn.
    const plaza = i >= gateBay - 1 && i <= gateBay + 6;
    if (base) {
      band('wall', 0x897761, i, i+1, R0-6, 0, H);
      band('wash', STONE_D, i, i+1, R0, lower-2.5, lower);
      band('wash', STONE, i, i+1, R0, cornice-3, cornice);
      band('glow', 0x961728, i, i+1, R0-1, cornice, cornice+4.6, R0-5);
      if (plaza) band('wall', GREEN_D, i, i+1, R0, H-4.7, H-2.3, R0+1.4);
      band('wash', GREEN, i, i+1, R0+1.4, plaza ? H-2.3 : H-4.7, H, R0+2.6);
      // A flagpole and a billowing, forked red pennant.
      if (plaza || i % 4 === 0) {
        const f = i+0.5;
        strip('wall', GREEN_D, f,H, f,H+6.1, R0+1, 0.16);
        band('glow', FLAG, f,f+0.075, R0+1.1, H+3.9,H+6);
        s.tri('glow', RED, [...P(f+0.075,R0+1.1,H+3.9),...P(f+0.17,R0+1.8,H+5.1),...P(f+0.075,R0+1.1,H+6)]);
      }
    } else {
      band('wall', 0x635444, i, i+1, R0-6, lower-2.5, lower-2.5, R0);
      band('wall', 0x564837, i, i+1, R0-6, cornice-3, cornice-3, R0);
      for (let j=1;j<4;j++) band('wall', 0x711623, i,i+1, R0-0.7-j, cornice+j*1.15, cornice+j*1.15+0.24);
      band('wall', 0x132c21, i,i+1, R0+2.8, H-0.46,H);
      band('wash', 0x6b9771, i,i+1, R0+1.9, H-2.5,H-2);
      band('wall', 0x817760, i,i+1, R0+0.2, cornice-3.4,cornice-3);
    }
    // Bronze-framed windows set into the concourse, then a parapet and
    // handrail partway back from the stone arches. Only one row lights up.
    for (const y of [2, lower+3]) {
      if (base === plaza) {
        band(y < lower ? 'wall' : 'lit', y < lower ? 0x334542 : WARM, i,i+1, R0-5.8, y,y+7);
      }
      if (hd) {
        band('wall', 0x453c30, i,i+1, R0-5.58, y+4.3,y+4.9);
        band('wash', 0x9e8865, i,i+1, R0-2.7, y-1.8,y-0.28);
        band('wall', GREEN_D, i,i+1, R0-2.64, y-0.28,y+0.16);
      }
    }
    const cells = plaza ? 2 : 1;
    for (let j=0;j<cells;j++) {
      const a = i+j/cells, b = i+(j+1)/cells;
      const L = a+0.069, R = b-0.069;
      // At either end the narrow mullions merge with the piers at Low.
      if (plaza && base === (i >= gateBay && i < gateBay+6)) {
        band('wall', 0x735f45, a+0.226,a+0.274, R0-5.42, 0,cornice-3);
      }
      if (base) {
        band('wash', STONE, a-0.072,a+0.072, R0+0.22, 0,cornice);
        if (plaza) {
          band('wall', GREEN, a-0.025,a+0.025, R0+0.42, cornice,H-4.7, R0+1.1);
          strip('wall', GREEN_D, a,cornice, b,H-4.5, R0+0.5,0.42);
          strip('wash', GREEN, b,cornice, a,H-4.5, R0+0.64,0.39);
          for (const y of [lower-2.5, cornice-3]) {
            s.tri('wash', STONE_D, [...P(L,R0,y-2.8), ...P(L+0.103,R0,y), ...P(L,R0,y)]);
            s.tri('wash', STONE_D, [...P(R,R0,y-2.8), ...P(R,R0,y), ...P(R-0.103,R0,y)]);
          }
        }
      }
      for (const side of [-1,1]) {
        if (base !== (plaza && side===1)) continue;
        const edge = a + side*0.072;
        const bottom = P(edge,R0+0.22,0), back = P(edge,R0-6,0);
        const upper = P(edge,R0+0.22,cornice), inner = P(edge,R0-6,cornice);
        s.quad('wall', 0x8c7250, side===1 ? [...bottom,...back,...inner,...upper] : [...back,...bottom,...upper,...inner]);
      }
      if (hd) {
        for (const f of [0.27,0.73]) {
          const u = a + f*(b-a);
          band('wall', 0x392f27, u-0.008,u+0.008, R0-5.4, 0,cornice-3);
        }
        if (plaza) for (const y of [lower-2.5,cornice-3]) {
          band('wall', 0x655443, a,b, R0-5.6, y-2.3,y);
          band('wash', 0xc1a67f, a,b, R0-2.66, y-2.4,y-1.48);
        }
        band('wash', STONE_D, a-0.091,a+0.091, R0+0.54, 0,2);
        band('wash', STONE_D, a-0.084,a+0.084, R0+0.48, cornice-1.7,cornice);
        strip('wash', 0x457658, a,cornice, a,H-0.4, R0+1.1,0.39,R0+3.0);
        for (const y of [lower, cornice]) {
          band('wall', 0x826c52, a-0.07,a+0.07, R0+0.48, y-3,y-2.7);
          band('wash', STONE, a+0.07,b-0.07, R0+0.18, y-0.52,y);
        }
      }
    }
    if (base && Math.abs(i-gc)>1.05 && (plaza || i%2===0)) {
      band('glow', FLAG, i-0.058,i+0.058, R0+1, 18,32);
      s.tri('glow', FLAG, [...P(i-0.058,R0+1,15),...P(i,R0+1,18),...P(i-0.058,R0+1,18)]);
      s.tri('glow', FLAG, [...P(i,R0+1,18),...P(i+0.058,R0+1,15),...P(i+0.058,R0+1,18)]);
    }
  }

  // Face the portal and the two caps towards the forecourt. The arch consists
  // of two distinct chords with real openings between their diagonal struts.
  if (gateBay >= from && gateBay < to) {
    // Turn the portal independently of the tangent of this bay, so the
    // arch opens towards the lawn and its cap badges sit either side of it.
    const g = P(gc,R0+10,0), a = (gc+2.07)*2*Math.PI/bays;
    const gate = new Face(s,g[0],g[2],Math.cos(a),-Math.sin(a));
    const arc = (j: number, r: number) => {
      const t = j*Math.PI/14;
      return [-Math.cos(t)*r, 11+Math.sin(t)*r];
    };
    if (base) {
      // Set the lobby glazing behind the truss. Warm bands behind the green
      // lattice separate the openwork from the verticals of the upper stand.
      gate.rect('wall', 0x7c6850,-18,18,0,22,-1.6);
      gate.rect('wall', 0x37483d,-14,14,0,10,-1.35);
      for (const u of [-7,0,7]) gate.rect('wash', STONE_D,u-0.52,u+0.52,0,21,-1.1);
      for (const h of [10,17,21]) gate.rect('wash', STONE_D,-15,15,h,h+1.3,-0.9);
      for (let j=0;j<14;j++) {
        for (const r of [14,20]) gate.line('wash', GREEN_D, [...arc(j,r),...arc(j+1,r)],0.8,0.6);
        gate.line('wash',0x296342, [...arc(j,j%2 ? 20 : 14),...arc(j+1,j%2 ? 14 : 20)],0.53,0.98);
      }
    } else {
      for (let j=0;j<14;j++) {
        gate.line('wash', GREEN, [...arc(j,j%2 ? 14 : 20), ...arc(j+1,j%2 ? 20 : 14)],0.36,0.8);
        gate.line('wash', 0x5c8d57,[...arc(j,14),...arc(j,20)],0.23,1.05);
        for (const r of [14.45,20.45]) gate.line('wash', 0x52815b,[...arc(j,r),...arc(j+1,r)],0.24,1.18);
      }
      for (let j=-16;j<=16;j++) gate.rect('wall',0x0c231b,j-0.18,j+0.18,0,8.3,0.58);
    }
    for (const side of [-1,1]) {
      if (base) {
        const c = side*15.6;
        gate.box(STONE,c-4,c+4,0,12,-6,6);
        gate.rect('wall', GREEN_D,c-4,c+4,11,13,6.3);
        const dome = (t: number,r: number,y: number) => gate.p(c+r*Math.cos(t),y,3.7+r*Math.sin(t));
        for (let k=0;k<10;k++) {
          const p=k*Math.PI/5, q=p+Math.PI/5;
          const red = mul(0xb51a1e, k<5 ? 0.89+0.06*k : 0.75);
          s.quad('glow',red,[...dome(q,6.3,11.4),...dome(p,6.3,11.4),...dome(p,5.65,18.2),...dome(q,5.65,18.2)]);
          s.tri('glow',red,[...dome(q,5.65,18.2),...dome(p,5.65,18.2),...gate.p(c,20.9,3.7)]);
        }
        // Arched, overhanging visor with an oxblood underside.
        const bill = (k: number,d: number,h: number) => gate.p(c+7.5*k,12.2-1.95*k*k+h,d-4*k*k);
        for (let k=-2;k<2;k++) {
          const l=k/2, r=l+0.5;
          gate.quad('wall',0x571523,bill(l,8,0),bill(r,8,0),bill(r,15,0),bill(l,15,0));
          gate.quad('glow',R_RED,bill(l,15,0),bill(r,15,0),bill(r,15,0.85),bill(l,15,0.85));
        }
        letters(gate,'neon',0xfff6e9,'R',c-1.55,13.9,3.1,4.35,0,0.41,10.23);
      }
    }
  }
  freewayMark(s, layer, from, to);
  // The plaza's planters and palms are staggered to keep the cap badges clear.
  for (const b of [-6,-4.36,-3.1,-2.84,-1.74,-1.49,-0.14,0.14,1.2,1.93]) {
    if (b < from || b >= to) continue;
    const m = P(b,R0+9,0), t = b*Math.PI/16;
    const palm = new Face(s,m[0],m[2],Math.cos(t),-Math.sin(t));
    const h = 9.4+Math.sin(b*12);
    if (base) {
      palm.rect('wall', TRUNK,-0.28,0.28,0,h);
      palm.rect('wash', 0xb17146,-1.29,1.29,0,2.1,0.36);
      for (let k=0;k<5;k++) {
        const a = k*2*Math.PI/5+b;
        s.tri('wall', k%2 ? FROND : 0x709337, [...palm.p(-0.86,h+1),...palm.p(0.86,h+1),...palm.p(4*Math.cos(a),h-2.5,3*Math.sin(a))]);
      }
    } else {
      palm.box(0xad6c42,-1.3,1.3,0,2.1,-1.1,1.1,{back:true});
      for (let k=0;k<7;k++) {
        const a = k*2*Math.PI/7+b, u = Math.cos(a), v = Math.sin(a);
        const leaf = (d:number,y:number,q:number) => palm.p(d*u-q*v,h+y,d*v+q*u);
        s.tri('wash', 0x668529,[...leaf(0,0.8,0),...leaf(1.7,1.6,-0.83),...leaf(1.7,1.6,0.83)]);
        s.tri('wash', 0x466121,[...leaf(1.7,1.6,0.83),...leaf(1.7,1.6,-0.83),...leaf(3.8,-1.8,0)]);
      }
    }
  }

  // Four lattice towers, each with one energised panel and a grid of lamp cells.
  for (const b of [-6.55,0.85,9.45,-15.15]) {
    const m = P(b,R0-30,0), t = (b+(b<0 ? 1.6 : -1.6))*2*Math.PI/bays;
    const tower = new Face(s, m[0], m[2], Math.cos(t), -Math.sin(t));
    const top = BALLPARK.towers, bot = top-7;
    if (base) {
      tower.rect('lit',0xfff6d9,-7.4,7.4,bot,top);
      tower.rect('neon',0xfffce4,-7.4,7.4,bot,top,0.38);
      for (const side of [-1,1]) tower.line('wall',GREEN_D,[side*5.1,H-7,side*3.7,bot],0.44,0);
      for (let j=0;j<4;j++) {
        const u = j%2 ? 1 : -1;
        tower.line('wall',GREEN, [u*4.4,bot-(j+1)*7,-u*4.4,bot-j*7],0.42,0.22);
      }
    }
    if (base === (b===-6.55 || b===0.85)) {
        for (let k=-4;k<=4;k++) tower.rect('wall',STEEL,k*1.85-0.34,k*1.85+0.34,bot,top,1.12);
        for (let k=0;k<=3;k++) tower.rect('wall',STEEL,-7.6,7.6,bot+k*7/3-0.32,bot+k*7/3+0.32,1.13);
    }
    if (hd) {
      for (let j=0;j<4;j++) {
        const u = j%2 ? 1 : -1;
        tower.line('wall',GREEN, [-u*4.4,bot-(j+1)*7,u*4.4,bot-j*7],0.4,0.2);
        tower.rect('wall',GREEN_D,-4.5,4.5,bot-j*7-0.5,bot-j*7,0.45);
      }
      tower.back('wall',STEEL,-7.5,7.5,bot,top,-0.5);
    }
  }
}

/**
 * The bowl's mark for the freeway (owner-refs/briefs/schefller-from-the-car-2026-12-22.md, fix 4). The big R on the
 * plaza faces the lawn, so the CA-57 sees it edge on. The ballpark carries its own on the side the freeway passes: a
 * navy board in a green steel frame against the upper stand, our R on it in the sign's red with a cream tube, lit
 * after dark. It hangs on bays the lawn, the corner and the building's front can't see (they are past the bowl's
 * edge from there, under the roof's overhang), so the owner's three views are as they were.
 */
export const FREEWAY_MARK = { bay: 5.8, width: 30, y0: 15, y1: 47, out: 2.3 };
function freewayMark(s: Sink, layer: Layer, from: number, to: number) {
  const M = FREEWAY_MARK;
  if (layer !== 0 || M.bay < from || M.bay >= to) return;
  const { x, z, rx, rz, bays, wall } = BALLPARK, t = M.bay * 2 * Math.PI / bays;
  const f = new Face(s, x + (rx + wall + M.out) * Math.sin(t), z + (rz + wall + M.out) * Math.cos(t), Math.cos(t), -Math.sin(t));
  const h = M.width / 2;
  f.rect('wall', GREEN_D, -h - 0.9, h + 0.9, M.y0 - 0.9, M.y1 + 0.9, 0);
  f.rect('wash', NAVY, -h, h, M.y0, M.y1, 0.12);
  f.side('wall', GREEN_D, -h - 0.9, M.y0 - 0.9, M.y1 + 0.9, -3, 0, false); f.side('wall', GREEN_D, h + 0.9, M.y0 - 0.9, M.y1 + 0.9, -3, 0, true);
  letters(f, 'glow', 0xe0161c, 'R', -8.2, M.y0 + 3.4, 16.4, M.y1 - M.y0 - 6.8, 0, 2.25, 0.3);
  letters(f, 'neon', CORE, 'R', -8.2, M.y0 + 3.4, 16.4, M.y1 - M.y0 - 6.8, 0, 0.34, 0.45);
}
