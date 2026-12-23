// Orange Grove (common) and Pier Club (rare), Classic and Muse.
import { B } from '../../onfoot/people/body';
import { FAB } from './cloth';
import { Kit, mixN, type P2 } from './parts';
import { both, disc, front, leaf2, ring } from './shared';

const GREEN = 0x17523f, GREEN_E = 0x3f8f73, CREAM = 0xf2e6cd, MUSTARD = 0xe5a92f, BRASS = 0xdcae5c;

/** a ringer tee with one print: an orange, or a spray of its blossom and a tied hem (Muse) */
export function groveTop(k: Kit, muse: boolean, skirted: boolean) {
  const C = muse ? 0x8fc3e4 : 0xf4efe0, O = 0xee7f1d, L = 0x4e8a3a, T1 = muse ? 0xfff4e2 : O;
  const { far } = k;
  ring(k, 0.0105, T1, FAB.rib);
  // (over a skirt the hem is tucked in: no hem, tab or knot)
  if (!skirted) k.belt(0.374, 0.017, 0.006, C, FAB.cotton, { r: 0.004 });
  both(k, (sd) => { k.cuff(sd, 0.068, 0.09, 0.0066, T1, FAB.rib, { r: 0.004 }); if (!skirted) k.stitch(B.hips, [0, 0.3855], [sd * (k.half(0.385) / k.H - 0.014), 0.3855], muse ? 0x5f95ba : 0xc9b79c, 0.0018); });
  // a small woven tab at the hem
  if (!skirted) k.plate(B.hips, [[-0.112, 0.39], [-0.092, 0.39], [-0.092, 0.412], [-0.112, 0.412]], 0.001, 0.003, muse ? O : L, FAB.cotton);
  if (!muse) {
    const x = 0, y = 0.655, R = 0.047;
    k.plate(B.chest, disc(x, y, R, far ? 8 : 32), 0.001, 0.0014, O, FAB.cotton); if (!far) k.plate(B.chest, disc(x, y, R * 0.88, 32), 0.0014, 0.0016, 0xffe3b3, FAB.cotton);
    if (!far) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.2, p = (r: number, d: number): P2 => [x + Math.cos(a + d) * R * r, y + Math.sin(a + d) * R * r]; k.plate(B.chest, [p(0.14, 0), p(0.74, -0.31), p(0.8, 0), p(0.74, 0.31)], 0.0018, 0.002, 0xf79a35, FAB.cotton); }
    k.plate(B.chest, leaf2(0.006, 0.7, 0.45, 0.05, 0.0125), 0.002, 0.0016, L, FAB.cotton); k.strip(B.chest, [0.01, 0.702], [0.047, 0.72], 0.002, 0.004, 0xbfe09a, FAB.cotton);
    // the back: one small orange under the neck
    if (!far) k.plate(B.chest, disc(0, 0.725, 0.012, 20), 0.001, 0.0014, O, FAB.cotton, { back: true }); if (!far) k.plate(B.chest, leaf2(0.002, 0.737, 0.5, 0.017, 0.0045), 0.001, 0.0016, L, FAB.cotton, { back: true });
  } else {
    // a spray of orange blossom, and the hem tied in a knot at the hip
    const bloom = (x: number, y: number, r: number, back = false) => { for (let i = 0; i < 5; i++) k.plate(B.chest, leaf2(x, y, (i / 5) * 6.2832 + 0.3, r, r * 0.4), 0.0016 + i * 0.0002, 0.0016, 0xfffaf0, FAB.cotton, { back }); if (!far) k.plate(B.chest, disc(x, y, r * 0.24, 14), 0.003, 0.002, O, FAB.cotton, { back }); };
    for (const [x, y, a] of [[-0.02, 0.67, 2.7], [0.03, 0.63, -0.5], [0.0, 0.69, 1.2], [-0.03, 0.63, 3.9]]) k.plate(B.chest, leaf2(x, y, a, 0.042, 0.011), 0.0008, 0.0014, L, FAB.cotton);
    bloom(0.008, 0.66, 0.036); bloom(-0.043, 0.645, 0.024); bloom(0.048, 0.683, 0.02); if (!far) bloom(0, 0.725, 0.014, true);
    if (far || skirted) return;
    const f = front(k), x = 0.075; k.tube(B.hips, [f(x - 0.075, 0.39, 0.004), f(x - 0.03, 0.4, 0.01), f(x, 0.392, 0.014)], (t) => 0.004 + 0.008 * t, 8, C, FAB.cotton); k.tube(B.hips, [f(x + 0.05, 0.4, 0.002), f(x + 0.02, 0.4, 0.01), f(x, 0.392, 0.014)], (t) => 0.004 + 0.008 * t, 8, C, FAB.cotton);
    k.box(B.hips, f(x, 0.392, 0.016), [0.026 * k.H, 0.03 * k.H, 0.022 * k.H], C, FAB.cotton, { r: 0.012 }); for (const s of [-1, 1]) k.tube(B.hips, [f(x, 0.385, 0.017), f(x + s * 0.016, 0.362, 0.022), f(x + s * 0.022, 0.335, 0.018)], (t) => 0.006 + 0.007 * t, 8, C, FAB.cotton, { flat: 0.5 });
  }
}

/** a corduroy club jacket over a hoodie, or a wool one over a high knit (Muse); the badge is our own pier */
export function pierTop(k: Kit, muse: boolean, skirted: boolean) {
  const { H, fz, near, far } = k, f = front(k), waist = k.half(0.5) / H, sh = k.half(0.77) / H, BODY = muse ? CREAM : GREEN, BE = muse ? 0xffffff : GREEN_E, RIB = muse ? 0x1d3f63 : 0x103d2f, LINE = muse ? 0xf0c04e : MUSTARD, IN = muse ? 0xf0c04e : 0xc9ccd0, hem = muse ? 0.43 : 0.379;
  // the hoodie (Classic) or the high knit (Muse) underneath
  k.plate(B.chest, [[-0.07, 0.492], [0.07, 0.492], [0.085, 0.775], [-0.085, 0.775]], 0, 0.003, IN, muse ? FAB.rib : FAB.cotton);
  if (muse) { for (const [r, l] of [[0.0135, 0.757], [0.0125, 0.775]]) ring(k, r, IN, FAB.rib, l); if (!skirted) { k.belt(0.386, 0.03, 0.003, IN, FAB.rib); k.belt(0.415, 0.05, 0.001, IN, FAB.rib); } }
  else {
    // a hood lying on the back, its edge round the neck, two cords
    k.tube(B.chest, [f(0.028, 0.735, 0.012), f(0.07, 0.762, 0.012), [0.118 * H, 0.79 * H, 0], [0.09 * H, 0.782 * H, -fz - 0.018 * H], [0, 0.765 * H, -fz - 0.03 * H], [-0.09 * H, 0.782 * H, -fz - 0.018 * H], [-0.118 * H, 0.79 * H, 0], f(-0.07, 0.762, 0.012), f(-0.028, 0.735, 0.012)], 0.0185, 9, IN, FAB.cotton, { smooth: near ? 40 : 14 });
    k.box(B.chest, [0, 0.722 * H, -fz - 0.022 * H], [0.175 * H, 0.115 * H, 0.05 * H], IN, FAB.cotton, { r: 0.03 }); k.box(B.chest, [0, 0.674 * H, -fz - 0.02 * H], [0.09 * H, 0.05 * H, 0.04 * H], IN, FAB.cotton, { r: 0.025 });
    if (!far) for (const s of [-1, 1]) { k.tube(B.chest, [f(s * 0.026, 0.735, 0.02), f(s * 0.028, 0.69, 0.017), f(s * 0.024, 0.645 + s * 0.008, 0.016)], 0.0035, 6, 0xf6f6f2, FAB.cotton); k.box(B.chest, f(s * 0.024, 0.64 + s * 0.008, 0.016), [0.008 * H, 0.014 * H, 0.008 * H], LINE, FAB.metal); }
  }
  both(k, (sd, m) => {
    const inner = muse ? 0.052 : 0.004;
    k.plate(B.chest, m(muse ? [[inner, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.766], [0.07, 0.766], [inner + 0.006, 0.71]] : [[inner, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.766], [0.075, 0.766], [inner, 0.61]]), sd === 1 ? 0.002 : 0, 0.011, BODY, muse ? FAB.wool : FAB.rib, { edge: BE });
    if (!skirted) k.plate(B.hips, m([[inner, hem + 0.012], [k.half(0.4) / H - 0.012, hem + 0.012], [k.half(0.4) / H - 0.012, 0.506], [inner, 0.506]]), sd === 1 ? 0.002 : 0, 0.011, BODY, muse ? FAB.wool : FAB.rib, { edge: BE });
    // knitted neck, cuffs and hem with two stripes
    k.cuff(sd, 0.248, 0.281, 0.007, RIB, FAB.rib, { r: 0.007 }); if (!far) for (const t of [0.256, 0.268]) k.cuff(sd, t, t + 0.0055, 0.0085, LINE, FAB.rib, { r: 0.002 });
    // welt pockets in leather
    if (!skirted) k.plate(B.hips, m([[0.076, hem + 0.03], [0.088, hem + 0.025], [0.112, hem + 0.088], [0.1, hem + 0.093]]), 0.012, 0.004, muse ? RIB : CREAM, FAB.leather, { edge: 0xffffff });
    if (muse) { k.cuff(sd, -0.043, 0.04, 0.012, RIB, FAB.wool, { r: 0.02, edge: 0x4f7ba8 }); k.cuff(sd, 0.036, 0.043, 0.0135, LINE, FAB.thread); } else { k.cuff(sd, -0.034, 0.146, 0.0065, CREAM, FAB.leather, { r: 0.016, edge: 0xffffff }); k.cuff(sd, 0.151, 0.25, 0.006, CREAM, FAB.leather, { r: 0.014, edge: 0xffffff }); k.cuff(sd, -0.038, -0.028, 0.0115, GREEN, FAB.rib, { edge: GREEN_E }); if (!far) for (const t of [0.1, 0.112]) k.cuff(sd, t, t + 0.006, 0.0085, t < 0.105 ? GREEN : LINE, FAB.thread, { r: 0.002 }); }
    // piping down the front
    k.path(B.chest, m(muse ? [[inner + 0.003, 0.495], [inner + 0.008, 0.71], [0.072, 0.763]] : [[inner + 0.004, 0.495], [inner + 0.004, 0.61], [0.077, 0.763]]), 0.005, 0.0135, LINE, FAB.thread);
  });
  if (!skirted) k.belt(hem, 0.03, 0.013, RIB, FAB.rib, { r: 0.006, bone: B.hips, side: 0.008 }); for (const d of far || skirted ? [] : [-0.007, 0.005]) k.belt(hem + d, 0.005, 0.0145, LINE, FAB.rib, { r: 0.002, bone: B.hips, side: 0.0095 });
  if (muse) { if (!skirted) k.plate(B.hips, [[-0.048, hem - 0.017], [0.048, hem - 0.017], [0.048, hem + 0.02], [-0.048, hem + 0.02]], 0.012, 0.004, IN, FAB.rib); ring(k, 0.016, RIB, FAB.rib, 0.738, 0.064); ring(k, 0.0055, LINE, FAB.rib, 0.724, 0.066); }
  else if (!far) for (const y of [0.6, 0.562, 0.524]) k.button(B.chest, 0.013, y, 0.013, 0.0078, BRASS); if (!muse && !far && !skirted) for (const y of [0.47, 0.43]) k.button(B.hips, 0.013, y, 0.013, 0.0078, BRASS);
  // the badge: a pier over two lines of water, in felt (ours); large on the back
  const badge = (x: number, y: number, s: number, l: number, back: boolean) => {
    const o = { back }, X = (a: number) => x + a * s, Y = (a: number) => y + a * s, q = (p: P2[], h: number, c: number) => k.plate(B.chest, p.map(([a, b]): P2 => [X(a), Y(b)]), l + h, 0.0022, c, FAB.wool, o);
    const cn = far ? 8 : near ? 32 : 16; q(disc(0, 0, 1.12, cn), 0, LINE); if (far) return; q(disc(0, 0, 1, cn), 0.0012, muse ? 0xffffff : 0x0d3528);
    const ink = muse ? RIB : CREAM;
    q([[-0.72, 0.2], [0.72, 0.2], [0.72, 0.34], [-0.72, 0.34]], 0.0024, ink); for (const a of [-0.55, -0.18, 0.18, 0.55]) q([[a - 0.06, -0.32], [a + 0.06, -0.32], [a + 0.06, 0.22], [a - 0.06, 0.22]], 0.0022, ink);
    q([[0.08, 0.34], [0.5, 0.34], [0.5, 0.56], [0.29, 0.74], [0.08, 0.56]], 0.0026, muse ? 0xe2603c : MUSTARD);
    if (near || back) for (const [b, w] of [[-0.42, 0.66], [-0.64, 0.44]]) for (let i = 0; i < 6; i++) { const a = mixN(-w, w, i / 6), c = mixN(-w, w, (i + 1) / 6), h = (n: number) => 0.05 * (n % 2 ? 1 : -1); q([[a, b + h(i) - 0.05], [c, b + h(i + 1) - 0.05], [c, b + h(i + 1) + 0.05], [a, b + h(i) + 0.05]], 0.003, LINE); }
  };
  badge(muse ? 0.094 : 0.087, muse ? 0.655 : 0.662, 0.024, 0.013, false); badge(0, muse ? 0.64 : 0.575, muse ? 0.064 : 0.055, 0.001, true);
}
