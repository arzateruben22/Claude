// Hair: a volume per style (a shell over the scalp, thicker on top; a hanging curtain for long hair and bobs that
// falls from the head's widest point and lies on the shoulders and back; a bun, a ponytail, curls), clipped at the
// hairline and kept off the face. It is meshed as a "cap" with a strand shader (streaks along a flow field and
// Kajiya-Kay highlights along it), and strand cards are grown over its outer surface along the same flow, so the
// silhouette and the highlights break up like hair. Frame: body rest pose; style shapes are in the head's frame.
import * as THREE from 'three';
import { Field, Sdf, smin } from './field';
import { Rig, B } from './body';
import { HeadFrame } from './head';
import { HairStyle, Look, Quality } from './params';
import { V3, clamp, smooth, norm, cross, dot, rng, lerp } from './math';
import { scalpCover, faceMasks, hairlineDepth } from './masks';
import { NOISE } from './skin';
import { hairLights } from './cards';
import { Wavy, WAVY, wavyThick, wavyFlow, wavyLine } from './hairWavy';

export interface HairSpec {
  top: number; side: number; back: number;   // shell thickness (m)
  hang: number | null;                        // head-local y the hanging hair ends at
  bun: boolean; tail: boolean; curl: number;  // curl 0..1
  part: number;                               // x of the parting (head-local)
  cards: number; cardW: number; tex: 'straight' | 'wavy' | 'curl' | 'lock';
  framing: boolean;                           // loose strands framing the face
  // (cast styles, 2026-11-11; unset on every older style, which build exactly as before)
  tie?: V3; tailEnd?: V3; tailR?: [number, number];   // a tail's tie and end (head-local) and its radius there
  cut?: number;                               // clipped sides: head-local y below which the volume is cut away
  sweep?: boolean;                            // the top swept over sideways from the parting (a side part)
  cardLen?: number;                           // how far strand cards grow (m), when the style needs longer ones
  // (pack styles, 2026-11-12; unset on every other style)
  taper?: number;                             // the volume grows from nothing at the hairline to full over this far above it (m): no ledge, no gap under the edge
  fringe?: number;                            // the hairline lowered this far (m) at the front and over the ear tops, the volume hanging over it: curls on the forehead
  vol?: number;                               // a hanging curtain's swell toward its ends (0.06 when unset)
  wave?: number;                              // a hanging curtain's waves: their depth as a share of its radius
  faceW?: number;                             // the face opening's half width at the jaw (m; it is 0.074 at the eyes and, unset, all the way down)
  front?: number;                             // the curtain is cut away in front of this head-local z (beside the face it otherwise comes forward past the nose)
  meshK?: number;                             // the cap's meshing step as a multiple of the usual one (a long curtain is a large, smooth surface)
  // (graphics pass, 2026-11-15; unset on every other style, which builds exactly as before)
  flowing?: boolean;                          // hanging hair as a horseshoe round the back and sides of the head with its own rounded front ends beside the face (real surfaces, not a clipped curtain), the hairline lowered in an inverted V from the parting
  partV?: number;                             // flowing: how far the hair comes down over the forehead's corners and the temples away from the parting (m)
  ends?: number;                              // flowing: the ends' unevenness (m): locks of different lengths, no straight hem
  clumpF?: number; clumpA?: number;           // curls: the clumps' frequency (1/m) and depth (m), instead of the fine 14 mm lumps
  cardStep?: number;                          // the strand cards' segment length (m; 0.011 when unset): long hair needs fewer, longer segments
  cutLen?: number;                            // clipped sides: how far above `cut` the volume reaches its full thickness (0.044 when unset)
  quiff?: number;                             // extra height at the front of the top, swept up and over away from the parting (m)
  under?: number;                             // (a cap worn over the hair) the volume only below this head-local y at the sides and back: the crown is under the cap
  // (fifth pass, 2026-11-16; unset on every other style, which builds exactly as before)
  ring?: number; ringA?: number;              // ringlet clumps: rounded curl-sized domes this far across (m) and this deep (m), each wound with its own strands (the cap shader's ring mode), instead of the noise's crags
  ringlets?: number;                          // ringlets: this many wound ribbons (springs of strands) standing off the mass and hanging over the hairline, which feathers it
  tailMid?: V3;                               // a tail that arcs: from the tie through this point (head-local) to its end, two blended lengths instead of one straight one
  crown?: number;                             // pulled-back hair lifted off the crown by this much (m): volume over the top of the head, not a painted-on cap
  wisp?: number;                              // loose strands at the temples, this wide (m): thin feathered locks falling past the cheekbones (with `framing`)
  line?: number;                              // (repair 2026-11-16) pulled-back hair: the hairline arched, this far lower at the forehead's corners (m) and a little uneven, instead of a level line across the forehead
  // (cast r2, 2026-11-22; unset on every other style, which builds exactly as before)
  layers?: number;                            // flowing hair: this many wide locks (strand cards a few centimetres wide) laid in layers over the fall's outer face, standing off it more toward their ends and hanging past its ends, so the outline breaks into locks
  layerW?: number;                            // the layered locks' width (m)
  layerOver?: number;                         // how far the layered locks hang past the fall's ends at most (m)
  soft?: boolean;                             // a feathered edge: the cap's hairline and ends cut on fine strands with alpha-to-coverage, and their shaded underside lifted (no hard rim)
  // (hero test, 2026-11-16; unset on every other style, which builds exactly as before)
  wavy?: Wavy;                                // the swept-back wavy side part: its strand field, volume, shader and cards are hairWavy.ts'
  // (f6, 2026-11-30; unset on every other style, which builds exactly as before)
  coils?: number;                             // ringlet clumps: this many coiled locks, each a ribbon of strands wound as a spring 13 to 18 mm across for two to four turns, lying over the mass in every direction and hanging over the hairline (the forehead, the temples, the nape); the cap under them is a dark under-mass
  coilMass?: number;                          // with coils: the cap's tone under them (a share of its own; 0.6 when unset)
  temple?: number;                            // the hairline lowered this far (m) over the temples and in front of the ears, the volume coming down with it: hair over the temples to the level of the eyes, a short sideburn
  tailCards?: number;                         // a tail as strand-card volume: this many long cards (locks of strands) from the tie, spread through the tail's whole cross-section (an outer layer and layers inside it), fanning out of the tie and falling to uneven ends; the tail's own volume (tailR) is the core under them
  tailTop?: V3; tailLow?: V3;                 // the card tail's line: from the tie through tailTop (a high tail's rise over the tie), tailMid and tailEnd to tailLow (head-local), where the longest locks end
  tailFull?: number;                          // the card tail's radius at its fullest (m)
  tailMess?: number;                          // 0..1: waves down the card tail and loose locks standing off it (a messy tail)
  sleek?: number;                             // pulled-back feathered hair: its combed sections' and loose lumps' depth as a share of the usual (1 when unset)
  wisps?: number;                             // face-framing wisps: this many each side, each a few fine crossed cards of loose strands from the temple's hairline down in front of the ear
  wispLen?: number;                           // the wisps' length (m; 0.1 when unset)
  loose?: number;                             // pulled-back hair: this many loose locks lying over the head on their way back to the tie, standing a few millimetres off it and waving (messy hair: the head's outline is locks, not a shell)
}

/** (graphics pass) a fitted cap's band, head-local y by head-local z: low on the forehead, lower still at the back of the
 *  head, above the ears at the sides (acc.ts builds the cap on it; hair worn under a cap grows out below it) */
export const capBandY = (lz: number) => lerp(0.047, 0.004, clamp((0.03 - lz) / 0.2));

export function hairSpec(style: HairStyle, male: boolean): HairSpec | null {
  const S = (o: Partial<HairSpec>): HairSpec => ({ top: 0.012, side: 0.006, back: 0.006, hang: null, bun: false, tail: false, curl: 0, part: 0.018, cards: 160, cardW: 0.012, tex: 'straight', framing: false, ...o });
  switch (style) {
    case 'bald': case 'buzz': return null;
    case 'short': return S({ top: male ? 0.013 : 0.016, side: 0.006, back: 0.005, cards: 190, part: 0.02 });
    case 'receding': return S({ top: 0.007, side: 0.005, back: 0.004, cards: 130 });
    case 'long': return S({ top: 0.009, side: 0.008, back: 0.01, hang: -0.33, cards: 460, cardW: 0.016, tex: 'wavy', part: 0.012 });
    case 'bob': return S({ top: 0.01, side: 0.01, back: 0.012, hang: -0.125, cards: 340, cardW: 0.015, part: 0.016 });
    case 'updo': return S({ top: 0.016, side: 0.008, back: 0.009, bun: true, cards: 340, cardW: 0.012, tex: 'wavy', framing: true, part: 0.0 });
    case 'ponytail': return S({ top: 0.007, side: 0.005, back: 0.006, tail: true, cards: 240, cardW: 0.012, part: 0.0 });
    case 'curly': return S({ top: male ? 0.024 : 0.028, side: male ? 0.014 : 0.022, back: male ? 0.016 : 0.024, hang: male ? null : -0.15, curl: 1, cards: male ? 300 : 440, cardW: 0.014, tex: 'curl' });
    // ---- the cast's styles (src/onfoot/cast.ts)
    case 'highPonytail': return S({ top: 0.009, side: 0.007, back: 0.008, tail: true, tie: [0, 0.112, -0.102], tailTop: [0, 0.152, -0.165], tailMid: [0, 0.07, -0.252], tailEnd: [0, -0.17, -0.258], tailLow: [0, -0.4, -0.215], tailR: [0.03, 0.01], tailCards: 140, tailFull: 0.05, tailMess: 0.3, sleek: 0.45, wisps: 1, wispLen: 0.15, cards: 0, cardW: 0.006, tex: 'lock', part: 0.0, framing: false, wisp: 0.011, crown: 0.007, taper: 0.042, line: 0.012, soft: true, cardLen: 0.16, cardStep: 0.016 });   // (f6 2026-11-30: the tail is strand-card volume (120 locks from the tie, rising over it, fanning out full and falling to the middle of the back with uneven ends) over a slimmer core; the hair on the head lies sleek to the skull (it stood 3 cm off it in lumps, a quiff and a helmet); one fine wisp each side. Was top 0.012, side 0.008, back 0.009, tie [0, 0.108, -0.108], tailMid [0, 0.07, -0.2], tailEnd [0, -0.2, -0.215], tailR [0.036, 0.011], cards 70, crown 0.02)   // (repair 2026-11-16: the volume rises gradually from the hairline, no ledge; an arched, uneven hairline; a tail that tapers to a point; face-framing locks, not hairline scratches. Before:   // (fifth pass 2026-11-16: a high, full tail that rises off the crown and arcs down, the crown lifted, loose strands at the temples, a feathered hairline; it read as a slick helmet with a thin tail. Before that:   // (framing off: the face-framing cards hung as dark slabs beside the cheeks in the renders of 2026-11-12)
    case 'lowPonytail': return S({ top: 0.012, side: 0.0095, back: 0.012, tail: true, tie: [0, -0.045, -0.162], tailMid: [0, -0.105, -0.207], tailEnd: [0, -0.235, -0.188], tailLow: [0, -0.31, -0.18], tailR: [0.024, 0.01], tailCards: 100, tailFull: 0.037, tailMess: 1, sleek: 1, wisps: 2, wispLen: 0.11, cards: 0, cardW: 0.006, tex: 'lock', part: 0.012, framing: false, wisp: 0.012, crown: 0.007, taper: 0.042, line: 0.014, wave: 0.16, soft: true, cardLen: 0.12, cardStep: 0.016 });   // (f6 2026-11-30: the tail is strand-card volume (100 wavy locks, some standing off it: messy) over a slimmer core; less of a lifted front; two fine wisps each side framing the face. Was top 0.018, side 0.014, back 0.014, tailEnd [0, -0.235, -0.18], tailR [0.032, 0.012], cards 70, crown 0.015)   // (repair 2026-11-16: as the high tail: no ledge, an arched hairline, a wavy tail that tapers, face-framing locks. Before:   // (fifth pass 2026-11-16: a messy low tail: loose volume over the head, a full wavy tail, wisps framing the face, a feathered hairline; it read as a helmet. Before that:   // (framing off, 2026-11-15: the loose strands hung as detached slabs across the cheeks)
    case 'fade': return S({ top: 0.022, side: 0.004, back: 0.004, curl: 0.35, cut: 0.03, cards: 200, cardW: 0.012, tex: 'curl', part: 0, cardLen: 0.03 });
    case 'sidePart': return S({ top: 0.024, side: 0.005, back: 0.005, cut: 0.012, cutLen: 0.062, quiff: 0.016, sweep: true, part: -0.034, cards: 300, cardW: 0.013, cardLen: 0.09 });   // (2026-11-15: the sides thin gradually into the clipped scalp from the temple up, no overhanging edge, and the front stands up and over in a quiff; was a slab cut level at 3.2 cm)
    case 'waves': return S({ top: 0.012, side: 0.012, back: 0.014, hang: -0.2, curl: 0.22, cards: 480, cardW: 0.016, tex: 'wavy', part: 0.032 });
    // ---- the pack's styles (cast.ts CAST_PACK, 2026-11-12)
    // medium curls: a deep, lumpy mass on top and round the sides and back, the curl cards standing off it
    case 'curlsMedium': return S({ top: 0.034, side: 0.019, back: 0.024, curl: 1.35, cards: 0, cardW: 0.02, tex: 'lock', part: 0, cardLen: 0.045, taper: 0.03, fringe: 0.016, temple: 0.014, ring: 0.027, ringA: 0.008, coils: 270, soft: true, meshK: 1.25 });   // (f6 2026-11-30: ringlet clumps as coiled locks (HairSpec.coils) over a calmer, darker under-mass, hanging over a soft hairline; the 250 short wound ribbons read as scattered leaves over a sponge. Was top 0.03, side 0.016, back 0.022, taper 0.02, fringe 0.018, ringA 0.012, ringlets 250, meshK 1.15)   // (fifth pass 2026-11-16: ringlet clumps, each a rounded dome wound with its own glossy strands, lighter on its outer turns, and wound ribbons standing off the mass and hanging over a feathered hairline; was noise crags, the judges' "sponge", with a notched hard hairline. Before that:   // (2026-11-15: curl-sized clumps 2.5 cm across with real depth, a fuller edge that hangs over the forehead; was fine 14 mm lumps, a thin ragged edge)
    // long, loosely waved hair from a centre parting, down the back to under the shoulder blades
    case 'longWaves': return S({ top: 0.017, side: 0.02, back: 0.024, hang: -0.43, layers: 150, layerW: 0.028, layerOver: 0.1, cards: 0, cardW: 0.0055, meshK: 1.55, tex: 'lock', soft: true, part: 0.0, vol: 0.2, wave: 0.05, taper: 0.016, flowing: true, partV: 0.042, ends: 0.03, cardLen: 0.34, cardStep: 0.024 });   // (2026-11-15: flowing; was a cap with a clipped curtain)
    // (the six, 2026-11-15) Leila's shoulder-length waves from a side parting, as flowing hair with volume at the ends
    case 'wavesFlow': return S({ top: 0.016, side: 0.018, back: 0.02, hang: -0.185, layers: 60, layerW: 0.022, layerOver: 0.035, cards: 0, cardW: 0.005, meshK: 1.3, tex: 'lock', soft: true, part: 0.03, vol: 0.3, wave: 0.07, taper: 0.016, flowing: true, partV: 0.04, ends: 0.022, cardLen: 0.2, cardStep: 0.02, curl: 0.12 });
    // (01, 2026-11-15) thick curls under a cap: the curls show below the cap's band at the sides and the back
    // (hero test, 2026-11-16) the swept-back wavy side part: layered hair on one strand field (hairWavy.ts)
    case 'sweptWavy': return S({ top: WAVY.top, side: WAVY.side, back: WAVY.back, cards: 0, cardW: 0.012, tex: 'lock', part: 0.034, soft: true, wavy: WAVY });
    case 'curlsUnderCap': return S({ top: 0.012, side: 0.02, back: 0.024, curl: 1.2, cards: 300, cardW: 0.024, tex: 'curl', part: 0, cardLen: 0.045, taper: 0.012, fringe: 0.012, clumpF: 46, clumpA: 0.011, under: 0.05 });
  }
}

/** where the hair goes (head-local): a tangent direction field the strands follow */
// a loose bun high on the back of the crown: it shows over the head's outline from the front (at 0.078/-0.16 it hid)
const BUN_C: V3 = [0, 0.094, -0.142];
function flowAt(sp: HairSpec, l: V3): V3 {
  if (sp.wavy) return wavyFlow(sp.wavy, l);   // (the swept-back wavy side part: along its own strand field)
  const [x, y, z] = l;
  if (sp.tie && sp.tailEnd) {
    // (cast tails) on the tail itself: down along it, from the tie to the end; elsewhere pulled back to the tie
    if (sp.tailMid) {
      // (an arcing tail) on the tail: along whichever of its two lengths the point is nearer; elsewhere pulled back to the tie
      let best: V3 | null = null, bd = 0.05;
      for (const [p, q] of [[sp.tie, sp.tailMid], [sp.tailMid, sp.tailEnd]] as [V3, V3][]) {
        const pq: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t = clamp(dot([x - p[0], y - p[1], z - p[2]], pq) / dot(pq, pq));
        const dd = Math.hypot(x - p[0] - pq[0] * t, y - p[1] - pq[1] * t, z - p[2] - pq[2] * t);
        if (dd < bd && (t > 0.02 || p !== sp.tie)) { bd = dd; best = norm(pq); }
      }
      if (best) return best;
      return norm([sp.tie[0] - x, sp.tie[1] - y, sp.tie[2] - z]);
    }
    const a = sp.tie, b = sp.tailEnd, ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = dot([x - a[0], y - a[1], z - a[2]], ab) / dot(ab, ab);
    const q: V3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    if (t > 0.02 && Math.hypot(x - q[0], y - q[1], z - q[2]) < 0.045) return norm(ab);
    return norm([a[0] - x, a[1] - y, a[2] - z]);
  }
  if (sp.bun || sp.tail) {
    // pulled back and up to the bun / the tie
    const c: V3 = sp.bun ? BUN_C : [0, 0.02, -0.165];
    const d = norm([c[0] - x, c[1] - y, c[2] - z]);
    return d;
  }
  if (sp.flowing) {
    // (graphics pass) away from the parting over the dome, then down; loose waves swing the strands sideways as they fall
    // (a feathered style: the fall turns over gradually across the parting, 3 cm, so the two sides shade as one head of hair, not as a dark half and a light half)
    const sgp = sp.soft ? clamp((x - sp.part) / (sp.layers ? 0.004 : 0.015), -1, 1) : x >= sp.part ? 1 : -1, top = smooth(0.02, 0.085, y) * smooth(-0.13, -0.07, z);
    const rr = Math.hypot(x, z + 0.045) || 1, tx = (z + 0.045) / rr, tz = -x / rr;
    const w = sp.wave ? 0.5 * Math.sin(y * 42 + 5 * Math.atan2(x, z + 0.045) + 2.2 * Math.sin(x * 31 + z * 17)) * smooth(0.02, -0.07, y) : 0;
    return norm([sgp * 0.95 * top + 0.1 * Math.sign(x) + w * tx, -1 + 0.7 * top, -0.12 - 0.2 * top + w * tz]);
  }
  const ax = Math.abs(x - sp.part), sg = x >= sp.part ? 1 : -1;
  // the parting runs from the front hairline to the crown only (and curls hide it): behind the crown hair falls
  const onTop = smooth(0.03, 0.075, y) * smooth(-0.11, -0.05, z) * (1 - sp.curl);
  if (sp.hang !== null) {
    // away from the parting on top, then straight down
    const away: V3 = [sg * 1, -0.35, -0.25 * smooth(0.0, 0.04, -z)];
    const down: V3 = [0.12 * Math.sign(x), -1, -0.15];
    const t = onTop * smooth(0.06, 0.0, ax - 0.02);
    return norm([lerp(down[0], away[0], t), lerp(down[1], away[1], t), lerp(down[2], away[2], t)]);
  }
  if (sp.sweep) {
    // a side part: on top, up and over away from the parting (and a little back); the clipped sides comb down
    const top = smooth(0.0, 0.05, y);
    const over: V3 = [(sp.quiff ? clamp((x - sp.part) / 0.02, -1, 1) : sg) * 0.9, 0.15 - 0.6 * smooth(0.05, 0.09, ax), -0.45];   // (fifth pass, the quiffed side part: the sweep turns over gradually across the parting, so the top shades as one mass and not as two blocks)
    const down: V3 = [0.25 * Math.sign(x), -0.9, -0.35];
    return norm([lerp(down[0], over[0], top), lerp(down[1], over[1], top), lerp(down[2], over[2], top)]);
  }
  // short styles: front to back on top, down and back at the sides
  const side = smooth(0.035, 0.07, Math.abs(x));
  // (pack) a fringe: over the front of the head the hair falls forward and down instead of back
  if (sp.fringe) { const fr = smooth(-0.07, -0.02, z); return norm([0.35 * Math.sign(x) * (side + 0.3 * fr), -0.25 - side * 0.9 - 0.45 * fr - smooth(-0.03, -0.09, z) * 0.6 * (1 - fr), lerp(-(1 - side * 0.55), 0.85, fr)]); }
  return norm([0.3 * Math.sign(x) * side, -0.2 - side * 0.9 - smooth(-0.03, -0.09, z) * 0.6, -(1 - side * 0.55)]);
}

/** irregular round clumps (curls): a billowy value noise, 0..1 */
function vn3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const h = (a: number, b: number, c: number) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
function clumps(x: number, y: number, z: number) {
  const a = 1 - Math.abs(vn3(x, y, z) * 2 - 1), b = 1 - Math.abs(vn3(x * 2.1 + 5, y * 2.1 + 1, z * 2.1 + 3) * 2 - 1);
  return 0.7 * a * a + 0.3 * b;
}

/** (fifth pass) ringlet clumps: jittered cells round the skull's centre, by direction only, so a clump is one piece from the
 *  scalp out. Fills out[0..5] = the nearest centre (cell space), the distances to the nearest and second-nearest, a random
 *  number per clump */
const RING_C: V3 = [0, 0.02, -0.05];
const rh = (a: number, b: number, c: number, s: number) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + s * 19.19) * 43758.5453; return n - Math.floor(n); };
function ringCell(px: number, py: number, pz: number, out: Float64Array) {
  const xi = Math.floor(px), yi = Math.floor(py), zi = Math.floor(pz);
  let f1 = 9, f2 = 9;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const a = xi + dx, b = yi + dy, c = zi + dz;
    const jx = a + 0.5 + 0.72 * (rh(a, b, c, 0) - 0.5), jy = b + 0.5 + 0.72 * (rh(a, b, c, 1) - 0.5), jz = c + 0.5 + 0.72 * (rh(a, b, c, 2) - 0.5);
    const d = Math.hypot(px - jx, py - jy, pz - jz);
    if (d < f1) { f2 = f1; f1 = d; out[0] = jx; out[1] = jy; out[2] = jz; out[5] = rh(a, b, c, 3); } else if (d < f2) f2 = d;
  }
  out[3] = f1; out[4] = f2;
}
const RC = new Float64Array(6);
/** a ringlet clump's height at a head-local point, 0 in the creases between clumps .. 1 on a clump's crown */
function ringH(sp: HairSpec, l: V3) {
  const x = l[0] - RING_C[0], y = l[1] - RING_C[1], z = l[2] - RING_C[2], r = Math.hypot(x, y, z) || 1, K = 0.1 / sp.ring! / r;
  ringCell(x * K, y * K, z * K, RC);
  const groove = smooth(0.0, 0.42, RC[4] - RC[3]), dome = 1 - clamp(RC[3] / 0.78) ** 2;
  return groove * (0.4 + 0.6 * dome) * (0.72 + 0.28 * RC[5]);
}

/** the hair volume as a field (body coordinates) */
export class HairSdf implements Sdf {
  n: number; maxK: number;
  private bufH: Int32Array; private bufC: Int32Array;
  constructor(public hf: HeadFrame, public sp: HairSpec, public H: Field, public C: Field, public hang: ((x: number, y: number, z: number) => number) | null, public style: HairStyle) {
    this.n = H.n + C.n + 1; this.maxK = Math.max(H.maxK, C.maxK, 0.02);
    this.bufH = new Int32Array(H.n); this.bufC = new Int32Array(C.n);
  }
  /** (pack) the point the scalp is tested at: with a fringe, a little higher than the point itself at the front and
   *  over the ear tops, which lowers the hairline there (unevenly: locks); without one, the point */
  fr(l: V3): V3 {
    if (this.sp.wavy) return wavyLine(l);   // (the swept-back wavy side part: a little lower at the front, slightly uneven)
    const f = this.sp.fringe;
    // (flowing) the hairline lowered away from the parting, over the forehead's corners and the temples: an inverted V
    // (the first part by the distance from the parting; the temples' extra by the distance from the head's middle, so a side
    // parting's long side stops at the brow and never hangs in front of the eye)
    if (this.sp.partV) { const ax = Math.abs(l[0] - this.sp.part); return [l[0], l[1] + (Math.min(this.sp.partV * smooth(0.004, 0.05, ax), 0.03 + 0.3 * Math.abs(l[0])) + 0.022 * (this.sp.soft ? smooth(0.03, 0.07, Math.abs(l[0])) : smooth(0.048, 0.066, Math.abs(l[0])))) * smooth(-0.1, -0.03, l[2]), l[2]]; }
    // (repair 2026-11-16, pulled-back hair) an arched hairline: lower at the forehead's corners, a little uneven
    if (this.sp.line) { const ax = Math.abs(l[0]), ph = Math.atan2(l[0], l[2] + 0.06); return [l[0], l[1] + (this.sp.line * smooth(0.022, 0.062, ax) + 0.003 * Math.sin(ph * 13 + 1.1 * Math.sin(ph * 5.3 + 0.7))) * smooth(-0.1, -0.03, l[2]), l[2]]; }
    if (!f) return l;
    // (big curls: locks about 3 cm wide round the hairline, some long, some short; by the angle round the head only, so a
    // lock is one piece from the hairline down and leaves no window of skin behind it)
    const ph = Math.atan2(l[0], l[2] + 0.06);
    // (ringlets: the edge by the ringlet clumps themselves, a soft scallop a curl wide, no broad lobes and no notch)
    const lock = this.sp.ring ? 0.74 + 0.26 * Math.sin(ph * 9 + 1.5 * Math.sin(ph * 4.3 + 0.9)) * Math.sin(ph * 3.7 + 2.1) : this.sp.clumpA ? 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(ph * 6.5 + 1.2 * Math.sin(ph * 3 + 0.5)), 0.6) : 0.5 + 0.5 * clumps(l[0] * 60 + 3, 1.7, l[2] * 60);
    return [l[0], l[1] + f * lock * Math.max(smooth(-0.075, -0.015, l[2]), 0.7 * smooth(0.05, 0.066, Math.abs(l[0])) * smooth(-0.115, -0.06, l[2])) + (this.sp.temple ? this.sp.temple * smooth(0.04, 0.06, Math.abs(l[0])) * smooth(-0.095, -0.065, l[2]) * smooth(0.012, -0.012, l[2]) : 0), l[2]];
  }
  /** (repair 2026-11-16) the scalp's cover without the ears' cut-out (the same hairline) */
  coverE(lc: V3) { return smooth(-0.003, 0.004, hairlineDepth(this.style, lc, 35 + 40 * this.hf.old, this.hf.male)); }
  thick(lIn: V3) {
    if (this.sp.wavy) return wavyThick(this, lIn);   // (the swept-back wavy side part: its own sculpted volume)
    const l = lIn, lc = this.fr(lIn);
    const sp = this.sp, top = smooth(-0.005, 0.07, l[1]), back = smooth(-0.04, -0.1, l[2]);
    let t = lerp(lerp(sp.side, sp.back, back), sp.top, top);
    // (repair 2026-11-16, flowing feathered hair) the scalp's hair runs over the ears, under the fall: stopping round the ear left its outline as a crack in the hair's side
    const cv = (q: V3) => sp.flowing && sp.soft ? this.coverE(q) : scalpCover(this.style, q, 35 + 40 * this.hf.old, this.hf.male);
    // thinning to nothing at the hairline, so the hair grows out of the scalp instead of sitting on it like a cap
    t *= (sp.bun || sp.tail ? 0.04 : 0.2) + (sp.bun || sp.tail ? 0.96 : 0.8) * smooth(0.45, 0.98, cv(lc));   // pulled back: no ledge at the hairline
    // pulled-back styles: combed sections (soft ridges running back to the bun or the tie) and a lifted crown
    if (sp.bun || sp.tail) {
      const phi = Math.atan2(l[0], l[1] + 0.02), ridge = Math.sin(phi * 11 + 1.7 * Math.sin(l[2] * 40)) * Math.sin(phi * 5 + 0.6);
      // (cast fx5 r1) a feathered pulled-back style: deeper combed sections and loose lumps over the crown, so the outline is
      // hair, not a shell (Jas's and Kate's read as helmets)
      const sec = sp.soft ? (sp.sleek ?? 1) * (0.0042 * ridge + 0.0022 * Math.sin(l[0] * 130 + 2.3 * Math.sin(l[2] * 70)) * Math.sin(l[2] * 90 + l[0] * 40) * smooth(0.01, 0.07, l[1])) : 0.0018 * ridge;
      t += (sec + 0.0035 * smooth(0.0, 0.06, l[1]) * smooth(0.03, -0.04, l[2])) * smooth(0.6, 0.95, scalpCover(this.style, lc, 35 + 40 * this.hf.old, this.hf.male));
    }
    else {
      const lump = Math.sin(l[0] * 95 + 2.1 * Math.sin(l[2] * 60)) * Math.sin(l[2] * 70 + 1.3 * Math.sin(l[0] * 80)) + 0.5 * Math.sin(l[0] * 210 + l[2] * 50);
      t += 0.0016 * lump * smooth(0.02, 0.07, l[1]) * smooth(0.6, 0.95, cv(lc));
    }
    if (sp.ring) { const cov = scalpCover(this.style, lc, 35 + 40 * this.hf.old, this.hf.male); t += sp.ringA! * (ringH(sp, l) - 0.5) * smooth(0.0, 0.014, hairlineDepth(this.style, lc, 35 + 40 * this.hf.old, this.hf.male) + 0.004); t = Math.max(t, 0.004 * smooth(0.45, 0.98, cov)); }
    else if (sp.clumpA) t += (sp.clumpA * (clumps(l[0] * sp.clumpF!, l[1] * sp.clumpF!, l[2] * sp.clumpF!) - 0.42) + 0.3 * sp.clumpA * (clumps(l[0] * sp.clumpF! * 2.3 + 7, l[1] * sp.clumpF! * 2.3, l[2] * sp.clumpF! * 2.3 + 3) - 0.42)) * smooth(0.0, 0.012, hairlineDepth(this.style, lc, 35 + 40 * this.hf.old, this.hf.male) + 0.004);
    else if (sp.curl > 0) t += sp.curl * 0.009 * (clumps(l[0] * 70, l[1] * 70, l[2] * 70) - 0.45);
    if (sp.clumpA) t = Math.max(t, 0.004 * smooth(0.45, 0.98, scalpCover(this.style, lc, 35 + 40 * this.hf.old, this.hf.male)));   // (a clump's hollow never dips under the skin: no holes)
    // (f6, layered flowing hair) never thinner than 2.8 mm inside the hairline: tapering to nothing, the shell's last centimetre was a
    // film thinner than its own mesh, and the skin came through it in slivers and steps where the lowered hairline crosses the temples
    const coat = sp.flowing && sp.soft && sp.layers ? 0.0028 * smooth(0.4, 0.95, this.coverE(lc)) : 0;
    // (fifth pass) a lifted crown: the hair stands off the top of the head on its way back to the tie, more at the front
    if (sp.crown) t += sp.crown * smooth(0.035, 0.09, l[1]) * smooth(-0.1, -0.005, l[2]) * smooth(0.6, 0.98, scalpCover(this.style, lc, 35 + 40 * this.hf.old, this.hf.male)) * (0.8 + 0.2 * Math.sin(l[0] * 90 + 1.3 * Math.sin(l[2] * 50)));
    // (a cap over the hair) nothing above the cap's band: the crown is under the cap
    if (sp.under !== undefined) t *= 0.3 + 0.7 * smooth(capBandY(l[2]) + 0.008, capBandY(l[2]) - 0.01, l[1]);
    // clipped sides (fade, side part): the volume thins to nothing toward the cut, so the top sits on a short-clipped
    // scalp (the skin shader's hair-coloured scalp) instead of ending in a ledge
    if (sp.quiff) t += sp.quiff * smooth(-0.075, -0.015, l[2]) * smooth(0.05, 0.085, l[1]) * (0.75 + 0.25 * Math.sign(l[0] - sp.part) * smooth(0.0, 0.03, Math.abs(l[0] - sp.part)));
    if (sp.cut !== undefined) t *= smooth(sp.cut - 0.004, sp.cut + (sp.cutLen ?? 0.04), l[1]);
    // (pack) a tapered edge: full only where the scalp a few centimetres further down is covered too
    if (sp.taper) t *= 0.05 + 0.95 * smooth(0.0, sp.taper, hairlineDepth(this.style, this.fr(l), 35 + 40 * this.hf.old, this.hf.male));
    return coat ? Math.max(t, coat) : t;
  }
  /** (big curls) 0..1: how far out on a clump a point is (the curls' outer turns carry the lighter tips) */
  tipAt(x: number, y: number, z: number) {
    const sp = this.sp;
    if (sp.ring) return ringH(sp, this.hf.toLocal([x, y, z]));
    if (!sp.clumpA) return 0;
    const l = this.hf.toLocal([x, y, z]);
    return smooth(0.5, 0.9, clumps(l[0] * sp.clumpF!, l[1] * sp.clumpF!, l[2] * sp.clumpF!));
  }
  /** (a feathered edge) 0 at the hairline .. 1 this far above it (m), by the lowered hairline the volume itself uses */
  softEdge(x: number, y: number, z: number, over: number) {
    if (this.hang && this.hang(x, y, z) < 0.006) return 1;   // (the hanging hair is not the hairline: its own edges and ends stay as they are)
    if ((this.sp.tail || this.sp.bun) && this.extra(this.hf.toLocal([x, y, z])) < 0.012) return 1;
    const se = clamp(hairlineDepth(this.style, this.fr(this.hf.toLocal([x, y, z])), 35 + 40 * this.hf.old, this.hf.male) / over);
    // (repair 2026-11-16) where the scalp's hair runs into the fall just under it (round the ears, at the nape) it is not an edge: it drew a fuzzy line across the hair's side
    return this.hang && this.sp.soft ? Math.max(se, smooth(0.03, 0.01, this.hang(x, y, z))) : se;
  }
  /** (ringlets) from a clump's own axis to a body point, across the head's surface (m), and the clump's random number:
   *  the cap shader winds the clump's strands round that axis */
  ringAt(x: number, y: number, z: number): [number, number, number, number] {
    const sp = this.sp, hf = this.hf, l = hf.toLocal([x, y, z]);
    const dx = l[0] - RING_C[0], dy = l[1] - RING_C[1], dz = l[2] - RING_C[2], r = Math.hypot(dx, dy, dz) || 1, K = 0.1 / sp.ring! / r;
    ringCell(dx * K, dy * K, dz * K, RC);
    let ox = dx - RC[0] / K, oy = dy - RC[1] / K, oz = dz - RC[2] / K;
    const rd = (ox * dx + oy * dy + oz * dz) / (r * r);
    ox -= dx * rd; oy -= dy * rd; oz -= dz * rd;
    return [ox * hf.sx, oy * hf.sy, oz * hf.sz, RC[5]];
  }
  extra(l: V3) {
    const sp = this.sp, s = this.hf.sx;
    let d = 1e9;
    if (sp.bun) { const q = [(l[0]) / 0.05, (l[1] - BUN_C[1]) / 0.042, (l[2] - BUN_C[2]) / 0.043]; d = Math.min(d, (Math.hypot(q[0], q[1], q[2]) - 1) * 0.038 * s); }
    if (sp.tail) {
      // a tie at the back of the head, then a tapered tail falling down and a little out
      const a: V3 = sp.tie ?? [0, 0.02, -0.168], b: V3 = sp.tailEnd ?? [0, -0.2, -0.2], tr = sp.tailR ?? [0.02, 0.009];
      if (sp.tailMid) {
        // (an arc: the tie to the middle point, full; the middle point to the end, tapering, with a loose wave in its width)
        const m = sp.tailMid, seg = (p: V3, q: V3, r0: number, r1: number, wav: number) => {
          const pq: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t = clamp(dot([l[0] - p[0], l[1] - p[1], l[2] - p[2]], pq) / dot(pq, pq));
          const c: V3 = [p[0] + pq[0] * t, p[1] + pq[1] * t, p[2] + pq[2] * t];
          return Math.hypot((l[0] - c[0]) * 0.78, l[1] - c[1], l[2] - c[2]) - lerp(r0, r1, t) * (1 + wav * Math.sin(t * 9 + 2 * Math.atan2(l[0], l[2] - c[2])));
        };
        const rm = Math.max(tr[0], tr[1]) * 1.2;
        d = Math.min(d, smin(seg(a, m, tr[0], rm, 0), seg(m, b, rm, tr[1], sp.wave !== undefined && !sp.flowing ? sp.wave : sp.tex === 'wavy' ? 0.14 : 0.05), 0.02) * s);
      } else {
      const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(dot([l[0] - a[0], l[1] - a[1], l[2] - a[2]], ab) / dot(ab, ab));
      const r = lerp(tr[0], tr[1], t) * (1 + 0.25 * Math.sin(t * 3.1));
      const c: V3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
      d = Math.min(d, (Math.hypot(l[0] - c[0], l[1] - c[1], l[2] - c[2]) - r) * s);
      }
    }
    return d;
  }
  prim(i: number, x: number, y: number, z: number) {
    if (i < this.H.n) return this.H.prim(i, x, y, z) - 0.075;   // thickness + the curtain's blend: a tighter bound left seams
    if (i < this.H.n + this.C.n) return 1e9;   // the body only carves; it never adds surface
    const l = this.hf.toLocal([x, y, z]);
    return Math.min(this.extra(l), this.hang ? this.hang(x, y, z) : 1e9);
  }
  eval(x: number, y: number, z: number, act: Int32Array | null, nAct: number) {
    const hf = this.hf, o = hf.o, l: V3 = [(x - o[0]) / hf.sx, (y - o[1]) / hf.sy, (z - o[2]) / hf.sz];
    let nh = 0, nc = 0;
    if (act) for (let j = 0; j < nAct; j++) { const i = act[j]; if (i < this.H.n) this.bufH[nh++] = i; else if (i < this.H.n + this.C.n) this.bufC[nc++] = i - this.H.n; }
    const hRaw = act ? (nh ? this.H.eval(x, y, z, this.bufH, nh) : 1e9) : this.H.eval(x, y, z, null, 0);
    let d = hRaw - this.thick(l);
    // (flowing) the shell exists on the scalp only: off it there is no film of hair over the skin for the clip to deal with
    // (f6, layered flowing hair) under the hairline the shell sinks away gradually (2 mm for every millimetre below it, 9 cm at most),
    // not by a switch to "far away". The switch did two things. Where the fall passes close by (beside the ear, at the temple,
    // round the nape) it tore the surface along the hairline: the jagged crease where the fall meets the scalp's hair. And the
    // mesher skips a block whose centre reads further off than the block reaches: a block with its centre just under the
    // hairline read 1 m and was left empty, hair and all, a square bite out of the hair's edge with the forehead showing
    // through it (the step at Chadaline's temples; the pale notch where Leila's parting crosses her right temple)
    // (and its blend into the fall closes over the 8 mm under the hairline, so no bulge of blended hair hangs below the lowered hairline over the brow)
    let kFall = 0.05;
    if (this.sp.flowing && this.sp.soft && this.sp.layers) { const dep = hairlineDepth(this.style, this.fr(l), 35 + 40 * hf.old, hf.male); d += Math.min(0.09, 2 * Math.max(0, -0.001 - dep)); kFall = 0.003 + 0.047 * smooth(-0.008, 0.002, dep); }
    else if (this.sp.flowing && (this.sp.soft ? this.coverE(this.fr(l)) : scalpCover(this.style, this.fr(l), 35 + 40 * hf.old, hf.male)) < 0.3) d = 1;
    // (repair 2026-11-16, flowing feathered hair) one smooth dome of hair over the crown, a little inside the scalp's own shell: the shell follows every
    // rise of the skull (the frontal eminences stood out of smooth hair as raised panels); near the hairline the dome sinks away and the shell tapers as before
    if (this.sp.flowing && this.sp.soft && d < 0.05) d = smin(d, (Math.hypot(l[0] / 0.0905, (l[1] - 0.03) / 0.1, (l[2] + 0.062) / 0.117) - 1) * 0.09 * hf.sx + 0.03 * (1 - smooth(0.012, 0.05, hairlineDepth(this.style, this.fr(l), 35 + 40 * hf.old, hf.male))), 0.012);
    if (this.hang) d = smin(d, this.hang(x, y, z), this.sp.flowing ? (this.sp.soft ? (this.sp.layers ? kFall : 0.024) : 0.012) : 0.025);
    // (cast r2, layered) where the fall's top runs inside the head (behind and under the ear's hairline), a 3 mm coat of hair over
    // the skin: the skin's dark painted scalp poked through the hair there in black blotches
    if (this.hang && this.sp.layers && hRaw < 0.02) d = Math.min(d, Math.max(hRaw - 0.003, this.hang(x, y, z) - 0.004));   // (cast r2, layered: a wider blend fills the crease where the fall leaves the back of the head, a dark line across it)
    d = smin(d, this.extra(l), 0.01);
    // lie on the shoulders and back, never through them
    if (this.hang || this.sp.tail) {
      const c = act ? (nc ? this.C.eval(x, y, z, this.bufC, nc) : 1e9) : this.C.eval(x, y, z, null, 0);
      d = Math.max(d, 0.005 - c);
    }
    return d;
  }
  /** the scalp under the hairline only (< 0 where hair grows) */
  capKeep(x: number, y: number, z: number) {
    const hf = this.hf, o = hf.o, l: V3 = [(x - o[0]) / hf.sx, (y - o[1]) / hf.sy, (z - o[2]) / hf.sz];
    return (0.5 - scalpCover(this.style, this.fr(l), 35 + 40 * hf.old, hf.male)) * 0.03;
  }
  /** what is added to the shell: the curtain, a bun, a tail (body coordinates) */
  extraAt(x: number, y: number, z: number) {
    const hf = this.hf, o = hf.o, l: V3 = [(x - o[0]) / hf.sx, (y - o[1]) / hf.sy, (z - o[2]) / hf.sz];
    let d = this.extra(l);
    if (this.hang) d = Math.min(d, this.hang(x, y, z));
    return d;
  }
  /** the hair's region: the scalp under the hairline, plus (hanging styles) everything off the face above the ends */
  keep(x: number, y: number, z: number) {
    const hf = this.hf, l = hf.toLocal([x, y, z]), sp = this.sp;
    const male = hf.male;
    const c = sp.flowing && sp.soft ? this.coverE(this.fr(l)) : scalpCover(this.style, this.fr(l), 35 + 40 * hf.old, male);   // (flowing feathered hair runs over the ears)
    let k = ((sp.layers && l[2] < -0.025 ? 0.33 : 0.5) - c) * 0.03;   // (cast r2, layered: behind the ear the scalp's hair is kept a little further down, under the fall: cut at the half-way cover it left holes there onto the dark scalp)
    // (the cast's tails: a deeper margin, so the tail's own surface reads as well inside the region: the cap shader's
    // edge fade and the cards' roots both go by it)
    if (sp.bun || sp.tail) k = Math.min(k, this.extra(l) - (sp.tie ? 0.02 : 0.002));
    if (sp.cut !== undefined) k = Math.max(k, (sp.cut - 0.002 - l[1]) * 0.5);
    if (sp.flowing && this.hang) {
      // the scalp under the (lowered) hairline, and the hanging hair itself down to its uneven ends; its front ends beside
      // the face are its own surfaces, so nothing is clipped there and nothing is see-through
      const ang = Math.atan2(l[0], l[2] + 0.045);
      const end = sp.hang! + (sp.ends ?? 0) * (0.6 * Math.sin(ang * 7 + 1.3) + 0.4 * Math.sin(ang * 3 + 0.7) - 0.3) - 0.025 * smooth(0.04, -0.08, l[2]) - l[1];
      const kk = Math.min(k, Math.max(end, this.hang(x, y, z) - (sp.layers ? 0.035 : 0.02)));   // (cast r2, layered: the wider blend into the fall stands further off it; a 2 cm margin clipped holes in it beside the ear)
      // (f6, layered) under the hairline the shell has sunk inside the head (eval): that part is not hair. Left in, hidden under the
      // skin, its vertices rooted locks that came out through the cheek
      if (sp.layers && sp.soft && kk < 0 && hairlineDepth(this.style, this.fr(l), 35 + 40 * hf.old, male) < -0.002) return Math.max(kk, -0.0015 - this.H.eval(x, y, z, null, 0));
      return kk;
    }
    if (sp.hang !== null) {
      // the face: an oval column in front (hair frames it round its edge, never crosses it)
      const zc = 0.03, fx = Math.abs(l[0]) / (sp.faceW ? lerp(0.074, sp.faceW, smooth(-0.005, -0.075, l[1])) : 0.074);
      const face = Math.max((l[2] > zc ? fx - 1 : Math.hypot(fx, (l[2] - zc) / 0.068) - 1) * 0.07, l[1] - 0.074);
      const end = sp.hang - 0.025 * smooth(0.04, -0.08, l[2]) - l[1];       // longer at the back
      // (front: beside the face the curtain stops there, a little further forward toward its ends)
      k = Math.min(k, sp.front !== undefined ? Math.max(-face, end, l[2] - sp.front - 0.02 * smooth(-0.05, -0.2, l[1])) : Math.max(-face, end));
    }
    return k;
  }
}

export interface HairBuild { sdf: HairSdf; sp: HairSpec; box: [V3, V3]; flow(p: V3): V3; headW(p: V3): number[] }

export function buildHairVolume(rig: Rig, look: Look): HairBuild | null {
  const hf = rig.head, sp = hairSpec(look.hair, rig.male);
  if (!sp) return null;
  const F = rig.field;
  const H = F.subset((i) => F.bone[i] === B.head);
  const C = F.subset((i) => [B.neck, B.chest, B.clavL, B.clavR, B.spine, B.armL, B.armR].includes(F.bone[i]));
  let hang: ((x: number, y: number, z: number) => number) | null = null;
  if (sp.hang !== null) {
    // the curtain: the head's own oval carried down from the ears, a little fuller as it falls, rounding and turning
    // under at the ends (a bob), or swelling into a rounded mass (curls)
    // (flowing: closer to the head, 0.092 at the ears, and starting lower, at the brow, where the shell hands over)
    const c = hf.toBody([0, -0.01, -0.045]), rx0 = sp.flowing ? 0.079 * hf.sx + sp.side * 0.9 : 0.08 * hf.sx + sp.side + 0.004, rz0 = sp.flowing ? 0.094 * hf.sz + sp.back * 0.9 : 0.098 * hf.sz + sp.back + 0.004;
    const yTop = hf.toBody([0, sp.flowing ? 0.05 : 0.04, 0])[1], yEnd = hf.toBody([0, sp.hang, 0])[1], span = Math.max(0.05, yTop - yEnd);
    const curl = sp.tex === 'curl';
    // (flowing) the front limit beside the face, head-local z by head-local y: behind the forehead's corner at the temple,
    // forward onto the cheekbone's side at the cheek, back again down the neck to lie behind the shoulder's ridge
    const ZF: [number, number][] = sp.soft ? [[0.05, -0.01], [0.0, -0.002], [-0.045, 0.004], [-0.09, -0.006], [-0.125, -0.036], [-0.16, -0.055], [-0.22, -0.06], [-0.6, -0.07]]   // (repair 2026-11-16: the fall comes forward over the temples and beside the cheekbones, as the sheets' hair frames the face; behind them it left a groove between the scalp's hair and the fall)
      : [[0.05, -0.024], [0.0, -0.018], [-0.045, -0.008], [-0.09, -0.012], [-0.125, -0.04], [-0.16, -0.055], [-0.22, -0.06], [-0.6, -0.07]];
    const zFront = (ly: number) => { for (let i = 0; i < ZF.length - 1; i++) if (ly >= ZF[i + 1][0]) { const u = clamp((ZF[i][0] - ly) / (ZF[i][0] - ZF[i + 1][0])); return lerp(ZF[i][1], ZF[i + 1][1], u * u * (3 - 2 * u)); } return ZF[ZF.length - 1][1]; };
    if (sp.flowing) hang = (x, y, z) => {
      const t = clamp((yTop - y) / span, 0, 1.2), ly = (y - hf.o[1]) / hf.sy, lz = (z - hf.o[2]) / hf.sz;
      const ang = Math.atan2(x, z - c[2]);
      const swell = (1 + (sp.vol ?? 0.06) * smooth(0.1, 0.75, t)) * (sp.wave ? 1 + sp.wave * smooth(0.1, 0.35, t) * Math.sin(ang * 6 + (yTop - y) * 30 + 1.3 * Math.sin((yTop - y) * 11 + ang * 2)) : 1);
      // close to the head at its top (inside the shell: no brim), filling out below the ears; the ends turn under a little
      // (repair 2026-11-16, soft: the fall's flat top is well inside the head, growing out to the scalp's hair by the ear tops; near the surface its top edge showed as a shelf on the side of the head)
      const under = (sp.soft ? lerp(0.6, 1, smooth(0.0, 0.12, t)) : lerp(0.86, 1, smooth(0.0, 0.05, t))) * (1 - 0.14 * smooth(0.8, 1.05, t));
      const fx = rx0 * swell * under, fz = rz0 * swell * under;
      const col = (Math.hypot(x / fx, (z - c[2]) / fz) - 1) * Math.min(fx, fz);
      const fr = (lz - zFront(ly)) * hf.sz;
      // a rounded front end (a smooth maximum of the column and the front limit)
      const k = 0.014, h = clamp(0.5 - 0.5 * (fr - col) / k);
      let d = lerp(fr, col, h) + k * h * (1 - h);
      // a horseshoe, not a solid column: hollow inside (4 cm of hair round the head and the neck), so under the chin there
      // is air between the two sides, not a wall of hair in front of the throat
      const ix = fx - 0.04, iz = fz - 0.04, inner = (1 - Math.hypot(x / ix, (z - c[2]) / iz)) * Math.min(ix, iz);
      const k2 = 0.01, h2 = clamp(0.5 - 0.5 * (inner - d) / k2);
      d = lerp(inner, d, h2) + k2 * h2 * (1 - h2);
      return Math.max(d, y - yTop - 0.012);
    };
    else hang = (x, y, z) => {
      const t = clamp((yTop - y) / span, 0, 1.2);
      const swell = curl ? 1 + 0.14 * Math.sin(Math.PI * Math.min(1, t * 0.9)) : (1 + (sp.vol ?? 0.06) * t) * (sp.wave ? 1 + sp.wave * smooth(0.12, 0.4, t) * Math.sin(Math.atan2(x, z - c[2]) * 8 + (yTop - y) * 34 + 1.3 * Math.sin((yTop - y) * 11)) : 1);
      // (vol: the curtain lies close to the head at its top and fills out below the ears, so its top is no brim)
      const under = (curl ? 1 - 0.55 * smooth(0.45, 1.1, t) ** 1.5 : 1 - 0.12 * smooth(0.82, 1.05, t)) * (sp.vol ? lerp(0.84, 1, smooth(0.02, 0.3, t)) : 1);   // the ends turn under; curls round off into a mass
      const fx = rx0 * swell * under, fz = rz0 * swell * under;
      const r = Math.hypot(x / fx, (z - c[2]) / fz);
      return Math.max((r - 1) * Math.min(fx, fz), y - yTop - 0.03);
    };
  }
  const sdf = new HairSdf(hf, sp, H, C, hang, look.hair);
  const lo = hf.toBody([-0.13, sp.hang !== null ? sp.hang - 0.08 : sp.tailEnd ? sp.tailEnd[1] - 0.05 : sp.tail ? -0.24 : -0.14, sp.tailEnd ? Math.min(-0.24, sp.tailEnd[2] - 0.05) : -0.24]), hi = hf.toBody([0.13, 0.15, 0.1]);
  const flow = (p: V3): V3 => {
    const l = hf.toLocal(p), f = flowAt(sp, l);
    return norm([f[0] * hf.sx, f[1] * hf.sy, f[2] * hf.sz]);
  };
  // skinning: the head bone above the jaw, then the neck, then the chest for hair lying on the back
  const headW = (p: V3) => {
    const l = hf.toLocal(p);
    const h = smooth(-0.2, -0.1, l[1]), n = (1 - h) * smooth(-0.32, -0.2, l[1]);
    return [h, n, 1 - h - n];
  };
  return { sdf, sp, box: [lo, hi], flow, headW };
}

/** strand cards grown over the volume's outer surface along the flow */
export function growCards(hb: HairBuild, roots: V3[], quality: Quality, seed: number, edgeRoots: V3[] = []) {
  const sdf = hb.sdf, sp = hb.sp, r = rng(seed * 101 + 7);
  const n = Math.min(roots.length, Math.round(sp.cards * (quality === 'high' ? 1 : 0.55)));
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], skin: number[][] = [], flowA: number[] = [];
  const grad = (p: V3): V3 => {
    const e = 0.0008, f0 = sdf.eval(p[0], p[1], p[2], null, 0);
    return norm([sdf.eval(p[0] + e, p[1], p[2], null, 0) - f0, sdf.eval(p[0], p[1] + e, p[2], null, 0) - f0, sdf.eval(p[0], p[1], p[2] + e, null, 0) - f0]);
  };
  const step = sp.cardStep ?? 0.011;
  // (repair 2026-11-16, a feathered style) the cap's own shader carries the strands over the head; the cards grow only where
  // they break an outline: down the lengths of hanging hair and off its ends, and down a tail and off its tip. (Dense ribbons
  // over the crown and the sides read as dark strips on the hair in profile.)
  const lenRoots = sp.soft && !sp.ring ? roots.filter((q) => { const l = sdf.hf.toLocal(q); return sp.hang !== null ? l[1] < -0.07 : sp.tail ? sdf.extra(l) < 0.004 && l[1] < (sp.tie ? sp.tie[1] - 0.02 : 0) : true; }) : roots;
  // (cast r2, flowing feathered hair) none on the horseshoe's inner face: cards there lay against the neck in shade and showed
  // as black strings at the fall's ends
  const outward = (q: V3) => { const l = sdf.hf.toLocal(q), g = grad(q); return g[0] * l[0] + g[2] * (l[2] + 0.045) > 0.35 * Math.hypot(l[0], l[2] + 0.045); };
  const lenRoots2 = sp.flowing && sp.soft ? lenRoots.filter(outward) : lenRoots;
  const cardRoots = lenRoots2.length > 20 ? lenRoots2 : roots;
  for (let c = 0; c < n; c++) {
    let p = cardRoots[Math.floor(r.next() * cardRoots.length)].slice() as V3;
    const off = -0.0015 + r.next() * (sp.bun || sp.tail ? 0.0022 : 0.0035);   // some under the surface, some proud (pulled-back hair lies flatter)
    const maxLen = sp.cardLen !== undefined ? sp.cardLen * (0.6 + 0.4 * r.next()) : sp.hang !== null ? 0.6 : sp.tail ? 0.05 + r.next() * 0.04 : sp.bun ? 0.08 + r.next() * 0.08 : sp.curl ? 0.035 + r.next() * 0.03 : 0.05 + r.next() * 0.04;
    const w = sp.cardW * (0.7 + 0.6 * r.next());
    const pts: { p: V3; s: V3; n: V3 }[] = [];
    let len = 0, over = 0;
    const overMax = sp.fringe ? 0.014 * r.next() : 0;
    for (let k = 0; k < 64 && len < maxLen; k++) {
      const nn = grad(p);
      let d = hb.flow(p);
      if (sp.curl) { const a = r.next() * 6.28; d = norm([d[0] + Math.cos(a) * 0.6, d[1] + Math.sin(a) * 0.6, d[2] + Math.sin(a * 2) * 0.4]); }
      d = norm([d[0] - nn[0] * dot(d, nn), d[1] - nn[1] * dot(d, nn), d[2] - nn[2] * dot(d, nn)]);
      const sd = norm(cross(nn, d));
      pts.push({ p: p.slice() as V3, s: sd, n: nn });
      // (a fringe carries on past the hairline for a little, standing a few millimetres off the skin)
      if (sdf.keep(p[0], p[1], p[2]) > 0.004 && k > 0) { if (over >= overMax) break; over += step; }
      p = [p[0] + d[0] * step, p[1] + d[1] * step, p[2] + d[2] * step];
      // back onto the surface (at the card's own depth)
      for (let it = 0; it < 2; it++) { const f = sdf.eval(p[0], p[1], p[2], null, 0) - off - (over > 0 ? 0.0035 : 0), g = grad(p); p = [p[0] - g[0] * f, p[1] - g[1] * f, p[2] - g[2] * f]; }
      len += step;
    }
    if (pts.length < 2) continue;
    const base = pos.length / 3, u0 = r.next(), m = pts.length;
    for (let k = 0; k < m; k++) {
      const t = k / (m - 1), ww = w * (1 - 0.55 * t) * 0.5, q = pts[k];
      const lift = 0.0012 * t;
      for (const sgn of [-1, 1]) {
        pos.push(q.p[0] + q.s[0] * ww * sgn + q.n[0] * lift, q.p[1] + q.s[1] * ww * sgn + q.n[1] * lift, q.p[2] + q.s[2] * ww * sgn + q.n[2] * lift);
        if (sp.tex === 'lock') uv.push(0.5 + 0.06 * (u0 - 0.5) + (sgn > 0 ? 1 : -1) * (sp.soft && !sp.ring ? 0.27 : 0.2), 0.02 + 0.96 * t);   // (fifth pass: one dense lock per card, its sides and its tip feathered)
        else uv.push(u0 + (sgn > 0 ? 0.12 : 0), t * (0.85 + 0.15 * (m / 12)));
        skin.push(hb.headW(q.p));
        const f = hb.flow(q.p); flowA.push(f[0], f[1], f[2]);
      }
    }
    for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  // fine short hairs along the hairline, combed the same way: they break the cap's edge up into strands
  if (edgeRoots.length) for (let c = 0; c < (quality === 'high' ? 0 : 0); c++) {
    let p = edgeRoots[Math.floor(r.next() * edgeRoots.length)].slice() as V3;
    const m = 6, base = pos.length / 3, u0 = r.next(), w = 0.003 + 0.002 * r.next(), L = 0.012 + 0.018 * r.next();
    for (let k = 0; k < m; k++) {
      const t = k / (m - 1), nn = grad(p);
      let d = hb.flow(p);
      d = norm([d[0] - nn[0] * dot(d, nn), d[1] - nn[1] * dot(d, nn), d[2] - nn[2] * dot(d, nn)]);
      const sd = norm(cross(nn, d)), lift = 0.0006 + 0.0008 * t;
      for (const sgn of [-1, 1]) {
        const ww = w * 0.5 * sgn;
        pos.push(p[0] + sd[0] * ww + nn[0] * lift, p[1] + sd[1] * ww + nn[1] * lift, p[2] + sd[2] * ww + nn[2] * lift);
        uv.push(u0 + (sgn > 0 ? 0.06 : 0), 0.1 + 0.85 * t); skin.push(hb.headW(p)); flowA.push(d[0], d[1], d[2]);
      }
      p = [p[0] + d[0] * L / (m - 1), p[1] + d[1] * L / (m - 1), p[2] + d[2] * L / (m - 1)];
      const f = sdf.eval(p[0], p[1], p[2], null, 0), g = grad(p); p = [p[0] - g[0] * f, p[1] - g[1] * f, p[2] - g[2] * f];
    }
    for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  // (cast r2) layered locks over flowing hair: each a card a few centimetres wide, rooted under the fall's outer face (its top
  // hidden in the hair), coming out of it as it falls and standing off it more toward its end, then hanging past the fall's
  // ends clear of the back and shoulders. They break the outline at the sides and the back into locks of different lengths
  if (sp.layers && sp.hang !== null) {
    const hf = sdf.hf, C = sdf.C;
    const bodyD = (q: V3) => C.eval(q[0], q[1], q[2], null, 0);
    const lr = roots.filter((q) => { const l = hf.toLocal(q); return l[1] < (l[2] < -0.06 ? 0.08 : 0.03) && l[1] > sp.hang! + 0.12 && l[2] < 0.004 && outward(q); });
    const nL = lr.length > 10 ? Math.round(sp.layers * (quality === 'high' ? 1 : 0.6)) : 0;
    const lstep = 0.02;
    for (let c = 0; c < nL; c++) {
      let p = lr[Math.floor(r.next() * lr.length)].slice() as V3;
      // (f6: the locks beside the face and over the shoulders' fronts end with the fall: hanging past its side ends, in the light, they were tan patches with stepped ends)
      const w = (sp.layerW ?? 0.026) * (0.7 + 0.6 * r.next()), overMax = (sp.layerOver ?? 0.08) * (0.25 + 0.75 * r.next()) * smooth(-0.035, -0.085, hf.toLocal(p)[2]) * smooth(0.088, 0.058, Math.abs(hf.toLocal(p)[0])), depth0 = -0.003 - 0.002 * r.next(), out1 = 0.004 + 0.007 * r.next();
      const pts: { p: V3; s: V3; n: V3 }[] = [];
      let nn = grad(p), d: V3 = hb.flow(p), over = 0, k = 0, stall = 0;
      const sway = (r.next() - 0.5) * 0.5, l0 = hf.toLocal(p), L0 = Math.max(0.06, l0[1] - sp.hang!);
      for (; k < 48; k++) {
        const inHair = sdf.keep(p[0], p[1], p[2]) < 0;
        if (inHair) {
          nn = grad(p); d = hb.flow(p);
          d = norm([d[0] - nn[0] * dot(d, nn), d[1] - nn[1] * dot(d, nn), d[2] - nn[2] * dot(d, nn)]);
        } else {
          // past the fall's end: hanging, a little out from where it left, clear of the back and the shoulders
          d = norm([d[0] * 0.5 + nn[0] * 0.15, -1, d[2] * 0.5 + nn[2] * 0.15]);
        }
        pts.push({ p: p.slice() as V3, s: norm(cross(nn, d)), n: nn });
        if (!inHair) { if (over >= overMax) break; over += lstep; }
        p = [p[0] + d[0] * lstep, p[1] + d[1] * lstep, p[2] + d[2] * lstep];
        if (inHair || sdf.keep(p[0], p[1], p[2]) < 0) {
          // on the fall: at a depth from under its surface (the root hidden) to standing off it toward the end
          const tt = clamp((l0[1] - hf.toLocal(p)[1]) / L0), want = lerp(depth0, out1, smooth(0.05, 0.9, tt));
          for (let it = 0; it < 2; it++) { const f = sdf.eval(p[0], p[1], p[2], null, 0) - want, g = grad(p); p = [p[0] - g[0] * f, p[1] - g[1] * f, p[2] - g[2] * f]; }
        }
        if (pts.length > 1 && pts[pts.length - 1].p[1] - p[1] < lstep * 0.3 && ++stall > 2) break;   // (caught on the shoulder: it ends there)
        if (overMax === 0 && hf.toLocal(p)[1] < sp.hang! + 0.035 + 0.025 * smooth(-0.2, -0.4, sp.hang!)) break;   // (f6: a lock that does not hang past the fall ends on it, 3 to 6 cm above its end: standing off the turned-under end it was a flap in the light)
        // (clear of the body: further below the shoulders, where a top or a shrug's pile lies over the back)
        const cb = bodyD(p), clr = hf.toLocal(p)[1] < -0.22 ? 0.04 : 0.012;
        if (cb < clr) { const e = 0.001, g: V3 = norm([bodyD([p[0] + e, p[1], p[2]]) - cb, bodyD([p[0], p[1] + e, p[2]]) - cb, bodyD([p[0], p[1], p[2] + e]) - cb]); p = [p[0] + g[0] * (clr - cb), p[1] + g[1] * (clr - cb), p[2] + g[2] * (clr - cb)]; }
      }
      if (pts.length < 3) continue;
      const base = pos.length / 3, u0 = r.next(), m = pts.length;
      for (let kk = 0; kk < m; kk++) {
        const t = kk / (m - 1), q = pts[kk], ww = w * 0.5 * (1 - 0.6 * t * t) * (1 + sway * Math.sin(t * 5 + u0 * 6));
        for (const sgn of [-1, 1]) {
          pos.push(q.p[0] + q.s[0] * ww * sgn, q.p[1] + q.s[1] * ww * sgn, q.p[2] + q.s[2] * ww * sgn);
          uv.push(0.5 + 0.06 * (u0 - 0.5) + sgn * 0.27, 0.02 + 0.96 * t);
          skin.push(hb.headW(q.p));
          const f = kk < m - 1 ? norm([pts[kk + 1].p[0] - q.p[0], pts[kk + 1].p[1] - q.p[1], pts[kk + 1].p[2] - q.p[2]]) : norm([q.p[0] - pts[kk - 1].p[0], q.p[1] - pts[kk - 1].p[1], q.p[2] - pts[kk - 1].p[2]]);
          flowA.push(f[0], f[1], f[2]);
        }
      }
      for (let kk = 0; kk < m - 1; kk++) { const a = base + kk * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  // (fifth pass) ringlets: springs of strands, each a ribbon wound round its own axis, standing off the mass all over it and
  // hanging past the hairline (over the forehead, the temples, the ear tops and the nape), so the hair's outline is curls
  // and its edge is feathered, not a cut
  if (sp.ringlets) {
    const H = sdf.H, hf = sdf.hf;
    const skinD = (q: V3) => H.eval(q[0], q[1], q[2], null, 0);
    const nR = Math.round(sp.ringlets * (quality === 'high' ? 1 : 0.55));
    for (let c = 0; c < nR; c++) {
      const atEdge = edgeRoots.length > 0 && r.next() < 0.3;
      const p0 = (atEdge ? edgeRoots[Math.floor(r.next() * edgeRoots.length)] : roots[Math.floor(r.next() * roots.length)]).slice() as V3;
      const nn = grad(p0), fl = hb.flow(p0), l0 = hf.toLocal(p0);
      // over the face's front the ringlets hang (a fringe); elsewhere they stand out and fall
      const out = atEdge ? 0.25 + 0.25 * r.next() : 0.55 + 0.5 * r.next();
      const ja = r.next() * 6.283, jb = 0.35 * r.next();
      const ax: V3 = norm([fl[0] * 0.8 + nn[0] * out + Math.cos(ja) * jb, fl[1] * 0.8 + nn[1] * out - 0.45 + Math.sin(ja) * jb * 0.5, fl[2] * 0.8 + nn[2] * out + Math.sin(ja) * jb]);
      const L = (atEdge ? 0.018 + 0.02 * r.next() : 0.022 + 0.024 * r.next()) * (l0[1] < 0.0 && l0[2] > -0.07 ? 0.55 : 1) * (atEdge && l0[2] > -0.035 ? 0.7 : 1);   // (shorter in front of the ears, sideburn curls and not a curtain, and over the forehead)   // (shorter in front of the ears: sideburn curls, not a curtain)
      const rad0 = 0.008 + 0.004 * r.next(), pitch = 0.019 + 0.008 * r.next(), turns = Math.max(0.9, L / pitch), sense = r.next() < 0.5 ? -1 : 1, ph0 = r.next() * 6.283;   // (a loose curl: a turn or two, C and S shapes, not a tight spring)
      const wR = 0.0075 + 0.003 * r.next(), seg = Math.max(8, Math.round(turns * (quality === 'high' ? 10 : 8)));
      const e1: V3 = norm(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2: V3 = cross(ax, e1);
      const base = pos.length / 3, u0 = r.next();
      // (the root sits in the mass, so the ribbon grows out of it)
      const st: V3 = [p0[0] - nn[0] * 0.004, p0[1] - nn[1] * 0.004, p0[2] - nn[2] * 0.004];
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, a = ph0 + sense * 6.283 * turns * t, rad = rad0 * (1 - 0.35 * t) * smooth(0.0, 0.12, t + 0.03);
        const sag = L * 0.35 * t * t;   // the spring droops a little toward its end
        const cx = st[0] + ax[0] * L * t, cy = st[1] + ax[1] * L * t - sag, cz = st[2] + ax[2] * L * t;
        const ca = Math.cos(a), sa = Math.sin(a);
        let q: V3 = [cx + (e1[0] * ca + e2[0] * sa) * rad, cy + (e1[1] * ca + e2[1] * sa) * rad, cz + (e1[2] * ca + e2[2] * sa) * rad];
        // never into the skin: a ringlet over the forehead or beside the face lies a few millimetres off it
        const dS = skinD(q);
        if (dS < 0.0035) { const e = 0.001, g: V3 = norm([skinD([q[0] + e, q[1], q[2]]) - dS, skinD([q[0], q[1] + e, q[2]]) - dS, skinD([q[0], q[1], q[2] + e]) - dS]); q = [q[0] + g[0] * (0.0035 - dS), q[1] + g[1] * (0.0035 - dS), q[2] + g[2] * (0.0035 - dS)]; }
        const ww = wR * 0.5 * (1 - 0.5 * t * t);
        // (the ribbon's width leans out from the axis, a cone's side, so it shows its face from along the axis as well as from beside it)
        const wd: V3 = norm([ax[0] * 0.6 + (e1[0] * ca + e2[0] * sa) * 0.8, ax[1] * 0.6 + (e1[1] * ca + e2[1] * sa) * 0.8, ax[2] * 0.6 + (e1[2] * ca + e2[2] * sa) * 0.8]);
        for (const sgn of [-1, 1]) {
          pos.push(q[0] + wd[0] * ww * sgn, q[1] + wd[1] * ww * sgn, q[2] + wd[2] * ww * sgn);
          uv.push(0.5 + 0.04 * (u0 - 0.5) + (sgn > 0 ? 0.19 : -0.19), 0.02 + 0.96 * t);   // (the 'lock' texture: one dense lock, its sides and tip thinning)
          skin.push(hb.headW(q));
          // the strands run along the ribbon: round the axis
          flowA.push(-sa * e1[0] + ca * e2[0], -sa * e1[1] + ca * e2[1], -sa * e1[2] + ca * e2[2]);
        }
      }
      for (let k = 0; k < seg; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  // (f6, 2026-11-30) a tail as strand-card volume. The tail's line runs from the tie through its control points; each card is a
  // lock at its own place in the tail's cross-section (about half of them the outer layer, evenly round it, their faces turned
  // out so the layer shades as a round mass; the rest in layers inside it), fanning out of the tie to the tail's fullest and
  // drawing in again toward uneven ends. A messy tail waves and lets some locks stand off it. They keep clear of the neck, the
  // back and the shoulders
  if (sp.tailCards && sp.tie && sp.tailEnd) {
    const hf = sdf.hf, C = sdf.C, hi = quality === 'high', mess = sp.tailMess ?? 0;
    const bodyD = (q: V3) => C.eval(q[0], q[1], q[2], null, 0);
    const ctrl: V3[] = [sp.tie, ...(sp.tailTop ? [sp.tailTop] : []), ...(sp.tailMid ? [sp.tailMid] : []), sp.tailEnd, ...(sp.tailLow ? [sp.tailLow] : [])].map((q) => hf.toBody(q));
    // (a Catmull-Rom line through the control points, by arc length)
    const NC = ctrl.length, crAt = (u: number): V3 => {
      const f = clamp(u) * (NC - 1), i = Math.min(NC - 2, Math.floor(f)), t = f - i;
      const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(NC - 1, i + 2)];
      const h = (a0: number, a1: number, a2: number, a3: number) => 0.5 * (2 * a1 + (a2 - a0) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t * t + (3 * a1 - a0 - 3 * a2 + a3) * t * t * t);
      return [h(p0[0], p1[0], p2[0], p3[0]), h(p0[1], p1[1], p2[1], p3[1]), h(p0[2], p1[2], p2[2], p3[2])];
    };
    const NS = 64, line: V3[] = [], arc: number[] = [0];
    for (let i = 0; i <= NS; i++) { line.push(crAt(i / NS)); if (i) arc.push(arc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1], line[i][2] - line[i - 1][2])); }
    const LT = arc[NS];
    const M = hi ? 22 : 13;
    // the line's nodes by arc length, with a frame carried along it (e1 starts sideways)
    const nodeC: V3[] = [], nodeT: V3[] = [], nodeE1: V3[] = [], nodeE2: V3[] = [];
    let e1: V3 = [1, 0, 0];
    for (let k = 0; k <= M; k++) {
      const sA = LT * k / M; let i = 1; while (i < NS && arc[i] < sA) i++;
      const t = (sA - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1]), a0 = line[i - 1], a1 = line[i];
      const c: V3 = [lerp(a0[0], a1[0], t), lerp(a0[1], a1[1], t), lerp(a0[2], a1[2], t)], tg = norm([a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]]);
      const de = dot(e1, tg); e1 = norm([e1[0] - tg[0] * de, e1[1] - tg[1] * de, e1[2] - tg[2] * de]);
      nodeC.push(c); nodeT.push(tg); nodeE1.push(e1); nodeE2.push(cross(tg, e1));
    }
    const full = (sp.tailFull ?? 0.036) * hf.sx, r0 = 0.013 * hf.sx;
    // the radius down the tail: out of the tie to its fullest a fifth of the way down, drawing in to a third of that at the end
    const Rat = (u: number) => lerp(r0, full, smooth(0.0, 0.2, u)) * (1 - 0.66 * Math.pow(smooth(0.4, 1.0, u), 1.3));
    const n = Math.round(sp.tailCards * (hi ? 1 : 0.62)), nShell = Math.round(n * 0.5);
    for (let c = 0; c < n; c++) {
      const shell = c < nShell;
      const phi = shell ? (c + 0.5 * r.next()) / nShell * 6.283 : r.next() * 6.283, rho = shell ? 0.92 + 0.12 * r.next() : 0.25 + 0.6 * Math.sqrt(r.next());
      const len = shell ? 0.78 + 0.22 * r.next() : 0.66 + 0.34 * r.next();
      const fly = mess * (r.next() < 0.22 ? 0.35 + 0.5 * r.next() : 0.08 * r.next());   // (a loose lock stands off the tail toward its end)
      const wA = mess * (0.004 + 0.006 * r.next()) + 0.0015, wF = 24 + 14 * r.next(), wP = r.next() * 6.283, wP2 = r.next() * 6.283;
      const m = Math.max(4, Math.round(M * len)), base = pos.length / 3, u0 = r.next();
      const w0 = Math.max(0.0075, 6.283 * full / Math.max(6, nShell) * 2.1) * (0.8 + 0.4 * r.next());
      const cp = Math.cos(phi), sph = Math.sin(phi);
      for (let k = 0; k <= m; k++) {
        const u = len * k / m, fk = u * M, k0 = Math.min(M - 1, Math.floor(fk)), t = fk - k0;
        const cc: V3 = [lerp(nodeC[k0][0], nodeC[k0 + 1][0], t), lerp(nodeC[k0][1], nodeC[k0 + 1][1], t), lerp(nodeC[k0][2], nodeC[k0 + 1][2], t)];
        const a1: V3 = [lerp(nodeE1[k0][0], nodeE1[k0 + 1][0], t), lerp(nodeE1[k0][1], nodeE1[k0 + 1][1], t), lerp(nodeE1[k0][2], nodeE1[k0 + 1][2], t)];
        const a2: V3 = [lerp(nodeE2[k0][0], nodeE2[k0 + 1][0], t), lerp(nodeE2[k0][1], nodeE2[k0 + 1][1], t), lerp(nodeE2[k0][2], nodeE2[k0 + 1][2], t)];
        const R = Rat(u) * rho * (1 + fly * smooth(0.25, 1.0, u / len));
        const wv = wA * smooth(0.1, 0.4, u) * Math.sin(u * LT * wF + wP), wv2 = wA * 0.7 * smooth(0.1, 0.4, u) * Math.sin(u * LT * wF * 0.63 + wP2);
        const rd: V3 = norm([a1[0] * cp + a2[0] * sph, a1[1] * cp + a2[1] * sph, a1[2] * cp + a2[2] * sph]), tn: V3 = norm([-a1[0] * sph + a2[0] * cp, -a1[1] * sph + a2[1] * cp, -a1[2] * sph + a2[2] * cp]);
        let q: V3 = [cc[0] + rd[0] * (R + wv2) + tn[0] * wv, cc[1] + rd[1] * (R + wv2) + tn[1] * wv, cc[2] + rd[2] * (R + wv2) + tn[2] * wv];
        // clear of the neck, the back and the shoulders (further below the shoulders, where a jacket lies over the back)
        const cb = bodyD(q), clr = hf.toLocal(q)[1] < -0.2 ? 0.03 : 0.01;
        if (cb < clr) { const e = 0.001, g: V3 = norm([bodyD([q[0] + e, q[1], q[2]]) - cb, bodyD([q[0], q[1] + e, q[2]]) - cb, bodyD([q[0], q[1], q[2] + e]) - cb]); q = [q[0] + g[0] * (clr - cb), q[1] + g[1] * (clr - cb), q[2] + g[2] * (clr - cb)]; }
        const ww = 0.5 * w0 * (0.55 + 0.45 * smooth(0.0, 0.2, u)) * (1 - 0.45 * (k / m) ** 2);
        for (const sgn of [-1, 1]) {
          pos.push(q[0] + tn[0] * ww * sgn, q[1] + tn[1] * ww * sgn, q[2] + tn[2] * ww * sgn);
          uv.push(0.5 + 0.06 * (u0 - 0.5) + sgn * 0.27, 0.02 + 0.96 * (k / m));
          skin.push(hb.headW(q));
          const tg = nodeT[k0]; flowA.push(tg[0], tg[1], tg[2]);
        }
      }
      for (let k = 0; k < m; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  // (f6) loose locks over pulled-back hair: from the top and the sides of the head back along the hair's own run toward the tie,
  // each standing a few millimetres off the head and waving a little, so the head's outline is locks of hair
  if (sp.loose && (sp.tail || sp.bun)) {
    const hi = quality === 'high', lr = roots.filter((q) => { const l = sdf.hf.toLocal(q); return sdf.extra(l) > 0.03 && l[1] > -0.02; });
    const nL = lr.length > 20 ? Math.round(sp.loose * (hi ? 1 : 0.6)) : 0, lstep = 0.012;
    for (let c = 0; c < nL; c++) {
      let p = lr[Math.floor(r.next() * lr.length)].slice() as V3;
      const w = 0.007 + 0.006 * r.next(), proud = 0.0015 + 0.0045 * r.next(), ph = r.next() * 6.283, wA = 0.003 + 0.004 * r.next(), maxLen = 0.05 + 0.06 * r.next();
      const pts: { p: V3; s: V3; n: V3 }[] = [];
      for (let k = 0; k * lstep < maxLen; k++) {
        const f0 = sdf.eval(p[0], p[1], p[2], null, 0), nn = grad(p);
        const want = proud * Math.sin(Math.min(1, (k * lstep) / maxLen) * 3.14159) - 0.001;
        p = [p[0] + nn[0] * (want - f0), p[1] + nn[1] * (want - f0), p[2] + nn[2] * (want - f0)];
        let d = hb.flow(p); d = norm([d[0] - nn[0] * dot(d, nn), d[1] - nn[1] * dot(d, nn), d[2] - nn[2] * dot(d, nn)]);
        const sd = norm(cross(nn, d)), wv = wA * Math.cos(k * 0.9 + ph);
        pts.push({ p: p.slice() as V3, s: sd, n: nn });
        if (sdf.extra(sdf.hf.toLocal(p)) < 0.012) break;   // (it has reached the tie)
        p = [p[0] + d[0] * lstep + sd[0] * wv, p[1] + d[1] * lstep + sd[1] * wv, p[2] + d[2] * lstep + sd[2] * wv];
      }
      if (pts.length < 3) continue;
      const base = pos.length / 3, u0 = r.next(), m = pts.length;
      for (let k = 0; k < m; k++) {
        const t = k / (m - 1), q = pts[k], ww = 0.5 * w * Math.sin((0.12 + 0.88 * t) * 3.14159) ** 0.6;
        for (const sgn of [-1, 1]) {
          pos.push(q.p[0] + q.s[0] * ww * sgn, q.p[1] + q.s[1] * ww * sgn, q.p[2] + q.s[2] * ww * sgn);
          uv.push(0.5 + 0.06 * (u0 - 0.5) + sgn * 0.25, 0.3 + 0.62 * t);   // (rooted in the hair: the lock texture's full part, thinning toward its end)
          skin.push(hb.headW(q.p));
          const f = hb.flow(q.p); flowA.push(f[0], f[1], f[2]);
        }
      }
      for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  // (f6) face-framing wisps: from the temple's hairline down in front of the ear, each a few fine cards of loose strands crossed
  // round the wisp's own line (so it has no flat side from the front or in profile), hanging free of the cheek with a soft wave
  if (sp.wisps) {
    const hf = sdf.hf, H = sdf.H, skinD = (q: V3) => H.eval(q[0], q[1], q[2], null, 0), hi = quality === 'high';
    const WL = sp.wispLen ?? 0.1;
    for (const sg of [1, -1]) for (let j = 0; j < sp.wisps; j++) {
      const fj = sp.wisps > 1 ? j / (sp.wisps - 1) : 0;
      const x0 = 0.05 + 0.012 * fj + 0.003 * r.next(), y0 = 0.058 - 0.022 * fj, z0 = -0.004 - 0.022 * fj - 0.004 * r.next();
      const L = WL * (1 - 0.3 * fj) * (0.85 + 0.3 * r.next()), ph = r.next() * 6.28, amp = 0.004 + 0.005 * r.next();
      const m = hi ? 18 : 10, ctr: V3[] = [];
      for (let k = 0; k <= m; k++) {
        const t = k / m, wave = Math.sin(t * 6.5 + ph) * amp * t;
        // down from the temple, bowing out past the cheekbone and swinging a little forward, then hanging straight
        let q = hf.toBody([sg * (x0 + 0.012 * Math.sin(Math.min(1, t * 1.5) * 1.5708) + 0.6 * wave), y0 - L * t, z0 + 0.01 * Math.sin(t * 2.6) + wave]);
        const want = 0.004 + 0.006 * Math.sin(Math.min(1, t * 1.3) * 3.14159) + 0.004 * t;
        for (let it = 0; it < 4; it++) { const f = skinD(q); if (f >= want) break; const e = 0.001, g: V3 = norm([skinD([q[0] + e, q[1], q[2]]) - f, skinD([q[0], q[1] + e, q[2]]) - f, skinD([q[0], q[1], q[2] + e]) - f]); q = [q[0] + g[0] * (want - f), q[1] + g[1] * (want - f), q[2] + g[2] * (want - f)]; }
        ctr.push(q);
      }
      // (the pushes off the skin leave kinks: the line is smoothed, its root kept at the hairline)
      for (let pass = 0; pass < 4; pass++) for (let k = 1; k < m; k++) for (let a = 0; a < 3; a++) ctr[k][a] = 0.25 * ctr[k - 1][a] + 0.5 * ctr[k][a] + 0.25 * ctr[k + 1][a];
      const nCr = 2;
      for (let cr = 0; cr < nCr; cr++) {
        const base = pos.length / 3, u0 = r.next(), an = sg * (0.5 + cr * 1.5708) + 0.3 * (r.next() - 0.5), w0 = (cr === 0 ? 0.0085 : 0.006) * (0.85 + 0.3 * r.next());
        const wd: V3 = [Math.cos(an), 0, Math.sin(an)];
        for (let k = 0; k <= m; k++) {
          const t = k / m, ww = w0 * 0.5 * (0.45 + 0.55 * smooth(0.0, 0.2, t)) * (1 - 0.7 * t * t), q = ctr[k];
          const fl: V3 = norm(k < m ? [ctr[k + 1][0] - q[0], ctr[k + 1][1] - q[1], ctr[k + 1][2] - q[2]] : [q[0] - ctr[k - 1][0], q[1] - ctr[k - 1][1], q[2] - ctr[k - 1][2]]);
          for (const s2 of [-1, 1]) {
            pos.push(q[0] + wd[0] * ww * s2, q[1], q[2] + wd[2] * ww * s2);
            uv.push(0.5 + 0.06 * (u0 - 0.5) + s2 * 0.27, 0.03 + 0.95 * t); skin.push([1, 0, 0]);   // (the lock's feathered sides: loose strands at its edges)
            flowA.push(fl[0], fl[1], fl[2]);
          }
        }
        for (let k = 0; k < m; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
    }
  }
  // (f6, 2026-11-30) coils: ringlet clumps. Each is a lock of hair wound as a spring: a ribbon of strands, its width along the
  // spring's axis and its face turned out, two to four turns 13 to 18 mm across with the cap's dark mass showing between the
  // turns. They are spread evenly over the mass (no bare patch of it between them), lie on it in every direction, half sunk
  // in it so a curl comes out of the hair and goes back in, and along the hairline they hang: over the forehead (following
  // its surface a few millimetres off the skin), beside the temples, over the ear tops and at the nape, so the edge of the
  // hair is curls and not a cut. Per vertex: aTint.x the share of the lighter colour (the outer turn of each coil, more on
  // some locks than others: chestnut highlights), aTint.y the tone (the inner turns and the roots darker)
  const tint: number[] = [], coilN: number[] = [], coilFrom = pos.length;
  if (sp.coils) {
    while (tint.length < (pos.length / 3) * 2) tint.push(0, 1);
    const H = sdf.H, hf = sdf.hf, hi = quality === 'high';
    const skinD = (q: V3) => H.eval(q[0], q[1], q[2], null, 0);
    const capD = (q: V3) => sdf.eval(q[0], q[1], q[2], null, 0);
    const gradOf = (fn: (q: V3) => number, q: V3, f0: number): V3 => { const e = 0.001; return norm([fn([q[0] + e, q[1], q[2]]) - f0, fn([q[0], q[1] + e, q[2]]) - f0, fn([q[0], q[1], q[2] + e]) - f0]); };
    const spaced = (src: V3[], n: number, dmin: number): V3[] => {
      const out: V3[] = [];
      for (let tries = 0; tries < n * 40 && out.length < n && src.length; tries++) {
        const q = src[Math.floor(r.next() * src.length)];
        let ok = true;
        for (const o of out) if ((o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2 + (o[2] - q[2]) ** 2 < dmin * dmin) { ok = false; break; }
        if (ok) out.push(q);
      }
      return out;
    };
    const nAll = Math.round(sp.coils * (hi ? 1 : 0.6)), nEdge = Math.round(nAll * 0.27);
    const spt = hi ? 12 : 8;   // segments a turn
    const coil = (p0: V3, d0: V3, L: number, rad0: number, pitch: number, lift: number, light: number, sweep: number, wide = 0) => {
      // the axis: a node every 6 mm, on the mass at its own height over the cap's surface, past the hairline hanging off the skin
      const nN = Math.max(3, Math.ceil(L / 0.006) + 1), ds = L / (nN - 1);
      const axC: V3[] = [], axD: V3[] = [], axN: V3[] = [];
      let c = p0.slice() as V3, d = d0, hung = false;
      for (let k = 0; k < nN; k++) {
        const t = k / (nN - 1), radK = rad0 * (1 - 0.3 * t * t);
        if (!hung && sdf.keep(c[0], c[1], c[2]) > 0.003) hung = true;
        let n: V3;
        if (!hung) { const f = capD(c); n = gradOf(capD, c, f); const want = lift * radK; c = [c[0] + n[0] * (want - f), c[1] + n[1] * (want - f), c[2] + n[2] * (want - f)]; }
        else { const f = skinD(c); n = gradOf(skinD, c, f); const want = radK + 0.0035; if (f < want) c = [c[0] + n[0] * (want - f), c[1] + n[1] * (want - f), c[2] + n[2] * (want - f)]; }
        const dn = dot(d, n); d = norm([d[0] - n[0] * dn, d[1] - n[1] * dn, d[2] - n[2] * dn]);
        axC.push(c.slice() as V3); axD.push(d); axN.push(n);
        // the next node: on along the lock, pulled down a little (more once it hangs), swept a little to one side
        const g = hung ? 0.55 : 0.16;
        d = norm([d[0] + sweep * 0.12, d[1] - g, d[2] + (hung ? 0.0 : 0.0)]);
        c = [c[0] + d[0] * ds, c[1] + d[1] * ds, c[2] + d[2] * ds];
      }
      const turns = L / pitch, seg = Math.max(10, Math.round(turns * spt)), sense = r.next() < 0.5 ? -1 : 1, ph0 = r.next() * 6.283;
      const w = Math.min(pitch * 0.7, wide || 0.0072 + 0.003 * r.next()), base = pos.length / 3, u0 = r.next();
      for (let j = 0; j <= seg; j++) {
        const t = j / seg, fk = t * (nN - 1), k0 = Math.min(nN - 2, Math.floor(fk)), u = fk - k0;
        const cc: V3 = [lerp(axC[k0][0], axC[k0 + 1][0], u), lerp(axC[k0][1], axC[k0 + 1][1], u), lerp(axC[k0][2], axC[k0 + 1][2], u)];
        const dd = norm([lerp(axD[k0][0], axD[k0 + 1][0], u), lerp(axD[k0][1], axD[k0 + 1][1], u), lerp(axD[k0][2], axD[k0 + 1][2], u)]);
        const nn0: V3 = [lerp(axN[k0][0], axN[k0 + 1][0], u), lerp(axN[k0][1], axN[k0 + 1][1], u), lerp(axN[k0][2], axN[k0 + 1][2], u)], dnn = dot(nn0, dd);
        const e1 = norm([nn0[0] - dd[0] * dnn, nn0[1] - dd[1] * dnn, nn0[2] - dd[2] * dnn]), e2 = cross(dd, e1);
        const a = ph0 + sense * 6.283 * turns * t, ca = Math.cos(a), sa = Math.sin(a);
        // (the lock comes out of the mass at its root and winds a little tighter toward its end)
        const rad = rad0 * (1 - 0.3 * t * t) * smooth(0.0, 0.1, t + 0.02);
        const rd: V3 = [e1[0] * ca + e2[0] * sa, e1[1] * ca + e2[1] * sa, e1[2] * ca + e2[2] * sa];
        let q: V3 = [cc[0] + rd[0] * rad, cc[1] + rd[1] * rad, cc[2] + rd[2] * rad];
        const dS = skinD(q);
        if (dS < 0.0025) { const g = gradOf(skinD, q, dS); q = [q[0] + g[0] * (0.0025 - dS), q[1] + g[1] * (0.0025 - dS), q[2] + g[2] * (0.0025 - dS)]; }
        const ww = 0.5 * w * (0.7 + 0.3 * smooth(0.0, 0.15, t)) * (1 - 0.38 * smooth(0.78, 1.0, t));
        const wd = norm([dd[0] + rd[0] * 0.18, dd[1] + rd[1] * 0.18, dd[2] + rd[2] * 0.18]);
        const crest = smooth(-0.35, 0.85, ca);   // 1 on the turn's outer side (away from the head), 0 on the side against the mass
        const tx = clamp(light * (0.12 + 0.88 * crest) * (0.45 + 0.55 * smooth(0.05, 0.5, t))), ty = lerp(hung ? 0.72 : 0.5, 1.1, crest) * (0.72 + 0.28 * smooth(0.0, 0.3, t)) * (hung ? 1.25 : 1);   // (a hanging lock is in the mass's shade: a little lighter, so it reads as hair and not as a black spring)
        for (const sgn of [-1, 1]) {
          pos.push(q[0] + wd[0] * ww * sgn, q[1] + wd[1] * ww * sgn, q[2] + wd[2] * ww * sgn);
          uv.push(0.5 + 0.04 * (u0 - 0.5) + sgn * 0.19, 0.03 + 0.74 * t);
          skin.push(hb.headW(q));
          flowA.push(sense * (-sa * e1[0] + ca * e2[0]), sense * (-sa * e1[1] + ca * e2[1]), sense * (-sa * e1[2] + ca * e2[2]));
          tint.push(tx, ty);
          // (the normal leans along the axis at the ribbon's two edges: the lock shades as a round bundle of hair, not as a flat tape)
          const nq = norm([rd[0] + dd[0] * 0.85 * sgn, rd[1] + dd[1] * 0.85 * sgn, rd[2] + dd[2] * 0.85 * sgn]);
          coilN.push(nq[0], nq[1], nq[2]);
        }
      }
      // (the ribbon's front face is its outer one, whichever way it winds: the material shades the inner face darker)
      for (let j = 0; j < seg; j++) { const a = base + j * 2; if (sense > 0) idx.push(a, a + 3, a + 1, a, a + 2, a + 3); else idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    };
    // over the mass: evenly spread, heading every way round the hair's own fall
    for (const p0 of spaced(roots, nAll - nEdge, hi ? 0.0135 : 0.017)) {
      const f0 = capD(p0), n = gradOf(capD, p0, f0), fl = hb.flow(p0), th = (r.next() - 0.5) * 2.6, dn = dot(fl, n);
      const t1 = norm([fl[0] - n[0] * dn, fl[1] - n[1] * dn, fl[2] - n[2] * dn]), t2 = cross(n, t1), ct = Math.cos(th), st = Math.sin(th);
      // (loose curls: a turn and a half to nearly three, 15 to 23 mm across, the turns well apart)
      const pitch = 0.0125 + 0.007 * r.next();
      coil(p0, [t1[0] * ct + t2[0] * st, t1[1] * ct + t2[1] * st, t1[2] * ct + t2[2] * st], pitch * (1.4 + 1.3 * r.next()), 0.0074 + 0.004 * r.next(), pitch, 0.25 + 0.55 * r.next(), r.next() < 0.28 ? 0.7 + 0.3 * r.next() : 0.12 + 0.3 * r.next(), (r.next() - 0.5) * 2);
    }
    // over the forehead: a second row, rooted one to three centimetres up from the hairline and tumbling forward over it, so
    // the edge of the hair across the forehead is under curls nearly everywhere (it showed as a level line between them)
    for (const p0 of spaced(roots.filter((q) => { const l = hf.toLocal(q); if (l[2] < -0.05) return false; const se = sdf.softEdge(q[0], q[1], q[2], 0.03); return se > 0.3 && se < 0.95; }), Math.round(nAll * 0.07), hi ? 0.012 : 0.015)) {
      const l0 = hf.toLocal(p0), f0 = capD(p0), n = gradOf(capD, p0, f0), pitch = 0.018 + 0.008 * r.next();
      coil(p0, norm([0.5 * (r.next() - 0.5) + 0.25 * Math.sign(l0[0]), -0.75, 0.6 + n[2] * 0.2]), pitch * (1.0 + 0.7 * r.next()), 0.008 + 0.004 * r.next(), pitch, 0.5 + 0.4 * r.next(), r.next() < 0.3 ? 0.75 + 0.25 * r.next() : 0.25 + 0.3 * r.next(), (r.next() - 0.4) * 2 * Math.sign(l0[0] + 0.012), 0.0095 + 0.003 * r.next());
    }
    // along the hairline: hanging locks (shorter in front of the ears: sideburn curls, not a curtain)
    for (const p0 of spaced(edgeRoots, nEdge, hi ? 0.011 : 0.014)) {
      const l0 = hf.toLocal(p0), front = l0[2] > -0.035, sideburn = l0[1] < 0.0 && l0[2] > -0.07;
      const f0 = capD(p0), n = gradOf(capD, p0, f0), fl = hb.flow(p0);
      // (big loose locks, a turn and a bit to two: C and S shapes over the forehead, not corkscrews)
      const pitch = front ? 0.018 + 0.008 * r.next() : 0.015 + 0.007 * r.next();
      const d0 = norm([fl[0] * 0.6 + (front ? 0 : n[0] * 0.3), fl[1] * 0.6 - 0.6, fl[2] * 0.6 + (front ? 0.25 : n[2] * 0.3)]);
      coil(p0, d0, pitch * (sideburn ? 0.9 + 0.5 * r.next() : front ? 0.85 + 0.65 * r.next() : 1.2 + 0.8 * r.next()), 0.0078 + 0.004 * r.next(), pitch, 0.4 + 0.4 * r.next(), r.next() < 0.3 ? 0.75 + 0.25 * r.next() : 0.22 + 0.3 * r.next(), (r.next() - 0.35) * 2 * (front ? Math.sign(l0[0] + 0.012) : 0.4), 0.0092 + 0.003 * r.next());
    }
  }
  // loose strands framing the face (updos): from the temples down past the cheekbones toward the jaw
  if (sp.framing && sp.wisp && sp.line) {
    // (repair 2026-11-16) face-framing locks: two each side, grown from the hairline at the temple and falling in front of the
    // ear to the cheekbone and the jaw, each a pair of crossed ribbons of dense hair so it reads as a lock from the front and
    // from the side. (They were three hair-thin cards each, which read as scratches across the cheek in profile.)
    const hf = sdf.hf, H = sdf.H, skinD = (q: V3) => H.eval(q[0], q[1], q[2], null, 0);
    for (const sg of [1, -1]) for (let j = 0; j < 2; j++) {
      // (cast fx5 r1) further back and shorter: from the temple's hairline down beside the ear to the cheekbone, not across the
      // cheek (in profile the longer locks crossed it as scratches)
      const x0 = 0.052 + 0.006 * j, y0 = 0.056 - 0.012 * j, z0 = -0.014 - 0.018 * j - 0.004 * r.next();
      const L = (j === 0 ? 0.075 : 0.06) * (0.92 + 0.16 * r.next()), ph = r.next() * 6.28, amp = 0.004 + 0.002 * r.next(), w0 = sp.wisp * (j === 0 ? 1.5 : 1.2);
      const m = 16, ctr: V3[] = [];
      for (let k = 0; k < m; k++) {
        const t = k / (m - 1), wave = Math.sin(t * 5.5 + ph) * amp * t;
        // out and down from the temple, bowing away from the face at the cheekbone and coming back in toward the jaw
        let q = hf.toBody([sg * (x0 + 0.02 * Math.sin(t * 2.4) * (1 - 0.3 * t) + 0.5 * wave), y0 - L * t, z0 - 0.018 * t + 0.012 * Math.sin(t * 2.8) + wave]);
        const want = 0.0025 + 0.008 * Math.sin(Math.min(1, t * 1.4) * 3.14159) + 0.003 * t;
        for (let it = 0; it < 4; it++) { const f = skinD(q); if (f >= want) break; const e = 0.001, g: V3 = norm([skinD([q[0] + e, q[1], q[2]]) - f, skinD([q[0], q[1] + e, q[2]]) - f, skinD([q[0], q[1], q[2] + e]) - f]); q = [q[0] + g[0] * (want - f), q[1] + g[1] * (want - f), q[2] + g[2] * (want - f)]; }
        ctr.push(q);
      }
      for (const cr of [0, 1]) {
        const base = pos.length / 3, u0 = r.next();
        const wd: V3 = cr === 0 ? [sg * 0.45, 0, 0.89] : [sg * 0.89, 0, -0.45];
        for (let k = 0; k < m; k++) {
          const t = k / (m - 1), ww = w0 * 0.5 * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6 + 0.25) * 1.5708)) * (1 - 0.55 * t * t), q = ctr[k];
          const fl: V3 = norm(k < m - 1 ? [ctr[k + 1][0] - q[0], ctr[k + 1][1] - q[1], ctr[k + 1][2] - q[2]] : [q[0] - ctr[k - 1][0], q[1] - ctr[k - 1][1], q[2] - ctr[k - 1][2]]);
          for (const s2 of [-1, 1]) {
            pos.push(q[0] + wd[0] * ww * s2, q[1], q[2] + wd[2] * ww * s2);
            uv.push(0.5 + 0.06 * (u0 - 0.5) + s2 * 0.26, 0.02 + 0.96 * t); skin.push([1, 0, 0]);
            flowA.push(fl[0], fl[1], fl[2]);
          }
        }
        for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
    }
  } else if (sp.framing) {
    const hf = sdf.hf;
    for (const sg of [1, -1]) for (let j = 0; j < (quality === 'high' ? 4 : 2); j++) {
      const x0 = 0.054 + 0.01 * r.next(), y0 = 0.034 + 0.014 * r.next(), z0 = (sp.wisp ? -0.022 : -0.002) - 0.02 * r.next();   // (wisps: from the temple's hairline, beside the face, not across the cheek)
      const L = 0.1 + 0.07 * r.next(), ph = r.next() * 6.28, amp = 0.004 + 0.003 * r.next();
      for (let c = 0; c < (quality === 'high' ? 3 : 2); c++) {
        const m = 12, base = pos.length / 3, u0 = r.next(), w = sp.wisp ? sp.wisp * (0.7 + 0.6 * r.next()) : 0.011 + 0.005 * r.next(), dx = (c - 1) * (sp.wisp ? 0.006 : 0.003), dz = (r.next() - 0.5) * 0.004;   // (wisp: thin locks, further apart)
        for (let k = 0; k < m; k++) {
          const t = k / (m - 1), wave = Math.sin(t * 7 + ph + c * 0.8) * amp * t;
          // falls from the temple, curving forward round the cheekbone, the ends lifting off the skin
          const l: V3 = [sg * (x0 + dx + 0.006 * t + wave), y0 - L * t, z0 + dz + 0.016 * Math.sin(t * 2.6) + 0.006 * t];
          for (const s2 of [-1, 1]) {
            const ww = w * 0.5 * (1 - 0.6 * t) * s2;
            // the card's width runs forward and out (seen from the front it reads as a lock, not an edge)
            let q = hf.toBody([l[0] + sg * ww * 0.55, l[1], l[2] + ww * 0.85]);
            const want = 0.002 + 0.006 * t;
            for (let it = 0; it < 3; it++) { const f = sdf.eval(q[0], q[1], q[2], null, 0); if (f >= want) break; const g = grad(q); q = [q[0] + g[0] * (want - f), q[1] + g[1] * (want - f), q[2] + g[2] * (want - f)]; }
            pos.push(q[0], q[1], q[2]); uv.push(u0 + (s2 > 0 ? 0.14 : 0), t * 0.9); skin.push([1, 0, 0]);
            flowA.push(0, -1, 0);
          }
        }
        for (let k = 0; k < m - 1; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      }
    }
  }
  // (f6) aTint only when a style grows coils (two numbers a vertex); every other style returns exactly what it did
  if (sp.coils) { while (tint.length < (pos.length / 3) * 2) tint.push(0, 1); return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx, skin, flow: new Float32Array(flowA), tint: new Float32Array(tint), ...(coilFrom === 0 && coilN.length === pos.length ? { nrm: new Float32Array(coilN) } : {}) }; }   // (the locks' own normals when the coils are the style's only cards)
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx, skin, flow: new Float32Array(flowA) };
}

/** the cap's material: hair colour with streaks along the flow and Kajiya-Kay highlights along it */
export function hairCapMaterial(look: Look, quality: Quality, sp?: HairSpec, skull?: V3, tieB?: V3, partB?: V3) {
  // (fifth pass) ring: ringlet clumps, each wound with its own strands; soft: a feathered edge. Both unset (every style but
  // the ones that ask): the material and its program are exactly the earlier ones
  const ring = !!sp?.ring, soft = !!sp?.soft, tie = soft && !ring && !!tieB;   // (tie: pulled-back hair's strands run as rays from the tie)
  // (cast r2) flowing feathered hair with `layers` (Chadaline): a calmer, lower-contrast sheen and the parting as a narrow line
  // of scalp (partB: a body point on it). Unset (every other style): the program is the earlier one
  const calm = soft && !ring && sp?.hang != null && !!sp?.layers;
  // (f6) under coiled locks the cap is a dark, quiet under-mass: its tone down, its lighter tips and its gloss mostly off, and
  // its cut at the hairline in the skin's own soft gradient. Unset: the program is the earlier one
  const coil = ring && !!sp?.coils, massT = (sp?.coilMass ?? 0.6).toFixed(3);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, alphaTest: soft ? 0.3 : 0.5, envMapIntensity: 0.35 });
  // (repair 2026-11-16: the feathered edge is no longer alpha-to-coverage. Its coverage dither drew the hairline as a band of
  // black speckle over the forehead. The edge is now cut once, on strand-shaped noise, where the hair has already faded
  // into the colour of the scalp under thin hair (uScalp): the fade is in the colour, so no dark pixel sits at the hairline)
  // (repair 2026-11-16, flowing feathered hair) both faces drawn: the fall stands off the head beside the temples, and from 45 degrees its far inner face was culled,
  // so the background showed through a loop of hair there
  if (soft && quality === 'high') { m.alphaToCoverage = true; m.alphaTest = 0.002; }   // (cast r2: the cut's alpha is sharpened in the shader, below)
  if (soft && !ring && sp?.hang != null) { m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; }   // (the shadow pass as a one-sided material's: both faces in it striped the hair with its own shadow)
  const u = { uCol: { value: new THREE.Color(look.hairColor) }, uGrey: { value: look.grey }, uGreyCol: { value: new THREE.Color(0xc4c0b8) }, uCurl: { value: look.hair === 'curlsMedium' || look.hair === 'curlsUnderCap' ? 2 : look.hair === 'curly' ? 1 : 0 },   // (2: the pack's big curls, graphics pass 2026-11-15)
    // (pack) lighter streaks toward the ends; uTip 0 (no hairTips): one colour, exactly as before
    uTipCol: { value: new THREE.Color(look.hairTips ?? look.hairColor) }, uTip: { value: look.hairTips != null ? 1 : 0 },
    uSkull: { value: new THREE.Vector3(...(skull ?? [0, 0, 0])) },
    // (cast fx5 r1) uScalp: the colour the skin's soft hairline has reached where the cap is cut, so the cut shows no rim
    // (cast r2, calm: nearer the hair, so the feathered edge where a side parting's hair crosses the temple is no pale flap)
    uScalp: { value: ring && !coil ? new THREE.Color(look.skin).lerp(new THREE.Color(look.hairColor), 0.6) : new THREE.Color(look.skin).multiplyScalar(0.82).lerp(new THREE.Color(look.hairColor).multiplyScalar(0.75), coil ? 0.66 : calm ? 0.58 : 0.42) }, uTie: { value: new THREE.Vector3(...(tieB ?? [0, 0, 0])) }, uPart: { value: new THREE.Vector3(...(partB ?? [0, 0, 0])) } };
  m.customProgramCacheKey = () => 'haircap-' + quality + (ring ? '-ring' : '') + (soft ? '-soft' : '') + (tie ? '-tie2' : '') + (soft && !ring && sp?.hang != null ? '-hang' : '') + (calm ? '-calm' : '') + (coil ? '-coil' + massT : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest; attribute vec3 aFlow; attribute float aAo; attribute float aEdge;\nvarying vec3 vRest; varying vec3 vFlowR; varying vec3 vFlowV; varying float vAo; varying float vEdge; varying float vTip;' + (ring ? '\nattribute vec4 aRing; varying vec4 vRing; varying vec3 vRingV;' : ''))
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
vec3 flowO = aFlow;
#ifdef USE_SKINNING
flowO = ( skinMatrix * vec4( aFlow, 0.0 ) ).xyz;
#endif
vFlowV = normalize( normalMatrix * flowO ); vFlowR = aFlow; vRest = aRest; vAo = fract(aAo * 0.5) * 2.0; vTip = floor(aAo * 0.5) / 100.0; vEdge = aEdge;${ring ? `
vec3 ringO = aRing.xyz;
#ifdef USE_SKINNING
ringO = ( skinMatrix * vec4( aRing.xyz, 0.0 ) ).xyz;
#endif
vRing = aRing; vRingV = normalMatrix * ringO;` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying vec3 vFlowR; varying vec3 vFlowV; varying float vAo; varying float vEdge; varying float vTip;\nuniform vec3 uCol; uniform float uGrey; uniform vec3 uGreyCol; uniform float uCurl; uniform vec3 uTipCol; uniform float uTip;\nfloat gS1 = 0.5, gS3 = 0.5;${ring ? '\nvarying vec4 vRing; varying vec3 vRingV; uniform vec3 uSkull; float gBand = 0.5;' : soft ? '\nuniform vec3 uSkull;' : ''}${soft ? '\nuniform vec3 uScalp; uniform vec3 uTie; float gFull = 1.0;' : ''}${calm ? '\nuniform vec3 uPart; float gLine = 0.0;' : ''}\n${NOISE}`)
      .replace('#include <lights_physical_pars_fragment>', hairLights(0.7))   // 1.3 summed over a patio's many string lights into a pale sheen
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 hp = ${soft && !ring ? '(vRest - uSkull)' : 'vRest'} * 1000.0, f = normalize(vFlowR);   // (a feathered style: millimetres from the skull's centre, so the streaks' noise does not swirl where the flow turns)
// (big curls, uCurl 2) the strands wind: the streaks' direction swirls from clump to clump instead of running straight
if (uCurl > 1.5) f = normalize(f + 3.0 * (vec3(vnoise(hp * 0.035 + 3.0), vnoise(hp * 0.035 + 11.0), vnoise(hp * 0.035 + 19.0)) - 0.5));
vec3 q = hp - f * dot(hp, f) * 0.97;          // squash the noise along the flow: streaks
${tie ? `// (repair 2026-11-16, pulled-back hair) the strands run over the head to the tie: the noise by the angle round the axis through the tie, a little by
// the distance from it, so the streaks run true from the hairline to the tie and down the tail (squashed noise blotched where
// the flow converges)
vec3 trq = vRest - uTie, ta = normalize(uTie - uSkull), tb1 = normalize(cross(ta, vec3(1.0, 0.0, 0.0))), tb2 = cross(ta, tb1);
vec3 tvp = trq - ta * dot(trq, ta);
float tph = atan(dot(tvp, tb2), dot(tvp, tb1));   // the angle round the axis through the tie: constant along a strand
q = vec3(cos(tph), sin(tph), 0.0) * 60.0 + vec3(0.0, 0.0, 14.0 * length(trq));
` : ''}float s1 = vnoise(q * 1.1), s2 = vnoise(q * 0.35 + 4.0), s3 = vnoise(q * 3.0 + 9.0);
float strand = 0.4 + 0.45 * s1 + 0.3 * s2 + 0.2 * s3;${soft && !ring ? `
// (repair 2026-11-16, a feathered style) strands finer than a pixel take their mean, so the hair does not glitter at head
// distance; broad locks a few millimetres wide carry the tone instead
float fwq = length(fwidth(q));
s1 = mix(s1, 0.5, smoothstep(0.3, 0.9, fwq * 1.1)); s3 = mix(s3, 0.5, smoothstep(0.25, 0.7, fwq * 3.0));
float lk = vnoise(q * 0.16 + 21.0), lk2 = vnoise(q * 0.07 + 33.0);
s2 = mix(s2, 0.5 + 0.9 * (lk - 0.5) + 0.5 * (lk2 - 0.5), 0.75);
strand = 0.5 + 0.26 * s1 + 0.42 * s2 + 0.12 * s3;${calm ? `
strand = 0.68 + 0.16 * s1 + 0.22 * s2 + 0.06 * s3;   // (cast r2: a calmer tone; the deep locks' contrast read as wood grain)` : ''}` : ''}${ring ? `
// (ringlets) the clump's strands wind round its own axis: locks a few millimetres wide as lit crests and shaded troughs, turn
// on turn out from the axis (the turns wobble, so they read as loose curls, not as targets), fine strands running with them
vec3 fe = normalize(vFlowR), qe = hp - fe * dot(hp, fe) * 0.985;   // (the edge is cut on the falling strands, below: long fine streaks down the hair's own fall)
float eS1 = vnoise(qe * 0.55 + 2.0), eS3 = vnoise(qe * 1.3 + 9.0);
float rr = length(vRing.xyz) * 1000.0, wob = vnoise(hp * 0.06 + vRing.w * 31.0), wob2 = vnoise(hp * 0.022 + 7.0);
// (a spiral, not rings: the angle round the clump's axis, in the head's own frame so it never swims)
vec3 rn = normalize(vRest - uSkull), rb1 = normalize(cross(rn, vec3(0.0, -0.8, 0.6))), rb2 = cross(rn, rb1);
float rth = atan(dot(vRing.xyz, rb2), dot(vRing.xyz, rb1)) * (vRing.w > 0.5 ? 1.0 : -1.0);
float turn = rr * 0.62 + rth + 6.5 * wob + 4.0 * wob2 + 6.28 * vRing.w;
float band = 0.5 + 0.5 * sin(turn);
float fwr = fwidth(turn) * 2.6;
s1 = mix(vnoise(vec3(turn * 2.6, vRing.w * 50.0, 0.3)), 0.5, smoothstep(0.6, 1.6, fwr));
s3 = mix(vnoise(vec3(turn * 6.5, 3.0, vRing.w * 80.0)), 0.5, smoothstep(0.25, 0.7, fwr));
band = mix(band, 0.5, smoothstep(1.2, 2.6, fwidth(turn)));
s2 = band; gBand = band;
strand = 0.42 + 0.42 * band + 0.22 * s1 + 0.14 * s3;` : ''}
gS1 = s1; gS3 = s3;
float big = step(1.5, uCurl);
// (big curls: the curls' outer turns, where the baked occlusion is open, carry the lighter tips)
vec3 c = mix(uCol, uTipCol, clamp(uTip * (smoothstep(0.42, 0.8, s2) * (0.35 + 0.65 * s1) + big * 0.5 * vTip * (0.3 + 0.7 * s1))${soft && !ring && sp?.hang != null ? ' * (0.3 + 0.7 * smoothstep(uSkull.y - 0.02, uSkull.y - 0.2, vRest.y))' : ''}${calm ? ' * 0.35' : tie ? ' * 0.6' : ''}, 0.0, 1.0)) * strand;   // (a feathered style: the lighter ends are on the lengths, none on the crown, where they drew a wood grain)
// greying (2026-11-12): fine grey strands, the noise at strand scale along the flow, softened at its threshold, and
// their mean share where they are smaller than a pixel. (A hard step on a coarse noise drew 3 mm black and white
// patches: a zebra at close range and a speckle at game distance.) With no grey it adds nothing, as before
float gn = vnoise(q * 2.6 + 17.0);
float gSel = smoothstep(1.0 - uGrey - 0.12, 1.0 - uGrey + 0.12, gn);
gSel = mix(gSel, uGrey, smoothstep(0.35, 1.2, length(fwidth(q * 2.6))));
c = mix(c, uGreyCol * (0.75 + 0.3 * s1), gSel * step(0.001, uGrey));
c *= mix(0.55 + 0.45 * vAo, 0.32 + 0.68 * smoothstep(0.3, 1.0, vAo), big);   // (big curls: deep shade between the clumps)${ring ? `
// (ringlets: the lighter tips on the clumps' crowns, on the locks' lit crests; shade in the creases, soft, and none at the
// feathered edge, where the baked occlusion drew a black rim under the fringe)
c = mix(uCol, uTipCol, clamp(uTip * smoothstep(0.2, 0.7, vTip) * (0.25 + 0.85 * band) * (0.6 + 0.4 * s1), 0.0, 1.0)) * strand * 1.15;
c *= mix(1.0, 0.36 + 0.64 * smoothstep(0.2, 0.95, vAo), smoothstep(0.1, 0.8, vEdge));${coil ? `
// (f6) the under-mass: the coiled locks over it carry the curls and the highlights
c = mix(c, uCol * (0.75 + 0.35 * band), 0.7) * ${massT};` : ''}` : ''}
diffuseColor.rgb = c;
// the hairline: thinning strands, cut on strand-shaped noise (a hard edge in streaks, not a dither) and lighter
// where the hair is thin over the skin
float thinH = smoothstep(0.0, 0.7, vEdge);
c *= mix(${soft && !ring ? '1.0' : '1.35'}, 1.0, thinH);   // (a feathered style: no lighter rim at the cut, cast fx5 r1)
diffuseColor.rgb = c;
diffuseColor.a = vEdge * 1.5 - 0.2 + mix(0.6 * (s1 - 0.5) + 0.45 * (s3 - 0.5), 0.9 * (vnoise(hp * 0.1 + 5.0) - 0.5), big);   // (big curls: the edge in locks, not in single strands)${ring ? `
float eN = 0.5 * (eS1 - 0.5) + 0.3 * (eS3 - 0.5) + 0.3 * (vnoise(hp * 0.13 + 5.0) - 0.5) + 0.7 * (vnoise(hp * 0.055 + 13.0) - 0.5);
eN *= 1.0 - smoothstep(0.1, 0.4, fwidth(eN));   // (cast r2) strands finer than a pixel: their mean, a clean ramp (by day at a metre the cut on them was a speckled band over Chad's forehead)
diffuseColor.a = vEdge * 1.45 - 0.22 + eN;   // (ringlets: the edge thins out in fine falling strands over a centimetre and more)` : soft ? `
float eN = ${calm ? '0.5' : '1.0'} * (0.3 * (vnoise(q * 0.5 + 2.0) - 0.5) + 0.18 * (vnoise(q * 1.2 + 9.0) - 0.5));   // (calm: a smoother hairline, not a jagged cut)
eN *= 1.0 - smoothstep(0.1, 0.4, fwidth(eN));   // (cast r2) strands finer than a pixel: their mean, a clean ramp, no speckle
diffuseColor.a = vEdge * 1.7 - 0.25 + eN;   // (a feathered edge: fine strands over a wide ramp)` : ''}${soft ? `
// (repair 2026-11-16) the fade is in the colour: from the cut (alpha 0.3, where the hair is the scalp's own colour under thin
// hair) to the full hair over the ramp, the baked shade and the gloss coming in with it
gFull = smoothstep(0.3, 1.0, diffuseColor.a);${ring ? '' : '\ngFull = max(gFull, smoothstep(0.92, 1.0, vTip));   // (vTip: 1 on hanging hair and tails, whose ends keep the hair\'s colour; the fade to the scalp is the hairline\'s only)'}
diffuseColor.rgb = mix(uScalp * (0.92 + 0.16 * gS1), diffuseColor.rgb, gFull);` : ''}${calm ? `
// (cast r2) the parting: a narrow line of scalp from the front hairline back to the crown, its edges soft (no seam, no cut)
{ vec3 pr = vRest - uSkull; float pdx = abs(vRest.x - uPart.x);
  gLine = (1.0 - smoothstep(0.0004, 0.0016, pdx)) * smoothstep(0.012, 0.04, pr.y) * smoothstep(-0.06, -0.02, pr.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uScalp, uCol, 0.62), gLine * 0.6); gFull = min(gFull, 1.0 - gLine); }` : ''}${soft && quality === 'high' ? `
// (cast r2) alpha-to-coverage on the cut, its alpha sharpened to about a pixel: an anti-aliased edge, not a stair-stepped one
diffuseColor.a = (diffuseColor.a - 0.3) / max(fwidth(diffuseColor.a), 1e-4) + 0.5;` : ''}`)
      .replace('#include <lights_fragment_begin>', `gHairT = normalize(vFlowV); gHairSpec = mix(vec3(1.0, 0.95, 0.9), diffuseColor.rgb * 3.0, 0.6) * (0.25 + 1.1 * gS1 * gS3) * (1.0 - 0.8 * min(uCurl, 1.0)); gHairShift = 0.0;${ring ? `
// (ringlets: the gloss runs round each clump with its strands, on the locks' crests)
gHairT = normalize( cross( normal, vRingV ) + vFlowV * 1e-4 ); gHairSpec = mix(vec3(1.0, 0.95, 0.9), diffuseColor.rgb * 3.0, 0.6) * (0.2 + 1.3 * gBand * (0.4 + 0.6 * gS1)) * ${coil ? '0.3' : '0.75'};` : ''}${soft ? `
gHairSpec *= gFull${ring ? '' : calm ? ' * 0.8; gHairS2 = 0.5 * gFull' : tie ? ' * 0.9; gHairS2 = 0.7' : ' * 1.5'};` : ''}
#include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${soft ? 'float aoF = mix(1.0, vAo, gFull); reflectedLight.indirectDiffuse *= aoF; reflectedLight.indirectSpecular *= aoF * 0.6;' : 'reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo * 0.6;'}`);
  };
  return m;
}

// ------------------------------------------------------------------------------------------------ (cast) a full beard
/** (cast, 2026-11-11) FacialHair 'fullBeard': a short hair shell (the head's surface offset by `thick`) over the beard
 *  area of the face masks, clipped at its edge (the cap shader thins the edge into strands). Skinned to the head
 *  bone; it does not follow the mouth's morphs, so a wide-open mouth can show the chin through it. */
export class BeardSdf implements Sdf {
  n: number; maxK: number;
  private buf: Int32Array;
  // the beard mask sampled once on a 4 mm grid (head-local) and blurred: the face masks' sideburn and moustache edges
  // are hard steps, which as a thickness made walls; blurred, the shell tapers out over about a centimetre
  private grid: Float32Array; private lo: V3 = [-0.1, -0.2, -0.11]; private step = 0.004; private dim: [number, number, number];
  constructor(public hf: HeadFrame, public H: Field, public t: number, public look: Look) {
    this.n = H.n; this.maxK = H.maxK; this.buf = new Int32Array(H.n);
    const st = this.step, nx = Math.round(0.2 / st) + 1, ny = Math.round(0.21 / st) + 1, nz = Math.round(0.23 / st) + 1;
    this.dim = [nx, ny, nz];
    let g = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[i + nx * (j + ny * k)] = faceMasks([this.lo[0] + i * st, this.lo[1] + j * st, this.lo[2] + k * st], hf, look).beard;
    for (let pass = 0; pass < 2; pass++) for (let ax = 0; ax < 3; ax++) {
      const o = new Float32Array(g.length), d = [1, nx, nx * ny][ax], n = this.dim[ax];
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = [i, j, k][ax], id = i + nx * (j + ny * k);
        o[id] = (g[id] * 2 + g[c > 0 ? id - d : id] + g[c < n - 1 ? id + d : id]) / 4;
      }
      g = o;
    }
    this.grid = g;
  }
  /** the blurred beard mask at a body point (0 outside the grid) */
  mask(x: number, y: number, z: number) {
    const l = this.hf.toLocal([x, y, z]), [nx, ny, nz] = this.dim, st = this.step;
    const fx = (l[0] - this.lo[0]) / st, fy = (l[1] - this.lo[1]) / st, fz = (l[2] - this.lo[2]) / st;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k, g = this.grid;
    const at = (a: number, b: number, c: number) => g[a + nx * (b + ny * c)];
    const L = (a: number, b: number, t: number) => a + (b - a) * t;
    return L(L(L(at(i, j, k), at(i + 1, j, k), u), L(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), L(L(at(i, j, k + 1), at(i + 1, j, k + 1), u), L(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w);
  }
  prim(i: number, x: number, y: number, z: number) { return this.H.prim(i, x, y, z) - this.t - 0.004; }
  /** the thickness here: full inside the beard, tapering to nothing toward its edge (no ledge) */
  thickAt(x: number, y: number, z: number) {
    // (2026-11-12) thinner up the sideburns toward the ears: at full thickness there they stood off the face as flaps
    // beside the cheeks in the head renders (tests/out/cast/beard-*.png)
    const ly = this.hf.toLocal([x, y, z])[1];
    return this.t * smooth(0.15, 0.8, this.mask(x, y, z)) * (1 - 0.75 * smooth(-0.075, -0.02, ly));
  }
  eval(x: number, y: number, z: number, act: Int32Array | null, nAct: number) {
    if (!act) return this.H.eval(x, y, z, null, 0) - this.thickAt(x, y, z);
    let n = 0;
    for (let j = 0; j < nAct; j++) if (act[j] < this.H.n) this.buf[n++] = act[j];
    return n ? this.H.eval(x, y, z, this.buf, n) - this.thickAt(x, y, z) : 1e9;
  }
  /** < 0 where the beard grows */
  keep(x: number, y: number, z: number) { return (0.32 - this.mask(x, y, z)) * 0.03; }
}
export function buildBeardVolume(rig: Rig, look: Look) {
  if (look.facialHair !== 'fullBeard' || !rig.male) return null;
  const hf = rig.head, F = rig.field;
  const H = F.subset((i) => F.bone[i] === B.head);
  const sdf = new BeardSdf(hf, H, 0.004, look);   // 4 mm (5.5 mm read as a mask over the jaw)
  const box: [V3, V3] = [hf.toBody([-0.1, -0.2, -0.11]), hf.toBody([0.1, 0.01, 0.12])];
  const flow = (p: V3): V3 => {
    const l = hf.toLocal(p), must = l[1] > -0.06 && Math.abs(l[0]) < 0.03 && l[2] > 0.0;
    const f: V3 = must ? [Math.sign(l[0]) * 0.8, -0.6, 0.1] : [0.15 * Math.sign(l[0]), -1, 0.25];
    return norm([f[0] * hf.sx, f[1] * hf.sy, f[2] * hf.sz]);
  };
  const headW = (p: V3) => { const l = hf.toLocal(p), h = smooth(-0.2, -0.13, l[1]); return [h, 1 - h, 0]; };
  return { sdf, box, flow, headW };
}
