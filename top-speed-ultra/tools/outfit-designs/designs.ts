// DESIGNS ONLY (2026-12-22): four outfit ideas, both fits, drawn on the game's own figure for the owner to say yes or no to.
// Nothing in src/ imports this file: they are not in the game, the cases, the store or the odds. shoot.mjs draws the pictures.
import * as T from 'three';
import type { Layout } from '../../src/onfoot/blocky/figure';
import type { MeshBuild, V3 } from '../../src/onfoot/blocky/geo';
import type { Look } from '../../src/onfoot/blocky/spec';
import { B } from '../../src/onfoot/people/body';
import { FAB } from '../../src/ultra/wardrobe/cloth';
import { fitted as gameFitted } from '../../src/ultra/wardrobe/fit';
import { details as gameDetails } from '../../src/ultra/wardrobe/details';
import { col, Kit, mixN, step, type P2, type Side } from '../../src/ultra/wardrobe/parts';
import { shoe } from '../../src/ultra/wardrobe/crown';

const GOLD = 0xe9bb62, PEARL = 0xfdf6ec, SEA = 0x0f6f78, DEEP = 0x083e4c, AQUA = 0x7ff0e0, WHITE = 0xf1ece4;
const GREEN = 0x17523f, GREEN_E = 0x3f8f73, CREAM = 0xf2e6cd, MUSTARD = 0xe5a92f;
const SAND = 0xb98a56, SAND_E = 0xe0b982, HIDE = 0x4a2c1a, HIDE_E = 0x87583a, SCARLET = 0xd23a22, RUST = 0x9c3f22, RUST_E = 0xd57a50, BRASS = 0xdcae5c;

export function fitted(base: Look, sel?: any): Look {
  if (!sel?.design) return gameFitted(base, sel);
  const muse = sel.fit === 'muse', d = sel.design as string, l: Look = { ...base, acc: { ...base.acc }, pieces: { top: d + (muse ? ':muse' : '') } }, fab: NonNullable<Look['fabrics']> = []; l.fabrics = fab;
  if (base.top.kind === 'dress') { l.skirt = undefined; l.bottom = { kind: 'trousers', color: 0x25232b }; l.outer = null; }
  l.acc.pocketSquare = undefined;
  const tee = (c: number, f: number) => { l.top = { kind: 'tee', color: c, sleeve: 'short' }; l.outer = null; fab.push([c, f, undefined, 'top']); };
  const coat = (c: number, f: number, edge: number, puff: number, cuff?: number) => { l.outer = { kind: 'coat', color: c, sleeve: 'long', edge, puff, cuff }; fab.push([c, f, edge, 'top']); };
  const legs = (c: number, f: number, edge: number) => { l.bottom = { kind: 'trousers', color: c, edge, rough: 0.7 }; fab.push([c, f, edge, 'bottom']); };
  const feet = (kind: Look['shoes']['kind'], c: number, sole: number, edge: number) => { l.shoes = { kind, color: c, sole, edge, rough: 0.4 }; fab.push([c, FAB.leather, edge, 'shoes']); };
  if (d === 'orange_grove') tee(muse ? 0x8fc3e4 : 0xf4efe0, FAB.cotton);
  if (d === 'pier_club') { tee(muse ? 0xf0c04e : 0xc9ccd0, FAB.cotton); if (muse) coat(CREAM, FAB.wool, 0xffffff, 0.008); else coat(GREEN, FAB.rib, GREEN_E, 0.004); }
  if (d === 'santa_ana') { tee(0x2d2622, FAB.cotton); coat(muse ? RUST : SAND, FAB.wool, muse ? RUST_E : SAND_E, 0.006); legs(muse ? 0x2f2a30 : 0x3c3230, FAB.tech, 0x6b5a52); feet('chunky', HIDE, muse ? 0xe39a3a : 0xc9803a, HIDE_E); l.gloves = 0x35221a; fab.push([0x35221a, FAB.leather, undefined, 'gloves']); l.acc.rings = undefined; l.acc.fitBand = undefined; l.acc.watch = undefined; }
  if (d === 'high_tide') { tee(DEEP, FAB.satin); coat(muse ? SEA : WHITE, muse ? FAB.velvet : FAB.wool, muse ? 0x3fb0b0 : 0xffffff, 0.004); legs(muse ? DEEP : 0xe6dfd4, muse ? FAB.satin : FAB.wool, muse ? 0x2b8a90 : 0xffffff); feet('sneakers', WHITE, muse ? 0xcf9b45 : 0x0c4a55, 0xffffff); l.acc.hoops = undefined; l.acc.fitBand = undefined; l.acc.bangle = undefined; l.acc.watch = undefined; }
  return l;
}

const both = (k: Kit, f: (sd: Side, m: (p: P2[]) => P2[]) => void) => k.sides((sd) => f(sd, (p) => p.map(([x, y]): P2 => [sd * x, y])));
const F = (k: Kit) => (x: number, y: number, l: number): V3 => [x * k.H, y * k.H, k.fz + l * k.H];
function ring(k: Kit, r: number, c: number, fab: number, low = 0.752, open = 0) {
  const { H, fz } = k, P = (x: number, y: number, z: number): V3 => [x * H, y * H, z], h = (s: Side): V3[] => [P(s * Math.max(open, 0.0001), low, fz + 0.002 * H), P(s * Math.max(0.045, open + 0.012), low + 0.007, fz + 0.002 * H), P(s * 0.082, low + 0.021, fz - 0.001 * H), P(s * 0.106, 0.783, fz * 0.55), P(s * 0.108, 0.785, -fz * 0.5), P(s * 0.075, 0.777, -fz - 0.001 * H)];
  k.tube(B.chest, open ? [...h(1), P(0, 0.768, -fz - 0.002 * H), ...h(-1).reverse()] : [...h(1).slice(1), P(0, 0.768, -fz - 0.002 * H), ...h(-1).slice(1).reverse(), P(0, low, fz + 0.002 * H)], r, 8, c, fab, { closed: !open, smooth: 44 });
}
/** a pearl: a round bead, a gold setting under it */
function pearl(k: Kit, b: number, c: V3, r: number, sway = 0) { k.as(FAB.satin, () => k.m.geo(b, new T.SphereGeometry(r * 1.12 * k.H, 10, 7), new T.Matrix4().makeTranslation(...c), 0xfff6ea, 0.2), sway); }
const disc = (x: number, y: number, r: number, n = 24): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r]);
/** a fat leaf printed or stitched flat */
const leaf2 = (x: number, y: number, a: number, l: number, w: number): P2[] => [[0, 0], [0.25, 0.8], [0.55, 1], [1, 0], [0.55, -1], [0.25, -0.8]].map(([u, v]): P2 => [x + Math.cos(a) * u * l - Math.sin(a) * v * w, y + Math.sin(a) * u * l + Math.cos(a) * v * w]);

// ------------------------------------------------------------------------------------------- COMMON: Orange Grove
function grove(k: Kit, muse: boolean) {
  const C = muse ? 0x8fc3e4 : 0xf4efe0, O = 0xee7f1d, L = 0x4e8a3a, T1 = muse ? 0xfff4e2 : O;
  ring(k, 0.0105, T1, FAB.rib);
  k.belt(0.374, 0.017, 0.006, C, FAB.cotton, { r: 0.004 });
  both(k, (sd) => { k.cuff(sd, 0.068, 0.09, 0.0066, T1, FAB.rib, { r: 0.004 }); k.stitch(B.hips, [0, 0.3855], [sd * (k.half(0.385) / k.H - 0.014), 0.3855], muse ? 0x5f95ba : 0xc9b79c, 0.0018); });
  // a small woven tab at the hem
  k.plate(B.hips, [[-0.112, 0.39], [-0.092, 0.39], [-0.092, 0.412], [-0.112, 0.412]], 0.001, 0.003, muse ? O : L, FAB.cotton);
  if (!muse) {
    const x = 0, y = 0.655, R = 0.047;
    k.plate(B.chest, disc(x, y, R, 32), 0.001, 0.0014, O, FAB.cotton); k.plate(B.chest, disc(x, y, R * 0.88, 32), 0.0014, 0.0016, 0xffe3b3, FAB.cotton);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.2, p = (r: number, d: number): P2 => [x + Math.cos(a + d) * R * r, y + Math.sin(a + d) * R * r]; k.plate(B.chest, [p(0.14, 0), p(0.74, -0.31), p(0.8, 0), p(0.74, 0.31)], 0.0018, 0.002, 0xf79a35, FAB.cotton); }
    k.plate(B.chest, leaf2(0.006, 0.7, 0.45, 0.05, 0.0125), 0.002, 0.0016, L, FAB.cotton); k.strip(B.chest, [0.01, 0.702], [0.047, 0.72], 0.002, 0.004, 0xbfe09a, FAB.cotton);
    // the back: one small orange under the neck
    k.plate(B.chest, disc(0, 0.725, 0.012, 20), 0.001, 0.0014, O, FAB.cotton, { back: true }); k.plate(B.chest, leaf2(0.002, 0.737, 0.5, 0.017, 0.0045), 0.001, 0.0016, L, FAB.cotton, { back: true });
  } else {
    // a spray of orange blossom, and the hem tied in a knot at the hip
    const bloom = (x: number, y: number, r: number, back = false) => { for (let i = 0; i < 5; i++) k.plate(B.chest, leaf2(x, y, (i / 5) * 6.2832 + 0.3, r, r * 0.4), 0.0016 + i * 0.0002, 0.0016, 0xfffaf0, FAB.cotton, { back }); k.plate(B.chest, disc(x, y, r * 0.24, 14), 0.003, 0.002, O, FAB.cotton, { back }); };
    for (const [x, y, a] of [[-0.02, 0.67, 2.7], [0.03, 0.63, -0.5], [0.0, 0.69, 1.2], [-0.03, 0.63, 3.9]]) k.plate(B.chest, leaf2(x, y, a, 0.042, 0.011), 0.0008, 0.0014, L, FAB.cotton);
    bloom(0.008, 0.66, 0.036); bloom(-0.043, 0.645, 0.024); bloom(0.048, 0.683, 0.02); bloom(0, 0.725, 0.014, true);
    const f = F(k), x = 0.075; k.tube(B.hips, [f(x - 0.075, 0.39, 0.004), f(x - 0.03, 0.4, 0.01), f(x, 0.392, 0.014)], (t) => 0.004 + 0.008 * t, 8, C, FAB.cotton); k.tube(B.hips, [f(x + 0.05, 0.4, 0.002), f(x + 0.02, 0.4, 0.01), f(x, 0.392, 0.014)], (t) => 0.004 + 0.008 * t, 8, C, FAB.cotton);
    k.box(B.hips, f(x, 0.392, 0.016), [0.026 * k.H, 0.03 * k.H, 0.022 * k.H], C, FAB.cotton, { r: 0.012 }); for (const s of [-1, 1]) k.tube(B.hips, [f(x, 0.385, 0.017), f(x + s * 0.016, 0.362, 0.022), f(x + s * 0.022, 0.335, 0.018)], (t) => 0.006 + 0.007 * t, 8, C, FAB.cotton, { flat: 0.5 });
  }
}

// ------------------------------------------------------------------------------------------- RARE: Pier Club
function pier(k: Kit, muse: boolean) {
  const { H, fz } = k, f = F(k), waist = k.half(0.5) / H, sh = k.half(0.77) / H, BODY = muse ? CREAM : GREEN, BE = muse ? 0xffffff : GREEN_E, RIB = muse ? 0x1d3f63 : 0x103d2f, LINE = muse ? 0xf0c04e : MUSTARD, IN = muse ? 0xf0c04e : 0xc9ccd0, hem = muse ? 0.43 : 0.379;
  // the hoodie (Classic) or the high knit (Muse) underneath
  k.plate(B.chest, [[-0.07, 0.492], [0.07, 0.492], [0.085, 0.775], [-0.085, 0.775]], 0, 0.003, IN, muse ? FAB.rib : FAB.cotton);
  if (muse) { for (const [r, l] of [[0.0135, 0.757], [0.0125, 0.775]]) ring(k, r, IN, FAB.rib, l); k.belt(0.386, 0.03, 0.003, IN, FAB.rib); k.belt(0.415, 0.05, 0.001, IN, FAB.rib); }
  else {
    // a hood lying on the back, its edge round the neck, two cords
    k.tube(B.chest, [f(0.028, 0.735, 0.012), f(0.07, 0.762, 0.012), [0.118 * H, 0.79 * H, 0], [0.09 * H, 0.782 * H, -fz - 0.018 * H], [0, 0.765 * H, -fz - 0.03 * H], [-0.09 * H, 0.782 * H, -fz - 0.018 * H], [-0.118 * H, 0.79 * H, 0], f(-0.07, 0.762, 0.012), f(-0.028, 0.735, 0.012)], 0.0185, 9, IN, FAB.cotton, { smooth: 40 });
    k.box(B.chest, [0, 0.722 * H, -fz - 0.022 * H], [0.175 * H, 0.115 * H, 0.05 * H], IN, FAB.cotton, { r: 0.03 }); k.box(B.chest, [0, 0.674 * H, -fz - 0.02 * H], [0.09 * H, 0.05 * H, 0.04 * H], IN, FAB.cotton, { r: 0.025 });
    for (const s of [-1, 1]) { k.tube(B.chest, [f(s * 0.026, 0.735, 0.02), f(s * 0.028, 0.69, 0.017), f(s * 0.024, 0.645 + s * 0.008, 0.016)], 0.0035, 6, 0xf6f6f2, FAB.cotton); k.box(B.chest, f(s * 0.024, 0.64 + s * 0.008, 0.016), [0.008 * H, 0.014 * H, 0.008 * H], LINE, FAB.metal); }
  }
  both(k, (sd, m) => {
    const inner = muse ? 0.052 : 0.004;
    k.plate(B.chest, m(muse ? [[inner, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.766], [0.07, 0.766], [inner + 0.006, 0.71]] : [[inner, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.766], [0.075, 0.766], [inner, 0.61]]), sd === 1 ? 0.002 : 0, 0.011, BODY, muse ? FAB.wool : FAB.rib, { edge: BE });
    k.plate(B.hips, m([[inner, hem + 0.012], [k.half(0.4) / H - 0.012, hem + 0.012], [k.half(0.4) / H - 0.012, 0.506], [inner, 0.506]]), sd === 1 ? 0.002 : 0, 0.011, BODY, muse ? FAB.wool : FAB.rib, { edge: BE });
    // knitted neck, cuffs and hem with two stripes
    k.cuff(sd, 0.248, 0.281, 0.007, RIB, FAB.rib, { r: 0.007 }); for (const t of [0.256, 0.268]) k.cuff(sd, t, t + 0.0055, 0.0085, LINE, FAB.rib, { r: 0.002 });
    // welt pockets in leather
    k.plate(B.hips, m([[0.076, hem + 0.03], [0.088, hem + 0.025], [0.112, hem + 0.088], [0.1, hem + 0.093]]), 0.012, 0.004, muse ? RIB : CREAM, FAB.leather, { edge: 0xffffff });
    if (muse) { k.cuff(sd, -0.043, 0.04, 0.012, RIB, FAB.wool, { r: 0.02, edge: 0x4f7ba8 }); k.cuff(sd, 0.036, 0.043, 0.0135, LINE, FAB.thread); } else { k.cuff(sd, -0.034, 0.146, 0.0065, CREAM, FAB.leather, { r: 0.016, edge: 0xffffff }); k.cuff(sd, 0.151, 0.25, 0.006, CREAM, FAB.leather, { r: 0.014, edge: 0xffffff }); k.cuff(sd, -0.038, -0.028, 0.0115, GREEN, FAB.rib, { edge: GREEN_E }); for (const t of [0.1, 0.112]) k.cuff(sd, t, t + 0.006, 0.0085, t < 0.105 ? GREEN : LINE, FAB.thread, { r: 0.002 }); }
    // piping down the front
    k.path(B.chest, m(muse ? [[inner + 0.003, 0.495], [inner + 0.008, 0.71], [0.072, 0.763]] : [[inner + 0.004, 0.495], [inner + 0.004, 0.61], [0.077, 0.763]]), 0.005, 0.0135, LINE, FAB.thread);
  });
  k.belt(hem, 0.03, 0.013, RIB, FAB.rib, { r: 0.006, bone: B.hips, side: 0.008 }); for (const d of [-0.007, 0.005]) k.belt(hem + d, 0.005, 0.0145, LINE, FAB.rib, { r: 0.002, bone: B.hips, side: 0.0095 });
  if (muse) { k.plate(B.hips, [[-0.048, hem - 0.017], [0.048, hem - 0.017], [0.048, hem + 0.02], [-0.048, hem + 0.02]], 0.012, 0.004, IN, FAB.rib); ring(k, 0.016, RIB, FAB.rib, 0.738, 0.064); ring(k, 0.0055, LINE, FAB.rib, 0.724, 0.066); }
  else for (const y of [0.6, 0.562, 0.524]) k.button(B.chest, 0.013, y, 0.013, 0.0078, BRASS); if (!muse) for (const y of [0.47, 0.43]) k.button(B.hips, 0.013, y, 0.013, 0.0078, BRASS);
  // the badge: a pier over two lines of water, in felt (ours); large on the back
  const badge = (x: number, y: number, s: number, l: number, back: boolean) => {
    const o = { back }, X = (a: number) => x + a * s, Y = (a: number) => y + a * s, q = (p: P2[], h: number, c: number) => k.plate(B.chest, p.map(([a, b]): P2 => [X(a), Y(b)]), l + h, 0.0022, c, FAB.wool, o);
    q(disc(0, 0, 1.12, 32), 0, LINE); q(disc(0, 0, 1, 32), 0.0012, muse ? 0xffffff : 0x0d3528);
    const ink = muse ? RIB : CREAM;
    q([[-0.72, 0.2], [0.72, 0.2], [0.72, 0.34], [-0.72, 0.34]], 0.0024, ink); for (const a of [-0.55, -0.18, 0.18, 0.55]) q([[a - 0.06, -0.32], [a + 0.06, -0.32], [a + 0.06, 0.22], [a - 0.06, 0.22]], 0.0022, ink);
    q([[0.08, 0.34], [0.5, 0.34], [0.5, 0.56], [0.29, 0.74], [0.08, 0.56]], 0.0026, muse ? 0xe2603c : MUSTARD);
    for (const [b, w] of [[-0.42, 0.66], [-0.64, 0.44]]) for (let i = 0; i < 6; i++) { const a = mixN(-w, w, i / 6), c = mixN(-w, w, (i + 1) / 6), h = (n: number) => 0.05 * (n % 2 ? 1 : -1); q([[a, b + h(i) - 0.05], [c, b + h(i + 1) - 0.05], [c, b + h(i + 1) + 0.05], [a, b + h(i) + 0.05]], 0.003, LINE); }
  };
  badge(muse ? 0.094 : 0.087, muse ? 0.655 : 0.662, 0.024, 0.013, false); badge(0, muse ? 0.64 : 0.575, muse ? 0.064 : 0.055, 0.001, true);
}

// ------------------------------------------------------------------------------------------- EPIC: Santa Ana
function wind(k: Kit, muse: boolean) {
  const { H, fz, y } = k, f = F(k), C = muse ? RUST : SAND, E = muse ? RUST_E : SAND_E, SC = muse ? 0xf0a52e : SCARLET, waist = k.half(0.5) / H, sh = k.half(0.77) / H;
  // the coat: a storm flap across the chest, a stand collar, epaulettes, long skirts that fly
  k.plate(B.chest, [[-waist + 0.012, 0.492], [0.02, 0.492], [0.02, 0.77], [-sh + 0.014, 0.77]], 0, 0.008, C, FAB.wool, { edge: E });
  k.plate(B.chest, [[-0.055, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.77], [-0.02, 0.77], [-0.075, 0.7]], 0.006, 0.0075, C, FAB.wool, { edge: E });
  k.plate(B.chest, muse ? [[-0.072, 0.7], [-0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.024, 0.67], [0.03, 0.628]] : [[-0.074, 0.7], [-0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.024, 0.655], [-0.066, 0.655]], 0.0125, 0.006, HIDE, FAB.leather, { edge: HIDE_E });
  for (const yy of [0.535, 0.58, 0.625]) { k.button(B.chest, -0.043, yy, 0.014, 0.0068, BRASS); k.button(B.chest, 0.02, yy - 0.004, 0.014, 0.0068, BRASS); }
  k.plate(B.chest, [[-sh + 0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.026, 0.672], [0, 0.645], [-sh + 0.026, 0.672]], 0.002, 0.007, HIDE, FAB.leather, { back: true, edge: HIDE_E });
  // the sun in a gust of wind, stitched on the back
  const O = 0.578; k.plate(B.chest, disc(0, O, 0.021, 22), 0.001, 0.003, SC, FAB.thread, { back: true }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; k.leaf(B.chest, [Math.cos(a) * 0.026, O + Math.sin(a) * 0.026], a + 0.6, 0.021, 0.009, 0.001, BRASS, true); }
  k.drape; const long = muse ? 0.215 : 0.14;
  k.sides((sd) => k.drape(sd, (u, v) => { const a = mixN((muse ? 0.42 : 0.2) + 0.14 * v, 1 - 0.02 * v, u), yy = mixN(0.505, long + (1 - u) * (muse ? 0.09 : 0.03), v), wave = 0.012 * v * Math.sin(u * 15 + sd); return k.round(sd, a, 0.011 + 0.075 * v * v * (0.3 + 0.7 * u) + 0.018 * v + wave, yy); },
    24, 12, (u, v) => col(C, 0.95 + 0.14 * Math.sin(u * 15 + sd) * v), FAB.wool, { lining: SC, liningFab: FAB.satin, follow: 0.5, sway: (_u, v) => v * v * 0.6, band: [0.93, 0.985, HIDE, FAB.leather], facing: [0.08, HIDE, FAB.leather] }));
  if (muse) { // a wrap of layered panels over the trousers
    for (const [d, hem, c, off] of [[0, 0.262, 0x6b2a1a, 0.008], [0.004, 0.33, SC, 0.013]] as [number, number, number, number][]) k.sides((sd) => k.drape(sd, (u, v) => { const yy = mixN(0.488, hem + (sd > 0 ? 0.045 * (1 - u) : -0.02 * (1 - u)), v); return k.round(sd, u * 0.6 + 0.0001, off + 0.026 * v + 0.005 * v * Math.sin(u * 26), yy); }, 18, 6, (u) => col(c, 0.92 + 0.14 * Math.sin(u * 26)), FAB.wool, { lining: 0x3a1810, follow: 0.55, sway: (_u, v) => v * v * 0.3 + d, band: [0.9, 0.97, BRASS, FAB.thread] })); }
  // the belts, the pouches, the slung strap and its case
  k.belt(0.497, 0.028, 0.0165, HIDE, FAB.leather, { bone: B.hips, edge: HIDE_E }); k.plate(B.hips, [[-0.026, 0.478], [0.026, 0.478], [0.026, 0.516], [-0.026, 0.516]], 0.018, 0.006, BRASS, FAB.metal); k.plate(B.hips, [[-0.016, 0.486], [0.016, 0.486], [0.016, 0.508], [-0.016, 0.508]], 0.0205, 0.0055, HIDE, FAB.leather);
  for (const x of muse ? [0.095] : [-0.09, 0.09]) { k.box(B.hips, f(x, 0.459, 0.03), [0.055 * H, 0.056 * H, 0.034 * H], HIDE, FAB.leather, { r: 0.008, edge: HIDE_E }); k.box(B.hips, f(x, 0.476, 0.032), [0.059 * H, 0.026 * H, 0.037 * H], 0x6b4228, FAB.leather, { r: 0.006, edge: 0xa87650 }); k.box(B.hips, f(x, 0.464, 0.051), [0.011 * H, 0.013 * H, 0.004 * H], BRASS, FAB.metal, { seg: 0 }); }
  k.plate(B.chest, [[-sh + 0.03, 0.765], [-sh + 0.054, 0.768], [waist - 0.012, 0.535], [waist - 0.012, 0.51]], 0.0195, 0.0045, HIDE, FAB.leather, { edge: HIDE_E }); k.plate(B.chest, [[-0.012, 0.628], [0.016, 0.61], [0.028, 0.63], [0, 0.648]], 0.022, 0.005, BRASS, FAB.metal);
  k.plate(B.chest, [[sh - 0.03, 0.765], [sh - 0.054, 0.768], [-waist + 0.012, 0.535], [-waist + 0.012, 0.51]], 0.009, 0.0045, HIDE, FAB.leather, { edge: HIDE_E, back: true });
  k.sides((sd) => {
    k.cuff(sd, -0.043, 0.012, 0.0125, HIDE, FAB.leather, { r: 0.018, edge: HIDE_E }); k.cuff(sd, 0.008, 0.014, 0.0145, BRASS, FAB.metal, { r: 0.002 });
    k.cuff(sd, 0.185, 0.272, 0.0085, HIDE, FAB.leather, { r: 0.012, edge: HIDE_E }); for (const t of [0.2, 0.248]) { k.cuff(sd, t, t + 0.011, 0.0115, 0x24150c, FAB.leather, { r: 0.003 }); const p = k.onArm(sd, t + 0.0055, 0, true, 0.0125); k.box(k.bones(sd).fore, p.p, [0.018 * H, 0.016 * H, 0.004 * H], BRASS, FAB.metal, { seg: 0 }); }
  });
  // the scarf: wound twice, its long end blown out behind
  for (const [r, l] of [[0.024, 0.752], [0.021, 0.776]]) ring(k, r, SC, FAB.cotton, l);
  k.tube(B.chest, [f(0.05, 0.755, 0.02), f(0.075, 0.7, 0.03), f(0.07, 0.62, 0.034), f(0.085, 0.555, 0.038)], (t) => 0.012 + 0.016 * t, 10, (t) => col(SC, t > 0.86 ? 0.55 : 0.92 + 0.1 * Math.sin(t * 20)), FAB.cotton, { flat: 0.3, smooth: 20 });
  const s = 1; k.tube(B.chest, [[0.07 * H, 0.775 * H, -fz - 0.01 * H], [0.13 * H, 0.782 * H, -fz - 0.07 * H], [0.2 * H, 0.75 * H, -fz - 0.12 * H], [0.27 * s * H, 0.775 * H, -fz - 0.17 * H], [0.35 * H, 0.745 * H, -fz - 0.19 * H]], (t) => 0.018 + 0.02 * t, 10, (t) => col(SC, t > 0.9 ? 0.55 : 0.9 + 0.15 * Math.sin(t * 16)), FAB.cotton, { flat: 0.22, smooth: 28, sway: (_x, _y, z) => step(-fz, -fz - 0.15 * H, z) * 0.7 });
  goggles(k, muse);
  // the legs: knee guards, wrapped shins, tall boots
  const kn = y.kneeY / H, an = y.ankleY / H; k.sides((sd) => { const b = k.bones(sd);
    if (!muse) { k.leg(sd, kn - 0.012, kn + 0.05, 0, HIDE, FAB.leather, { w: 0.86, d: 0.14, dz: y.legD / H / 2 + 0.003, r: 0.012, edge: HIDE_E, bone: b.thigh }); k.leg(sd, kn + 0.01, kn + 0.028, 0, BRASS, FAB.metal, { w: 0.3, d: 0.1, dz: y.legD / H / 2 + 0.008, r: 0.006, bone: b.thigh }); }
    k.leg(sd, an - 0.01, kn - 0.035, 0.0055, HIDE, FAB.leather, { r: 0.012, edge: HIDE_E, bone: b.shin }); for (const t of [an + 0.015, an + 0.055, an + 0.095]) { k.leg(sd, t, t + 0.012, 0.0085, 0x24150c, FAB.leather, { bone: b.shin, r: 0.003 }); k.leg(sd, t - 0.002, t + 0.014, 0, BRASS, FAB.metal, { w: 0.2, d: 0.05, dz: y.legD / H / 2 + 0.009, dx: 0.014, bone: b.shin, seg: 0 }); }
    const q = shoe(k); k.box(b.foot, [sd * y.legX, y.soleH + 0.014 * H, q.toe - 0.014 * H], [q.w + 0.006, 0.03 * H, 0.032 * H], BRASS, FAB.metal, { r: 0.012 }); });
}
function goggles(k: Kit, muse: boolean) {
  const { y, H } = k, yy = y.headBase + 0.86 * y.Hh, h = 0.034 * H, z = y.D / 2 + 0.022 * H;
  k.box(B.head, [0, yy, 0], [y.W + 0.016 * H, h * 0.7, y.D + 0.03 * H], HIDE, FAB.leather, { r: 0.012, edge: HIDE_E });
  k.sides((sd) => { const x = sd * 0.042 * H; k.box(B.head, [x, yy, z], [0.076 * H, 0.054 * H, 0.026 * H], BRASS, FAB.metal, { r: 0.016 }); k.box(B.head, [x, yy, z + 0.008 * H], [0.06 * H, 0.039 * H, 0.018 * H], muse ? 0xff8a4a : 0xffb347, FAB.prism, { r: 0.012 }); });
  k.box(B.head, [0, yy, z + 0.002 * H], [0.02 * H, 0.012 * H, 0.02 * H], HIDE, FAB.leather);
}

// ------------------------------------------------------------------------------------------- ULTRA: High Tide
function tide(k: Kit, muse: boolean) {
  const { H, fz, y } = k, f = F(k), waist = k.half(0.5) / H, sh = k.half(0.77) / H, C = muse ? SEA : WHITE;
  const pearls = (b: number, a: V3, e: V3, sag: number, n: number, r: number) => { for (let i = 0; i <= n; i++) { const t = i / n; pearl(k, b, [mixN(a[0], e[0], t), mixN(a[1], e[1], t) - sag * H * 4 * t * (1 - t), mixN(a[2], e[2], t) + 0.004 * H * Math.sin(t * 3.14)], r, 0.3 * 4 * t * (1 - t)); } };
  // ---- the waistcoat and its throat
  k.plate(B.chest, [[-0.07, 0.492], [0.07, 0.492], [0.085, 0.775], [-0.085, 0.775]], 0, 0.004, muse ? WHITE : SEA, FAB.satin);
  if (muse) for (let i = -4; i <= 4; i++) k.plate(B.chest, [[i * 0.0035, 0.5], [i * 0.0165 - 0.0075, 0.7 - Math.abs(i) * 0.004], [i * 0.0165, 0.712 - Math.abs(i) * 0.004], [i * 0.0165 + 0.0075, 0.7 - Math.abs(i) * 0.004]], 0.003, 0.0055, i % 2 ? 0xd9f3ee : PEARL, FAB.satin, { edge: GOLD });
  else for (let i = 0; i < 4; i++) pearl(k, B.chest, f(0, 0.535 + i * 0.04, 0.004), 0.0065);
  k.stone(B.chest, f(0, 0.742, 0.012), [0, 0, 1], 0.0165, AQUA, GOLD); k.sides((sd) => k.leaf(B.chest, [sd * 0.016, 0.744], sd === 1 ? 0.35 : Math.PI - 0.35, 0.032, 0.013, 0.01, GOLD, false, FAB.metal));
  // ---- the coat's fronts: a wave-cut lapel, gold borders, curling surf in gold thread
  both(k, (sd, m) => {
    k.plate(B.chest, m([[0.05, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.768], [0.06, 0.768], [0.056, 0.62]]), 0.002, 0.009, C, muse ? FAB.velvet : FAB.wool, { edge: muse ? 0x4fc0bd : 0xffffff });
    k.plate(B.chest, m([[0.05, 0.565], [0.064, 0.6], [0.092, 0.625], [0.084, 0.655], [0.122, 0.685], [0.112, 0.71], [0.135, 0.755], [0.062, 0.768]]), 0.0115, 0.006, muse ? WHITE : SEA, FAB.satin, { edge: GOLD });
    k.path(B.chest, m([[0.0525, 0.495], [0.0565, 0.565]]), 0.007, 0.0118, GOLD, FAB.thread);
    const curl = (cx: number, cy: number, s: number, l: number) => { const p: P2[] = []; for (let i = 0; i <= 14; i++) { const a = 0.4 + (i / 14) * 5.2, r = s * (1 - i / 17); p.push([cx - Math.cos(a) * r, cy + Math.sin(a) * r]); } k.path(B.chest, m(p), 0.0042, l, GOLD, FAB.thread); };
    curl(0.093, 0.578, 0.021, 0.0118); curl(0.083, 0.532, 0.016, 0.0118); curl(0.119, 0.541, 0.014, 0.0118);
    k.cuff(sd, 0.212, 0.262, 0.0115, muse ? WHITE : SEA, FAB.satin, { r: 0.012, edge: GOLD }); k.cuff(sd, 0.206, 0.214, 0.0145, GOLD, FAB.metal, { r: 0.003 }); k.cuff(sd, 0.262, 0.279, 0.006, PEARL, FAB.satin, { r: 0.004 });
    for (const t of [0.225, 0.249]) { const q = k.onArm(sd, t, 0.008, true, 0.0115); k.stone(k.bones(sd).fore, q.p, q.n, 0.006, AQUA, GOLD); const r = k.onArm(sd, t, 0, false, 0.0115); pearl(k, k.bones(sd).fore, r.p, 0.006); }
    // ---- the shoulders: a ribbed gold shell each, a row of pearls under it
    const n = 7; for (let i = 0; i < n; i++) { const a = mixN(-0.05, 0.05, i / (n - 1)), h = 0.05 - 0.018 * Math.pow((i - 3) / 3, 2); for (const front of [false, true]) { const p = k.onArm(sd, -0.006 - (0.045 - h) / 2, a, front, 0.013); k.box(k.bones(sd).arm, p.p, front ? [0.0155 * H, h * H, 0.014 * H] : [0.014 * H, h * H, 0.0155 * H], i % 2 ? 0xd9a349 : 0xf3cf85, FAB.metal, { r: 0.007 }); } }
    k.cuff(sd, -0.046, -0.026, 0.017, GOLD, FAB.metal, { r: 0.014 });
    for (let i = 0; i < 7; i++) for (const front of [false, true]) { const p = k.onArm(sd, 0.029, mixN(-0.048, 0.048, i / 6), front, 0.013); pearl(k, k.bones(sd).arm, p.p, 0.0072); }
    // surf down the sleeve
    for (const t of [0.055, 0.08, 0.105]) k.cuff(sd, t, t + 0.004, 0.0075, GOLD, FAB.thread, { r: 0.001 });
  });
  pearls(B.chest, f(-0.112, 0.7, 0.02), f(0.112, 0.7, 0.02), 0.03, 17, 0.0052); pearls(B.chest, f(-0.112, 0.7, 0.019), f(0.112, 0.7, 0.019), 0.055, 19, 0.0045);
  k.sides((sd) => k.stone(B.chest, f(sd * 0.114, 0.702, 0.02), [0, 0, 1], 0.0125, AQUA, GOLD));
  // ---- the belt
  k.belt(0.499, 0.026, 0.0115, muse ? WHITE : SEA, FAB.satin, { bone: B.hips, edge: GOLD, side: 0.0075 }); for (const e of [0.4865, 0.5115]) k.belt(e, 0.003, 0.0125, GOLD, FAB.metal, { bone: B.hips, seg: 0, side: 0.0085 });
  k.plate(B.hips, disc(0, 0.499, 0.027, 24), 0.013, 0.006, GOLD, FAB.metal); k.stone(B.hips, f(0, 0.499, 0.0195), [0, 0, 1], 0.0165, AQUA, GOLD); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; pearl(k, B.hips, f(Math.cos(a) * 0.0225, 0.499 + Math.sin(a) * 0.0225, 0.0195), 0.0032); }
  // ---- the coat's skirts (Classic), or tiers of surf over the trousers (Muse)
  if (!muse) k.sides((sd) => k.drape(sd, (u, v) => { const a = mixN(0.24 + 0.12 * v, 0.98, u), yy = mixN(0.505, mixN(0.36, 0.255, step(0, 0.6, u)), v); return k.round(sd, a, 0.01 + 0.026 * v + 0.004 * v * Math.sin(u * 17), yy); }, 20, 8, C, FAB.wool, { lining: SEA, follow: 0.6, sway: (_u, v) => v * v * 0.3, band: [0.9, 0.98, GOLD, FAB.thread], facing: [0.1, SEA, FAB.satin] }));
  else for (const [i, top, hem, c] of [[0, 0.44, 0.215, DEEP], [1, 0.46, 0.285, SEA], [2, 0.488, 0.36, 0x35a9a8]]) k.sides((sd) => k.drape(sd, (u, v) => { const w = 0.012 * Math.sin(u * 14 + i * 1.7) * v, yy = mixN(top, hem + w - 0.03 * u, v); return k.round(sd, Math.max(0.0001, u), 0.01 + i * 0.006 + (0.05 - i * 0.008) * v * (1 - 0.75 * step(0.5, 0.75, u)) + 0.006 * v * Math.sin(u * 28 + i), yy); }, 26, 6, (u, v) => col(c, 0.85 + 0.35 * v + 0.12 * Math.sin(u * 28 + i)), FAB.satin, { lining: DEEP, follow: 0.5, sway: (_u, v) => v * v * 0.35, band: [0.93, 0.995, PEARL, FAB.thread] }));
  cape(k, muse); crown(k, muse);
  // ---- the back: a rising sun of pearls over the cape's collar is hidden by the cape; the legs and the shoes
  k.sides((sd) => { const b = k.bones(sd), x = y.leg / H / 2, q = shoe(k);
    if (!muse) for (const [bn, a, e] of [[b.thigh, y.kneeY / H + 0.004, y.hipY / H - 0.01], [b.shin, y.ankleY / H + 0.03, y.kneeY / H - 0.004]]) { k.box(bn, [sd * (y.legX + x * H), ((a + e) / 2) * H, 0], [0.005 * H, (e - a) * H, 0.026 * H], SEA, FAB.satin, { seg: 0 }); for (const z of [-1, 1]) k.box(bn, [sd * (y.legX + x * H), ((a + e) / 2) * H, z * 0.014 * H], [0.007 * H, (e - a) * H, 0.004 * H], GOLD, FAB.thread, { seg: 0 }); }
    k.leg(sd, y.ankleY / H + 0.002, y.ankleY / H + 0.05, 0.007, WHITE, FAB.leather, { bone: b.shin, r: 0.01, edge: 0xffffff }); k.leg(sd, y.ankleY / H + 0.046, y.ankleY / H + 0.056, 0.0095, GOLD, FAB.metal, { bone: b.shin, r: 0.003 }); const p: V3 = [sd * y.legX, (y.ankleY / H + 0.028) * H, y.legD / 2 + 0.008 * H]; k.stone(b.shin, p, [0, 0, 1], 0.0095, AQUA, GOLD);
    k.box(b.foot, [sd * y.legX, y.soleH + 0.013 * H, q.toe - 0.013 * H], [q.w + 0.006, 0.028 * H, 0.03 * H], GOLD, FAB.metal, { r: 0.012 }); k.box(b.foot, [sd * y.legX, y.soleH * 0.6, q.zc + 0.004], [q.w + 0.014, 0.005 * H, y.footLen + 0.014], AQUA, FAB.glow, { seg: 0 }); });
}
/** the cape: deep water at the shoulders, bright surf at the hem, slow lines of light across it */
function cape(k: Kit, muse: boolean) {
  const { H, y, fz } = k, zb = Math.max(fz, y.armD / 2) + 0.012 * H, end = muse ? 0.045 : 0.085, C0 = col(DEEP), C1 = col(0x159099), C2 = col(0x9af5e6);
  const at = (sd: Side, off = 0) => (u: number, v: number): V3 => { const w = mixN(0.155, muse ? 0.27 : 0.25, Math.pow(v, 0.8)), fold = Math.sin(u * 17 + 0.6) * 0.013 * (0.25 + v), yy = mixN(0.775, end + 0.03 * (1 - u) + 0.01 * v * Math.sin(u * 12), v); return [sd * (1 - u) * w * H, yy * H, -(zb + (0.012 + (muse ? 0.03 * step(0.15, 0.4, v) : 0) + 0.1 * v * v * (0.35 + 0.65 * u) + fold + off) * H)]; };
  k.sides((sd) => {
    k.drape(sd, at(sd), 26, 22, (u, v) => { const c = v < 0.6 ? C0.clone().lerp(C1, v / 0.6) : C1.clone().lerp(C2, (v - 0.6) / 0.4); return c.multiplyScalar(0.9 + 0.22 * Math.sin(u * 17 + 0.6)); }, FAB.satin, { lining: muse ? 0xd9f3ee : PEARL, follow: 0.12, sway: (_u, v) => v * v, band: [0.955, 0.995, PEARL, FAB.thread] });
    for (const [v0, h, c] of [[0.42, 0.009, 0x2fb9bd], [0.55, 0.011, 0x4fd6cf], [0.67, 0.013, 0x7ff0e0], [0.78, 0.015, 0xb8fff2], [0.87, 0.012, 0xe8fffb]] as [number, number, number][]) { const a = at(sd, 0.0035); k.drape(sd, (u, v) => { const d = 1 - u; return a(u, v0 + 0.022 * Math.cos(d * 9 + v0 * 20) - 0.03 * d + (v - 0.5) * h * 1.6); }, 24, 1, c, FAB.glow, { follow: 0.12, sway: () => v0 * v0 }); }
    // the collar: gold leaves of surf where the cape hangs from the shoulders
    for (let i = 0; i < 6; i++) k.stone(B.chest, [sd * (0.014 + i * 0.026) * H, 0.772 * H, -(zb + 0.018 * H)], [0, 0.3, -1], 0.009, AQUA, GOLD);
  });
  k.box(B.chest, [0, 0.776 * H, -(zb + 0.004 * H)], [0.32 * H, 0.022 * H, 0.022 * H], GOLD, FAB.metal, { r: 0.008 });
}
/** a crown of breaking waves in gold, a pearl on every crest */
function crown(k: Kit, muse: boolean) {
  const { H, y } = k, yy = y.headBase + y.Hh + (muse ? 0.012 : 0.006) * H, R = (muse ? 0.062 : 0.07) * H, n = 9, P = (a: number, r: number, h: number): V3 => [Math.sin(a) * r, yy + h, Math.cos(a) * r];
  k.tube(B.head, Array.from({ length: 16 }, (_, i) => P((i / 16) * 6.2832, R, 0.006 * H)), 0.0085, 8, GOLD, FAB.metal, { closed: true, smooth: 48 });
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, big = i === 0 ? 1.35 : i % 2 ? 0.8 : 1.05, h = 0.066 * H * big;
    k.tube(B.head, [P(a - 0.3, R, 0.006 * H), P(a - 0.16, R * 1.05, h * 0.55), P(a + 0.06, R * 1.12, h), P(a + 0.27, R * 1.1, h * 0.86), P(a + 0.2, R * 1.08, h * 0.62)], (t) => 0.0085 * (1 - 0.72 * t), 7, (t) => col(GOLD, 0.95 + 0.25 * t), FAB.metal, { smooth: 14 });
    pearl(k, B.head, P(a + 0.12, R * 1.11, h * 0.7), 0.0085); k.stone(B.head, P(a + 0.17, R + 0.007 * H, 0.007 * H), [Math.sin(a + 0.17), 0, Math.cos(a + 0.17)], i % 3 ? 0.006 : 0.0095, i % 3 ? PEARL : AQUA, GOLD); }
}

export function details(m: MeshBuild, l: Look, y: Layout, lod: number, a: number, bag: boolean) {
  gameDetails(m, l, y, lod, a, bag);
  const [d, fit] = (l.pieces?.top ?? '').split(':'), draw = ({ orange_grove: grove, pier_club: pier, santa_ana: wind, high_tide: tide } as Record<string, (k: Kit, muse: boolean) => void>)[d];
  draw?.(new Kit(m, y, lod, a, !!l.sculpt), fit === 'muse');
}
