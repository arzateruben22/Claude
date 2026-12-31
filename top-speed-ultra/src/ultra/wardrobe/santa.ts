// Santa Ana (epic), named for the hot desert wind: a long wind coat with a storm flap, leather yoke and bracers, a slung
// strap, goggles pushed up and a scarf that flies behind (Classic: sand and scarlet; Muse: rust and amber, a layered wrap).
import { B } from '../../onfoot/people/body';
import type { V3 } from '../../onfoot/blocky/geo';
import { FAB } from './cloth';
import { col, Kit, mixN, step } from './parts';
import { disc, front, headReach, ring } from './shared';
import { shoe } from './crown';

const SAND = 0xb98a56, SAND_E = 0xe0b982, HIDE = 0x4a2c1a, HIDE_E = 0x87583a, STRAP = 0x24150c, SCARLET = 0xd23a22, AMBER = 0xf0a52e, RUST = 0x9c3f22, RUST_E = 0xd57a50, BRASS = 0xdcae5c;

export function santaTop(k: Kit, muse: boolean, preview: boolean, skirted: boolean) {
  const { H, fz, near, far } = k, f = front(k), C = muse ? RUST : SAND, E = muse ? RUST_E : SAND_E, SC = muse ? AMBER : SCARLET, waist = k.half(0.5) / H, sh = k.half(0.77) / H;
  // ---- the fronts, left over right; the storm flap and the yoke behind in leather
  k.plate(B.chest, [[-waist + 0.012, 0.492], [0.02, 0.492], [0.02, 0.77], [-sh + 0.014, 0.77]], 0, 0.008, C, FAB.wool, { edge: E });
  k.plate(B.chest, [[-0.055, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.77], [-0.02, 0.77], [-0.075, 0.7]], 0.006, 0.0075, C, FAB.wool, { edge: E });
  k.plate(B.chest, muse ? [[-0.072, 0.7], [-0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.024, 0.67], [0.03, 0.628]] : [[-0.074, 0.7], [-0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.024, 0.655], [-0.066, 0.655]], 0.0125, 0.006, HIDE, FAB.leather, { edge: HIDE_E });
  for (const yy of [0.535, 0.58, 0.625]) { k.button(B.chest, -0.043, yy, 0.014, 0.0068, BRASS); k.button(B.chest, 0.02, yy - 0.004, 0.014, 0.0068, BRASS); }
  k.plate(B.chest, [[-sh + 0.02, 0.768], [sh - 0.02, 0.768], [sh - 0.026, 0.672], [0, 0.645], [-sh + 0.026, 0.672]], 0.002, 0.007, HIDE, FAB.leather, { back: true, edge: HIDE_E });
  // the sun in a gust of wind, stitched on the back (ours)
  const O = 0.578; k.plate(B.chest, disc(0, O, 0.021, far ? 6 : near ? 22 : 12), 0.001, 0.003, SC, FAB.thread, { back: true });
  if (!far) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; k.leaf(B.chest, [Math.cos(a) * 0.026, O + Math.sin(a) * 0.026], a + 0.6, 0.021, 0.009, 0.001, BRASS, true); }
  // ---- the skirts: open in front, split behind, lined in the scarf's colour
  const long = muse ? 0.215 : 0.14;
  k.sides((sd) => k.drape(sd, (u, v) => { const a = mixN((muse ? 0.42 : 0.2) + 0.14 * v, 1 - 0.02 * v, u), yy = mixN(0.505, long + (1 - u) * (muse ? 0.09 : 0.03), v), wave = 0.012 * v * Math.sin(u * 15 + sd); return k.round(sd, a, 0.011 + 0.075 * v * v * (0.3 + 0.7 * u) + 0.018 * v + (skirted ? 0.016 * step(0, 0.12, v) : 0) + wave, yy); },
    near ? 24 : far ? 4 : 10, near ? 12 : far ? 2 : 5, (u, v) => col(C, 0.95 + 0.14 * Math.sin(u * 15 + sd) * v), FAB.wool, { lining: SC, liningFab: FAB.satin, follow: skirted ? 0.55 : 0.5, sway: (_u, v) => v * v * 0.6, band: far ? undefined : [0.93, 0.985, HIDE, FAB.leather], facing: far ? undefined : [0.08, HIDE, FAB.leather] }));
  // ---- the belt, its pouches, the slung strap
  k.belt(0.497, 0.028, 0.0165, HIDE, FAB.leather, { bone: B.hips, edge: HIDE_E, side: 0.012 }); k.plate(B.hips, [[-0.026, 0.478], [0.026, 0.478], [0.026, 0.516], [-0.026, 0.516]], 0.018, 0.006, BRASS, FAB.metal);
  if (!far) k.plate(B.hips, [[-0.016, 0.486], [0.016, 0.486], [0.016, 0.508], [-0.016, 0.508]], 0.0205, 0.0055, HIDE, FAB.leather);
  for (const x of muse ? [0.095] : [-0.09, 0.09]) { k.box(B.hips, f(x, 0.459, 0.03), [0.055 * H, 0.056 * H, 0.034 * H], HIDE, FAB.leather, { r: 0.008, edge: HIDE_E }); if (far) continue; k.box(B.hips, f(x, 0.476, 0.032), [0.059 * H, 0.026 * H, 0.037 * H], 0x6b4228, FAB.leather, { r: 0.006, edge: 0xa87650 }); k.box(B.hips, f(x, 0.464, 0.051), [0.011 * H, 0.013 * H, 0.004 * H], BRASS, FAB.metal, { seg: 0 }); }
  k.plate(B.chest, [[-sh + 0.03, 0.765], [-sh + 0.054, 0.768], [waist - 0.012, 0.535], [waist - 0.012, 0.51]], 0.0195, 0.0045, HIDE, FAB.leather, { edge: HIDE_E });
  if (!far) { k.plate(B.chest, [[-0.012, 0.628], [0.016, 0.61], [0.028, 0.63], [0, 0.648]], 0.022, 0.005, BRASS, FAB.metal); k.plate(B.chest, [[sh - 0.03, 0.765], [sh - 0.054, 0.768], [-waist + 0.012, 0.535], [-waist + 0.012, 0.51]], 0.009, 0.0045, HIDE, FAB.leather, { edge: HIDE_E, back: true }); }
  // ---- shoulders and bracers
  k.sides((sd) => {
    k.cuff(sd, -0.043, 0.012, 0.0125, HIDE, FAB.leather, { r: 0.018, edge: HIDE_E }); if (!far) k.cuff(sd, 0.008, 0.014, 0.0145, BRASS, FAB.metal, { r: 0.002 });
    k.cuff(sd, 0.185, 0.272, 0.0085, HIDE, FAB.leather, { r: 0.012, edge: HIDE_E });
    if (!far) for (const t of [0.2, 0.248]) { k.cuff(sd, t, t + 0.011, 0.0115, STRAP, FAB.leather, { r: 0.003 }); const p = k.onArm(sd, t + 0.0055, 0, true, 0.0125); k.box(k.bones(sd).fore, p.p, [0.018 * H, 0.016 * H, 0.004 * H], BRASS, FAB.metal, { seg: 0 }); }
  });
  // ---- the scarf: wound twice, one end down the chest, the long one behind. Out in the world it hangs close and streams as
  // the wearer walks; in the Wardrobe there is room to let it fly
  for (const [r, l] of far ? [[0.027, 0.762]] : [[0.024, 0.752], [0.021, 0.776]]) ring(k, r, SC, FAB.cotton, l);
  k.tube(B.chest, [f(0.05, 0.755, 0.02), f(0.075, 0.7, 0.03), f(0.07, 0.62, 0.034), f(0.085, 0.555, 0.038)], (t) => 0.012 + 0.016 * t, 10, (t) => col(SC, t > 0.86 ? 0.55 : 0.92 + 0.1 * Math.sin(t * 20)), FAB.cotton, { flat: 0.3, smooth: near ? 20 : 8 });
  const P = (x: number, y: number, z: number): V3 => [x * H, y * H, -fz - z * H];
  k.tube(B.chest, preview ? [P(0.07, 0.775, 0.01), P(0.13, 0.782, 0.07), P(0.2, 0.75, 0.12), P(0.27, 0.775, 0.17), P(0.35, 0.745, 0.19)] : [P(0.06, 0.775, 0.016), P(0.082, 0.755, 0.05), P(0.09, 0.69, 0.06), P(0.1, 0.62, 0.066), P(0.105, 0.55, 0.08)],
    (t) => 0.018 + 0.02 * t, 10, (t) => col(SC, t > 0.9 ? 0.55 : 0.9 + 0.15 * Math.sin(t * 16)), FAB.cotton, { flat: 0.22, smooth: near ? 28 : 10, sway: preview ? (_x, _y, z) => step(-fz, -fz - 0.15 * H, z) * 0.7 : (_x, y) => step(0.77 * H, 0.55 * H, y) * 1.9 });
  goggles(k, muse);
}

function goggles(k: Kit, muse: boolean) {
  // (they rest on whatever the head wears at that height: hair, a cap, a bare brow)
  const { y, H, near, far } = k; let yy = y.headBase + 0.86 * y.Hh;
  // (a sculpted head's hair, Chad's, may lie lower than that since 2026-12-28, "make his hair more sleek and less poofy": then they sit as far under its top as they did under the quiff's)
  if (k.heavy) { let top = 0; for (let v = 0; v < k.m.verts; v++) if (k.m.bone[v] === B.head) top = Math.max(top, k.m.pos[v * 3 + 1]); yy = Math.min(yy, top - 0.026 * H); }
  const r = headReach(k, yy - 0.03 * H, yy + 0.03 * H, 0.085 * H), z = Math.max(r.front, y.D / 2) + 0.007 * H;
  // the strap: a flat band drawn tight round the head and its hair
  const round = r.hull.map(([x, zz]): V3 => { const l = Math.hypot(x, zz) || 1; return [x * (1 + 0.004 * H / l), yy, zz * (1 + 0.004 * H / l)]; }), n = round.length;
  k.as(FAB.leather, () => { for (let i = 0; i < n; i++) { const a = round[i], b = round[(i + 1) % n], h = 0.012 * H; k.m.facet(B.head, [[a[0], yy - h, a[2]], [b[0], yy - h, b[2]], [b[0], yy + h, b[2]], [a[0], yy + h, a[2]]], [0, yy, 0], col(HIDE), 0.6); if (near) for (const s of [-1, 1]) k.m.facet(B.head, [[a[0], yy + s * h, a[2]], [b[0], yy + s * h, b[2]], [b[0] * 0.97, yy + s * h, b[2] * 0.97], [a[0] * 0.97, yy + s * h, a[2] * 0.97]], [0, yy, 0], col(HIDE_E), 0.6); } });
  k.sides((sd) => { const x = sd * 0.042 * H; k.box(B.head, [x, yy, z], [0.076 * H, 0.054 * H, 0.026 * H], BRASS, FAB.metal, { r: 0.016 }); k.box(B.head, [x, yy, z + 0.008 * H], [0.06 * H, 0.039 * H, 0.018 * H], muse ? 0xff8a4a : 0xffb347, FAB.prism, { r: 0.012 }); });
  if (!far) k.box(B.head, [0, yy, z + 0.002 * H], [0.02 * H, 0.012 * H, 0.02 * H], HIDE, FAB.leather);
}

export function santaBottom(k: Kit, muse: boolean) {
  const { H, y, near, far } = k, kn = y.kneeY / H, b = B.hips;
  if (muse) { // a wrap in two layers, longer on one side
    k.belt(0.489, 0.024, 0.01, HIDE, FAB.leather, { bone: b, edge: HIDE_E });
    for (const [hem, c, off] of far ? [[0.275, AMBER, 0.013]] : [[0.262, 0x6b2a1a, 0.008], [0.33, AMBER, 0.013]]) k.sides((sd) => k.drape(sd, (u, v) => { const yy = mixN(0.488, hem + (sd > 0 ? 0.045 * (1 - u) : -0.02 * (1 - u)), v); return k.round(sd, u * 0.6 + 0.0001, off + 0.026 * v + 0.005 * v * Math.sin(u * 26), yy); },
      near ? 18 : far ? 3 : 8, near ? 6 : far ? 1 : 3, (u) => col(c, 0.92 + 0.14 * Math.sin(u * 26)), FAB.wool, { lining: 0x3a1810, follow: 0.55, sway: (_u, v) => v * v * 0.3, band: far ? undefined : [0.9, 0.97, BRASS, FAB.thread] }));
    return;
  }
  k.sides((sd) => { const t = k.bones(sd).thigh; // moulded guards over the knee
    k.leg(sd, kn - 0.012, kn + 0.05, 0, HIDE, FAB.leather, { w: 0.86, d: 0.14, dz: y.legD / H / 2 + 0.003, r: 0.012, edge: HIDE_E, bone: t }); if (!far) k.leg(sd, kn + 0.01, kn + 0.028, 0, BRASS, FAB.metal, { w: 0.3, d: 0.1, dz: y.legD / H / 2 + 0.008, r: 0.006, bone: t }); });
}

export function santaShoes(k: Kit) {
  // tall boots with three buckled straps and a brass toe
  const { H, y, far } = k, kn = y.kneeY / H, an = y.ankleY / H, q = shoe(k);
  k.sides((sd) => { const b = k.bones(sd);
    k.leg(sd, an - 0.01, kn - 0.035, 0.0055, HIDE, FAB.leather, { r: 0.012, edge: HIDE_E, bone: b.shin });
    if (!far) for (const t of [an + 0.015, an + 0.055, an + 0.095]) { k.leg(sd, t, t + 0.012, 0.0085, STRAP, FAB.leather, { bone: b.shin, r: 0.003 }); k.leg(sd, t - 0.002, t + 0.014, 0, BRASS, FAB.metal, { w: 0.2, d: 0.05, dz: y.legD / H / 2 + 0.009, dx: 0.014, bone: b.shin, seg: 0 }); }
    k.box(b.foot, [sd * y.legX, y.soleH + 0.014 * H, q.toe - 0.014 * H], [q.w + 0.006, 0.03 * H, 0.032 * H], BRASS, FAB.metal, { r: 0.012 }); });
}

export function santaGloves(k: Kit) {
  // a turned wrist and a brass-pinned guard on the back of the hand
  const { y, H, far } = k;
  k.sides((sd) => { const b = k.bones(sd).hand;
    k.cuff(sd, 0.281, 0.297, 0.003, 0x6b4228, FAB.leather, { bone: b, r: 0.006, edge: 0xa87650, w: 0.86, d: 0.97 }); if (far) return;
    k.cuff(sd, 0.303, 0.324, 0, HIDE, FAB.leather, { bone: b, w: 0.09, d: 0.78, dx: (y.arm / H / 2) * 0.84 + 0.002, r: 0.004, edge: HIDE_E }); k.cuff(sd, 0.309, 0.318, 0, BRASS, FAB.metal, { bone: b, w: 0.09, d: 0.12, dx: (y.arm / H / 2) * 0.84 + 0.005, seg: 0 }); });
}
