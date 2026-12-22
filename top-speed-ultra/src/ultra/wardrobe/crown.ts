// Black Crown (ultra), Classic and Muse: the top of the ladder. Classic: a court coat in onyx velvet over a damask waistcoat, an
// ivory shearling collar, platinum laurel worked down both fronts and across the back round a crown, stones, a chain that
// swings, split tails lined in ivory satin. Muse: a cropped ivory court jacket with gold laurel and epaulettes, a ruby
// waistcoat and jabot, a pleated ruby skirt under a long ruby train.
import { B } from '../../onfoot/people/body';
import type { V3 } from '../../onfoot/blocky/geo';
import { FAB } from './cloth';
import { col, Kit, mixN, step, type P2 } from './parts';

const ONYX = 0x1d1c27, EDGE = 0x55525f, IVORY = 0xf3e4c7, PLAT = 0xd5dbe6, CHAMP = 0xf5c070;
const RUBY = 0x8a1029, WINE = 0x4e0a1e, GOLD = 0xe8b765, PEARL = 0xfff8ee, CREAM = 0xf4e6d2;

export function crownTop(k: Kit) {
  const { H, fz, near, far } = k, F = (x: number, yy: number, l: number): V3 => [x * H, yy * H, fz + l * H];
  // ---- the waistcoat: damask, a line of small stones down it
  const V = 0.05;
  k.plate(B.chest, [[-V - 0.012, 0.492], [V + 0.012, 0.492], [V + 0.02, 0.775], [-V - 0.02, 0.775]], 0, 0.003, 0x5a586b, FAB.brocade);
  k.plate(B.hips, [[-V - 0.012, 0.425], [0, 0.405], [V + 0.012, 0.425], [V + 0.012, 0.506], [-V - 0.012, 0.506]], 0, 0.003, 0x5a586b, FAB.brocade);
  if (!far) for (let i = 0; i < 4; i++) k.stone(B.chest, F(0, 0.545 + i * 0.037, 0.003), [0, 0, 1], 0.0052);
  // ---- the fronts: cut away below the waist, a wide platinum border with laurel worked beside it
  const waist = k.half(0.5) / H, shoulder = k.half(0.77) / H;
  k.sides((sd) => {
    const m = (p: P2[]): P2[] => p.map(([x, yy]) => [sd * x, yy]);
    k.plate(B.chest, m([[V - 0.006, 0.492], [waist - 0.012, 0.492], [shoulder - 0.014, 0.765], [V + 0.004, 0.765]]), 0.002, 0.008, ONYX, FAB.velvet, { edge: EDGE });
    k.plate(B.chest, m([[V - 0.008, 0.492], [V + 0.009, 0.492], [V + 0.016, 0.7], [V, 0.7]]), 0.0095, 0.0032, PLAT, FAB.thread);
    k.vine(B.chest, m([[V + 0.021, 0.502], [V + 0.03, 0.56], [V + 0.027, 0.62], [V + 0.036, 0.675]]), 9, 0.018, 0.0106, PLAT);
    // the turned pocket on the hip
    if (!far) { k.plate(B.hips, m([[0.075, 0.44], [0.125, 0.447], [0.125, 0.467], [0.075, 0.46]]), 0.014, 0.004, ONYX, FAB.velvet, { edge: PLAT }); k.stone(B.hips, F(sd * 0.1, 0.4535, 0.018), [0, 0, 1], 0.005); }
  });
  // ---- the collar: a deep ivory roll from the waist up over the shoulders and round behind
  const roll = (sd: 1 | -1): V3[] => [F(sd * 0.047, 0.606, 0.012), F(sd * 0.058, 0.66, 0.021), F(sd * 0.082, 0.715, 0.027), F(sd * 0.112, 0.762, 0.014), [sd * 0.124 * H, 0.797 * H, 0.02 * H], [sd * 0.116 * H, 0.8 * H, -fz * 0.7], [sd * 0.07 * H, 0.772 * H, -fz - 0.026 * H], [-sd * 0.016 * H, 0.758 * H, -fz - 0.03 * H]];
  k.sides((sd) => k.tube(B.chest, roll(sd), (f) => mixN(0.016, 0.034, step(0, 0.42, f)) * (1 + (near ? 0.05 * Math.sin(f * 41) : 0)), 11, (f) => col(0xfff3dc, 1.06 + 0.06 * Math.sin(f * 23)), FAB.fleece, { smooth: near ? 34 : 13 }));
  // ---- the pin and its chain across the chest
  k.crown(B.chest, [0.081, 0.652], 0.05, 0.036, PLAT);
  if (!far) {
    k.chain(B.chest, F(0.079, 0.648, 0.036), F(-0.062, 0.655, 0.036), 0.04, 0.0044, PLAT, 0.55);
    k.chain(B.chest, F(0.079, 0.646, 0.035), F(-0.062, 0.655, 0.035), 0.082, 0.0062, 0xffc85a, 0.7);
    k.stone(B.chest, F(-0.063, 0.657, 0.034), [0, 0, 1], 0.0085, 0xffe3b0, CHAMP);
  }
  // ---- the belt and its clasp
  k.belt(0.499, 0.026, 0.0105, 0x0f0e13, FAB.leather, { bone: B.hips, side: 0.0065 });
  k.plate(B.hips, [[-0.028, 0.484], [0.028, 0.484], [0.034, 0.499], [0.028, 0.514], [-0.028, 0.514], [-0.034, 0.499]], 0.012, 0.007, PLAT, FAB.metal);
  if (!far) for (const e of [0.4875, 0.5105]) k.belt(e, 0.0022, 0.0112, PLAT, FAB.thread, { bone: B.hips, seg: 0, side: 0.0072 });
  if (!far) { k.stone(B.hips, F(0, 0.499, 0.019), [0, 0, 1], 0.0108); for (const x of [-0.021, 0.021]) k.stone(B.hips, F(x, 0.499, 0.019), [0, 0, 1], 0.0045, 0xffe3b0); }
  // ---- the back: a crown in a laurel wreath, a seam in platinum
  k.crown(B.chest, [0, 0.638], 0.092, 0.001, PLAT, true);
  k.sides((sd) => k.vine(B.chest, [[sd * 0.008, 0.565], [sd * 0.062, 0.59], [sd * 0.086, 0.645], [sd * 0.07, 0.705]], 9, 0.022, 0.001, PLAT, true));
  // ---- the shoulders and the sleeves: a plate of platinum thread with a fringe, a deep ivory cuff
  k.sides((sd) => {
    k.cuff(sd, -0.041, -0.014, 0.0115, ONYX, FAB.velvet, { edge: EDGE, r: 0.014 });
    k.cuff(sd, -0.0165, -0.0095, 0.0135, PLAT, FAB.thread);
    if (!far) for (const front of near ? [true, false] : [true]) { const n = near ? 9 : 5; for (let i = 0; i < n; i++) { const a = mixN(-0.046, 0.046, i / (n - 1)), p = k.onArm(sd, 0.001, a, front, 0.0115); k.as(FAB.metal, () => k.m.box(k.bones(sd).arm, p.p, [0.005 * H, 0.022 * H, 0.004 * H], i % 2 ? PLAT : CHAMP, { seg: 0, q: undefined }), 0.12); } }
    // laurel down the outside of the sleeve
    if (!far) for (let i = 0; i < (near ? 9 : 5); i++) for (const s of [1, -1]) { const t = 0.03 + i * (near ? 0.0125 : 0.022), l = near ? 0.017 : 0.024, at = (u: number, w: number, o: number) => k.onArm(sd, t - u * l, s * w * l, false, 0.0065 + o).p, q = k.onArm(sd, t, 0, false, -0.05).p; k.as(FAB.thread, () => k.m.facet(k.bones(sd).arm, [at(0, 0, 0), at(0.35, 0.62, 0), at(1, 0.66, 0), at(0.62, 0.14, 0.002)], q, col(PLAT), 0.3)); }
    k.cuff(sd, 0.228, 0.264, 0.0095, IVORY, FAB.satin, { r: 0.01 });
    k.cuff(sd, 0.2245, 0.231, 0.0125, PLAT, FAB.thread);
    if (!far) for (const t of [0.237, 0.251]) { const q = k.onArm(sd, t, 0, false, 0.0095); k.stone(k.bones(sd).fore, q.p, q.n, 0.0055); const r = k.onArm(sd, t, 0.012, true, 0.0095); k.stone(k.bones(sd).fore, r.p, r.n, 0.0045); }
  });
  // ---- the skirts of the coat: cut away in front, long split tails behind, ivory satin inside
  const hem = (u: number) => mixN(0.405, 0.185, step(0.12, 0.8, u));
  k.sides((sd) => k.drape(sd, (u, v) => {
    const f = mixN(0.17 + 0.16 * v, 1 - 0.012 * v, u), yy = mixN(0.505, hem(u), v), wave = 0.0045 * v * Math.sin(u * 21);
    const p = k.round(sd, f, 0.009 + 0.03 * v * (0.35 + 0.65 * step(0.45, 1, u)) + wave, yy);
    return p;
  }, near ? 22 : far ? 4 : 11, near ? 10 : far ? 2 : 5, ONYX, FAB.velvet, { facing: far ? undefined : [0.1, IVORY, FAB.satin], leaves: [{ path: [[0.14, 0.24], [0.22, 0.6], [0.45, 0.8], [0.72, 0.84], [0.93, 0.82]], n: 17, size: 0.021, color: PLAT }, { path: [[0.93, 0.76], [0.9, 0.5], [0.93, 0.24]], n: 8, size: 0.02, color: PLAT }], lining: IVORY, follow: 0.62, sway: (u, v) => v * v * step(0.35, 0.9, u) * 0.8, band: far ? undefined : [0.9, 0.985, PLAT, FAB.thread] }));
  if (!far) k.sides((sd) => { for (const yy of [0.47]) k.button(B.hips, sd * 0.058, yy, 0.0145, 0.0068, PLAT); });
}

export function crownBottom(k: Kit) {
  // onyx trousers: a satin stripe with platinum laurel up the outside, a pressed crease, a platinum hem
  const { H, y, far, near } = k;
  k.sides((sd) => {
    const b = k.bones(sd), x = y.leg / H / 2;
    for (const [bone, a, e, w] of [[b.thigh, y.kneeY / H + 0.004, y.hipY / H - 0.01, 1], [b.shin, y.ankleY / H + 0.018, y.kneeY / H - 0.004, 0.98]] as [number, number, number, number][]) {
      k.box(bone, [sd * (y.legX + x * w * H), ((a + e) / 2) * H, 0], [0.004 * H, (e - a) * H, 0.03 * H], 0x2f2d38, FAB.satin, { seg: 0 });
      if (!far) { const n = Math.round((e - a) / (near ? 0.021 : 0.034)); for (let i = 0; i < n; i++) for (const s of [1, -1]) {
        const yy = mixN(a, e, (i + 0.2) / n) * H, xx = sd * (y.legX + (x * w + 0.0035) * H), l = (near ? 0.017 : 0.024) * H;
        k.as(FAB.thread, () => k.m.facet(bone, [[xx, yy, 0], [xx + sd * 0.002, yy + l * 0.35, s * l * 0.62], [xx, yy + l * 1.05, s * l * 0.66], [xx + sd * 0.002, yy + l * 0.62, s * l * 0.16]], [y.legX * sd, yy, 0], col(PLAT), 0.3)); } }
    }
    k.leg(sd, y.ankleY / H + 0.004, y.ankleY / H + 0.014, 0.003, PLAT, FAB.thread);
    if (!far) k.box(b.thigh, [sd * y.legX, (y.kneeY + y.hipY) / 2, y.legD / 2], [0.004 * H, (y.hipY - y.kneeY) * 0.8, 0.005 * H], 0x34323e, FAB.satin, { seg: 0 }), k.box(b.shin, [sd * y.legX, (y.kneeY + y.ankleY) / 2, y.legD / 2], [0.004 * H, (y.kneeY - y.ankleY) * 0.8, 0.005 * H], 0x34323e, FAB.satin, { seg: 0 });
  });
}

/** a shoe's place: its middle in z, its toe, its half width (metres) */
export const shoe = (k: Kit) => { const { y } = k, zc = y.footLen / 2 - y.legD / 2 - 0.01 * y.s; return { zc, toe: zc + y.footLen / 2, heel: zc - y.footLen / 2, w: y.leg + 0.012, top: y.ankleY }; };

export function crownShoes(k: Kit) {
  const { H, y, far } = k, s = shoe(k);
  k.sides((sd) => {
    const b = k.bones(sd).foot, x = sd * y.legX;
    k.box(b, [x, y.soleH + 0.013 * H, s.toe - 0.016 * H], [s.w + 0.004, 0.028 * H, 0.034 * H], ONYX, FAB.leather, { r: 0.012, edge: EDGE });
    k.box(b, [x, y.soleH + 0.014 * H, s.toe - 0.034 * H], [s.w + 0.006, 0.031 * H, 0.0055 * H], PLAT, FAB.metal, { r: 0.002, seg: 0 });
    k.box(b, [x, y.soleH + 0.018 * H, s.heel + 0.014 * H], [s.w + 0.005, 0.034 * H, 0.03 * H], PLAT, FAB.metal, { r: 0.01 });
    k.box(b, [x, y.soleH + 0.036 * H, s.zc + 0.018 * H], [s.w + 0.006, 0.011 * H, 0.03 * H], ONYX, FAB.leather, { r: 0.006 });
    if (!far) { k.stone(b, [x, y.soleH + 0.0415 * H, s.zc + 0.02 * H], [0, 1, 0.25], 0.0075); k.box(b, [x, y.soleH + 0.001 * H, s.zc + 0.004], [s.w + 0.012, 0.0045 * H, y.footLen + 0.016], CHAMP, FAB.metal, { seg: 0 }); }
  });
}

// ------------------------------------------------------------------------------------------------ Muse
export function museTop(k: Kit, bag: boolean, skirted: boolean) {
  const { H, fz, near, far, y } = k, F = (x: number, yy: number, l: number): V3 => [x * H, yy * H, fz + l * H], waist = k.half(0.5) / H, shoulder = k.half(0.77) / H;
  // ---- the ruby waistcoat with gold frogging, and a pearl-white jabot at the throat
  k.plate(B.chest, [[-0.062, 0.492], [0.062, 0.492], [0.075, 0.775], [-0.075, 0.775]], 0, 0.004, RUBY, FAB.brocade);
  k.plate(B.hips, [[-0.05, 0.455], [0, 0.432], [0.05, 0.455], [0.06, 0.506], [-0.06, 0.506]], 0.004, 0.004, RUBY, FAB.brocade, { edge: GOLD });
  if (!far) for (let i = 0; i < 4; i++) { const yy = 0.527 + i * 0.03; k.sides((sd) => { k.strip(B.chest, [0, yy], [sd * (0.034 + i * 0.003), yy + 0.006], 0.0055, 0.0055, GOLD, FAB.thread); k.leaf(B.chest, [sd * (0.03 + i * 0.003), yy + 0.005], sd === 1 ? 0.2 : Math.PI - 0.2, 0.016, 0.012, 0.0055, GOLD); }); k.button(B.chest, 0, yy, 0.0055, 0.0062, PEARL); }
  for (let i = 0; i < (far ? 1 : 3); i++) { const w = 0.024 + i * 0.011, y1 = 0.768 - i * 0.004, y0 = 0.728 - i * 0.026; k.plate(B.chest, far ? [[-0.035, 0.68], [0.035, 0.68], [0.025, 0.768], [-0.025, 0.768]] : [[-w * 0.55, y1], [-w, y0 + 0.006], [-w * 0.62, y0], [-w * 0.3, y0 + 0.007], [0, y0 - 0.002], [w * 0.3, y0 + 0.007], [w * 0.62, y0], [w, y0 + 0.006], [w * 0.55, y1]], 0.016 - i * 0.0045, 0.0042, CREAM, FAB.satin); }
  k.stone(B.chest, F(0, 0.755, 0.021), [0, 0, 1], 0.0125, 0xff3355, GOLD);
  // ---- the cropped jacket: rounded fronts, a gold border and laurel, a peplum behind
  k.sides((sd) => {
    const m = (p: P2[]): P2[] => p.map(([x, yy]) => [sd * x, yy]);
    k.plate(B.chest, m([[0.08, 0.508], [waist - 0.012, 0.508], [shoulder - 0.014, 0.768], [0.052, 0.768], [0.042, 0.7], [0.046, 0.62], [0.058, 0.55]]), 0.003, 0.009, CREAM, FAB.wool, { edge: 0xffffff });
    if (!far) k.path(B.chest, m([[0.083, 0.511], [0.0625, 0.55], [0.0505, 0.62], [0.0465, 0.7], [0.056, 0.765]]), 0.0085, 0.0125, GOLD, FAB.thread);
    else k.path(B.chest, m([[0.08, 0.511], [0.05, 0.62], [0.05, 0.765]]), 0.01, 0.0125, GOLD, FAB.thread);
    k.vine(B.chest, m([[0.093, 0.522], [0.077, 0.565], [0.068, 0.625], [0.066, 0.69], [0.085, 0.74]]), 10, 0.0185, 0.0122, GOLD);
    // the stand collar, turned out in ruby
    k.plate(B.chest, m([[0.036, 0.735], [0.078, 0.762], [0.082, 0.781], [0.04, 0.781]]), 0.012, 0.008, RUBY, FAB.velvet, { edge: GOLD });
  });
  k.belt(0.512, 0.01, 0.0095, GOLD, FAB.thread, { bone: B.chest });
  // the back: a gold crown and laurel
  k.crown(B.chest, [0, 0.645], 0.078, 0.001, GOLD, true, 0xff3355);
  k.sides((sd) => k.vine(B.chest, [[sd * 0.008, 0.58], [sd * 0.056, 0.6], [sd * 0.076, 0.65], [sd * 0.062, 0.7]], 8, 0.021, 0.001, GOLD, true));
  // ---- puffed shoulders with gold epaulettes, ruby cuffs
  k.sides((sd) => {
    k.cuff(sd, -0.038, 0.062, 0.017, CREAM, FAB.wool, { r: 0.04, edge: 0xffffff });
    k.cuff(sd, -0.044, -0.03, 0.02, GOLD, FAB.thread, { r: 0.01 });
    if (!far) for (const front of near ? [true, false] : [true]) { const n = near ? 9 : 5; for (let i = 0; i < n; i++) { const p = k.onArm(sd, -0.018, mixN(-0.044, 0.044, i / (n - 1)), front, 0.0195); k.as(FAB.metal, () => k.m.box(k.bones(sd).arm, p.p, [0.006 * H, 0.024 * H, 0.004 * H], GOLD, { seg: 0 }), 0.12); } }
    k.cuff(sd, 0.232, 0.268, 0.012, RUBY, FAB.velvet, { r: 0.01, edge: 0xc22745 });
    k.cuff(sd, 0.228, 0.235, 0.0145, GOLD, FAB.thread); k.cuff(sd, 0.268, 0.278, 0.006, CREAM, FAB.satin);
    if (!far) for (const t of [0.243, 0.257]) { const q = k.onArm(sd, t, 0.01, true, 0.012); k.stone(k.bones(sd).fore, q.p, q.n, 0.0052, PEARL, GOLD); }
    // pearl drops
    k.stone(B.head, [sd * (y.W / 2 + 0.012 * H), y.headBase + 0.3 * y.Hh, y.D * 0.16], [sd, 0, 0], 0.0085, PEARL, GOLD);
    if (!far) k.tube(B.head, [[sd * (y.W / 2 + 0.0145 * H), y.headBase + 0.27 * y.Hh, y.D * 0.16], [sd * (y.W / 2 + 0.0145 * H), y.headBase + 0.1 * y.Hh, y.D * 0.16]], (f) => f < 0.45 ? 0.0022 : 0.0105 * Math.sin(Math.min(1, (f - 0.45) / 0.55) * Math.PI) + 0.0003, 8, PEARL, FAB.satin, { smooth: 10 });
  });
  // ---- the train: ruby satin from the waist behind, open in front, a gold hem
  k.sides((sd) => k.drape(sd, (u, v) => { const f = mixN(0.52 + 0.12 * v, 1, u), yy = mixN(0.5, mixN(0.33, 0.125, step(0, 0.75, u)), v); return k.round(sd, f, 0.016 + 0.058 * v * (0.4 + 0.6 * u) + 0.009 * v * Math.sin(u * 19), yy); },
    near ? 20 : far ? 3 : 10, near ? 12 : far ? 2 : 6, (u, v) => col(RUBY, 0.95 + 0.35 * Math.sin(u * 19 + 0.8) * v), FAB.satin, { lining: WINE, follow: 0.34, sway: (u, v) => v * v * (0.5 + 0.5 * u), band: far ? undefined : [0.93, 0.985, GOLD, FAB.thread] }));
  k.plate(B.hips, [[-0.05, 0.488], [-0.062, 0.507], [-0.04, 0.522], [0, 0.507], [0.04, 0.522], [0.062, 0.507], [0.05, 0.488], [0, 0.5]], 0.016, 0.012, RUBY, FAB.satin, { back: true });
  if (!skirted) k.belt(0.492, 0.02, 0.012, GOLD, FAB.metal, { bone: B.hips });
  // ---- the clutch, in the private preview only
  if (bag) {
    const q = (t0: number, t1: number, w: number, d: number, dz: number, c: number, fab: number, dx = 0) => k.cuff(-1, t0, t1, 0, c, fab, { bone: B.handR, w: (w * H) / y.arm, d: (d * H) / y.armD, dz, dx, r: 0.009 });
    q(0.43, 0.54, 0.165, 0.076, 0, WINE, FAB.brocade); q(0.425, 0.478, 0.17, 0.01, 0.04, RUBY, FAB.leather); q(0.474, 0.48, 0.168, 0.012, 0.0405, GOLD, FAB.metal); q(0.468, 0.492, 0.026, 0.012, 0.045, GOLD, FAB.metal);
    q(0.372, 0.383, 0.108, 0.022, 0, GOLD, FAB.metal); for (const e of [-1, 1]) q(0.376, 0.432, 0.012, 0.018, 0, GOLD, FAB.metal, e * 0.049);
  }
}

export function museBottom(k: Kit) {
  // the pleated skirt: deep knife pleats in ruby satin, a velvet yoke, a gold hem, over dark tights
  const { H, fz, near, far } = k, P = near ? 12 : 7;
  k.belt(0.488, 0.034, 0.012, WINE, FAB.velvet, { bone: B.hips, edge: 0x8a1f3a }); k.belt(0.501, 0.012, 0.0165, GOLD, FAB.metal, { bone: B.hips });
  k.sides((sd) => k.drape(sd, (u, v) => { const pl = u * P, f = pl - Math.floor(pl), yy = mixN(0.485, 0.292, v); return k.round(sd, u, 0.012 + 0.036 * v + (far ? 0 : 0.0125 * f * (0.35 + 0.65 * v)), yy); },
    far ? 4 : P * (near ? 4 : 2), far ? 1 : near ? 6 : 3, (u, v) => { const pl = u * P, f = pl - Math.floor(pl); return col(RUBY, far ? 1 : (0.5 + 0.75 * f) * (1 + 0.12 * v)); }, FAB.satin, { lining: WINE, follow: 0.55, sway: (_u, v) => v * v * 0.35, band: [0.93, 0.99, GOLD, FAB.thread] }));
  k.plate(B.hips, [[-0.02, 0.486], [0.02, 0.486], [0.026, 0.501], [0.02, 0.516], [-0.02, 0.516], [-0.026, 0.501]], 0.0165, 0.006, GOLD, FAB.metal);
  if (!far) k.stone(B.hips, [0, 0.501 * H, fz + 0.0225 * H], [0, 0, 1], 0.0095, 0xff3355, GOLD);
}

export function museShoes(k: Kit) {
  // knee boots: ruby leather with a turned velvet top, gold straps, a gold toe and a block heel
  const { H, y, far } = k, s = shoe(k), a = y.ankleY / H, kn = y.kneeY / H;
  k.sides((sd) => {
    const b = k.bones(sd), x = sd * y.legX;
    k.leg(sd, a - 0.006, kn - 0.012, 0.003, RUBY, FAB.leather, { r: 0.014, edge: 0xc22745, bone: b.shin });
    k.leg(sd, kn - 0.034, kn - 0.004, 0.0075, WINE, FAB.velvet, { r: 0.01, bone: b.shin, edge: 0xa02a48 }); k.leg(sd, kn - 0.038, kn - 0.032, 0.0095, GOLD, FAB.thread, { bone: b.shin });
    for (const yy of [a + 0.022, a + 0.075]) { k.leg(sd, yy - 0.006, yy + 0.006, 0.0062, WINE, FAB.leather, { bone: b.shin }); if (!far) k.leg(sd, yy - 0.009, yy + 0.009, 0, GOLD, FAB.metal, { bone: b.shin, w: 0.26, d: 0.05, dz: y.legD / H / 2 + 0.007, dx: 0.012 }); }
    k.box(b.foot, [x, y.soleH + 0.012 * H, s.toe - 0.012 * H], [s.w + 0.004, 0.024 * H, 0.026 * H], GOLD, FAB.metal, { r: 0.01 });
    if (!far) k.box(b.foot, [x, 0.012 * H, s.heel + 0.012 * H], [s.w + 0.006, 0.026 * H, 0.03 * H], GOLD, FAB.metal, { r: 0.004 });
  });
}
