// A guest's body, small on the graphics card (2026-12-28: standing at Vega & Vinnie's for three minutes added 9.4 MB, one
// body copy after another as each person was first drawn near or far). Same triangles, same picture:
//  - points that are the same in every number are one point (three in ten of the near copy's);
//  - bones and weights are bytes: a guest hangs on one bone a point, so both are exact;
//  - colour, roughness and skin, the way a point faces and its place on the face are 16-bit fractions: at most 1/65,000 off.
// 76 bytes a point become 44. Every attribute starts and strides on 4 bytes, which Metal (an iPhone) wants: one that
// doesn't is copied out again by the driver. The colour shares a buffer with `aLod` for that (alone it is 6 bytes, and
// as four numbers three would take it for a colour with an alpha, another program).
import * as THREE from 'three';

const OWN = ['position', 'normal', 'color', 'uv', 'aLod', 'skinIndex', 'skinWeight'];
const WORDS = 11;
const i16 = (x: number) => Math.round(x * 32767), u16 = (x: number) => Math.round(x * 65535);

/** the same geometry packed; the one given back unchanged if it holds anything this doesn't know or can't keep */
export function packBody(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const A = g.attributes, I = g.index, n = A.position.count, names = Object.keys(A);
  if (!I || names.length !== OWN.length || OWN.some((k) => !A[k])) return g;
  const [P, N, C, T, L, B, W] = OWN.map((k) => A[k].array as Float32Array);
  // one record a point: position 3 words, normal 2, colour + aLod 3, uv 1, bones 1, weights 1
  const rec = new Uint32Array(n * WORDS), f = new Float32Array(rec.buffer), s = new Int16Array(rec.buffer), u = new Uint16Array(rec.buffer), b = new Uint8Array(rec.buffer);
  for (let v = 0; v < n; v++) {
    const w = v * WORDS, h = w * 2, y = w * 4;
    for (let k = 0; k < 3; k++) {
      const c = C[v * 3 + k]; if (!(c >= 0 && c <= 1)) return g;
      f[w + k] = P[v * 3 + k]; s[h + 6 + k] = i16(N[v * 3 + k]); u[h + 10 + k] = u16(c);
    }
    for (let k = 0; k < 2; k++) {
      const l = L[v * 2 + k], t = T[v * 2 + k]; if (!(l >= 0 && l <= 1 && t >= -1 && t <= 1)) return g;
      u[h + 13 + k] = u16(l); s[h + 16 + k] = i16(t);
    }
    for (let k = 0; k < 4; k++) {
      const bone = B[v * 4 + k], q = W[v * 4 + k] * 255; if (bone > 255 || q !== Math.round(q)) return g;
      b[y + 36 + k] = bone; b[y + 40 + k] = q;
    }
  }
  // the same points once, in the order they first come
  const size = 1 << Math.ceil(Math.log2(n * 2)), slots = new Int32Array(size).fill(-1), to = new Uint32Array(n);
  let m = 0;
  for (let v = 0; v < n; v++) {
    const w = v * WORDS;
    let h = 0; for (let k = 0; k < WORDS; k++) { h = Math.imul(h ^ rec[w + k], 0x9e3779b1); h ^= h >>> 15; }
    for (let at = h & (size - 1); ; at = (at + 1) & (size - 1)) {
      const o = slots[at];
      if (o < 0) { slots[at] = m; to[v] = m; if (m !== v) rec.copyWithin(m * WORDS, w, w + WORDS); m++; break; }
      let same = true; for (let k = 0; k < WORDS && same; k++) same = rec[o * WORDS + k] === rec[w + k];
      if (same) { to[v] = o; break; }
    }
  }
  const pos = new Float32Array(m * 3), nor = new Int16Array(m * 4), mix = new Uint16Array(m * 6), uv = new Int16Array(m * 2), bones = new Uint8Array(m * 4), weights = new Uint8Array(m * 4);
  for (let v = 0; v < m; v++) {
    const w = v * WORDS;
    pos.set(f.subarray(w, w + 3), v * 3); nor.set(s.subarray(w * 2 + 6, w * 2 + 10), v * 4); mix.set(u.subarray(w * 2 + 10, w * 2 + 16), v * 6);
    uv.set(s.subarray(w * 2 + 16, w * 2 + 18), v * 2); bones.set(b.subarray(w * 4 + 36, w * 4 + 40), v * 4); weights.set(b.subarray(w * 4 + 40, w * 4 + 44), v * 4);
  }
  const idx = new Uint16Array(I.count), was = I.array; for (let i = 0; i < idx.length; i++) idx[i] = to[was[i]];
  const out = new THREE.BufferGeometry(), both = new THREE.InterleavedBuffer(mix, 6);
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('color', new THREE.InterleavedBufferAttribute(both, 3, 0, true));
  out.setAttribute('aLod', new THREE.InterleavedBufferAttribute(both, 2, 3, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.boundingSphere = g.boundingSphere;
  return out;
}
