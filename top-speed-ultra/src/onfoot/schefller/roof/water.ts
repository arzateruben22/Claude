// The rooftop's water, all in code: the tiled basins (grout, the striped step edges, sunlight's moving net, the blue of
// depth, the underwater lights) and the surface over them (small waves, the sky by the angle you look, the sun's
// glitter, the jacuzzi's jets). Two draw calls for both pools. Neither takes the page's lights or its Retro look, so
// both read the sun, the sky and the night level themselves (`light`), once a frame.
import * as THREE from 'three';
import { GLOW } from '../../lot57/mats';
import { AMBER } from './stone';
import { BASINS, JACUZZI, POOL, POOL_WIDE, SHELF, WATER } from './plan';

/** one set of numbers for both materials */
function uniforms() {
  return { uTime: { value: 0 }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uNight: { value: 0 }, uCool: { value: 0 } };
}
const HEAD = /* glsl */ `
  uniform float uTime, uNight, uCool; uniform vec3 uSun, uSunDir, uSky, uHaze;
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
    // step edges: a long line of small navy mosaic beside a white one (vC says which); 2 the lamps' own faces
    if ( vK > 0.5 ) { vec2 m = p / 0.05, mw = fwidth( m ), me = abs( fract( m ) - 0.5 ); c = vC * ( 1.0 - 0.35 * smoothstep( 0.36, 0.44, max( me.x, me.y ) ) * clamp( 1.0 - max( mw.x, mw.y ) * 2.0, 0.0, 1.0 ) ); }
    float deep = max( 0.0, uSurface - vW.y );
    float up = 0.45 + 0.55 * max( 0.0, vN.y );
    vec3 lit = uSky * up + uSun * max( 0.0, dot( vN, uSunDir ) );
    // two layers drifting across each other, brightest in a metre of water; none on the dry lip
    float k = deep > 0.02 ? net( mod( vW.xz * 2.1, 6.2831 ) - 250.0, uTime * 0.55 + 20.0 ) : 0.0;
    lit += uSun * k * 0.9 * smoothstep( 0.0, 0.25, uSunDir.y ) * smoothstep( 0.02, 0.4, deep ) * max( 0.0, vN.y + 0.35 );
    // under a low amber sun the water keeps its own turquoise: what lights it is taken to a cool grey of the same strength
    lit = mix( lit, dot( lit, vec3( 0.3, 0.55, 0.15 ) ) * vec3( 0.62, 1.0, 1.16 ), 0.8 * uCool );
    c *= lit;
    // the lights in the walls after dark: they and the net they throw are the deck's key light
    c += vC * vL * uNight * ( 1.15 + 0.9 * k );
    // water takes the red first and gives back turquoise
    vec3 body = vec3( 0.01, 0.34, 0.42 ) * mix( uSky + uSun * max( 0.0, uSunDir.y ), vec3( dot( uSky, vec3( 0.3, 0.55, 0.15 ) ) ) * vec3( 0.7, 1.0, 1.35 ), uCool ) + vec3( 0.0, 0.26, 0.36 ) * uNight;
    float eye = deep / max( 0.35, abs( normalize( cameraPosition - vW ).y ) );
    c = mix( body, c * exp( -vec3( 0.75, 0.13, 0.08 ) * deep ), exp( -0.30 * min( eye, 5.0 ) ) );
    // at sunset the lamps are what lights it: the pool's own cyan, deeper between them and white-hot in front of each, with
    // the ripples' net in their light; blue and thin on red, against the amber the page's grade lays over everything then
    float tone = dot( c, vec3( 0.25, 0.55, 0.2 ) ), hot = vL.y * vL.y;
    c = mix( c, vec3( 0.0, 0.52, 1.65 ) * tone * ( 0.68 + 0.5 * k ) + ( vec3( 0.0, 0.05, 0.16 ) + vec3( 0.04, 0.52, 1.6 ) * min( hot, 1.2 ) ) * uNight * 0.7, 0.93 * uCool );
    if ( vK > 1.5 ) c = vec3( 0.75, 0.95, 1.0 ) * ( 0.5 * uSky + 0.2 + 5.0 * uNight );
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
    s += ( vec2( noise( p * 11.0 + t * 3.0 ), noise( p * 11.0 - t * 3.0 ) ) - 0.5 ) * 0.4 * vJ;
    vec3 n = normalize( vec3( -s.x * far, 1.0, -s.y * far ) ), v = normalize( cameraPosition - vW );
    float f = 0.02 + 0.98 * pow( 1.0 - max( 0.0, dot( n, v ) ), 5.0 );
    vec3 r = reflect( -v, n );
    vec3 sky = mix( uHaze, uSky, clamp( r.y * 1.4, 0.0, 1.0 ) ) * mix( vec3( 1.0 ), vec3( 0.34, 0.44, 0.8 ), uCool );   // (a milky film over the lit water otherwise)
    float glit = pow( max( 0.0, dot( r, uSunDir ) ), 650.0 ) * 11.0 + pow( max( 0.0, dot( r, uSunDir ) ), 60.0 ) * 0.35;
    // broken into sparkles: whole, the sun's own patch was one burnt-out blot
    glit *= 0.12 + 1.1 * smoothstep( 0.5, 0.86, noise( p * 17.0 + vec2( t * 1.7, -t * 1.1 ) ) * 0.6 + noise( p * 41.0 - t * 2.3 ) * 0.4 );
    float foam = vJ * smoothstep( 0.62, 1.0, noise( p * 9.0 + vec2( t * 1.3, -t ) ) * 0.45 + noise( p * 27.0 - t * 2.0 ) * 0.4 + 0.3 * vJ );
    vec3 c = sky * f + uSun * glit + foam * ( uSky + uSun * 0.7 + vL * uNight * 0.9 ) * 0.8;
    gl_FragColor = vec4( c, clamp( f + foam * 0.8 + 0.03, 0.0, 1.0 ) );
    // (the surface is premultiplied, so the haze is weighed by its own cover)
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float haze = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
      #else
        float haze = smoothstep( fogNear, fogFar, vFogDepth );
      #endif
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * gl_FragColor.a, haze );
    #endif
  }`;

export interface Water { group: THREE.Group; light(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight | null, haze: THREE.Color): void; tick(t: number): void; dispose(): void; night: { value: number } }

/** the jacuzzi's jets: a white cap on the floor, a patch of froth over it */
const JETS = [[-1.25, -119.4], [-1.25, -118], [-1.25, -116.6]];
/** where the underwater lights are: along the lap pool's east wall, the shelf's step, and two in the jacuzzi */
const LIGHTS: [number, number, number, number][] = [[-14, -0.65, -103.5, 1], [-14, -0.65, -109, 1], [-14, -0.65, -114.5, 1], [-12.5, -0.65, -121, 1], [-12.5, -0.65, -124.5, 1], [-16.2, -0.18, -131, 0.5], [0.5, -0.3, -119.3, 0.8], [0.5, -0.3, -116.7, 0.8]];
export const glowAt = (x: number, y: number, z: number) => { let s = 0.17; for (const [a, b, c, i] of LIGHTS) if ((a > -5) === (x > -5)) s += 1.5 * i / (1 + 0.8 * ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2)); return s; };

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
const PALE = 0xa9e0e8, WALL = 0x8fd2de, LANE = 0x12347a, NAVY = 0x0f2f86, EDGE = 0xeaf6f7, SHALLOW = 0xbfe6ea;

/**
 * A basin's floor from a table of rectangles, each at its own depth: a floor a cell, a riser wherever two neighbours
 * differ, and along every step's edge a navy line and a white one, as in the owner's pictures. `depth` gets the
 * middle of a cell; null is no water there.
 */
function terraces(t: Tiles, xs: number[], zs: number[], depth: (x: number, z: number) => number | null) {
  const at = (i: number, j: number) => (i < 0 || j < 0 || i > xs.length - 2 || j > zs.length - 2 ? null : depth((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const d = at(i, j); if (d === null) continue;
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1];
    t.floor(x0, z0, x1, z1, -d, d < 0.6 ? SHALLOW : PALE);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const e = at(i + dx, j + dz), up = e === null ? 0 : e;
      // the wall this cell sees: up to a higher neighbour, or to the paving at the edge
      if (up < d) { if (dx) t.wallX(dx > 0 ? x1 : x0, z0, z1, -d, -up, -dx, WALL); else t.wallZ(dz > 0 ? z1 : z0, x0, x1, -d, -up, -dz, WALL); }
      // its own edge over a deeper one
      if (e !== null && e > d) for (const [a, b, hex] of [[0.015, 0.075, NAVY], [0.105, 0.15, EDGE]]) {
        const y = -d + 0.004;
        if (dx) t.floor(dx > 0 ? x1 - b : x0 + a, z0, dx > 0 ? x1 - a : x0 + b, z1, y, hex, 1); else t.floor(x0, dz > 0 ? z1 - b : z0 + a, x1, dz > 0 ? z1 - a : z0 + b, y, hex, 1);
      }
    }
  }
}
function basins(): Tiles {
  const t = new Tiles(), P = POOL, W = POOL_WIDE, S = SHELF, J = JACUZZI, D = P.depth;
  const treads = (from: number, n: number, w: number) => Array.from({ length: n }, (_, i) => from + w * i);
  // the lap pool and its shelf: steps down from the west side and from the shelf, meeting at an inside corner
  const down = [0.47, 0.94].map((d) => P.z0 + d);
  terraces(t, [...treads(P.x0, P.steps, P.tread), P.x1, W.x1], [S.z0, P.z0, ...down, W.z1, P.z1], (x, z) => {
    if (z < P.z0) return S.depth;
    if (x > P.x1 && z > W.z1) return null;
    const west = D * Math.min(P.steps, Math.floor((x - P.x0) / P.tread) + 1) / P.steps, north = S.depth + (D - S.depth) * (z < down[0] ? 1 : z < down[1] ? 2 : 3) / 3;
    return Math.min(west, north);
  });
  // the lane's dashes, as in the pictures: one row of small dark squares down the middle, and a line of tile at the top of the walls
  for (let z = P.z0 + 2.2; z < P.z1 - 0.8; z += 0.95) t.floor(-16.24, z, -15.96, z + 0.34, -D + 0.006, LANE, 1);
  const band = (x0: number, z0: number, x1: number, z1: number, look: number) => { if (x0 === x1) t.wallX(x0 + look * 0.004, z0, z1, -0.2, -0.13, look, NAVY, 1); else t.wallZ(z0 + look * 0.004, x0, x1, -0.2, -0.13, look, NAVY, 1); };
  band(P.x1, W.z1, P.x1, P.z1, -1); band(P.x0, P.z1, P.x1, P.z1, -1); band(W.x1, S.z0, W.x1, W.z1, -1); band(P.x1, W.z1, W.x1, W.z1, -1); band(P.x0, S.z0, P.x0, P.z1, 1); band(S.x0, S.z0, S.x1, S.z0, 1);
  // the jacuzzi: three steps, the floor, a bench round the other sides
  const jx = J.x0 + J.steps * J.tread, b = J.bench;
  terraces(t, [...treads(J.x0, J.steps, J.tread), jx + 0.05, J.x1 - b, J.x1], [J.z0, J.z0 + b, J.z1 - b, J.z1], (x, z) => {
    const step = J.depth * Math.min(J.steps, Math.floor((x - J.x0) / J.tread) + 1) / J.steps;
    return x > J.x1 - b || (x > jx && (z < J.z0 + b || z > J.z1 - b)) ? J.benchDepth : step;
  });
  band(J.x1, J.z0, J.x1, J.z1, -1); band(J.x0, J.z0, J.x1, J.z0, 1); band(J.x0, J.z1, J.x1, J.z1, -1);
  // the jets' white caps on its floor, and the lamps' faces in the walls
  const disc = (c: number[], u: number[], v: number[], n: number[], q: number, hex: number, kind: number) => { for (let i = 0; i < 4; i++) { const w = q * Math.cos((i + 0.5) * Math.PI / 8), h = q * Math.sin((i + 0.5) * Math.PI / 8); t.face(c.map((k, m) => k - u[m] * w - v[m] * h + n[m] * i * 8e-4), u.map((k) => k * 2 * w), v.map((k) => k * 2 * h), n, hex, kind); } };
  for (const [x, z] of JETS) disc([x, -J.depth + 0.02, z], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.13, 0xffffff, 0);
  for (const [x, y, z] of LIGHTS) if (z === SHELF.z0) disc([x, y, z + 0.006], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.07, 0xffffff, 2); else disc([x - 0.006, y, z], [0, 0, 1], [0, 1, 0], [-1, 0, 0], 0.11, 0xffffff, 2);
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
    const j = b === (JACUZZI as unknown), s = j ? 0.35 : 2.5, nx = Math.ceil((b.x1 - b.x0) / s), nz = Math.ceil((b.z1 - b.z0) / s);
    const at = (i: number, k: number): [number, number] => [b.x0 + (b.x1 - b.x0) * i / nx, b.z0 + (b.z1 - b.z0) * k / nz];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const [a, c] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const [x, z] = at(i + a, k + c), g = glowAt(x, WATER, z);
      pos.push(x, WATER, z); lit.push(0.06 * g, 0.62 * g, 0.78 * g); jet.push(j ? 0.12 + 0.88 * Math.min(1, JETS.reduce((s, [a, c]) => s + Math.exp(-((x - a) ** 2 + (z - c) ** 2) / 0.35), 0)) : 0);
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
      u.uSun.value.copy(sun.color).multiplyScalar(k); u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
      // the lights under the water come on with the sun low, before the street's: the sunset pictures' glow
      const s = Math.min(1, Math.max(0, (0.34 - u.uSunDir.value.y) / 0.2)), lit = Math.max(n, 0.95 * s * s * (3 - 2 * s));
      u.uNight.value = lit * (1 + 0.7 * (1 - n));                            // (stronger while the sky is still bright, or the amber light greys the water)
      u.uCool.value = AMBER.value = s * (1 - n); sm.opacity = lit * (0.11 + 0.1 * u.uCool.value); spill.visible = lit > 0.02;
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
