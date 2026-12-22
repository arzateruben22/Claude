// Chad's sunglasses (owner, 2026-12-21: "have a thicker sunglass frame and black like on some designer type of sunshades"): a
// thick, glossy black frame of our own design. A straight heavy brow line that rises a touch to the outside, square-ish rims
// rounded at the bottom, a solid arched bridge, thick temples that turn the head's corner in one flat facet and taper back to
// rest on the ears, and one tiny plain metal pin on each temple. No maker's outline, no mark. (Before: a thin gold wire frame.)
//
// Black on black has to be drawn by its edges: every rim and temple is cut with a bevel, and the bevels carry a lighter tone,
// brightest where they look up, as polished acetate does under any lamp, so the frame reads against the near-black lenses and
// his black brows by day, in a dim bar and in the Low look's flat colours. The gloss itself is the material's.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from './geo';

export interface Shades { lens: number; frame: number; glint: number; pin?: number }
/** the head: its size, its corners' radius, its bottom (m), the figure's scale; where the lens's middle is on its front (m
 *  from the middle and up from the bottom) and the lens's half-size; the top of the ear and the ear's middle (z) */
export interface ShadesFit { W: number; Hh: number; D: number; r: number; base: number; s: number; ex: number; ey: number; a: number; b: number; earTop: number; earZ: number }

/** the lens: width and height as shares of the head's width and height (each covers its decal eye with a margin: Chad's
 *  eyes are 0.28 of the head's width and 0.2 of its height; tests/chad-look.mjs checks the cover) */
export const SUN_LENS: [number, number] = [0.345, 0.24];
/** the frame's flat front, its lens's and its bevels' roughness (tests/chad-look.mjs tells the parts apart by them) */
export const FRAME_ROUGH = 0.16, LENS_ROUGH = 0.09;
/** how far the temples stand off the head's sides, and how thick they are (m): thin hair passes under them, and nothing of
 *  the glasses is more than 8 mm outside the head */
const TEMPLE_OFF = 0.0018, TEMPLE_T = 0.005;
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

type P2 = [number, number];
/** a square-ish outline (x > 0 is outward, y up), anticlockwise from its inner top corner: its sides, each corner's radius
 *  (inner top, inner bottom, outer bottom, outer top), the outer top corner drawn out and up; n points a corner */
function outline(x0: number, x1: number, y0: number, y1: number, rad: number[], n: number, wing: P2 = [0, 0]): P2[] {
  const c: [number, number, number, number, number][] = [[x0, y1, 90, rad[0], 1], [x0, y0, 180, rad[1], 1], [x1, y0, 270, rad[2], -1], [x1, y1, 0, rad[3], -1]];
  const out: P2[] = [];
  c.forEach(([x, y, a0, r, sx], q) => {
    const cx = x + sx * r, cy = y + (y === y1 ? -r : r);
    for (let k = 0; k < n; k++) { const t = ((a0 + (90 * k) / (n - 1)) * Math.PI) / 180, w = q === 3 ? 1 : 0; out.push([cx + Math.cos(t) * r + wing[0] * w, cy + Math.sin(t) * r + wing[1] * w]); }
  });
  return out;
}

export function sunglasses(M: MeshBuild, bone: number, f: ShadesFit, lod: 0 | 1, tones: Shades) {
  const s = f.s, zf = f.D / 2, near = lod === 0, n = near ? 5 : 3, { a, b } = f;
  const frame = new THREE.Color(tones.frame), glass = new THREE.Color(tones.lens), pin = new THREE.Color(tones.pin ?? 0xc9d0da), streak = new THREE.Color(tones.glint);
  /** the frame's bevels: polished black, lighter the more they look up */
  const lit = new THREE.Color(0x9ea3ad), polish = (up: number) => frame.clone().lerp(lit, 0.045 + 0.4 * Math.pow(clamp(0.5 + up * 0.5), 2.6));
  // the frame's depth, where the lens sits in it, its bevel; its width at the brow, the bottom, the outside, the bridge
  const T = 0.0126 * s, seat = 0.0066 * s, cut = 0.0034 * s, rT = 0.0178 * s, rB = 0.0132 * s, rO = 0.0158 * s, rI = 0.0122 * s;
  /** a point of the front: out from the middle, up from the lens's middle, forward; the front bows back toward the temples */
  const lean = 0.03, at = (sd: number, u: number, v: number, z: number): V3 => [sd * u, f.base + f.ey + v, zf + z - lean * u];

  // ---- the two rims, each a closed ring round its lens: its back, its side, the bevel, the flat front, the inner bevel, the
  // step down to the lens
  const Ri = [0.011, 0.0145, 0.0165, 0.011].map((v) => v * s), Ro = [0.008, 0.027, 0.029, 0.008].map((v) => v * s);
  const loop = (k: number) => outline(f.ex - a - rI * k, f.ex + a + rO * k, -b - rB * k, b + rT * k, Ri.map((v, i) => lerp(v, Ro[i], k)), n, [0.004 * s * k, 0.0045 * s * k]);
  const hole = loop(0), rimO = loop(1), face1 = loop(1 - cut / rO), face0 = loop((cut * 0.8) / rO), N = hole.length;
  // (a loop given twice: the bevel's light stops at its edge instead of running over the flat front)
  const black = () => frame, inner = (up: number) => polish(-up).lerp(frame, 0.5), back = -0.004 * s;
  const rings: [P2[], number, (up: number) => THREE.Color][] = near ? [
    [hole, back, black], [rimO, back, black], [rimO, T - cut, black], [rimO, T - cut, polish], [face1, T, polish], [face1, T, black],
    [face0, T, black], [face0, T, inner], [hole, T - cut, inner], [hole, T - cut, black], [hole, seat, black],
  ] : [[rimO, back, black], [rimO, T - cut, black], [rimO, T - cut, polish], [face1, T, polish], [face1, T, black], [face0, T, black], [hole, seat, black]];
  for (const sd of [1, -1] as const) {
    const up = (i: number) => { const p = rimO[i % N], x = p[0] - f.ex, y = p[1]; return (y * 1.25) / Math.hypot(x, y * 1.25); };
    M.sheet(bone, rings.map(([l, z, c]) => Array.from({ length: N + 1 }, (_, i): SheetPoint => ({ p: at(sd, l[i % N][0], l[i % N][1], z), c: c(up(i)), rough: FRAME_ROUGH }))), { creases: rings.map((_, i) => i), flip: sd === -1 });

    // the lens: near-black, a shade lighter toward the bottom, as a graded lens is; a little domed
    const lensAt = (i: number, k: number): SheetPoint => { const x = f.ex + (hole[i % N][0] - f.ex) * k, y = hole[i % N][1] * k; return { p: at(sd, x, y, seat + 0.0016 * s * (1 - k * k)), c: glass.clone().multiplyScalar(lerp(2.1, 0.75, clamp((y + b) / (2 * b)))), rough: LENS_ROUGH }; };
    M.sheet(bone, (near ? [1, 0.6, 0] : [1, 0]).map((k) => Array.from({ length: N + 1 }, (_, i) => lensAt(i, k))), { flip: sd === -1 });
    // the light across it: one streak, and at close range a finer one beside it
    const q = 0.5, dir: P2 = [Math.cos(q), Math.sin(q)], nor: P2 = [-dir[1], dir[0]], mid: P2 = [sd * f.ex - a * 0.2, b * 0.2];
    for (const [off, len, wd] of near ? [[0, a * 0.5, 0.0044 * s], [-0.0105 * s, a * 0.36, 0.0015 * s]] : [[0, a * 0.5, 0.0044 * s]]) {
      const corner = (u: number, v: number): V3 => { const x = mid[0] + dir[0] * u * len + nor[0] * (off + v * wd), y = mid[1] + dir[1] * u * len + nor[1] * (off + v * wd); return at(sd, sd * x, y, seat + 0.0024 * s); };
      M.facet(bone, [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [0, f.base + f.ey, 0], streak, 0.1);
    }

    // ---- the temple: out of the frame's end, one flat facet round the head's corner, straight back to the ear
    const xe = f.ex + a + rO, X = f.W / 2 + TEMPLE_OFF + TEMPLE_T / 2, z0 = zf + T * 0.42 - lean * xe, zc = f.D / 2 - f.r * 0.62, zE = f.earZ - 0.012 * s;
    const y0 = f.ey + b * 0.62, hE = 0.0072 * s, y1 = f.earTop + hE, yAt = (z: number) => lerp(y1, y0, clamp((z - zE) / (z0 - zE)));
    // (each station: out, forward, the way out there, half its height)
    const st = [[xe - 0.002 * s, z0, 0.62, 0.785, 0.0162 * s], [X, zc, 0.93, 0.37, 0.0162 * s], [X, zc - 0.012 * s, 1, 0, 0.016 * s], [X, lerp(zc, zE, 0.6), 1, 0, 0.0118 * s], [X, zE, 1, 0, hE]];
    // (the section over the outside, its inner top edge to its inner bottom one: out, up, how much it looks up)
    const sec = near ? [[-1, 1, 1], [0.2, 1, 1], [1, 0.74, 0.55], [1, -0.74, -1], [0.2, -1, -1], [-1, -1, -1]] : [[-1, 1, 1], [1, 0.9, 0.8], [1, -0.9, -1], [-1, -1, -1]];
    M.sheet(bone, sec.map(([o, u, l]) => st.map(([x, z, nx, nz, h]): SheetPoint => ({ p: [sd * (x + (nx * o * TEMPLE_T) / 2), f.base + yAt(z) + u * h, z + (nz * o * TEMPLE_T) / 2], c: l > 0 ? polish(l) : frame, rough: FRAME_ROUGH }))), { creases: sec.map((_, i) => i), flip: sd === 1 });
    M.facet(bone, sec.map(([o, u]): V3 => [sd * (X + (o * TEMPLE_T) / 2), f.base + y1 + u * hE, zE]), [sd * X, f.base + y1, 0], frame, FRAME_ROUGH);
    // the pin: one small plain lozenge of white metal just behind the corner
    const pz = zc - 0.022 * s, py = f.base + yAt(pz), px = f.W / 2 + TEMPLE_OFF + TEMPLE_T, w = 0.0062 * s, v = 0.0021 * s, top: V3 = [sd * (px + 0.0008 * s), py, pz];
    const base: V3[] = [[sd * px, py - v, pz], [sd * px, py, pz + w], [sd * px, py + v, pz], [sd * px, py, pz - w]];
    for (let i = 0; i < 4; i++) M.facet(bone, [base[i], base[(i + 1) % 4], top], [0, py, pz], pin.clone().multiplyScalar(i === 1 || i === 2 ? 1.25 : 0.7), 0.2);
  }

  // ---- the bridge: solid between the rims from the brow line to a low arch, a hair behind their fronts
  const xb = f.ex - a - rI * 0.4, top = b + rT * 0.72, bs = near ? [-1, -0.6, 0, 0.6, 1] : [-1, 0, 1], bz = T * 0.88, back0 = -0.004 * s;
  const arch = (x: number) => lerp(b * 0.3, -b * 0.02, x * x);
  const row = (y: (x: number) => number, z: number, c: THREE.Color) => bs.map((x): SheetPoint => ({ p: at(1, x * xb, y(x), z + lean * x * xb), c, rough: FRAME_ROUGH }));
  M.sheet(bone, [row(() => top, back0, polish(0.2)), row(() => top, bz - cut, polish(0.7)), row(() => top - cut * 0.9, bz, polish(1)), row(() => top - cut * 0.9, bz, frame), row((x) => arch(x) + cut * 0.6, bz, frame), row(arch, bz - cut * 0.6, frame), row(arch, back0, frame)], { creases: [1, 2, 3, 4, 5], flip: true });
}

/** the same glasses from across the street, in fourteen triangles: two dark lenses with their lower corners cut, the bridge
 *  between them and a temple along each side */
export function farGlasses(M: MeshBuild, bone: number, f: ShadesFit, tones: Shades) {
  const s = f.s, dark = new THREE.Color(tones.lens).lerp(new THREE.Color(tones.frame), 0.5), z = f.D / 2 + 0.011 * s, x0 = f.ex - f.a - 0.009 * s, x1 = f.ex + f.a + 0.0165 * s, y0 = -f.b - 0.011 * s, y1 = f.b + 0.019 * s, c = 0.026 * s, by = f.base + f.ey;
  const inside: V3 = [0, by, 0], put = (p: V3[], rough: number) => M.facet(bone, p, inside, dark, rough);
  for (const sd of [1, -1]) {
    const at = (x: number, y: number): V3 => [sd * x, by + y, z - 0.03 * x];
    put([at(x0, y1), at(x0, y0 + c), at(x0 + c, y0), at(x1 - c, y0), at(x1, y0 + c), at(x1, y1)], 0.14);
    const xo = f.W / 2 + TEMPLE_OFF + TEMPLE_T, zE = f.earZ - 0.012 * s, h = 0.016 * s, yF = by + f.b * 0.62, yE = f.base + f.earTop + 0.0062 * s;
    put([[sd * xo, yF - h, f.D / 2], [sd * xo, yF + h, f.D / 2], [sd * xo, yE + 0.0062 * s, zE], [sd * xo, yE - 0.0062 * s, zE]], 0.2);
  }
  put([[-x0, by + f.b * 0.25, z], [x0, by + f.b * 0.25, z], [x0, by + y1 - 0.004 * s, z], [-x0, by + y1 - 0.004 * s, z]], 0.16);
}
