// The OC Halo's own cockpit: a quiet white room with one line of light (owner, 2026-12-21: "whether ultra super
// simplistic"; owner-refs/briefs/prize-cars-2026-12-21.md, Build 2). Matte white and pale grey, one strip of bare metal.
//
//   buildHaloCockpit(o): Cockpit    the same shape cockpit.ts returns, so the game asks nothing new of it
//
// It stands in the donor car's shell (its glass, pillars and roof, and its driver's frame: the car underneath is the donor);
// every part inside is its own. It is fitted only where the OC Halo is: cockpits.ts lists it behind the private gate.
// WHAT IT SHOWS, all of it the car's own:
//   the digits     the speed, on one pane of clear glass over the dash. Dark ink by day, white light after dusk.
//   the words      under them, empty until it matters: reverse, TC or ABS off, the next turn in its last half mile
//   the line       from door to door, the only instrument. It fills from the driver's door with the speed (full: FULL mph),
//                  sags and dims as the car slows, runs out amber to the side you signal, in time with the lamps, and turns
//                  red as the police close in (`near`, metres to the nearest patrol car; without it, the heat). Its front
//                  brightens at the redline. After dusk it is the cabin's only lamp, so the whole room takes its colour
//   start-up       the line runs out from the driver to both doors (wake; reduced motion: none, and no sag, run or pulse)
// THE YOKE: two grips and one wing. The grips lie on the shared wheel's circle, round and thin (spec.ts THIN_RIM), where
// the hands close on them; each ends upward in a metal rest for the thumb. Nothing over the top, nothing underneath.
// NO GLARE: the dash's top is a dull grey, and unlike the other cars' it throws no ghost into the windscreen.
// COST: the white, the grey, the fittings (one small palette) and the line are one mesh each; only the line's colours, and
// the digits' cells, are ever written again, and only when they change.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, V3, v3, gridGeo, sweepGeo, tubeGeo, latheGeo, extrude, roundRect, mat, clamp, sstep, lerp, between, patch, withAO } from './car-kit';
import * as M from './car-mats';
import { bodyFor } from './car-body';
import { shapeFor } from './car-shape';
import { EYE, WHEEL_AT, WHEEL_TILT, RIM_R, THIN_RIM } from './spec';
import { dashReadout, type DashReadout } from './car-dash';
import { CarMirror } from './car-mirror';
import { cabinFill, CABIN_FILL_NIGHT, CABIN_DAY_LEVEL } from './cabin-light';
import { loftX, loftZ, range, splitGrid, type Cockpit, type CockpitOptions } from './cockpit';

/** the speed at which the line reaches the passenger's door (mph): over the fastest earnable car's top speed */
export const FULL = 300;
/** what this cockpit reads beside the shared readout: metres to the nearest patrol car (Game's pursuit.near; -1 none) */
export type HaloReadout = Partial<DashReadout> & { near?: number };

// ------------------------------------------------------------------------------------------------ materials
// the fittings' small palette: sRGB, roughness, metal
const CELLS = {
  metal: [0xc4c7cb, 0.27, 1], satin: [0x9a9ea4, 0.42, 0.55], glassBlack: [0x050607, 0.6, 0], dark: [0x0c0d0f, 0.8, 0],
  thread: [0x9b9d9f, 0.85, 0], threadPale: [0xb9b8b3, 0.85, 0], stone: [0x85888c, 0.62, 0], rubber: [0x2b2d30, 0.85, 0], edge: [0xd6e2e6, 0.2, 0],
} as const;
type Cell = keyof typeof CELLS;
const N = 4;
function tone(k: Kit, cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4 | null) {
  const i = Object.keys(CELLS).indexOf(cell), n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) { uv[j * 2] = ((i % N) + 0.5) / N; uv[j * 2 + 1] = (Math.floor(i / N) + 0.5) / N; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); k.add('trim', g, m);
}
// the digits' sheet: ten figures of our own, drawn as one thin line each, and under them a strip for the words
export const SHEET = { w: 1024, h: 256, cell: 100, digits: 168, words: [0, 176, 1024, 256] } as const;
/** a figure in a box one wide and 1.7 high, at (x, y), s its width in pixels */
function figure(g: CanvasRenderingContext2D, n: number, x: number, y: number, s: number) {
  const X = (a: number) => x + a * s, Y = (b: number) => y + b * s, P = Math.PI, arc = (a: number, b: number, r: number, f: number, t: number) => g.arc(X(a), Y(b), r * s, f * P, t * P);
  g.beginPath();
  if (n === 0) { arc(0.5, 0.5, 0.5, 1, 2); arc(0.5, 1.2, 0.5, 0, 1); g.closePath(); }
  else if (n === 1) { g.moveTo(X(0.26), Y(0.24)); g.lineTo(X(0.6), Y(0)); g.lineTo(X(0.6), Y(1.7)); }
  else if (n === 2) { arc(0.5, 0.5, 0.5, 1.02, 2.2); g.lineTo(X(0.02), Y(1.7)); g.lineTo(X(1), Y(1.7)); }
  else if (n === 3) { arc(0.49, 0.42, 0.42, 1.12, 2.5); arc(0.49, 1.27, 0.43, -0.5, 0.86); }
  else if (n === 4) { g.moveTo(X(0.74), Y(1.7)); g.lineTo(X(0.74), Y(0)); g.lineTo(X(0), Y(1.22)); g.lineTo(X(1), Y(1.22)); }
  else if (n === 5) { g.moveTo(X(0.92), Y(0)); g.lineTo(X(0.2), Y(0)); g.lineTo(X(0.115), Y(0.881)); arc(0.5, 1.2, 0.5, -0.78, 0.82); }
  else if (n === 6) { g.moveTo(X(0.76), Y(0)); g.quadraticCurveTo(X(0.14), Y(0.62), X(0.02), Y(1.06)); arc(0.5, 1.2, 0.5, 1.09, 3.09); }
  else if (n === 7) { g.moveTo(X(0), Y(0)); g.lineTo(X(1), Y(0)); g.lineTo(X(0.36), Y(1.7)); }
  else if (n === 8) { arc(0.5, 0.4, 0.4, 0.5, 2.5); arc(0.5, 1.25, 0.45, -0.5, 1.5); }
  else { g.moveTo(X(0.24), Y(1.7)); g.quadraticCurveTo(X(0.86), Y(1.08), X(0.98), Y(0.64)); arc(0.5, 0.5, 0.5, 0.09, 2.09); }
  g.stroke();
}
function sheet() {
  const c = typeof document === 'undefined' ? null : document.createElement('canvas'), g = c?.getContext('2d') ?? null, W = SHEET.w, H = SHEET.h;
  if (c && g) {
    c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9;
    for (let n = 0; n < 10; n++) figure(g, n, n * SHEET.cell + 10, 15, 80);
  }
  const tex = c ? new THREE.CanvasTexture(c) : null; if (tex) tex.anisotropy = 8;
  let last = '';
  return { tex, draws: 0, get shown() { return last; }, words(w: string) {
    if (w === last) return false;
    last = w; this.draws++; if (!g || !tex) return true;
    const [x, y, r, b] = SHEET.words, h = b - y; g.fillStyle = '#000'; g.fillRect(x, y, r - x, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `400 ${Math.round(h * 0.74)}px 'Avenir Next', 'Helvetica Neue', 'Segoe UI', Arial, sans-serif`; g.fillText(w, (x + r) / 2, y + h * 0.54, (r - x) * 0.96); tex.needsUpdate = true; return true;
  } };
}
/** the line lights what is near it: the roll over it, the white under it, the doors' tops, the pane's foot, in the colour it
 *  has and only after dusk. The nearest point of it is straight ahead of a surface's own x, so one distance does for the
 *  whole length (car-mats.ts: no lamp, no pass, no draw). And the fittings' bare metal is brushed: fine streaks along it that
 *  go quiet before they are finer than a dot of the screen */
const LINE_LIGHT = { uHaloLine: { value: new THREE.Vector3() } };
function nearLine(m: THREE.Material, brushed = false) {
  return patch(m, 'halo-line' + (brushed ? '+brushed' : ''), (sh) => {
    Object.assign(sh.uniforms, LINE_LIGHT);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHaloP;\nvarying vec3 vHaloN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaloP = position; vHaloN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHaloP;\nvarying vec3 vHaloN;\nuniform vec3 uHaloLine;' + (brushed ? '\nfloat haloH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }' : ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if ( uHaloLine.r + uHaloLine.g + uHaloLine.b > 0.0 ) {
          vec3 hL = vec3( 0.0, ${BAND.y.toFixed(4)}, ${BAND.z.toFixed(4)} + 0.075 * pow( min( 1.0, abs( vHaloP.x ) / 0.77 ), 2.6 ) ) - vec3( 0.0, vHaloP.yz );
          float hD = length( hL ), hN = clamp( 0.45 + 0.55 * dot( normalize( vHaloN ), hL / max( hD, 1e-3 ) ), 0.0, 1.0 );
          totalEmissiveRadiance += diffuseColor.rgb * uHaloLine * ( hN * ( 0.30 * exp( - hD / 0.045 ) + 0.16 * exp( - hD / 0.16 ) ) );
        }`)
      // (and a street of violet signs through the glass tints the hides, it does not dye them: half its colour goes, its light stays)
      .replace('#include <opaque_fragment>', `if ( uHaloLine.r + uHaloLine.g + uHaloLine.b > 0.0 ) {
          vec3 hG = max( outgoingLight - totalEmissiveRadiance, 0.0 );
          outgoingLight += ( vec3( dot( hG, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 1.02, 1.0, 1.0 ) - hG ) * 0.56;
        }
        #include <opaque_fragment>`);
    if (brushed) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if ( metalnessFactor > 0.5 ) {
          float bF = length( fwidth( vHaloP.yz ) ) * 2600.0, bK = 1.0 - smoothstep( 0.35, 1.1, bF );
          float bS = haloH( floor( vec2( dot( vHaloP.yz, vec2( 2600.0, 2100.0 ) ), vHaloP.x * 18.0 ) ) ) - 0.5;
          roughnessFactor = clamp( roughnessFactor + 0.18 + 0.26 * bS * bK, 0.12, 1.0 ); diffuseColor.rgb *= 1.0 + 0.20 * bS * bK;
        }`);
  });
}
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const;
  // (clones: the shared hides of a colour may be another car's, and are lit differently there)
  const own = (from: THREE.Material, set?: (m: THREE.MeshStandardMaterial) => void) => { const src = from as THREE.MeshStandardMaterial, m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.side = THREE.DoubleSide; set?.(m); return m; };
  const c = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  Object.values(CELLS).forEach(([hex, rough, metal], i) => { c.set([hex >> 16, hex >> 8 & 255, hex & 255, 255], i * 4); r.set([255, Math.round(rough * 255), metal * 255, 255], i * 4); });
  const px = (d: Uint8Array, srgb: boolean) => { const t = new THREE.DataTexture(d, N, N); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }, rm = px(r, false);
  const s = sheet();
  const m: Record<string, THREE.Material> = {
    white: own(M.leather(q, 0xe2e1dc, { tile: 0.13, sheen: 0.15 }), (x) => { x.envMapIntensity = 0.34; x.normalScale.setScalar(0.95); (x as THREE.MeshPhysicalMaterial).specularIntensity = 0.55; x.userData.retroAlbedo = 0.86; nearLine(x); }),
    grey: own(M.alcantara(q, 0x74777b, 0.08), (x) => { x.envMapIntensity = 0.3; x.normalScale.setScalar(0.7); x.shadowSide = THREE.BackSide; nearLine(x); }),
    cream: own(M.leather(q, 0xc9bda6, { tile: 0.13, sheen: 0.2 }), (x) => { x.normalScale.setScalar(0.9); nearLine(x); }),
    head: own(M.alcantara(q, 0xb4b5b4, 0.09), (x) => { x.envMapIntensity = 0.32; x.normalScale.setScalar(0.65); nearLine(x); }),
    carpet: own(M.carpet(q), (x) => { x.color.setHex(0x8b8780); nearLine(x); }),
    trim: nearLine(withAO(Object.assign(new THREE.MeshStandardMaterial({ map: px(c, true), roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, envMapIntensity: 0.9, side: THREE.DoubleSide }), { name: 'halo-fittings' })), true),
    // (Retro puts away additive films that lie on nothing: these lie on the dash, as a road decal does on the road)
    line: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { name: 'halo-line' }),
    cluster: Object.assign(new THREE.MeshBasicMaterial({ color: 0x0c1013, alphaMap: s.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false }), { name: 'halo-digits' }),
    pane: M.glass('haloPane', 0.46, { env: 0.2, color: 0xb4babd, spec: 0.5 }),
    glass: M.glass('haloScreen', 0.04, { env: 0.3 }), sideGlass: M.glass('haloSide', 0.1, { env: 0.45 }), frit: M.gloss(0x040404), mirrorDim: M.chrome(0.03, 0x4a4d52),
  };
  return { m, s };
}
let cache: Map<boolean, ReturnType<typeof make>> | null = null;
const mats = (high: boolean) => { cache ??= new Map(); let m = cache.get(high); if (!m) cache.set(high, m = make(high)); return m; };

// ------------------------------------------------------------------------------------------------ shapes the checks share
/** the yoke, in the wheel's own plane: a grip's line at the angle `a` (radians from three o'clock, the right hand's; the left
 *  mirrors it), and its half-thickness. Between HOLD's two angles it is the thin rim the fists close on */
export const YOKE = { from: -0.74, to: 1.11, hold: [0.1, 0.985] as const, wing: -0.13 };
export function gripAt(a: number) { const up = sstep(YOKE.hold[1], YOKE.to, a), low = sstep(YOKE.hold[0], YOKE.from, a), r = RIM_R - 0.011 * up * up - 0.012 * low; return v3(Math.cos(a) * r, Math.sin(a) * r, 0.002 * up); }
export function gripR(a: number) {
  const end = (d: number, l: number) => Math.sqrt(Math.max(0, 1 - (1 - clamp(d / l, 0, 1)) ** 2)), body = THIN_RIM - 0.0012 * sstep(YOKE.hold[1], YOKE.hold[1] + 0.02, a) + 0.0008 * sstep(YOKE.hold[0], -0.3, a);
  return Math.max(0.0004, body * Math.min(end(a - YOKE.from, 0.07), end(YOKE.to - a, 0.055)));
}
/** the floor's height in the car's frame. Settled on its skids the whole car stands 0.148 m lower (atelier.ts HOVER), and a
 *  floor at the donor's 0.12 m went under the road: the asphalt filled the footwell. Here it stays 5 cm over it */
export const FLOOR = 0.2;
/** the pane: its middle, its lean, its size; the digits' height and step */
export const PANE = { at: [WHEEL_AT.x, 0.9265, -0.79] as const, lean: -0.2, w: 0.24, h: 0.094, digit: 0.064, step: 0.0485, up: 0.007, upWord: 0.0195, word: -0.0265, strip: 0.42 };
/** the band the line lives in: its middle's height and depth at the car's middle, its half-height, how it leans */
export const BAND = { y: 0.8645, z: -0.7665, half: 0.0115, lean: 0.38 };
const bow = (x: number, D: number) => 0.075 * Math.pow(Math.min(1, Math.abs(x) / D), 2.6);

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const WAKE = 1.25;

export function buildHaloCockpit(o: CockpitOptions = {}): Cockpit {
  const high = (o.quality ?? 'high') === 'high', id = o.car ?? 'vela-e', P = shapeFor(id), B = bodyFor(id), D = P.cabinW, live = (o.mirrors ?? 'env') === 'live';
  const { body, wsPoint, wsXZ, WS, sgPoint, SG, MIRROR, mirrorGlassPlacement } = B, DX = WHEEL_AT.x;
  const group = new THREE.Group(); group.name = 'cockpit';
  const kit = new Kit(), dk = new Kit(), wk = new Kit(), { m: mat0, s: words } = mats(high), use = { ...mat0 };
  const c = (cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4 | null, k = kit) => tone(k, cell, g, m);
  const seg = (hi: number, lo: number) => (high ? hi : lo), rbox = (w: number, h: number, d: number, r: number, s = 3) => new RoundedBoxGeometry(w, h, d, seg(s, 2), r);
  // light falls off: down into the footwell, under the dash's belly, into the seams and the corners by the doors
  kit.ao = dk.ao = (p, n) => {
    let a = 0.3 + 0.7 * sstep(0.2, 0.86, p.y);
    if (p.z < -0.6 && p.y < 0.812 && p.y > 0.6) a = Math.min(a, 0.42 + 0.5 * sstep(0.645, 0.795, p.y) + 0.12 * n.y);
    else if (p.z < -0.55 && p.y <= 0.645) a *= 0.62;
    if (p.z < -0.6 && Math.abs(p.x) > D - 0.12) a *= 1 - 0.3 * sstep(D - 0.12, D, Math.abs(p.x));
    if (n.y < -0.5 && p.y > 1.0) a = 0.6;
    return clamp(a, 0.12, 1);
  };
  wk.ao = (p, n) => clamp(0.8 + 0.2 * n.y + p.z * 3, 0.5, 1);
  // a row of stitches laid on a surface: each its own short thread, a hair askew
  const stitch = (at: (s: number) => { p: V3; n: V3 }, len: number, cell: Cell = 'thread', k = kit, step = seg(0.0078, 0.0115)) => {
    const n = Math.max(2, Math.floor(len / step)), pos: number[] = [], idx: number[] = [], w = 0.0008;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n, a = at(s), b = at(Math.min(1, s + 0.3 / n)), t = b.p.clone().sub(a.p).normalize(), u = a.n.clone().cross(t).normalize(), h = step * 0.32;
      for (const [f, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = a.p.clone().addScaledVector(t, f * h).addScaledVector(u, g * w + f * 0.0004).addScaledVector(a.n, 0.0007); pos.push(q.x, q.y, q.z); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); c(cell, g, null, k);
  };

  // ---------------------------------------------------------------- the shell: the windscreen, with a slim black edge
  const NS = seg(30, 18), NT = seg(18, 10), wsLen = wsPoint(0, 0).distanceTo(wsPoint(0, 1)), hwAt = (t: number) => WS.xb + (WS.xt - WS.xb) * t;
  kit.add('glass', gridGeo(range(0, 1, NT).map((t) => range(-1, 1, NS).map((s) => wsPoint(s, t, -0.006))), { flip: true }));
  for (const sd of [-1, 1]) kit.add('frit', gridGeo(range(0, 1, NT).map((t) => { const a = wsPoint(sd, t, -0.0068), b = wsPoint(sd * (1 - 0.026 / hwAt(t)), t, -0.0068); return sd < 0 ? [a, b] : [b, a]; }), { flip: true }));
  for (const [t0, t1] of [[0, 0.012 / wsLen], [1 - 0.034 / wsLen, 1]]) kit.add('frit', gridGeo([t0, t1].map((t) => range(-1, 1, seg(24, 16)).map((s) => wsPoint(s, t, -0.0068))), { flip: true }));

  // ---------------------------------------------------------------- the dash: a grey cowl, the dark band in its step
  // (over the driver's knuckles, under the road, so nothing hides it), the metal, a grey shelf with a rolled edge, one white swell
  const X1 = D - 0.001, xs = range(-X1, X1, seg(56, 30)), sb = Math.sin(BAND.lean), cb = Math.cos(BAND.lean);
  const glassBase = (x: number): [number, number] => { const s = clamp(x / WS.xb, -1, 1), zb = wsXZ(s, 0)[1] + 0.012; return [zb, body.top(zb, Math.min(Math.abs(x), WS.xb - 0.005)) - 0.016]; };
  /** a point of the band's plane at x, q metres up it from the middle, off it by e */
  const onBand = (x: number, q: number, e = 0) => v3(x, BAND.y + q * cb + e * sb, BAND.z - q * sb + e * cb + bow(x, D));
  const RT = 0.0235, topC: [number, number] = [-0.7175, 0.8255];   // the top's rolled front edge: its middle and radius
  const roll = (x: number, deg: number): [number, number] => { const a = deg * Math.PI / 180; return [topC[0] + Math.cos(a) * RT + bow(x, D), topC[1] + Math.sin(a) * RT]; };
  const cowl = (x: number): [number, number][] => { const [zb, yb] = glassBase(x), w = bow(x, D); return [[zb, yb], [zb + 0.06, Math.min(yb + 0.01, 0.86)], [-0.9 + w * 0.4, 0.868], [-0.825 + w * 0.8, 0.8765], [-0.795 + w, 0.8785], [-0.781 + w, 0.8785], [-0.7745 + w, 0.8775], [-0.7712 + w, 0.8745]]; };
  const shelf = (x: number): [number, number][] => { const w = bow(x, D); return [[-0.7615 + w, 0.8505], [-0.7575 + w, 0.8495], [-0.745 + w, 0.849], [-0.732 + w, 0.849], ...range(90, -52, seg(10, 7)).map((d) => roll(x, d))]; };
  const swell = ([[-0.6895, 0.7885], [-0.6835, 0.7875], [-0.672, 0.7835], [-0.659, 0.7745], [-0.65, 0.7615], [-0.6455, 0.7455], [-0.6445, 0.728], [-0.647, 0.709], [-0.6535, 0.689], [-0.663, 0.6715], [-0.672, 0.6595], [-0.6785, 0.6535], [-0.685, 0.6525]] as [number, number][]).map(([z, y]) => [z, 0.6525 + (y - 0.6525) * 1.13] as [number, number]);
  const belly: [number, number][] = [[-0.684, 0.6465], [-0.6765, 0.6445], [-0.6735, 0.6375], [-0.6765, 0.612], [-0.69, 0.568], [-0.72, 0.52], [-0.79, 0.468], [-0.96, 0.42]];
  const bent = (l: [number, number][]) => (x: number) => l.map(([z, y]) => [z + bow(x, D), y] as [number, number]);
  kit.add('grey', loftX(xs, cowl, true)); kit.add('grey', loftX(xs, shelf, true)); kit.add('white', loftX(xs, bent(swell), true)); kit.add('grey', loftX(xs, bent(belly), true));
  c('dark', loftX(xs, bent([[-0.685, 0.6535], [-0.6875, 0.65], [-0.684, 0.6455]]), true));                 // the seam between them
  c('dark', loftX(xs, bent([[-0.7025, 0.8085], [-0.7065, 0.8045], [-0.688, 0.8055]]), true));                 // and the one under the shelf
  c('glassBlack', gridGeo(xs.map((x) => [BAND.half + 0.002, 0, -BAND.half - 0.002].map((q) => onBand(x, q))), { flip: true }));
  // the strip of bare metal under the band: half round, from door to door
  c('metal', gridGeo(xs.map((x) => range(0, 1, 6).map((s) => { const a = lerp(1.25, -1.75, s); return onBand(x, -BAND.half - 0.0026, -0.0004).add(v3(0, Math.sin(a) * 0.003, Math.cos(a) * 0.0036)); })), { flip: true }));
  for (const sd of [-1, 1]) {
    const sh = new THREE.Shape([...cowl(sd * X1), ...shelf(sd * X1), ...bent(swell)(X1), ...bent(belly)(X1)].map(([z, y]) => new THREE.Vector2(z, y))), cap = new THREE.ShapeGeometry(sh, 1);
    cap.rotateY(-Math.PI / 2); cap.translate(sd * X1, 0, 0); kit.add('grey', cap, null, 0.12);
  }
  // stitched: twice along the top's rolled edge, once along the foot of the white
  const along = (f: (x: number) => { p: V3; n: V3 }) => (s: number) => f(lerp(-X1 + 0.012, X1 - 0.012, s));
  for (const d of high ? [84, 66] : [74]) stitch(along((x) => { const [z, y] = roll(x, d), a = d * Math.PI / 180; return { p: v3(x, y, z), n: v3(0, Math.sin(a), Math.cos(a)) }; }), 2 * X1, 'threadPale');
  stitch(along((x) => ({ p: v3(x, 0.674, -0.663 + bow(x, D)), n: v3(0, -0.5, 0.87) })), 2 * X1);
  // two seams over the white, a hand apart, each stitched on both sides and drawn in a little, so it reads as hide pulled over a form
  for (const [z, y, n] of [[-0.6499, 0.7757, 0.385], [-0.6510, 0.7020, -0.276]] as const) {
    const at = (x: number) => ({ p: v3(x, y, z + bow(x, D)), n: v3(0, n, Math.sqrt(1 - n * n)) }), up = v3(0, Math.sqrt(1 - n * n), -n);
    c('thread', tubeGeo(xs.map((x) => at(x).p.addScaledVector(at(x).n, -0.0004)), () => 0.0011, 4));
    for (const e of high ? [-0.0042, 0.0042] : [0.0042]) stitch(along((x) => { const a = at(x); a.p.addScaledVector(up, e).addScaledVector(a.n, 0.0006); return a; }), 2 * X1, 'thread', kit, high ? 0.0092 : 0.0115);
  }
  // the demist slot under the glass: one line
  c('dark', gridGeo(range(-0.6, 0.6, 24).map((x) => { const [zb, yb] = glassBase(x); return [v3(x, yb + 0.004, zb + 0.03), v3(x, yb + 0.005, zb + 0.04)]; }), { flip: true }));
  // the passenger's side: our split O C in metal, small, and nothing else
  const mark = (k: Kit, m: THREE.Matrix4, s: number, r: number, cell: Cell = 'metal') => { for (const sd of [-1, 1]) {
    const path = range(0, 1, seg(20, 12)).map((t) => { const p = (sd > 0 ? 0.17 : 0.01) * Math.PI + t * Math.PI * (sd > 0 ? 1.66 : 1.98); return v3((sd * 0.056 - 0.051 * Math.cos(p) * (sd > 0 ? -1 : 1) - 0.009 * Math.sin(p)) * s, 0.033 * Math.sin(p) * s, 0); });
    c(cell, tubeGeo(path, () => r, seg(7, 5)), m, k);
  } };
  mark(kit, mat(0.47, 0.737, -0.6447 + bow(0.47, D), 0.02, -0.12), 0.42, 0.0016);

  // ---------------------------------------------------------------- the pane of glass, in a metal foot on the dash
  const paneM = mat(PANE.at[0], PANE.at[1], PANE.at[2], PANE.lean);
  kit.add('pane', new THREE.ExtrudeGeometry(roundRect(PANE.w, PANE.h, 0.013), { depth: 0.0032, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1, curveSegments: seg(8, 5) }).translate(0, 0, -0.002), paneM);
  { const e = roundRect(PANE.w, PANE.h, 0.013).getPoints(seg(8, 5)); e.push(e[0].clone()); c('edge', tubeGeo(e.map((q) => v3(q.x, q.y, 0.0002)), () => 0.0008, 4), paneM); }   // (its polished edge, which catches the light)
  c('metal', rbox(PANE.w * 0.62, 0.0075, 0.013, 0.0034), paneM.clone().multiply(mat(0, -PANE.h / 2 - 0.0005, 0)));

  // ---------------------------------------------------------------- the yoke
  const wheel = new THREE.Group(); wheel.name = 'steering-wheel'; wheel.position.copy(WHEEL_AT); wheel.rotation.x = WHEEL_TILT; group.add(wheel);
  {
    const Bz = v3(0, 0, 1), part = (key: 'white' | Cell, a0: number, a1: number, n: number, sd: number, grow = 0) => {
      const as = range(a0, a1, n), path = as.map((a) => { const p = gripAt(a); p.x *= sd; return p; });
      const Nn = as.map((a) => { const t = gripAt(a + 0.002).sub(gripAt(a - 0.002)).normalize(); return v3(t.y * sd, -t.x, 0); });
      const g = sweepGeo(path, Nn, as.map(() => Bz), (i) => gripR(as[i]) + grow, (i) => gripR(as[i]) + grow, seg(16, 9), { vScale: 0.13, around: 0.65 });
      if (key === 'white') wk.add('white', g); else c(key, g, null, wk);
    };
    for (const sd of [-1, 1]) {
      part('white', -0.6, YOKE.hold[1], seg(34, 20), sd);
      part('metal', YOKE.hold[1] - 0.012, YOKE.to, seg(14, 10), sd); part('metal', YOKE.from, -0.588, seg(9, 6), sd, 0.0002);
      // stitched up the inside of each grip, where the hide meets
      stitch((s) => { const a = lerp(-0.57, YOKE.hold[1] - 0.02, s), p = gripAt(a), n = v3(-Math.cos(a) * 0.8, -Math.sin(a) * 0.8, 0.6), q = p.addScaledVector(n, gripR(a)); return { p: v3(q.x * sd, q.y, q.z), n: v3(n.x * sd, n.y, n.z) }; }, 0.27, 'thread', wk, seg(0.007, 0.0105));
    }
    // the wing: one soft bar from grip to grip, deeper in the middle; a hair of metal along its foot
    const wx = Math.cos(YOKE.wing) * RIM_R - 0.004, wy = (x: number) => -0.004 + (Math.sin(YOKE.wing) * RIM_R + 0.004) * Math.pow(Math.abs(x) / wx, 1.6), half = (x: number) => { const q = Math.abs(x) / wx; return 0.0125 + 0.0165 * Math.exp(-((x / 0.05) ** 2)) + 0.008 * sstep(0.72, 1, q); }, thick = (x: number) => 0.0072 + 0.0042 * Math.exp(-((x / 0.055) ** 2)) + 0.003 * sstep(0.8, 1, Math.abs(x) / wx);
    const ring = seg(22, 12), sect = (x: number, k = 1, y0 = 0, a0 = 0, a1 = Math.PI * 2, n = ring) => range(a0, a1, n).map((a) => { const ca = Math.cos(a), sa = Math.sin(a), e = 0.72; return v3(x, wy(x) + y0 + Math.sign(sa) * Math.abs(sa) ** e * half(x) * k, -0.004 + Math.sign(ca) * Math.abs(ca) ** e * thick(x) * k); });
    const wxs = range(-wx, wx, seg(48, 26)); wk.add('white', gridGeo(wxs.map((x) => sect(x)), { uScale: 0.13, vScale: 0.13 }));
    c('metal', tubeGeo(wxs.slice(2, -2).map((x) => v3(x, wy(x) - half(x) * 0.62, -0.004 + thick(x) * 0.93)), () => 0.0014, seg(6, 4)), null, wk);
    mark(wk, mat(0, wy(0) + 0.0055, -0.004 + thick(0) + 0.0002), 0.27, 0.00125);
    // the column behind it: one clean arm into the dash
    const at = mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT), arm = range(0, 1, seg(8, 5)).map((t) => range(0, Math.PI * 2, seg(24, 14)).map((a) => { const w = lerp(0.021, 0.036, t), h = lerp(0.017, 0.026, t), e = 0.6; return v3(Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e * w, -0.004 - 0.012 * t + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e * h, lerp(-0.012, -0.29, t)); }));
    c('stone', gridGeo(arm), at); c('metal', gridGeo([arm[1], arm[1].map((p) => p.clone().add(v3(0, 0, -0.004)))].map((r) => r.map((p) => v3(p.x * 1.03, (p.y + 0.0055) * 1.03 - 0.0055, p.z)))), at);
  }

  // ---------------------------------------------------------------- pillars, header, roof lining, visors, rails (the shell's lines)
  const CENTRE = v3(-0.1, 0.85, -0.2), sgInner = (u: number, v: number, sd: 1 | -1, d = 0.006) => { const p = sgPoint(u, v, sd); p.x -= sd * d; return p; };
  for (const sd of [-1, 1] as const) kit.add('head', gridGeo(range(0, 1.02, seg(16, 10)).map((t) => {
    const pw = wsPoint(sd, Math.min(1, t), -0.006), ps = sgInner(0, Math.min(1, t), sd, 0.008), dir = CENTRE.clone().sub(pw.clone().lerp(ps, 0.5)).normalize(), across = pw.clone().sub(ps).normalize();
    return range(-0.12, 1.12, seg(10, 7)).map((u) => pw.clone().lerp(ps, clamp(u, 0, 1)).addScaledVector(dir, 0.008 + 0.03 * Math.sin(Math.PI * clamp(u, 0, 1)) + (u < 0 || u > 1 ? -0.004 : 0)).addScaledVector(across, u < 0 ? -u * 0.08 : u > 1 ? -(u - 1) * 0.08 : 0));
  }), { flip: sd > 0 }));
  {
    kit.add('head', gridGeo(range(-1.04, 1.04, seg(40, 20)).map((s) => {
      const sc = clamp(s, -1, 1), [hx, hz0] = wsXZ(sc, 1), hz = hz0 + 0.03, out = Math.abs(s - sc) * 0.6;
      return [wsPoint(sc, 0.968, -0.007), wsPoint(sc, 0.988, -0.016), wsPoint(sc, 1, -0.02), v3(hx * 0.99, body.top(hz, Math.abs(hx)) - 0.024, hz)].map((p) => p.add(v3(Math.sign(s) * out * 0.4, -out * 0.1, out * 0.4)));
    }), { flip: true }));
    const zBack = 0.565, NZ = seg(16, 8), NX = seg(24, 12);
    const edgeX = (z: number) => (z <= SG.ft[0] ? Math.abs(sgPoint(0, 1, 1).x) : z >= SG.rt[0] ? body.flankX(z, SG.rt[1] - (z - SG.rt[0]) * 0.25) - 0.01 : Math.abs(sgPoint((z - SG.ft[0]) / (SG.rt[0] - SG.ft[0]), 1, 1).x));
    kit.add('head', gridGeo(range(0, 1, NZ).map((w) => range(-1, 1, NX).map((s) => { const z = lerp(wsXZ(s, 1)[1] + 0.025, zBack, w), x = s * (edgeX(z) - 0.012); return v3(x, body.top(z, Math.abs(x)) - 0.024 - 0.004 * Math.sin(Math.PI * w), z); })), { flip: true }));
    for (const sd of [-1, 1] as const) {
      const xc = sd * 0.4, z0 = wsXZ(sd * 0.5, 1)[1] + 0.045, z1 = z0 + 0.165, y0 = body.top(z0, 0.4) - 0.034, y1 = body.top(z1, 0.4) - 0.034, Z = v3(0, y1 - y0, z1 - z0).normalize(), Xv = v3(1, 0, 0), Y = Z.clone().cross(Xv).normalize();
      kit.add('head', extrude(roundRect(0.366, 0.146, 0.03), 0.004, 0.0055, seg(10, 6)).translate(0, 0, -0.002).rotateX(Math.PI / 2), new THREE.Matrix4().makeBasis(Xv, Y, Z).setPosition(xc, (y0 + y1) / 2 - 0.004, (z0 + z1) / 2));
      const rail = range(0, 1, seg(18, 10)).map((u) => { const p = sgInner(u, 1, sd, 0.016); p.y -= 0.012; return p; }); rail.push(v3(sd * (edgeX(zBack) - 0.018), body.top(zBack, edgeX(zBack)) - 0.05, zBack));
      kit.add('head', tubeGeo(rail, () => 0.017, seg(10, 6)));
      // (the corner where the pillar, the header and the rail meet)
      { const hx = wsXZ(1, 1), hz = hx[1] + 0.06, in1 = (p: V3, d = 0.02) => p.addScaledVector(CENTRE.clone().sub(p).normalize(), d); kit.add('head', gridGeo([[in1(wsPoint(sd, 0.93, 0), 0), in1(wsPoint(sd, 1, 0)), v3(sd * hx[0] * 0.95, body.top(hz, hx[0] * 0.95) - 0.034, hz)], [in1(sgInner(0, 0.93, sd), 0), in1(sgInner(0, 1, sd)), in1(sgInner(0.16, 1, sd))]])); }
    }
  }
  // ---------------------------------------------------------------- the doors: one white swell carried on, the metal strip with it
  const sill = (z: number) => lerp(SG.fb[1], SG.rb[1], clamp((z - SG.fb[0]) / (SG.rb[0] - SG.fb[0]), 0, 1)) - 0.004;
  for (const sd of [-1, 1] as const) {
    const K = sd < 0 ? dk : kit, flip = sd > 0, X = (x: number) => sd * x, nu = seg(22, 12), nv = seg(9, 5), W = D - 0.002;
    const [clear, frit] = splitGrid(gridGeo(range(0, 1, nv).map((v) => range(0, 1, nu).map((u) => sgInner(u, v, sd))), { flip }), nv + 1, nu + 1, (i, j) => i === nv - 1 || j === 0 || j === nu - 1);
    K.add('sideGlass', clear); K.add('frit', frit);
    const zs = range(-0.94, 0.5, seg(30, 16)), arm = (z: number) => sstep(-0.64, -0.36, z) * (1 - sstep(0.26, 0.44, z)), YM = 0.838;
    const wx = (z: number, y: number) => { const a = arm(z); return W - 0.012 - (0.05 * a) * Math.exp(-(((y - 0.655) / 0.048) ** 2)); };
    K.add('grey', loftZ(zs, () => [[X(W + 0.002), 0.2], [X(W - 0.002), 0.36], [X(W - 0.008), 0.5], [X(W - 0.012), 0.556]], flip));
    c('dark', loftZ(zs, () => [[X(W - 0.012), 0.555], [X(W - 0.006), 0.5585], [X(W - 0.012), 0.562]], flip), null, K);
    K.add('white', loftZ(zs, (z) => range(0.562, YM - 0.004, seg(14, 9)).map((y) => [X(wx(z, y) + 0.005 * sstep(0.578, 0.562, y)), y] as [number, number]), flip));
    c('metal', loftZ(zs, () => range(0, 1, 5).map((s) => { const a = lerp(-1.6, 1.6, s); return [X(W - 0.0125 - Math.cos(a) * 0.004), YM + Math.sin(a) * 0.0036] as [number, number]; }), flip), null, K);
    K.add('grey', loftZ(zs, (z) => { const ys = sill(z), gx2 = body.canopyX(z, ys + 0.012) - 0.008; return [[X(W - 0.012), YM + 0.003], [X(W - 0.016), YM + 0.014], [X(W - 0.02), ys - 0.026], [X(W - 0.026), ys - 0.008], [X(Math.min(W - 0.034, gx2 + 0.004)), ys + 0.003], [X(gx2 - 0.002), ys + 0.006]]; }, flip));
    stitch((s) => { const z = lerp(-0.6, 0.42, s), y = 0.578; return { p: v3(X(wx(z, y)), y, z), n: v3(-sd, 0, 0) }; }, 1.02, 'thread', K);
    // the pull: a strap of cream hide on two metal pins
    const strap = range(0, 1, seg(14, 8)).map((t) => { const z = lerp(-0.6, -0.4, t); return v3(X(wx(z, 0.725) - 0.004 - 0.022 * Math.sin(Math.PI * t)), 0.725 + 0.006 * Math.sin(Math.PI * t), z); });
    K.add('cream', sweepGeo(strap, strap.map(() => v3(1, 0, 0)), strap.map(() => v3(0, 1, 0)), () => 0.0024, () => 0.0105, seg(10, 6), { vScale: 0.13, around: 0.3 }));
    for (const z of [-0.6, -0.4]) c('metal', latheGeo([[0, 0.0062], [0.0042, 0.0058], [0.0056, 0.0042], [0.006, 0]], seg(16, 9), 'z', { flip: true }), mat(X(wx(z, 0.725) - 0.0012), 0.725, z, 0, -sd * Math.PI / 2), K);
  }

  // ---------------------------------------------------------------- between the seats: a low bridge, a soft tray in a metal edge
  {
    const y0 = 0.47, yAt = (z: number) => y0 + 0.055 * sstep(-0.3, -0.6, z), wz = (z: number) => 0.088 + 0.02 * sstep(-0.35, -0.66, z), tz = range(-0.98, 0.42, seg(26, 14));
    kit.add('white', loftZ(tz, (z) => { const y = yAt(z), w = wz(z); return [[-w - 0.001, y - 0.075], [-w, y - 0.05], [-w + 0.004, y - 0.022], [-w + 0.014, y - 0.006], [-w + 0.028, y]]; }, true));
    kit.add('white', loftZ(tz, (z) => { const y = yAt(z), w = wz(z); return [[w - 0.028, y], [w - 0.014, y - 0.006], [w - 0.004, y - 0.022], [w, y - 0.05], [w + 0.001, y - 0.075]]; }, true));
    for (const sd of [-1, 1]) {   // its foot in grey, set back under a dark seam, a hair of metal between
      kit.add('grey', loftZ(tz, (z) => { const y = yAt(z), w = wz(z) - 0.006; return ([[w, y - 0.083], [w - 0.004, y - 0.12], [w - 0.004, 0.12]] as [number, number][]).map(([a, b]) => [sd * a, b] as [number, number]); }, sd > 0));
      c('metal', tubeGeo(tz.map((z) => v3(sd * (wz(z) - 0.0005), yAt(z) - 0.0785, z)), () => 0.0026, seg(6, 4)));
    }
    kit.add('grey', loftZ(tz, (z) => { const y = yAt(z), w = wz(z) - 0.029; return [[-w, y - 0.003], [-w * 0.5, y - 0.001], [0, y - 0.0004], [w * 0.5, y - 0.001], [w, y - 0.003]]; }, true));
    for (const sd of [-1, 1]) stitch((s) => { const z = lerp(-0.6, 0.38, s); return { p: v3(sd * (wz(z) - 0.0225), yAt(z) - 0.0024, z), n: v3(sd * 0.3, 0.95, 0) }; }, 0.98);
    const tray = roundRect(0.082, 0.15, 0.02), ring = tray.getPoints(6); ring.push(ring[0].clone());
    const tm = mat(0, y0 + 0.0014, -0.17, -Math.PI / 2); c('stone', new THREE.ShapeGeometry(tray, 6), tm); c('metal', tubeGeo(ring.map((p) => v3(p.x, p.y, 0.0006)), () => 0.0016, 5), tm);
  }
  // ---------------------------------------------------------------- behind the seats, the seats, the floor and its mat, the pedals
  {
    const z = 0.565, pts: [number, number][] = [[D, 0.2], [D, sill(z) - 0.01], ...range(body.canopyX(z, sill(z)) - 0.01, 0, 14).map((a) => [a, body.top(z, a) - 0.035] as [number, number])];
    const sh = new THREE.Shape([...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y))), hole = roundRect(1.0, 0.235, 0.06, 0, 1.068); sh.holes.push(hole);
    const put = (key: string, g: THREE.BufferGeometry, dz: number) => { g.rotateY(Math.PI); g.translate(0, 0, z + dz); kit.add(key, g, null, 0.12); };
    put('grey', new THREE.ShapeGeometry(sh, 4), 0); put('sideGlass', new THREE.ShapeGeometry(hole, 4), 0.006);
    const ring = new THREE.Shape(roundRect(1.032, 0.267, 0.074, 0, 1.068).getPoints(6)); ring.holes.push(new THREE.Path(hole.getPoints(6))); put('frit', new THREE.ShapeGeometry(ring, 4), -0.002);
  }
  for (const cx of [-0.37, 0.37]) {
    // full, soft, five broad flutes between low bolsters
    const us = range(-0.265, 0.265, seg(40, 14)), form = (u: number) => { const a = Math.abs(u); return a > 0.17 ? 0.06 * Math.sin(Math.PI * clamp((a - 0.17) / 0.1, 0, 1) * 0.85) - (a > 0.255 ? 3 * (a - 0.255) : 0) : 0.009 * Math.sqrt(Math.abs(Math.sin((u / 0.34 + 0.5) * Math.PI * 5))); };
    const up = v3(0, Math.cos(0.38), Math.sin(0.38)), fwd = v3(0, Math.sin(0.38), -Math.cos(0.38)), base = v3(cx, 0.3, 0.28);
    const cush = range(-0.2, 0.28, seg(12, 7)).map((z) => { const f = sstep(-0.2, -0.12, z); return us.map((u) => v3(cx + u, 0.25 + 0.06 * f + form(u) * f, z)); });
    const back = range(0, 0.8, seg(16, 9)).map((h) => { const hd = sstep(0.52, 0.6, h); return us.map((u) => base.clone().addScaledVector(up, h).add(v3(u * (1 - 0.42 * hd), 0, 0)).addScaledVector(fwd, form(u) * (1 - 0.6 * hd) + 0.02 * Math.sin(Math.PI * h / 0.8))); });
    for (const g of [cush, back]) kit.add('cream', gridGeo(g, { flip: true }), null, 0.12);
    kit.add('cream', rbox(0.53, 0.14, 0.06, 0.025), mat(cx, 0.22, -0.2), 0.12);
    kit.add('white', gridGeo(back.map((r) => [0, 0.25, 0.5, 0.75, 1].map((q) => r[Math.round(q * (us.length - 1))].clone().addScaledVector(fwd, -0.09)))), null, 0.12);
  }
  kit.add('carpet', new THREE.PlaneGeometry(1.74, 1.6).rotateX(-Math.PI / 2).translate(0, FLOOR, -0.25)); kit.add('carpet', new THREE.PlaneGeometry(1.74, 0.42).rotateX(-0.85).translate(0, FLOOR + 0.15, -1.12));
  for (const cx of [-0.44, 0.44]) {   // a mat on the wool, bound and stitched
    const s = roundRect(0.5, 0.56, 0.05), e = s.getPoints(seg(8, 5)); e.push(e[0].clone()); const m = mat(cx, FLOOR + 0.007, -0.55, -Math.PI / 2);
    kit.add('grey', new THREE.ShapeGeometry(s, 6), m); kit.add('white', tubeGeo(e.map((p) => v3(p.x, p.y, 0)), () => 0.005, seg(7, 4)), m);
  }
  for (const [x, w] of [[-0.075, 0.1], [0.072, 0.062]] as const) {   // two pedals, plain slabs of the same metal on slim stems
    c('satin', rbox(w, 0.13, 0.009, 0.004), mat(DX + x, FLOOR + 0.09, -0.93, -0.66));
    for (const i of [-1, 0, 1]) c('rubber', rbox(w * 0.72, 0.006, 0.003, 0.0014), mat(DX + x, FLOOR + 0.09, -0.93, -0.66).multiply(mat(0, i * 0.032, 0.0052)));
    c('stone', new THREE.CylinderGeometry(0.006, 0.008, 1, 7), between(v3(DX + x, FLOOR + 0.11, -0.95), v3(DX + x, 0.5, -1.0)));
  }

  // ---------------------------------------------------------------- the mirrors: a slim pill on a short stem
  const mirrors: CarMirror[] = [];
  const mount = wsPoint(live ? -0.36 : -0.05, 0.935, -0.008), inward = body.topNormal(mount.x, mount.z).negate(), mb = mount.clone().addScaledVector(inward, 0.03).add(v3(0, -0.034, 0.012));
  const nrm = EYE.clone().sub(mb).normalize().add((live ? v3(0, mb.y - 30 * Math.tan(2.5 * Math.PI / 180), 30) : v3(0, 0.75, 2.3)).sub(mb).normalize()).normalize();
  {
    const look = new THREE.Object3D(); look.position.copy(mb); look.lookAt(mb.clone().add(nrm)); look.updateMatrix();
    c('stone', extrude(roundRect(0.258, 0.068, 0.0225), 0.02, 0.006, 8).translate(0, 0, -0.0215), look.matrix);
    c('metal', extrude(roundRect(0.256, 0.066, 0.0215), 0.003, 0.0008, 8).translate(0, 0, -0.0026), look.matrix);
    c('metal', new THREE.CylinderGeometry(0.005, 0.006, 1, 10), between(mount, mb.clone().addScaledVector(nrm, -0.02)));
    if (!live) kit.add('mirrorDim', new THREE.ShapeGeometry(roundRect(0.248, 0.058, 0.018), 8), look.matrix.clone().multiply(mat(0, 0, 0.0007)));
    else {
      const rv = new CarMirror(0.244, 0.054, { res: high ? [512, 128] : [192, 48], tint: 0xc4c4c4, every: 2, phase: 0, far: 400 });
      rv.position.copy(mb).addScaledVector(nrm, 0.0009); rv.lookAt(rv.position.clone().add(nrm)); rv.name = 'rear-view-mirror'; group.add(rv); mirrors.push(rv);
    }
  }

  // ---------------------------------------------------------------- build
  kit.build(use, group, { shadow: (k) => k === 'grey' });
  const door = new THREE.Group(); door.name = 'cockpit-door'; group.add(door); dk.build(use, door, { shadow: (k) => k === 'white' });
  wk.build(use, wheel, {});
  if (live) {
    const { p, q } = mirrorGlassPlacement(-1, 0.0052), dm = new CarMirror(MIRROR.glass[0], MIRROR.glass[1], { res: high ? [256, 112] : [128, 56], tint: 0xc9ccd2, every: 2, phase: 1, dim: 0.35, far: 400 });
    dm.position.copy(p); dm.quaternion.copy(q); dm.name = 'door-mirror-left'; door.add(dm); mirrors.push(dm);
  }
  for (const k of ['glass', 'sideGlass', 'pane']) for (const g of [group, door]) { const m = g.children.find((x) => x.name === k); if (m) { m.renderOrder = k === 'pane' ? 5 : 2; m.castShadow = false; } }
  { const w = group.getObjectByName('glass'); if (w) w.name = 'windscreen'; }

  // the digits: three figures and one strip of words, each a card a hair in front of the pane
  const digits = new THREE.Mesh(new THREE.BufferGeometry(), use.cluster), dg = digits.geometry; digits.name = 'cluster'; digits.renderOrder = 6; digits.userData.noAO = true;   // (light on glass: Ultra's shading in corners took its whole card for a solid and drew a dark box round the figures)
  group.add(digits);
  {
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3)); dg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(32), 2)); dg.setIndex([0, 1, 2, 3].flatMap((i) => [0, 1, 2, 0, 2, 3].map((j) => i * 4 + j)));
    digits.matrixAutoUpdate = false; digits.matrix.copy(paneM).multiply(mat(0, 0, 0.0034)); digits.frustumCulled = false;
  }
  const card = (i: number, x: number, y: number, w: number, h: number, u0: number, v0: number, u1: number, v1: number) => {
    const p = dg.attributes.position, t = dg.attributes.uv; ([[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]] as const).forEach(([a, b, u, v], j) => { p.setXYZ(i * 4 + j, x + a * w / 2, y + b * h / 2, 0); t.setXY(i * 4 + j, u / SHEET.w, 1 - v / SHEET.h); });
    p.needsUpdate = true; t.needsUpdate = true;
  };
  // (with a word to say, the figures draw up smaller and make room for it)
  let speedShown = '', big = '', wordsOn = true;
  const setSpeed = (s: string) => {
    if (s + wordsOn === big) return; speedShown = s; big = s + wordsOn;
    // (a figure is 136 of its cell's 168 pixels high)
    const k = wordsOn ? 0.68 : 1, px = PANE.digit * k / 136, w = SHEET.cell * px, h = SHEET.digits * px, x0 = -(s.length - 1) / 2 * PANE.step * k;
    for (let i = 0; i < 3; i++) { const n = i < s.length ? +s[i] : -1; if (n < 0) card(i, 0, 0, 0, 0, 0, 0, 0, 0); else card(i, x0 + i * PANE.step * k, wordsOn ? PANE.upWord : PANE.up, w, h, n * SHEET.cell, 0, (n + 1) * SHEET.cell, SHEET.digits); }
  };
  const setWords = (w: string) => { if (!words.words(w) && wordsOn === !!w) return; wordsOn = !!w; const [a, b, x, y] = SHEET.words, W = PANE.strip; if (w) card(3, 0, PANE.word, W, W * (y - b) / (x - a), a, b, x, y); else card(3, 0, 0, 0, 0, 0, 0, 0, 0); };

  // the line: a sheet of light laid over the band, the roll above it and the white under it, coloured corner by corner.
  // Each row: where it lies up the band (or on the dash past its edges), how much of the light it carries, and whether it
  // sags with the line
  const NL = seg(168, 104), Xs = range(-X1 + 0.004, X1 - 0.004, NL);
  const HOT = 0.0024;
  const ROWS: { at: (x: number) => V3; k: number; q?: number; glow?: boolean }[] = [
    { at: (x) => onBand(x, BAND.half, 0.0012), k: 0.004 }, ...([[0.0064, 0.02], [0.0044, 0.14], [HOT, 1], [-HOT, 1], [-0.0044, 0.14], [-0.0064, 0.02]] as const).map(([q, k]) => ({ at: (x: number) => onBand(x, q, 0.0014), k, q })), { at: (x) => onBand(x, -BAND.half, 0.0012), k: 0.004 },
    // (what falls on the shelf and over its edge; every row the shelf has: a chord would cut into it)
    ...[0.42, 0.5, 0.3, 0.17].map((k, i) => ({ at: (x: number) => { const [z, y] = shelf(x)[i]; return v3(x, y + 0.0011, z + 0.0002); }, k, glow: true })), ...range(90, -52, seg(10, 7)).map((d, i, l) => ({ at: (x: number) => { const a = d * Math.PI / 180, [z, y] = roll(x, d); return v3(x, y + Math.sin(a) * 0.0011, z + Math.cos(a) * 0.0011); }, k: 0.12 * Math.max(0, 1 - i / (l.length * 0.7)) ** 1.5, glow: true })),
  ];
  const nr = ROWS.length, lineG = new THREE.BufferGeometry(), lp = new Float32Array(Xs.length * nr * 3), lc = new Float32Array(Xs.length * nr * 3);
  Xs.forEach((x, i) => ROWS.forEach((r, j) => (r.q !== undefined ? onBand(x, r.q, 0.0014) : r.at(x)).toArray(lp, (i * nr + j) * 3)));
  lineG.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage)); lineG.setAttribute('color', new THREE.BufferAttribute(lc, 3).setUsage(THREE.DynamicDrawUsage));
  { const ix: number[] = []; for (let i = 0; i < Xs.length - 1; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j; ix.push(a, a + nr, a + 1, a + 1, a + nr, a + nr + 1); } lineG.setIndex(ix); }
  const line = new THREE.Mesh(lineG, use.line); line.name = 'light-line'; line.renderOrder = 3; line.frustumCulled = false; group.add(line);

  // ---------------------------------------------------------------- what it reads, and how the line follows it
  const dash = dashReadout() as DashReadout & { near?: number };
  const now = { fill: 0, brake: 0, chase: 0, side: 0, run: 0, amber: 0, night: 0, red: 0 };
  let still = false, first = true, wakeT = 99, t = 0, wasLit = false, key = '', winT = 1, ink = -1, dusk = -1, hour = 1; const SMOKE = new THREE.Color(0x101316);
  const ICE = [0.74, 0.9, 1.0], RED = [1.0, 0.035, 0.02], AMBER = [1.0, 0.36, 0.03], rgb = [0, 0, 0], tint = new THREE.Color();
  /** how near the police are, 0 none .. 1 on the bumper: their own distance, or without it the heat */
  const closeness = () => { const heat = dash.heat ?? 0, near = dash.near; if (near !== undefined) return heat > 0 && near >= 0 ? 0.25 + 0.75 * (1 - sstep(15, 170, near)) : 0; return heat > 0 ? 0.3 + 0.14 * Math.min(5, heat) : 0; };
  const paint = () => {
    const pulse = now.chase > 0.8 && !still ? 0.9 + 0.1 * Math.sin(t * 5.2) : 1, up = wakeT < WAKE ? wakeT / WAKE : 1;
    const k2 = [now.fill, now.brake, now.chase, now.run, now.amber, now.night, pulse, up, now.red].map((v) => v.toFixed(3)).join() + Math.sign(now.side); if (k2 === key) return; key = k2;
    const L = 2 * X1, day = 1 - now.night, head = clamp(now.fill, 0, 1), rest = lerp(0.055, 0.15, day) + 0.3 * now.chase, red = now.chase, sag = still ? 0 : now.brake, dim = 1 - 0.5 * now.brake;
    for (let i = 0; i < Xs.length; i++) {
      const x = Xs[i], u = (x + X1) / L, o1 = i * nr * 3;
      // filled behind its front, brighter toward it; the front itself a bead of light
      const lit = 1 - sstep(head - 0.004, head + 0.012, u), bead = head > 0.002 ? Math.exp(-(((u - head + 0.006) / 0.011) ** 2)) : 0;
      let v = rest + lit * (0.5 + 0.5 * Math.pow(clamp(u / Math.max(head, 0.02), 0, 1), 1.5)) * 0.95 + bead * (0.75 + 0.7 * now.red);
      v *= dim * pulse; for (let n = 0; n < 3; n++) rgb[n] = v * lerp(ICE[n], RED[n], red);
      // start-up: two fronts run from the driver to the doors, and the light they leave settles to what it reads
      if (up < 1) { const d = Math.abs(x - DX) / (x < DX ? DX + X1 : X1 - DX), f = sstep(0, 0.72, up) * 1.15, w = d < f ? Math.exp(-(((f - d) / 0.3) ** 2)) * (1 - sstep(0.75, 1, up)) : 0, s = sstep(0.45, 1, up); for (let n = 0; n < 3; n++) rgb[n] = rgb[n] * s + 1.3 * w * ICE[n]; }
      // the signal: amber from the driver out to that door, on its own share of the line
      if (now.amber > 0.004 && now.side && Math.sign(x - DX) === Math.sign(now.side)) {
        const d = Math.abs(x - DX) / (now.side < 0 ? DX + X1 : X1 - DX), k = now.amber * (1 - sstep(now.run - 0.1, now.run + 0.01, d)) * sstep(0.0, 0.05, d);
        for (let n = 0; n < 3; n++) rgb[n] = lerp(rgb[n], 1.35 * AMBER[n], k);
      }
      const ends = sstep(0, 0.012, u) * sstep(1, 0.988, u), drop = sag * 0.0062 * Math.exp(-(((x - DX) / 0.3) ** 2));
      for (let j = 0; j < nr; j++) {
        const R = ROWS[j], g = R.k * ends * (R.glow ? lerp(0.04, 0.3, now.night) : 1.5), a = o1 + j * 3;
        lc[a] = rgb[0] * g; lc[a + 1] = rgb[1] * g; lc[a + 2] = rgb[2] * g;
        if (R.q !== undefined) { const q = R.q - drop; lp[a + 1] = BAND.y + q * cb + 0.0014 * sb; lp[a + 2] = BAND.z - q * sb + 0.0014 * cb + bow(x, D); }
      }
    }
    lineG.attributes.color.needsUpdate = true; lineG.attributes.position.needsUpdate = true;
    // the room takes the line's own light after dusk
    const m = (0.1 + 0.2 * head) * dim; tint.setRGB(lerp(ICE[0], 1, red), lerp(ICE[1], 0.16, red), lerp(ICE[2], 0.12, red)).multiplyScalar(m);
    LINE_LIGHT.uHaloLine.value.set(tint.r, tint.g, tint.b).multiplyScalar(now.night * 9 * (0.35 + 0.65 * clamp(up, 0, 1)) * pulse);
  };
  const text = () => {
    const r = dash, mi = r.nextMi, arrow = r.turn === 'left' ? '← ' : r.turn === 'right' ? '→ ' : r.turn === 'ahead' ? '↑ ' : '';
    setWords(r.gear === 'R' ? 'Reverse' : !r.tcs && !r.abs ? 'TC and ABS off' : !r.tcs ? 'TC off' : !r.abs ? 'ABS off' : arrow && mi <= 0.5 ? (mi < 0.1 ? `${arrow}${Math.max(0, Math.round(mi * 5280 / 50) * 50)} ft` : `${arrow}${mi.toFixed(1)} mi`) : '');
    setSpeed(String(Math.min(999, Math.round(Math.abs(r.mph)))));
  };
  const follow = (dt: number, snap: boolean) => {
    const to = (k: keyof typeof now, v: number, r: number) => { now[k] = snap ? v : damp(now[k], v, r, dt); if (Math.abs(now[k] - v) < 4e-4) now[k] = v; };
    to('fill', Math.abs(dash.mph) / FULL, 16); to('brake', sstep(0.12, 1.1, -(dash.gy ?? 0)), 9); to('chase', closeness(), 3.5);
    dash.redline = dash.rpmFrac >= 0.88; to('red', dash.redline ? 1 : 0, 14); to('night', 1 - sstep(0.12, 0.6, hour), 6);
    const side = Math.sign(dash.signal ?? 0), lit = !!side && !!dash.blink;
    if (lit && !wasLit) { now.run = still ? 1.1 : 0; now.side = side; } wasLit = lit;
    if (lit) { now.run = Math.min(1.12, now.run + dt / 0.3); now.amber = Math.min(1, now.amber + dt * 22); } else now.amber = Math.max(0, now.amber - dt * 7);
    if (snap && lit) { now.run = 1.1; now.amber = 1; }
  };
  // ink on a pale pane while there is light in the sky (sunset too: the bonnet behind it glares), then light on a dark one
  const inkFor = () => {
    const d = Math.round(sstep(0.25, 0.75, now.night) * 20) / 20, v = d > 0.4 ? 1 : 0;
    // (its polished edges light it from inside while the sun is low, so it stays pale over a dash in shade)
    const low = Math.round((1 - d) * sstep(0.99, 0.91, hour) * 20) / 20;
    if (d + low * 2 !== dusk) { dusk = d + low * 2; const g = use.pane as THREE.MeshPhysicalMaterial; g.color.setHex(0xb4babd).lerp(SMOKE, d); g.opacity = lerp(0.46, 0.5, d); g.emissive.setHex(0xa9aeb1); g.emissiveIntensity = 0.5 * low; }
    if (v !== ink) { ink = v; (use.cluster as THREE.MeshBasicMaterial).color.setHex(v ? 0xe4f1fa : 0x0b0f12); }
  };
  const setHour = (k: number) => { hour = k; };
  const setInstruments = (s: HaloReadout) => { Object.assign(dash, s); };
  const update = (dt: number, held = false) => {
    if (held && !first) { text(); return; }   // paused: the line stands where it was
    t += dt; if (wakeT < WAKE) wakeT += dt;
    follow(dt, first); first = false; if (!group.visible) return;
    paint(); inkFor(); if ((winT += dt) >= 1 / 15) { winT = 0; text(); }
  };
  const wake = (reduced = false) => { still = reduced; wakeT = reduced ? 99 : 0; };
  setWords(''); setSpeed('0'); follow(0, true); paint(); inkFor();

  group.userData.materials = { ...use, alu: use.trim };   // (PlayerCar.trimMaterials: Ultra's probe lights the fittings)
  group.userData.cabinFillAt = v3(DX + 0.1, BAND.y + 0.02, BAND.z + 0.12);
  group.userData.cabinFill = CABIN_FILL_NIGHT; group.userData.cabinTint = tint;
  group.userData.cabinDay = CABIN_DAY_LEVEL; group.userData.cabinDayK = 0.5; group.userData.cabinOcc = 0.45;
  group.userData.dash = { main: words };
  /** (the suite) what it shows now */
  group.userData.halo = () => ({ speed: speedShown, words: wordsOn ? words.shown : '', ink: ink ? 'light' : 'dark', waking: wakeT < WAKE, D: X1, rows: nr, hot: ROWS.findIndex((r) => r.q === HOT), xs: Xs, ...now });
  cabinFill(group, new Set([use.frit]));
  return { group, wheel, update, setInstruments, setHour, wake, mirrors, door, rearView: { at: mb.clone(), normal: nrm.clone(), w: 0.258, h: 0.068 } };
}
