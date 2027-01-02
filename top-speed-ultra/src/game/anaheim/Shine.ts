// Anaheim neon pass 4, step 2 (owner, 2026-12-21: "make it as close as to the reference images"; the brief's "every sign,
// lit window, shopfront, lamp and person meets its own reflection"). What the wet street's mirror (Mirror.ts) draws of the
// tiles themselves: every upright face of the tiles in view (shop windows, office bays, tubes, lamp heads, and the dark
// walls, palms and kerb furniture that stand in front of them), in ONE draw call, in the mirror only.
//
// The faces are read out of the tile's finished geometry the first time a tile is seen on Ultra (never in stream(), one or
// two tiles a frame), four corners a face, 20 bytes a corner. When the tiles in view change their arrays are copied into
// one preallocated buffer (TypedArray.set, one upload): nothing is allocated on the GPU while driving. The first LAMPS
// faces are the traffic signals' lit lenses and the cars' lamps, rewritten as they change.
//
// The mirror's alpha holds 1 + the height above the road (m) of what is drawn there (0: open sky). The road reads it
// (StreetMesh: urbanMirror) so a reflection is sharp at its object's foot and softer the higher the light stands.
import * as THREE from 'three';
import { panelMask } from './city-v2/PanelOrder';
import type { CityLook } from './StreetMesh';
import { MIRROR_LAYER } from './Mirror';

export const SHINE_CAP = 15500, LAMPS = 256;
export interface TileShine { pos:Float32Array; col:Uint8Array; pav:Int16Array; n:number }

/** the upright faces of a finished tile (its far range: no close-up trim), four corners each */
export function shineOf(geo:THREE.BufferGeometry):TileShine {
  const ix = geo.index!.array, P = geo.getAttribute('position').array as Float32Array, C = geo.getAttribute('color').array as Uint16Array;
  const V = geo.getAttribute('paving').array as Int16Array, L = geo.getAttribute('streetLamp').array as Uint8Array;
  const mask=panelMask.get(geo);
  const far = (geo.userData.farCount as number) ?? ix.length, at:number[] = [];
  for (let k = 0; k + 5 < far; k += 3) {
    const a = ix[k];
    // (a quad as Batch.quad writes it; the loose triangles are lawn edges and tree lumps)
    const tri=k/3;
    if (mask ? !(mask[tri>>>3] & (1 << (tri&7))) : ix[k + 1] !== a + 1 || ix[k + 2] !== a + 2 || ix[k + 3] !== a || ix[k + 4] !== a + 2 || ix[k + 5] !== a + 3) continue;
    const face=k;
    k += 3;
    const y0 = P[3 * a + 1], y1 = P[3 * ix[face+1] + 1], y2 = P[3 * ix[face+2] + 1], y3 = P[3 * ix[face+5] + 1];
    if (Math.max(y0, y1, y2, y3) < 0.3 || V[2 * a] < -32760) continue;            // the ground; the ballpark's bowl
    if (Math.abs(y0 - y2) < 0.02 && Math.abs(y0 - y1) < 0.02 && y0 > 2.6) continue;   // a flat roof: the road never sees it
    at.push(face);
  }
  const n = at.length, pos = new Float32Array(n * 12), col = new Uint8Array(n * 16), pav = new Int16Array(n * 8);
  for (let q = 0; q < n; q++) for (let i = 0; i < 4; i++) {
    const v = ix[at[q] + (i===3 ? 5 : i)], o = q * 4 + i;
    pos[o * 3] = P[v * 3]; pos[o * 3 + 1] = P[v * 3 + 1]; pos[o * 3 + 2] = P[v * 3 + 2];
    for (let j = 0; j < 3; j++) col[o * 4 + j] = C[v * 3 + j] >> 8;
    col[o * 4 + 3] = L[v];
    pav[o * 2] = V[v * 2]; pav[o * 2 + 1] = V[v * 2 + 1];
  }
  return { pos, col, pav, n };
}

const VERT = /* glsl */ `
  attribute vec4 tone; attribute vec2 pave;
  varying vec4 vTone; varying vec2 vPave; varying vec3 vAt;
  #include <clipping_planes_pars_vertex>
  void main() {
    vTone = tone; vPave = pave; vAt = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;
const FRAG = /* glsl */ `
  uniform float urbanDusk, urbanNight, urbanClock, urbanMotion;
  varying vec4 vTone; varying vec2 vPave; varying vec3 vAt;
  #include <clipping_planes_pars_fragment>
  float sh(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
  vec3 accentOf(float k) {
    return k < 0.17 ? vec3(0.0, 0.90, 1.0) : k < 0.34 ? vec3(1.0, 0.17, 0.84) : k < 0.5 ? vec3(0.60, 0.30, 1.0)
      : k < 0.67 ? vec3(1.0, 0.65, 0.20) : k < 0.84 ? vec3(0.36, 0.95, 0.82) : vec3(0.55, 0.84, 1.0);
  }
  void main() {
    #include <clipping_planes_fragment>
    float code = floor(vPave.x + 0.5), bay = vPave.y / 1024.;
    vec3 c = vTone.rgb, col = c * 0.035;                    // a dark shape by night: what stands before the light hides it
    if (code > 100.) col = c * 3.0;                         // a signal's lens, a car's lamp
    else if (code > 6.5 || (code == 0. && bay > 0.)) {
      // a glazed front: each bay its own room's light (Batch.glazing's tone up the pane), dark mullions between
      float b = floor(bay), f = abs(fract(bay) - 0.5), r = sh(vec2(b, floor(vAt.y / 3.4) + 3.));
      vec3 room = r < 0.45 ? vec3(1.0, 0.72, 0.42) : r < 0.7 ? vec3(0.62, 0.82, 1.0) : r < 0.85 ? vec3(1.0, 0.42, 0.72) : vec3(0.36, 0.95, 0.85);
      float shop = 1. - smoothstep(3.6, 5., vAt.y);
      col += room * vTone.a * (0.25 + 0.75 * step(0.3, fract(r * 7.3))) * (1. - 0.8 * smoothstep(0.42, 0.48, f)) * mix(0.7, 1.7, shop) * urbanNight;
    } else if (code > 5.5) col += c * 0.10;
    else if (code > 0.5) {
      // a tube, as bright as the street draws it
      if (code < 3.5 || code > 4.5) col = c * (0.13 + 2.05 * urbanDusk) * min(5., 0.62 / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.12));
    } else if (vTone.a > 0.9) col = (c * 0.5 + vec3(0.65, 0.45, 0.25)) * 1.5 * max(urbanDusk, 0.05);   // a lamp's head, a lit window
    else if (vPave.y < -1.5) {
      // a building's wall: its own colour washing up from the street, and a sign's pool on it every fourteen metres
      float seed = fract(-vPave.y * 0.61803398);
      col += accentOf(fract(seed * 7.31)) * (c + 0.04) * exp(-max(vAt.y, 0.) / 5.5) * 0.9 * urbanNight;
      float u = (vAt.x + vAt.z) * 0.7, ci = floor(u / 14.), d = length(vec2((fract(u / 14.) - 0.5) * 2.1, (vAt.y - 5.) / 4.6));
      col += accentOf(sh(vec2(ci, seed * 7.))) * (c * 1.4 + 0.04) * exp(-d * d * 1.3) * urbanDusk;
    }
    gl_FragColor = vec4(col, 1. + clamp(vAt.y, 0., 200.));
  }`;

export class Shine {
  readonly mesh:THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  count = 0; dropped = 0;
  clipFrom:(() => THREE.Plane[] | null) | null = null;
  private readonly pos:THREE.BufferAttribute;
  private readonly tone:THREE.BufferAttribute;
  private readonly pave:THREE.BufferAttribute;
  constructor(look:CityLook, night:{value:number}) {
    const g = new THREE.BufferGeometry(), n = (SHINE_CAP + LAMPS) * 4, idx = new Uint16Array((SHINE_CAP + LAMPS) * 6);
    for (let i = 0; i < SHINE_CAP + LAMPS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.tone = new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true);
    this.pave = new THREE.BufferAttribute(new Int16Array(n * 2), 2);
    for (const [k, a] of [['position', this.pos], ['tone', this.tone], ['pave', this.pave]] as [string, THREE.BufferAttribute][]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    (this.pave.array as Int16Array).fill(120, 0, LAMPS * 8);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({ uniforms: { urbanDusk: look.dusk, urbanNight: night, urbanClock: look.clock, urbanMotion: look.motion },
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, clipping: true, fog: false, toneMapped: false });
    mat.name = 'anaheim-shine';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = 'anaheim-shine'; this.mesh.frustumCulled = false; this.mesh.layers.set(MIRROR_LAYER);
    this.mesh.userData.noAO = true; this.mesh.userData.retroSkip = true;
    this.mesh.onAfterRender = () => { this.dirty = 0; };
    this.mesh.onBeforeRender = () => { const p = this.clipFrom?.() ?? null; if (mat.clippingPlanes !== p) mat.clippingPlanes = p; };
  }
  /** copy the faces of the tiles in view behind the lamps' own */
  fill(list:readonly TileShine[]) {
    let n = LAMPS; this.dropped = 0;
    for (const t of list) {
      const k = Math.min(t.n, SHINE_CAP + LAMPS - n);
      this.dropped += t.n - k;
      if (k <= 0) continue;
      (this.pos.array as Float32Array).set(k === t.n ? t.pos : t.pos.subarray(0, k * 12), n * 12);
      (this.tone.array as Uint8Array).set(k === t.n ? t.col : t.col.subarray(0, k * 16), n * 16);
      (this.pave.array as Int16Array).set(k === t.n ? t.pav : t.pav.subarray(0, k * 8), n * 8);
      n += k;
    }
    this.count = n - LAMPS;
    this.mesh.geometry.setDrawRange(0, n * 6);
    this.upload(n);
  }
  // (kept until the buffers are really drawn: a frame without a mirror uploads nothing)
  private dirty = 0;
  private upload(n:number) {
    const a = 0, b = this.dirty = Math.max(this.dirty, n);
    for (const [at, k] of [[this.pos, 12], [this.tone, 16], [this.pave, 8]] as [THREE.BufferAttribute, number][]) {
      at.clearUpdateRanges?.(); at.addUpdateRange?.(a * k, Math.max(1, b - a) * k); at.needsUpdate = true;
    }
  }
  /** one lamp face: its middle, its half-width along (rx, rz) and half-height (m), its colour; 0 half-width puts it out */
  lamp(i:number, x:number, y:number, z:number, rx:number, rz:number, hh:number, r:number, g:number, b:number) {
    if (i >= LAMPS) return;
    const p = this.pos.array as Float32Array, t = this.tone.array as Uint8Array;
    for (let k = 0; k < 4; k++) {
      const a = k === 0 || k === 3 ? -1 : 1, o = i * 4 + k;
      p[o * 3] = x + rx * a; p[o * 3 + 1] = y + (k < 2 ? -hh : hh); p[o * 3 + 2] = z + rz * a;
      t[o * 4] = r; t[o * 4 + 1] = g; t[o * 4 + 2] = b; t[o * 4 + 3] = 255;
    }
  }
  /** the lamps' faces were rewritten (at most LAMPS x 144 bytes) */
  lampsDone(n = LAMPS) { if (this.count) this.upload(n); }
  get bytes() { return (SHINE_CAP + LAMPS) * (4 * 20 + 12); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
