// Somebody at the yoke. The OC Halo's canopy is clear glass, so from outside its driver's seat looked empty, two arms on
// the yoke and nobody behind them (the other cars' dark glass and seat shapes hide it). This is the character you drive as,
// from the waist up: the walking pages' own figure (onfoot/blocky/figure.ts), its arms and legs left off (the driving
// arms are already there, PlayerCar), one draw call, still. From outside only; loaded on its own, after the car.
import * as T from 'three';
import { B } from '../onfoot/people/body';
import { lodMaterial } from '../onfoot/people/lod';
import { LIQUID } from '../preview/car-mats';
import { LOOKS } from '../onfoot/blocky/spec';
import { layout, buildFigure } from '../onfoot/blocky/figure';
import { faceAtlas, FACE_IDS, type FaceId } from '../onfoot/blocky/faces';
import { canY } from './halo-body';
import { fitted } from './wardrobe/fit';
import type { Selection } from './wardrobe/outfits';
import type { DriverLook, Presentation } from '../game/drivers';

export interface Seated { group: T.Group; tris: number; size: number; dispose(): void }
/** the head's middle in the car, the height of the shoulders (the driving arms' own), and the air kept under the canopy. A
 *  toy figure's head is large: the figure is as big as its own head and hat fit under the glass, up to `most` */
export const HEAD = { x: -.36, z: .24, shoulder: .9, air: .02, most: .84, least: .45 };
function sizeUnder(pos: ArrayLike<number>, use: Iterable<number>, shoulder: number) {
  const up = [...new Set(use)].filter((i) => pos[i * 3 + 1] > shoulder), fits = (s: number) => up.every((i) => HEAD.shoulder + (pos[i * 3 + 1] - shoulder) * s < canY(HEAD.x - pos[i * 3] * s, HEAD.z - pos[i * 3 + 2] * s) - HEAD.air);
  let a = HEAD.least, b = HEAD.most; if (fits(b)) return b;
  for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
  return a;
}
const KEEP = new Set([B.spine, B.chest, B.neck, B.head, B.clavL, B.clavR]);

export function seatDriver(o: { character: string | null | undefined; look: DriverLook; presentation: Presentation; wardrobe?: Selection; high: boolean }): Seated {
  const known = o.character && o.character in LOOKS ? o.character as FaceId : null, base = LOOKS[known ?? (o.presentation === 'f' ? 'leila-farahani' : 'mateo-reyes')];
  // (no character chosen: the archetype's own skin and sleeve, as its arms have them)
  const L = known ? fitted(base, o.wardrobe) : { ...base, skin: o.look.skin, outer: null, top: { ...base.top, color: o.look.sleeve ?? 0x5b6640 } };
  const y = layout(L), mb = buildFigure(L, y, o.high ? 1 : 2, null), g = mb.build(), ix = g.index!.array, idx: number[] = [];
  for (let i = 0; i < ix.length; i += 3) if (KEEP.has(mb.bone[ix[i]])) idx.push(ix[i], ix[i + 1], ix[i + 2]);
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
  // (the figure looks along +z, the car along -z)
  m.rotation.y = Math.PI; const size = sizeUnder(g.attributes.position.array, idx, y.shoulderTop); m.scale.setScalar(size); m.position.set(HEAD.x, HEAD.shoulder - y.shoulderTop * size, HEAD.z); group.add(m);
  return { group, tris: idx.length / 3, size, dispose() { g.dispose(); mat.dispose(); group.removeFromParent(); } };
}
