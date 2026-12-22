// The Style Project sets, between epic and ultra: Nightfall Tailoring and Silverline Racing.
import { B } from '../../onfoot/people/body';
import type { V3 } from '../../onfoot/blocky/geo';
import { FAB } from './cloth';
import { Kit, mixN, step, type P2 } from './parts';
import { shoe } from './crown';

const PLUM = 0x43223c, PEDGE = 0x8d5680, SATIN = 0x6e2f56, ROSE = 0xe6b190, BLUSH = 0xf2e6e4;

export function plumTop(k: Kit) {
  // a long double-breasted evening coat: velvet peak lapels edged in rose gold, a silk scarf at the throat, a watch chain, dusk
  // falling down the cloth as pinpoint stars, a half cape on one shoulder
  const { H, fz, near, far } = k, F = (x: number, yy: number, l: number): V3 => [x * H, yy * H, fz + l * H], waist = k.half(0.5) / H, sh = k.half(0.77) / H;
  // the shirt, and the silk scarf folded in it
  k.plate(B.chest, [[0, 0.575], [0.066, 0.77], [-0.066, 0.77]], 0, 0.003, BLUSH, FAB.cotton);
  k.plate(B.chest, [[-0.004, 0.62], [0.036, 0.735], [0.03, 0.775], [-0.012, 0.77]], 0.003, 0.006, 0xb8577f, FAB.satin, { edge: 0xe58bb0 }); k.plate(B.chest, [[0.006, 0.61], [-0.036, 0.735], [-0.03, 0.775], [0.012, 0.77]], 0.006, 0.006, 0x9c4169, FAB.satin, { edge: 0xe58bb0 });
  if (!far) k.stone(B.chest, F(0, 0.742, 0.0125), [0, 0, 1], 0.0085, 0xffd9c2, ROSE);
  // the fronts, left over right, down onto the hips
  k.plate(B.chest, [[-waist + 0.012, 0.492], [0.02, 0.492], [0.012, 0.56], [-0.062, 0.768], [-sh + 0.014, 0.768]], 0.002, 0.007, PLUM, FAB.wool, { edge: PEDGE });
  k.plate(B.chest, [[-0.052, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.768], [0.062, 0.768], [-0.028, 0.56]], 0.004, 0.0085, PLUM, FAB.wool, { edge: PEDGE });
  // the peak lapels
  k.sides((sd) => { const m = (p: P2[]): P2[] => p.map(([x, yy]) => [sd * x, yy]), l = sd === 1 ? 0.0125 : 0.0095;
    k.plate(B.chest, m([[-0.02, 0.556], [0.04, 0.596], [0.092, 0.676], [0.124, 0.722], [0.088, 0.714], [0.082, 0.77], [0.054, 0.77]]), l, 0.006, SATIN, FAB.velvet, { edge: ROSE });
    if (!far) k.path(B.chest, m([[0.0, 0.5665], [0.043, 0.5985], [0.0935, 0.6775], [0.1235, 0.7215]]), 0.0034, l + 0.0065, ROSE, FAB.thread);
    if (!far) for (let i = 0; i < 2; i++) k.button(B.chest, sd * 0.043, 0.54 - i * 0.03, 0.0125, 0.0085, ROSE); });
  // pocket square, flower pin, watch chain
  if (!far) {
    k.plate(B.chest, [[0.094, 0.641], [0.125, 0.645], [0.125, 0.65], [0.117, 0.664], [0.11, 0.652], [0.102, 0.667], [0.094, 0.648]], 0.0125, 0.004, BLUSH, FAB.satin); k.strip(B.chest, [0.09, 0.64], [0.129, 0.645], 0.008, 0.0168, SATIN, FAB.velvet);
    for (let i = 0; i < 5; i++) k.leaf(B.chest, [-0.088, 0.675], (i / 5) * Math.PI * 2 + 0.3, 0.013, 0.011, 0.016, ROSE); k.stone(B.chest, F(-0.088, 0.675, 0.018), [0, 0, 1], 0.0042, 0xffd9c2, ROSE);
    k.chain(B.chest, F(0.043, 0.51, 0.018), F(0.115, 0.525, 0.014), 0.026, 0.0034, ROSE, 0.5);
  }
  k.belt(0.499, 0.016, 0.0095, SATIN, FAB.velvet, { bone: B.hips, edge: ROSE }); k.plate(B.hips, [[-0.058, 0.489], [-0.026, 0.489], [-0.026, 0.509], [-0.058, 0.509]], 0.0095, 0.006, ROSE, FAB.metal);
  // the skirts of the coat, to just above the knee, a vent behind; blush satin inside
  k.sides((sd) => k.drape(sd, (u, v) => { const f = mixN(sd === 1 ? 0 : 0.055 * v, 1 - 0.01 * v, u), yy = mixN(0.5, 0.262 + 0.014 * (1 - u), v); return k.round(sd, f, 0.007 + (sd === 1 ? 0.003 : 0) + 0.021 * v + 0.0035 * v * Math.sin(u * 20), yy); },
    near ? 22 : far ? 4 : 11, near ? 9 : far ? 2 : 5, PLUM, FAB.wool, { lining: 0xd59aa9, follow: 0.6, sway: (u, v) => v * v * (0.15 + 0.35 * u), band: far ? undefined : [0.95, 0.985, ROSE, FAB.thread] }));
  if (!far) k.sides((sd) => k.plate(B.hips, [[sd * 0.07, 0.448], [sd * 0.126, 0.454], [sd * 0.126, 0.472], [sd * 0.07, 0.466]], 0.012, 0.004, SATIN, FAB.velvet, { edge: ROSE }));
  // dusk: stars, thick at the shoulders, thinning down the front, the back and the sleeves
  if (!far) { let a = 7; const r = () => (a = (a * 16807) % 2147483647) / 2147483647, n = near ? 46 : 20;
    for (let i = 0; i < n; i++) { const back = i % 2 === 1, f = r() ** 1.7, yy = 0.755 - f * 0.24, x = (r() * 2 - 1) * (k.half(yy) / H - 0.02), s = 0.0032 + 0.0036 * r(); if (!back && Math.abs(x) < 0.1 && yy > 0.55) continue; k.leaf(B.chest, [x, yy - s], Math.PI / 2, s * 2.4, s * 1.3, back ? 0.0008 : 0.0128, 0xffe6d6, back); } }
  // the shoulders, the sleeves
  k.sides((sd) => {
    k.cuff(sd, -0.039, -0.02, 0.0075, PLUM, FAB.wool, { r: 0.012, edge: PEDGE }); k.cuff(sd, -0.0225, -0.0185, 0.009, ROSE, FAB.thread, { r: 0.002 });
    k.cuff(sd, 0.236, 0.272, 0.0065, SATIN, FAB.velvet, { r: 0.008, edge: PEDGE }); k.cuff(sd, 0.232, 0.2375, 0.0085, ROSE, FAB.thread, { r: 0.002 }); k.cuff(sd, 0.274, 0.284, 0.001, BLUSH, FAB.cotton);
    if (!far) for (const t of [0.245, 0.256]) { const q = k.onArm(sd, t, 0.012 , true, 0.0065); k.stone(k.bones(sd).fore, q.p, q.n, 0.0045, 0xffd9c2, ROSE); }
  });
  // the collar round behind
  k.tube(B.chest, [[0.075 * H, 0.768 * H, fz + 0.008 * H], [0.104 * H, 0.787 * H, fz * 0.6], [0.108 * H, 0.79 * H, -fz * 0.5], [0.07 * H, 0.779 * H, -fz - 0.006 * H], [0, 0.772 * H, -fz - 0.008 * H], [-0.07 * H, 0.779 * H, -fz - 0.006 * H], [-0.108 * H, 0.79 * H, -fz * 0.5], [-0.104 * H, 0.787 * H, fz * 0.6], [-0.075 * H, 0.768 * H, fz + 0.008 * H]], 0.013, 8, SATIN, FAB.velvet, { smooth: near ? 36 : 14 });
}
export function plumBottom(k: Kit) {
  const { H, y, far } = k;
  k.sides((sd) => { const b = k.bones(sd), x = y.leg / H / 2;
    for (const [bone, a, e, w] of [[b.thigh, y.kneeY + 0.003 * H, y.hipY, 1], [b.shin, y.ankleY + 0.004 * H, y.kneeY - 0.003 * H, 0.98]] as [number, number, number, number][]) {
      k.box(bone, [sd * (y.legX + x * w * H), (a + e) / 2, 0], [0.004 * H, e - a, 0.022 * H], SATIN, FAB.velvet, { seg: 0 });
      if (!far) { for (const s of [-1, 1]) k.box(bone, [sd * (y.legX + (x * w + 0.001) * H), (a + e) / 2, s * 0.0125 * H], [0.004 * H, e - a, 0.003 * H], ROSE, FAB.thread, { seg: 0 }); k.box(bone, [sd * y.legX, (a + e) / 2, (y.legD * w) / 2], [0.0045 * H, (e - a) * 0.82, 0.006 * H], PEDGE, FAB.wool, { seg: 0 }); } }
    k.leg(sd, y.ankleY / H, y.ankleY / H + 0.016, 0.003, PLUM, FAB.wool, { edge: PEDGE });
  });
}
export function dressShoes(k: Kit) {
  const { H, y, far } = k, s = shoe(k);
  k.sides((sd) => { const b = k.bones(sd).foot, x = sd * y.legX;
    k.box(b, [x, y.soleH + 0.012 * H, s.toe - 0.018 * H], [s.w + 0.001, 0.026 * H, 0.04 * H], 0x2a2630, FAB.leather, { r: 0.014, edge: 0x8f879c });
    k.box(b, [x, y.soleH + 0.034 * H, s.zc + 0.006 * H], [s.w + 0.004, 0.012 * H, 0.026 * H], 0x19171d, FAB.leather, { r: 0.005, edge: 0x5b5664 });
    k.box(b, [x, 0.006 * H, s.heel + 0.018 * H], [s.w + 0.008, 0.012 * H, 0.036 * H], ROSE, FAB.metal, { r: 0.003 });
    if (!far) { k.box(b, [x + sd * 0.028 * H, y.soleH + 0.036 * H, s.zc + 0.02 * H], [0.02 * H, 0.013 * H, 0.004 * H], ROSE, FAB.metal, { seg: 1, r: 0.002 }); k.box(b, [x, y.soleH + 0.026 * H, s.toe - 0.04 * H], [s.w * 0.92, 0.003 * H, 0.003 * H], ROSE, FAB.thread, { seg: 0 }); }
  });
}

// ------------------------------------------------------------------------------------------------ Silverline
const SILV = 0xd3d9de, SEDGE = 0xffffff, COAL = 0x202129, CEDGE = 0x5a5f70, ICE = 0x8fdcff, STEEL = 0xe8eef4;
export function raceTop(k: Kit) {
  // a works race jacket: silver nylon with graphite armour, a high banded collar, quilted shoulders, a slash of ice blue, a
  // pit pass on a cord, two hem flags that stream behind
  const { H, fz, near, far, y } = k, F = (x: number, yy: number, l: number): V3 => [x * H, yy * H, fz + l * H], waist = k.half(0.5) / H, sh = k.half(0.77) / H, hip = k.half(0.42) / H;
  k.sides((sd) => {
    const m = (p: P2[]): P2[] => p.map(([x, yy]) => [sd * x, yy]);
    k.plate(B.chest, m([[0.0045, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.768], [0.03, 0.768], [0.0045, 0.755]]), 0, 0.008, SILV, FAB.nylon, { edge: SEDGE });
    k.plate(B.hips, m([[0.0045, 0.392], [hip - 0.012, 0.392], [hip - 0.012, 0.506], [0.0045, 0.506]]), 0, 0.008, SILV, FAB.nylon, { edge: SEDGE });
    // graphite armour: a yoke that dives to the zip, side panels, and the ice line along it
    k.plate(B.chest, m([[0.012, 0.64], [0.012, 0.612], [sh - 0.017, 0.7], [sh - 0.015, 0.752], [0.1, 0.752]]), 0.008, 0.0042, COAL, FAB.quilt, { edge: CEDGE });
    k.plate(B.chest, m([[0.012, 0.606], [0.012, 0.598], [sh - 0.018, 0.686], [sh - 0.018, 0.694]]), 0.008, 0.0034, ICE, FAB.glow);
    k.plate(B.chest, m([[waist - 0.045, 0.492], [waist - 0.012, 0.492], [waist - 0.008, 0.6], [waist - 0.024, 0.585]]), 0.008, 0.0035, COAL, FAB.tech, { edge: CEDGE });
    k.plate(B.hips, m([[hip - 0.075, 0.392], [hip - 0.012, 0.392], [hip - 0.012, 0.506], [hip - 0.045, 0.506]]), 0.008, 0.0035, COAL, FAB.tech, { edge: CEDGE });
    if (!far) { k.zip(B.hips, [sd * (hip - 0.052), 0.482], [sd * (hip - 0.07), 0.425], STEEL, COAL, 0.0118); k.stitch(B.chest, [sd * 0.014, 0.592], [sd * 0.014, 0.5], 0x7f8b97, 0.0083); }
    // the sleeves: quilted cap, a graphite band between two silver ones with the ice line, an elbow guard, a strapped cuff
    k.cuff(sd, -0.043, 0.028, 0.0115, COAL, FAB.quilt, { r: 0.018, edge: CEDGE }); k.cuff(sd, 0.031, 0.037, 0.009, ICE, FAB.glow, { r: 0.002 });
    k.cuff(sd, 0.082, 0.112, 0.006, COAL, FAB.tech, { r: 0.004 }); if (!far) k.cuff(sd, 0.094, 0.1, 0.0075, STEEL, FAB.metal, { r: 0.002 });
    k.cuff(sd, 0.162, 0.206, 0.0065, COAL, FAB.quilt, { r: 0.01, edge: CEDGE });
    k.cuff(sd, 0.252, 0.279, 0.0065, COAL, FAB.leather, { r: 0.006, edge: CEDGE }); if (!far) k.cuff(sd, 0.26, 0.271, 0, STEEL, FAB.metal, { w: 0.42, d: 0.06, dz: y.armD / H / 2 + 0.0065, r: 0.002 });
  });
  k.zip(B.chest, [0, 0.752], [0, 0.494], STEEL, COAL, 0.0088, true); k.zip(B.hips, [0, 0.506], [0, 0.392], STEEL, COAL, 0.0088);
  // the banded collar with its snap tab, the hem band
  const ring = (low: number, r: number, c: number, fab: number, o = 0): void => k.tube(B.chest, [...[1, -1].flatMap((s) => { const p: V3[] = [[s * 0.045 * H, (low + 0.004) * H, fz + (0.007 + o) * H], [s * 0.088 * H, (low + 0.018) * H, fz], [s * 0.111 * H, 0.784 * H, fz * 0.4], [s * 0.11 * H, 0.785 * H, -fz * 0.5], [s * 0.07 * H, 0.777 * H, -fz - 0.004 * H]]; return s === 1 ? [...p, [0, 0.77 * H, -fz - 0.006 * H] as V3] : p.reverse(); }), [0, low * H, fz + (0.009 + o) * H]], r, 8, c, fab, { closed: true, smooth: near ? 44 : 18 });
  ring(0.757, 0.0165, COAL, FAB.leather); if (!far) ring(0.741, 0.0045, ICE, FAB.glow, 0.003);
  k.plate(B.chest, [[-0.03, 0.749], [0.02, 0.749], [0.028, 0.758], [0.02, 0.767], [-0.03, 0.767]], 0.0235, 0.0045, STEEL, FAB.metal); if (!far) k.button(B.chest, 0.014, 0.758, 0.028, 0.0055, COAL);
  k.belt(0.38, 0.024, 0.009, COAL, FAB.rib, { bone: B.hips, r: 0.006 }); if (!far) k.belt(0.3945, 0.0045, 0.0092, ICE, FAB.glow, { bone: B.hips, r: 0.001, seg: 0 });
  // our own mark: a cut hexagon with a line of ice through it, small on the chest, large on the back
  const hex = (x: number, yy: number, r: number, lift: number, back: boolean) => {
    const P = (q: number): P2[] => [[-0.62, 1], [0.62, 1], [1.2, 0], [0.62, -1], [-0.62, -1], [-1.2, 0]].map(([a, b]) => [x + a * r * q, yy + b * r * q]);
    k.plate(B.chest, P(1), lift, 0.0035, COAL, FAB.leather, { back, edge: CEDGE }); if (far) return; k.plate(B.chest, P(0.82), lift + 0.0022, 0.0022, SILV, FAB.metal, { back }); k.plate(B.chest, P(0.7), lift + 0.0032, 0.0022, COAL, FAB.quilt, { back });
    k.plate(B.chest, [[x - r * 0.62, yy - r * 0.32], [x - r * 0.18, yy - r * 0.32], [x + r * 0.62, yy + r * 0.32], [x + r * 0.18, yy + r * 0.32]], lift + 0.0048, 0.0022, ICE, FAB.glow, { back });
  };
  if (!far) hex(0.066, 0.566, 0.0165, 0.008, false); hex(0, 0.588, 0.046, 0.001, true);
  k.plate(B.chest, [[-sh + 0.016, 0.752], [sh - 0.016, 0.752], [sh - 0.018, 0.7], [0, 0.665], [-sh + 0.018, 0.7]], 0.001, 0.004, COAL, FAB.quilt, { back: true, edge: CEDGE });
  // the pit pass on its cord; the two flags at the hem behind
  if (!far) { k.path(B.chest, [[-0.05, 0.75], [-0.062, 0.62], [-0.066, 0.575]], 0.0042, 0.0126, ICE, FAB.satin); k.path(B.chest, [[-0.082, 0.755], [-0.073, 0.62], [-0.066, 0.575]], 0.0042, 0.0127, ICE, FAB.satin); k.as(FAB.metal, () => k.m.box(B.chest, F(-0.066, 0.553, 0.0165), [0.032 * H, 0.043 * H, 0.004 * H], STEEL, { seg: 1, r: 0.004 }), (_x, yy) => step(0.575 * H, 0.53 * H, yy) * 0.25); k.as(FAB.leather, () => k.m.box(B.chest, F(-0.066, 0.558, 0.019), [0.024 * H, 0.02 * H, 0.002 * H], COAL, { seg: 0 }), (_x, yy) => step(0.575 * H, 0.53 * H, yy) * 0.25); }
  k.sides((sd) => k.drape(sd, (u, v) => { const x = sd * (0.03 + 0.026 * u) * H; return [x, mixN(0.39, 0.29 - 0.012 * (1 - u), v) * H, -fz - (0.011 + 0.012 * v) * H]; }, far ? 1 : 2, far ? 1 : near ? 8 : 4, sd === 1 ? ICE : COAL, FAB.satin, { lining: STEEL, follow: 0.3, sway: (_u, v) => v * v }));
}
export function trackBottom(k: Kit) {
  const { H, y, near } = k, kn = y.kneeY / H, hp = y.hipY / H, an = y.ankleY / H;
  k.sides((sd) => { const b = k.bones(sd), x = y.leg / H / 2;
    // the panel down the outside; a graphite knee guard; an ankle zip
    for (const [bone, a, e, w] of [[b.thigh, kn + 0.003, hp + 0.01, 1], [b.shin, an, kn - 0.003, 0.98]] as [number, number, number, number][]) {
      // (one broad silver panel down the outside with a thin edge of ice at its front: never a set of stripes)
      k.box(bone, [sd * (y.legX + x * w * H), ((a + e) / 2) * H, -0.012 * H], [0.005 * H, (e - a) * H, 0.066 * H], SILV, FAB.nylon, { seg: 0 }); k.box(bone, [sd * (y.legX + x * w * H), ((a + e) / 2) * H, 0.0235 * H], [0.006 * H, (e - a) * H, 0.005 * H], ICE, FAB.glow, { seg: 0 }); }
    k.leg(sd, kn - 0.052, kn - 0.008, 0, 0x343743, FAB.quilt, { w: 0.62, d: 0.09, dx: -0.004, dz: y.legD / H / 2 + 0.002, r: 0.008, edge: CEDGE, bone: b.shin });
    k.leg(sd, kn + 0.012, kn + 0.05, 0, 0x343743, FAB.quilt, { w: 0.62, d: 0.09, dx: -0.004, dz: y.legD / H / 2 + 0.002, r: 0.008, edge: CEDGE });
    k.leg(sd, an + 0.002, an + 0.018, 0.004, COAL, FAB.rib, { bone: b.shin, r: 0.004 });
    if (near) for (let i = 0; i < 9; i++) k.box(b.shin, [sd * (y.legX - x * 0.55 * H), (an + 0.024 + i * 0.0065) * H, y.legD / 2], [0.007 * H, 0.003 * H, 0.004 * H], STEEL, FAB.metal, { seg: 0 });
  });
}
export function raceShoes(k: Kit) {
  const { H, y, far } = k, s = shoe(k);
  k.sides((sd) => { const b = k.bones(sd).foot, x = sd * y.legX;
    k.box(b, [x, y.soleH + 0.01 * H, s.toe - 0.012 * H], [s.w + 0.004, 0.022 * H, 0.028 * H], COAL, FAB.leather, { r: 0.01, edge: CEDGE });
    k.box(b, [x, y.soleH + 0.02 * H, s.heel + 0.012 * H], [s.w + 0.005, 0.036 * H, 0.026 * H], STEEL, FAB.metal, { r: 0.008 });
    k.box(b, [x, y.soleH + 0.034 * H, s.zc + 0.016 * H], [s.w + 0.007, 0.013 * H, 0.03 * H], COAL, FAB.leather, { r: 0.005, edge: CEDGE });
    k.box(b, [x, y.soleH * 0.7, s.zc + 0.004], [s.w + 0.0095, 0.005 * H, y.footLen + 0.013], ICE, FAB.glow, { seg: 0 });
    if (!far) for (const q of [1, -1]) k.box(b, [x + q * (s.w / 2 + 0.0015), y.soleH + 0.014 * H, s.zc + 0.004 * H], [0.005, 0.018 * H, 0.04 * H], COAL, FAB.quilt, { r: 0.003, edge: CEDGE });
  });
}
export function raceGloves(k: Kit) {
  // driving gloves: a moulded knuckle guard, a strapped wrist, silver on the back of the hand
  const { y, H, far } = k;
  k.sides((sd) => {
    const b = k.bones(sd);
    k.cuff(sd, 0.28, 0.297, 0.0025, 0x2c2e38, FAB.quilt, { bone: b.hand, r: 0.006, edge: CEDGE, w: 0.86, d: 0.97 });
    k.cuff(sd, 0.283, 0.2895, 0.0045, SILV, FAB.nylon, { bone: b.hand, r: 0.002, w: 0.86, d: 0.97 });
    if (far) return;
    // (the back of the hand is the arm's outer side)
    k.cuff(sd, 0.303, 0.324, 0, 0x343743, FAB.leather, { bone: b.hand, w: 0.09, d: 0.78, dx: (y.arm / H / 2) * 0.84 + 0.002, r: 0.004, edge: CEDGE });
    k.cuff(sd, 0.3, 0.3035, 0, ICE, FAB.glow, { bone: b.hand, w: 0.07, d: 0.7, dx: (y.arm / H / 2) * 0.84 + 0.0015, seg: 0 });
    for (let i = 0; i < 4; i++) k.cuff(sd, 0.334, 0.35, 0, STEEL, FAB.metal, { bone: b.fing, w: 0.09, d: 0.15, dx: (y.arm / H / 2) * 0.8 + 0.002, dz: (y.armD / H) * (0.08 + (i - 1.5) * 0.2), r: 0.003 });
  });
}
