// High Tide (ultra): Classic, a white and gold dress coat with sea-green lapels; Muse, a sea-green jacket over a shell-pleated
// front and tiers of surf. Both: gold shell epaulettes, pearls, sea-glass stones, an ocean cape with slow light in it, a crown
// of breaking waves.
import type * as T from 'three';
import type { Layout } from '../../onfoot/blocky/figure';
import type { MeshBuild, V3 } from '../../onfoot/blocky/geo';
import { B } from '../../onfoot/people/body';
import { CAPE, FAB } from './cloth';
import { col, Kit, mixN, step, type P2, type Side } from './parts';
import { both, disc, front, pearl } from './shared';
import { shoe } from './crown';

const GOLD = 0xe9bb62, PEARL = 0xfdf6ec, SEA = 0x0f6f78, DEEP = 0x083e4c, AQUA = 0x7ff0e0, WHITE = 0xf1ece4;

export function tideTop(k: Kit, muse: boolean) {
  const { H, near, far } = k, f = front(k), waist = k.half(0.5) / H, sh = k.half(0.77) / H, C = muse ? SEA : WHITE;
  const pearls = (b: number, a: V3, e: V3, sag: number, n: number, r: number) => { if (!far) for (let i = 0; i <= n; i += near ? 1 : 2) { const t = i / n; pearl(k, b, [mixN(a[0], e[0], t), mixN(a[1], e[1], t) - sag * H * 4 * t * (1 - t), mixN(a[2], e[2], t) + 0.004 * H * Math.sin(t * 3.14)], r, 0.3 * 4 * t * (1 - t)); } };
  // ---- the waistcoat and its throat
  k.plate(B.chest, [[-0.07, 0.492], [0.07, 0.492], [0.085, 0.775], [-0.085, 0.775]], 0, 0.004, muse ? WHITE : SEA, FAB.satin);
  if (muse) for (let i = -4; i <= 4; i += far ? 4 : near ? 1 : 2) k.plate(B.chest, [[i * 0.0035, 0.5], [i * 0.0165 - 0.0075, 0.7 - Math.abs(i) * 0.004], [i * 0.0165, 0.712 - Math.abs(i) * 0.004], [i * 0.0165 + 0.0075, 0.7 - Math.abs(i) * 0.004]], 0.003, 0.0055, i % 2 ? 0xd9f3ee : PEARL, FAB.satin, { edge: GOLD });
  else for (let i = 0; i < 4; i++) pearl(k, B.chest, f(0, 0.535 + i * 0.04, 0.004), 0.0065);
  k.stone(B.chest, f(0, 0.742, 0.012), [0, 0, 1], 0.0165, AQUA, GOLD); if (!far) k.sides((sd) => k.leaf(B.chest, [sd * 0.016, 0.744], sd === 1 ? 0.35 : Math.PI - 0.35, 0.032, 0.013, 0.01, GOLD, false, FAB.metal));
  // ---- the coat's fronts: a wave-cut lapel, gold borders, curling surf in gold thread
  both(k, (sd, m) => {
    k.plate(B.chest, m([[0.05, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.768], [0.06, 0.768], [0.056, 0.62]]), 0.002, 0.009, C, muse ? FAB.velvet : FAB.wool, { edge: muse ? 0x4fc0bd : 0xffffff });
    k.plate(B.chest, m([[0.05, 0.565], [0.064, 0.6], [0.092, 0.625], [0.084, 0.655], [0.122, 0.685], [0.112, 0.71], [0.135, 0.755], [0.062, 0.768]]), 0.0115, 0.006, muse ? WHITE : SEA, FAB.satin, { edge: GOLD });
    k.path(B.chest, m([[0.0525, 0.495], [0.0565, 0.565]]), 0.007, 0.0118, GOLD, FAB.thread);
    if (!far) { const curl = (cx: number, cy: number, s: number, l: number) => { const p: P2[] = []; const c = near ? 14 : 7; for (let i = 0; i <= c; i++) { const a = 0.4 + (i / c) * 5.2, r = s * (1 - (i / c) * 0.82); p.push([cx - Math.cos(a) * r, cy + Math.sin(a) * r]); } k.path(B.chest, m(p), 0.0042, l, GOLD, FAB.thread); };
    curl(0.093, 0.578, 0.021, 0.0118); curl(0.083, 0.532, 0.016, 0.0118); curl(0.119, 0.541, 0.014, 0.0118); }
    k.cuff(sd, 0.212, 0.262, 0.0115, muse ? WHITE : SEA, FAB.satin, { r: 0.012, edge: GOLD }); if (!far) k.cuff(sd, 0.206, 0.214, 0.0145, GOLD, FAB.metal, { r: 0.003 }); k.cuff(sd, 0.262, 0.279, 0.006, PEARL, FAB.satin, { r: 0.004 });
    if (!far) for (const t of [0.225, 0.249]) { const q = k.onArm(sd, t, 0.008, true, 0.0115); k.stone(k.bones(sd).fore, q.p, q.n, 0.006, AQUA, GOLD); const r = k.onArm(sd, t, 0, false, 0.0115); pearl(k, k.bones(sd).fore, r.p, 0.006); }
    // ---- the shoulders: a ribbed gold shell each, a row of pearls under it
    const n = near ? 7 : 4; if (!far) for (let i = 0; i < n; i++) { const a = mixN(-0.05, 0.05, i / (n - 1)) * (near ? 1 : 0.9), h = 0.05 - 0.018 * Math.pow((i / (n - 1)) * 2 - 1, 2), w = near ? 0.0155 : 0.027; for (const front of [false, true]) { const p = k.onArm(sd, -0.006 - (0.045 - h) / 2, a, front, 0.013); k.box(k.bones(sd).arm, p.p, front ? [w * H, h * H, 0.014 * H] : [0.014 * H, h * H, w * H], i % 2 ? 0xd9a349 : 0xf3cf85, FAB.metal, { r: 0.007 }); } }
    k.cuff(sd, -0.046, far ? 0.012 : -0.026, 0.017, GOLD, FAB.metal, { r: 0.014 });
    if (!far) for (let i = 0; i < 7; i += near ? 1 : 2) for (const front of [false, true]) { const p = k.onArm(sd, 0.029, mixN(-0.048, 0.048, i / 6), front, 0.013); pearl(k, k.bones(sd).arm, p.p, 0.0072); }
    // surf down the sleeve
    if (!far) for (const t of [0.055, 0.08, 0.105]) k.cuff(sd, t, t + 0.004, 0.0075, GOLD, FAB.thread, { r: 0.001 });
  });
  pearls(B.chest, f(-0.112, 0.7, 0.02), f(0.112, 0.7, 0.02), 0.03, 17, 0.0052); pearls(B.chest, f(-0.112, 0.7, 0.019), f(0.112, 0.7, 0.019), 0.055, 19, 0.0045);
  if (!far) k.sides((sd) => k.stone(B.chest, f(sd * 0.114, 0.702, 0.02), [0, 0, 1], 0.0125, AQUA, GOLD));
  // ---- the belt
  k.belt(0.499, 0.026, 0.0115, muse ? WHITE : SEA, FAB.satin, { bone: B.hips, edge: GOLD, side: 0.0075 }); if (!far) for (const e of [0.4865, 0.5115]) k.belt(e, 0.003, 0.0125, GOLD, FAB.metal, { bone: B.hips, seg: 0, side: 0.0085 });
  k.plate(B.hips, disc(0, 0.499, 0.027, far ? 6 : near ? 24 : 12), 0.013, 0.006, GOLD, FAB.metal); k.stone(B.hips, f(0, 0.499, 0.0195), [0, 0, 1], 0.0165, AQUA, GOLD); if (near) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; pearl(k, B.hips, f(Math.cos(a) * 0.0225, 0.499 + Math.sin(a) * 0.0225, 0.0195), 0.0032); }
  // ---- the coat's skirts, cut away in front
  if (!muse) k.sides((sd) => k.drape(sd, (u, v) => { const a = mixN(0.24 + 0.12 * v, 0.98, u), yy = mixN(0.505, mixN(0.36, 0.255, step(0, 0.6, u)), v); return k.round(sd, a, 0.01 + 0.026 * v + 0.004 * v * Math.sin(u * 17), yy); }, near ? 20 : far ? 3 : 9, near ? 8 : far ? 1 : 4, C, FAB.wool, { lining: SEA, follow: 0.6, sway: (_u, v) => v * v * 0.3, band: far ? undefined : [0.9, 0.98, GOLD, FAB.thread], facing: far ? undefined : [0.1, SEA, FAB.satin] }));
  cape(k, muse);
}

export function tideBottom(k: Kit, muse: boolean) {
  // white trousers with a sea-green stripe between gold lines, or tiers of surf over dark satin (Muse)
  const { H, y, near, far } = k;
  if (muse) k.belt(0.489, 0.024, 0.0085, SEA, FAB.satin, { bone: B.hips, edge: GOLD });
  if (muse) for (const [i, top, hem, c] of [[0, 0.44, 0.215, DEEP], [1, 0.46, 0.285, SEA], [2, 0.488, 0.36, 0x35a9a8]]) k.sides((sd) => k.drape(sd, (u, v) => { const w = 0.012 * Math.sin(u * 14 + i * 1.7) * v, yy = mixN(top, hem + w - 0.03 * u, v); return k.round(sd, Math.max(0.0001, u), 0.01 + i * 0.006 + (0.05 - i * 0.008) * v * (1 - 0.75 * step(0.5, 0.75, u)) + 0.006 * v * Math.sin(u * 28 + i), yy); }, near ? 26 : far ? 3 : 10, near ? 6 : far ? 1 : 3, (u, v) => col(c, 0.85 + 0.35 * v + 0.12 * Math.sin(u * 28 + i)), FAB.satin, { lining: DEEP, follow: 0.5, sway: (_u, v) => v * v * 0.35, band: far ? undefined : [0.93, 0.995, PEARL, FAB.thread] }));
  k.sides((sd) => { const b = k.bones(sd), x = y.leg / H / 2;
    if (!muse) for (const [bn, a, e] of [[b.thigh, y.kneeY / H + 0.004, y.hipY / H - 0.01], [b.shin, y.ankleY / H + 0.03, y.kneeY / H - 0.004]]) { k.box(bn, [sd * (y.legX + x * H), ((a + e) / 2) * H, 0], [0.005 * H, (e - a) * H, 0.026 * H], SEA, FAB.satin, { seg: 0 }); if (!far) for (const z of [-1, 1]) k.box(bn, [sd * (y.legX + x * H), ((a + e) / 2) * H, z * 0.014 * H], [0.007 * H, (e - a) * H, 0.004 * H], GOLD, FAB.thread, { seg: 0 }); }
  });
}

export function tideShoes(k: Kit) {
  // white high tops: a gold collar and toe, a sea-glass stone, a line of light in the sole
  const { H, y, far } = k, q = shoe(k);
  k.sides((sd) => { const b = k.bones(sd);
    k.leg(sd, y.ankleY / H + 0.002, y.ankleY / H + 0.05, 0.007, WHITE, FAB.leather, { bone: b.shin, r: 0.01, edge: 0xffffff }); k.leg(sd, y.ankleY / H + 0.046, y.ankleY / H + 0.056, 0.0095, GOLD, FAB.metal, { bone: b.shin, r: 0.003 }); const p: V3 = [sd * y.legX, (y.ankleY / H + 0.028) * H, y.legD / 2 + 0.008 * H]; if (!far) k.stone(b.shin, p, [0, 0, 1], 0.0095, AQUA, GOLD);
    k.box(b.foot, [sd * y.legX, y.soleH + 0.013 * H, q.toe - 0.013 * H], [q.w + 0.006, 0.028 * H, 0.03 * H], GOLD, FAB.metal, { r: 0.012 }); k.box(b.foot, [sd * y.legX, y.soleH * 0.6, q.zc + 0.004], [q.w + 0.014, 0.005 * H, y.footLen + 0.014], AQUA, FAB.glow, { seg: 0 }); });
}

/** the cape's rest measures, for a seated wearer (cloth.ts) */
export const capeOf = (y: Layout, top?: string) => top === 'high_tide_coat' || top === 'muse_high_tide_jacket'
  ? { top: 0.775 * y.H, long: (0.775 - (top === 'high_tide_coat' ? 0.085 : 0.045)) * y.H, back: -(y.td / 2 + 0.02 * y.H) } : undefined;

/** the cape: deep water at the shoulders, bright surf at the hem, slow lines of light across it */
function cape(k: Kit, muse: boolean) {
  const { H, y, fz, near, far } = k, zb = Math.max(fz, y.armD / 2) + 0.012 * H, end = muse ? 0.045 : 0.085, C0 = col(DEEP), C1 = col(0x159099), C2 = col(0x9af5e6);
  const at = (sd: Side, off = 0) => (u: number, v: number): V3 => { const w = mixN(0.155, muse ? 0.27 : 0.25, Math.pow(v, 0.8)), fold = Math.sin(u * 17 + 0.6) * 0.013 * (0.25 + v), yy = mixN(0.775, end + 0.03 * (1 - u) + 0.01 * v * Math.sin(u * 12), v); return [sd * (1 - u) * w * H, yy * H, -(zb + (0.012 + (muse ? 0.03 * step(0.15, 0.4, v) : 0) + 0.1 * v * v * (0.35 + 0.65 * u) + fold + off) * H)]; };
  k.sides((sd) => {
    k.drape(sd, at(sd), near ? 26 : far ? 4 : 11, near ? 22 : far ? 4 : 9, (u, v) => { const c = v < 0.6 ? C0.clone().lerp(C1, v / 0.6) : C1.clone().lerp(C2, (v - 0.6) / 0.4); return c.multiplyScalar(0.9 + 0.22 * Math.sin(u * 17 + 0.6)); }, FAB.tide, { lining: muse ? 0xd9f3ee : PEARL, follow: 0.12, seam: true, sway: (_u, v) => CAPE + v * v, band: far ? undefined : [0.955, 0.995, PEARL, FAB.thread] });
    if (far) return;
    for (const [v0, h, c] of [[0.42, 0.009, 0x2fb9bd], [0.55, 0.011, 0x4fd6cf], [0.67, 0.013, 0x7ff0e0], [0.78, 0.015, 0xb8fff2], [0.87, 0.012, 0xe8fffb]] as [number, number, number][]) { const a = at(sd, 0.0035); k.drape(sd, (u, v) => { const d = 1 - u; return a(u, v0 + 0.022 * Math.cos(d * 9 + v0 * 20) - 0.03 * d + (v - 0.5) * h * 1.6); }, near ? 24 : 10, 1, c, FAB.glow, { follow: 0.12, seam: true, sway: () => CAPE + v0 * v0 }); }
    // the collar: gold leaves of surf where the cape hangs from the shoulders
    for (let i = 0; i < 6; i += near ? 1 : 2) k.stone(B.chest, [sd * (0.014 + i * 0.026) * H, 0.772 * H, -(zb + 0.018 * H)], [0, 0.3, -1], 0.009, AQUA, GOLD);
  });
  k.box(B.chest, [0, 0.776 * H, -(zb + 0.004 * H)], [0.32 * H, 0.022 * H, 0.022 * H], GOLD, FAB.metal, { r: 0.008 });
}

/**
 * the crown: waves of gold about to break, a pearl under every crest. Its own piece at the end of the mesh, so it can be
 * taken off (signature.ts), and in the Wardrobe its waves rise one after another
 */
export function tideCrown(m: MeshBuild, y: Layout, lod: number, muse: boolean, preview: boolean, sculpt = false, luna = false) {
  // (Luna's: a ring that fits her head, set down into her hair, and drawn plainer away from the camera, her hair being most of her)
  const k = new Kit(m, y, luna && lod ? 2 : lod, 0), { H, near, far } = k, R = (luna ? 0.054 : muse ? 0.062 : 0.07) * H, start = m.idx.length, vert = m.verts;
  // (it rests on the hair, or the cap, at the middling height round its ring: a bun or a quiff stands up through it)
  const tops = Array<number>(8).fill(y.headBase + y.Hh * 0.97); for (let v = 0; v < vert; v++) if (m.bone[v] === B.head) { const x = m.pos[v * 3], z = m.pos[v * 3 + 2], r = Math.hypot(x, z), q = Math.floor(((Math.atan2(x, z) / 6.2832 + 1) % 1) * 8); if (r > R * 0.6 && r < R * 1.6) tops[q] = Math.max(tops[q], m.pos[v * 3 + 1]); }
  const yy = tops.sort((a, b) => a - b)[4] - (luna ? 0.02 : sculpt ? 0.014 : 0.004) * H, n = luna && lod === 2 ? 4 : far ? 5 : 9, P = (a: number, r: number, h: number): V3 => [Math.sin(a) * r, yy + h, Math.cos(a) * r], parts: { from: number; end: number; i: number }[] = [];
  k.tube(B.head, Array.from({ length: luna && far ? 5 : far ? 6 : 16 }, (_, i, a = luna && far ? 5 : far ? 6 : 16) => P((i / a) * 6.2832, R, 0.006 * H)), 0.0085, 8, GOLD, FAB.metal, { closed: true, smooth: near ? 48 : 18 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, h = 0.066 * H * (i === 0 ? 1.35 : i % 2 ? 0.8 : 1.05), from = m.verts;
    k.tube(B.head, [P(a - 0.3, R, 0.006 * H), P(a - 0.16, R * 1.05, h * 0.55), P(a + 0.06, R * 1.12, h), P(a + 0.27, R * 1.1, h * 0.86), P(a + 0.2, R * 1.08, h * 0.62)].slice(0, luna && lod === 2 ? 3 : far ? 4 : 5), (t) => (far ? 0.011 : 0.0085) * (1 - 0.72 * t), 7, (t) => col(GOLD, 0.95 + 0.25 * t), FAB.metal, { smooth: near ? 14 : 6 });
    pearl(k, B.head, P(a + 0.12, R * 1.11, h * 0.7), 0.0085); parts.push({ from, end: m.verts, i });
    if (!far && !(i % 3)) k.stone(B.head, P(a + 0.17, R + 0.007 * H, 0.007 * H), [Math.sin(a + 0.17), 0, Math.cos(a + 0.17)], 0.0095, AQUA, GOLD); else pearl(k, B.head, P(a + 0.17, R + 0.007 * H, 0.007 * H), 0.006);
  }
  const pos = preview ? m.pos.slice(vert * 3) : [], tint = preview ? m.col.slice(vert * 3) : [];
  return { start, effect: muse ? 'muse' : 'classic', reveal(g: T.BufferGeometry, ms: number) {
    if (!preview) return;
    const p = g.attributes.position, c = g.attributes.color;
    for (const { from, end, i } of parts) {
      const f = step(0, 1, (ms - i * 45) / 620), up = 0.12 + 0.88 * f, glint = ms >= 1200 ? 0 : 0.34 * Math.max(0, 1 - Math.abs(ms - 480 - i * 60) / 160);
      for (let v = from; v < end; v++) { const q = (v - vert) * 3; p.setXYZ(v, pos[q], ms >= 1200 ? pos[q + 1] : yy + (pos[q + 1] - yy) * up, pos[q + 2]); c.setXYZ(v, tint[q] + glint, tint[q + 1] + glint, tint[q + 2] + glint); }
    }
    p.needsUpdate = c.needsUpdate = true;
  } };
}
