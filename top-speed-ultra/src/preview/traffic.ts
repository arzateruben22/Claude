// Generic, unbranded traffic vehicles with real proportions: a mid-size sedan, a coupe, a compact SUV, a full-size
// crew-cab pickup, a high-roof van and a 16 ft box truck. One body loft each with the glass band split into a second
// material, a trim material carrying tyres, rims, grille, bumpers and the body's details (door mirrors on stalks, the
// doors' cut lines, handles, window pillars, wheel-arch liners, dark sills, blank plates, the third brake light) by
// vertex colour, and the lamps.
//
//   trafficParts(kind, quality?, { wheels? }): { paint, glass, trim, lamps, spec }
//     Merged, AO-baked geometries in the vehicle's own frame (x right, y up, faces -z, origin on the ground under
//     the middle), for instancing: the game's traffic uses them with its own wheels (wheels: false) and lamps.
//     spec carries the dimensions, the wheel radius, the track and the axle positions (zA).
//   buildTrafficCar(kind, paint, quality?): THREE.Group
//     The same parts as meshes, with a contact shadow: at most 4 draw calls and about 8k triangles.
import * as THREE from 'three';
import { V3, v3, gridGeo, sstep, curve, bakeAO } from './car-kit';
import * as M from './car-mats';
import { once } from './car-tex';
import { contactPatch, Quality } from './car';

export type TrafficKind = 'sedan' | 'coupe' | 'suv' | 'pickup' | 'van' | 'boxTruck' | 'semi';
export interface TrafficSpec {
  len: number; wid: number; wb: number; r: number; track: number; sill: number; belt: number; roof: number; hood: number; deck: number;
  ws0: number; ws1: number; bl0: number; bl1: number; bed?: number; box?: [number, number];
  glassEnd?: number;                 // the side glass stops here (a sleeper cab is solid behind the doors)
  // a tractor-trailer: the loft is the tractor (len, placed at the front of the rig); the trailer box spans trailer[0]..trailer[1]
  // along the rig and trailerY[0]..trailerY[1] up, in the rig's frame (origin at the middle of its total length); axles lists
  // every axle's z in that frame
  rig?: { total: number; trailer: [number, number]; trailerY: [number, number]; axles: number[] };
}
export const TRAFFIC_SPECS: Record<TrafficKind, TrafficSpec> = {
  // ws0/ws1: windscreen base and top (z); bl0/bl1: back glass top and base (z); hood/deck heights at the ends
  sedan: { len: 4.88, wid: 1.84, wb: 2.83, r: 0.33, track: 0.8, sill: 0.2, belt: 0.92, roof: 1.44, hood: 0.86, deck: 0.98, ws0: -0.95, ws1: -0.25, bl0: 0.85, bl1: 1.45 },
  coupe: { len: 4.5, wid: 1.9, wb: 2.62, r: 0.33, track: 0.83, sill: 0.17, belt: 0.84, roof: 1.3, hood: 0.78, deck: 0.9, ws0: -0.78, ws1: -0.08, bl0: 0.62, bl1: 1.3 },
  suv: { len: 4.6, wid: 1.86, wb: 2.69, r: 0.36, track: 0.81, sill: 0.32, belt: 1.08, roof: 1.68, hood: 1.04, deck: 1.1, ws0: -1.0, ws1: -0.38, bl0: 1.9, bl1: 2.1 },
  pickup: { len: 5.89, wid: 2.03, wb: 3.68, r: 0.4, track: 0.87, sill: 0.45, belt: 1.32, roof: 1.92, hood: 1.27, deck: 1.3, ws0: -1.1, ws1: -0.52, bl0: 0.5, bl1: 0.55, bed: 0.62 },
  van: { len: 5.93, wid: 2.02, wb: 3.66, r: 0.37, track: 0.86, sill: 0.42, belt: 1.18, roof: 2.55, hood: 1.12, deck: 2.4, ws0: -2.05, ws1: -1.45, bl0: 2.95, bl1: 2.96 },
  boxTruck: { len: 7.4, wid: 2.3, wb: 4.3, r: 0.48, track: 0.95, sill: 0.6, belt: 1.55, roof: 3.45, hood: 1.6, deck: 3.4, ws0: -2.9, ws1: -2.55, bl0: 3.7, bl1: 3.7, box: [-1.55, 3.7] },
  // a conventional tractor (2.2 m hood, sleeper cab, roof fairing, the tandem under the trailer's nose) and a 45 ft box
  // trailer: 20 m in all. deck is the frame level behind the sleeper
  semi: { len: 6.3, wid: 2.5, wb: 5.65, r: 0.52, track: 1.05, sill: 0.55, belt: 1.95, roof: 3.0, hood: 1.75, deck: 1.0, ws0: -0.95, ws1: -0.45, bl0: 1.95, bl1: 2.2, glassEnd: 1.0,
    rig: { total: 20, trailer: [-3.85, 9.85], trailerY: [1.3, 4.1], axles: [-8.6, -3.6, -2.3, 7.05, 8.35] } },
};
// trim colours (vertex colour on one shared material)
const TRIM = { tyre: [0.035, 0.035, 0.037], rim: [0.55, 0.57, 0.6], black: [0.03, 0.03, 0.032], chrome: [0.75, 0.76, 0.78], head: [0.9, 0.92, 0.95], tail: [0.55, 0.02, 0.02], amber: [0.8, 0.35, 0.02], box: [0.82, 0.83, 0.82] } as const;
function tint(g: THREE.BufferGeometry, c: readonly number[]) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// ------------------------------------------------------------------------------------------------ body details
// Along each side (z in the vehicle's frame, the semi's in its tractor's): the doors' cut lines, the window pillars
// across the glass band ([z, width], matt black: the B-pillar, and the divider behind a rear door) and the door
// handles, near each door's back edge
const DOORS: Record<TrafficKind, { cuts: number[]; pillars: [number, number][]; handles: number[] }> = {
  sedan: { cuts: [-0.97, 0.08, 0.98], pillars: [[0.08, 0.085], [0.98, 0.04]], handles: [-0.14, 0.78] },
  coupe: { cuts: [-0.8, 0.5], pillars: [[0.5, 0.05]], handles: [0.28] },
  suv: { cuts: [-1.02, 0.1, 1.0], pillars: [[0.1, 0.09], [1.0, 0.05]], handles: [-0.12, 0.8] },
  pickup: { cuts: [-1.14, -0.18, 0.4, 0.6], pillars: [[-0.18, 0.09]], handles: [-0.38, 0.2] },     // 0.6: cab to bed
  van: { cuts: [-1.82, -0.95, 0.35], pillars: [[-0.95, 0.1], [0.35, 0.06]], handles: [-1.15, -0.8] }, // a sliding door
  boxTruck: { cuts: [-2.82, -1.62], pillars: [], handles: [-1.8] },
  semi: { cuts: [-0.9, 0.3], pillars: [[0.3, 0.08]], handles: [0.12] },
};
const DETAIL = {
  seam: [0.012, 0.012, 0.014], sill: [0.045, 0.045, 0.05], liner: [0.02, 0.02, 0.022], handle: [0.09, 0.09, 0.095],
  plate: [0.8, 0.81, 0.82], glass: [0.34, 0.38, 0.44],
} as const;
type Fr = (w: number, h: number, x: number, y: number, z: number, c: readonly number[], back?: boolean) => THREE.BufferGeometry;
type Section = (z: number) => { row: V3[]; c: number[]; yb: number };

// flat faces in one colour, each wound to face the normal it is given
class Faces {
  private pos: number[] = []; private nor: number[] = [];
  tri(a: V3, b: V3, c: V3, n: V3) {
    const ok = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) >= 0;
    for (const v of ok ? [a, b, c] : [a, c, b]) { this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); }
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  geo(col: readonly number[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    return tint(g, col);
  }
  get empty() { return !this.pos.length; }
}

// a blank licence plate (no text, no real format) in a black frame, centred at (x, y) on a face at z
function plate(fr: Fr, x: number, y: number, z: number, back: boolean) {
  const s = back ? 1 : -1;
  return [fr(0.335, 0.18, x, y, z + s * 0.004, TRIM.black, back), fr(0.305, 0.152, x, y, z + s * 0.009, DETAIL.plate, back)];
}

// The details that make a lofted body read as a car, all vertex-coloured trim (the same one mesh per class): door
// mirrors on stalks (a pod with its glass facing back; a tall west-coast mirror on two arms on a truck), the doors'
// cut lines as dark recessed strips, the door handles, the B-pillar and the rear door's divider across the glass,
// wheel-arch liners, dark lower sills between the arches, blank licence plates front and back, and the third brake
// light under the roof's back edge (not on the box truck or the semi: the rule exempts vehicles 80 in wide or wider).
function bodyDetails(kind: TrafficKind, S: TrafficSpec, zA: [number, number], section: Section, nr: number, fr: Fr, plates?: { front: [number, number]; back: [number, number] }) {
  const zF = -S.len / 2, zR = S.len / 2, truck = !!S.rig || kind === 'boxTruck', tall = kind === 'van' || kind === 'boxTruck';
  const out: THREE.BufferGeometry[] = [];
  const f = { seam: new Faces(), sill: new Faces(), liner: new Faces(), handle: new Faces(), glass: new Faces() };
  // the side of the section at z between heights y0 and y1: a polyline up the skin, with its outward normals
  const sidePath = (z: number, side: 1 | -1, y0: number, y1: number) => {
    const { row } = section(z), pts: V3[] = [];
    for (let j = 0; j < nr / 2; j++) {
      const a = row[side > 0 ? j : nr - j], b = row[side > 0 ? j + 1 : nr - j - 1];
      if (b.y <= y0 || a.y >= y1) continue;
      if (!pts.length) pts.push(a.clone().lerp(b, Math.max(0, (y0 - a.y) / (b.y - a.y))));
      pts.push(a.clone().lerp(b, Math.min(1, (y1 - a.y) / (b.y - a.y))));
    }
    const nrm = pts.map((_, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; return v3(side * (b.y - a.y), -side * (b.x - a.x), 0).normalize(); });
    return { pts, nrm };
  };
  const crown = (z: number) => section(z).row[nr / 2].y;
  // the side glass at z: its lowest and highest points, or null where there is none
  const glassBand = (z: number): [number, number] | null => {
    const { row, c } = section(z); let lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= nr / 2; j++) if (c[j]) { lo = Math.min(lo, row[j].y); hi = Math.max(hi, row[j].y); }
    return lo < hi ? [lo, hi] : null;
  };
  const sillTop = (z: number) => glassBand(z)?.[0] ?? Math.min(S.belt + 0.03, crown(z) - 0.06);
  // a strip up the side at z from y0 to y1, w long, d proud of the skin
  const strip = (fc: Faces, z: number, side: 1 | -1, y0: number, y1: number, w: number, d: number, z1 = z + w / 2, z0 = z - w / 2) => {
    const { pts, nrm } = sidePath(z, side, y0, y1);
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k].clone().addScaledVector(nrm[k], d), b = pts[k + 1].clone().addScaledVector(nrm[k + 1], d);
      fc.quad(v3(a.x, a.y, z0), v3(a.x, a.y, z1), v3(b.x, b.y, z1), v3(b.x, b.y, z0), nrm[k].clone().add(nrm[k + 1]).normalize());
    }
  };
  // a point d proud of the side at (z, y), and the skin's normal there
  const sideAt = (z: number, side: 1 | -1, y: number, d = 0) => {
    const { pts, nrm } = sidePath(z, side, y - 0.01, y + 0.01);
    if (pts.length < 2) { const x = Math.abs(section(z).row[0].x); return { p: v3(side * (x + d), y, z), n: v3(side, 0, 0) }; }   // above the side
    const n = nrm[0].clone().add(nrm[nrm.length - 1]).normalize();
    return { p: pts[0].clone().lerp(pts[pts.length - 1], 0.5).addScaledVector(n, d), n };
  };
  const D = DOORS[kind];
  for (const sd of [1, -1] as const) {
    // the doors' cut lines: from the sill (or the arch) up to the glass
    for (const z of D.cuts) strip(f.seam, z, sd, section(z).yb + 0.012, Math.min(sillTop(z), crown(z) - 0.06) - 0.004, 0.014, 0.01);
    // the pillars across the glass band, a little over its edges
    for (const [z, w] of D.pillars) { const g = glassBand(z); if (g) strip(f.seam, z, sd, g[0] - 0.012, g[1] + 0.012, w, 0.01); }
    // handles: a dark grip just below the glass (lower on a truck's tall door)
    for (const z of D.handles) {
      const { p, n } = sideAt(z, sd, sillTop(z) - (truck ? 0.38 : 0.08), 0.01), u = v3(0, 0.017, 0);
      f.handle.quad(v3(p.x, p.y - u.y, z - 0.07), v3(p.x, p.y - u.y, z + 0.07), v3(p.x, p.y + u.y, z + 0.07), v3(p.x, p.y + u.y, z - 0.07), n);
    }
  }
  // door mirrors, at the door's front top corner
  {
    const zm = S.ws0 + (S.rig ? 0.1 : 0.2), ym = sillTop(zm);
    for (const sd of [1, -1] as const) {
      const xs = Math.abs(sideAt(zm, sd, ym).p.x), box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; };
      if (truck) {
        const hw = 0.2, hh = 0.42, hd = 0.08, xc = xs + 0.32, yc = ym + 0.3, xa = xc - hw / 2 - xs + 0.03;
        out.push(tint(box(hw, hh, hd, sd * xc, yc, zm), TRIM.black));
        for (const dy of [-0.15, 0.15]) out.push(tint(box(xa, 0.025, 0.025, sd * (xs - 0.02 + xa / 2), yc + dy, zm), TRIM.black));
        f.glass.quad(v3(sd * (xc - hw / 2 + 0.015), yc - hh / 2 + 0.02, zm + hd / 2 + 0.003), v3(sd * (xc + hw / 2 - 0.015), yc - hh / 2 + 0.02, zm + hd / 2 + 0.003),
          v3(sd * (xc + hw / 2 - 0.015), yc + hh / 2 - 0.02, zm + hd / 2 + 0.003), v3(sd * (xc - hw / 2 + 0.015), yc + hh / 2 - 0.02, zm + hd / 2 + 0.003), v3(0, 0, 1));
      } else {
        const big = kind === 'suv' || kind === 'pickup' || kind === 'van';
        const mw = big ? 0.24 : 0.2, mh = big ? 0.15 : 0.12, md = 0.09, xc = xs + 0.06 + mw / 2, yc = ym + mh / 2 - 0.005;
        // the pod: a box whose nose is lower and swept back at its outboard end
        const pod = new THREE.BoxGeometry(mw, mh, md), pp = pod.attributes.position;
        for (let i = 0; i < pp.count; i++) if (pp.getZ(i) < 0) { pp.setY(i, pp.getY(i) * 0.72); if (pp.getX(i) * sd > 0) pp.setZ(i, pp.getZ(i) + 0.03); }
        pod.computeVertexNormals(); pod.translate(sd * xc, yc, zm);
        out.push(tint(pod, TRIM.black), tint(box(0.09, 0.03, 0.05, sd * (xs + 0.035), ym + 0.012, zm + 0.01), TRIM.black));
        const gw = mw / 2 - 0.016, gh = mh / 2 - 0.016, gz = zm + md / 2 + 0.003;
        f.glass.quad(v3(sd * (xc - gw), yc - gh, gz), v3(sd * (xc + gw), yc - gh, gz), v3(sd * (xc + gw), yc + gh, gz), v3(sd * (xc - gw), yc + gh, gz), v3(0, 0, 1));
      }
    }
  }
  if (!S.rig) {
    // wheel-arch liners: a dark tunnel just inside each arch's cut, closed by a wall on the inboard side
    const R = (S.r + 0.06) * 0.985, Ry = R * 0.95, n = 6;
    for (const za of zA) {
      const xo = Math.abs(section(za).row[0].x) - 0.012, xi = xo - 0.3;
      const arc = Array.from({ length: n + 1 }, (_, k) => { const t = (Math.PI * k) / n; return [S.r + Ry * Math.sin(t), za - R * Math.cos(t)]; });
      for (const sd of [1, -1] as const) for (let k = 0; k < n; k++) {
        const [y0, z0] = arc[k], [y1, z1] = arc[k + 1], tm = (Math.PI * (k + 0.5)) / n;
        f.liner.quad(v3(sd * xi, y0, z0), v3(sd * xo, y0, z0), v3(sd * xo, y1, z1), v3(sd * xi, y1, z1), v3(0, -Math.sin(tm), Math.cos(tm)));
        f.liner.tri(v3(sd * xi, S.r, za), v3(sd * xi, y0, z0), v3(sd * xi, y1, z1), v3(sd, 0, 0));
      }
    }
    // the lower sills between the arches, in dark plastic
    const z0 = zA[0] + S.r + 0.08, z1 = zA[1] - S.r - 0.08;
    for (const sd of [1, -1] as const) strip(f.sill, (z0 + z1) / 2, sd, S.sill - 0.01, S.sill + (tall ? 0.12 : 0.09), 0, 0.006, z1, z0);
    // licence plates: the front one between the bumper and the grille, the back one low on the tail
    // (o.fascia: on the bumper cover's face, and over the back one)
    if (plates) out.push(...plate(fr, 0, plates.front[0], plates.front[1] - 0.002, false), ...plate(fr, 0, plates.back[0], plates.back[1] + 0.002, true));
    else out.push(...plate(fr, 0, S.sill + 0.22, zF - 0.016, false), ...plate(fr, 0, S.sill + (kind === 'boxTruck' ? 0.32 : 0.3), zR + 0.016, true));
  }
  // the third brake light: centred under the roof's back edge, laid on the slope there
  if (!truck) {
    const yc = S.roof - 0.07; let zc = zR;
    while (zc > 0 && crown(zc) < yc) zc -= 0.005;
    const slope = (crown(zc + 0.01) - crown(zc - 0.01)) / 0.02, n = v3(0, 1, -slope).normalize();
    const c = new THREE.PlaneGeometry(0.3, 0.035); c.rotateX(Math.atan2(-n.y, n.z)); c.translate(0, crown(zc), zc); c.translate(n.x * 0.008, n.y * 0.008, n.z * 0.008);
    out.push(tint(c, TRIM.tail));
  }
  for (const [k, fc] of Object.entries(f)) if (!fc.empty) out.push(fc.geo(DETAIL[k as keyof typeof f]));
  return out;
}

// ------------------------------------------------------------------------------------------------ front and rear fascia
// (2026-12-09, the owner: the parked cars' grilles and front bumpers "read as flat panels up close") o.fascia, which
// only the venues' parked cars pass (the driving game's traffic, Lot 57 and the net cars build exactly as before): in
// place of the flat black grille plane, the flat bumper strips and the flat lamp cards, shaped parts with depth.
//   - bumper covers front and back: a shell that stands proud of the nose (and the tail) and wraps back along the sides
//     toward the wheel arches, chamfered top and bottom so the coat catches its edges, its face bowed a little in plan;
//     in the paint (the pickup's are chrome); a dark lower lip under each
//   - the front: a recessed grille (a dark opening set into the nose, a raised surround, horizontal blades or bars
//     standing in it: five thin blades on the sedan, bars on the SUV and the van, two heavy chrome bars on the pickup,
//     gloss-black slats on the coupe) with a plain oval badge (no brand); headlamp units (a dark bezel, a chrome
//     reflector, two projector lenses and a light strip, wrapping round onto the side); a lower intake with a bar across
//     it, the plate on the bumper's face, fog lamp pockets and amber corner lamps
//   - the back: tail lamp units standing proud of the tail (a red lens, a darker inner bar, a white reversing
//     segment), red reflectors in the bumper's corners, a dark diffuser, exhaust tips (two on the sedan and the coupe,
//     one on the SUV), the boot or tailgate's shut line (the van's rear doors' seam, the pickup's tailgate handle)
// 'light' (the far cars): the covers with fewer points, the grille's surround and opening without its blades, the
// lamps as flat units without the wraps.
const FASCIA: Record<'sedan' | 'coupe' | 'suv' | 'pickup' | 'van', { gw: number; blades: number; bh: number; frame: readonly number[]; blade: readonly number[]; tips: number; chromeBumper?: boolean }> = {
  sedan: { gw: 0.5, blades: 5, bh: 0.012, frame: TRIM.chrome, blade: [0.16, 0.165, 0.17], tips: 2 },
  coupe: { gw: 0.56, blades: 6, bh: 0.01, frame: TRIM.black, blade: TRIM.black, tips: 2 },
  suv: { gw: 0.56, blades: 3, bh: 0.026, frame: TRIM.chrome, blade: [0.2, 0.205, 0.21], tips: 1 },
  pickup: { gw: 0.62, blades: 2, bh: 0.05, frame: TRIM.chrome, blade: TRIM.chrome, tips: 0, chromeBumper: true },
  van: { gw: 0.5, blades: 3, bh: 0.022, frame: TRIM.black, blade: TRIM.black, tips: 0 },
};
function fascia(kind: TrafficKind, S: TrafficSpec, zA: [number, number], section: (z: number) => { row: V3[]; yb: number }, nr: number, light: boolean) {
  const F = FASCIA[kind as keyof typeof FASCIA];
  const zF = -S.len / 2, zR = S.len / 2, W2 = S.wid / 2;
  const paint: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  // the body's half-width at (z, y) (its right side), from the loft's own section
  const sideX = (z: number, y: number) => {
    const { row } = section(Math.min(zR, Math.max(zF, z)));
    if (y <= row[0].y) return row[0].x;
    for (let j = 0; j < nr / 2; j++) { const a = row[j], b = row[j + 1]; if (y <= b.y) return a.x + (b.x - a.x) * ((y - a.y) / Math.max(1e-6, b.y - a.y)); }
    return row[nr / 2].x;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: readonly number[], out = trim) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); out.push(tint(b, c)); };
  // a flat card facing out of the end (s = -1 the nose, +1 the tail) at z
  const card = (w: number, h: number, x: number, y: number, z: number, c: readonly number[], s: number, out = trim) => { const p = new THREE.PlaneGeometry(w, h); if (s < 0) p.rotateY(Math.PI); p.translate(x, y, z); out.push(tint(p, c)); };
  const ends = [{ s: -1, z0: zF, za: zA[0] }, { s: 1, z0: zR, za: zA[1] }] as const;
  const covers: { s: number; y0: number; y1: number; face: (x: number) => number; xc: number }[] = [];
  for (const { s, z0, za } of ends) {
    // ---- the bumper cover: an outline in plan (right side's back end, forward round the corner, across, back down the
    // left side), lofted through a profile of heights (closing in to the body at the top and bottom)
    const hE = (s < 0 ? S.hood : S.deck) - S.sill;
    const y0 = S.sill - 0.04, y1 = S.sill + Math.min(0.34, hE * (s < 0 ? 0.42 : 0.36)), ym = (y0 + y1) / 2;
    const p = 0.06, bow = 0.02, wrap = Math.min(0.42, Math.abs(za - z0) - S.r - 0.06 - 0.05);
    // (the nose's own cap at z0 is inset by the loft's end rounding; 3 cm back the body is at full width)
    const xf = sideX(z0 - s * 0.03, ym) + 0.012, rx = 0.12, xc = xf - rx;
    const face = (x: number) => z0 + s * (p + bow * (1 - Math.min(1, (x / xc) ** 2)));
    type O = { x: number; z: number; ax: number; az: number };   // the point and where it meets the body
    const half: O[] = [];
    // (along the side it stands 12 mm proud, tapering into the skin at its back end)
    const ts = light ? [wrap, 0.08, 0.03] : [wrap, wrap * 0.6, 0.2, 0.1, 0.05, 0.03];
    for (const t of ts) { const z = z0 - s * t; half.push({ x: sideX(z, ym) + (t === wrap ? 0.003 : 0.012), z, ax: sideX(z, ym) - 0.012, az: z }); }
    for (const a of light ? [0, 0.5] : [0, 0.2, 0.45, 0.7, 0.9]) {   // the corner: a quarter ellipse from the side to the face
      const th = a * Math.PI / 2, x = xc + rx * Math.cos(th), z = z0 + s * p * Math.sin(th);
      half.push({ x, z, ax: Math.min(x, sideX(z0, ym) - 0.012), az: z0 - s * 0.01 });
    }
    for (const u of light ? [0.5] : [0.75, 0.5, 0.25]) { const x = xc * u; half.push({ x, z: face(x), ax: x, az: z0 - s * 0.01 }); }
    const ring: O[] = [...half, { x: 0, z: face(0), ax: 0, az: z0 - s * 0.01 }, ...half.slice().reverse().map((o) => ({ x: -o.x, z: o.z, ax: -o.ax, az: o.az }))];
    // the profile: [height, how far in toward the body (0 the cover's face, 1 the body)] with the chamfers in metres
    const prof: [number, number, number][] = light ? [[y0, 1, 0], [y0 + 0.02, 0, 0], [y1 - 0.025, 0, 0], [y1, 1, 0]]
      : [[y0, 1, 0], [y0, 0, 0.02], [y0 + 0.03, 0, 0], [y1 - 0.04, 0, 0], [y1 - 0.008, 0, 0.025], [y1, 1, 0]];
    const rows = prof.map(([y, k, ch]) => ring.map((o, i) => {
      if (k) return v3(o.ax, y, o.az);
      // the chamfer: in along the outline's own normal (from its neighbours)
      const a = ring[Math.max(0, i - 1)], b = ring[Math.min(ring.length - 1, i + 1)];
      let nx = b.z - a.z, nz = -(b.x - a.x); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (nx * o.x + nz * (o.z - (z0 - s * 0.5)) < 0) { nx = -nx; nz = -nz; }
      return v3(o.x - nx * ch, y, o.z - nz * ch);
    }));
    const g = gridGeo(rows);
    // wind it to face out: the face's middle at mid height must point away from the body
    const nn = g.attributes.normal, mid = 2 * ring.length + Math.floor(ring.length / 2);
    if (nn.getZ(mid) * s < 0) { const I = g.index!.array as unknown as number[]; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.index!.needsUpdate = true; g.computeVertexNormals(); }
    g.deleteAttribute('uv');
    if (F.chromeBumper) trim.push(tint(g, TRIM.chrome)); else paint.push(g);
    covers.push({ s, y0, y1, face, xc });
    // the dark lower lip under it, and the diffuser's fins at the back
    box(xc * 1.7, 0.035, 0.05, 0, y0 + 0.012, face(0) - s * 0.02, TRIM.black);
  }
  const [cf, cr] = covers;
  // ---- the front
  {
    const faceTop = S.hood - 0.14, yg0 = cf.y1 + 0.03, yg1 = Math.max(yg0 + 0.12, Math.min(faceTop - 0.025, S.hood - 0.17)), gh = yg1 - yg0;
    const gw = S.wid * F.gw, yc = (yg0 + yg1) / 2, fz = zF;
    // the opening: a dark panel on the nose, a surround standing 3 cm proud
    card(gw, gh, 0, yc, fz - 0.003, DETAIL.seam, -1);
    const t = 0.028, d = 0.035;
    box(gw + 2 * t, t, d, 0, yg1 + t / 2, fz - d / 2 + 0.006, F.frame); box(gw + 2 * t, t, d, 0, yg0 - t / 2, fz - d / 2 + 0.006, F.frame);
    for (const sd of [1, -1]) box(t, gh, d, sd * (gw / 2 + t / 2), yc, fz - d / 2 + 0.006, F.frame);
    if (!light) {
      // the blades, evenly in the opening, set back a little from the surround's face
      for (let k = 0; k < F.blades; k++) { const y = yg0 + (gh * (k + 1)) / (F.blades + 1); box(gw, F.bh, 0.022, 0, y, fz - 0.014, F.blade); }
      // a vertical bar down the middle of the SUV's and the van's grille
      if (kind === 'suv' || kind === 'van') box(0.02, gh, 0.022, 0, yc, fz - 0.014, F.blade);
      // the badge: a plain oval
      const b = new THREE.CircleGeometry(0.05, 14); b.scale(1.3, 0.75, 1); b.rotateY(Math.PI); b.translate(0, yc, fz - 0.03); trim.push(tint(b, TRIM.chrome));
    }
    // headlamps: from the grille's surround out to near the corner, at the top of the nose
    const lx0 = gw / 2 + t + 0.03, lx1 = W2 - 0.035, lw = lx1 - lx0, lh = Math.min(0.12, gh * 0.7), ly = Math.min(yg1, S.hood - 0.115) - lh / 2 + 0.01;
    for (const sd of [1, -1]) {
      const lc = sd * (lx0 + lx1) / 2;
      box(lw + 0.024, lh + 0.024, 0.05, lc, ly, fz - 0.012, TRIM.black);                  // the bezel
      card(lw, lh, lc, ly, fz - 0.038, TRIM.chrome, -1, lamps);                          // the reflector
      card(lw * 0.9, 0.014, lc, ly + lh / 2 - 0.016, fz - 0.04, TRIM.head, -1, lamps);    // the light strip
      if (!light) for (const u of [0.28, 0.68]) {
        const pr = new THREE.CircleGeometry(Math.min(0.032, lh * 0.3), 12); pr.rotateY(Math.PI); pr.translate(sd * (lx0 + lw * u), ly - 0.01, fz - 0.041); lamps.push(tint(pr, TRIM.head));
      }
      // amber corner lamps on the bumper's top corners, fog lamp pockets low in it
      card(0.12, 0.03, sd * (cf.xc - 0.02), cf.y1 - 0.045, cf.face(cf.xc - 0.02) - 0.004, TRIM.amber, -1, lamps);
      if (!light) {
        card(0.13, 0.07, sd * cf.xc * 0.78, cf.y0 + 0.1, cf.face(cf.xc * 0.78) - 0.003, TRIM.black, -1);
        const fg = new THREE.CircleGeometry(0.026, 10); fg.rotateY(Math.PI); fg.translate(sd * cf.xc * 0.78, cf.y0 + 0.1, cf.face(cf.xc * 0.78) - 0.006); lamps.push(tint(fg, TRIM.head));
      }
    }
    // the wraps: the lamp's lens carried round onto the side for 12 cm
    if (!light) {
      const f = new Faces(), fs = new Faces();
      for (const sd of [1, -1]) for (let k = 0; k < 3; k++) {
        const za = fz + 0.015 + k * 0.04, zb = za + 0.04, ya = ly - lh / 2 + 0.01, yb = ly + lh / 2 - 0.01;
        const P = (z: number, y: number, d: number) => v3(sd * (sideX(z, y) + d), y, z);
        f.quad(P(za, ya, 0.005), P(zb, ya, 0.005), P(zb, yb, 0.005), P(za, yb, 0.005), v3(sd, 0, 0));
        fs.quad(P(za, yb - 0.022, 0.008), P(zb, yb - 0.022, 0.008), P(zb, yb - 0.008, 0.008), P(za, yb - 0.008, 0.008), v3(sd, 0, 0));
      }
      lamps.push(f.geo(TRIM.chrome), fs.geo(TRIM.head));
    }
    // the lower intake across the bumper's face, a bar across it (the plate sits over its middle)
    const iy = cf.y0 + 0.1, ih = 0.1, iw = cf.xc * 1.2;
    const strip = (w: number, h: number, y: number, dz: number, c: readonly number[]) => {
      const fcs = new Faces(), n = light ? 1 : 4;
      for (let k = 0; k < n; k++) { const xa = -w / 2 + (w * k) / n, xb = xa + w / n; fcs.quad(v3(xa, y - h / 2, cf.face(xa) - dz), v3(xb, y - h / 2, cf.face(xb) - dz), v3(xb, y + h / 2, cf.face(xb) - dz), v3(xa, y + h / 2, cf.face(xa) - dz), v3(0, 0, -1)); }
      trim.push(fcs.geo(c));
    };
    strip(iw, ih, iy, 0.002, DETAIL.seam);
    if (!light) strip(iw, 0.018, iy, 0.006, TRIM.black);
  }
  // ---- the back
  {
    // (the van's lamps stand tall up the corners, the others' across the top of the tail)
    const faceTop = S.deck - 0.12, rz = zR, van = kind === 'van';
    const lh = van ? 0.5 : Math.min(0.16, faceTop - cr.y1 - 0.12), ly = van ? cr.y1 + 0.42 : faceTop - 0.03 - lh / 2;
    const lw = S.wid * (van ? 0.08 : kind === 'pickup' ? 0.1 : 0.2), lx1 = W2 - 0.03;
    for (const sd of [1, -1]) {
      const lc = sd * (lx1 - lw / 2);
      box(lw, lh, 0.04, lc, ly, rz - 0.005, TRIM.tail, lamps);                                      // the lens unit
      if (!light) {
        card(lw * 0.8, 0.022, lc, ly, rz + 0.0155, [0.3, 0.01, 0.012], 1, lamps);                     // the darker inner bar
        card(lw * 0.3, lh * 0.3, sd * (lx1 - lw * 0.78), ly - lh * 0.22, rz + 0.0155, TRIM.head, 1, lamps);   // reversing
      }
      // reflectors in the bumper's corners
      card(0.1, 0.025, sd * (cr.xc - 0.04), cr.y0 + 0.11, cr.face(cr.xc - 0.04) + 0.004, TRIM.tail, 1, lamps);
    }
    if (!light) {
      // the shut line: across the tail just over the bumper (boot, tailgate), the van's doors' seam
      if (kind !== 'van') card(S.wid * 0.62, 0.008, 0, cr.y1 + 0.03, rz + 0.004, DETAIL.seam, 1);
      else card(0.01, faceTop - cr.y1 - 0.08, 0, (faceTop + cr.y1) / 2, rz + 0.004, DETAIL.seam, 1);
      if (kind === 'pickup') box(0.2, 0.05, 0.02, 0, faceTop - 0.06, rz + 0.005, TRIM.black);
      // exhaust tips poking out of the diffuser
      for (let k = 0; k < F.tips; k++) {
        const x = F.tips === 1 ? cr.xc * 0.6 : (k ? -1 : 1) * cr.xc * 0.62, zt = cr.face(Math.abs(x)) - 0.01;
        const c = new THREE.CylinderGeometry(0.04, 0.04, 0.09, 10, 1, true); c.rotateX(Math.PI / 2); c.translate(x, cr.y0 + 0.035, zt); trim.push(tint(c, TRIM.chrome));
        const e = new THREE.CircleGeometry(0.034, 10); e.translate(x, cr.y0 + 0.035, zt + 0.03); trim.push(tint(e, DETAIL.seam));
      }
    }
  }
  return { paint, trim, lamps, plate: { front: [covers[0].y1 - 0.11, covers[0].face(0)] as [number, number], back: kind === 'pickup' ? [(cr.y0 + cr.y1) / 2 + 0.03, cr.face(0)] as [number, number] : [cr.y1 + 0.13, zR] as [number, number] } };
}

export function trafficMaterials(paint: number, q: Quality) {
  return {
    paint: M.paint(paint, q, [], { key: 'traffic', flake: 0.2 }),
    glass: once('m.tglass', () => new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2 })),
    trim: once('m.ttrim', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 })),
    lamp: once('m.tlamp', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.0 })),
  };
}

export interface TrafficParts { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry; trim: THREE.BufferGeometry; lamps: THREE.BufferGeometry; spec: TrafficSpec & { zA: [number, number]; axles: number[] } }

// merge parts into one geometry with position, normal, uv and (if any part has it) colour, and bake the AO heuristic
function mergePart(parts: THREE.BufferGeometry[]) {
  const clean = parts.map((p) => {
    const x = p.index ? p : p.setIndex([...Array(p.attributes.position.count).keys()]);
    if (!x.attributes.normal) x.computeVertexNormals();
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) x.deleteAttribute(k);
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
    return x;
  });
  const hasColor = clean.some((p) => p.attributes.color);
  for (const p of clean) if (hasColor && !p.attributes.color) tint(p, [1, 1, 1]); else if (!hasColor && p.attributes.color) p.deleteAttribute('color');
  return bakeAO(mergeAll(clean), (p, n) => (0.6 + 0.4 * sstep(0.1, 1.0, p.y)) * (n.y < -0.4 ? 0.6 : 1));
}

/**
 * o.lod 'far' (2026-12-09, the venues' parked cars past the nearest few): the same loft and details at fewer sections
 * (24 x 12 for 44 x 18) and plainer wheels (10-sided tyres, flat discs), about 1,100 triangles for the phone model's
 * 3,050. o.rims (the venues' parked cars up close): five-spoke rims with a dark barrel, a lip and a hub in place of
 * the flat disc. o.fascia (the same cars, 2026-12-09): shaped bumpers, grille and lamp units front and back in place of
 * the flat planes ('full' up close, 'light' further off; the five car kinds only, see fascia() above). None of them
 * changes anything the driving game builds (it passes none).
 */
export function trafficParts(kind: TrafficKind, quality: Quality = 'high', o: { wheels?: boolean; lod?: 'far'; rims?: boolean; fascia?: 'full' | 'light' } = {}): TrafficParts {
  const S = TRAFFIC_SPECS[kind], q = quality, far = o.lod === 'far';
  const fx = o.fascia && kind in FASCIA ? o.fascia : undefined;
  const L2 = S.len / 2, W2 = S.wid / 2, zF = -L2, zR = L2;
  const tall = kind === 'van' || kind === 'boxTruck';
  // section squareness (sides, top) and how much the hood narrows ahead of the cab: a tractor is boxy with a narrow hood
  const sq = kind === 'semi' ? [0.12, 0.1] : [0.25, 0.2], hoodIn = kind === 'semi' ? 0.2 : 0;
  // the rig's loft is its tractor, built in the tractor's own frame and moved to the front of the rig at the end
  const dz = S.rig ? -S.rig.total / 2 + S.len / 2 : 0;
  const zA: [number, number] = S.rig ? [S.rig.axles[0] - dz, S.rig.axles[1] - dz] : [-S.wb / 2 + (tall ? -0.35 : -0.15), S.wb / 2 + (tall ? -0.35 : -0.15)];
  // the body: sections along z, a rounded box whose top follows hood, glass, roof and deck
  const topAt = curve([[zF, S.hood - 0.08], [zF + 0.25, S.hood], [S.ws0, S.hood + 0.04], [S.ws1, S.roof], [S.box ? S.box[0] : S.bl0 - 0.05, S.roof], [S.bl0, S.box ? S.roof : S.roof - 0.02], [S.bl1, S.deck], [zR - 0.15, S.deck], [zR, S.deck - 0.06]]);
  const cabTop = (z: number) => (S.bed !== undefined && z > S.bl1 ? S.belt : topAt(z));
  const ns = far ? 24 : q === 'high' ? 70 : 44, nr = far ? 12 : q === 'high' ? 26 : 18;
  // the section at z: its points around the half-section (right side up, over, left side down) and which are glass;
  // the loft samples it ns + 1 times, and the trim's details below are laid on it
  const section = (z: number) => {
    const endR = Math.min(1, Math.min(z - zF, zR - z) / 0.22), end = 1 - Math.sqrt(Math.max(0, 1 - endR * endR));
    const w = W2 - 0.12 * end - hoodIn * (1 - sstep(S.ws0 - 0.55, S.ws0 + 0.05, z)), top = cabTop(z) - 0.06 * end;
    let yb = S.sill;
    for (const za of zA) { const e = Math.abs(z - za), R = S.r + 0.06; if (e < R) yb = Math.max(yb, S.r + Math.sqrt(R * R - e * e) * 0.95); }
    const row: V3[] = [], c: number[] = [];
    const green = top > S.belt + 0.05 && !(S.box && z > S.box[0]);
    for (let j = 0; j <= nr; j++) {
      const u = j / nr, a = u * Math.PI;              // around the half-section: right side up, over, left side down
      const sx = Math.cos(a), sy = Math.sin(a);
      // a rounded-box section with tumblehome above the belt
      const k = Math.pow(Math.abs(sx), sq[0]) * Math.sign(sx), yy = Math.pow(sy, sq[1]);
      let y = yb + (top - yb) * yy, x = w * k;
      if (green && y > S.belt) { const f = (y - S.belt) / Math.max(0.01, top - S.belt); x *= 1 - 0.14 * f * f; }
      row.push(v3(x, y, z));
      c.push(green && y > S.belt + 0.04 && y < top - 0.07 && z > S.ws0 + 0.04 && z < Math.min(S.glassEnd ?? 1e9, Math.max(S.bl1, S.ws1 + 0.3)) - 0.04 ? 1 : 0);
    }
    return { row, c, yb };
  };
  const rows: V3[][] = [], cls: number[][] = [];
  for (let i = 0; i <= ns; i++) { const sc = section(zF + (zR - zF) * (i / ns)); rows.push(sc.row); cls.push(sc.c); }
  const body = gridGeo(rows, { flip: true });
  // the windscreen and the back glass: the slopes between bonnet, roof and deck, inside their pillars (2026-12-22: the
  // class above is the side glass only, so both had stayed body paint)
  const slope = (i: number, j: number) => {
    if (Math.abs(j / nr - 0.5) > 0.251 || Math.abs((j + 1) / nr - 0.5) > 0.251) return false;
    const a = rows[i][nr / 2], b = rows[i + 1][nr / 2], z = (a.z + b.z) / 2;
    return (a.y + b.y) / 2 > S.belt + 0.06 && Math.abs(b.y - a.y) > 0.3 * (b.z - a.z) && (z > S.ws0 && z < S.ws1 || !S.box && !S.rig && kind !== 'van' && z > S.bl0 - 0.05 && z < S.bl1 + 0.07);
  };
  const idx = body.index!.array, paintI: number[] = [], glassI: number[] = [];
  for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) {
    const k = (i * nr + j) * 6, glassy = cls[i][j] + cls[i + 1][j] + cls[i][j + 1] + cls[i + 1][j + 1] >= 3 || slope(i, j);
    (glassy ? glassI : paintI).push(...Array.from(idx.slice(k, k + 6)));
  }
  const bp = body.clone(); bp.setIndex(paintI);
  const bg = body.clone(); bg.setIndex(glassI);
  // nose and tail caps
  const cap = (i: number, back: boolean) => { const r = rows[i], s = new THREE.Shape(); s.moveTo(r[0].x, r[0].y); for (const p of r.slice(1)) s.lineTo(p.x, p.y); s.closePath(); const c2 = new THREE.ShapeGeometry(s, 2); if (!back) c2.rotateY(Math.PI); c2.translate(0, 0, r[0].z); return c2; };
  const paintParts: THREE.BufferGeometry[] = [bp, cap(0, false), cap(ns, true)];
  const trim: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  // the box on a box truck, the bed walls on a pickup
  if (S.box) { const b = new THREE.BoxGeometry(S.wid + 0.04, S.roof - S.sill - 0.15, S.box[1] - S.box[0], 2, 2, 4); b.translate(0, (S.roof + S.sill + 0.15) / 2, (S.box[0] + S.box[1]) / 2); trim.push(tint(b, TRIM.box)); }
  if (S.bed !== undefined) { const b = new THREE.BoxGeometry(S.wid - 0.2, 0.06, zR - S.bl1 - 0.15); b.translate(0, S.belt - 0.45, (S.bl1 + zR) / 2); trim.push(tint(b, TRIM.black)); }
  // grille, bumpers, lamps, mirrors
  const fr = (w: number, h: number, x: number, y: number, z: number, c: readonly number[], back = false) => { const p = new THREE.PlaneGeometry(w, h); if (!back) p.rotateY(Math.PI); p.translate(x, y, z); return tint(p, c); };
  const fa = fx ? fascia(kind, S, zA, section, nr, fx === 'light') : null;
  if (fa) { paintParts.push(...fa.paint); trim.push(...fa.trim); lamps.push(...fa.lamps); }
  else {
    trim.push(fr(S.wid * 0.5, (S.hood - S.sill) * 0.35, 0, S.sill + (S.hood - S.sill) * 0.6, zF - (S.rig ? 0.03 : 0.012), TRIM.black));
    trim.push(fr(S.wid - 0.1, 0.12, 0, S.sill + 0.08, zF - 0.012, TRIM.black));
    if (!S.rig) trim.push(fr(S.wid - 0.1, 0.12, 0, S.sill + 0.08, zR + 0.012, TRIM.black, true));
    for (const sd of [1, -1]) {
      lamps.push(fr(S.wid * 0.18, 0.09, sd * W2 * 0.7, S.hood - 0.12, zF - 0.014, TRIM.head));
      if (!S.rig) lamps.push(fr(S.wid * 0.12, 0.16, sd * W2 * 0.78, (S.box ? 1.0 : S.deck - 0.14), zR + 0.014, TRIM.tail, true));
    }
  }
  trim.push(...bodyDetails(kind, S, zA, section, nr, fr, fa?.plate));
  for (const p of paintParts) if (p.attributes.color) p.deleteAttribute('color');
  if (S.rig) {
    const R = S.rig, [t0, t1] = R.trailer, [y0, y1] = R.trailerY, tw = S.wid + 0.1, tl = t1 - t0, tz = (t0 + t1) / 2;
    const put = (w: number, h: number, l: number, x: number, y: number, z: number, c: readonly number[]) => { const b = new THREE.BoxGeometry(w, h, l); b.translate(x, y, z); trim.push(tint(b, c)); };
    // the tractor, in its own frame: chrome grille surround and bumper, sun visor, the roof fairing in paint, exhaust
    // stacks, fuel tanks between the axles, frame rails back under the trailer and the fifth wheel over the tandem
    const tandem = (R.axles[1] + R.axles[2]) / 2 - dz;
    trim.push(fr(S.wid * 0.62, (S.hood - S.sill) * 0.55, 0, S.sill + (S.hood - S.sill) * 0.55, zF - 0.015, TRIM.chrome));
    put(S.wid + 0.1, 0.24, 0.14, 0, S.sill + 0.12, zF + 0.04, TRIM.chrome);
    trim.push(...plate(fr, 0, S.sill + 0.12, zF - 0.03, false));
    put(S.wid - 0.1, 0.05, 0.4, 0, S.roof - 0.02, S.ws1 - 0.1, TRIM.black);
    paintParts.push(wedge(S.wid - 0.3, S.ws1 + 0.3, S.bl1 - 0.1, S.roof - 0.08, S.roof + 0.05, y1 - 0.1));
    put(0.95, 0.08, 0.95, 0, 1.12, tandem, TRIM.black);
    for (const sd of [1, -1]) {
      const st = new THREE.CylinderGeometry(0.065, 0.065, S.roof - S.deck + 0.3, 10); st.translate(sd * (W2 - 0.05), (S.roof + S.deck) / 2 + 0.15, S.bl1 + 0.12); trim.push(tint(st, TRIM.chrome));
      const tk = new THREE.CylinderGeometry(0.32, 0.32, 1.5, 14); tk.rotateX(Math.PI / 2); tk.translate(sd * (W2 - 0.3), 0.74, (zA[0] + zA[1]) / 2 - 0.3); trim.push(tint(tk, TRIM.chrome));
      put(0.1, 0.26, R.axles[2] + 0.6 - dz - S.ws1, sd * 0.45, 0.92, (S.ws1 + R.axles[2] + 0.6 - dz) / 2, TRIM.black);
    }
    for (const g of [...paintParts, bg, ...trim, ...lamps]) g.translate(0, 0, dz);
    // the trailer, in the rig's frame
    put(tw, y1 - y0, tl, 0, (y0 + y1) / 2, tz, TRIM.box);                       // the box
    put(tw - 0.2, 0.22, tl - 0.6, 0, y0 - 0.11, tz, TRIM.black);                // the floor frame under it
    put(0.025, y1 - y0 - 0.3, 0.03, 0, (y0 + y1) / 2, t1 + 0.012, TRIM.black);  // the seam between the rear doors
    put(tw - 0.3, 0.12, 0.08, 0, 0.55, t1 - 0.08, TRIM.black);                  // the underride guard
    trim.push(...plate(fr, -0.62, y0 + 0.17, t1 + 0.02, true));                  // the plate, between the lock rods
    for (const sd of [1, -1]) {
      put(0.14, y0 - 0.3, 0.14, sd * 0.55, (y0 - 0.3) / 2 + 0.3, t0 + 3.4, TRIM.black);   // landing gear
      put(0.62, 0.5, 0.02, sd * (S.track - 0.05), 0.28, R.axles[R.axles.length - 1] + 0.75, TRIM.black);  // mud flaps
      put(0.03, 0.7, tl * 0.5, sd * (tw / 2 - 0.03), y0 - 0.4, tz - 0.6, TRIM.box);       // side skirt
      put(0.012, 0.05, tl - 0.3, sd * (tw / 2 + 0.004), y0 + 0.12, tz, TRIM.tail);        // conspicuity tape
      for (const x of [0.4, 0.85]) put(0.03, y1 - y0 - 0.5, 0.035, sd * x, (y0 + y1) / 2, t1 + 0.02, TRIM.chrome);  // door lock rods
      lamps.push(fr(0.3, 0.16, sd * (tw / 2 - 0.3), y0 - 0.1, t1 + 0.014, TRIM.tail, true));
    }
  }
  const axles = S.rig ? S.rig.axles : [zA[0], zA[1]];
  // wheels: tyre torus and a rim disc, by vertex colour, at every axle of the finished frame (the game instances its
  // own, which turn)
  if (o.wheels ?? true) {
    for (const za of axles) for (const sd of [1, -1]) {
      const ty = new THREE.TorusGeometry(S.r - 0.07, 0.075, far ? 5 : 8, far ? 10 : q === 'high' ? 28 : 18); ty.rotateY(Math.PI / 2); ty.scale(1.6, 1, 1); ty.translate(sd * S.track, S.r, za);
      trim.push(tint(ty, TRIM.tyre));
      const rc = kind === 'boxTruck' || kind === 'semi' ? TRIM.box : TRIM.rim;
      if (o.rims && !far) trim.push(...spokeRim(S.r - 0.11, sd, sd * (S.track + 0.1), S.r, za, rc, q === 'high' ? 28 : 18));
      else { const rim = new THREE.CircleGeometry(S.r - 0.11, far ? 10 : 16); rim.rotateY(sd * Math.PI / 2); rim.translate(sd * (S.track + 0.1), S.r, za); trim.push(tint(rim, rc)); }
    }
  }
  return { paint: mergePart(paintParts), glass: mergePart([bg]), trim: mergePart(trim), lamps: mergePart(lamps), spec: { ...S, len: S.rig ? S.rig.total : S.len, zA, axles } };
}

export function buildTrafficCar(kind: TrafficKind, paint: number, quality: Quality = 'high'): THREE.Group {
  const parts = trafficParts(kind, quality), S = parts.spec, mats = trafficMaterials(paint, quality);
  const g = new THREE.Group();
  g.name = 'traffic-' + kind;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, name: string, shadow: boolean) => {
    if (!geo.attributes.position.count) return;
    const mesh = new THREE.Mesh(geo, m); mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true; g.add(mesh);
  };
  add(parts.paint, mats.paint, 'paint', true);
  add(parts.glass, mats.glass, 'glass', false);
  add(parts.trim, mats.trim, 'trim', true);
  add(parts.lamps, mats.lamp, 'lamps', false);
  g.add(contactPatch(S.len, S.wid, S.axles.flatMap((z) => [[-S.track, z], [S.track, z]] as [number, number][])));
  return g;
}

// a five-spoke rim facing out on side sd, its face at x: a dark barrel set back, the lip as a ring, five spokes from
// the hub to the lip standing a little proud, and a hub cap (each face wound to face out)
function spokeRim(R: number, sd: number, x: number, y: number, z: number, c: readonly number[], seg: number) {
  const out: THREE.BufferGeometry[] = [];
  const face = (g: THREE.BufferGeometry, dx: number, col: readonly number[]) => { g.rotateY(sd * Math.PI / 2); g.translate(x + sd * dx, y, z); out.push(tint(g, col)); };
  face(new THREE.CircleGeometry(R * 0.86, seg), -0.05, [0.07, 0.07, 0.075]);          // the barrel, in shadow
  face(new THREE.RingGeometry(R * 0.8, R, seg, 1), 0.004, c);                          // the lip
  const lipDark = new THREE.RingGeometry(R * 0.76, R * 0.8, seg, 1); face(lipDark, -0.012, [0.18, 0.185, 0.19]);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, sp = new THREE.BoxGeometry(0.035, R * 0.66, R * 0.17);
    sp.translate(0, R * 0.47, 0); sp.rotateX(a); sp.translate(x - sd * 0.012, y, z); out.push(tint(sp, c));
  }
  face(new THREE.CircleGeometry(R * 0.2, 10), 0.012, c);                              // the hub
  face(new THREE.CircleGeometry(R * 0.07, 6), 0.016, [0.2, 0.2, 0.21]);               // the centre cap's badge (plain)
  return out;
}

// a wedge across x: a trapezoid in (z, y), yFront high at z0 and yBack at z1, extruded w wide
function wedge(w: number, z0: number, z1: number, y0: number, yFront: number, yBack: number) {
  const s = new THREE.Shape(); s.moveTo(z0, y0); s.lineTo(z1, y0); s.lineTo(z1, yBack); s.lineTo(z0, yFront); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0);
  return g;
}

function mergeAll(parts: THREE.BufferGeometry[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  let base = 0;
  for (const p of parts) {
    const P = p.attributes.position, N = p.attributes.normal, U = p.attributes.uv, C = p.attributes.color;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); if (C) col.push(C.getX(i), C.getY(i), C.getZ(i)); }
    const I = p.index!; for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + base);
    base += P.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
