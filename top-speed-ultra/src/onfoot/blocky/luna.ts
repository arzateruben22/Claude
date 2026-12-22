// Luna (owner, 2026-12-22: "That's the girl version and the name will be be Luna"; brief owner-refs/briefs/luna-2026-12-22.md):
// the realistic Chad's counterpart, an adult and an original character, sculpted after the owner's picture of her. She stands
// behind the same Person interface as every figure and on the same skeleton, joint for joint, so the venues, the seats, the
// animations and the menus use her as they use anyone; what is hers is here:
//   luna-head.ts    the face, the waves, the daisies
//   luna-body.ts    the dress, the arms and hands, the legs, the shoes
//   luna-paint.ts   her face's page (1024 x 512) and the lace's tile (256 x 256), computed; made when she is first drawn
//   luna-motion.ts  the skirt, the hair's lengths, the walk in heels
// One skinned mesh and one draw call a level of detail, as every other figure.
import * as THREE from 'three';
import { B, BONES } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { MeshBuild, V3 } from './geo';
import { blockyRig, Layout } from './figure';
import type { Look } from './spec';
import { ROW } from './faces';
import { lunaHead } from './luna-head';
import { lunaBody, LunaFit, TONES } from './luna-body';
import { LunaMotion } from './luna-motion';
import { lunaPage, lunaTile, PLAIN_UV, SHIFT } from './luna-paint';

const DEG = Math.PI / 180;
/** the picture's pixel on her (m): 970 of them from the ground to the top of her hair, 1.76 m */
export const PX = 1.76 / 970;
export const HAIR = { hair: 0x151113, sheen: 0x4c4348 };
export const FIT: LunaFit & { chinY: number } = { a: 18 * DEG, armX: 0.113, pivY: 1.325, upper: 0.236, fore: 0.208, hand: 0.16, hipX: 0.08, kneeX: 0.071, footX: 0.062, hipY: 0.872, kneeY: 0.492, ankleY: 0.165, chinY: 1.4425, belt: 1.103, hem: 0.638 };
const LAYOUT: Layout = {
  s: 1, H: 1.76, W: 0.17, Hh: 0.31, D: 0.24, tw: 0.226, twaist: 0.166, thip: 0.3, td: 0.15, arm: 0.077, armD: 0.08, leg: 0.13, legD: 0.13,
  ankleY: FIT.ankleY, kneeY: FIT.kneeY, hipY: FIT.hipY, waistY: 1.02, shoulderTop: 1.385, headBase: 1.452, legX: FIT.hipX, armX: FIT.armX, pivY: FIT.pivY,
  upper: FIT.upper, fore: FIT.fore, hand: FIT.hand, thigh: FIT.hipY - FIT.kneeY, shin: FIT.kneeY - FIT.ankleY, footLen: 0.215, heel: 0, pitch: 0, soleH: 0.008,
};
function lunaRig() {
  const rig = blockyRig({ id: 'luna' } as unknown as Look, LAYOUT), J = rig.joints;
  for (const [t, s, f, o, k] of [[B.thighL, B.shinL, B.footL, B.toeL, 1], [B.thighR, B.shinR, B.footR, B.toeR, -1]]) { J[t] = [k * FIT.hipX, FIT.hipY, -0.004]; J[s] = [k * FIT.kneeX, FIT.kneeY, 0.002]; J[f] = [k * FIT.footX, FIT.ankleY, -0.004]; J[o] = [k * FIT.footX, 0.02, 0.1]; }
  return rig;
}

/** the material: the figures' own, with her face's page as its map and the lace's tile over it (luna-paint.ts KIND says which is where) */
export function lunaMaterial() {
  const m = lodMaterial(); m.map = lunaPage(TONES.skin); m.name = 'blocky'; return laced(m);
}
/** a material that draws her lace, her border and her hair where a point's paint says so (the arms at the wheel use it too: arms.ts,
 *  which have the tile itself as their map and nothing on the page) */
export function laced<M extends THREE.MeshStandardMaterial>(m: M): M {
  const own = m.onBeforeCompile; let key = m.customProgramCacheKey; m.userData.retroKeepMap = true;
  const lin = (h: number) => new THREE.Color(h);
  const tile = { value: lunaTile() }, thread = { value: lin(TONES.lace) };
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.tLuna = tile; sh.uniforms.uThread = thread;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tLuna; uniform vec3 uThread; float lunaH = 0.0, lunaR = 1.0, lunaC = 0.0, lunaS = 0.6, lunaP = 0.0, lunaL = 0.0;\nconst float LUNA_SKIN = ${lin(TONES.skin).r.toFixed(4)}, LUNA_LINING = ${lin(TONES.lining).r.toFixed(4)};`)
      .replace('#include <map_fragment>', /* glsl */ `
#ifdef USE_MAP
{
  float lk = floor( vMapUv.x / 64.0 + 0.5 );
  vec4 lt = texture2D( tLuna, vMapUv ), lp = texture2D( map, vMapUv );
  if ( lk < 0.5 ) { diffuseColor *= lp; lunaS = 0.05 + 0.4 * smoothstep( 0.03, 0.3, lp.r ); lunaL = 0.6; }
  else if ( lk > 3.5 && lk < 4.5 ) if ( vMapUv.y > 1.5 ) { lunaS = 1.5; lunaP = 1.0; } else { if ( vLod.y > 0.9 ) lunaL = 0.6; lunaS = 0.05 + ( vLod.y > 0.9 ? 0.4 : 0.95 ) * smoothstep( 0.01, 0.1, vColor.r ); }
  else if ( lk < 1.5 || lk > 4.5 || ( lk > 2.5 && lk < 3.5 ) ) {
    // lace: the thread stands on what is under it, and shades it a little at its edge
    float bord = step( 2.5, lk ) * step( lk, 3.5 ), lm = mix( lt.r, smoothstep( 0.02, 0.4, lt.a ), bord ), lh = mix( lt.g, max( 0.0, lt.a * 1.6 - 0.6 ), bord );
    float ls = min( 1.1, vColor.r / ( lk < 1.5 ? LUNA_SKIN : LUNA_LINING ) );
    // (three multiplies all of this by the point's own colour next, which the thread covers: divided out of it here)
    diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.2 * smoothstep( 0.0, 0.5, lm ) ), uThread * ls * ( 0.74 + 0.3 * lh ) * ( 1.0 - 0.1 * bord ) / max( vColor.rgb, vec3( 0.004 ) ), smoothstep( 0.3, 0.75, lm ) );
    // (thread is cloth: no light comes through it as through skin. Its height goes as a pixel grows to a thread's width, or every pixel would face its own way)
    vec2 fw = fwidth( vMapUv ); lunaC = smoothstep( 0.3, 0.75, lm ); lunaH = lm * ( 0.0004 + 0.0009 * lh ) * ( 1.0 - smoothstep( 0.005, 0.017, max( fw.x, fw.y ) ) );
  } else if ( lk < 2.5 ) { diffuseColor.rgb *= 0.66 + 0.68 * lt.b; lunaS = 0.32; vec2 fw = fwidth( vMapUv ); lunaH = 0.0005 * lt.b * ( 1.0 - smoothstep( 0.005, 0.017, max( fw.x, fw.y ) ) ); lunaR = 1.18 - 0.36 * lt.b; }
}
#endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#define LUNA_ROUGH')
      .replace('gSss = vec3(1.0, 0.4, 0.28);', 'gSss = mix( vec3( 1.0, 0.72, 0.56 ), vec3( 1.0, 0.86, 0.74 ), lunaC ); gWrap *= ( 1.0 - 0.6 * lunaC ) * ( 1.0 + 1.1 * lunaL ); roughnessFactor = clamp( roughnessFactor * lunaR, 0.05, 1.0 );')
      // (a shadow on her skin is a soft one: the hem's on her legs, a lock's on her face)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\([^;]*\)) : 1\.0;/g, '? mix( $1, 1.0, lunaL ) : 1.0;'))
      // (ink, pupils and hair stay dark: less of the sky's light lies on them; her skin has a soft light, not a shine)
      .replace('#include <lights_physical_fragment>', 'if ( lunaP > 0.5 ) { float lf = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb *= mix( vec3( 1.06, 1.03, 1.01 ), vec3( 0.98, 0.86, 0.84 ), smoothstep( 0.15, 0.95, lf ) ); }\n#include <lights_physical_fragment>\nmaterial.specularColor *= lunaS; material.specularF90 *= lunaS;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
{
  // the threads and the strands stand up from the cloth and the hair: their height, lit (fades where a thread is under a pixel)
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ); float dx = dFdx( lunaH ), dy = dFdy( lunaH );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 );
  vec3 g = sign( det ) * ( dx * r1 + dy * r2 ); float lg = length( g ), top = 0.9 * abs( det ); if ( lg > top ) g *= top / lg;
  normal = normalize( abs( det ) * normal - g );
}`);
  };
  // (the crowd's views and the Low look give a wrapped material one shared name for its shader: hers stays her own)
  Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, enumerable: true, get: () => { const k = key; return () => k.call(m) + '|luna'; }, set: (f: () => string) => { key = f; } });
  return m;
}

/** one level of detail: the mesh, with every point's bones */
export function lunaMesh(lod: 0 | 1 | 2, mo: LunaMotion) {
  const M = new MeshBuild(PLAIN_UV), f = { base: FIT.chinY, u: PX }, h0 = mo.hair0;
  const h = lunaHead(M, f, lod, { head: B.head, chest: B.chest, front: [h0, h0 + 1], back: [h0 + 2, h0 + 3, h0 + 4] }, { ...HAIR, skin: TONES.skin });
  const b = lunaBody(M, FIT, lod, TONES), g = M.build(), si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute;
  const bind = (v: number, L: [number, number][]) => { const s = L.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { si.setComponent(v, k, L[k]?.[0] ?? 0); sw.setComponent(v, k, L[k] ? L[k][1] / s : 0); } };
  const px = (v: number): V3 => [M.pos[v * 3] / f.u, (M.pos[v * 3 + 1] - f.base) / f.u, M.pos[v * 3 + 2] / f.u];
  for (let v = h.hair[0]; v < h.hair[1]; v++) bind(v, mo.hairInfluence(px(v)));
  // (a daisy is stiff: all of it goes with the hair at its middle)
  for (let v = h.daisies[0], n = (h.daisies[1] - h.daisies[0]) / 5, k = 0; k < 5; k++) { const c: V3 = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = px(v + k * n + i); for (let d = 0; d < 3; d++) c[d] += p[d] / n; } const L = mo.hairInfluence(c); for (let i = 0; i < n; i++) bind(v + k * n + i, L); }
  for (let v = b.skirt[0]; v < b.skirt[1]; v++) bind(v, mo.skirtInfluence([M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]]));
  // (her shoes bend at the ball: the front of each goes with the toes)
  for (let v = b.skirt[1]; v < si.count; v++) { const i = si.getX(v), z = M.pos[v * 3 + 2]; if ((i === B.footL || i === B.footR) && sw.getX(v) > 0.99 && M.pos[v * 3 + 1] < 0.1 && z > 0.076) { const w = Math.min(1, (z - 0.076) / 0.036), t = i === B.footL ? B.toeL : B.toeR; bind(v, w > 0.5 ? [[t, w], [i, 1 - w]] : [[i, 1 - w], [t, w]]); } }
  return { g, face: M.faceVerts, uv: M.faceUV };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildLuna(o: PersonOptions): Person {
  const t0 = performance.now(), rig = lunaRig(), sk = makeSkeleton(rig), group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`; group.userData.blocky = 'luna'; group.add(sk.root);
  const J = rig.joints, mo = new LunaMotion(sk, { belt: FIT.belt, hem: FIT.hem, hips: J[B.hips], chest: J[B.chest], chin: FIT.chinY, u: PX, thighL: J[B.thighL], shinL: J[B.shinL], armR: J[B.armR] });
  const skeleton = new THREE.Skeleton([...sk.bones, ...mo.bones]);
  group.updateMatrixWorld(true); skeleton.calculateInverses();
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) }, anim = new Animator(rig, o.body, o.seed);
  const lods: (THREE.Group | null)[] = [null, null, null], faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[] } | null)[] = [null, null, null], mats: THREE.Material[] = [];
  let lod = -1, row = 0;
  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now(), { g, face, uv } = lunaMesh(n, mo), mat = lunaMaterial(); mats.push(mat);
    const m = new THREE.SkinnedMesh(g, mat); m.name = 'lod' + n; m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true; m.userData.faceDecal = face.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m); group.add(G);
    m.bind(skeleton, new THREE.Matrix4()); faces[n] = { mesh: m, verts: face, base: uv.filter((_, i) => i % 2 === 0) };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1); return G;
  };

  // ---- the face: her eyes blink, shut and open; the mouth parts while a line is spoken; hearts for a crush
  const r = rnd(o.seed * 7 + 3); let blinkIn = 1.5 + r() * 3, blinkLeft = 0, speakLeft = 0, flapIn = 0, open = false, expr = '', hearts = false;
  const setRow = (k: number) => {
    const f = faces[lod]; if (!f) return; const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const eye = k === ROW.blink ? SHIFT.eye : k === ROW.hearts || k === ROW.heartsTalk ? 2 * SHIFT.eye : 0, mouth = k === ROW.talk || k === ROW.heartsTalk ? SHIFT.mouth : 0;
    // (the page's upper part is the eyes, its lower the mouth)
    const v = uv.array as Float32Array; for (let i = 0; i < f.verts.length; i++) uv.setX(f.verts[i], f.base[i] + (v[f.verts[i] * 2 + 1] < 300 / 512 ? eye : mouth));
    uv.needsUpdate = true; row = k;
  };
  const face = (dt: number) => {
    blinkIn -= dt; if (blinkIn <= 0) { blinkLeft = 0.12; blinkIn = 2.2 + r() * 4; } if (blinkLeft > 0) blinkLeft -= dt;
    if (speakLeft > 0) { speakLeft -= dt; flapIn -= dt; if (flapIn <= 0) { open = !open; flapIn = open ? 0.09 + r() * 0.12 : 0.06 + r() * 0.1; } } else open = expr === 'laugh';
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : blinkLeft > 0 ? ROW.blink : open ? ROW.talk : ROW.drawn; if (k !== row) setRow(k);
  };
  const EYE: V3 = [0, FIT.chinY + 68 * PX, 66 * PX], HJ = J[B.head];
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; } expr = name; if (name === 'laugh') anim.play('laugh'); },
    say(_line, seconds) { speakLeft = Math.max(0, seconds); flapIn = 0; },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); mo.step(0, anim.seated); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      anim.update(dt, sk.bones, sk.rest, (out) => sk.bones[B.head].getWorldPosition(out), group);
      anim.talkAmount += ((speakLeft > 0 ? 1 : 0) - anim.talkAmount) * Math.min(1, dt * 4);
      mo.walk(dt, anim.gait, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      mo.stand(dt, anim.anim === 'idle' && !anim.gait.moving && anim.seated < 0.01 && !anim.transit && anim.talkAmount < 0.1, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      mo.toes(); mo.step(dt, anim.seated); face(dt);
    },
    setLod(n) { if (n === lod) return; if (!lods[n]) lods[n] = buildLod(n); lods.forEach((m, i) => { if (m) m.visible = i === n; }); lod = n; const k = row; row = -1; setRow(k); },
    eyes(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(EYE[0] - HJ[0], EYE[1] - HJ[1], EYE[2] - HJ[2]).applyMatrix4(hb.matrixWorld); },
    stats() { const g = faces[lod]?.mesh.geometry; return { lod, tris: g ? Math.round(g.index!.count / 3) : 0, calls: g ? 1 : 0, buildMs }; },
    dispose() { group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  p.setLod(o.lod ?? 1); p.update(0); return p;
}
void BONES;
