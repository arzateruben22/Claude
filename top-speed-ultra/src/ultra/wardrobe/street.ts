// Coastline (common), Nightwave (rare) and Prism Street (epic).
import { B } from '../../onfoot/people/body';
import type { V3 } from '../../onfoot/blocky/geo';
import { FAB } from './cloth';
import { col, Kit, mixN, step, type P2, type Side } from './parts';
import { shoe } from './crown';

/** a wave along x (shares of H): where its line is */
const swell = (x: number, y: number, a: number, k = 23) => y + a * Math.sin(x * k);
/** a band that follows a wave across the front or back between two x's */
function wave(k: Kit, x0: number, x1: number, y: number, a: number, h: number, lift: number, c: number, fab: number, back = false, bone: number = B.chest, full = false) {
  const n = k.near ? 22 : k.far ? 5 : 11, H = k.H, z = (k.fz + lift * H) * (back ? -1 : 1), C = col(c);
  k.as(fab, () => { for (let i = 0; i < n; i++) { const p = mixN(x0, x1, i / n), q = mixN(x0, x1, (i + 1) / n), t = (x: number) => full ? h / 2 : h * Math.min(1, 0.25 + 3 * Math.min(x - x0, x1 - x) / (x1 - x0)) / 2;
    k.m.facet(bone, [[p * H, (swell(p, y, a) - t(p)) * H, z], [q * H, (swell(q, y, a) - t(q)) * H, z], [q * H, (swell(q, y, a) + t(q)) * H, z], [p * H, (swell(p, y, a) + t(p)) * H, z]], [0, y * H, 0], C, 0.6); } });
}
/** a ribbed neck laid round the throat; open: from one front edge round behind to the other */
function neck(k: Kit, c: number, r: number, low: number, open = 0, fab: number = FAB.rib) {
  const { H, fz } = k, P = (x: number, y: number, z: number): V3 => [x * H, y * H, z];
  const half = (s: Side): V3[] => [P(s * (open || 0.0001), low, fz + 0.002 * H), P(s * Math.max(0.045, open + 0.012), low + 0.007, fz + 0.002 * H), P(s * 0.082, low + 0.021, fz - 0.001 * H), P(s * 0.106, 0.783, fz * 0.55), P(s * 0.108, 0.785, -fz * 0.5), P(s * 0.075, 0.777, -fz - 0.001 * H)];
  k.tube(B.chest, open ? [...half(1), P(0, 0.768, -fz - 0.002 * H), ...half(-1).reverse()] : [...half(1).slice(1), P(0, 0.768, -fz - 0.002 * H), ...half(-1).slice(1).reverse(), P(0, low, fz + 0.002 * H)], r, 8, c, fab, { closed: !open, smooth: k.near ? 44 : 18 });
}

export function teeTop(k: Kit) {
  // a heavy cotton tee: a ribbed neck, set-in sleeves with a turned hem, a stitched body hem, one clean print
  const { near, far } = k, C = 0xf7ebd8, INK = 0x586f8b, PALE = 0x9fb2c0, SEAM = 0xc9b79c;
  neck(k, 0xeaddc6, 0.0095, 0.754);
  k.belt(0.374, 0.017, 0.0028, C, FAB.cotton, { r: 0.004 });
  k.sides((sd) => {
    k.cuff(sd, 0.074, 0.09, 0.0062, C, FAB.cotton, { r: 0.004 });
    if (!far) { k.cuff(sd, 0.0715, 0.0735, 0.0036, SEAM, FAB.none, { r: 0.0005, seg: 0 }); k.strip(B.chest, [sd * (k.half(0.7) / k.H - 0.011), 0.65], [sd * (k.half(0.77) / k.H - 0.011), 0.764], 0.0016, 0.0006, SEAM, FAB.none); }
    k.stitch(B.hips, [0, 0.3855], [sd * (k.half(0.385) / k.H - 0.014), 0.3855], SEAM, 0.0018);
  });
  // the set's steel blue again: a line knitted into the neck and the sleeves' hems, a small woven tab at the body's hem
  if (!far) { neck(k, INK, 0.0034, 0.7445); k.sides((sd) => k.cuff(sd, 0.0795, 0.0845, 0.0072, INK, FAB.cotton, { r: 0.001, seg: 0 })); k.plate(B.hips, [[0.088, 0.387], [0.11, 0.387], [0.11, 0.407], [0.088, 0.407]], 0.001, 0.003, INK, FAB.cotton); }
  // the print: a low sun over two lines of swell, in the set's steel blue
  const R = 0.05, n = near ? 26 : far ? 6 : 14, sun: P2[] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; sun.push([Math.cos(a) * R, 0.655 + Math.sin(a) * R]); }
  const z = 0.0012, H = k.H;
  k.as(FAB.cotton, () => k.m.facet(B.chest, sun.map(([x, y]): V3 => [x * H, y * H, k.fz + z * H]), [0, 0.65 * H, 0], col(PALE), 0.9));
  if (!far) for (const y of [0.669, 0.681]) k.strip(B.chest, [-0.052, y], [0.052, y], 0.0034, 0.0016, C, FAB.cotton);
  wave(k, -0.092, 0.092, 0.65, 0.0085, 0.017, 0.002, INK, FAB.cotton, false);
  wave(k, -0.074, 0.074, 0.626, 0.0085, 0.0105, 0.002, INK, FAB.cotton, false);
  if (!far) wave(k, -0.045, 0.045, 0.608, 0.007, 0.005, 0.002, INK, FAB.cotton, false);
}

export function bomberTop(k: Kit) {
  // an open satin bomber over a white tee: ribbed neck, cuffs and hem with a cobalt line, a real zip, welt pockets, a sleeve
  // pocket, and the cobalt wave round the body
  const { near, far, H } = k, NAVY = 0x14285c, EDGE = 0x3558b4, RIB = 0x0f1b3d, COB = 0x1f5bff, ZIP = 0xbdc9d8, W = 0x8fb4ff, G = 0.052, waist = k.half(0.5) / H, sh = k.half(0.77) / H;
  neck(k, 0xe9ebf2, 0.0085, 0.752);
  k.plate(B.chest, [[-G - 0.01, 0.492], [G + 0.01, 0.492], [G + 0.026, 0.775], [-G - 0.026, 0.775]], 0, 0.003, 0xf5f6fa, FAB.cotton); k.plate(B.hips, [[-G - 0.01, 0.372], [G + 0.01, 0.372], [G + 0.01, 0.508], [-G - 0.01, 0.508]], 0, 0.003, 0xf5f6fa, FAB.cotton);
  k.sides((sd) => {
    const m = (p: P2[]): P2[] => p.map(([x, y]) => [sd * x, y]);
    k.plate(B.chest, m([[G, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.766], [G + 0.02, 0.766], [G + 0.003, 0.735]]), 0, 0.0115, NAVY, FAB.nylon, { edge: EDGE });
    k.plate(B.hips, m([[G, 0.392], [k.half(0.4) / H - 0.012, 0.392], [k.half(0.4) / H - 0.012, 0.506], [G, 0.506]]), 0, 0.0115, NAVY, FAB.nylon, { edge: EDGE });
    k.zip(B.chest, sd === 1 ? [G + 0.002, 0.735] : [-G - 0.002, 0.735], [sd * (G + 0.002), 0.496], ZIP, RIB, 0.0119, sd === 1); k.zip(B.hips, [sd * (G + 0.002), 0.504], [sd * (G + 0.002), 0.392], ZIP, RIB, 0.0119);
    // the wave, front and back, and on round the sleeve
    wave(k, ...(sd === 1 ? [G + 0.011, sh - 0.017] : [-sh + 0.017, -G - 0.011]) as [number, number], 0.655, 0.014, 0.04, 0.0119, COB, FAB.satin, false, B.chest, true); if (!far) wave(k, ...(sd === 1 ? [G + 0.011, sh - 0.017] : [-sh + 0.017, -G - 0.011]) as [number, number], 0.688, 0.014, 0.0055, 0.0121, W, FAB.thread, false, B.chest, true);
    k.cuff(sd, 0.074, 0.104, 0.0065, COB, FAB.satin, { r: 0.01 }); if (!far) k.cuff(sd, 0.0665, 0.071, 0.0065, W, FAB.thread, { r: 0.002 });
    // slanted welt pockets, stitched
    k.plate(B.hips, m([[0.088, 0.418], [0.101, 0.416], [0.121, 0.482], [0.108, 0.485]]), 0.0115, 0.0035, RIB, FAB.rib, { edge: EDGE });
    k.stitch(B.hips, [sd * 0.082, 0.415], [sd * 0.103, 0.486], W, 0.0121); k.stitch(B.chest, [sd * (G + 0.0115), 0.73], [sd * (G + 0.0115), 0.5], W, 0.0121); k.stitch(B.hips, [sd * (G + 0.0115), 0.5], [sd * (G + 0.0115), 0.402], W, 0.0121);
    // the shoulder seam's piping and the ribbed cuff's line
    k.cuff(sd, -0.035, -0.027, 0.0125, RIB, FAB.nylon, { r: 0.006, edge: EDGE });
    k.cuff(sd, 0.253, 0.281, 0.006, RIB, FAB.rib, { r: 0.006 }); if (!far) k.cuff(sd, 0.262, 0.2675, 0.0072, COB, FAB.rib, { r: 0.002 });
  });
  // the ribbed hem, open in front; the stand collar
  k.sides((sd) => k.box(B.hips, [sd * (G * H + (k.half(0.38) + 0.008 * H - G * H) / 2), 0.379 * H, 0], [k.half(0.38) + 0.008 * H - G * H, 0.028 * H, k.y.td + 0.028 * H], RIB, FAB.rib, { r: 0.006 }));
  k.belt(0.379, 0.028, 0.004, RIB, FAB.rib, { r: 0.006, taperZ: [0.92, 0.92] }); k.plate(B.hips, [[-G, 0.37], [G, 0.37], [G, 0.4], [-G, 0.4]], 0, 0.005, 0xf5f6fa, FAB.cotton);
  neck(k, RIB, 0.0165, 0.742, G + 0.012); if (!far) neck(k, COB, 0.0052, 0.727, G + 0.016);
  // the sleeve pocket and the back's wave with a stitched yoke
  if (!far) { k.cuff(1, 0.112, 0.143, 0, NAVY, FAB.nylon, { dx: (k.y.arm / 2) / H + 0.011, w: 0.05, d: 0.62, r: 0.004, edge: EDGE }); const a = k.onArm(1, 0.115, 0, false, 0.016); k.box(B.armL, a.p, [0.006 * H, 0.005 * H, 0.055 * H], ZIP, FAB.metal, { seg: 0 }); }
  const x1 = k.half(0.66) / H - 0.013; wave(k, -x1, x1, 0.62, 0.014, 0.046, 0.0008, COB, FAB.satin, true, B.chest, true); if (!far) { wave(k, -x1, x1, 0.657, 0.014, 0.006, 0.001, W, FAB.thread, true); wave(k, -x1 * 0.8, x1 * 0.8, 0.578, 0.014, 0.006, 0.001, W, FAB.thread, true); k.stitch(B.chest, [-x1, 0.73], [x1, 0.73], W, 0.0008, true); }
  if (near) k.plate(B.chest, [[0.07, 0.728], [0.098, 0.728], [0.098, 0.7385], [0.07, 0.7385]], 0.0115, 0.0022, ZIP, FAB.metal);
}

export function motoTop(k: Kit) {
  // a cropped biker jacket: a wide turned lapel, an off-centre zip, quilted shoulders, a harness with a steel ring, panels of
  // colour-shifting film, a belt left hanging, a bag across the back
  const { near, far, H, fz, y } = k, INK = 0x241d38, EDGE = 0x6d56a6, FILM = 0xa35cff, STEEL = 0xcfc6e6, VIO = 0x922bed, waist = k.half(0.5) / H, sh = k.half(0.77) / H;
  const F = (x: number, yy: number, l: number): V3 => [x * H, yy * H, fz + l * H];
  neck(k, 0x2b2739, 0.0125, 0.756);
  // the fronts: her or his left lies over the right, the zip runs up at a slant
  k.plate(B.chest, [[-waist + 0.012, 0.492], [0.03, 0.492], [0.052, 0.66], [0.02, 0.77], [-sh + 0.014, 0.77]], 0, 0.008, INK, FAB.leather, { edge: EDGE });
  k.plate(B.chest, [[-0.05, 0.492], [waist - 0.012, 0.492], [sh - 0.014, 0.77], [0.05, 0.77], [-0.012, 0.65]], 0.006, 0.0085, INK, FAB.leather, { edge: EDGE });
  k.zip(B.chest, [-0.0145, 0.648], [-0.0475, 0.497], STEEL, 0x0f0d18, 0.0149, true);
  // the lapels in colour-shifting film, wide and pointed
  k.plate(B.chest, [[-0.008, 0.652], [0.052, 0.77], [0.112, 0.755], [0.121, 0.722], [0.094, 0.725], [0.04, 0.655]], 0.0145, 0.006, FILM, FAB.prism, { edge: 0xe0b8ff });
  k.plate(B.chest, [[-0.022, 0.652], [-0.052, 0.77], [-0.112, 0.755], [-0.121, 0.722], [-0.094, 0.725], [-0.052, 0.66]], 0.0135, 0.006, FILM, FAB.prism, { edge: 0xe0b8ff });
  if (!far) { k.button(B.chest, 0.108, 0.733, 0.0205, 0.0052, STEEL); k.button(B.chest, -0.108, 0.733, 0.0195, 0.0052, STEEL); k.zip(B.chest, [0.066, 0.63], [0.105, 0.645], STEEL, 0x0f0d18, 0.0146); }
  // the harness: two straps to a ring at the breastbone, on round the back
  k.sides((sd) => {
    k.plate(B.chest, [[sd * 0.012, 0.604], [sd * 0.012, 0.588], [sd * (waist - 0.004), 0.556], [sd * (waist - 0.004), 0.572]], 0.0145, 0.0042, 0x15121f, FAB.leather, { edge: VIO });
    if (!far) { const x = sd * 0.078, yy = 0.574; k.plate(B.chest, [[x - 0.011, yy - 0.013], [x + 0.011, yy - 0.013], [x + 0.011, yy + 0.013], [x - 0.011, yy + 0.013]], 0.0165, 0.004, STEEL, FAB.metal); k.plate(B.chest, [[x - 0.0055, yy - 0.0075], [x + 0.0055, yy - 0.0075], [x + 0.0055, yy + 0.0075], [x - 0.0055, yy + 0.0075]], 0.0178, 0.0035, 0x15121f, FAB.leather); }
    // the shoulders: quilted caps, a film band and a buckled strap on the sleeve, a zipped cuff
    k.cuff(sd, -0.043, 0.03, 0.013, INK, FAB.quilt, { r: 0.02, edge: EDGE });
    k.cuff(sd, 0.034, 0.048, 0.0085, FILM, FAB.prism, { r: 0.004 });
    k.cuff(sd, 0.106, 0.121, 0.0075, 0x15121f, FAB.leather, { r: 0.004, edge: VIO }); if (!far) k.cuff(sd, 0.103, 0.124, 0, STEEL, FAB.metal, { w: 0.2, d: 0.07, dz: y.armD / H / 2 + 0.0085, r: 0.003 });
    k.cuff(sd, 0.16, 0.205, 0.0065, INK, FAB.quilt, { r: 0.01, edge: EDGE });
    k.cuff(sd, 0.252, 0.281 /* (past the sleeve's own end, 0.28) */, 0.008, FILM, FAB.prism, { r: 0.006 });
    if (!far) for (const f of near ? [0.256, 0.262, 0.268, 0.274] : [0.265]) { const a = k.onArm(sd, f, 0, true, 0.0085); k.box(k.bones(sd).fore, a.p, [0.012 * H, 0.0028 * H, 0.004 * H], STEEL, FAB.metal, { seg: 0 }); }
  });
  if (!far) k.as(FAB.metal, () => k.m.geo(B.chest, ringGeo(0.0175 * H, 0.0042 * H, near), at(F(0, 0.595, 0.0195)), STEEL, 0.2));
  // the hem: a wide belt, its end left hanging with a chain beside it
  k.belt(0.489, 0.026, 0.0105, 0x15121f, FAB.leather, { bone: B.hips, edge: VIO });
  k.belt(0.442, 0.07, 0.003, INK, FAB.quilt, { bone: B.hips, edge: EDGE });
  k.plate(B.hips, [[-0.03, 0.473], [0.012, 0.473], [0.012, 0.505], [-0.03, 0.505]], 0.0125, 0.0055, STEEL, FAB.metal); if (!far) k.plate(B.hips, [[-0.021, 0.48], [0.003, 0.48], [0.003, 0.498], [-0.021, 0.498]], 0.0145, 0.005, 0x15121f, FAB.leather);
  k.as(FAB.prism, () => k.m.box(B.hips, F(0.035, 0.432, 0.018), [0.022 * H, 0.1 * H, 0.006 * H], FILM, { seg: far ? 0 : 1, r: 0.004 }), (_x, yy) => step(0.48 * H, 0.38 * H, yy) * 0.45);
  if (!far) { k.chain(B.hips, F(0.062, 0.482, 0.018), [0.142 * H, 0.478 * H, fz * 0.3], 0.05, 0.0042, STEEL, 0.5); k.chain(B.hips, F(0.066, 0.48, 0.018), [0.142 * H, 0.474 * H, fz * 0.2], 0.075, 0.0034, VIO, 0.65); }
  // the back: a cut gem seen from the side, each facet its own film (our own figure)
  const gem: [P2[], number][] = [[[[-0.052, 0.742], [-0.026, 0.742], [-0.036, 0.702], [-0.082, 0.702]], 0x7d7bff], [[[-0.023, 0.742], [0.023, 0.742], [0.033, 0.702], [-0.033, 0.702]], FILM], [[[0.052, 0.742], [0.026, 0.742], [0.036, 0.702], [0.082, 0.702]], 0xff5cc8],
    [[[-0.08, 0.698], [-0.036, 0.698], [-0.005, 0.605]], 0xff5cc8], [[[-0.032, 0.698], [0.032, 0.698], [0, 0.6]], 0x7d7bff], [[[0.08, 0.698], [0.036, 0.698], [0.005, 0.605]], FILM]];
  gem.forEach(([p, c], i) => k.plate(B.chest, p, 0.001, 0.0045 + (i % 2) * 0.0006, c, FAB.prism, { back: true, edge: 0xffffff }));
  k.strip(B.chest, [-waist + 0.006, 0.565], [waist - 0.006, 0.565], 0.016, 0.002, 0x15121f, FAB.leather, true);
  k.box(B.hips, [-0.045 * H, 0.462 * H, -fz - 0.027 * H], [0.105 * H, 0.072 * H, 0.036 * H], VIO, FAB.quilt, { r: 0.014, edge: 0xd59bff }); k.box(B.hips, [-0.045 * H, 0.489 * H, -fz - 0.029 * H], [0.108 * H, 0.014 * H, 0.04 * H], INK, FAB.leather, { r: 0.004, edge: EDGE }); if (!far) k.box(B.hips, [-0.045 * H, 0.481 * H, -fz - 0.05 * H], [0.018 * H, 0.018 * H, 0.006 * H], STEEL, FAB.metal, { seg: 0 });
}

export function cargoBottom(k: Kit) {
  // tech cargos: bellows pockets with film flaps, a strap that swings between them, moulded knees, cinched ankles
  const { H, y, far, near } = k, INK = 0x221e31, EDGE = 0x57498a, FILM = 0xa35cff, STEEL = 0xcfc6e6, kn = y.kneeY / H, hp = y.hipY / H, an = y.ankleY / H;
  k.sides((sd) => {
    const b = k.bones(sd), x = y.leg / H / 2;
    k.leg(sd, kn + 0.018, hp - 0.016, 0, INK, FAB.tech, { w: 0.12, d: 0.78, dx: x + 0.007, r: 0.01, edge: EDGE });
    k.leg(sd, hp - 0.036, hp - 0.012, 0, FILM, FAB.prism, { w: 0.14, d: 0.84, dx: x + 0.0095, r: 0.005 });
    if (!far) k.leg(sd, hp - 0.045, hp - 0.022, 0, STEEL, FAB.metal, { w: 0.05, d: 0.16, dx: x + 0.017, r: 0.003 });
    k.leg(sd, kn + 0.026, kn + 0.074, 0, INK, FAB.tech, { w: 0.62, d: 0.1, dz: y.legD / H / 2 + 0.002, r: 0.006, edge: EDGE });
    k.leg(sd, kn + 0.058, kn + 0.074, 0, FILM, FAB.prism, { w: 0.66, d: 0.12, dz: y.legD / H / 2 + 0.0035, r: 0.004 });
    // the knee: three ribs of a moulded pad
    for (let i = 0; i < (far ? 1 : 3); i++) k.leg(sd, kn - 0.024 - i * 0.017, kn - 0.01 - i * 0.017, 0, 0x332b4c, FAB.leather, { w: 0.74 - i * 0.07, d: 0.09, dz: y.legD / H / 2 + 0.002, r: 0.005, edge: EDGE, bone: b.shin });
    k.leg(sd, an + 0.028, an + 0.044, 0.005, 0x15121f, FAB.leather, { edge: FILM, r: 0.004, bone: b.shin }); if (!far) k.leg(sd, an + 0.026, an + 0.046, 0, STEEL, FAB.metal, { w: 0.2, d: 0.06, dz: y.legD / H / 2 + 0.006, dx: 0.01, r: 0.003, bone: b.shin });
    if (near) k.leg(sd, an + 0.075, kn - 0.07, 0, FILM, FAB.prism, { w: 0.04, d: 0.05, dx: 0, dz: y.legD / H / 2, seg: 0, bone: b.shin });
  });
  k.as(FAB.leather, () => k.m.box(B.hips, [0.04 * H, 0.345 * H, -y.legD / 2 - 0.012 * H], [0.014 * H, 0.09 * H, 0.005 * H], 0x15121f, { seg: 0 }), (_x, yy) => step(0.385 * H, 0.31 * H, yy) * 0.8);
}

export function highTops(k: Kit) {
  // tall trainers: a padded collar, two straps, a film heel and toe guard, a cut sole with a light line
  const { H, y, far } = k, s = shoe(k), INK = 0x251d38, EDGE = 0x6d56a6, FILM = 0xa35cff, STEEL = 0xcfc6e6, an = y.ankleY / H;
  k.sides((sd) => {
    const b = k.bones(sd), x = sd * y.legX;
    k.leg(sd, an - 0.012, an + 0.022, 0.0075, INK, FAB.leather, { r: 0.012, edge: EDGE, bone: b.shin }); k.leg(sd, an + 0.016, an + 0.027, 0.0095, FILM, FAB.prism, { r: 0.006, bone: b.shin });
    k.box(b.foot, [x, y.soleH * 0.62, s.zc + 0.004], [s.w + 0.02, y.soleH * 0.3, y.footLen + 0.016], 0xe6c4ff, FAB.glow, { seg: 0 });
    k.box(b.foot, [x, y.soleH + 0.012 * H, s.toe - 0.014 * H], [s.w + 0.014, 0.024 * H, 0.032 * H], FILM, FAB.prism, { r: 0.01 });
    k.box(b.foot, [x, y.soleH + 0.022 * H, s.heel + 0.012 * H], [s.w + 0.014, 0.036 * H, 0.028 * H], FILM, FAB.prism, { r: 0.008 });
    if (!far) for (const [yy, z] of [[0.031, 0.02], [0.044, -0.006]]) { k.box(b.foot, [x, y.soleH + yy * H, s.zc + z * H], [s.w + 0.016, 0.013 * H, 0.022 * H], 0x15121f, FAB.leather, { r: 0.005, edge: 0x922bed }); k.box(b.foot, [x + sd * (s.w / 2 + 0.008), y.soleH + yy * H, s.zc + z * H], [0.006, 0.017 * H, 0.013 * H], STEEL, FAB.metal, { seg: 0 }); }
  });
}

import * as T from 'three';
const ringGeo = (R: number, r: number, near: boolean) => new T.TorusGeometry(R, r, near ? 8 : 5, near ? 22 : 12);
const at = (p: V3) => new T.Matrix4().makeTranslation(...p);
