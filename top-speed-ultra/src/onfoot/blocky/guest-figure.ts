// A guest's body (owner's brief, 2026-12-21: a crowd without clones), built from their look (guests/wardrobe.ts) the way
// the cast's are (figure.ts): the same skeleton, the same layout of the same soft blocks, every part rigid on one bone,
// colours in the vertices, one mesh a level. What is a guest's own: about thirty-five heads of hair, nine hats, fifteen
// tops with their patterns, nine layers, twelve legs and skirts, ten shoes, the jewellery and the bags. Each part costs a
// few blocks: a guest averages fewer triangles than a cast member at every level (tests/crowd-variety.mjs measures it),
// so a room of them costs no more than the room of eight did.
import * as THREE from 'three';
import { B } from '../people/body';
import { MeshBuild, type BoxOpts, type V3 } from './geo';
import { layout, shade, ARM_ANGLE, type Layout, type Uniform } from './figure';
import type { Look } from './spec';
import type { GuestLook, HairId } from '../guests/wardrobe';
import { FRAME_COLORS, GUEST_EYES_V } from './guest-faces';

const qz = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
const qx = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
const qy = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
const qq = (a: THREE.Quaternion, b: THREE.Quaternion) => new THREE.Quaternion().multiplyQuaternions(a, b);

/** the shoes' heights and lengths come from the cast's layout: which of its kinds each of ours stands like */
const SHOE_LIKE: Record<GuestLook['shoes']['id'], Look['shoes']['kind']> = { sneakers: 'sneakers', chunky: 'chunky', hiTops: 'sneakers', boots: 'sneakers', cowboy: 'oxfords', oxfords: 'oxfords', slides: 'slides', sandals: 'slides', heels: 'blockHeels', flats: 'oxfords' };
/** what the shared layout, the rig and the animator read of a look: the build and the shoes (the rest of a cast look is
 *  never read for a guest) */
export const frameOf = (g: GuestLook): Look => ({ id: g.man ? 'mateo-reyes' : 'kate-morgan', build: g.build, shoes: { kind: SHOE_LIKE[g.shoes.id], color: g.shoes.color, sole: g.shoes.sole } } as unknown as Look);
export const guestLayout = (g: GuestLook): Layout => layout(frameOf(g));

type Kind = 'head' | 'major' | 'minor' | 'flat' | 'tiny';
/** bevel segments by level of detail; -1 leaves the part out */
const SEG: Record<Kind, [number, number, number]> = { head: [3, 2, 1], major: [2, 1, 0], minor: [2, 0, 0], flat: [1, 0, 0], tiny: [1, 0, -1] };
/** a soft mass's rings by level */
const RINGS: Record<'big' | 'mid' | 'curl' | 'bit', [number, number, number]> = { big: [8, 5, 3], mid: [7, 4, 3], curl: [5, 3, 3], bit: [4, 3, -1] };

/** the head's block, its face on the front */
function headBlock(g: GuestLook, y: Layout, lod: 0 | 1 | 2, M: MeshBuild) {
  const { W, Hh, D } = y;
  M.box(B.head, [0, y.headBase + Hh / 2, 0], [W, Hh, D], g.skin, { r: Math.min(W, Hh, D) * (0.13 + ((g.seed >>> 9) % 100) / 1000), decal: { rect: [0, 0, 1, 1], x: [-W / 2, W / 2], y: [0 - Hh / 2, Hh / 2] }, seg: SEG.head[lod] });
}

export function buildGuestFigure(g: GuestLook, y: Layout, lod: 0 | 1 | 2, uni: Uniform | null): MeshBuild {
  const M = new MeshBuild([-1, -1]);
  const s = y.s, H = y.H, { W, Hh, D } = y, skin = g.skin, a = ARM_ANGLE;
  const seg = (k: Kind, o?: BoxOpts) => (o?.seg !== undefined ? Math.min(o.seg, SEG[k][lod]) : SEG[k][lod]);
  const box = (bone: number, c: V3, size: V3, color: number, kind: Kind = 'major', o: BoxOpts = {}) => { const n = seg(kind, o); if (n >= 0) M.box(bone, c, size, color, { ...o, seg: n }); };
  const blob = (bone: number, c: V3, size: V3, color: number, k: keyof typeof RINGS = 'big', o: { q?: THREE.Quaternion; e?: number } = {}) => { const n = RINGS[k][lod]; if (n >= 0) M.blob(bone, c, size, color, { seg: n, q: o.q, e: o.e }); };
  const armBox = (side: 1 | -1, bone: number, t0: number, t1: number, w: number, d: number, color: number, kind: Kind, o: BoxOpts & { dx?: number; dz?: number } = {}) =>
    box(bone, [side * y.armX + side * (o.dx ?? 0), y.pivY - (t0 + t1) / 2, o.dz ?? 0], [w, t1 - t0, d], color, kind, { ...o, q: qz(side * a), pivot: [side * y.armX, y.pivY, 0] });
  const legBox = (side: 1 | -1, bone: number, y0: number, y1: number, w: number, d: number, color: number, kind: Kind, o: BoxOpts & { dx?: number; dz?: number } = {}) =>
    box(bone, [side * y.legX + side * (o.dx ?? 0), (y0 + y1) / 2, o.dz ?? 0], [w, y1 - y0, d], color, kind, o);
  const head = (c: V3, size: V3, color: number, kind: Kind = 'major', o: BoxOpts = {}) => box(B.head, [c[0], y.headBase + c[1], c[2]], size, color, kind, o);
  const lump = (c: V3, size: V3, color: number, k: keyof typeof RINGS = 'big', o: { q?: THREE.Quaternion; e?: number } = {}) => blob(B.head, [c[0], y.headBase + c[1], c[2]], size, color, k, o);
  const both = (f: (side: 1 | -1) => void) => { f(1); f(-1); };

  // ---------------------------------------------------------------- what is worn (staff: the venue's uniform over them)
  const staff = !!uni, T = staff ? { id: uni!.kind === 'polo' ? 'polo' as const : 'tee' as const, color: uni!.color, second: uni!.accent ?? shade(uni!.color, 0.8), third: 0xffffff, sleeve: 'short' as const, pattern: 'plain' as const } : g.top;
  const over = staff ? null : g.over, X = staff ? { watch: g.extras.watch, studs: g.extras.studs, hoops: g.extras.hoops, belt: 0x17181b } as GuestLook['extras'] : g.extras;
  const legs = staff ? { id: 'chinos' as const, color: uni!.trousers, second: uni!.trousers } : g.legs, shoes = staff ? { id: 'sneakers' as const, color: uni!.shoes, sole: uni!.sole, second: uni!.sole } : g.shoes;
  const hat = staff ? null : g.hat, dress = T.id === 'dress', overalls = T.id === 'overalls';
  const topC = overalls ? T.second : T.color, body = over ? over.color : topC, bodyDk = shade(body, 0.84);
  const tw = y.tw, td = y.td, uTop = y.shoulderTop, uBot = y.waistY - 0.01, hipW = Math.max(y.thip, y.twaist), bust = g.build.torso.bust ?? 0;
  const fz = td / 2 + (bust ? bust * H + 0.002 : 0), lowY0 = y.hipY - 0.006 * H, lowY1 = y.waistY + 0.012 * s;
  /** tucked in: the hips' block wears the trousers or the skirt, so a waist shows */
  const tucked = !over && !dress && (T.id === 'western' || T.id === 'crop' || T.id === 'offShoulder' || T.id === 'blouse' || (T.id === 'tank' && !g.man) || (T.id === 'shirt' && T.sleeve === 'long' && T.pattern !== 'floral') || T.id === 'turtleneck');
  const lowC = dress ? T.color : overalls ? T.color : over && over.id !== 'leather' && over.id !== 'denim' && over.id !== 'bomber' && over.id !== 'varsity' ? over.color : tucked ? legs.color : over ? topC : topC;
  /** the torso's width at a height */
  const at = (yy: number) => y.twaist + (tw - y.twaist) * Math.max(0, Math.min(1, (yy - uBot) / (uTop - uBot)));
  /** a band round the chest at a height */
  const ring = (yy: number, h: number, color: number, e = 0.006, kind: Kind = 'flat') => box(B.chest, [0, yy, 0], [at(yy) + e, h, td + e + (bust ? 0.004 : 0)], color, kind, { r: 0.004 });
  const hipRing = (yy: number, h: number, color: number, e = 0.008, kind: Kind = 'flat') => box(B.hips, [0, yy, 0], [hipW * Math.min(1.1, 1 + (e / hipW)), h, td * 0.98 + e], color, kind, { r: 0.004 });
  const front = (x: number, yy: number, w: number, h: number, color: number, z = 0.004, kind: Kind = 'flat', o: BoxOpts = {}) => box(yy < lowY1 - 0.004 ? B.hips : B.chest, [x, yy, fz + z], [w, h, 0.008], color, kind, { r: 0.002, ...o });
  const back = (x: number, yy: number, w: number, h: number, color: number, z = 0.003, kind: Kind = 'flat', o: BoxOpts = {}) => box(yy < lowY1 - 0.004 ? B.hips : B.chest, [x, yy, -td / 2 - z], [w, h, 0.008], color, kind, { r: 0.002, ...o });

  // ---------------------------------------------------------------- the head, its face; the ears; the neck
  const fv = M.verts;
  headBlock(g, y, lod, M);
  { const c = new THREE.Color(skin); for (const v of M.faceVerts) { M.col[v * 3] = c.r; M.col[v * 3 + 1] = c.g; M.col[v * 3 + 2] = c.b; } void fv; }
  const covered = hat?.id === 'hijab';
  if (!covered) both((sd) => head([sd * (W / 2 + 0.006 * s), Hh * 0.45, -D * 0.04], [0.018 * s, 0.062 * s, 0.044 * s], skin, 'minor', { r: 0.006 * s }));
  box(B.neck, [0, y.shoulderTop + 0.012 * s, -0.01], [W * 0.42, 0.05 * s, D * 0.42], skin, 'minor');

  // ---------------------------------------------------------------- the torso
  const bare = !over && (T.id === 'tank' || T.id === 'offShoulder' || (dress && T.sleeve === 'none') || (T.id === 'crop' && T.sleeve === 'none'));
  const nY = T.id === 'offShoulder' ? uTop - 0.06 * H : uTop - 0.042 * H;
  if (bare) {
    box(B.chest, [0, (uBot + nY) / 2, 0], [at(nY), nY - uBot, td], body, 'major', { taperX: [y.twaist / at(nY), 1] });
    box(B.chest, [0, (nY + uTop) / 2 - 0.004, -0.003], [tw * 0.985, uTop - nY + 0.008, td * 0.97], skin, 'major');
    if (T.id === 'offShoulder') box(B.chest, [0, nY - 0.012 * H, 0], [tw + y.arm * 1.5, 0.036 * H, td + 0.024], T.second === T.color ? shade(T.color, 0.93) : T.color, 'major', { r: 0.012 });
    else both((sd) => box(B.chest, [sd * tw * 0.27, (nY + uTop) / 2, 0], [0.026 * H, uTop - nY + 0.012, td + 0.006], body, 'flat', { r: 0.004 }));
  } else box(B.chest, [0, (uBot + uTop) / 2, 0], [tw, uTop - uBot, td], body, 'major', { taperX: [y.twaist / tw, 1] });
  if (bust) box(B.chest, [0, uTop - 0.1 * H, td / 2 - 0.03 + bust * H], [tw * 0.72, 0.07 * H, 0.06], body, 'major');
  // the hips' block: the top's hem over it, or the waistband of what they're tucked into
  const taper: [number, number] = [1, Math.min(1.12, y.twaist / y.thip + 0.03)];
  box(B.hips, [0, (lowY0 + lowY1) / 2, 0], [hipW, lowY1 - lowY0, td * 0.98], lowC, 'major', { taperX: taper });
  if (T.id === 'crop' && !over) box(B.spine, [0, uBot + 0.018 * H, 0], [y.twaist * 0.995, 0.052 * H, td * 0.96], skin, 'major');
  if (g.build.torso.belly && !staff) box(B.spine, [0, y.waistY - 0.01 * H, fz - 0.05 + g.build.torso.belly * H], [y.twaist * 0.84, 0.11 * H, 0.1], tucked && !over ? topC : body, 'major');

  // ---------------------------------------------------------------- fronts, collars, patterns
  const collarBand = (color: number, h = 0.016 * H) => box(B.chest, [0, uTop + 0.004, -0.004], [W * 0.5, h, D * 0.5], color, 'minor', { r: 0.008 });
  const collar = (color: number, spread: number) => {
    box(B.chest, [0, uTop + 0.01, -td * 0.18], [W * 0.56, 0.02 * H, 0.05], color, 'minor', { r: 0.008 });
    both((sd) => box(B.chest, [sd * spread, uTop - 0.016 * H, fz + 0.01], [0.042 * H, 0.034 * H, 0.012], shade(color, 0.96), 'flat', { q: qz(sd * 0.62), r: 0.006 }));
  };
  const btn = (x: number, yy: number, color: number, z = 0.012) => box(yy < lowY1 - 0.004 ? B.hips : B.chest, [x, yy, fz + z], [0.011 * H, 0.011 * H, 0.008], color, 'tiny', { r: 0.004 });
  /** a V of skin (or of the shirt under) from the shoulders' line down */
  const vee = (inner: number, depth: number, w: number) => box(B.chest, [0, uTop - depth / 2, fz + 0.003], [w, depth, 0.008], inner, 'flat', { r: 0.002, taperX: [0.08, 1] });
  const plaid = (line: number, w: number, onOver = false) => {
    // two bands and two uprights, front and back: a check that reads from across the room
    for (const f of [0.72, 0.3]) ring(uBot + (uTop - uBot) * f, 0.014 * H, line, onOver ? 0.012 : 0.006);
    for (const f of [-1, 1]) { front(f * w * 0.33, (uBot + uTop) / 2, 0.012 * H, uTop - uBot - 0.01, line, 0.005); back(f * w * 0.24, (uBot + uTop) / 2, 0.012 * H, uTop - uBot - 0.01, line); }
    if (!tucked) hipRing((lowY0 + lowY1) / 2, 0.014 * H, line);
  };
  /** flowers or dots, scattered the same way for the same person */
  const scatter = (n: number, size: number, flower: boolean) => {
    let q = g.seed >>> 3; const rr = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      const c = i % 3 === 0 ? T.third : T.second, side = i % 2 ? 1 : -1, x = (((i * 0.382) % 1) - 0.5) * 0.8 * tw, yy = uBot + 0.02 + ((i * 0.618) % 1) * (uTop - uBot - 0.05), k = size * (0.8 + rr() * 0.5);
      const o = { q: qz(rr() * 1.5), r: 0.006 };
      if (side > 0) front(x, yy, k, k, c, 0.004, 'flat', o); else back(x, yy, k, k, c, 0.003, 'flat', o);
      if (flower && lod === 0) front(x, yy, k * 0.4, k * 0.4, 0xf4d27a, 0.007, 'tiny');
    }
    const low = dress || !tucked;
    if (low) for (let i = 0; i < 4; i++) box(B.hips, [(i - 1.5) * hipW * 0.24, lowY0 + (0.25 + 0.5 * ((i * 0.618) % 1)) * (lowY1 - lowY0), (i % 2 ? 1 : -1) * td * 0.5], [size, size, 0.01], i % 2 ? T.second : T.third, 'flat', { q: qz(rr() * 1.5), r: 0.004 });
  };
  /** two block digits on the chest and the back: our own teams' shirts */
  const number = (color: number) => {
    const n = [1 + ((g.seed >>> 5) % 9), (g.seed >>> 11) % 10]; if (n[0] === 6 && n[1] === 9) n[1] = 8;
    const SEGS = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f], h = 0.07 * H, w = 0.036 * H, t = 0.011 * H, cy = uTop - 0.1 * H;
    for (const z of [1, -1]) n.forEach((d, i) => {
      const cx = z * (i ? 0.026 : -0.026) * H, m = SEGS[d], put = (x: number, yy: number, ww: number, hh: number) => (z > 0 ? front(cx + x, cy + yy, ww, hh, color, 0.005) : back(cx + x, cy + yy, ww, hh, color, 0.004));
      if (lod === 2) { if (!i) put(z * 0.026 * H, 0, w * 2.1, h * 0.9); return; }
      if (m & 1) put(0, h / 2 - t / 2, w, t); if (m & 8) put(0, 0, w, t); if (m & 64) put(0, -h / 2 + t / 2, w, t);
      if (m & 2) put(-z * (w / 2 - t / 2), h / 4, t, h / 2); if (m & 4) put(z * (w / 2 - t / 2), h / 4, t, h / 2); if (m & 16) put(-z * (w / 2 - t / 2), -h / 4, t, h / 2); if (m & 32) put(z * (w / 2 - t / 2), -h / 4, t, h / 2);
    });
  };
  const graphic = () => {
    // a print on the chest: a sun over a line, a block with a bar, three bars, a big ring... (no words, no marks)
    const cy = uTop - 0.1 * H, k = (g.seed >>> 7) % 5, c = T.second, d = T.third === T.color ? shade(T.color, 0.6) : T.third, w = tw * 0.52;
    if (k === 0) { blob(B.chest, [0, cy + 0.012 * H, fz], [0.09 * H, 0.09 * H, 0.016], c, 'mid', { e: 1 }); front(0, cy - 0.048 * H, w * 0.86, 0.013 * H, d, 0.005); front(0, cy - 0.07 * H, w * 0.6, 0.011 * H, d, 0.005); }
    else if (k === 1) { front(0, cy, w, 0.085 * H, c, 0.004); front(0, cy, w * 0.7, 0.02 * H, T.color, 0.008); }
    else if (k === 2) for (let i = 0; i < 3; i++) front((i - 1) * 0.004 * H, cy + (1 - i) * 0.03 * H, w * (1 - i * 0.16), 0.018 * H, i === 1 ? d : c, 0.005);
    else if (k === 3) { front(0, cy, 0.075 * H, 0.075 * H, c, 0.004, 'flat', { q: qz(Math.PI / 4), r: 0.006 }); front(0, cy, 0.036 * H, 0.036 * H, T.color, 0.008, 'flat', { q: qz(Math.PI / 4) }); }
    else { front(-w * 0.2, cy, 0.022 * H, 0.09 * H, c, 0.005, 'flat', { q: qz(-0.3) }); front(w * 0.06, cy + 0.01 * H, 0.022 * H, 0.09 * H, c, 0.006, 'flat', { q: qz(-0.3) }); front(w * 0.05, cy - 0.05 * H, w * 0.8, 0.012 * H, d, 0.005); }
    if (k % 2 && !over) back(0, uTop - 0.09 * H, w * 0.8, 0.05 * H, c);
  };
  const stripes = (color: number, n: number, h: number) => { for (let i = 0; i < n; i++) ring(uBot + (uTop - uBot) * (0.12 + (0.72 * i) / Math.max(1, n - 1)), h, color); if (!tucked) hipRing((lowY0 + lowY1) / 2 - 0.004, h, color); };
  /** an open front: what's under it in a band down the middle, its two edges */
  const open = (inner: number, frac: number, edge: number, edgeW = 0.012 * H, hips = true) => {
    const w = tw * frac;
    front(0, (uBot + uTop) / 2, w, uTop - uBot - 0.008, inner, 0.002);
    if (hips) box(B.hips, [0, (lowY0 + lowY1) / 2, fz + 0.003], [w, lowY1 - lowY0 - 0.006, 0.008], lowC === body ? inner : lowC, 'flat', { r: 0.002 });
    both((sd) => { front(sd * (w / 2 + edgeW / 2 - 0.002), (uBot + uTop) / 2, edgeW, uTop - uBot - 0.008, edge, 0.005); if (hips) box(B.hips, [sd * (w / 2 + edgeW / 2 - 0.002), (lowY0 + lowY1) / 2, fz + 0.006], [edgeW, lowY1 - lowY0 - 0.006, 0.012], edge, 'flat', { r: 0.002 }); });
  };

  if (over) {
    const O = over, inC = topC;
    if (T.id === 'turtleneck' || T.id === 'hoodie') collarBand(topC, 0.04 * H); else if (T.id === 'polo' || T.id === 'blouse') collar(topC, tw * 0.13);
    if (O.id === 'denim') {
      open(inC, 0.3, O.second, 0.008 * H, false); collar(O.color, tw * 0.18);
      both((sd) => { front(sd * tw * 0.31, uTop - 0.078 * H, 0.05 * H, 0.014 * H, bodyDk, 0.007); front(sd * tw * 0.31, uTop - 0.1 * H, 0.044 * H, 0.032 * H, shade(O.color, 1.08), 0.004); });
      back(0, uTop - 0.05 * H, tw * 0.94, 0.007 * H, O.second); hipRing(lowY1 - 0.016 * H, 0.026 * H, bodyDk, 0.016);
    } else if (O.id === 'leather') {
      open(inC, 0.2, bodyDk, 0.008 * H, false);
      both((sd) => { box(B.chest, [sd * tw * 0.2, uTop - 0.05 * H, fz + 0.01], [0.055 * H, 0.09 * H, 0.012], shade(O.color, 1.5), 'flat', { q: qz(-sd * 0.36), r: 0.004 }); });
      front(tw * 0.2, uBot + 0.05 * H, 0.006 * H, 0.1 * H, 0xc6cad0, 0.012, 'tiny', { q: qz(0.18) }); front(-tw * 0.3, uBot + 0.035 * H, 0.05 * H, 0.006 * H, 0xc6cad0, 0.01, 'tiny', { q: qz(0.35) });
      hipRing(lowY1 - 0.014 * H, 0.02 * H, bodyDk, 0.016); box(B.hips, [0, lowY1 - 0.014 * H, fz + 0.014], [0.03 * H, 0.02 * H, 0.01], 0xc6cad0, 'tiny');
    } else if (O.id === 'bomber' || O.id === 'varsity' || O.id === 'track') {
      const shut = O.id === 'track';
      if (shut) { front(0, (uBot + uTop) / 2, 0.01 * H, uTop - uBot, O.second, 0.006); ring(uTop - 0.075 * H, 0.016 * H, O.second, 0.008); } else open(inC, 0.28, O.id === 'varsity' ? O.color : shade(O.color, 0.7), 0.01 * H, false);
      collarBand(O.second, 0.024 * H); hipRing(lowY1 - 0.018 * H, 0.032 * H, O.second, 0.018);
      if (O.id === 'varsity') { front(tw * 0.3, uTop - 0.085 * H, 0.046 * H, 0.05 * H, O.second, 0.006); front(tw * 0.3, uTop - 0.085 * H, 0.02 * H, 0.022 * H, O.color, 0.01); hipRing(lowY1 - 0.018 * H, 0.008 * H, O.color, 0.022); }
    } else if (O.id === 'flannel') { open(inC, 0.3, bodyDk, 0.008 * H); collar(O.color, tw * 0.18); plaid(O.second, tw, true); }
    else if (O.id === 'blazer') {
      const vBot = y.waistY + 0.004 * H, vw = tw * 0.44, h = uTop - vBot, th = Math.atan2(vw / 2, h), L2 = Math.hypot(vw / 2, h), lw = 0.03 * H;
      vee(inC, h, vw);
      both((sd) => { box(B.chest, [sd * vw / 4 + sd * Math.cos(th) * lw / 2, vBot + h / 2 - Math.sin(th) * lw / 2, fz + 0.007], [lw, L2 + 0.02, 0.012], shade(O.color, 1.14), 'flat', { q: qz(-sd * th), r: 0.005 }); box(B.chest, [sd * (vw / 2 + 0.03 * H), uTop - 0.03 * H, fz + 0.006], [0.03 * H, 0.022 * H, 0.01], shade(O.color, 1.14), 'tiny', { q: qz(sd * 0.45) }); });
      btn(0, vBot - 0.012 * H, shade(O.color, 0.55)); both((sd) => box(B.hips, [sd * y.thip * 0.28, lowY1 - 0.03 * H, fz + 0.01], [0.06 * H, 0.013 * H, 0.012], bodyDk, 'tiny', { r: 0.004 }));
    } else if (O.id === 'cardigan') {
      open(inC, 0.26, O.second, 0.016 * H); both((sd) => box(B.hips, [sd * hipW * 0.32, lowY0 + 0.045 * H, fz + 0.006], [0.055 * H, 0.05 * H, 0.012], bodyDk, 'flat', { r: 0.004 }));
      for (let k = 0; k < 3; k++) btn(-tw * 0.13 - 0.01 * H, uBot + (0.2 + 0.28 * k) * (uTop - uBot), shade(O.color, 0.5));
    } else if (O.id === 'vest') { open(inC, 0.16, O.second, 0.006 * H); collarBand(O.color, 0.032 * H); for (const f of [0.24, 0.52, 0.8]) ring(uBot + (uTop - uBot) * f, 0.007 * H, bodyDk, 0.004); }
    if (!staff && T.pattern === 'graphic' && O.id !== 'track') front(0, uTop - 0.1 * H, tw * 0.18, 0.05 * H, T.second, 0.006);
    else if (T.pattern === 'stripes') for (const f of [0.25, 0.5, 0.75]) front(0, uBot + (uTop - uBot) * f, tw * 0.2, 0.014 * H, T.second, 0.004);
  } else switch (T.id) {
    case 'tee': case 'tank':
      if (T.id === 'tee') collarBand(T.pattern === 'raglan' || (g.seed & 3) === 0 ? T.second : T.color);
      if (T.pattern === 'graphic') graphic(); else if (T.pattern === 'stripes') stripes(T.second, 4, 0.02 * H); else if (T.pattern === 'pocket') { front(tw * 0.26, uTop - 0.085 * H, 0.05 * H, 0.05 * H, shade(T.color, 0.86)); } else if (T.pattern === 'block') ring(uTop - 0.1 * H, 0.06 * H, T.second);
      else if (T.id === 'tank' && g.man) ring(uBot + 0.02 * H, 0.012 * H, shade(T.color, 0.8));
      break;
    case 'polo': collar(T.pattern === 'plain' ? shade(T.color, 0.9) : T.second, tw * 0.13); front(0, uTop - 0.045 * H, 0.024 * H, 0.07 * H, shade(T.color, 0.9)); btn(0, uTop - 0.03 * H, 0xf2f2ee); btn(0, uTop - 0.055 * H, 0xf2f2ee); if (staff) ring(uTop - 0.095 * H, 0.01 * H, T.second); break;
    case 'shirt': case 'western': case 'guayabera':
      if (T.pattern === 'plaid') plaid(T.second, tw); else if (T.pattern === 'floral') scatter(12, 0.034 * H, true); else if (T.pattern === 'stripes') for (const f of [-0.36, -0.18, 0.18, 0.36]) { front(f * tw, (uBot + uTop) / 2, 0.006 * H, uTop - uBot - 0.01, T.second); back(f * tw, (uBot + uTop) / 2, 0.006 * H, uTop - uBot - 0.01, T.second); }
      collar(T.color, tw * 0.15); vee(skin, 0.035 * H, 0.05 * H);
      front(0, (uBot + uTop) / 2 - 0.015 * H, 0.022 * H, uTop - uBot - 0.03 * H, shade(T.color, 0.93), 0.005);
      for (let k = 0; k < 4; k++) btn(0, uTop - (0.05 + 0.045 * k) * H, T.id === 'western' ? 0xf6f2e6 : shade(T.color, 0.6));
      if (T.id === 'western') { ring(uTop - 0.022 * H, 0.046 * H, T.second); both((sd) => front(sd * tw * 0.24, uTop - 0.052 * H, 0.04 * H, 0.04 * H, T.second, 0.004, 'flat', { q: qz(Math.PI / 4) })); }
      else if (T.id === 'guayabera') both((sd) => { for (const f of [0.2, 0.36]) front(sd * f * tw, (uBot + uTop) / 2, 0.012 * H, uTop - uBot - 0.02, shade(T.color, 0.88), 0.004); box(B.hips, [sd * hipW * 0.28, (lowY0 + lowY1) / 2, fz + 0.005], [0.055 * H, 0.05 * H, 0.01], shade(T.color, 0.92), 'flat'); });
      else if (T.pattern === 'plain') front(tw * 0.27, uTop - 0.085 * H, 0.046 * H, 0.048 * H, shade(T.color, 0.9), 0.004);
      break;
    case 'hoodie':
      blob(B.chest, [0, uTop + 0.008 * H, -td / 2 - 0.004], [W * 0.98, 0.085 * H, 0.1 * H], shade(T.color, 0.92), 'big', { e: 0.75 }); collarBand(shade(T.color, 0.84), 0.03 * H);
      if (T.pattern === 'graphic') graphic(); both((sd) => front(sd * 0.022 * H, uTop - 0.045 * H, 0.007 * H, 0.06 * H, 0xf2f1ec, 0.009, 'tiny'));
      box(B.hips, [0, (lowY0 + lowY1) / 2 + 0.006 * H, fz + 0.006], [tw * 0.56, 0.062 * H, 0.014], shade(T.color, 0.9), 'flat', { r: 0.006, taperX: [1, 0.78] }); hipRing(lowY0 + 0.012 * H, 0.024 * H, shade(T.color, 0.82), 0.012);
      break;
    case 'sweater': case 'turtleneck':
      if (T.id === 'turtleneck') collarBand(shade(T.color, 0.93), 0.05 * H); else collarBand(shade(T.color, 0.86), 0.026 * H);
      if (T.pattern === 'block') ring(uTop - 0.09 * H, 0.075 * H, T.second, 0.008); else if (T.id === 'sweater') for (const f of [0.3, 0.6]) front(0, uBot + (uTop - uBot) * f, tw * 0.5, 0.006 * H, shade(T.color, 0.86), 0.003);
      if (!tucked) hipRing(lowY0 + 0.012 * H, 0.024 * H, shade(T.color, 0.84), 0.012);
      break;
    case 'jersey':
      collarBand(T.second, 0.02 * H); vee(T.second, 0.03 * H, 0.06 * H);
      if (T.pattern === 'stripes') { for (const f of [-0.3, 0, 0.3]) { front(f * tw, (uBot + uTop) / 2, 0.1 * tw, uTop - uBot - 0.006, T.second, 0.003); back(f * tw, (uBot + uTop) / 2, 0.1 * tw, uTop - uBot - 0.006, T.second); } } else { number(T.second); both((sd) => box(B.chest, [sd * (at((uBot + uTop) / 2) / 2), (uBot + uTop) / 2, 0], [0.012, uTop - uBot - 0.03 * H, td * 0.5], T.second, 'flat')); }
      hipRing(lowY0 + 0.012 * H, 0.012 * H, T.second);
      break;
    case 'blouse':
      vee(skin, 0.06 * H, 0.08 * H); collarBand(T.color, 0.012 * H);
      if (T.pattern === 'floral') scatter(11, 0.03 * H, true); else if (T.pattern === 'dots') scatter(16, 0.018 * H, false); else both((sd) => front(sd * 0.05 * H, uTop - 0.07 * H, 0.012 * H, 0.1 * H, shade(T.color, 0.9), 0.005, 'flat', { q: qz(sd * 0.12) }));
      break;
    case 'dress':
      if (T.sleeve !== 'none') vee(skin, 0.045 * H, 0.09 * H);
      if (T.pattern === 'floral') scatter(12, 0.032 * H, true); else if (T.pattern === 'dots') scatter(16, 0.018 * H, false);
      hipRing(lowY1 - 0.006 * H, 0.014 * H, T.pattern === 'plain' ? shade(T.color, 0.78) : T.second, 0.01);
      break;
    case 'overalls':
      collarBand(T.second); front(0, uBot + 0.075 * H, tw * 0.6, 0.15 * H, T.color, 0.006); front(0, uBot + 0.1 * H, tw * 0.3, 0.05 * H, shade(T.color, 0.88), 0.011);
      both((sd) => { front(sd * tw * 0.25, uTop - 0.035 * H, 0.024 * H, 0.08 * H, T.color, 0.006); btn(sd * tw * 0.25, uBot + 0.14 * H, 0xd8b04a, 0.014); back(sd * tw * 0.14, uTop - 0.085 * H, 0.024 * H, 0.18 * H, T.color, 0.004, 'flat', { q: qz(sd * 0.24) }); });
      back(0, uBot + 0.02 * H, tw * 0.7, 0.05 * H, T.color, 0.004);
      break;
    default: break;
  }
  if (X.belt !== undefined && (tucked || dress || staff || X.buckle !== undefined)) { hipRing(lowY1 - 0.008 * H, 0.017 * H, X.belt, 0.012); if (X.buckle !== undefined) box(B.hips, [0, lowY1 - 0.008 * H, fz + 0.014], [0.046 * H, 0.03 * H, 0.012], X.buckle, 'flat', { r: 0.006, rough: 0.3 }); else box(B.hips, [0, lowY1 - 0.008 * H, fz + 0.012], [0.02 * H, 0.016 * H, 0.01], 0xc6cad0, 'tiny', { rough: 0.35 }); }
  if (X.chain !== undefined && lod < 2) M.geo(B.chest, new THREE.TorusGeometry(0.048 * H, 0.0048, lod === 0 ? 4 : 3, lod === 0 ? 18 : 8, Math.PI), new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, uTop + 0.002, fz + 0.01), X.chain, 0.35);
  if (X.bag !== undefined) {
    // a bag across the body: the strap over one shoulder, front and back, the bag at the other hip
    const sd = g.hair.side, th = Math.atan2(tw * 0.9, uTop - y.hipY), L2 = Math.hypot(tw * 0.9, uTop - y.hipY - 0.02 * H), cy = (uTop + y.hipY) / 2 + 0.01 * H;
    for (const z of [1, -1]) box(B.chest, [0, cy, z > 0 ? fz + 0.016 : -td / 2 - 0.012], [0.013 * H, L2, 0.007], shade(X.bag, 0.8), 'flat', { q: qz(sd * th) });
    box(B.hips, [-sd * (hipW / 2 + 0.03 * H), y.hipY + 0.01 * H, 0.02], [0.05 * H, 0.085 * H, 0.105 * H], X.bag, 'major', { r: 0.01 }); box(B.hips, [-sd * (hipW / 2 + 0.056 * H), y.hipY + 0.028 * H, 0.02], [0.006, 0.045 * H, 0.1 * H], shade(X.bag, 0.82), 'tiny');
  }
  if (X.bandana !== undefined) collarBand(X.bandana, 0.03 * H);

  // ---------------------------------------------------------------- the arms
  const armW = y.arm, armD = y.armD, wrist = y.upper + y.fore;
  const layered = over && over.id !== 'vest', sleeve = layered ? 'long' : T.sleeve, rolled = over?.id === 'flannel' || (over?.id === 'denim' && (g.seed & 4) > 0) || (!over && T.id === 'shirt' && sleeve === 'long' && g.man && (g.seed & 8) > 0);
  const sleeveC = layered ? (over!.id === 'varsity' ? over!.second : over!.color) : T.id === 'overalls' ? T.second : T.pattern === 'raglan' ? T.second : T.color;
  const puff = over?.id === 'bomber' || over?.id === 'varsity' || T.id === 'hoodie' ? 0.008 * H : 0;
  const shoulderBare = bare && !layered;
  both((sd) => {
    const arm = sd === 1 ? B.armL : B.armR, fore = sd === 1 ? B.foreL : B.foreR, hand = sd === 1 ? B.handL : B.handR, fing = sd === 1 ? B.fingL : B.fingR, thumb = sd === 1 ? B.thumbL : B.thumbR;
    const long = sleeve === 'long' && !(shoulderBare && T.id === 'tank');
    armBox(sd, arm, -0.035 * H, 0.04 * H, armW + (shoulderBare ? 0.002 : 0.012 + puff), armD + (shoulderBare ? 0.002 : 0.012 + puff), shoulderBare ? skin : sleeveC, 'major');
    if (long) {
      const end = rolled ? y.upper + y.fore * 0.36 : wrist, w = shoulderBare ? 0.004 : 0;
      armBox(sd, arm, shoulderBare ? 0.045 * H : 0.02 * H, y.upper + 0.004, armW + puff + w, armD + puff + w, sleeveC, 'major');
      armBox(sd, fore, y.upper - 0.004, end, armW * 0.95 + puff, armD * 0.95 + puff, sleeveC, 'major');
      if (rolled) { armBox(sd, fore, end - 0.012 * H, end + 0.008 * H, armW + 0.012, armD + 0.012, shade(sleeveC, 0.88), 'flat'); armBox(sd, fore, end, wrist, armW * 0.9, armD * 0.9, skin, 'major'); }
      else if (puff || T.id === 'sweater') armBox(sd, fore, wrist - 0.02 * H, wrist, armW * 0.95 + puff - 0.002, armD * 0.95 + puff - 0.002, over ? over.second : shade(sleeveC, 0.84), 'flat');
      else if (over?.id === 'blazer') armBox(sd, fore, wrist - 0.004 * H, wrist + 0.008 * H, armW * 0.88, armD * 0.88, topC, 'flat');
      if (over?.id === 'track') armBox(sd, arm, -0.02 * H, y.upper, 0.012, armD * 0.24, over.second, 'flat', { dx: armW / 2 + 0.006 });
      if (over?.id === 'flannel' || T.pattern === 'plaid') armBox(sd, arm, y.upper * 0.5, y.upper * 0.5 + 0.014 * H, armW + 0.006, armD + 0.006, over?.id === 'flannel' ? over.second : T.second, 'flat');
      if (T.pattern === 'stripes' && !over && T.id === 'tee') for (const f of [0.4, 0.8]) armBox(sd, arm, y.upper * f, y.upper * f + 0.018 * H, armW + 0.005, armD + 0.005, T.second, 'flat');
    } else {
      const cut = y.upper * (sleeve === 'short' && !shoulderBare ? (T.id === 'tee' && legs.id === 'cargo' && !g.man ? 0.8 : 0.56) : 0);
      if (cut > 0) { armBox(sd, arm, 0.02 * H, cut, armW + 0.004, armD + 0.004, sleeveC, 'major'); armBox(sd, arm, cut - 0.012 * H, cut + 0.003, armW + 0.012, armD + 0.012, T.id === 'jersey' || (T.id === 'tee' && (g.seed & 3) === 0) || staff ? T.second : shade(sleeveC, 0.92), 'flat'); }
      if (T.id === 'offShoulder' && !over) armBox(sd, arm, 0.045 * H, 0.085 * H, armW + 0.02, armD + 0.02, T.color, 'major', { r: 0.014 });
      armBox(sd, arm, Math.max(0.02 * H, cut - 0.01), y.upper + 0.004, armW * 0.95, armD * 0.95, skin, 'major');
      armBox(sd, fore, y.upper - 0.004, wrist, armW * 0.9, armD * 0.9, skin, 'major');
      // (ink on one forearm)
      if (X.ink && sd === g.hair.side) for (let k = 0; k < 3; k++) armBox(sd, fore, y.upper + (0.018 + 0.03 * k) * H, y.upper + (0.034 + 0.03 * k) * H, armW * (k === 1 ? 0.92 : 0.6), armD * 0.92, 0x3b4552, 'flat', { dx: k === 1 ? 0 : armW * 0.16, r: 0.004 });
    }
    armBox(sd, hand, wrist - 0.004, wrist + y.hand * 0.56, armW * 0.82, armD * 0.92, skin, 'major', { r: armW * 0.18 });
    armBox(sd, fing, wrist + y.hand * 0.5, wrist + y.hand, armW * 0.78, armD * 0.78, skin, 'minor', { r: armW * 0.2, dz: armD * 0.08 });
    armBox(sd, thumb, wrist + y.hand * 0.06, wrist + y.hand * 0.5, armW * 0.38, 0.03 * s, skin, 'minor', { dz: armD * 0.47 + 0.013 * s, dx: -armW * 0.12, r: 0.009 });
    if (X.watch !== undefined && sd === 1) { armBox(sd, fore, wrist - 0.026 * H, wrist - 0.008 * H, armW * 0.95 + 0.012, armD * 0.95 + 0.012, X.watch, 'tiny', { r: 0.005, rough: 0.35 }); armBox(sd, fore, wrist - 0.028 * H, wrist - 0.006 * H, 0.01, 0.022 * H, X.watch === 0x2c3037 ? 0x8fd0e0 : 0xf4f2ea, 'tiny', { dx: armW * 0.48 + 0.008, rough: 0.3 }); }
    if (X.bangle !== undefined && sd === -1) armBox(sd, fore, wrist - 0.022 * H, wrist - 0.008 * H, armW * 0.93 + 0.014, armD * 0.93 + 0.014, X.bangle, 'tiny', { r: 0.005, rough: 0.35 });
  });

  // ---------------------------------------------------------------- the legs, the skirts, the shoes
  const legW = y.leg, legD = y.legD, lc = overalls ? T.color : dress ? T.color : legs.color, ld = dress ? shade(T.color, 0.86) : legs.second, id = dress ? 'mini' as const : legs.id;
  both((sd) => {
    const thigh = sd === 1 ? B.thighL : B.thighR, shin = sd === 1 ? B.shinL : B.shinR, foot = sd === 1 ? B.footL : B.footR, tTop = y.hipY + 0.02 * H;
    const trousers = (w: number, wLow: number, end = y.ankleY - 0.006) => {
      legBox(sd, thigh, y.kneeY - 0.002, tTop, legW * w, legD * w, lc, 'major', w > wLow ? { taperX: [Math.max(0.8, (w + wLow) / 2 / w), 1] } : {});
      legBox(sd, shin, end, y.kneeY + 0.002, legW * Math.max(wLow, (w + wLow) / 2), legD * Math.max(wLow, (w + wLow) / 2), lc, 'major', { taperX: wLow < w ? [wLow / ((w + wLow) / 2), 1] : wLow > w ? [1, w / wLow] : undefined });
    };
    if (id === 'shorts' || id === 'longShorts') {
      const hem = id === 'shorts' ? y.kneeY + 0.05 * H : y.kneeY + 0.004 * H, w = id === 'shorts' ? 1 : 1.03;
      legBox(sd, thigh, hem, tTop, legW * w + 0.004, legD * w + 0.006, lc, 'major'); if (hem > y.kneeY + 0.02) legBox(sd, thigh, y.kneeY - 0.002, hem + 0.01, legW * 0.9, legD * 0.9, skin, 'major');
      legBox(sd, thigh, hem - 0.002, hem + 0.012 * H, legW * w + 0.012, legD * w + 0.014, ld, 'flat'); legBox(sd, shin, y.ankleY - 0.006, y.kneeY + 0.002, legW * 0.86, legD * 0.86, skin, 'major');
      if (shoes.id === 'chunky' || shoes.id === 'sneakers' || shoes.id === 'hiTops') legBox(sd, shin, y.ankleY - 0.004, y.ankleY + 0.035 * H, legW * 0.88 + 0.004, legD * 0.88 + 0.004, 0xf1f0ec, 'flat');
    } else if (id === 'mini') {
      const hem = y.kneeY + (dress ? 0.03 : 0.055) * H;
      legBox(sd, thigh, hem, tTop + 0.004, legW * 1.1, legD * 1.16, lc, 'major', { taperX: [1, 0.92], taperZ: [1, 0.9], dx: legW * 0.03 });
      legBox(sd, thigh, y.kneeY - 0.002, hem + 0.01, legW * 0.86, legD * 0.86, skin, 'major'); legBox(sd, shin, y.ankleY - 0.006, y.kneeY + 0.002, legW * 0.82, legD * 0.82, skin, 'major');
      if (dress && T.pattern !== 'plain') { legBox(sd, thigh, hem + 0.02 * H, hem + 0.045 * H, 0.03 * H, 0.012, T.second, 'flat', { dz: legD * 0.56, dx: -legW * 0.15 }); legBox(sd, thigh, hem + 0.05 * H, hem + 0.07 * H, 0.026 * H, 0.012, T.third, 'flat', { dz: -legD * 0.54, dx: legW * 0.2 }); }
      else legBox(sd, thigh, hem - 0.001, hem + 0.01 * H, legW * 1.12, legD * 1.18, ld, 'flat', { dx: legW * 0.03 });
    } else if (id === 'midi' || id === 'maxi') {
      const end = id === 'midi' ? y.ankleY + 0.32 * (y.kneeY - y.ankleY) : y.ankleY + 0.004;
      legBox(sd, thigh, y.kneeY - 0.004, tTop + 0.004, legW * 1.1, legD * 1.12, lc, 'major', { taperX: [1, 0.92], taperZ: [1, 0.92], dx: legW * 0.02 });
      legBox(sd, shin, end, y.kneeY + 0.004, legW * 1.18, legD * 1.24, lc, 'major', { taperX: [1, 0.94], taperZ: [1, 0.92], dx: legW * 0.02 }); legBox(sd, shin, end, end + 0.018 * H, legW * 1.2, legD * 1.26, ld, 'flat', { dx: legW * 0.02 });
      if (id === 'midi') legBox(sd, shin, y.ankleY - 0.006, end + 0.01, legW * 0.8, legD * 0.8, skin, 'major');
    } else {
      const [w, wl] = ({ jeans: [0.98, 0.96], slim: [0.9, 0.82], chinos: [0.96, 0.9], cargo: [1, 0.98], joggers: [0.98, 0.78], wide: [1, 1.12], leggings: [0.86, 0.76] } as Record<string, [number, number]>)[id] ?? [0.98, 0.96];
      trousers(w, wl);
      if (id === 'jeans' || id === 'wide') legBox(sd, shin, y.ankleY - 0.004, y.ankleY + 0.022 * H, legW * wl + 0.012, legD * wl + 0.012, ld, 'flat');
      else if (id === 'joggers') { legBox(sd, shin, y.ankleY - 0.004, y.ankleY + 0.02 * H, legW * 0.74, legD * 0.74, ld, 'flat'); if (legs.second !== legs.color) { legBox(sd, thigh, y.kneeY, tTop - 0.004, 0.01, legD * 0.22, legs.second, 'flat', { dx: legW * w / 2 }); legBox(sd, shin, y.ankleY + 0.02 * H, y.kneeY, 0.01, legD * 0.2, legs.second, 'flat', { dx: legW * 0.44 }); } }
      else if (id === 'cargo') { const py = (y.hipY + y.kneeY) / 2 - 0.012 * H; legBox(sd, thigh, py - 0.036 * H, py + 0.022 * H, 0.02, legD * 0.62, shade(lc, 0.95), 'flat', { dx: legW / 2 + 0.006 }); legBox(sd, thigh, py + 0.012 * H, py + 0.028 * H, 0.026, legD * 0.66, ld, 'tiny', { dx: legW / 2 + 0.008 }); }
      else if (id === 'leggings') legBox(sd, thigh, y.kneeY, tTop - 0.004, 0.008, legD * 0.18, ld, 'tiny', { dx: legW * w / 2 });
    }
    if (over?.id === 'cardigan') legBox(sd, thigh, y.hipY - 0.055 * H, tTop, legW * 1.04, legD * 1.1, over.color, 'major', { dz: -0.004 });
    // ---- the shoe
    const zc = y.footLen / 2 - legD / 2 - 0.01 * s, fw = legW + 0.01, S = shoes.id;
    if (S === 'slides' || S === 'sandals') {
      box(foot, [sd * y.legX, y.soleH / 2, zc], [legW + 0.01, y.soleH, y.footLen], shoes.sole, 'flat', { r: 0.006 }); box(foot, [sd * y.legX, y.soleH + 0.013 * H, zc - 0.005], [legW * 0.86, 0.028 * H, y.footLen * 0.92], skin, 'minor');
      if (S === 'slides') box(foot, [sd * y.legX, y.soleH + 0.018 * H, zc + y.footLen * 0.1], [legW + 0.014, 0.02 * H, y.footLen * 0.38], shoes.color, 'minor', { r: 0.008 });
      else { box(foot, [sd * y.legX, y.soleH + 0.018 * H, zc + y.footLen * 0.2], [legW + 0.008, 0.018 * H, y.footLen * 0.13], shoes.color, 'flat'); box(foot, [sd * y.legX, y.soleH + 0.022 * H, zc - y.footLen * 0.1], [legW + 0.008, 0.018 * H, y.footLen * 0.1], shoes.color, 'flat'); box(shin, [sd * y.legX, y.ankleY + 0.006 * H, 0], [legW * 0.9, 0.012 * H, legD * 0.9], shoes.color, 'tiny'); }
    } else if (S === 'heels') {
      const piv: V3 = [sd * y.legX, 0, zc + y.footLen / 2], q = qx(y.pitch);
      box(foot, [sd * y.legX, 0.018 * H, zc], [legW * 0.84, 0.032 * H, y.footLen], shoes.color, 'minor', { q, pivot: piv, r: 0.01 }); box(foot, [sd * y.legX, 0.038 * H, zc - y.footLen * 0.1], [legW * 0.76, 0.02 * H, y.footLen * 0.5], id === 'wide' || id === 'slim' ? lc : skin, 'minor', { q, pivot: piv, r: 0.008 });
      box(foot, [sd * y.legX, y.heel / 2 + 0.006, zc - y.footLen / 2 + 0.018 * H], [legW * 0.5, y.heel + 0.012, 0.026 * H], shoes.color, 'flat');
    } else {
      const big = S === 'chunky', low = S === 'oxfords' || S === 'flats' || S === 'cowboy', wd = (big ? 0.012 : low ? -0.004 : 0);
      box(foot, [sd * y.legX, y.soleH / 2, zc + 0.004], [fw + wd + 0.006, y.soleH, y.footLen + 0.01], shoes.sole, big ? 'minor' : 'flat', { r: big ? 0.012 : 0.005 });
      const up = y.ankleY - y.soleH + 0.01, toe = (low ? 0.026 : big ? 0.036 : 0.032) * H;
      box(foot, [sd * y.legX, y.soleH + up / 2, zc - y.footLen * 0.2], [fw + wd, up, y.footLen * 0.6], S === 'flats' ? skin : shoes.color, 'major', { r: 0.014 });
      box(foot, [sd * y.legX, y.soleH + toe / 2, zc + y.footLen * 0.2], [fw + wd, toe, y.footLen * 0.6], shoes.color, 'major', { r: low ? 0.018 : 0.014 });
      if (S === 'flats') box(foot, [sd * y.legX, y.soleH + toe * 0.45, zc - y.footLen * 0.24], [fw, toe * 0.9, y.footLen * 0.56], shoes.color, 'flat');
      if (S === 'sneakers' || S === 'chunky') { box(foot, [sd * y.legX, y.soleH + toe + 0.003, zc + y.footLen * 0.05], [legW * 0.5, 0.008, y.footLen * 0.24], shoes.second, 'tiny'); box(foot, [sd * (y.legX + fw / 2), y.soleH + up * 0.45, zc - y.footLen * 0.1], [0.008, up * 0.3, y.footLen * 0.3], shoes.second, 'tiny', { q: qx(-0.35) }); }
      if (S === 'hiTops' || S === 'boots' || S === 'cowboy') {
        const h = (S === 'cowboy' ? 0.095 : S === 'boots' ? 0.05 : 0.034) * H, over2 = id === 'jeans' || id === 'cargo' || id === 'wide' || id === 'chinos' || id === 'maxi', w2 = S === 'cowboy' ? 0.94 : 0.92;
        if (S !== 'cowboy' || !over2) { legBox(sd, shin, y.ankleY - 0.004, y.ankleY + h, legW * w2 + (over2 ? -0.004 : 0.012), legD * w2 + (over2 ? -0.004 : 0.012), shoes.color, 'major', { r: 0.01 }); if (!over2) legBox(sd, shin, y.ankleY + h - 0.012 * H, y.ankleY + h, legW * w2 + 0.018, legD * w2 + 0.018, shoes.second, 'flat'); }
        if (S === 'cowboy') { box(foot, [sd * y.legX, y.soleH + toe * 0.55, zc + y.footLen * 0.52], [fw * 0.55, toe * 0.8, y.footLen * 0.2], shoes.color, 'flat'); box(foot, [sd * y.legX, 0.012 * H, zc - y.footLen * 0.38], [fw * 0.8, 0.026 * H, y.footLen * 0.22], shoes.sole, 'flat'); }
      }
    }
  });

  hairOn(g, y, hat, { M, lod, head, lump, blob, box, both });
  hatOn(hat, y, { head, lump, blob, both, box });

  // ---------------------------------------------------------------- the ears' and the eyes' things
  if (g.face.over >= 0 && !covered && lod < 2) both((sd) => head([sd * (W / 2 + 0.005), Hh * (GUEST_EYES_V + 0.02), D * 0.21], [0.008, 0.012 * s, D * 0.58], FRAME_COLORS[g.face.over], 'tiny', { r: 0.002, rough: 0.35 }));
  if (X.studs !== undefined && !covered) both((sd) => head([sd * (W / 2 + 0.016 * s), Hh * 0.35, -D * 0.02], [0.01, 0.014, 0.014], X.studs!, 'tiny', { r: 0.004, rough: 0.3 }));
  if (X.hoops !== undefined && !covered && lod < 2) both((sd) => M.geo(B.head, new THREE.TorusGeometry(0.028 * s, 0.0065, lod === 0 ? 5 : 3, lod === 0 ? 16 : 7), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(sd * (W / 2 + 0.016 * s), y.headBase + Hh * 0.24, D * 0.02), X.hoops!, 0.35));
  if (X.sunUp !== undefined && !hat) { const up = HAIR_UP[g.hair.id] ?? 0.03; both((sd) => head([sd * 0.068 * s, Hh + up * s, D / 2 - 0.03 * s], [0.096 * s, 0.055 * s, 0.014], X.sunUp!, 'flat', { q: qx(-0.95), r: 0.01, rough: 0.2 })); head([0, Hh + (up + 0.012) * s, D / 2 - 0.03 * s], [0.06 * s, 0.012, 0.014], X.sunUp, 'tiny'); }
  return M;
}

/** how far the hair stands over the crown at the front (for what's pushed up on it), units of s */
const HAIR_UP: Partial<Record<HairId, number>> = { bald: 0.008, buzz: 0.014, horseshoe: 0.008, crop: 0.04, comb: 0.06, slick: 0.03, quiff: 0.09, mop: 0.09, shag: 0.06, afro: 0.13, straight: 0.05, waves: 0.07, lob: 0.06, bob: 0.06, ponyLow: 0.04, topBun: 0.04, curls: 0.09, perm: 0.08 };

// ------------------------------------------------------------------------------------------------ hair
interface Tools {
  M: MeshBuild; lod: 0 | 1 | 2;
  head: (c: V3, size: V3, color: number, kind?: Kind, o?: BoxOpts) => void;
  lump: (c: V3, size: V3, color: number, k?: keyof typeof RINGS, o?: { q?: THREE.Quaternion; e?: number }) => void;
  blob: (bone: number, c: V3, size: V3, color: number, k?: keyof typeof RINGS, o?: { q?: THREE.Quaternion; e?: number }) => void;
  box: (bone: number, c: V3, size: V3, color: number, kind?: Kind, o?: BoxOpts) => void;
  both: (f: (side: 1 | -1) => void) => void;
}
function hairOn(g: GuestLook, y: Layout, hat: GuestLook['hat'], t: Tools) {
  const { head, lump, blob, box, both } = t, { s, W, Hh, D, td } = y, c = g.hair.color, hi = shade(c, c > 0x909090 ? 0.92 : 1.24), tip = g.hair.tips ?? hi, sd0 = g.hair.side, id = g.hair.id;
  if (hat?.id === 'hijab') return;
  const close = hat !== null && hat.id !== 'headband' && hat.id !== 'visor';
  /** close to the head: the sides and the back from `lo` to `hi2` of its height, `th` thick */
  const sides = (lo: number, hi2: number, th: number, color = c, fwd = 0.22) => {
    const h = (hi2 - lo) * Hh, m = (hi2 + lo) / 2 * Hh, zf = D * fwd, zb = -D / 2 - th;
    head([0, m, (zf + zb) / 2], [W + 2 * th, h, zf - zb], color, 'major', { r: 0.02 * s });
  };
  /** the top: a soft cap over the crown, `vol` high */
  const cap = (vol: number, w = 1, d = 1, color = c, z = -0.01) => lump([0, Hh + vol / 2 - 0.028 * s, z], [W * w + 0.03 * s, vol + 0.06 * s, D * d + 0.03 * s], color);
  /** a fringe across the forehead, its lower edge at `v` of the head's height */
  const fringe = (v: number, tilt = 0, h = 0.1, w = 0.98, color = c) => lump([0, Hh * v + h * s / 2, D / 2 + 0.004], [W * w, h * s, 0.06 * s], color, 'mid', { q: tilt ? qz(tilt) : undefined });
  /** hair past the ears: the curtains each side of the face down to `len` below the head's base, then the length on the back */
  const longs = (o: { th: number; len: number; w?: number; back?: number; front?: number; color?: number; tipC?: number; flare?: number }) => {
    const th = o.th * s, len = o.len * y.H, cc = o.color ?? c, tc = o.tipC ?? tip, y0 = y.headBase;
    both((sd) => lump([sd * (W / 2 + th * 0.55), Hh * 0.42, -D * 0.16], [th * 2.1, Hh * 1.06, D * 0.68], cc));
    lump([0, Hh * 0.45, -D / 2 - th * 0.4], [W + 1.6 * th, Hh * 1.1, th * 2.4], cc);
    if (len > 0.01) {
      const bw = W * (o.w ?? 1) + 1.4 * th + (o.flare ?? 0) * s, z = -td / 2 - th * 0.85;
      blob(B.chest, [0, y0 + 0.03 - len * 0.42, z], [bw, len * 0.95 + 0.05, th * 2.2], cc);
      blob(B.chest, [0, y0 - len * 0.86, z], [bw * 0.94, len * 0.42, th * 2.0], tc, 'mid');
      if (o.front) both((sd) => { const fl = o.front! * y.H; blob(B.chest, [sd * (W / 2 - 0.004 * s), y0 + 0.02 - fl / 2, td / 2 + 0.014], [th * 1.9, fl + 0.05, 0.05 * s], cc, 'mid'); blob(B.chest, [sd * (W / 2 + 0.002 * s), y0 - fl, td / 2 + 0.014], [th * 2.0, fl * 0.5, 0.046 * s], tc, 'curl'); });
    }
  };
  const curlsOn = (n: number, size: number, r: number, v0: number, v1: number, color = c) => {
    // a ring of round curls about the head between two heights, the face left clear
    for (let i = 0; i < n; i++) { const a = -2.35 + (4.7 * i) / (n - 1), v = v0 + (v1 - v0) * ((i * 0.618) % 1), k = i % 2 ? shade(color, 1.18) : color; lump([Math.sin(a + Math.PI) * (W / 2 + r), Hh * v, Math.cos(a + Math.PI) * (D / 2 + r) - 0.01], [size, size, size], k, 'curl', { e: 0.85 }); }
  };
  if (close) {
    // under a hat: what shows below its band
    const short = !['straight', 'waves', 'ponyLow', 'twoBraids', 'bob', 'lob', 'braid', 'curls', 'boxBraids', 'locs', 'shag', 'mop', 'fringe', 'halfUp'].includes(id);
    if (id === 'bald') return;
    if (short) { sides(0.36, 0.78, 0.009 * s, id === 'buzz' || id === 'fade' ? mixSkin(c, g.skin, 0.35) : c, 0.16); return; }
    if (id === 'bob') { both((sd) => lump([sd * (W / 2 + 0.02 * s), Hh * 0.36, -D * 0.1], [0.075 * s, Hh * 0.86, D * 0.72], c)); lump([0, Hh * 0.36, -D / 2 - 0.018 * s], [W + 0.06 * s, Hh * 0.9, 0.085 * s], c); return; }
    if (id === 'mop') { sides(0.3, 0.8, 0.02 * s, c, 0.2); curlsOn(9, 0.075 * s, 0.016 * s, 0.3, 0.62); return; }
    if (id === 'shag') { longs({ th: 0.03, len: 0.02 }); return; }
    if (id === 'twoBraids') { sides(0.2, 0.8, 0.014 * s); both((sd) => braid(sd * (W / 2 + 0.012 * s), td / 2 + 0.01, 0.2)); return; }
    if (id === 'ponyLow') { sides(0.2, 0.8, 0.014 * s); lump([0, Hh * 0.2, -D / 2 - 0.05 * s], [0.09 * s, 0.09 * s, 0.09 * s], g.hair.tie, 'curl'); lump([0, -0.1 * s, -D / 2 - 0.075 * s], [0.12 * s, 0.3 * s, 0.1 * s], c); return; }
    if (id === 'boxBraids' || id === 'locs') { ropes(0.16, true); return; }
    longs({ th: id === 'curls' ? 0.05 : 0.034, len: id === 'lob' ? 0.06 : 0.17, front: id === 'lob' ? 0 : 0.07, flare: id === 'curls' ? 0.05 : 0 }); return;
  }
  function braid(x: number, z: number, len: number) {
    const L = len * y.H, n = t.lod === 2 ? 2 : 4;
    for (let k = 0; k < n; k++) blob(B.chest, [x, y.headBase + 0.02 * s - (L * (k + 0.5)) / n, z], [0.062 * s * (1 - k * 0.07), (L / n) * 1.22, 0.058 * s], k % 2 ? shade(c, 1.2) : c, 'curl');
    box(B.chest, [x, y.headBase + 0.008 * s - L, z], [0.036 * s, 0.022 * s, 0.036 * s], g.hair.tie, 'tiny'); blob(B.chest, [x, y.headBase - 0.03 * s - L, z], [0.05 * s, 0.06 * s, 0.045 * s], tip, 'bit');
  }
  /** locs or box braids: ropes down round the back and the sides from the crown */
  function ropes(len: number, below = false) {
    if (!below) { cap(0.07 * s, 1.02, 1.02); }
    sides(0.3, below ? 0.8 : 0.99, 0.018 * s, c, 0.2);
    const n = t.lod === 2 ? 5 : 9, L = len * y.H;
    for (let i = 0; i < n; i++) { const a = Math.PI + (-1.75 + (3.5 * i) / (n - 1)), r = 1.06, x = Math.sin(a) * W / 2 * r, z = Math.cos(a) * D / 2 * r; const k = i % 2 ? shade(c, 1.25) : c, ln = L * (0.86 + 0.14 * ((i * 0.618) % 1)); box(B.chest, [x * 1.06, y.headBase + 0.05 * s - ln / 2, Math.min(z, 0.02) - (z < 0 ? 0.012 : 0)], [0.036 * s, ln + 0.06 * s, 0.034 * s], k, t.lod === 0 ? 'major' : 'flat', { r: 0.012 * s }); if (g.hair.tips !== undefined || i % 3 === 0) box(B.chest, [x * 1.06, y.headBase + 0.05 * s - ln - 0.02 * s, Math.min(z, 0.02) - (z < 0 ? 0.012 : 0)], [0.039 * s, 0.024 * s, 0.037 * s], g.hair.tips ?? g.hair.tie, 'tiny'); }
  }
  switch (id) {
    case 'bald': return;
    case 'buzz': sides(0.44, 0.92, 0.006 * s, mixSkin(c, g.skin, 0.28), 0.2); head([0, Hh * 0.93, -0.004], [W + 0.012 * s, Hh * 0.16, D + 0.012 * s], mixSkin(c, g.skin, 0.12), 'major', { r: 0.028 * s }); return;
    case 'crop': sides(0.42, 0.94, 0.012 * s, shade(c, 1.12)); cap(0.05 * s, 1, 1.0); fringe(0.86, 0.05 * sd0, 0.07, 0.94); return;
    case 'fade': sides(0.44, 0.8, 0.005 * s, mixSkin(c, g.skin, 0.4)); head([0, Hh * 0.985, -0.002], [W + 0.018 * s, Hh * 0.28, D + 0.014 * s], c, 'major', { r: 0.03 * s }); lump([0, Hh + 0.055 * s, 0.012 * s], [W * 0.94, 0.09 * s, D * 0.96], hi, 'big', { q: qx(-0.08) }); return;
    case 'quiff': sides(0.42, 0.9, 0.009 * s, shade(c, 1.1)); cap(0.07 * s, 0.98, 0.95); lump([sd0 * 0.01, Hh + 0.075 * s, D / 2 - 0.03 * s], [W * 0.88, 0.15 * s, 0.13 * s], hi, 'big', { q: qx(-0.42) }); lump([0, Hh + 0.1 * s, -D * 0.06], [W * 0.8, 0.09 * s, D * 0.6], c, 'mid', { q: qx(0.1) }); return;
    case 'comb': sides(0.4, 0.95, 0.013 * s, c); cap(0.055 * s, 1.0, 0.98); lump([-sd0 * W * 0.12, Hh + 0.045 * s, 0.01], [W * 0.8, 0.075 * s, D * 1.02], hi, 'big', { q: qq(qz(sd0 * 0.12), qx(-0.06)) }); return;
    case 'curlTop': sides(0.44, 0.84, 0.006 * s, mixSkin(c, g.skin, 0.35)); head([0, Hh * 0.98, -0.004], [W + 0.016 * s, Hh * 0.22, D + 0.012 * s], c, 'major', { r: 0.026 * s }); for (let i = 0; i < (t.lod === 2 ? 4 : 9); i++) { const n = t.lod === 2 ? 2 : 3, r = Math.floor(i / n), k = i % n, q = t.lod === 2 ? 0.17 : 0.115; lump([(k - (n - 1) / 2) * W * (n === 2 ? 0.46 : 0.32), Hh + (0.045 + 0.02 * ((i * 0.618) % 1)) * s, D * (0.32 - r * (n === 2 ? 0.5 : 0.32))], [q * s, q * 0.95 * s, q * s], i % 2 ? hi : c, 'curl', { e: 0.85 }); } return;
    case 'spikes': sides(0.42, 0.92, 0.01 * s, c); cap(0.04 * s, 0.98, 0.98); for (let i = 0; i < 5; i++) head([(i - 2) * W * 0.2, Hh + 0.06 * s, D * (0.24 - (i % 2) * 0.34)], [0.055 * s, 0.1 * s, 0.075 * s], i % 2 ? c : hi, 'flat', { q: qq(qz(-(i - 2) * 0.16), qx(-0.18)), taperX: [1, 0.35], taperZ: [1, 0.4] }); return;
    case 'slick': sides(0.38, 0.96, 0.012 * s, c); cap(0.034 * s, 0.98, 1.0, c, -0.016 * s); for (const f of [-0.28, 0, 0.28]) lump([f * W, Hh + 0.016 * s, -0.03 * s], [W * 0.25, 0.034 * s, D * 0.98], hi, 'mid'); return;
    case 'horseshoe': sides(0.36, 0.74, 0.02 * s, c, 0.1); lump([0, Hh * 0.5, -D / 2 - 0.012 * s], [W * 0.98, Hh * 0.5, 0.055 * s], hi, 'mid'); return;
    case 'curtains': sides(0.42, 0.95, 0.022 * s, c); cap(0.07 * s, 1.04, 1.0); both((sd) => lump([sd * W * 0.28, Hh * 0.84, D / 2 + 0.006], [W * 0.5, 0.13 * s, 0.066 * s], sd > 0 ? hi : c, 'mid', { q: qz(-sd * 0.48) })); return;
    case 'mop': sides(0.36, 0.92, 0.026 * s, c, 0.2); cap(0.1 * s, 1.08, 1.06); curlsOn(t.lod === 2 ? 5 : 10, 0.092 * s, 0.012 * s, 0.56, 0.92); for (let i = 0; i < 4; i++) lump([(i - 1.5) * W * 0.27, Hh * (0.88 + 0.03 * (i % 2)), D / 2 + 0.004], [0.095 * s, 0.09 * s, 0.075 * s], i % 2 ? hi : c, 'curl', { e: 0.85 }); return;
    case 'shag': cap(0.085 * s, 1.06, 1.04); longs({ th: 0.036, len: 0.03, tipC: hi }); lump([sd0 * W * 0.2, Hh * 0.87, D / 2 + 0.004], [W * 0.64, 0.1 * s, 0.062 * s], c, 'mid', { q: qz(-sd0 * 0.34) }); lump([-sd0 * W * 0.34, Hh * 0.84, D / 2], [W * 0.34, 0.12 * s, 0.058 * s], hi, 'mid', { q: qz(sd0 * 0.5) }); return;
    case 'manBun': sides(0.38, 0.97, 0.013 * s, c); cap(0.03 * s, 0.99, 1.0); lump([0, Hh * 1.0, -D / 2 - 0.02 * s], [0.115 * s, 0.11 * s, 0.11 * s], hi, 'mid', { e: 0.9 }); head([0, Hh * 0.96, -D / 2 + 0.012 * s], [0.07 * s, 0.06 * s, 0.03 * s], g.hair.tie, 'tiny'); return;
    case 'afro': lump([0, Hh * 0.88, -0.03 * s], [W + 0.2 * s, Hh * 0.98, D + 0.17 * s], c, 'big', { e: 0.8 }); lump([0, Hh + 0.05 * s, 0.02 * s], [W + 0.09 * s, 0.17 * s, D + 0.05 * s], hi, 'big', { e: 0.85 }); return;
    case 'locs': ropes(g.man ? 0.1 : 0.17); lump([0, Hh * 0.9, D / 2], [W * 0.96, 0.05 * s, 0.05 * s], hi, 'mid'); return;
    case 'boxBraids': ropes(0.24); head([0, Hh + 0.03 * s, 0], [0.008, 0.02, D * 0.9], g.skin, 'tiny'); return;
    case 'pixie': sides(0.4, 0.95, 0.018 * s, c); cap(0.07 * s, 1.03, 1.02); lump([sd0 * W * 0.06, Hh * 0.88, D / 2 + 0.006], [W * 0.98, 0.1 * s, 0.06 * s], tip, 'mid', { q: qz(-sd0 * 0.24) }); return;
    case 'perm': lump([0, Hh * 0.8, -0.02 * s], [W + 0.1 * s, Hh * 0.72, D + 0.08 * s], c, 'big', { e: 0.7 }); cap(0.085 * s, 1.04, 1.04); curlsOn(t.lod === 2 ? 5 : 11, 0.085 * s, 0.022 * s, 0.5, 0.95); for (let i = 0; i < 3; i++) lump([(i - 1) * W * 0.33, Hh * 0.92, D / 2 + 0.004], [0.1 * s, 0.08 * s, 0.07 * s], i % 2 ? hi : c, 'curl', { e: 0.85 }); return;
    case 'bob': cap(0.07 * s, 1.08, 1.04); both((sd) => lump([sd * (W / 2 + 0.022 * s), Hh * 0.52, -D * 0.06], [0.085 * s, Hh * 1.02, D * 0.8], c)); lump([0, Hh * 0.5, -D / 2 - 0.02 * s], [W + 0.075 * s, Hh * 1.0, 0.09 * s], c); fringe(0.75, 0, 0.13, 1.02); return;
    case 'sideBob': cap(0.085 * s, 1.07, 1.04); lump([sd0 * (W / 2 + 0.024 * s), Hh * 0.42, -D * 0.04], [0.09 * s, Hh * 1.16, D * 0.84], c); lump([-sd0 * (W / 2 + 0.012 * s), Hh * 0.62, -D * 0.12], [0.05 * s, Hh * 0.72, D * 0.6], c, 'mid'); lump([0, Hh * 0.5, -D / 2 - 0.018 * s], [W + 0.06 * s, Hh * 0.96, 0.085 * s], c); lump([sd0 * W * 0.18, Hh * 0.86, D / 2 + 0.006], [W * 0.76, 0.12 * s, 0.062 * s], tip, 'mid', { q: qz(-sd0 * 0.42) }); return;
    case 'lob': cap(0.075 * s, 1.06, 1.02); longs({ th: 0.034, len: 0.07, w: 1.02, flare: 0.05 }); lump([sd0 * W * 0.16, Hh * 0.9, D / 2 + 0.004], [W * 0.74, 0.085 * s, 0.056 * s], c, 'mid', { q: qz(-sd0 * 0.3) }); return;
    case 'straight': cap(0.055 * s, 1.05, 1.02); longs({ th: 0.028, len: 0.24, w: 0.98, front: 0.12 }); both((sd) => lump([sd * W * 0.32, Hh * 0.93, D / 2 + 0.002], [W * 0.42, 0.07 * s, 0.045 * s], c, 'mid', { q: qz(-sd * 0.36) })); return;
    case 'fringe': cap(0.065 * s, 1.06, 1.03); longs({ th: 0.03, len: 0.19, w: 1.0, front: 0.09 }); fringe(0.76, 0, 0.12, 1.0); return;
    case 'waves': cap(0.09 * s, 1.08, 1.04); longs({ th: 0.046, len: 0.21, w: 1.04, front: 0.1, flare: 0.05 }); lump([sd0 * W * 0.14, Hh * 0.92, D / 2 + 0.004], [W * 0.8, 0.09 * s, 0.062 * s], c, 'mid', { q: qz(-sd0 * 0.22) }); lump([-sd0 * W * 0.38, Hh * 0.9, D / 2 - 0.004], [W * 0.26, 0.12 * s, 0.056 * s], hi, 'curl', { q: qz(sd0 * 0.4) }); return;
    case 'curls': cap(0.12 * s, 1.14, 1.1); longs({ th: 0.062, len: 0.12, w: 1.06, flare: 0.09 }); curlsOn(t.lod === 2 ? 4 : 9, 0.12 * s, 0.03 * s, 0.1, 0.8); for (let i = 0; i < 3; i++) lump([(i - 1) * W * 0.34, Hh * 0.95, D / 2], [0.12 * s, 0.1 * s, 0.08 * s], i % 2 ? hi : c, 'curl', { e: 0.85 }); return;
    case 'halfUp': cap(0.05 * s, 1.04, 1.02); longs({ th: 0.032, len: 0.2, front: 0.09 }); lump([0, Hh + 0.075 * s, -D * 0.22], [0.125 * s, 0.12 * s, 0.12 * s], hi, 'mid', { e: 0.9 }); head([0, Hh + 0.022 * s, -D * 0.2], [0.085 * s, 0.03 * s, 0.085 * s], g.hair.tie, 'tiny'); return;
    case 'ponyHigh': sides(0.36, 0.97, 0.016 * s, c); cap(0.04 * s, 1.0, 1.0); head([0, Hh + 0.045 * s, -D * 0.3], [0.085 * s, 0.05 * s, 0.085 * s], g.hair.tie, 'flat'); lump([0, Hh + 0.09 * s, -D * 0.5], [0.13 * s, 0.13 * s, 0.17 * s], c, 'mid', { q: qx(-0.5) }); lump([0, Hh * 0.5, -D / 2 - 0.1 * s], [0.125 * s, Hh * 1.05, 0.11 * s], c, 'big', { q: qx(0.08) }); lump([0, -Hh * 0.12, -D / 2 - 0.085 * s], [0.1 * s, Hh * 0.46, 0.09 * s], tip, 'mid', { q: qx(0.2) }); return;
    case 'ponyLow': sides(0.3, 0.98, 0.016 * s, c); cap(0.05 * s, 1.02, 1.0); lump([sd0 * W * 0.1, Hh * 0.93, D / 2 + 0.002], [W * 0.86, 0.075 * s, 0.05 * s], c, 'mid', { q: qz(-sd0 * 0.2) }); head([0, Hh * 0.24, -D / 2 - 0.03 * s], [0.075 * s, 0.04 * s, 0.06 * s], g.hair.tie, 'flat'); lump([0, -0.09 * s, -D / 2 - 0.07 * s], [0.13 * s, 0.32 * s, 0.11 * s], c, 'big', { q: qx(0.1) }); lump([0, -0.24 * s, -D / 2 - 0.045 * s], [0.09 * s, 0.12 * s, 0.08 * s], tip, 'mid'); return;
    case 'topBun': sides(0.34, 0.97, 0.016 * s, c); cap(0.04 * s, 1.0, 1.0); lump([0, Hh + 0.105 * s, -D * 0.12], [0.17 * s, 0.15 * s, 0.16 * s], hi, 'big', { e: 0.9 }); head([0, Hh + 0.036 * s, -D * 0.12], [0.11 * s, 0.026 * s, 0.11 * s], g.hair.tie, 'tiny'); both((sd) => head([sd * (W / 2 + 0.002), Hh * 0.52, D * 0.3], [0.018 * s, Hh * 0.5, 0.026 * s], c, 'tiny')); return;
    case 'lowBun': sides(0.32, 0.98, 0.016 * s, c); cap(0.045 * s, 1.01, 1.0); both((sd) => lump([sd * W * 0.27, Hh * 0.95, D / 2], [W * 0.5, 0.06 * s, 0.045 * s], sd > 0 ? c : hi, 'mid', { q: qz(-sd * 0.22) })); lump([0, Hh * 0.28, -D / 2 - 0.06 * s], [0.17 * s, 0.14 * s, 0.12 * s], hi, 'big', { e: 0.85 }); return;
    case 'spaceBuns': sides(0.34, 0.97, 0.018 * s, c); cap(0.045 * s, 1.02, 1.0); both((sd) => { lump([sd * W * 0.36, Hh + 0.075 * s, -D * 0.06], [0.135 * s, 0.13 * s, 0.13 * s], tip, 'mid', { e: 0.9 }); head([sd * W * 0.33, Hh + 0.018 * s, -D * 0.05], [0.08 * s, 0.024 * s, 0.08 * s], g.hair.tie, 'tiny'); }); fringe(0.86, 0, 0.07, 0.96); return;
    case 'braid': sides(0.3, 0.98, 0.02 * s, c); cap(0.06 * s, 1.04, 1.02); lump([sd0 * W * 0.12, Hh * 0.92, D / 2 + 0.002], [W * 0.84, 0.08 * s, 0.054 * s], c, 'mid', { q: qz(-sd0 * 0.24) }); lump([sd0 * (W / 2 + 0.01 * s), Hh * 0.12, -D * 0.05], [0.09 * s, Hh * 0.5, 0.14 * s], c, 'mid'); braid(sd0 * (W / 2 - 0.012 * s), td / 2 + 0.022, 0.2); return;
    case 'twoBraids': sides(0.26, 0.98, 0.018 * s, c); cap(0.045 * s, 1.02, 1.0); both((sd) => braid(sd * (W / 2 + 0.006 * s), td / 2 + 0.014, 0.17)); return;
    case 'puff': sides(0.34, 0.97, 0.013 * s, c); cap(0.026 * s, 0.99, 0.99); lump([0, Hh + 0.085 * s, -D * 0.34], [0.26 * s, 0.22 * s, 0.22 * s], c, 'big', { e: 0.85 }); lump([0, Hh + 0.12 * s, -D * 0.3], [0.18 * s, 0.14 * s, 0.16 * s], hi, 'mid', { e: 0.9 }); head([0, Hh + 0.012 * s, -D * 0.22], [0.13 * s, 0.03 * s, 0.13 * s], g.hair.tie, 'flat'); return;
  }
}
function mixSkin(hair: number, skin: number, k: number) { const f = (sh: number) => Math.round(((hair >> sh) & 255) * (1 - k) + ((skin >> sh) & 255) * k); return (f(16) << 16) | (f(8) << 8) | f(0); }

// ------------------------------------------------------------------------------------------------ hats
function hatOn(hat: GuestLook['hat'], y: Layout, t: Pick<Tools, 'head' | 'lump' | 'blob' | 'both' | 'box'>) {
  if (!hat) return;
  const { head, lump, blob, both, box } = t, { s, W, Hh, D, td } = y, c = hat.color, d = hat.second, cw = W + 0.035 * s, cd = D + 0.035 * s;
  switch (hat.id) {
    case 'cap': case 'trucker':
      head([0, Hh * 0.93, -0.004], [cw, Hh * 0.4, cd], c, 'major', { r: 0.05 * s, taperX: [1, 0.94] }); head([0, Hh * 0.745, D / 2 + 0.066 * s], [W * 0.84, 0.018, 0.15 * s], d, 'flat', { q: qx(0.1), r: 0.008 });
      if (hat.id === 'trucker') head([0, Hh * 0.95, cd / 2 - 0.006], [cw * 0.8, Hh * 0.3, 0.018], 0xf3f2ee, 'flat', { r: 0.01 }); head([0, Hh * 0.94, cd / 2 + 0.002], [0.05 * s, 0.045 * s, 0.012], d, 'flat', { r: 0.006 }); head([0, Hh * 1.135, 0], [0.026 * s, 0.014, 0.026 * s], d, 'tiny');
      return;
    case 'capBack': head([0, Hh * 0.93, -0.004], [cw, Hh * 0.4, cd], c, 'major', { r: 0.05 * s, taperX: [1, 0.94] }); head([0, Hh * 0.75, -D / 2 - 0.066 * s], [W * 0.84, 0.018, 0.14 * s], d, 'flat', { q: qx(-0.12), r: 0.008 }); head([0, Hh * 0.79, cd / 2], [W * 0.36, 0.028 * s, 0.01], d, 'tiny'); return;
    case 'beanie':
      // (repair, 2026-12-22) a block over the crown first, as the cap has: a rounded lump alone left the head's square
      // corners out in the knit; the lump on it is the soft top
      head([0, Hh * 0.93, -0.004], [W + 0.042 * s, Hh * 0.4, D + 0.042 * s], c, 'major', { r: 0.05 * s, taperX: [1, 0.94], taperZ: [1, 0.95] });
      lump([0, Hh * 1.02, -0.008 * s], [W + 0.018 * s, Hh * 0.56, D + 0.014 * s], c, 'big', { e: 0.62 }); head([0, Hh * 0.8, -0.004], [W + 0.048 * s, 0.062 * s, D + 0.048 * s], d, 'major', { r: 0.014 * s }); return;
    case 'bucket': head([0, Hh * 0.98, -0.004], [cw, Hh * 0.38, cd], c, 'major', { r: 0.03 * s, taperX: [1, 0.9], taperZ: [1, 0.9] }); head([0, Hh * 0.8, 0], [W + 0.15 * s, 0.062 * s, D + 0.15 * s], c, 'major', { r: 0.012 * s, taperX: [1, 0.8], taperZ: [1, 0.8] }); head([0, Hh * 0.845, 0], [cw + 0.006, 0.02 * s, cd + 0.006], d, 'flat'); return;
    case 'cowboy':
      head([0, Hh * 1.04, -0.004], [W * 0.98, Hh * 0.5, D * 1.02], c, 'major', { r: 0.05 * s, taperX: [1.04, 0.74], taperZ: [1, 0.92] }); head([0, Hh * 1.285, -0.004], [W * 0.16, 0.02 * s, D * 0.78], shade(c, 0.7), 'tiny'); head([0, Hh * 0.855, -0.004], [W * 1.0 + 0.02 * s, 0.032 * s, D * 1.02 + 0.02 * s], d, 'flat');
      head([0, Hh * 0.81, 0], [W + 0.13 * s, 0.024 * s, D + 0.27 * s], c, 'major', { r: 0.008 * s }); both((sd) => head([sd * (W / 2 + 0.1 * s), Hh * 0.845, 0], [0.1 * s, 0.022 * s, D + 0.16 * s], shade(c, 1.06), 'major', { q: qz(sd * 0.55), r: 0.008 * s }));
      return;
    case 'headband': head([0, Hh * 0.86, -0.002], [W + 0.05 * s, 0.034 * s, D + 0.05 * s], c, 'flat', { r: 0.008 }); return;
    case 'visor': head([0, Hh * 0.8, -0.002], [W + 0.045 * s, 0.045 * s, D + 0.045 * s], c, 'flat', { r: 0.01 }); head([0, Hh * 0.77, D / 2 + 0.068 * s], [W * 0.86, 0.016, 0.15 * s], c, 'flat', { q: qx(0.14), r: 0.008 }); return;
    case 'hijab': {
      // round the face, over the crown and the ears, down the neck, a fold across the chest and one back over the shoulder
      lump([0, Hh * 0.6, -0.034 * s], [W + 0.075 * s, Hh * 1.24, D + 0.02 * s], c, 'big', { e: 0.55 }); head([0, Hh + 0.012 * s, D * 0.24], [W + 0.03 * s, 0.05 * s, D * 0.6], c, 'major', { r: 0.02 * s }); head([0, Hh * 0.925, D / 2 - 0.004], [W * 0.98, 0.05 * s, 0.03 * s], d, 'flat', { r: 0.01 });
      both((sd) => head([sd * (W / 2 + 0.004 * s), Hh * 0.45, D * 0.24], [0.045 * s, Hh * 1.0, D * 0.54], c, 'major', { r: 0.016 * s })); head([0, -0.004 * s, D * 0.22], [W + 0.03 * s, 0.05 * s, D * 0.6], c, 'major', { r: 0.02 * s });
      blob(B.chest, [0, y.shoulderTop - 0.02 * s, 0.004], [y.tw * 0.86, 0.13 * s, td + 0.06 * s], c, 'big', { e: 0.6 }); box(B.chest, [0.05 * s, y.shoulderTop - 0.08 * s, td / 2 + 0.018], [0.15 * s, 0.15 * s, 0.02], d, 'flat', { q: qz(0.35), r: 0.01 });
      void qy; return;
    }
  }
}

/** the head's own block and the hat over it, each alone (the checks: no part of a head outside its hat) */
export function headAndHat(g: GuestLook, lod: 0 | 1 | 2) {
  const y = guestLayout(g), H = new MeshBuild([-1, -1]), M = new MeshBuild([-1, -1]);
  headBlock(g, y, lod, H);
  const box = (bone: number, c: V3, size: V3, color: number, kind: Kind = 'major', o: BoxOpts = {}) => { const n = o.seg !== undefined ? Math.min(o.seg, SEG[kind][lod]) : SEG[kind][lod]; if (n >= 0) M.box(bone, c, size, color, { ...o, seg: n }); };
  const blob: Tools['blob'] = (bone, c, size, color, k = 'big', o = {}) => { const n = RINGS[k][lod]; if (n >= 0) M.blob(bone, c, size, color, { seg: n, q: o.q, e: o.e }); };
  hatOn(g.hat, y, { box, blob, both: (f) => { f(1); f(-1); }, head: (c, size, color, kind, o) => box(B.head, [c[0], y.headBase + c[1], c[2]], size, color, kind, o), lump: (c, size, color, k, o) => blob(B.head, [c[0], y.headBase + c[1], c[2]], size, color, k, o) });
  return { head: { pos: H.pos, idx: H.idx }, hat: { pos: M.pos, idx: M.idx }, base: y.headBase, high: y.Hh, wide: y.W, deep: y.D };
}
