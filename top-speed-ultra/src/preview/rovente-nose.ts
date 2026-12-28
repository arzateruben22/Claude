// The Rovente's front, "Predator": everything ahead of the front wheels' arches. The skin stops at P.predator.z and this
// file carries it on to the beak, in the car's frame as it stands (no warp). Three feature lines, all on one parameter t
// (0 the beak, 1 the arch), hold the shape, and each is a hard edge:
//   E  the crease: beak, over the lamp, up the fender to the ridge the skin carries on toward the mirror
//   K  the cheek's blade: from under the beak out and back along the flank
//   B  the mouth's upper lip, drawn down to a point at each corner, then the sill
import * as THREE from 'three';
import { clamp, curve, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
interface Skin {
  z: number;                                   // where the skin ends
  sec: V3[]; ridge: number;                    // its last station (right sill, over the top, left sill) and the ridge's index in it
  top: (z: number, a: number) => number;       // the body's top, for the louvres
  topNormal: (x: number, z: number, out?: V3) => V3;
  ridgeX: (z: number) => number;
  high: boolean; led: Strip; beamAt: V3;
}
type Key = [number, number, number, number];   // t, x, y, z

const YL = 0.064;                              // the splitter's top: the mouth's lower lip
const E_KEYS: Key[] = [[0, 0, 0.368, -2.52], [0.14, 0.19, 0.4, -2.47], [0.32, 0.395, 0.505, -2.345], [0.5, 0.545, 0.6, -2.19], [0.7, 0.67, 0.685, -1.985], [0.86, 0.735, 0.735, -1.825]];
const K_KEYS: Key[] = [[0, 0, 0.345, -2.525], [0.14, 0.22, 0.352, -2.495], [0.32, 0.49, 0.366, -2.41], [0.5, 0.74, 0.386, -2.275], [0.7, 0.915, 0.412, -2.09], [0.86, 0.958, 0.43, -1.88]];
const B_KEYS: Key[] = [[0, 0, 0.332, -2.48], [0.14, 0.22, 0.33, -2.44], [0.32, 0.48, 0.322, -2.345], [0.5, 0.715, 0.285, -2.21], [0.62, 0.84, 0.19, -2.12], [0.72, 0.915, YL, -2.045], [0.86, 0.94, 0.07, -1.86]];
const LAMP = { t0: 0.19, t1: 0.93, d: 0.105 };   // the black wedge: its ends along t, its height at the widest

export function roventeNose(kit: Kit, S: Skin) {
  const { sec, high, led } = S, nT = high ? 72 : 40;
  const poly = (keys: Key[], end: V3) => {
    const k = [...keys, [1, end.x, end.y, end.z] as Key];
    const [x, y, z] = [1, 2, 3].map((c) => curve(k.map((q) => [q[0], q[c]] as [number, number])));
    return (t: number) => v3(x(t), y(t), z(t));
  };
  // the skin's section as a path from the ridge down the side to the sill
  const down = sec.slice(0, S.ridge + 1).reverse().map((p) => p.clone());
  const kI = down.findIndex((p) => p.y < 0.45), upper = down.slice(0, kI + 1), lower = down.slice(kI);
  const along = (path: V3[], v: number) => {
    const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
    const s = v * cum[cum.length - 1]; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    return path[i - 1].clone().lerp(path[i], (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]));
  };
  const E = poly(E_KEYS, down[0]), K = poly(K_KEYS, lower[0]), B = poly(B_KEYS, down[down.length - 1]);
  // the flank between the lines: v 0..1 from E to K, 1..2 from K to B; it settles into the skin's own section at t = 1
  // (the cheek under the lamp is two flat facets folded inward along VC, a hard valley; under the blade it is hollow)
  const VC = 0.68, bow = (t: number, v: number) => (v < 1 ? -0.042 * sstep(0.12, 0.45, t) * (1 - sstep(0.72, 0.97, t)) * (v < VC ? v / VC : (1 - v) / (1 - VC))
    : -0.026 * sstep(0.05, 0.3, t) * (1 - sstep(0.66, 0.97, t)) * 4 * (v % 1) * (1 - (v % 1)));
  const flat = (t: number, v: number) => (v <= 1 ? E(t).lerp(K(t), v) : K(t).lerp(B(t), v - 1));
  const out = (t: number, v: number) => {
    const e = 0.004, a = flat(Math.max(0, t - e), v), b = flat(Math.min(1, t + e), v), c = v <= 1 ? K(t).sub(E(t)) : B(t).sub(K(t));
    const n = b.sub(a).cross(c).normalize();
    return n.z > 0 && t < 0.6 || n.x < 0 && t >= 0.6 ? n.negate() : n;
  };
  const surf = (t: number, v: number, off = 0) => {
    const p = flat(t, v), w = sstep(0.62, 1, t);
    if (w > 0) p.addScaledVector((v <= 1 ? along(upper, v) : along(lower, v - 1)).sub(flat(1, v)), w);
    const o = bow(t, v) * (1 - w) + off;
    return o ? p.addScaledVector(out(t, v), o) : p;
  };
  const ts = Array.from({ length: nT + 1 }, (_, i) => i / nT);
  // the lamp's wedge on the flank: where it starts under the crease and how far down it runs, as shares of E to K
  const lip = (t: number) => Math.min(0.3, 0.017 / Math.max(0.03, E(t).distanceTo(K(t))));
  const wedge = (t: number) => {
    const u = clamp((t - LAMP.t0) / (LAMP.t1 - LAMP.t0), 0, 1);
    const w = lip(t) + LAMP.d * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.55)), 0.8) / Math.max(0.05, E(t).distanceTo(K(t)));
    return Math.min(w, VC - 0.01);
  };

  // the hood: a section at each station of E, from the middle to the crease. Behind it is the skin's own section
  const topPath = sec.slice(S.ridge, (sec.length + 1) / 2), xr = topPath[0].x, yr = topPath[0].y, yc = topPath[topPath.length - 1].y;
  const C = curve([[-2.52, 0.368], [-2.42, 0.398], [-2.2, 0.427], [-1.95, 0.452], [S.z, yc]]);
  // across the hood: nearly flat to a second crease at half its width, then a straight climb to the first
  const prof = (u: number) => (u < 0.5 ? 0.1 * u : 0.05 + 0.95 * Math.pow((u - 0.5) / 0.5, 1.15));
  const hoodY = (z: number, x: number, e: V3) => {
    const u = clamp(x / Math.max(1e-6, e.x), 0, 1), w = sstep(-2.2, S.z, z), c = C(z);
    // a spine down the middle, its crest rounded so the light rolls over it, and a hollow either side of it up to the crease
    const spine = 0.034 * Math.max(0, 1 - (Math.hypot(x, 0.04) - 0.04) / 0.15) * sstep(-2.52, -2.38, z) * (1 - w);
    const mine = c + (e.y - c) * prof(u) + spine;
    if (w <= 0) return mine;
    const X = u * xr; let i = 1; while (i < topPath.length - 1 && topPath[i].x > X) i++;
    const a = topPath[i - 1], b = topPath[i], sk = lerp(b.y, a.y, clamp((X - b.x) / Math.max(1e-9, a.x - b.x), 0, 1));
    return mine + w * (sk - (yc + (yr - yc) * prof(u)));
  };

  const row = (n: number, f: (u: number) => V3) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  for (const sd of [1, -1]) {
    const m = (r: V3[][]) => (sd > 0 ? r : r.map((q) => q.map((p) => v3(-p.x, p.y, p.z))));
    // every sheet is turned to face `face` (the right side's direction)
    const sheet = (key: string, rows: V3[][], face: V3, uv: number | 'keep' = 0.24) => {
      const R = m(rows), g = gridGeo(R), n = g.attributes.normal; let s = 0;
      for (let i = 0; i < n.count; i++) s += n.getX(i) * sd * face.x + n.getY(i) * face.y + n.getZ(i) * face.z;
      kit.add(key, s < 0 ? gridGeo(R, { flip: true }) : g, null, uv);
    };
    // the same, for the inside of an opening: its normals point at the ground, so no sun or sky lies on it and it stays black
    const pit = (rows: V3[][], face: V3, key = 'scoop', uv: number | 'keep' = 0.24) => {
      const R = m(rows), g0 = gridGeo(R), a = g0.attributes.normal; let s = 0;
      for (let i = 0; i < a.count; i++) s += a.getX(i) * sd * face.x + a.getY(i) * face.y + a.getZ(i) * face.z;
      const g = s < 0 ? gridGeo(R, { flip: true }) : g0, n = g.attributes.normal as THREE.BufferAttribute;
      kit.add(key, g, null, uv);
      for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
    };
    const F = v3(0.4, 0.1, -1), UP = v3(0, 1, -0.2), nU = high ? 40 : 24;
    // the hood in two halves, either side of its own crease; along that crease a slash is cut right through it, its inner
    // edge standing up as a blade, its walls going down to a black floor
    const cut = (z: number) => 0.105 * Math.pow(Math.sin(Math.PI * Math.pow(clamp((z + 2.23) / 0.51, 0, 1), 0.7)), 0.9);
    const hood = (e: V3, x: number, dy = 0) => v3(x, hoodY(e.z, x, e) + dy, e.z), blade = (z: number) => 0.2 * cut(z);
    sheet('paint', ts.map((t) => { const e = E(t); return row(nU / 2, (u) => hood(e, e.x * u * 0.5, blade(e.z) * sstep(0.62, 1, u))); }), UP, 1);
    sheet('paint', ts.map((t) => { const e = E(t), x0 = e.x * 0.5 + cut(e.z); return row(nU / 2, (u) => hood(e, lerp(x0, e.x, u))); }), UP, 1);
    const vt = row(high ? 36 : 20, (u) => v3(0, 0, lerp(-2.23, -1.72, u))).map((p) => { let lo = 0, hi = 1; for (let i = 0; i < 26; i++) { const q = (lo + hi) / 2; if (E(q).z < p.z) lo = q; else hi = q; } return E(lo); });
    const well = (k: number, dy: number) => vt.map((e) => hood(e, e.x * 0.5 + cut(e.z) * k, dy + (k ? 0 : blade(e.z))));
    pit([well(0, 0), well(0, -0.085)], v3(1, 0, 0));
    pit([well(1, 0), well(1, -0.085)], v3(-1, 0, 0));
    pit([well(0, -0.08), well(1, -0.08)], UP);
    // a black lining under the hood: through the gap at the windscreen's foot the driver sees it, not the grille and the road
    pit(ts.filter((t) => t > 0.07).map((t) => { const e = E(t), d = lerp(0.012, 0.1, sstep(-2.48, -2.25, e.z)); return row(6, (u) => hood(e, e.x * 0.94 * u, -d)); }), UP);
    // the flank: the brow over the lamp, the cheek under it, the lower cheek down to the lip and the sill
    const band = (v0: (t: number) => number, v1: (t: number) => number, n: number) => {
      // (its last column runs on 1 cm under the skin's edge, so no gap opens between their different facets)
      const c = (t: number) => row(n, (u) => surf(t, lerp(v0(t), v1(t), u)));
      return [...ts.map(c), c(1).map((p) => v3(p.x - 0.0012, p.y - (p.y > 0.6 ? 0.0012 : 0), p.z + 0.01))];
    };
    sheet('paint', band(() => 0, lip, 2), F, 1);
    sheet('paint', band(wedge, () => VC, high ? 5 : 3), F, 1);
    sheet('paint', band(() => VC, () => 1, high ? 6 : 3), F, 1);
    sheet('paint', band(() => 1, () => 2, high ? 12 : 7), F, 1);
    // the seam with the skin: a strip just under both
    sheet('paint', [-0.012, 0.012].map((d) => down.map((p) => v3(p.x - 0.0025, p.y - (p.y > 0.6 ? 0.002 : 0), p.z + d))), v3(1, 0.3, 0), 1);

    // a black slash under the cheek's blade, thickest at the mouth's corner: the blade stands over its own shadow
    const slash = (f: number) => row(high ? 30 : 18, (u) => { const h = Math.sin(Math.PI * u ** 1.15) ** 1.2; return surf(lerp(0.4, 0.775, u), 1.03 + 0.2 * h * f, 0.003); });
    pit([slash(0), slash(0.5), slash(1)], F);

    // the lamp: a black wedge cut in under the crease, two thin lines in it
    const lt = Array.from({ length: nT + 1 }, (_, i) => lerp(LAMP.t0, LAMP.t1, i / nT));
    const depth = (t: number) => -0.055 * sstep(LAMP.t0, LAMP.t0 + 0.12, t) * (1 - sstep(LAMP.t1 - 0.2, LAMP.t1, t)) - 0.002;
    const hole = (f: number, d: number) => lt.map((t) => surf(t, lerp(lip(t), wedge(t), f), d * depth(t)));
    pit([hole(0, 0), hole(0, 1)], v3(0, -1, 0));
    pit([hole(0, 1), hole(0.5, 1), hole(1, 1)], F);
    pit([hole(1, 1), hole(1, 0)], v3(0, 1, 0));
    const line = (t0: number, t1: number, f: number, w: number) => {
      const n = high ? 44 : 26, a: V3[] = [], b: V3[] = [];
      for (let i = 0; i <= n; i++) {
        const t = lerp(t0, t1, i / n), L = Math.max(0.05, E(t).distanceTo(K(t))), h = (w / 2) * Math.min(1, 8 * (i / n) + 0.1) * lerp(1.25, 0.3, i / n) / L, v = lerp(lip(t), wedge(t), f), d = 0.3 * depth(t);
        a.push(surf(t, v - h, d)); b.push(surf(t, v + h, d));
      }
      return [a, b];
    };
    const lit = (r: V3[][]) => {
      const R = m(r), g0 = gridGeo(R), n = g0.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getX(i) * sd * F.x + n.getZ(i) * F.z;
      const g = s < 0 ? gridGeo(R, { flip: true }) : g0, uv = g.attributes.uv as THREE.BufferAttribute, c = R[0].length;
      for (let i = 0; i < 2; i++) for (let j = 0; j < c; j++) uv.setXY(i * c + j, j / (c - 1), i);
      kit.add('lamp', g);
    };
    const hi = line(0.225, 0.9, 0.26, 0.017), lo = line(0.245, 0.72, 0.66, 0.015);
    lit(hi); lit(lo);
    if (sd > 0) S.beamAt.copy(hi[0][Math.round(hi[0].length * 0.4)]).add(v3(0, -0.005, -0.04));
    // the turn signal over the lower line
    const sig = m([lo[0].map((p, i) => p.clone().add(lo[1][i]).multiplyScalar(0.5))])[0], sn = v3(sd * 0.45, 0.1, -0.9).normalize();
    led(sig, () => sn, 0.017, 0.004, sd < 0 ? 'sigL' : 'sigR');

    // the mouth: the lip rolls in, then a black throat, honeycomb hung in it
    const tc = 0.72, mt = Array.from({ length: nT + 1 }, (_, i) => (tc * i) / nT);
    const throat = (dy: number, dz: number, dx = 0) => mt.map((t) => { const b = B(t); return v3(b.x - dx * sstep(0.3, 0.6, t), Math.max(YL - 0.004, b.y + dy), b.z + dz); });
    sheet('paint', [throat(0, 0), throat(0.004, 0.02, 0.012)], v3(0, -1, -0.5), 1);
    pit([throat(0.004, 0.02, 0.012), throat(0.004, 0.09, 0.03)], v3(0, -1, 0));
    // the honeycomb hangs from the lip and leans back, so it stays dark; toward the corners it comes forward and stands up,
    // its black back close behind it: a parking lot's wheel stop reaches in there (0.15 m high, up to z -2.07)
    const net = (u: number, back: number) => mt.map((t) => {
      const k = sstep(0.28, 0.52, t), b = B(t), top = Math.max(YL - 0.004, b.y + 0.004);
      return v3(b.x - 0.014 * (1 - k) * sstep(0.3, 0.6, t), lerp(top, YL - 0.004, u), b.z + lerp(0.05, 0.012, k) + lerp(0.17, -0.012, k) * u + back * lerp(0.035, 0.007, k));
    });
    pit([net(0, 1), net(1, 1)], v3(0, 0, -1));
    pit([0, 0.33, 0.67, 1].map((u) => net(u, 0)), v3(0, -0.5, -1), 'grille', 1);

    // the splitter: a thin carbon blade, its V the beak's, its ends turned up; the gold line on its lip
    const px = curve([[0, 0], [0.55, 0.62], [0.85, 0.915], [1, 0.99]]), pz = curve([[0, -2.545], [0.25, -2.5], [0.5, -2.405], [0.75, -2.265], [0.88, -2.165], [0.94, -2.135], [1, -2.165]]);
    const py = (x: number) => YL + 0.024 * sstep(0.9, 0.99, x), ns = high ? 48 : 28;
    const edge = row(ns, (u) => { const x = px(u); return v3(x, py(x), pz(Math.min(1, x / 0.99))); });
    const rear = edge.map((p) => v3(p.x * 0.968, YL, -1.72));
    const dn = (r: V3[], d: number) => r.map((p) => v3(p.x, p.y - d, p.z));
    const mid = edge.map((p) => v3(p.x * 0.985, lerp(YL, p.y, 0.7), p.z + 0.1));
    sheet('carbon', [edge, mid], UP, 0.4);
    pit([mid, rear], UP);
    sheet('carbon', [dn(edge, 0.018), dn(mid, 0.018), dn(rear, 0.018)], v3(0, -1, 0), 0.4);
    sheet('carbon', [edge, dn(edge, 0.018)], F, 0.4);
    sheet('carbon', [[edge[ns], mid[ns], rear[ns]], [dn(edge, 0.018)[ns], dn(mid, 0.018)[ns], dn(rear, 0.018)[ns]]], v3(1, 0, 0), 0.4);
    // (and on down each side, from the tip back to the wheel)
    const gold = m([edge.map((p) => v3(p.x, p.y - 0.007, p.z - 0.002))])[0], sideG = m([row(12, (u) => (u < 0.25 ? edge[ns].clone().lerp(mid[ns], u * 4) : mid[ns].clone().lerp(rear[ns], (u - 0.25) / 0.75)).add(v3(0.001, -0.007, 0)))])[0];
    led(sideG, () => v3(sd, 0, -0.05).normalize(), 0.014, 0.001);
    led(gold, (i) => { const a = gold[Math.max(0, i - 1)], b = gold[Math.min(gold.length - 1, i + 1)], n = v3(b.z - a.z, 0, -(b.x - a.x)).normalize(); return n.z > 0 ? n.negate() : n; }, 0.014, 0.001);

    // two claws each side: thin blades standing on the splitter, bent out, their points up
    for (const [x0, h, dx, w] of [[0.29, 0.225, 0.075, 0.014], [0.55, 0.2, 0.1, 0.014]]) {
      const zf = pz(x0) + 0.075, rib = (u: number, s: number) => { const x = x0 + dx * u * u, k = w * (1 - u) ** 0.5; return v3(x + s * k, YL + h * u, zf + 0.03 * Math.sin(Math.PI * u) + (s ? 0.05 * (1 - u) ** 0.8 : 0)); };
      for (const s of [-1, 1]) sheet('aero', Array.from({ length: 8 }, (_, i) => [rib(i / 7, 0), rib(i / 7, s)]), v3(s, 0, -0.4), 1);
    }
    // five gill slashes behind the lamp: a black cut, the metal ahead of it standing proud as a blade
    for (let j = 0; j < 5; j++) {
      const t0 = 0.765 + 0.044 * j, v0 = 0.6 - 0.02 * j, v1 = 1.42, n = high ? 12 : 7, at = (u: number, dt: number, off: number) => { const v = lerp(v0, v1, u); return surf(Math.min(0.995, t0 + 0.05 * (1 - u) + dt * Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.5), v, off); };
      pit([row(n, (u) => at(u, 0, 0.0025)), row(n, (u) => at(u, 0.027, 0.0025))], v3(1, 0, -0.3));
      sheet('paint', [row(n, (u) => at(u, -0.01, 0.0005)), row(n, (u) => at(u, 0.004, 0.008))], v3(1, 0, -0.5), 1);
      sheet('paint', [row(n, (u) => at(u, 0.004, 0.008)), row(n, (u) => at(u, 0.004, 0.002))], v3(0.2, 0, 1), 1);
    }
    // three louvres over the wheel, on the fender's inner slope: slits that open toward the windscreen's side
    for (let j = 0; j < 3; j++) {
      const z0 = -1.52 + 0.13 * j, n = high ? 10 : 6;
      const at = (u: number, dz: number, off: number) => { const z = z0 + dz + 0.1 * (1 - u), x = S.ridgeX(z) - lerp(0.2, 0.025, u); return v3(x, S.top(z, x), z).addScaledVector(S.topNormal(x, z), off); };
      const w = (u: number) => Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.5;
      pit([row(n, (u) => at(u, 0, 0.003)), row(n, (u) => at(u, 0.055 * w(u), 0.003))], v3(0, 1, 0));
      sheet('paint', [row(n, (u) => at(u, -0.03, 0)), row(n, (u) => at(u, 0.018 * w(u), 0.016 * w(u)))], v3(0, 1, -0.3), 1);
      pit([row(n, (u) => at(u, 0.018 * w(u), 0.016 * w(u))), row(n, (u) => at(u, 0.018 * w(u), 0.001))], v3(0, 0, 1));
    }
  }
  // the keel: the beak carried down as one long tooth, its edge forward, its point on the lower lip
  const keel = row(16, (u) => v3(0, u, 0)).map(({ y: u }) => {
    const y = lerp(0.348, YL, u), w = 0.004 + 0.135 * (1 - u) ** 1.7, z = lerp(-2.515, -2.485, u), b = z + 0.02 + w * 0.42;
    const k = b + 0.12 * (1 - u) ** 1.5 + 0.004;
    return [v3(-w * 0.7, y, k), v3(-w, y, b), v3(0, y, z), v3(w, y, b), v3(w * 0.7, y, k)];
  });
  for (let j = 0; j < 4; j++) {
    const strip = keel.map((r) => [r[j], r[j + 1]]), g = gridGeo(strip), n = g.attributes.normal; let s = 0;
    for (let i = 0; i < n.count; i++) s += n.getX(i) * (j < 2 ? -1 : 1) - n.getZ(i);
    kit.add('paint', s < 0 ? gridGeo(strip, { flip: true }) : g, null, 1);
  }
  // the badge, on a small plate across the tooth's root: it faces the road ahead
  const by = 0.297, bz = -2.522;
  kit.add('emblem', new THREE.CircleGeometry(0.034, 40).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)).translate(0, by, bz - 0.0025));
  const disc = (r: number, z: number) => Array.from({ length: 29 }, (_, i) => v3(r * Math.cos((i * Math.PI) / 14), by + r * Math.sin((i * Math.PI) / 14), z));
  kit.add('rubber', gridGeo([disc(0.0001, bz), disc(0.038, bz)], { flip: true }), null, 0.05);
  kit.add('aero', gridGeo([disc(0.038, bz), disc(0.041, bz + 0.004), disc(0.041, bz + 0.008), disc(0.012, bz + 0.03)], { flip: true }), null, 0.05);
}
