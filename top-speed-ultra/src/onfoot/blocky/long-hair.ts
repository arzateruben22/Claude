// Kate's hair (owner, 2026-12-21: "have straight blond hair"): long, straight and smooth, from a clean centre part. One sheet a
// side: every strand starts on the part, runs over the crown and round the head's corner, and falls straight. The strands by
// the face come down in front of the shoulder and lie on the chest; the ones behind the ear hang down the back past the
// shoulder blades; the few between end on the shoulder, where the two panels divide. Wide flat locks with shallow crisp
// seams, darker at the roots, lighter at the ends, one soft band of light round the crown.
//
// It hangs from the head and rests on the body: down the neck each point goes over from the head's bone to the chest's
// (geo.ts SheetPoint.w), so a turned or bowed head draws the lengths after it and they never swing into the chest.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from './geo';

/** the head (its size, corners, bottom) and the torso it falls on: half its width, its front and back faces, the shoulders */
export interface HairFit { W: number; Hh: number; D: number; r: number; base: number; s: number; H: number; front: number; back: number; top: number }
export interface HairTones { color: number; root: number; tip: number; sheen: number; scalp: number }

const clamp = (v: number) => Math.max(0, Math.min(1, v)), lerp = (a: number, b: number, f: number) => a + (b - a) * f;
/** 0 at a, 1 at b (either way up), eased */
const step = (a: number, b: number, v: number) => { const f = clamp((v - a) / (b - a)); return f * f * (3 - 2 * f); };

export function longHair(M: MeshBuild, bones: { head: number; chest: number }, f: HairFit, lod: 0 | 1 | 2, tones: HairTones) {
  // (the hair turns the head's corners rounder than the head does)
  const { W, Hh, D, base, s } = f, r = f.r * 1.36, near = lod === 0, C = (h: number) => new THREE.Color(h);
  const root = C(tones.root), mid = C(tones.color), tip = C(tones.tip), sheen = C(tones.sheen);
  const core = [W / 2 - r, Hh / 2 - r, D / 2 - r], cy = base + Hh / 2;
  /** the nearest place on the head's rounded block to p, `t` off it */
  const onHead = (p: V3, t: number): V3 => {
    const q = [p[0], p[1] - cy, p[2]], c = q.map((v, i) => Math.max(-core[i], Math.min(core[i], v))), n = q.map((v, i) => v - c[i]), l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [c[0] + (n[0] / l) * (r + t), cy + c[1] + (n[1] / l) * (r + t), c[2] + (n[2] / l) * (r + t)];
  };
  // where a strand comes round the head's side: round its outline from the face's edge (u 0) back to the middle of the back (1)
  const R = r + 0.004, A0 = 0.86, arcF = A0 * R, side = D - 2 * r, arcB = (Math.PI / 2) * R, flat = W / 2 - r, whole = arcF + side + arcB + flat;
  const outline = (u: number): [number, number] => {
    let q = u * whole;
    if (q < arcF) { const a = A0 - q / R; return [W / 2 - r + Math.cos(a) * R, D / 2 - r + Math.sin(a) * R]; }
    q -= arcF; if (q < side) return [W / 2 + 0.004, D / 2 - r - q];
    q -= side; if (q < arcB) { const a = q / R; return [W / 2 - r + Math.cos(a) * R, -(D / 2 - r) - Math.sin(a) * R]; }
    q -= arcB; return [Math.max(0, W / 2 - r - q), -D / 2 - 0.004];
  };
  const uF = (arcF + side * 0.2) / whole, uB = (arcF + side * 0.86) / whole;           // (the front panel's strands, the back's)
  // how far down each strand comes round (y at the crown's end), and its foot
  const yT = base + Hh * 0.62, tipF = f.top - 0.142 * f.H, tipB = f.top - 0.19 * f.H, rest = f.top - 0.006;
  const thick = [0.0215, 0.0245, 0.034][lod] * s;                                          // (fewer facets cut closer to the head)
  /** strand u, v down it (0 the part, 1 its end), `lift` more off the head */
  const V1 = 0.44, V2 = 0.66;                                                              // (over the crown; beside the face; down the body)
  const strand = (u: number, v: number, lift0: number): V3 => {
    const lift = lift0 * lerp(0.35, 1, step(0.15, V1, v));                                  // (the seams shallower over the crown)
    const [cx, cz] = outline(u), zs = lerp(D / 2 + 0.004, -D * 0.34, Math.pow(clamp(u / 0.72), 0.8)), front = 1 - step(0, 0.1, u);
    const top = base + Hh * lerp(1.06, 0.955, front), t = lerp(thick, lod === 2 ? 0.016 : 0.0075, front * 0.8) + lift;
    if (v <= V1) {
      const a = (v / V1) * (Math.PI / 2), out = Math.sin(a), p: V3 = [cx * out, yT + (top - yT) * Math.cos(a), lerp(zs, cz, out * out)];
      // (off the part it rises quickly to its full depth: the part is a crisp furrow)
      return onHead(p, t * (0.22 + 0.78 * step(0, 0.2, out)) + 0.006 * s * Math.sin(Math.min(1, out * 1.25) * Math.PI) * (1 - front));
    }
    const h0 = onHead([cx, yT, cz], t), isF = u < uF, isB = u > uB, foot = (isF ? tipF : isB ? tipB : rest) + (isF || isB ? 0.0028 * s * Math.sin(u * 23) : 0);
    const y = v <= V2 ? lerp(yT, base + 0.01, (v - V1) / (V2 - V1)) : lerp(base + 0.01, foot, (v - V2) / (1 - V2));
    // (down the body the front panel draws in over the chest, the back one lies flat against the back)
    let x = h0[0], z = h0[2];
    // (sideways in one straight line from the temple to the end, forward or back only where the shoulder is)
    const blend = isF || isB ? step(base + Hh * 0.2, f.top - lerp(0.09, 0.042, isF ? u / uF : clamp(1 - (u - uB) / (0.35 * (1 - uB)))) * f.H, y) : 0, fall = clamp((yT - y) / (yT - foot));
    if (isF) { const w = u / uF; x = lerp(x, lerp(0.128, 0.206, w) * s, w < 0.5 ? fall * fall : fall); z = lerp(z, f.front + (0.019 + 0.007 * Math.sin(w * Math.PI)) * s + lift, blend); }
    else if (isB) { const w = (u - uB) / (1 - uB); x = lerp(x, lerp(0.198, 0, w) * s, fall); z = lerp(z, -f.back - (0.018 + 0.02 * Math.sin(Math.min(1, w * 1.4) * Math.PI / 2)) * s - lift, blend); }
    return [x, y, z];
  };
  // ---- the locks: [from, to] round the outline, how much each stands off, its own shade
  const cutsN = near ? [0, 0.05, uF * 0.52, uF, 0.34, 0.46, uB, 0.68, 0.79, 0.9, 1] : lod === 1 ? [0, uF * 0.5, uF, 0.4, uB, 0.76, 1] : [0, uF * 0.45, uF, uB, (arcF + side + arcB * 0.5) / whole, (arcF + side + arcB) / whole, 1];
  const cuts = cutsN.sort((a, b) => a - b), subs = near ? 4 : lod === 1 ? 2 : 1, rough = 0.46;
  const rows = near ? [0, 0.03, 0.07, 0.12, 0.16, 0.19, 0.22, 0.245, 0.27, 0.295, 0.32, 0.36, 0.4, V1, 0.5, 0.58, V2, 0.7, 0.75, 0.8, 0.86, 0.93, 1] : lod === 1 ? [0, 0.06, 0.15, 0.21, 0.26, 0.32, V1, 0.55, V2, 0.74, 0.84, 1] : [0, 0.16, 0.25, 0.32, V1, V2, 0.8, 1];
  const toneAt = (u: number, v: number, k: number, ridge: number) => {
    const c = v < 0.3 ? root.clone().lerp(mid, step(0.02, 0.3, v)) : mid.clone().lerp(tip, step(0.4, 1, v) * 0.85);
    // (the band of light round the crown, a little lower on every other lock)
    const band = Math.exp(-(((v - 0.25 - (k % 2) * 0.025 - 0.02 * Math.sin(u * 9)) / 0.042) ** 2));
    c.lerp(sheen, band * (0.12 + 0.5 * ridge));
    return c.multiplyScalar((0.8 + 0.22 * ridge) * [1, 0.95, 1.03, 0.97][k % 4]);
  };
  // (the head's as far as the chin, or a turned head's corners come through it; the chest's from just under the shoulder's top,
  // or a turned head swings it into the chest)
  const onBody = (y: number) => step(base + Hh * 0.05, f.top - 0.016 * f.H, y);
  for (const sd of [1, -1] as const) {
    const cols: SheetPoint[][] = [], creases: number[] = [];
    const put = (p: V3, c: THREE.Color): SheetPoint => ({ p: [sd * p[0], p[1], p[2]], c, rough, w: onBody(p[1]) });
    const dark = (c: THREE.Color) => c.clone().multiplyScalar(0.55);
    /** a strand's own column: down it, then in under its end */
    const column = (u: number, k: number, ridge: number, lift: number) => {
      const e = strand(u, 1, lift), isB = u > uB, isF = u < uF, inw = isB ? 1 : isF ? -1 : 0, c1 = toneAt(u, 1, k, ridge);
      const col = rows.map((v) => put(strand(u, v, lift), toneAt(u, v, k, ridge)));
      col.push(put(e, dark(c1)), put([e[0] - (inw ? 0 : 0.02 * s), e[1] + 0.002, e[2] + inw * 0.017 * s], dark(c1)));
      return col;
    };
    const endRow = rows.length;                                            // (the ends turn a corner there: the row is given twice)
    // the front edge's own thickness, back to the face and the chest
    const edge = column(0, 0, 0.35, 0), inn = edge.map((q, j): SheetPoint => { const v = rows[Math.min(j, rows.length - 1)], p = strand(0, v, 0), n = v <= V1 ? onHead([p[0], p[1], p[2]], -0.002) : v < V2 ? onHead([p[0], p[1], p[2]], -0.002) : null, z = n ?? [p[0] - 0.001, p[1], Math.max(f.front + 0.001, p[2] - 0.02 * s)] as V3; return put([z[0], j >= rows.length ? q.p[1] : z[1], z[2]], dark(q.c)); });
    cols.push(inn, edge.map((q) => ({ ...q, c: q.c.clone().multiplyScalar(0.75) })));
    for (let k = 0; k < cuts.length - 1; k++) {
      creases.push(cols.length - (k === 0 ? 1 : 0));
      for (let i = 0; i <= subs; i++) {
        const q = i / subs, ridge = subs > 1 ? Math.sin(q * Math.PI) : 0.7, u = lerp(cuts[k], cuts[k + 1], q);
        // (just inside a panel's edge, so that both of its last columns belong to it)
        const uu = Math.min(cuts[k + 1] - 1e-6, Math.max(cuts[k] + 1e-6, u));
        cols.push(column(uu, k, ridge, 0.0052 * s * Math.sqrt(ridge)));
      }
      creases.push(cols.length - 1);
    }
    // (sheet smooths along rows too: the turned-in ends are cut off as a sheet of their own)
    const upper = cols.map((c) => c.slice(0, endRow)), under = cols.map((c) => c.slice(endRow));
    M.sheet(bones.head, upper, { creases, flip: sd === -1, bone2: bones.chest });
    M.sheet(bones.head, under, { creases, flip: sd === -1, bone2: bones.chest });
  }
  // the scalp along the part
  const scalp = C(tones.scalp), zs = [D / 2 + 0.003, D / 2 - r * 0.3, D / 2 - r, D * 0.12, -D * 0.1, -D * 0.34];
  const line = (x: number) => zs.map((z, i): SheetPoint => { const p = onHead([x, i === 0 ? base + Hh * 0.95 : base + Hh * 1.06, z], 0.0042 * s); return { p, c: scalp, rough: 0.7 }; });
  if (lod < 2) M.sheet(bones.head, [line(-0.0045 * s), line(0.0045 * s)], { flip: true });
}
