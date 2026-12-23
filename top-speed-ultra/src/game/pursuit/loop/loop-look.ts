// How the ribbon looks: gold glass between two rails of light, hung in a violet night. Three meshes (the ribbon; what only glows: its
// hoops and the tower of light; the sky), one draw call each, with the gems' own a fourth. Every buffer is made behind the loading
// screen, and only in a run that may meet it; while you drive towards it the rings are written into them a few a step. No texture,
// no light and no pass of its own.
//
// Far off, the ribbon is drawn beyond the camera's far plane too (its depth is folded in), so the whole ride stands in the sky from
// the road. Nothing on it crosses your way more than twice a second, so nothing flashes.
import * as THREE from 'three';
import { clamp } from '../../util';
import { LOOP } from './loop-table';
import type { Laid, Shape } from './track';

const K = LOOP.look, S = LOOP.shape, ROW = 9, HOOP = 28, RINGS = 9, HALO = 24;
const own = (m: THREE.Mesh, name: string, order: number) => { m.name = name; m.userData.retroSkip = m.userData.noAO = true; m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; m.visible = false; return m; };
// a far point keeps its place on the screen and its order in depth, but is never cut off by the far plane
const FOLD = `uniform float uFar;
  vec4 fold(vec4 v) { vec4 c = projectionMatrix * v; float d = -v.z, k = uFar * .72; if (d > k) { d = k + (uFar * .985 - k) * (1. - exp(-(d - k) / 2600.)); c.z = (projectionMatrix[2][2] * -d + projectionMatrix[3][2]) / d * c.w; } return c; }`;
// how it grows: rings behind the tip have risen off the road by now
const GROW = `uniform float uTip; float risen(float l) { return smoothstep(0., 1., (uTip - l) / ${K.unroll.toFixed(1)}); }`;

export class LoopLook {
  readonly group = new THREE.Group();
  readonly ribbon: THREE.Mesh; readonly glow: THREE.Mesh; readonly sky: THREE.Mesh;
  readonly u = {
    uT: { value: 0 }, uTip: { value: 0 }, uFade: { value: 0 }, uFar: { value: 1000 }, uRetro: { value: 0 }, uNight: { value: 1 }, uSky: { value: 0 }, uSkyFar: { value: 0 },
    uTower: { value: new THREE.Vector4() }, uAt: { value: 0 }, uUp: { value: 0 },
  };
  private pos: Float32Array; private up: Int8Array; private info: Float32Array; private gp: Float32Array; private gi: Float32Array;
  private A: THREE.BufferAttribute[]; private B: THREE.BufferAttribute[];
  private pads: [number, number][] = []; private hoops: number[] = [];

  constructor(readonly n: number) {
    // ---- the ribbon: nine corners a ring, round it: a rail, the deck, a rail, and underneath
    const g = new THREE.BufferGeometry(), nv = n * ROW, idx = new Uint16Array((n - 1) * 8 * 6);
    this.pos = new Float32Array(nv * 3); this.up = new Int8Array(nv * 4); this.info = new Float32Array(nv * 4);
    this.A = [new THREE.BufferAttribute(this.pos, 3), new THREE.BufferAttribute(this.up, 4, true), new THREE.BufferAttribute(this.info, 4)];
    g.setAttribute('position', this.A[0]); g.setAttribute('aUp', this.A[1]); g.setAttribute('aInfo', this.A[2]);
    let k = 0;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 8; j++) { const a = i * ROW + j, b = a + ROW; idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false,
      vertexShader: `attribute vec4 aUp, aInfo; ${FOLD} ${GROW}
        varying vec4 vI; varying vec3 vU, vE; varying float vPad, vDist;
        void main() {
          vec3 p = position; float k = risen(aInfo.y);
          p.y -= aInfo.w * (1. - k);                                   // (not risen yet: it lies along the road)
          vI = aInfo; vU = aUp.xyz; vPad = aUp.w;
          vec4 w = modelMatrix * vec4(p, 1.); vE = cameraPosition - w.xyz; vDist = length(vE);
          gl_Position = fold(viewMatrix * w);
        }`,
      fragmentShader: `uniform float uT, uTip, uFade, uRetro, uNight, uAt; varying vec4 vI; varying vec3 vU, vE; varying float vPad, vDist;
        float aa(float d, float w) { float f = fwidth(d) * 1.2 + .001; return 1. - smoothstep(w - f * .5, w + f, abs(d)); }
        void main() {
          if (vI.y > uTip || vI.z < 1.) discard;
          float a = vI.x, l = vI.y, W = vI.z, tip = 1. - smoothstep(0., 26., uTip - l);
          vec3 e = vE / vDist, U = normalize(vU);
          float face = abs(dot(e, U)), skim = pow(1. - face, 3.);
          vec3 gold = vec3(1., .56, .13), deep = vec3(.17, .055, .012), hot = vec3(1., .80, .42), violet = vec3(.36, .10, .95), c;
          // light runs along it slowly, a wave every 300 m
          float run = .5 + .5 * sin(l * .021 - uT * 2.2);
          if (a > 3. && a < 4.) {
            float x = (a - 3.5) * 2. * W, edge = W - abs(x), k = smoothstep(2.2, 4.6, W);
            c = mix(deep, gold * .62, .18 + .5 * skim + .28 * exp(-edge * .9)) * (.86 + .28 * run);
            c += hot * .85 * exp(-edge * edge * 7.);
            // its three lanes
            c = mix(c, hot * .95, .8 * k * (aa(abs(x) - 1.65, .06) + .35 * aa(abs(x) - 1.65, .22)) * smoothstep(420., 60., vDist));
            // a boost pad: long arrows of light, pointing on
            if (vPad > .01) { float q = fract((l + abs(x) * 1.25) / 13.); c = mix(c, mix(hot, vec3(1., .95, .85), .5) * 1.15, vPad * smoothstep(.0, .06, q) * (1. - smoothstep(.36, .46, q)) * smoothstep(W * .86, W * .7, abs(x)) * smoothstep(260., 40., vDist) * .8); c += violet * vPad * .22; }
          } else if (a < 3. || (a > 4. && a < 7.)) {
            float f = fract(a), top = (a > 1. && a < 2.) || (a > 5. && a < 6.) ? 1. : 0.;
            c = mix(gold * (.75 + .35 * run), hot * 1.45, max(top, .35 + .3 * (1. - f)));
          } else {
            // underneath: violet glass, a spine of gold, ribs far apart
            float x = (a - 7.5) * 2. * W, rib = aa(abs(fract(l / 45.) - .5) * 45., .55) * smoothstep(700., 120., vDist);
            c = mix(vec3(.045, .014, .12), violet * .5, .25 + .55 * skim) + gold * (.55 * exp(-x * x * 2.2) + .8 * rib + .5 * exp(-(W - abs(x)) * 1.6));
          }
          c += hot * tip * 1.4;
          // far off it stands in the violet haze, never quite lost
          c = mix(c, vec3(.20, .07, .34) * mix(1.5, 1., uNight) + gold * .22, (1. - exp(-vDist * vDist / 2.6e6)) * .72);
          if (uRetro > .5) {
            // Retro: flat steps of the same gold
            float v = max(max(c.r, c.g), c.b), s = floor(pow(v, .5) * 5. + .5) / 5.; c *= s * s / max(v, .001);
          }
          c *= mix(1.25, 1., uNight);
          gl_FragColor = vec4(c, uFade);
          #include <colorspace_fragment>
        }`,
    });
    this.ribbon = own(new THREE.Mesh(g, m), 'loop-ribbon', 3);

    // ---- what only glows: the hoops, the tower's halos and its beam
    const quads = K.hoops * HOOP * 2 + RINGS * HALO + 1, gg = new THREE.BufferGeometry(), gx = new Uint16Array(quads * 6);
    this.gp = new Float32Array(quads * 12); this.gi = new Float32Array(quads * 16);
    this.B = [new THREE.BufferAttribute(this.gp, 3), new THREE.BufferAttribute(this.gi, 4)];
    gg.setAttribute('position', this.B[0]); gg.setAttribute('aInfo', this.B[1]);
    for (let q = 0; q < quads; q++) { const a = q * 4, o = q * 6; gx[o] = a; gx[o + 1] = a + 1; gx[o + 2] = a + 2; gx[o + 3] = a + 2; gx[o + 4] = a + 1; gx[o + 5] = a + 3; }
    gg.setIndex(new THREE.BufferAttribute(gx, 1));
    const gm = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aInfo; ${FOLD} ${GROW} uniform vec4 uTower; uniform float uUp; varying vec4 vI; varying float vK, vDist;
        void main() {
          vec3 p = position; vI = aInfo; vK = 1.;
          if (aInfo.x < .5) vK = risen(aInfo.w);                       // a hoop: lit once the ribbon has reached it
          else if (aInfo.x < 1.5) vK = uUp;
          else { // the beam: a sheet turned to you
            vec3 to = cameraPosition - (modelMatrix * vec4(uTower.xyz, 1.)).xyz; vec2 r = normalize(vec2(to.z, -to.x) + 1e-5);
            p = uTower.xyz + vec3(r.x * position.x, position.y * uTower.w, r.y * position.x); vK = uUp;
          }
          vec4 w = viewMatrix * modelMatrix * vec4(p, 1.); vDist = -w.z; gl_Position = fold(w);
        }`,
      fragmentShader: `uniform float uT, uFade, uRetro, uNight; varying vec4 vI; varying float vK, vDist;
        void main() {
          float x = vI.y, k = 0.; vec3 c = vec3(0.);
          if (vI.x < .5) { k = exp(-x * x * 5.) * .55 + exp(-x * x * 60.) * .9; c = mix(vec3(1., .55, .16), vec3(.62, .22, 1.), vI.z); k *= smoothstep(2., 16., vDist); }
          else if (vI.x < 1.5) { k = exp(-x * x * 4.) * .5 + exp(-x * x * 40.) * .7; c = mix(vec3(.55, .2, 1.), vec3(1., .62, .24), .5 + .5 * sin(vI.z * 6. - uT * 1.3)); }
          else { float y = vI.z; k = (exp(-x * x * 9.) * .30 + exp(-x * x * 260.) * 1.1) * smoothstep(0., .06, y) * pow(1. - y, .8); c = mix(vec3(1., .66, .30), vec3(.5, .18, 1.), smoothstep(.1, .85, y)); }
          k *= vK * uFade * mix(.55, 1., uNight);
          if (uRetro > .5) k = floor(k * 5. + .5) / 5.;
          if (k < .004) discard;
          gl_FragColor = vec4(c * k, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.glow = own(new THREE.Mesh(gg, gm), 'loop-glow', 6);

    // ---- the sky: violet from the edges in, a line of light along the horizon, and a few hundred stars
    const sm = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; varying vec2 vS; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; vS = p.xy / max(p.w, .001); gl_Position.z = p.w * .99999; }',
      fragmentShader: `uniform float uSky, uSkyFar, uRetro, uNight, uT; varying vec3 vD; varying vec2 vS;
        float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vD); float y = d.y, q = max(y, 0.);
          vec3 low = vec3(.40, .085, .42), mid = vec3(.105, .030, .30), high = vec3(.016, .007, .060), c;
          c = mix(low, mid, smoothstep(0., .20, q)); c = mix(c, high, smoothstep(.14, .72, q));
          c += vec3(.95, .42, .16) * exp(-q * 26.) * .34;                              // the county's own glow
          if (y < 0.) c = mix(c, vec3(.030, .010, .075), smoothstep(0., -.10, y));
          float line = exp(-y * y * 90000.) * uSky; c += vec3(1., .74, .38) * line * .9;   // the steady horizon
          vec3 g = floor(d * 90.), f = fract(d * 90.) - .5; float s = h3(g);
          c += vec3(.9, .85, 1.) * step(.9925, s) * smoothstep(.34, .05, length(f)) * smoothstep(.06, .35, y) * .8;
          // on the road the violet only comes in at the edges
          float edge = smoothstep(.15, 1.25, abs(vS.x)) * uSkyFar;
          float a = max(edge * smoothstep(-.02, .05, y), uSky);
          if (uRetro > .5) {
            float b = mod(floor(gl_FragCoord.x) + 2. * mod(floor(gl_FragCoord.y), 2.), 4.) / 4. - .4;
            c = pow(max(c, 0.), vec3(.4545)); c = floor(c * 14. + .5 + b * .8) / 14.;                   // (its sky is display colour already)
            gl_FragColor = vec4(c, a); return;
          }
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = own(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), sm), 'loop-sky', -2);
    this.group.name = 'loop-track'; this.group.add(this.ribbon, this.glow, this.sky); this.group.visible = false;
  }

  /** a new place: nothing of it is there yet */
  clear(A: Shape) {
    // the pads: at the head of each piece that speeds up, never two within a second
    const at = (k: keyof Shape['from'], x: number) => Math.round(A.from[k] + (A.to[k] - A.from[k]) * x);
    this.pads.length = this.hoops.length = 0;
    for (const [k, x] of [['climb', 0.36], ['climb', 0.72], ['loop', 0], ['link', 0.35], ['cork', 0.5], ['join', 0.4], ['spiral', 0.3], ['spiral', 0.75], ['kick', 0.45]] as const) this.pads.push([at(k, x), at(k, x) + 10]);
    for (const [k, x] of [['climb', 0.95], ['link', 0.2], ['cork', 0.27], ['cork', 0.73], ['spiral', 0.02], ['kick', 0.95], ['dive', 0.06]] as const) this.hoops.push(at(k, x));
    for (const a of [...this.A, ...this.B]) a.clearUpdateRanges();
  }
  // the pad's strength at a ring
  private pad(i: number) { let k = 0; for (const [a, b] of this.pads) if (i >= a && i <= b) k = Math.max(k, Math.min(1, (i - a) / 2, (b - i) / 2)); return k; }

  /** rings i0..i1 as they were just built */
  write(L: Laid, i0: number, i1: number) {
    const P = this.pos, V = this.up, I = this.info, A = L.shape;
    for (let i = i0; i < i1; i++) {
      const x = L.px[i], y = L.py[i], z = L.pz[i], ux = L.ux[i], uy = L.uy[i], uz = L.uz[i], tx = L.tx[i], ty = L.ty[i], tz = L.tz[i];
      const rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux, w = A.w[i], gone = i > A.from.gap && i < A.to.gap;
      const slim = clamp((w - S.slim) / 1.5, 0, 1), rail = 0.16 + 0.42 * slim, t = 0.16 + 0.24 * slim, under = 0.03 + 0.5 * slim, pad = Math.round(this.pad(i) * 127), l = L.at[i];
      for (let j = 0; j < ROW; j++) {
        const v = i * ROW + j, a = j === 0 || j === 8 || j === 1 ? -w - t : j === 2 || j === 3 ? -w : j === 4 || j === 5 ? w : w + t, o = (j === 1 || j === 2 || j === 5 || j === 6 ? rail : j === 3 || j === 4 ? 0 : -under) + 0.045;
        P[v * 3] = x + rx * a + ux * o; P[v * 3 + 1] = y + ry * a + uy * o; P[v * 3 + 2] = z + rz * a + uz * o;
        V[v * 4] = Math.round(ux * 127); V[v * 4 + 1] = Math.round(uy * 127); V[v * 4 + 2] = Math.round(uz * 127); V[v * 4 + 3] = pad;
        I[v * 4] = j; I[v * 4 + 1] = l; I[v * 4 + 2] = gone ? 0 : w; I[v * 4 + 3] = Math.max(0, L.high[i] - 0.05);
      }
      const h = this.hoops.indexOf(i); if (h >= 0) this.hoop(L, i, h);
    }
    const sizes = [3, 4, 4];
    this.A.forEach((a, k) => { a.addUpdateRange(i0 * ROW * sizes[k], (i1 - i0) * ROW * sizes[k]); a.needsUpdate = true; });
    if (i1 >= this.n) this.towerUp(L);
  }
  private quad(q: number, k: number, x: number, y: number, z: number, a: number, b: number, c: number, d: number) {
    const p = (q * 4 + k) * 3, i = (q * 4 + k) * 4, P = this.gp, I = this.gi;
    P[p] = x; P[p + 1] = y; P[p + 2] = z; I[i] = a; I[i + 1] = b; I[i + 2] = c; I[i + 3] = d;
  }
  private hoop(L: Laid, i: number, h: number) {
    const ux = L.ux[i], uy = L.uy[i], uz = L.uz[i], tx = L.tx[i], ty = L.ty[i], tz = L.tz[i], rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux;
    const a = L.shape.w[i] + 2.6, b = 6.4, up = 2.4, l = L.at[i], tint = h % 2;
    for (let s = 0; s < HOOP; s++) for (let band = 0; band < 2; band++) {
      const q = (h * HOOP + s) * 2 + band;
      for (let k = 0; k < 4; k++) {
        const t = ((s + (k >> 1)) / HOOP) * Math.PI * 2, side = k & 1 ? 1 : -1, m = band ? 1 : 1 + side * 0.13, f = band ? side * 0.9 : 0;
        const r = Math.cos(t) * a * m, o = Math.sin(t) * b * m + up;
        this.quad(q, k, L.px[i] + rx * r + ux * o + tx * f, L.py[i] + ry * r + uy * o + ty * f, L.pz[i] + rz * r + uz * o + tz * f, 0, side, tint, l);
      }
    }
  }
  private towerUp(L: Laid) {
    const T = L.tower, q0 = K.hoops * HOOP * 2, H = K.tower;
    this.u.uTower.value.set(T.x, T.y - 6, T.z, H);
    for (let r = 0; r < RINGS; r++) {
      const y = T.y + 40 + (H - 90) * (r / (RINGS - 1)), R = 34 - 22 * (r / (RINGS - 1));
      for (let s = 0; s < HALO; s++) for (let k = 0; k < 4; k++) { const t = ((s + (k >> 1)) / HALO) * Math.PI * 2, side = k & 1 ? 1 : -1; this.quad(q0 + r * HALO + s, k, T.x + Math.cos(t) * (R + side * 2.6), y, T.z + Math.sin(t) * (R + side * 2.6), 1, side, r / RINGS, 0); }
    }
    const b = q0 + RINGS * HALO; for (let k = 0; k < 4; k++) this.quad(b, k, (k & 1 ? 1 : -1) * 52, k >> 1, 0, 2, k & 1 ? 1 : -1, k >> 1, 0);
    for (const a of this.B) { a.clearUpdateRanges(); a.needsUpdate = true; }
  }
  get triangles() { return (this.ribbon.geometry.index!.count + this.glow.geometry.index!.count + this.sky.geometry.attributes.position.count) / 3; }
  dispose() { for (const m of [this.ribbon, this.glow, this.sky]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.group.removeFromParent(); }
}
