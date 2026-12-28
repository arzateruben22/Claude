// Somebody at the yoke. The OC Halo's canopy is clear glass, so from outside its driver's seat looked empty, two arms on
// the yoke and nobody behind them (the other cars' dark glass and seat shapes hide it). This is the character you drive as:
// the walking pages' own figure (onfoot/blocky/figure.ts) sat down in the seat, its own legs and shoes bent to the pedals, its
// arms left off (the driving arms are already there, PlayerCar), one draw call, still. From outside only; loaded on its own,
// after the car.
import * as T from 'three';
import { B } from '../onfoot/people/body';
import { lodMaterial } from '../onfoot/people/lod';
import { LIQUID } from '../preview/car-mats';
import { LOOKS } from '../onfoot/blocky/spec';
import { layout, buildFigure, type Layout } from '../onfoot/blocky/figure';
import { faceAtlas, FACE_IDS, type FaceId } from '../onfoot/blocky/faces';
import { canY, ROOM } from './halo-body';
import { fitted } from './wardrobe/fit';
import { dissolvable } from '../game/vehicle/dissolve';
import type { Selection } from './wardrobe/outfits';
import type { DriverLook, Presentation } from '../game/drivers';

export interface Seated { group: T.Group; tris: number; size: number; dispose(): void }
/** the shoulders' middle in the car (the driving arms' own height), how far the back leans in the seat, and the air kept under
 *  the canopy. A toy figure's head is large: the figure is as big as its own head and hat fit under the glass, up to `most` */
export const HEAD = { x: -.36, z: .145, shoulder: .9, lean: .16, air: .02, most: .84, least: .45 };
/** the legs in the car: the hip on the cushion, the knee past its front edge, the ankle behind the pedals, as high as its own shoe
 *  on its heel makes it (y, z), and how far apart. A toy's thigh is a hand long: it is drawn out to reach, as the driving arms are */
export const LEG = { hip: [.505, .1], knee: [.575, -.4], ankle: -.685, out: [.1, .12, .1], toe: .36 } as const;
const HEADS = new Set([B.neck, B.head]), TRUNK = new Set([B.hips, B.spine, B.chest, B.clavL, B.clavR]);
const LEGS = new Map([[B.thighL, -1], [B.thighR, 1], [B.shinL, -1], [B.shinR, 1], [B.footL, -1], [B.footR, 1], [B.toeL, -1], [B.toeR, 1]]);
const KEEP = (b: number) => HEADS.has(b) || TRUNK.has(b) || LEGS.has(b);
/** a point of the standing figure (it looks along +z, its left at +x) on the bone `b`, sat in the car at the size `s`; and a way
 *  out (a normal), turned alike */
type Sat = (b: number, x: number, y: number, z: number, way?: boolean) => T.Vector3;
function sit(y: Layout, s: number, sole: number): Sat {
  const c = Math.cos(HEAD.lean), n = Math.sin(HEAD.lean), dh = (y.headBase - y.shoulderTop) * s, bone = (a: readonly number[], b: readonly number[]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { l, y: (b[0] - a[0]) / l, z: (b[1] - a[1]) / l }; };
  const ct = Math.cos(LEG.toe), st = Math.sin(LEG.toe), ankle = [ROOM.floor + sole * s, LEG.ankle], th = bone(LEG.hip, LEG.knee), sh = bone(LEG.knee, ankle);
  return (b, x, py, z, way = false) => {
    if (!LEGS.has(b)) {
      if (HEADS.has(b)) return way ? new T.Vector3(-x, py, -z) : new T.Vector3(HEAD.x - x * s, HEAD.shoulder + dh * c + (py - y.headBase) * s, HEAD.z + dh * n - z * s);
      const dy = way ? py : (py - y.shoulderTop) * s, dz = way ? -z : -z * s, q = new T.Vector3(way ? -x : HEAD.x - x * s, dy * c - dz * n, dy * n + dz * c); if (!way) { q.y += HEAD.shoulder; q.z += HEAD.z; } return q;
    }
    const side = LEGS.get(b)!, thigh = b === B.thighL || b === B.thighR, shin = b === B.shinL || b === B.shinR;
    if (!thigh && !shin) {   // the shoe: on its heel, the toes up on the pedal
      const dy = way ? py : (py - y.ankleY) * s, dz = way ? -z : -z * s, q = new T.Vector3(way ? -x : HEAD.x + side * LEG.out[2] - (x + side * y.legX) * s, dy * ct - dz * st, dy * st + dz * ct); if (!way) { q.y += ankle[0]; q.z += ankle[1]; } return q;
    }
    // along the bone it is drawn out between the joints, across it as wide as the figure; its front turns up as the thigh comes level
    const S = thigh ? th : sh, [at, to] = thigh ? [LEG.hip, 0] : [LEG.knee, 1], top = thigh ? y.hipY : y.kneeY, len = thigh ? y.thigh : y.shin;
    if (way) return new T.Vector3(-x, -py * S.y - z * S.z, -py * S.z + z * S.y);
    const u = top - py, d = u < 0 ? u * s : u > len ? S.l + (u - len) * s : u / len * S.l, f = z * s, k = Math.min(1, Math.max(0, d / S.l));
    return new T.Vector3(HEAD.x + side * (LEG.out[to] + (LEG.out[to + 1] - LEG.out[to]) * k) - (x + side * y.legX) * s, at[0] + S.y * d - S.z * f, at[1] + S.z * d + S.y * f);
  };
}
/** how far the ankle stands over the floor (the figure's own metres): its shoe with the toes up, a heel's more than a
 *  trainer's, and the trouser's hem behind it */
function soleOf(y: Layout, s: number, pos: ArrayLike<number>, bone: ArrayLike<number>) {
  let d = 0; for (let n = 0; n < 3; n++) { const at = sit(y, s, d); let low = 9; for (let i = 0; i < bone.length; i++) if (LEGS.has(bone[i]) && bone[i] !== B.thighL && bone[i] !== B.thighR) low = Math.min(low, at(bone[i], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).y); d += (ROOM.floor + .006 - low) / s; }
  return d;
}
function sizeUnder(y: Layout, pos: ArrayLike<number>, bone: ArrayLike<number>, over = canY) {
  const up: number[] = []; for (let i = 0; i < bone.length; i++) if ((HEADS.has(bone[i]) || TRUNK.has(bone[i])) && pos[i * 3 + 1] > y.shoulderTop) up.push(i);
  const fits = (s: number) => { const at = sit(y, s, 0); return up.every((i) => { const p = at(bone[i], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); return p.y < over(p.x, p.z) - HEAD.air; }); };
  let a = HEAD.least, b = HEAD.most; if (fits(b)) return b;
  for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
  return a;
}

export function seatDriver(o: { character: string | null | undefined; look: DriverLook; presentation: Presentation; wardrobe?: Selection; high: boolean; over?: (x: number, z: number) => number }): Seated {
  const known = o.character && o.character in LOOKS ? o.character as FaceId : null, base = LOOKS[known ?? (o.presentation === 'f' ? 'leila-farahani' : 'mateo-reyes')];
  // (no character chosen: the archetype's own skin and sleeve, as its arms have them)
  const L = known ? fitted(base, o.wardrobe) : { ...base, skin: o.look.skin, outer: null, top: { ...base.top, color: o.look.sleeve ?? 0x5b6640 } };
  const y = layout(L), mb = buildFigure(L, y, o.high ? 1 : 2, null), g = mb.build(), ix = g.index!.array, idx: number[] = [];
  for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((j) => KEEP(mb.bone[ix[i + j]]))) idx.push(ix[i], ix[i + 1], ix[i + 2]);
  g.setIndex(idx); for (const k of ['skinIndex', 'skinWeight']) g.deleteAttribute(k);
  const mat = lodMaterial(); mat.name = 'halo-driver';
  mat.map = faceAtlas(Object.fromEntries(FACE_IDS.map((id) => { const q = layout(LOOKS[id]); return [id, { skin: LOOKS[id].skin, aspect: q.Hh / q.W }]; })) as Record<FaceId, { skin: number; aspect: number }>);
  // (under dark glass at night: a little of its own colour, as the dash's light would give)
  const own = mat.onBeforeCompile; mat.customProgramCacheKey = () => 'halo-driver';
  mat.onBeforeCompile = (sh, r) => {
    own.call(mat, sh, r); sh.uniforms.uDark = LIQUID;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(0.05, 0.22, uDark);');
  };
  const m = new T.Mesh(g, mat), group = new T.Group(); group.name = 'halo-driver'; m.name = 'halo-driver'; m.castShadow = false; m.receiveShadow = false; m.userData.retroNoCast = true;
  const P = g.attributes.position, N = g.attributes.normal, size = sizeUnder(y, P.array, mb.bone, o.over), at = sit(y, size, soleOf(y, size, P.array, mb.bone)), second = new Map(mb.mix.map(([i, b, w]) => [i, [b, w] as const]));
  for (let i = 0; i < P.count; i++) {
    const b = mb.bone[i], two = second.get(i), p = at(b, P.getX(i), P.getY(i), P.getZ(i)), n = at(b, N.getX(i), N.getY(i), N.getZ(i), true);
    if (two && KEEP(two[0]) && KEEP(b)) { p.lerp(at(two[0], P.getX(i), P.getY(i), P.getZ(i)), two[1]); n.lerp(at(two[0], N.getX(i), N.getY(i), N.getZ(i), true), two[1]).normalize(); }
    P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z);
  }
  // (what is sunk in the cushion, or lies flat on it or against the seat's back, and the soles and calves turned to the floor, are never seen)
  const seen = idx.filter((_v, i) => { const t = i - i % 3, all = (f: (n: number) => boolean) => f(idx[t]) && f(idx[t + 1]) && f(idx[t + 2]); return !all((n) => P.getY(n) < .45 && P.getZ(n) > -.28) && !all((n) => N.getZ(n) > .15 && P.getY(n) < .9 && P.getZ(n) > .06) && !all((n) => N.getY(n) < -.4 && P.getY(n) < .6); }); idx.length = 0; for (const i of seen) idx.push(i); g.setIndex(idx);
  g.computeBoundingSphere(); g.computeBoundingBox(); dissolvable(m); group.add(m);
  return { group, tris: idx.length / 3, size, dispose() { g.dispose(); mat.dispose(); group.removeFromParent(); } };
}
