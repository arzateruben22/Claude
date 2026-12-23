// How the drops look: the Autopilot's ring over the road, the gems and the thread of light they hang on, and the light ring on
// the steering wheel. Each is one draw call, made once, nothing allocated per frame; at most two are drawn at a time (the ring on
// the road; or the gems with their thread, and the wheel's ring from the seat). Unlit and untouched by fog, so they read by day,
// at night and in Retro alike.
//
// One blending for all three, "premultiplied": what is solid covers what is behind it, what glows only adds light. So a gem and
// its glow, or the ring, its dark glass and its halo, are one mesh.
import * as THREE from 'three';
import { clamp } from '../util';
import { DROPS } from './drops-table';

const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false } as const;
const dress = (m: THREE.Mesh, name: string, order: number) => { m.name = name; m.userData.retroSkip = true; m.userData.noAO = true; m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; return m; };

// ------------------------------------------------------------------------------------------------ the ring on the road
export interface RingMesh { mesh: THREE.Mesh; /** x, y, z: the road under it */ set(x: number, y: number, z: number, eye: THREE.Vector3, grow: number, t: number, night: number): void }
/** a quad turned to the camera: the hoop, the steering wheel in it (turning a little, by itself), dark glass behind them so both
 *  read against a bright sky, a halo, and a soft column of light over it that shows from far off. Far away it is drawn larger (it
 *  stands on the same spot of road and is its own size again well before you reach it) and bolder, or it would be a few pixels */
export function ringMesh(): RingMesh {
  const g = new THREE.PlaneGeometry(1, 1);
  const u = { uT: { value: 0 }, uNight: { value: 0 }, uGrow: { value: 1 }, uFar: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    ...BLEND, uniforms: u,
    vertexShader: `varying vec2 vP;
      void main() {
        // (metres from the hoop's middle: 2.6 to each side, 2.1 below it, 13 above for the column)
        vP = vec2(position.x * 5.2, position.y < 0. ? -2.1 : 13.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0., 1.);
      }`,
    fragmentShader: `varying vec2 vP; uniform float uT, uNight, uGrow, uFar;
      float line(float d, float w, float a) { return 1. - smoothstep(w - a, w + a, abs(d)); }
      float bar(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
      void main() {
        vec2 p = vP / max(uGrow, .05);
        float r = length(p), a = max(fwidth(r), .004) * 1.1;
        // the hoop, 1.45 m out
        float hoop = line(r - 1.45, .085 + .075 * uFar, a), inside = 1. - smoothstep(1.45 - a, 1.45 + a, r);
        // the wheel: rim, hub and three spokes, turning to and fro
        float w = sin(uT * 1.9) * .42, c = cos(w), s = sin(w);
        vec2 q = mat2(c, -s, s, c) * p;
        float rim = line(length(q) - .82, .075 + .03 * uFar, a);
        float hub = 1. - smoothstep(.2 - a, .2 + a, length(q));
        float sp = min(bar(q, vec2(-.78, .04), vec2(-.15, 0.)), min(bar(q, vec2(.78, .04), vec2(.15, 0.)), bar(q, vec2(0., -.78), vec2(0., -.15))));
        float wheel = max(max(rim, hub), 1. - smoothstep(.062 + .03 * uFar - a, .062 + .03 * uFar + a, sp));
        float lit = max(hoop, wheel * .96), pulse = .86 + .14 * sin(uT * 3.2);
        // light round the hoop, and the column
        float d = abs(r - 1.45), rest = 1. - smoothstep(.1, mix(.62, 1.1, smoothstep(-1.4, .3, p.y)), r - 1.45);      // (it dies away round the hoop, before it meets the road)
        float halo = exp(-d * d * 3.4) * .62 + exp(-d * 1.9) * .22;
        float up = max(0., p.y - 1.2), col = exp(-p.x * p.x * 2.3) * exp(-up * .2) * step(1.2, p.y) * .34;
        // (by day the glass is darker and the light keeps to the outside of the hoop: a pale ring on a pale sky would be lost)
        float day = 1. - uNight, far = day * uFar;
        float glow = (halo * rest * pulse + col) * mix(.62, 1., uNight) * (1. - inside * .85 * day);
        vec3 ice = vec3(.80, .92, 1.);
        float glass = max(inside * mix(.5, .82, day), exp(-max(0., r - 1.45) * mix(5., 2.2, far)) * rest * mix(.55, .9, far) * day) * (1. - lit);
        // (and far off by day the column is a white line with dark sides: light alone shows on no pale sky)
        float beam = far * step(1.45, p.y) * exp(-up * .12), x = abs(p.x);
        lit = max(lit, beam * line(x, .11, a)); glass = max(glass, beam * .6 * (1. - smoothstep(.2, .55, x))) * (1. - lit);
        float edge = 1. - smoothstep(12., 13., vP.y), k = smoothstep(0., .25, uGrow);
        gl_FragColor = vec4((ice * glow * (1. - glass) + vec3(1.) * lit * 1.25 + vec3(.012, .02, .035) * glass) * edge, max(lit, glass) * edge) * k;
        #include <colorspace_fragment>
      }`,
  });
  // (the quad runs from -0.5 to 0.5; the shader places its corners)
  const mesh = dress(new THREE.Mesh(g, m), 'autopilot-ring', 4);
  const up = new THREE.Vector3(0, 1, 0);
  return { mesh, set(x, y, z, eye, grow, t, night) {
    // (up to `real` m its own size; from there it shrinks on the screen more slowly than the road does)
    const d = Math.hypot(eye.x - x, eye.z - z), R = DROPS.ring, k = Math.min(R.most, Math.max(1, d / R.real) ** R.bigger);
    mesh.scale.setScalar(k); mesh.position.set(x, y + R.lift * k, z); u.uFar.value = clamp((d - R.real) / R.real, 0, 1);
    mesh.quaternion.setFromAxisAngle(up, Math.atan2(eye.x - x, eye.z - z));
    u.uT.value = t; u.uNight.value = night; u.uGrow.value = grow;
  } };
}

// ------------------------------------------------------------------------------------------------ the gems and their thread
export const GEM = 0, SILVER = 1, DASH = 2, BRANCH = 3;
export interface GemMesh {
  mesh: THREE.Mesh; max: number;
  /** one thing drawn: `kind`, where (scene units), its size (a dash: its length along the road), its turn (rad), how bright (0..1) */
  put(i: number, kind: number, x: number, y: number, z: number, size: number, turn: number, light: number, slope?: number): void;
  done(n: number, t: number, night: number): void;
}
/** `max` instances of one small mesh: a cut stone (48 facets) with a glow behind it, or, for a dash of the thread, the glow's quad
 *  alone laid along the road */
export function gemMesh(max: number): GemMesh {
  const P: number[] = [], N: number[] = [], S: number[] = [], I: number[] = [];
  const corner = (x: number, y: number, z: number, n: THREE.Vector3, part: number) => { P.push(x, y, z); N.push(n.x, n.y, n.z); S.push(part); return S.length - 1; };
  // the glow first, so the stone covers it
  const o = new THREE.Vector3(), q = [corner(-1, -1, 0, o, 1), corner(1, -1, 0, o, 1), corner(1, 1, 0, o, 1), corner(-1, 1, 0, o, 1)];
  I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  // the stone, about its upright axis: a point, a small shoulder, the girdle, and the same below: the wallet's gem turned to 3D
  const rows: [number, number][] = [[1.12, 0], [0.5, 0.58], [0.06, 0.86], [-0.42, 0.6], [-1.12, 0]], n8 = 8, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  const at = (r: number, k: number, v: THREE.Vector3) => { const [y, R] = rows[r], t = ((k + (r % 2) * 0.5) / n8) * Math.PI * 2; return v.set(Math.cos(t) * R, y, Math.sin(t) * R); };
  const facet = () => { nn.subVectors(b, a).cross(c.clone().sub(a)).normalize(); if (nn.dot(a.clone().add(b).add(c)) < 0) { const t = b.clone(); b.copy(c); c.copy(t); nn.negate(); } I.push(corner(a.x, a.y, a.z, nn, 0), corner(b.x, b.y, b.z, nn, 0), corner(c.x, c.y, c.z, nn, 0)); };
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < n8; k++) {
    // (each row stands half a step round from the last: triangles, like a brilliant's)
    const odd = r % 2;
    if (rows[r][1] > 0) { at(r, k, a); at(r, k + 1, b); at(r + 1, k + odd, c); facet(); }
    if (rows[r + 1][1] > 0) { at(r + 1, k, a); at(r + 1, k + 1, b); at(r, k + 1 - odd, c); facet(); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(S, 1));
  g.setIndex(I);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0;
  const u = { uT: { value: 0 }, uNight: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    ...BLEND, uniforms: u, side: THREE.DoubleSide,
    vertexShader: `attribute float part; attribute vec4 iA, iB; uniform float uT, uNight;
      varying vec3 vC; varying vec2 vQ; varying float vPart, vKind;
      const vec3 KEY = vec3(.45, .8, .39), COOL = vec3(-.62, .2, -.75);
      void main() {
        float kind = iB.x, size = iB.y, light = iB.z; vKind = kind; vPart = part; vQ = position.xy;
        float c = cos(iA.w), s = sin(iA.w);
        vec4 far = vec4(0., 0., 2., 1.);
        if (part < .5) {
          if (kind > 1.5) { gl_Position = far; return; }
          vec3 p = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x) * size;
          vec3 n = vec3(c * normal.x + s * normal.z, normal.y, c * normal.z - s * normal.x);
          vec4 w = viewMatrix * vec4(iA.xyz + p, 1.);
          vec3 e = normalize(-w.xyz), nv = (viewMatrix * vec4(n, 0.)).xyz;
          // cut stone: each facet takes one of three tones, and flashes white as it turns through the light
          float k = clamp(dot(n, KEY) * .5 + .5, 0., 1.), back = max(0., dot(n, COOL)), flash = pow(max(0., dot(reflect(-e, nv), normalize((viewMatrix * vec4(KEY, 0.)).xyz))), 14.);
          vec3 deep = vec3(.01, .10, .52), mid = vec3(.03, .46, 1.), hi = vec3(.45, .95, 1.);
          if (kind > .5) { deep = vec3(.16, .18, .22); mid = vec3(.52, .56, .62); hi = vec3(.93, .96, 1.); }
          vec3 t = mix(deep, mid, smoothstep(.12, .62, k)); t = mix(t, hi, smoothstep(.6, .98, k)); t += mid * back * .55 + vec3(1.) * flash * 1.3;
          t += hi * pow(1. - abs(nv.z), 3.) * .5;
          vC = t * light;
          gl_Position = projectionMatrix * w;
        } else if (kind < 1.5) {
          vec4 w = viewMatrix * vec4(iA.xyz, 1.); w.xy += position.xy * size * 2.5; w.z -= size * .6;
          // (its glow goes as it comes up to the eye: seen from behind the car, one just missed would wash the picture blue)
          vC = (kind > .5 ? vec3(.62, .70, .82) : vec3(.10, .55, 1.)) * mix(.34, .62, uNight) * light * smoothstep(3., 9., -w.z);
          gl_Position = projectionMatrix * w;
        } else {
          // a dash on the road: size long, a hand wide (wider far off, so it never breaks up)
          vec3 mid = iA.xyz; float dist = length((viewMatrix * vec4(mid, 1.)).xyz), wide = .075 + dist * .0011;
          vec3 p = mid + vec3(s * position.y * size + c * position.x * wide * 2., iB.w * position.y * size, c * position.y * size - s * position.x * wide * 2.);
          vC = (kind > 2.5 ? vec3(.16, .66, 1.) : vec3(.86, .95, 1.)) * mix(.62, .85, uNight) * light;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }
      }`,
    fragmentShader: `varying vec3 vC; varying vec2 vQ; varying float vPart, vKind;
      void main() {
        if (vPart < .5) gl_FragColor = vec4(vC, 1.);
        else if (vKind < 1.5) { float r = length(vQ), g = exp(-r * r * 3.2) - .04; if (g <= 0.) discard; gl_FragColor = vec4(vC * g, 0.); }
        else { float x = 1. - abs(vQ.x), y = 1. - vQ.y * vQ.y, g = smoothstep(0., .9, x) * smoothstep(0., .5, y); gl_FragColor = vec4(vC * g, g * .35); }
        #include <colorspace_fragment>
      }`,
  });
  const mesh = dress(new THREE.Mesh(g, m), 'road-gems', 5), fa = A.array as Float32Array, fb = B.array as Float32Array;
  return { mesh, max,
    put(i, kind, x, y, z, size, turn, light, slope = 0) { const j = i * 4; fa[j] = x; fa[j + 1] = y; fa[j + 2] = z; fa[j + 3] = turn; fb[j] = kind; fb[j + 1] = size; fb[j + 2] = light; fb[j + 3] = slope; },
    done(n, t, night) {
      g.instanceCount = n; mesh.visible = n > 0; u.uT.value = t; u.uNight.value = night;
      if (n) { A.needsUpdate = B.needsUpdate = true; }
    } };
}

// ------------------------------------------------------------------------------------------------ the light on the wheel
export interface WheelLight { mesh: THREE.Mesh; set(left: number, handing: number, t: number, day: number): void }
/** a thin ring of light just inside the steering wheel's rim (radius `r` m): it runs down as the ride does, and in the last second
 *  the whole ring lights and breathes: your hands, please */
export function wheelLight(r: number): WheelLight {
  const g = new THREE.PlaneGeometry(r * 2.5, r * 2.5);
  const u = { uLeft: { value: 1 }, uHand: { value: 0 }, uT: { value: 0 }, uDay: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    ...BLEND, uniforms: u, side: THREE.DoubleSide, depthTest: true,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uLeft, uHand, uT, uDay;
      void main() {
        // (the rim's own shape, spec.ts rimAt: a circle cut nearly flat along the bottom, a little flatter at the top. How far from it:
        // the farthest outside of the three, their corners rounded)
        vec2 q = vP / ${r.toFixed(4)}; float a = max(fwidth(vP.x) / ${r.toFixed(4)}, .004);
        float c1 = sqrt(max(0., 1. - q.x * q.x)), d0 = length(q) - 1.;
        float low = -.74 - .16 * max(0., c1 - .74) - q.y, top = q.y - .93 - .45 * max(0., c1 - .93), cut = max(low, top);
        float h = max(.05 - abs(d0 - cut), 0.) / .05, d = max(d0, cut) + h * h * .0125;
        float t = atan(vP.x, vP.y) / 6.2831853; t = t < 0. ? t + 1. : t;           // from the top, clockwise
        float on = 1. - smoothstep(uLeft - .004, uLeft + .004, t);
        float core = 1. - smoothstep(.014 - a, .014 + a, abs(d)), glow = exp(-d * d * 700.) * .3;
        float hand = uHand * (.72 + .28 * cos(uT * 12.566));                       // two breaths a second, never a flash
        float k = max(on, hand);
        vec3 c = mix(vec3(.80, .92, 1.), vec3(1.), core);
        float wide = exp(-d * d * 160.) * hand * .4;
        gl_FragColor = vec4(c * (core * 1.15 + glow) * (k * .95 + .05) + vec3(.80, .92, 1.) * wide, core * k * mix(.8, 1., uDay));
        gl_FragColor.rgb *= 1. + 1.6 * uDay * k;                                     // (the picture is darkened for the daylight: a light in it has to be brighter)
        if (gl_FragColor.r < .003) discard;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = dress(new THREE.Mesh(g, m), 'autopilot-wheel', 6);
  mesh.visible = false;
  return { mesh, set(left, handing, t, day) { u.uDay.value = day; u.uLeft.value = left; u.uHand.value = handing; u.uT.value = t; } };
}
