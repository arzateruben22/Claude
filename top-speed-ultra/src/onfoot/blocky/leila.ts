// Leila (owner, 2026-12-28, "closer to the pictures": owner-refs/images/leila-jessica-target-2026-12-28/; brief owner-refs/briefs/
// leila-jessica-closer-2026-12-28.md), sculpted whole as Luna and Kate are and behind the same Person interface, on the same skeleton:
//   leila-head.ts    the face, the long waves, the hoops
//   leila-body.ts    the sage top, the cream trousers and the belt, the arms, the pumps, the bag
//   leila-paint.ts   her page (1024 x 768): the face, the top's ribs, the trousers' seams; computed when she is first drawn
// Her material is Luna's (luna-cloth.ts `laced`) with her own page, so she brings no shader of her own. One mesh and one draw call a level.
import * as THREE from 'three';
import { B } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { MeshBuild, V3 } from './geo';
import { blockyRig, Layout } from './figure';
import type { Look } from './spec';
import { ROW } from './faces';
import { leilaHead, HANG_AT } from './leila-head';
import { CROTCH, HAND_GROW, leilaBody, type LeilaFit, type LeilaTones } from './leila-body';
import { clamp, laced } from './luna-cloth';
import { handed, HandRig, handsOnThighs } from './figure-hands';
import { PLAIN_UV } from './luna-paint';
import { leilaPage, SHIFT } from './leila-paint';

const DEG = Math.PI / 180;
/** the head's ruler (m): 190 of them from her chin to the top of her hair */
export const PX = 0.00167;
export const TONES: LeilaTones = { skin: 0xffb57c, sage: 0x9fa087, cream: 0xffd8bc, belt: 0x7a4526, bag: 0xb87546, shoe: 0x4a403d, gold: 0xd69e42, pearl: 0xf6ead8, nails: 0xf0b48e };
export const HAIR = { hair: 0x60453b, light: 0x8c6c5e, dark: 0x402b25, gold: 0xc8902f };
export const FIT: LeilaFit = { a: 18 * DEG, armX: 0.136, pivY: 1.312, upper: 0.232, fore: 0.206, hand: 0.158, hipX: 0.0885, kneeX: 0.098, footX: 0.112, hipY: 0.9, kneeY: 0.51, ankleY: 0.105, ankleZ: -0.02, chinY: 1.4425 };
const LAYOUT: Layout = {
  s: 1, H: 1.76, W: 0.18, Hh: 0.31, D: 0.25, tw: 0.25, twaist: 0.19, thip: 0.34, td: 0.17, arm: 0.077, armD: 0.085, leg: 0.15, legD: 0.17,
  ankleY: FIT.ankleY, kneeY: FIT.kneeY, hipY: FIT.hipY, waistY: 1.06, shoulderTop: 1.368, headBase: 1.45, legX: FIT.hipX, armX: FIT.armX, pivY: FIT.pivY,
  upper: FIT.upper, fore: FIT.fore, hand: FIT.hand, thigh: FIT.hipY - FIT.kneeY, shin: FIT.kneeY - FIT.ankleY, footLen: 0.245, heel: 0, pitch: 0, soleH: 0.01,
};
function leilaRig() {
  const rig = blockyRig({ id: 'leila-farahani' } as unknown as Look, LAYOUT), J = rig.joints;
  for (const [t, s, f, o, k] of [[B.thighL, B.shinL, B.footL, B.toeL, 1], [B.thighR, B.shinR, B.footR, B.toeR, -1]]) { J[t] = [k * FIT.hipX, FIT.hipY, -0.004]; J[s] = [k * FIT.kneeX, FIT.kneeY, 0]; J[f] = [k * FIT.footX, FIT.ankleY, FIT.ankleZ]; J[o] = [k * (FIT.footX + 0.014), 0.02, 0.09]; }
  return rig;
}
export function leilaMaterial() { const m = lodMaterial(); m.map = leilaPage(TONES); m.name = 'blocky'; return handed(laced(m), 0.8); }

/** the hair down her back: three bones on the chest; each hangs by itself, a little late, and swings with her steps */
class Hang {
  readonly bones: THREE.Bone[] = []; private x = [0, 0, 0]; private z = [0, 0, 0]; private vx = [0, 0, 0]; private vz = [0, 0, 0]; private at: THREE.Vector3 | null = null; private v = new THREE.Vector3(); private a = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(head: V3) { let from = head; for (const p of HANG_AT) { const b = new THREE.Bone(), q: V3 = [p[0] * PX, FIT.chinY + p[1] * PX, p[2] * PX]; b.name = 'hair' + this.bones.length; b.position.set(q[0] - from[0], q[1] - from[1], q[2] - from[2]); this.bones[this.bones.length - 1]?.add(b); this.bones.push(b); from = q; } }
  settle() { this.at = null; for (let i = 0; i < 3; i++) this.x[i] = this.z[i] = this.vx[i] = this.vz[i] = 0; }
  step(dt: number, head: THREE.Bone) {
    if (dt <= 0) return; const p = head.getWorldPosition(this.a), w = head.getWorldQuaternion(this.q).invert(); if (!this.at) { this.at = p.clone(); this.v.set(0, 0, 0); return; }
    const nv = p.clone().sub(this.at).divideScalar(dt), acc = nv.clone().sub(this.v).multiplyScalar(Math.min(1, dt * 14)); if (nv.length() > 8) { this.settle(); return; } this.at.copy(p); this.v.add(acc);
    const down = new THREE.Vector3(0, -1, 0).addScaledVector(acc, -0.55).addScaledVector(this.v, -0.05).applyQuaternion(w), gx = clamp(Math.atan2(-down.z, -down.y), -0.9, 0.25), gz = clamp(Math.atan2(down.x, -down.y), -0.6, 0.6);
    for (let i = 0; i < 3; i++) { const k = 90 - 22 * i, c = 9 - i, h = Math.min(dt, 1 / 30), tx = gx * [0.4, 0.35, 0.25][i], tz = gz * [0.4, 0.35, 0.25][i]; this.vx[i] += (k * (tx - this.x[i]) - c * this.vx[i]) * h; this.vz[i] += (k * (tz - this.z[i]) - c * this.vz[i]) * h; this.x[i] = clamp(this.x[i] + this.vx[i] * h, -0.5, 0.2); this.z[i] = clamp(this.z[i] + this.vz[i] * h, -0.5, 0.5); this.bones[i].rotation.set(this.x[i], 0, this.z[i]); }
  }
}

/** one level of detail: the mesh, with every point's bones (`t0`: the first bone of the hair down her back) */
export function leilaMesh(lod: 0 | 1 | 2, t0: number, hands: HandRig) {
  const M = new MeshBuild(PLAIN_UV), f = { base: FIT.chinY, u: PX }, h = leilaHead(M, f, lod, { head: B.head, chest: B.chest, hang: [t0, t0 + 1, t0 + 2] }, { ...HAIR, skin: TONES.skin });
  const b = leilaBody(M, FIT, lod, TONES, hands.first), g = M.build(), si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute;
  const run = new Int8Array(g.attributes.position.count * 4); for (const [v, t, bow] of h.tangents) { for (let d = 0; d < 3; d++) run[v * 4 + d] = Math.round(t[d] * 127); run[v * 4 + 3] = Math.round(bow * 127); } g.setAttribute('aStrand', new THREE.BufferAttribute(run, 4, true));
  const bind = (v: number, L: [number, number][]) => { const s = L.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { si.setComponent(v, k, L[k]?.[0] ?? 0); sw.setComponent(v, k, L[k] ? L[k][1] / s : 0); } };
  for (let v = h.hair[0]; v < h.hair[1]; v++) bind(v, h.share([M.pos[v * 3] / f.u, (M.pos[v * 3 + 1] - f.base) / f.u, M.pos[v * 3 + 2] / f.u]));
  // (the trousers: from the hips into both thighs, so a seat or a stride parts nothing; below where the legs part each is its own)
  for (let v = b.hips[0]; v < b.hips[1]; v++) { const x = M.pos[v * 3], yy = M.pos[v * 3 + 1]; if (yy < FIT.kneeY + 0.07) { const k = clamp((FIT.kneeY + 0.07 - yy) / 0.14), W = k * k * (3 - 2 * k), L = x > 0; bind(v, W > 0.5 ? [[L ? B.shinL : B.shinR, W], [L ? B.thighL : B.thighR, 1 - W]] : [[L ? B.thighL : B.thighR, 1 - W], [L ? B.shinL : B.shinR, W]]); continue; } const w = clamp((1.01 - yy) / 0.15), own = clamp((CROTCH + 0.004 - yy) / 0.02), k = clamp(0.5 + x / 0.09) * (1 - own) + (x > 0 ? own : 0), W = w * w * (3 - 2 * w); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((e) => e[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  for (let v = b.shoes[0]; v < b.shoes[1]; v++) { const i = si.getX(v), z = M.pos[v * 3 + 2]; if (z > 0.07 && M.pos[v * 3 + 1] < 0.09) { const w = Math.min(1, (z - 0.07) / 0.035), t = i === B.footL ? B.toeL : B.toeR; bind(v, w > 0.5 ? [[t, w], [i, 1 - w]] : [[i, 1 - w], [t, w]]); } }
  const pack = (name: string, k: number, A: Int16ArrayConstructor | Uint16ArrayConstructor) => { const a = g.attributes[name] as THREE.BufferAttribute, from = a.array as Float32Array, to = new A(from.length); for (let i = 0; i < from.length; i++) to[i] = Math.round(clamp(from[i], k === 32767 ? -1 : 0, 1) * k); g.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, true)); };
  pack('normal', 32767, Int16Array); pack('color', 65535, Uint16Array); pack('skinWeight', 65535, Uint16Array);
  return { g, face: M.faceVerts, uv: M.faceUV, lids: h.lids };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildLeila(o: PersonOptions): Person {
  const t0 = performance.now(), rig = leilaRig(), sk = makeSkeleton(rig), group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`; group.userData.blocky = 'leila-farahani'; group.add(sk.root);
  const J = rig.joints, mo = new Hang(J[B.chest]); sk.bones[B.chest].add(mo.bones[0]);
  const hands = new HandRig('leila-farahani', sk.bones, J, FIT.a, sk.bones.length + mo.bones.length, HAND_GROW);
  const skeleton = new THREE.Skeleton([...sk.bones, ...mo.bones, ...hands.bones]);
  group.updateMatrixWorld(true); skeleton.calculateInverses();
  const unseen = [0, 0, 0];
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) }, anim = new Animator(rig, o.body, o.seed); anim.hinge = true;
  const lods: (THREE.Group | null)[] = [null, null, null], faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[]; lid: { from: number; at: ['position' | 'normal', Float32Array | Int16Array, Float32Array | Int16Array][] } } | null)[] = [null, null, null], mats: THREE.Material[] = [];
  let lod = -1, row = 0;
  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now(), { g, face, uv, lids } = leilaMesh(n, sk.bones.length, hands), mat = leilaMaterial(); mats.push(mat);
    const m = new THREE.SkinnedMesh(g, mat); m.name = 'lod' + n; m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true; m.userData.faceDecal = face.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m); group.add(G);
    m.bind(skeleton, new THREE.Matrix4()); faces[n] = { mesh: m, verts: face, base: uv.filter((_, i) => i % 2 === 0), lid: { from: lids.from * 3, at: (['position', 'normal'] as const).map((k, i) => [k, (g.attributes[k].array as Float32Array | Int16Array).slice(lids.from * 3, lids.from * 3 + lids.pos.length), i ? Int16Array.from(lids.nrm, (v) => Math.round(clamp(v, -1, 1) * 32767)) : new Float32Array(lids.pos)]) } };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1); return G;
  };

  // ---- the face: her eyes blink, shut and open; the mouth parts while a line is spoken; hearts for a crush
  const r = rnd(o.seed * 7 + 3); let blinkIn = 1.5 + r() * 3, blinkLeft = 0, speakLeft = 0, flapIn = 0, open = false, expr = '', hearts = false; const shut = [false, false, false];
  const setRow = (k: number) => {
    const f = faces[lod]; if (!f) return; const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const eye = k === ROW.blink ? SHIFT.eye : k === ROW.hearts || k === ROW.heartsTalk ? 2 * SHIFT.eye : 0, mouth = k === ROW.talk || k === ROW.heartsTalk ? SHIFT.mouth : 0;
    // (the page's upper part is the eyes, its lower the mouth)
    const v = uv.array as Float32Array; for (let i = 0; i < f.verts.length; i++) uv.setX(f.verts[i], f.base[i] + (v[f.verts[i] * 2 + 1] < 300 / 768 ? eye : mouth));
    uv.needsUpdate = true;
    // (the lid is round when it is down, and the lashes go with it)
    const down = k === ROW.blink; if (down !== shut[lod]) { shut[lod] = down; for (const [n, up, dn] of f.lid.at) { const a = f.mesh.geometry.attributes[n] as THREE.BufferAttribute; (a.array as Float32Array | Int16Array).set(down ? dn : up, f.lid.from); a.addUpdateRange(f.lid.from, up.length); a.needsUpdate = true; } }
    row = k;
  };
  const face = (dt: number) => {
    blinkIn -= dt; if (blinkIn <= 0) { blinkLeft = 0.12; blinkIn = 2.2 + r() * 4; } if (blinkLeft > 0) blinkLeft -= dt;
    if (speakLeft > 0) { speakLeft -= dt; flapIn -= dt; if (flapIn <= 0) { open = !open; flapIn = open ? 0.09 + r() * 0.12 : 0.06 + r() * 0.1; } } else open = expr === 'laugh';
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : blinkLeft > 0 ? ROW.blink : open ? ROW.talk : ROW.drawn; if (k !== row) setRow(k);
  };
  // seated: a hand at rest on each thigh; one with a glass or a basket in it stands above it (the seated arms everybody shares are for wider hips: hers went through her legs)
  const free = [1, 1], turn = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), LAP = { along: 0.2, up: 0.1445, out: 0.012, dip: 0.34 }, HELD = { along: 0.2, up: 0.236, out: 0.03, dip: 0 };
  const seat = (dt: number) => {
    for (let i = 0; i < 2; i++) { const h = sk.bones[i ? B.handR : B.handL].userData.holds as { as: string; left: number } | undefined, to = h && h.left > 0 && (h.as === 'cup' || h.as === 'bowl') ? 0 : 1; if (dt > 0) free[i] += clamp(to - free[i], -dt / 0.3, dt / 0.3); }
    const s = anim.seated * anim.seated * (3 - 2 * anim.seated), lies = anim.seated > 0.6 ? 'lap' : 'rest'; hands.pose('L', lies); hands.pose('R', lies); if (s <= 0) return;
    // (her back stays as straight as it was: the lean that goes with it is Chad's, his arms are short)
    const lay = (at: typeof LAP, on: number[]) => { const m = Math.max(...on); if (m <= 0) return; for (const [i, a] of [[B.spine, -7], [B.chest, -7], [B.head, 12]]) sk.bones[i].quaternion.multiply(turn.setFromAxisAngle(X, a * DEG * s * m)); handsOnThighs(sk.bones, s, at, on); };
    const up = free.map((k) => 1 - k); lay({ ...LAP }, [1, 1]); if (up[0] > 0 || up[1] > 0) lay(HELD, up);
  };
  // (her hands are smaller than the ones the shared grip was fitted for: round a glass her fingers and thumb open by so many degrees more)
  const ROUND = [[-6, -10, 0], [-6, -10, 0], [-6, -10, 0], [-5, -2, 0], [5, 4, 0]], wide = [0, 0];
  const grip = () => hands.sides.forEach((q, i) => { const h = sk.bones[q.hand].userData.holds as { as: string; left: number } | undefined; wide[i] += ((h && h.left > 0 && h.as === 'cup' ? 1 : 0) - wide[i]) * 0.2; if (wide[i] < 0.01) return; ROUND.forEach((r, f) => r.forEach((a, j) => { q.now[f * 4 + j] += a * wide[i]; })); hands.lay(q, q.now); ROUND.forEach((r, f) => r.forEach((a, j) => { q.now[f * 4 + j] -= a * wide[i]; })); });
  const EYE: V3 = [0, FIT.chinY + 68 * PX, 66 * PX], HJ = J[B.head];
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; } expr = name; if (name === 'laugh') anim.play('laugh'); },
    say(_line, seconds) { speakLeft = Math.max(0, seconds); flapIn = 0; },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); },
    settle() { mo.settle(); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      anim.update(dt, sk.bones, sk.rest, (out) => sk.bones[B.head].getWorldPosition(out), group);
      anim.talkAmount += ((speakLeft > 0 ? 1 : 0) - anim.talkAmount) * Math.min(1, dt * 4);
      // (a level of detail nobody has seen for ten seconds leaves the graphics memory; it goes back by itself if it is drawn again)
      for (let i = 0; i < 3; i++) { unseen[i] = i === lod ? 0 : unseen[i] + dt; if (i !== lod && faces[i] && unseen[i] > 10 && unseen[i] < 1e6) { faces[i]!.mesh.geometry.dispose(); unseen[i] = 1e6; } }
      seat(dt); mo.step(dt, sk.bones[B.chest]); hands.update(dt); grip(); face(dt);
    },
    setLod(n) { if (n === lod) return; if (!lods[n]) lods[n] = buildLod(n); lods.forEach((m, i) => { if (m) m.visible = i === n; }); lod = n; const k = row; row = -1; setRow(k); },
    mouth(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(-HJ[0], FIT.chinY + 28.4 * PX - HJ[1], 68 * PX - HJ[2]).applyMatrix4(hb.matrixWorld); },
    eyes(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(EYE[0] - HJ[0], EYE[1] - HJ[1], EYE[2] - HJ[2]).applyMatrix4(hb.matrixWorld); },
    stats() { const g = faces[lod]?.mesh.geometry; return { lod, tris: g ? Math.round(g.index!.count / 3) : 0, calls: g ? 1 : 0, buildMs }; },
    dispose() { group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  p.setLod(o.lod ?? 1); p.update(0); return p;
}
