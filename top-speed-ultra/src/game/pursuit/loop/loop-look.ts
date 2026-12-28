// How the ribbon looks: dark glass between two rails of gold light, hung in a violet night over the county's lamps. Four meshes (the
// ribbon; what only glows: its hoops and the tower of light; the sky; the city below), one draw call each, with the gems' own a fifth. Every buffer is made behind the loading
// screen, and only in a run that may meet it; while you drive towards it the rings are written into them a few a step. No texture,
// no light and no pass of its own.
//
// Far off, the ribbon is drawn beyond the camera's far plane too (its depth is folded in), so the whole ride stands in the sky from
// the road. Nothing on it crosses your way more than twice a second, so nothing flashes.
import * as THREE from 'three';
import { clamp } from '../../util';
import { LOOP } from './loop-table';
import type { Laid, Shape } from './track';

const K = LOOP.look, S = LOOP.shape, ROW = 9, HOOP = 28, RINGS = 9, HALO = 24, BEAMS = 7, SPILL = 20;
const own = (m: THREE.Mesh, name: string, order: number) => { m.name = name; m.userData.retroSkip = m.userData.noAO = true; m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; m.visible = false; return m; };
// a far point keeps its place on the screen and its order in depth, but is never cut off by the far plane
const FOLD = `uniform float uFar;
  vec4 fold(vec4 v) { vec4 c = projectionMatrix * v; float d = -v.z, k = uFar * .72; if (d > k) { d = k + (uFar * .985 - k) * (1. - exp(-(d - k) / 2600.)); c.z = (projectionMatrix[2][2] * -d + projectionMatrix[3][2]) / d * c.w; } return c; }`;
// how it grows: rings behind the tip have risen off the road by now
const GROW = `uniform float uTip; float risen(float l) { return smoothstep(0., 1., (uTip - l) / ${K.unroll.toFixed(1)}); }`;

export class LoopLook {
  readonly group = new THREE.Group();
  readonly ribbon: THREE.Mesh; readonly glow: THREE.Mesh; readonly sky: THREE.Mesh; readonly city: THREE.Mesh;
  readonly u = {
    uT: { value: 0 }, uTip: { value: 0 }, uFade: { value: 0 }, uFar: { value: 1000 }, uRetro: { value: 0 }, uNight: { value: 1 }, uSky: { value: 0 }, uSkyFar: { value: 0 },
    uTower: { value: new THREE.Vector4() }, uAt: { value: 0 }, uUp: { value: 0 }, uFirst: { value: 0 }, uHigh: { value: 0 }, uO: { value: new THREE.Vector2() },
  };
  private pos: Float32Array; private up: Int8Array; private info: Float32Array; private gp: Float32Array; private gi: Float32Array;
  private A: THREE.BufferAttribute[]; private B: THREE.BufferAttribute[];
  private pads: [number, number][] = []; private hoops: number[] = []; private gt: Float32Array;

  constructor(readonly n: number) {
    // ---- the ribbon: eight corners a ring, round it: a rail's outside and inside, the deck in three lanes, the other rail, and
    // underneath (the lanes' lines run along the mesh's own edges, so they stay straight where it twists)
    const g = new THREE.BufferGeometry(), nv = n * ROW, idx = new Uint16Array((n - 1) * 8 * 6);
    this.pos = new Float32Array(nv * 3); this.up = new Int8Array(nv * 4); this.info = new Float32Array(nv * 4);
    this.A = [new THREE.BufferAttribute(this.pos, 3), new THREE.BufferAttribute(this.up, 4, true), new THREE.BufferAttribute(this.info, 4)];
    this.A.forEach((a, i) => { const q = this.sent[i]; (a as { updateRanges: { start: number; count: number }[] }).updateRanges = [q]; a.clearUpdateRanges = () => { q.count = 0; }; });      // (the renderer empties that list each time, and a new list is a new array)
    g.setAttribute('position', this.A[0]); g.setAttribute('aUp', this.A[1]); g.setAttribute('aInfo', this.A[2]);
    let k = 0;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 8; j++) { const a = i * ROW + j, b = a + ROW; idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({ name: 'loop-ribbon',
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
          // (gold as metal has it, not orange: the deck is dark glass with the light at its edges, and only far off all of it is gold)
          vec3 gold = vec3(1., .61, .15), deep = vec3(.030, .016, .034), hot = vec3(1., .76, .33), violet = vec3(.30, .09, .85), c; float solid = 1.;
          // light runs along it slowly, a wave every 300 m
          float run = .5 + .5 * sin(l * .021 - uT * 2.2);
          if (a > 2. && a < 5.) {
            float q0 = W * .3, x = a < 3. ? mix(-W, -q0, a - 2.) : a < 4. ? mix(-q0, q0, a - 3.) : mix(q0, W, a - 4.), edge = W - abs(x), k = smoothstep(2.2, 4.6, W);
            float far = smoothstep(25., 260., vDist);
            c = mix(deep, gold * .60, clamp(.03 + .34 * exp(-edge * .9) + .62 * far, 0., 1.)) * (.84 + .32 * run) + vec3(.052, .022, .125) * skim * (1. - far);
            c += gold * .7 * exp(-edge * edge * 9.); solid = mix(.90, 1., max(far, skim));
            // its three lanes
            c = mix(c, gold * 1.05, .85 * k * (aa(abs(x) - q0, .06) + .35 * aa(abs(x) - q0, .22)) * smoothstep(420., 60., vDist));
            // a boost pad: long arrows of light, pointing on
            if (vPad > .01) { float q = fract((l + abs(x) * 1.25) / 13.); c = mix(c, hot * 1.2, vPad * smoothstep(.0, .06, q) * (1. - smoothstep(.36, .46, q)) * smoothstep(W * .86, W * .7, abs(x)) * smoothstep(260., 40., vDist) * smoothstep(12., 70., vDist) * .8); c += violet * vPad * .22; }
          } else if (a < 7.) {
            float in1 = a > 1. && a < 6. ? 1. : 0., up = a < 1. ? a : a < 2. ? 2. - a : a < 6. ? a - 5. : 7. - a, top = max(in1, smoothstep(.35, 1., up));
            c = mix(gold * (.55 + .3 * run), hot * 1.35, top);
          } else {
            // underneath: violet glass, a spine of gold, ribs far apart
            float x = (a - 7.5) * 2. * W, rib = aa(abs(fract(l / 45.) - .5) * 45., .55) * smoothstep(700., 120., vDist);
            c = mix(vec3(.045, .014, .12), violet * .34, .2 + .5 * skim) + gold * (.55 * exp(-x * x * 2.2) + .8 * rib + .5 * exp(-(W - abs(x)) * 1.6) + .22 * smoothstep(80., 420., vDist));
          }
          c += hot * tip * 1.4;
          // far off it stands in the violet haze, never quite lost
          c = mix(c, vec3(.10, .03, .20) * mix(1.5, 1., uNight) + gold * .36, (1. - exp(-vDist * vDist / 2.6e6)) * .72);
          if (uRetro > .5) {
            // Retro: flat steps of the same gold
            vec2 g = mod(floor(gl_FragCoord.xy), 4.); float b = mod(g.x + 2. * g.y + (g.x > 1.5 ? 1.5 : 0.), 4.) / 4. - .375;
            float v = max(max(c.r, c.g), c.b), s = floor(pow(v, .5) * 10. + .5 + b * .55) / 10.; c *= s * s / max(v, .001);
          }
          c *= mix(1.25, 1., uNight);
          gl_FragColor = vec4(c, uFade * solid);
          #include <colorspace_fragment>
        }`,
    });
    this.ribbon = own(new THREE.Mesh(g, m), 'loop-ribbon', 3);

    // ---- what only glows: the hoops, the tower's halos and its beam
    const quads = K.hoops * HOOP * 2 + RINGS * HALO + BEAMS + 1 + SPILL + ((n - 1) >> 1), gg = new THREE.BufferGeometry(), gx = new Uint16Array(quads * 6);
    this.gp = new Float32Array(quads * 12); this.gi = new Float32Array(quads * 16); this.gt = new Float32Array(quads * 12);
    this.B = [new THREE.BufferAttribute(this.gp, 3), new THREE.BufferAttribute(this.gi, 4), new THREE.BufferAttribute(this.gt, 3)];
    gg.setAttribute('position', this.B[0]); gg.setAttribute('aInfo', this.B[1]); gg.setAttribute('aAlong', this.B[2]);
    for (let q = 0; q < quads; q++) { const a = q * 4, o = q * 6; gx[o] = a; gx[o + 1] = a + 1; gx[o + 2] = a + 2; gx[o + 3] = a + 2; gx[o + 4] = a + 1; gx[o + 5] = a + 3; }
    gg.setIndex(new THREE.BufferAttribute(gx, 1));
    const gm = new THREE.ShaderMaterial({ name: 'loop-glow',
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aInfo; attribute vec3 aAlong; ${FOLD} ${GROW} uniform vec4 uTower; uniform float uUp, uFirst; varying vec4 vI; varying float vK, vDist;
        void main() {
          vec3 p = position; vI = aInfo; vK = 1.;
          if (aInfo.x < .5) vK = risen(aInfo.w);                       // a hoop: lit once the ribbon has reached it
          else if (aInfo.x < 1.5) vK = uUp;
          else if (aInfo.x > 4.5) vK = uFirst;                         // its light along your lane, on the road
          else if (aInfo.x > 3.5) { // and in the air over its foot: a low wide glow turned to you
            vec3 foot = aAlong, to = cameraPosition - (modelMatrix * vec4(foot, 1.)).xyz; vec2 r = normalize(vec2(to.z, -to.x) + 1e-5); float d = length(to);
            p = foot + vec3(r.x * position.x, position.y, r.y * position.x) * (.45 + d * .00125); vK = uFirst;
          }
          else if (aInfo.x > 2.5) { // the glow round the ribbon, seen from afar: a band turned to you
            vec3 to = cameraPosition - (modelMatrix * vec4(p, 1.)).xyz; float d = length(to); vK = risen(aInfo.w);
            p.y -= aInfo.z * (1. - vK); vec3 side = cross(aAlong, to); p += side / max(length(side), .001) * aInfo.y * (3. + d * .021);
          } else { // the beam: a sheet turned to you
            vec3 foot = uTower.xyz + aAlong, to = cameraPosition - (modelMatrix * vec4(foot, 1.)).xyz; vec2 r = normalize(vec2(to.z, -to.x) + 1e-5);
            p = foot + vec3(r.x * position.x, position.y * uTower.w, r.y * position.x); vK = uUp;
          }
          vec4 w = viewMatrix * modelMatrix * vec4(p, 1.); vDist = -w.z; gl_Position = fold(w);
          if (aInfo.x > 3.5 && aInfo.x < 4.5) gl_Position.z = fold(vec4(w.xyz * 2.2, 1.)).z / fold(vec4(w.xyz * 2.2, 1.)).w * gl_Position.w;   // (behind the ribbon, which stands out against it)
          if (aInfo.x > 4.5) { w.xyz *= .96; vec4 n = fold(w); gl_Position.z = n.z / n.w * gl_Position.w; }   // (it lies on the road, not in it)
        }`,
      fragmentShader: `uniform float uT, uFade, uRetro, uNight; varying vec4 vI; varying float vK, vDist;
        void main() {
          float x = vI.y, k = 0.; vec3 c = vec3(0.);
          if (vI.x < .5) { k = exp(-x * x * 5.) * .55 + exp(-x * x * 60.) * .9; c = mix(vec3(1., .55, .16), vec3(.62, .22, 1.), vI.z); k *= smoothstep(2., 16., vDist); }
          else if (vI.x < 1.5) { k = exp(-x * x * 4.) * .5 + exp(-x * x * 40.) * .7; c = mix(vec3(.55, .2, 1.), vec3(1., .62, .24), .5 + .5 * sin(vI.z * 6. - uT * 1.3)); }
          else if (vI.x > 4.5) { float q = vI.z, e = abs(x) - .52, run = .72 + .28 * sin(vI.w * .055 - uT * 2.6); k = (exp(-x * x * 2.6) * .55 + exp(-e * e * 300.) * 1.3) * min(1., q * 1.5) * run * smoothstep(5., 22., vDist); c = vec3(1., .56, .15); }
          else if (vI.x > 3.5) { float y = max(vI.z, 0.), r = length(vec2(x, y)), a = atan(y + .02, x), rays = .88 + .12 * sin(a * 19. + sin(a * 7.) * 2.), o = max(0., 1. - r); k = (o * o * .42 * rays + exp(-r * r * 60.) * .35 + exp(-y * y * 420.) * o * .55) * smoothstep(90., 260., vDist); c = mix(vec3(1., .58, .18), vec3(.62, .20, .62), smoothstep(.15, .9, r)); }
          else if (vI.x > 2.5) { k = exp(-x * x * 5.) * .40 * smoothstep(70., 420., vDist); c = vec3(1., .50, .10); }
          else { float y = vI.z; k = (exp(-x * x * 9.) * .30 + exp(-x * x * 260.) * 1.1) * smoothstep(0., .06, y) * pow(1. - y, .8); c = mix(vec3(1., .66, .30), vec3(.5, .18, 1.), smoothstep(.1, .85, y)); }
          k *= vK * uFade * mix(.55, 1., uNight);
          if (uRetro > .5) { if (vI.x > 3.5) { vec2 g = mod(floor(gl_FragCoord.xy), 2.); k = max(0., k + (abs(g.x - g.y) * 2. + g.y - 1.5) * .062); } k = floor(k * 5. + .5) / 5.; }   // (its light on the road and in the air, in the style's own dither)
          if (k < .004) discard;
          gl_FragColor = vec4(c * k, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.glow = own(new THREE.Mesh(gg, gm), 'loop-glow', 6);

    // ---- the sky: violet from the edges in, a line of light along the horizon, and a few hundred stars
    const sm = new THREE.ShaderMaterial({ name: 'loop-sky',
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; varying vec2 vS; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; vS = p.xy / max(p.w, .001); gl_Position.z = p.w * .99999; }',
      fragmentShader: `uniform float uSky, uSkyFar, uRetro, uNight, uT; varying vec3 vD; varying vec2 vS;
        float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vD); float y = d.y, q = max(y, 0.);
          vec3 low = vec3(.120, .022, .165), mid = vec3(.026, .0085, .090), high = vec3(.0040, .0020, .0185), c;
          c = mix(low, mid, smoothstep(0., .20, q)); c = mix(c, high, smoothstep(.14, .72, q));
          c += vec3(.80, .30, .16) * exp(-q * 30.) * .13;                              // the county's own glow
          if (y < 0.) c = mix(c * .8, vec3(.012, .005, .030), smoothstep(0., -.07, y));
          float line = exp(-y * y * 120000.) * uSky; c += vec3(1., .66, .26) * line * .55;   // the steady horizon
          vec3 g = floor(d * 90.), f = fract(d * 90.) - .5; float s = h3(g);
          c += vec3(.9, .85, 1.) * step(.9925, s) * smoothstep(.34, .05, length(f)) * smoothstep(.06, .35, y) * .55;
          // on the road the violet only comes in at the edges
          float edge = smoothstep(.15, 1.25, abs(vS.x)) * uSkyFar;
          float a = max(edge * smoothstep(-.02, .05, y), uSky);
          if (uRetro > .5) {
            float b = mod(floor(gl_FragCoord.x) + 2. * mod(floor(gl_FragCoord.y), 2.), 4.) / 4. - .4;
            c = pow(max(c, 0.), vec3(.4545)); c = pow(floor(c * 26. + .5 + b * .8) / 26., vec3(2.2));     // (flat bands, broken up by its dither)
          }
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = own(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), sm), 'loop-sky', -2);

    // ---- the county by night: street lamps along the blocks, and neon among them, out to the horizon. One flat disc that lies on the
    // ground under you and lights up as you climb (on the road it is not there)
    const rings = [0, 120, 300, 600, 1000, 1600, 2600, 4200, 7000, 12000, 20000], seg = 28, cp: number[] = [], ci: number[] = [];
    for (const r of rings) for (let k = 0; k < seg; k++) cp.push(Math.cos((k / seg) * Math.PI * 2) * r, 0, Math.sin((k / seg) * Math.PI * 2) * r);
    for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + ((k + 1) % seg); ci.push(a, b, a + seg, a + seg, b, b + seg); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci);
    const cm = new THREE.ShaderMaterial({ name: 'loop-city',
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
      vertexShader: `${FOLD} uniform vec2 uO; varying vec2 vG; varying float vDist;
        void main() { vec4 w = modelMatrix * vec4(position, 1.); vG = w.xz + uO; vec4 v = viewMatrix * w; vDist = length(v.xyz); gl_Position = fold(v);
          // (it counts as nearer than it is: ground a little higher than the road does not swallow it)
          v.xyz *= .92; vec4 n = fold(v); gl_Position.z = n.z / n.w * gl_Position.w; }`,
      fragmentShader: `uniform float uHigh, uRetro, uFade, uT; varying vec2 vG; varying float vDist;
        float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
        // a row of lamps every 'gap' m along lines 'line' m apart; far off it melts into the light it gives
        float lamps(vec2 p, float line, float gap, float r, float px) {
          float a = abs(fract(p.x / line + .5) - .5) * line, b = abs(fract(p.y / gap + .5) - .5) * gap, R = max(r, px * .7);
          float dotted = exp(-(a * a + b * b) / (R * R)), row = exp(-a * a / (R * R)) * .9 * R / gap;
          return mix(dotted, row, smoothstep(gap * .16, gap * .42, px)) * min(1., r * r / (R * R) * 2.4 + .015);
        }
        void main() {
          vec2 p = vG; float px = max(length(dFdx(p)), length(dFdy(p))) * .5;
          p = mat2(.966, -.259, .259, .966) * p;
          float town = smoothstep(.30, .62, noise(p / 900.)) * .8 + .2, big = smoothstep(.45, .75, noise(p / 2300. + 7.));
          float st = lamps(p, 172., 34., 1.5, px) + lamps(p.yx, 236., 34., 1.5, px), av = lamps(p + 40., 690., 22., 2.6, px) + lamps(p.yx + 90., 940., 22., 2.6, px);
          vec2 q = p / 29., i = floor(q), f = (fract(q) - .5) * 29.; float n = h2(i), R = max(1.6, px * .8);
          float win = step(.80, n) * exp(-dot(f, f) / (R * R)) * min(1., 2.6 / (R * R) + .03) * smoothstep(15., 4., px);
          vec3 neon = n > .965 ? vec3(1., .10, .62) : n > .93 ? vec3(.06, .72, 1.) : n > .90 ? vec3(.55, .16, 1.) : vec3(1., .70, .36) * .5;
          vec3 c = vec3(1., .52, .17) * (st * town * 1.15 + av * 1.7) + neon * win * town * 2.4 + vec3(.55, .14, .42) * .02 * big + vec3(1., .45, .16) * .004 * town;
          c *= exp(-vDist / 5200.) * (1. - smoothstep(14000., 19500., vDist)) * uHigh * uFade * 2.1;
          float m = max(c.r, max(c.g, c.b)); if (m < .003) discard;
          if (uRetro > .5) c *= (floor(sqrt(m) * 6. + .35) / 6.) / max(sqrt(m), .001);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.city = own(new THREE.Mesh(cg, cm), 'loop-city', 2);
    this.group.name = 'loop-track'; this.group.add(this.ribbon, this.glow, this.sky, this.city); this.group.visible = false;
  }

  /** a new place: nothing of it is there yet */
  clear(A: Shape) {
    // the pads: at the head of each piece that speeds up, never two within a second
    const at = (k: keyof Shape['from'], x: number) => Math.round(A.from[k] + (A.to[k] - A.from[k]) * x);
    this.pads.length = this.hoops.length = 0;
    for (const [k, x] of [['climb', 0.36], ['climb', 0.72], ['loop', 0], ['link', 0.35], ['cork', 0.5], ['join', 0.4], ['spiral', 0.3], ['spiral', 0.75], ['kick', 0.45]] as const) this.pads.push([at(k, x), at(k, x) + 10]);
    for (const [k, x] of [['climb', 0.95], ['link', 0.2], ['cork', 0.27], ['cork', 0.73], ['spiral', 0.02], ['kick', 0.95], ['dive', 0.06]] as const) this.hoops.push(at(k, x));
    for (const a of this.A) a.clearUpdateRanges(); for (const a of this.B) a.clearUpdateRanges();
  }
  // the pad's strength at a ring
  private pad(i: number) { let k = 0; for (const [a, b] of this.pads) if (i >= a && i <= b) k = Math.max(k, Math.min(1, (i - a) / 2, (b - i) / 2)); return k; }

  /** rings i0..i1 as they were just built */
  write(L: Laid, i0: number, i1: number) {
    const P = this.pos, V = this.up, I = this.info, A = L.shape;
    for (let i = i0; i < i1; i++) {
      const x = L.px[i], y = L.py[i], z = L.pz[i], ux = L.ux[i], uy = L.uy[i], uz = L.uz[i], tx = L.tx[i], ty = L.ty[i], tz = L.tz[i];
      const rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux, w = A.w[i], gone = i > A.from.gap && i < A.to.gap;
      const slim = clamp((w - S.slim) / 1.5, 0, 1), rail = 0.12 + 0.2 * slim, t = 0.1 + 0.08 * slim, under = 0.03 + 0.3 * slim, pad = Math.round(this.pad(i) * 127), l = L.at[i];
      for (let j = 0; j < ROW; j++) {
        const v = i * ROW + j, a = j === 0 || j === 8 ? -w - t : j === 1 ? -w - t * 0.6 : j === 2 ? -w : j === 3 ? -w * 0.3 : j === 4 ? w * 0.3 : j === 5 ? w : j === 6 ? w + t * 0.6 : w + t, o = (j === 1 || j === 6 ? rail : j > 1 && j < 6 ? 0 : -under) + 0.045;
        P[v * 3] = x + rx * a + ux * o; P[v * 3 + 1] = y + ry * a + uy * o; P[v * 3 + 2] = z + rz * a + uz * o;
        V[v * 4] = Math.round(ux * 127); V[v * 4 + 1] = Math.round(uy * 127); V[v * 4 + 2] = Math.round(uz * 127); V[v * 4 + 3] = pad;
        I[v * 4] = j; I[v * 4 + 1] = l; I[v * 4 + 2] = gone ? 0 : w; I[v * 4 + 3] = Math.max(0, L.high[i] - 0.05);
      }
      const h = this.hoops.indexOf(i); if (h >= 0) this.hoop(L, i, h);
    }
    // (one stretch to send for each, growing until the next frame has taken it: the same three objects every time)
    for (let k = 0; k < 3; k++) { const a = this.A[k], q = this.sent[k], z = a.itemSize, f = i0 * ROW * z, t = i1 * ROW * z; if (!q.count) { q.start = f; q.count = t - f; } else { const s = Math.min(q.start, f); q.count = Math.max(q.start + q.count, t) - s; q.start = s; } a.needsUpdate = true; }
    // (the glow round it, a band for every second ring)
    const q0 = this.quads0; for (let i = i0 + (i0 & 1); i < i1; i += 2) { if (i >= 2) this.band(L, q0 + (i >> 1) - 1, i - 2, i); }
    if (i1 >= this.n) this.towerUp(L);
  }
  private sent = [{ start: 0, count: 0 }, { start: 0, count: 0 }, { start: 0, count: 0 }];
  private get quads0() { return K.hoops * HOOP * 2 + RINGS * HALO + BEAMS + 1 + SPILL; }
  private band(L: Laid, q: number, a: number, b: number) {
    const F = L.shape.from.gap, T = L.shape.to.gap, off = a >= F && b <= T;
    for (let k = 0; k < 4; k++) { const i = off ? a : k >> 1 ? b : a, o = (q * 4 + k) * 3; this.quad(q, k, L.px[i], L.py[i], L.pz[i], 3, k & 1 ? 1 : -1, L.high[i], L.at[i]); this.gt[o] = L.tx[i]; this.gt[o + 1] = L.ty[i]; this.gt[o + 2] = L.tz[i]; }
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
    // its beam, and a ring of lesser ones outside the spiral, so there is always one to pass
    for (let m = 0; m < BEAMS; m++) for (let k = 0; k < 4; k++) {
      const b = q0 + RINGS * HALO + m, o = (b * 4 + k) * 3, t = (m / (BEAMS - 1)) * Math.PI * 2 + 0.4, R = m ? K.far : 0;
      this.quad(b, k, (k & 1 ? 1 : -1) * (m ? 30 : 56), (k >> 1) * (m ? 0.62 + 0.14 * (m % 3) : 1), 0, 2, k & 1 ? 1 : -1, k >> 1, 0);
      this.gt[o] = Math.cos(t) * R; this.gt[o + 1] = 0; this.gt[o + 2] = Math.sin(t) * R;
    }
    // what you see of it first, from a long way off and under whatever hides the sky: its light on your lane, and over its foot
    const F = q0 + RINGS * HALO + BEAMS, P = L.path!, c = this.at;
    for (let k = 0; k < 4; k++) { const o = (F * 4 + k) * 3; this.quad(F, k, (k & 1 ? 1 : -1) * 150, (k >> 1) * 62, 0, 4, k & 1 ? 1 : -1, k >> 1, 0); this.gt[o] = 0; this.gt[o + 1] = L.py[0]; this.gt[o + 2] = 0; }
    for (let m = 0; m < SPILL; m++) for (let k = 0; k < 4; k++) {
      const s = K.spill * ((m + (k >> 1)) / SPILL - 1) + 24, side = k & 1 ? 1 : -1, p = P.at(L.s0 + s, L.d + side * 3.1, c);
      this.quad(F + 1 + m, k, p.x - L.ax, p.y + 0.10, p.z - L.az, 5, side, (m + (k >> 1)) / SPILL, s);
    }
    for (const a of this.B) { a.clearUpdateRanges(); a.needsUpdate = true; }
  }
  private at = { x: 0, y: 0, z: 0, h: 0 };
  get materials() { return [this.ribbon, this.glow, this.sky, this.city].map((m) => m.material as THREE.Material); }
  show(on: boolean) { this.group.visible = this.ribbon.visible = this.glow.visible = this.sky.visible = this.city.visible = on; }
  get triangles() { return (this.ribbon.geometry.index!.count + this.glow.geometry.index!.count + this.sky.geometry.attributes.position.count + this.city.geometry.index!.count) / 3; }
  dispose() { for (const m of [this.ribbon, this.glow, this.sky, this.city]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.group.removeFromParent(); }
}
