// The rooftop's water, all in code: the tiled basins (grout, the striped step edges, sunlight's moving net, the blue of
// depth, the underwater lights) and the surface over them (small waves, the sky by the angle you look, the sun's
// glitter, the jacuzzi's jets). Two draw calls for both pools. Neither takes the page's lights or its Retro look, so
// both read the sun, the sky and the night level themselves (`light`), once a frame.
import * as THREE from 'three';
import { GLOW } from '../../lot57/mats';
import { BASINS, JACUZZI, POOL, POOL_WIDE, SHELF, WATER, within } from './plan';

/** one set of numbers for both materials */
function uniforms() {
  return { uTime: { value: 0 }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uNight: { value: 0 } };
}
const HEAD = /* glsl */ `
  uniform float uTime, uNight; uniform vec3 uSun, uSunDir, uSky, uHaze;
  varying vec3 vW; varying vec3 vL;`;

const FLOOR_FRAG = /* glsl */ `
  ${HEAD}
  uniform float uSurface; varying vec3 vC; varying vec3 vN; varying float vK;
  #include <fog_pars_fragment>
  // the net of light a ripple throws on the floor
  float net( vec2 p, float t ) {
    vec2 q = p; float c = 1.0;
    for ( int n = 0; n < STEPS; n++ ) {
      float s = t * ( 1.0 - 3.5 / float( n + 1 ) );
      q = p + vec2( cos( s - q.x ) + sin( s + q.y ), sin( s - q.y ) + cos( s + q.x ) );
      c += 1.0 / length( vec2( p.x / ( sin( q.x + s ) / 0.005 ), p.y / ( cos( q.y + s ) / 0.005 ) ) );
    }
    c /= float( STEPS ); c = 1.17 - pow( c, 1.4 );
    return pow( abs( c ), 8.0 );
  }
  void main() {
    // 20 cm tiles on whichever plane this face lies in; the grout fades before it can shimmer
    vec2 p = abs( vN.y ) > 0.5 ? vW.xz : abs( vN.x ) > 0.5 ? vW.zy : vW.xy;
    vec2 g = p / 0.2, w = fwidth( g ), e = abs( fract( g - 0.5 ) - 0.5 );
    float line = 1.0 - min( smoothstep( 0.02, 0.05 + w.x, e.x ), smoothstep( 0.02, 0.05 + w.y, e.y ) );
    vec3 c = vC * ( 1.0 - 0.22 * line * clamp( 1.0 - max( w.x, w.y ) * 1.6, 0.0, 1.0 ) );
    // step edges: blue and white in turn
    if ( vK > 0.5 ) c = mix( vec3( 0.03, 0.12, 0.42 ), vec3( 0.86, 0.92, 0.93 ), step( 0.5, fract( ( abs( vN.x ) > 0.5 ? vW.z : abs( vN.z ) > 0.5 ? vW.x : vW.z ) / 0.5 ) ) );
    float deep = max( 0.0, uSurface - vW.y );
    float up = 0.45 + 0.55 * max( 0.0, vN.y );
    vec3 lit = uSky * up + uSun * max( 0.0, dot( vN, uSunDir ) );
    // two layers drifting across each other, brightest in a metre of water; none on the dry lip
    float k = deep > 0.02 ? net( mod( vW.xz * 2.1, 6.2831 ) - 250.0, uTime * 0.55 + 20.0 ) : 0.0;
    lit += uSun * k * 0.9 * smoothstep( 0.0, 0.25, uSunDir.y ) * smoothstep( 0.02, 0.4, deep ) * max( 0.0, vN.y + 0.35 );
    c *= lit;
    // the lights in the walls after dark: they and the net they throw are the deck's key light
    c += vC * vL * uNight * ( 0.85 + 0.9 * k );
    // water takes the red first and gives back turquoise
    vec3 body = vec3( 0.01, 0.34, 0.42 ) * ( uSky + uSun * max( 0.0, uSunDir.y ) ) + vec3( 0.0, 0.26, 0.36 ) * uNight;
    float eye = deep / max( 0.35, abs( normalize( cameraPosition - vW ).y ) );
    c = mix( body, c * exp( -vec3( 0.75, 0.13, 0.08 ) * deep ), exp( -0.30 * min( eye, 5.0 ) ) );
    gl_FragColor = vec4( c, 1.0 );
    #include <fog_fragment>
  }`;
const TOP_FRAG = /* glsl */ `
  ${HEAD}
  varying float vJ;
  #include <fog_pars_fragment>
  float h21( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
  float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
  void main() {
    vec2 p = vW.xz; float t = uTime, far = clamp( 1.0 - length( cameraPosition - vW ) / 45.0, 0.12, 1.0 );
    // small waves from four directions, quicker and choppier over the jets
    vec2 s = vec2( 0.0 );
    s += vec2( 0.8, 0.6 ) * cos( dot( p, vec2( 0.8, 0.6 ) ) * 3.1 + t * 1.5 ) * 0.045;
    s += vec2( -0.5, 0.87 ) * cos( dot( p, vec2( -0.5, 0.87 ) ) * 5.3 + t * 2.1 ) * 0.035;
    s += vec2( 0.96, -0.28 ) * cos( dot( p, vec2( 0.96, -0.28 ) ) * 8.7 - t * 2.9 ) * 0.03;
    s += ( vec2( noise( p * 5.0 + t ), noise( p * 5.0 - t + 7.0 ) ) - 0.5 ) * 0.10;
    s += ( vec2( noise( p * 11.0 + t * 3.0 ), noise( p * 11.0 - t * 3.0 ) ) - 0.5 ) * 0.7 * vJ;
    vec3 n = normalize( vec3( -s.x * far, 1.0, -s.y * far ) ), v = normalize( cameraPosition - vW );
    float f = 0.02 + 0.98 * pow( 1.0 - max( 0.0, dot( n, v ) ), 5.0 );
    vec3 r = reflect( -v, n );
    vec3 sky = mix( uHaze, uSky, clamp( r.y * 1.4, 0.0, 1.0 ) );
    float glit = pow( max( 0.0, dot( r, uSunDir ) ), 650.0 ) * 26.0 + pow( max( 0.0, dot( r, uSunDir ) ), 60.0 ) * 0.35;
    float foam = vJ * smoothstep( 0.52, 0.8, noise( p * 7.0 + vec2( t * 1.3, -t ) ) * 0.6 + noise( p * 17.0 - t * 2.0 ) * 0.5 );
    vec3 c = sky * f + uSun * glit + foam * ( uSky + uSun * 0.7 + vL * uNight * 0.9 ) * 0.8;
    gl_FragColor = vec4( c, clamp( f + foam * 0.8 + 0.03, 0.0, 1.0 ) );
    #ifdef USE_FOG
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * gl_FragColor.a, 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ) );
    #endif
  }`;

export interface Water { group: THREE.Group; light(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight | null, haze: THREE.Color): void; tick(t: number): void; dispose(): void; night: { value: number } }

/** where the underwater lights are: along the lap pool's east wall, the shelf's step, and two in the jacuzzi */
const LIGHTS: [number, number, number, number][] = [[-14, -0.65, -103.5, 1], [-14, -0.65, -109, 1], [-14, -0.65, -114.5, 1], [-12.5, -0.65, -121, 1], [-12.5, -0.65, -124.5, 1], [-16, -0.2, -130.9, 0.5], [0.5, -0.7, -119, 0.8], [0.5, -0.7, -117, 0.8]];
export const glowAt = (x: number, y: number, z: number) => { let s = 0.24; for (const [a, b, c, i] of LIGHTS) if ((a > -5) === (x > -5)) s += i / (1 + 0.8 * ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2)); return s; };

class Tiles {
  pos: number[] = []; nor: number[] = []; col: number[] = []; lit: number[] = []; kind: number[] = [];
  /** a rectangle of tiles from a corner along u and v, split so the lights in the walls read on it */
  face(o: number[], u: number[], v: number[], n: number[], hex: number, kind = 0, step = 1.25) {
    const c = new THREE.Color(hex), lu = Math.hypot(u[0], u[1], u[2]), lv = Math.hypot(v[0], v[1], v[2]), nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step));
    const flip = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0;
    const at = (i: number, j: number) => [0, 1, 2].map((k) => o[k] + u[k] * i / nu + v[k] * j / nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const p = q[k], g = glowAt(p[0], p[1], p[2]);
        this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r, c.g, c.b); this.lit.push(0.06 * g, 0.62 * g, 0.78 * g); this.kind.push(kind);
      }
    }
  }
  floor(x0: number, z0: number, x1: number, z1: number, y: number, hex: number, kind = 0) { this.face([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], hex, kind); }
  /** a wall along x (or z) = `a`, looking along +1 or -1 */
  wallX(a: number, z0: number, z1: number, y0: number, y1: number, look: number, hex: number, kind = 0) { this.face([a, y0, z0], [0, 0, z1 - z0], [0, y1 - y0, 0], [look, 0, 0], hex, kind); }
  wallZ(a: number, x0: number, x1: number, y0: number, y1: number, look: number, hex: number, kind = 0) { this.face([x0, y0, a], [x1 - x0, 0, 0], [0, y1 - y0, 0], [0, 0, look], hex, kind); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aLit', new THREE.Float32BufferAttribute(this.lit, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kind, 1));
    g.computeBoundingSphere(); return g;
  }
}
const PALE = 0x9fd8e2, WALL = 0x8accda, LANE = 0x12347a;

function basins(): Tiles {
  const t = new Tiles(), P = POOL, W = POOL_WIDE, S = SHELF, J = JACUZZI, D = -P.depth, edge = P.x0 + P.steps * P.tread;
  /** a flight of `n` steps down eastward from x0, over z0..z1: a pale tread, a striped edge along it and its face */
  const flight = (x0: number, z0: number, z1: number, n: number, tread: number, depth: number) => {
    for (let i = 0; i < n; i++) {
      const y = -depth * (i + 1) / n, a = x0 + tread * i;
      if (i < n - 1) { t.floor(a, z0, a + tread - 0.09, z1, y, PALE); t.floor(a + tread - 0.09, z0, a + tread, z1, y + 0.002, PALE, 1); }
      t.wallX(a, z0, z1, y, y + depth / n, 1, WALL, 1);
    }
  };
  // the lap pool: the west steps, the step down off the shelf, the floor with its lane lines and ticks, the walls
  const n0 = P.z0 + 1.4;
  flight(P.x0, n0, P.z1, P.steps, P.tread, P.depth);
  flight(P.x0, P.z0, n0, 1, P.tread, S.depth);
  for (let i = 0; i < 3; i++) {
    const y0 = -S.depth - (P.depth - S.depth) * i / 3, y1 = -S.depth - (P.depth - S.depth) * (i + 1) / 3, z = P.z0 + 0.47 * i;
    t.wallZ(z, P.x0, W.x1, y1, y0, 1, WALL, 1); if (i < 2) t.floor(P.x0, z, W.x1, z + 0.47, y1, PALE);
  }
  t.wallX(edge - P.tread, P.z0 + 0.94, n0, D, 0, 1, WALL);
  t.floor(edge - P.tread, P.z0 + 0.94, W.x1, W.z1, D, PALE); t.floor(edge - P.tread, W.z1, P.x1, P.z1, D, PALE);
  for (const x of [-17.2, -15.5]) t.floor(x - 0.12, P.z0 + 2.4, x + 0.12, P.z1 - 1.2, D + 0.004, LANE);
  for (let z = P.z0 + 4; z < P.z1 - 1; z += 2.5) for (const x of [-16.35, -14.7]) t.floor(x - 0.45, z - 0.07, x + 0.45, z + 0.07, D + 0.004, LANE);
  t.wallX(P.x1, W.z1, P.z1, D, 0, -1, WALL); t.wallZ(P.z1, P.x0, P.x1, D, 0, -1, WALL); t.wallX(W.x1, W.z0, W.z1, D, 0, -1, WALL); t.wallZ(W.z1, W.x0, W.x1, D, 0, -1, WALL);
  // the sun shelf: a white edge where it meets the pool
  t.floor(S.x0, S.z0, S.x1, S.z1 - 0.12, -S.depth, 0xbfe6ea); t.floor(S.x0, S.z1 - 0.12, S.x1, S.z1, -S.depth + 0.002, PALE, 1);
  t.wallX(S.x0, S.z0, S.z1, -S.depth, 0, 1, WALL); t.wallX(S.x1, S.z0, S.z1, -S.depth, 0, -1, WALL); t.wallZ(S.z0, S.x0, S.x1, -S.depth, 0, 1, WALL);
  // the jacuzzi: three striped steps, the floor, the bench round it
  const jx = J.x0 + (J.steps - 1) * J.tread, b = J.bench, by = -J.benchDepth, jd = -J.depth;
  flight(J.x0, J.z0, J.z1, J.steps, J.tread, J.depth);
  t.floor(jx, J.z0 + b, J.x1 - b, J.z1 - b, jd, PALE);
  t.floor(jx + 0.35, J.z0, J.x1, J.z0 + b, by, 0xbfe6ea); t.floor(jx + 0.35, J.z1 - b, J.x1, J.z1, by, 0xbfe6ea); t.floor(J.x1 - b, J.z0 + b, J.x1, J.z1 - b, by, 0xbfe6ea);
  t.wallZ(J.z0 + b, jx + 0.35, J.x1 - b, jd, by, 1, WALL, 1); t.wallZ(J.z1 - b, jx + 0.35, J.x1 - b, jd, by, -1, WALL, 1); t.wallX(J.x1 - b, J.z0 + b, J.z1 - b, jd, by, -1, WALL, 1);
  for (const z of [J.z0, J.z1 - b]) { t.floor(jx, z, jx + 0.35, z + b, jd, PALE); t.wallX(jx + 0.35, z, z + b, jd, by, -1, WALL); }
  t.wallZ(J.z0, J.x0, J.x1, jd, 0, 1, WALL); t.wallZ(J.z1, J.x0, J.x1, jd, 0, -1, WALL); t.wallX(J.x1, J.z0, J.z1, jd, 0, -1, WALL);
  return t;
}
const VERT = (own: string, set: string) => /* glsl */ `
  attribute vec3 aLit; ${own} varying vec3 vW; varying vec3 vL;
  #include <fog_pars_vertex>
  void main() {
    vL = aLit; ${set}
    vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz;
    vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

export function makeWater(low: boolean, y: number): Water {
  const u = uniforms(), group = new THREE.Group(); group.name = 'roof-water';
  const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const floor = new THREE.ShaderMaterial({ name: 'roof-basin', fog: true, defines: { STEPS: low ? 2 : 4 }, uniforms: { ...fogU(), ...u, uSurface: { value: y + WATER } },
    vertexShader: VERT('attribute vec3 aCol; attribute float aKind; varying vec3 vC; varying vec3 vN; varying float vK;', 'vC = aCol; vN = normal; vK = aKind;'), fragmentShader: FLOOR_FRAG });
  const top = new THREE.ShaderMaterial({ name: 'roof-surface', fog: true, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...fogU(), ...u },
    vertexShader: VERT('attribute float aJet; varying float vJ;', 'vJ = aJet;'), fragmentShader: TOP_FRAG });
  const fm = new THREE.Mesh(basins().build(), floor); fm.name = 'roof-basins'; group.add(fm);
  // the surface: a coarse sheet over every basin (the waves are in its shading, not its shape)
  const pos: number[] = [], lit: number[] = [], jet: number[] = [];
  for (const b of BASINS) {
    const j = b === (JACUZZI as unknown), s = j ? 0.7 : 2.5, nx = Math.ceil((b.x1 - b.x0) / s), nz = Math.ceil((b.z1 - b.z0) / s);
    const at = (i: number, k: number): [number, number] => [b.x0 + (b.x1 - b.x0) * i / nx, b.z0 + (b.z1 - b.z0) * k / nz];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const [a, c] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const [x, z] = at(i + a, k + c), g = glowAt(x, WATER, z);
      pos.push(x, WATER, z); lit.push(0.06 * g, 0.62 * g, 0.78 * g); jet.push(j ? (within(JACUZZI, x, z, -0.3) ? 1 : 0.35) : 0);
    }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('aLit', new THREE.Float32BufferAttribute(lit, 3)); tg.setAttribute('aJet', new THREE.Float32BufferAttribute(jet, 1)); tg.computeBoundingSphere();
  const tm = new THREE.Mesh(tg, top); tm.name = 'roof-surface'; tm.renderOrder = 3; group.add(tm);
  const spill = spillMesh(); group.add(spill);
  const sm = spill.material as THREE.MeshBasicMaterial;
  return {
    group, night: u.uNight,
    light(sun, hemi, haze) {
      const n = Math.min(1, GLOW.b.value.r * 2), k = sun.intensity / Math.PI;
      u.uNight.value = n; sm.opacity = 0.55 * n; spill.visible = n > 0.02;
      u.uSun.value.copy(sun.color).multiplyScalar(k); u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
      if (hemi) u.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI + 0.32 * (1 - n) + 0.02);
      u.uHaze.value.copy(haze);
    },
    tick(t) { u.uTime.value = t % 3600; },
    dispose() { fm.geometry.dispose(); tg.dispose(); spill.geometry.dispose(); floor.dispose(); top.dispose(); sm.dispose(); },
  };
}

/** the pools' light on the paving round them after dark: a soft turquoise skirt, 2.6 m wide */
function spillMesh() {
  const pos: number[] = [], col: number[] = [], w = 2.6, c = new THREE.Color(0x1fc9d8);
  const ring = [[POOL.x0, SHELF.z0], [SHELF.x1, SHELF.z0], [POOL_WIDE.x1, POOL_WIDE.z1], [POOL.x1, POOL_WIDE.z1], [POOL.x1, POOL.z1], [POOL.x0, POOL.z1]];
  const J = JACUZZI, ring2 = [[J.x0, J.z0], [J.x1, J.z0], [J.x1, J.z1], [J.x0, J.z1]];
  const v = (x: number, z: number, k: number) => { pos.push(x, 0.035, z); col.push(c.r * k, c.g * k, c.b * k); };
  for (const r of [ring, ring2]) r.forEach(([x0, z0], i) => {
    const [x1, z1] = r[(i + 1) % r.length], l = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / l * w, nz = -(x1 - x0) / l * w;
    if (r === ring && i === 2) return;                                   // (the L's inside corner is covered by its neighbours)
    v(x0, z0, 1); v(x1, z1, 1); v(x1 + nx, z1 + nz, 0); v(x0, z0, 1); v(x1 + nx, z1 + nz, 0); v(x0 + nx, z0 + nz, 0);
    const [x2, z2] = r[(i + 2) % r.length], m = Math.hypot(x2 - x1, z2 - z1), qx = (z2 - z1) / m * w, qz = -(x2 - x1) / m * w;
    if ((x1 - x0) * (z2 - z1) - (z1 - z0) * (x2 - x1) > 0) { v(x1, z1, 1); v(x1 + qx, z1 + qz, 0); v(x1 + nx, z1 + nz, 0); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
  m.name = 'roof-spill'; m.renderOrder = 4; return m;
}
