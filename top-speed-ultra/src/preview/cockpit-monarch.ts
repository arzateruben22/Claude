// The OC Monarch's own cockpit: a lounge that glows (owner, 2026-12-21: "one has ambient lighting"; the table in
// owner-refs/briefs/prize-cars-2026-12-21.md, Build 2). Midnight leather, brushed gold, smoked glass, a little ivory.
//
//   buildMonarchCockpit(o): Cockpit    the same shape cockpit.ts returns, so the game asks nothing new of it
//
// It stands in the donor car's shell (its glass, pillars and roof, and its driver's eye); every part inside is its own. It is
// fitted only where the OC Monarch is: cockpits.ts lists it behind the private gate.
// WHAT IT SHOWS, all of it the car's own:
//   the screen     one curved sheet of smoked glass from door to door, with light behind it. Before the driver the speed and
//                  the revs' gold line (it is electric: no gears); to the left the radio; to the right the way ahead; past it the clock, the air
//                  and this drive's miles. TC or ABS off and reverse take the word MPH's place
//   the light      lines under the screen, in the doors, along the bridge and round the mat. Two colours, which change with the
//                  hour on the car's clock (HOURS), and turn red and blue with the heat; they swell with the radio's beat,
//                  breathe while the car stands, run forward when it launches, and go amber on the side you signal
//   the ceiling    small stars, out by day
//   start-up       the light opens from the screen back along the doors, then the stars (reduced motion: none of this moves)
// NOTHING BLINKS: every swing is slower than twice a second (BEAT_MAX), and the signal is the lamps' own.
// COST: all the light is one mesh (and one on the driver's door, which swings), all the screen's words another; a colour is
// written only when it changed, the words' picture only when a word did. The speed's figures are cards of a sheet drawn once.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, V3, v3, gridGeo, sweepGeo, tubeGeo, latheGeo, extrude, roundRect, mat, clamp, sstep, lerp, between, patch, withAO } from './car-kit';
import * as M from './car-mats';
import { bodyFor } from './car-body';
import { shapeFor } from './car-shape';
import { EYE, WHEEL_AT, WHEEL_TILT, RIM_R, THIN_RIM } from './spec';
import { dashReadout, miles, type DashReadout } from './car-dash';
import { CarMirror } from './car-mirror';
import { cabinFill, CABIN_FILL_NIGHT, CABIN_DAY_LEVEL } from './cabin-light';
import { loftX, loftZ, range, splitGrid, type Cockpit, type CockpitOptions } from './cockpit';
import { STATIONS } from '../game/audio/Radio';

/** what this cockpit reads beside the shared readout: metres to the nearest patrol car, and the radio's place in its music in
 *  beats (without it the light keeps the station's own tempo from the moment it was tuned in) */
export type MonarchReadout = Partial<DashReadout> & { near?: number; beat?: number };

// ------------------------------------------------------------------------------------------------ the light's colours
type RGB = readonly [number, number, number];
/** the hour on the car's clock, and its two colours (linear): the first under the screen and in the doors, the second low down */
export const HOURS: readonly (readonly [number, RGB, RGB])[] = [
  [0, [0.2, 0.09, 1.0], [0.8, 0.2, 0.6]], [4.5, [0.4, 0.12, 0.95], [1.0, 0.3, 0.36]], [6.5, [1.0, 0.36, 0.3], [1.0, 0.56, 0.24]],
  [9.5, [1.0, 0.7, 0.4], [1.0, 0.62, 0.3]], [16.5, [1.0, 0.7, 0.4], [1.0, 0.62, 0.3]], [19.5, [1.0, 0.3, 0.12], [0.86, 0.14, 0.5]],
  [21.5, [0.56, 0.1, 0.95], [1.0, 0.46, 0.12]], [23, [0.4, 0.1, 1.0], [1.0, 0.44, 0.11]], [24, [0.2, 0.09, 1.0], [0.8, 0.2, 0.6]],
];
export const HEAT: { red: RGB; blue: RGB; share: readonly number[] } = { red: [1.0, 0.025, 0.018], blue: [0.03, 0.13, 1.0], share: [0, 0.4, 0.6, 0.78, 0.92, 1] };
const AMBER: RGB = [1.0, 0.34, 0.02];
/** the most often the light may swell with the music, times a second: a quicker station's every other beat */
export const BEAT_MAX = 2;
export const BREATH = 4.8, WAKE = 1.7, RUN = 1.5;
export function hourOf(clock: string): number { const m = /(\d+):(\d+)\s*([AP])?/i.exec(clock); if (!m) return -1; return (+m[1] % 12) + +m[2] / 60 + (m[3] ? (/p/i.test(m[3]) ? 12 : 0) : +m[1] >= 12 ? 12 : 0); }
export function colorsAt(h: number, a: number[], b: number[]) { let i = 1; while (i < HOURS.length - 1 && HOURS[i][0] < h) i++; const [h0, a0, b0] = HOURS[i - 1], [h1, a1, b1] = HOURS[i], t = sstep(h0, h1, h); for (let n = 0; n < 3; n++) { a[n] = lerp(a0[n], a1[n], t); b[n] = lerp(b0[n], b1[n], t); } }

// ------------------------------------------------------------------------------------------------ materials
// the fittings' small palette: sRGB, roughness, metal
const CELLS = {
  gold: [0xd2ab6c, 0.3, 1], goldDark: [0x8e6f40, 0.42, 1], smoke: [0x0b0a10, 0.3, 0], dark: [0x08070b, 0.85, 0],
  thread: [0xa98a5c, 0.8, 0], rubber: [0x1d1b22, 0.85, 0], ivory: [0xcfc3ac, 0.6, 0], stone: [0x24212c, 0.6, 0],
} as const;
type Cell = keyof typeof CELLS;
const N = 4;
function tone(k: Kit, cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4 | null) {
  const i = Object.keys(CELLS).indexOf(cell), n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) { uv[j * 2] = ((i % N) + 0.5) / N; uv[j * 2 + 1] = (Math.floor(i / N) + 0.5) / N; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); k.add('trim', g, m);
}
/** quilting, one diamond a tile: a pillow between seams that cross, and the gold thread along them */
export const QUILT = 0.044;
function quilt(px: number) {
  const h = (u: number, v: number) => Math.pow(Math.abs(Math.sin(Math.PI * (u + v)) * Math.sin(Math.PI * (u - v))), 0.42), nd = new Uint8Array(px * px * 4), cd = new Uint8Array(px * px * 4), e = 0.7 / px;
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const u = (i + 0.5) / px, v = (j + 0.5) / px, o = (j * px + i) * 4, k = 0.17, dx = (h(u + e, v) - h(u - e, v)) / (2 * e) * k, dy = (h(u, v + e) - h(u, v - e)) / (2 * e) * k, l = Math.hypot(dx, dy, 1);
    nd.set([128 - dx / l * 127, 128 - dy / l * 127, 128 + 127 / l, 255], o);
    // a seam: how far from the nearest of the two families, and the thread's dashes along it
    const f = (a: number) => Math.abs(a - Math.round(a)) / Math.SQRT2, d1 = f(u + v), d2 = f(u - v), d = Math.min(d1, d2), s = (d1 < d2 ? u - v : u + v) * 5, on = d < 0.02 && s - Math.floor(s) < 0.62;
    const c = on ? [150, 120, 78] : [23, 20, 38], shade = on ? 1 : lerp(0.42, 1, sstep(0, 0.09, d)); cd.set([c[0] * shade, c[1] * shade, c[2] * shade, 255], o);
  }
  const t = (d: Uint8Array, srgb: boolean) => { const x = new THREE.DataTexture(d, px, px); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / QUILT, 1 / QUILT); x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = 4; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.needsUpdate = true; return x; };
  return { normalMap: t(nd, false), map: t(cd, true) };
}
// the screen's sheet: ten figures, a white cell for the bars, and four places for words
export const SHEET = { w: 1024, h: 512, cell: 100, digits: 160, white: [1002, 4, 1022, 24], radio: [0, 164, 340, 404], way: [342, 164, 682, 404], hour: [684, 164, 1024, 404], gear: [0, 408, 512, 512] } as const;
const FACE = "'Avenir Next', 'Helvetica Neue', 'Segoe UI', Arial, sans-serif", CREAM = '#f3e9d8', GOLD = '#d9b27a', DIM = '#a3978a';
type Place = 'radio' | 'way' | 'hour' | 'gear';
function sheet() {
  const c = typeof document === 'undefined' ? null : document.createElement('canvas'), g = c?.getContext('2d') ?? null;
  if (c && g) {
    c.width = SHEET.w; c.height = SHEET.h; g.fillStyle = '#000'; g.fillRect(0, 0, SHEET.w, SHEET.h); g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `300 168px ${FACE}`;
    for (let n = 0; n < 10; n++) g.fillText(String(n), (n + 0.5) * SHEET.cell, 140, 92);
    g.fillStyle = '#fff'; g.fillRect(1000, 0, 24, 28);
  }
  const tex = c ? new THREE.CanvasTexture(c) : null; if (tex) { tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace; }
  const shown: Record<Place, string> = { radio: '', way: '', hour: '', gear: '' };
  /** draw a place if its words changed: `f` draws in its own frame, w by h */
  const put = (p: Place, words: string, f: (g: CanvasRenderingContext2D, w: number, h: number, say: (s: string, x: number, y: number, px: number, col: string, weight?: number, align?: CanvasTextAlign, max?: number) => void) => void) => {
    if (words === shown[p]) return; shown[p] = words; me.draws++; if (!g || !tex) return;
    const [x, y, r, b] = SHEET[p], w = r - x, h = b - y; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#000'; g.fillRect(x, y, w, h); g.translate(x, y); g.lineCap = g.lineJoin = 'round';
    f(g, w, h, (s, sx, sy, px, col, weight = 400, align = 'left', max = w - 12) => { g.fillStyle = col; g.textAlign = align; g.textBaseline = 'alphabetic'; g.font = `${weight} ${px}px ${FACE}`; const m = g.measureText(s).width; if (m > max) g.font = `${weight} ${Math.max(20, Math.floor(px * max / m))}px ${FACE}`; g.fillText(s, sx, sy, max); });
    g.restore(); tex.needsUpdate = true;
  };
  const me = { tex, draws: 0, shown, put }; return me;
}

// ------------------------------------------------------------------------------------------------ shapes the checks share
/** the floor's height in the car's frame: over the road when the car stands on its pads (cockpit-halo.ts FLOOR) */
export const FLOOR = 0.2;
/** the screen: its middle's height and depth at the car's middle, its lean, its height, and how thick the glass is */
/** what lights the driver's arms at night besides the cabin's own dim light: warm, as from the footwell (cabin-light.ts) */
export const ARMS_GLOW = new THREE.Color(0.48, 0.43, 0.345);
export const SCREEN = { y: 0.806, z: -0.7235, lean: 0.24, h: 0.15, thick: 0.009 };
/** what stands on it: middles along the car, from the driver's eye out, up from the screen's middle, and sizes (m) */
// (the radio and the way stand close to the hands: on a tall, narrow phone the picture ends just past them. The clock stands clear of BRAKE on one held sideways)
export const PARTS = { digit: 0.066, step: 0.0435, up: 0.004, gear: { up: -0.0565, w: 0.128, h: 0.026 }, bar: { up: -0.0385, w: 0.19, h: 0.0022 }, radio: { x: -0.684, up: 0, w: 0.15, h: 0.106 }, way: { x: -0.0345, up: 0, w: 0.122, h: 0.0862 }, hour: { x: 0.265, up: 0.008, w: 0.15, h: 0.106 } } as const;
/** the lines' places in section: under the screen (y, z), in the doors (y), along the bridge (|x|, y) */
export const LINES = { dash: [0.7235, -0.7225] as const, door: 0.742, low: 0.575, bridge: [0.098, 0.4] as const };
/** the spokes, in the wheel's own plane: how far out they run, and at x their half-height, middle and half-thickness (about z -0.004) */
export const SPOKES = {
  x0: RIM_R - 0.006, half: (x: number) => 0.021 + 0.034 * Math.exp(-((x / 0.047) ** 4)) + 0.009 * sstep(0.62, 1, Math.abs(x) / (RIM_R - 0.006)),
  yc: (x: number) => -0.008 - 0.018 * sstep(0.3, 1, Math.abs(x) / (RIM_R - 0.006)), th: (x: number) => 0.007 + 0.0085 * Math.exp(-((x / 0.05) ** 4)) + 0.002 * sstep(0.75, 1, Math.abs(x) / (RIM_R - 0.006)),
};
const bow = (x: number, D: number) => 0.09 * Math.pow(Math.min(1, Math.abs(x) / D), 2.3);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

// the lines light what is near them, in the colours they have: three distances in section, and a soft lamp in each footwell
const GLOW = { uMonA: { value: new THREE.Vector3() }, uMonB: { value: new THREE.Vector3() } };
function nearLines(m: THREE.Material, W: number) {
  return patch(m, 'monarch-lines', (sh) => {
    Object.assign(sh.uniforms, GLOW);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonP;\nvarying vec3 vMonN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMonP = position; vMonN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vMonP;\nvarying vec3 vMonN;\nuniform vec3 uMonA;\nuniform vec3 uMonB;
        float monL( vec3 d, vec3 n, float r ) { float l = length( d ); return clamp( 0.35 + 0.65 * dot( n, d / max( l, 1e-3 ) ), 0.0, 1.0 ) * ( exp( - l / r ) + 0.22 * exp( - l / ( r * 4.0 ) ) ); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if ( uMonA.r + uMonA.g + uMonA.b > 0.0 ) {
          vec3 mN = normalize( vMonN ); float mX = abs( vMonP.x ), mS = sign( vMonP.x );
          float mZ = ${LINES.dash[1].toFixed(4)} + 0.09 * pow( min( 1.0, mX / ${W.toFixed(4)} ), 2.3 );
          float mD = monL( vec3( 0.0, ${LINES.dash[0].toFixed(4)} - vMonP.y, mZ - vMonP.z ), mN, 0.045 ) + 0.55 * monL( vec3( 0.0, 0.89 - vMonP.y, mZ - 0.05 - vMonP.z ), mN, 0.05 );
          float mO = monL( vec3( mS * ( ${(W - 0.03).toFixed(4)} - mX ), ${LINES.door.toFixed(4)} - vMonP.y, 0.0 ), mN, 0.05 );
          float mB = monL( vec3( mS * ( ${LINES.bridge[0].toFixed(4)} + 0.03 - mX ), ${LINES.bridge[1].toFixed(4)} - vMonP.y, 0.0 ), mN, 0.06 ) + monL( vec3( mS * ( ${(W - 0.03).toFixed(4)} - mX ), ${LINES.low.toFixed(4)} - vMonP.y, 0.0 ), mN, 0.05 );
          mD += 0.16 * smoothstep( 1.0, 1.25, vMonP.y ) * smoothstep( 0.1, -0.55, vMonP.z );
          mB += 0.9 * monL( vec3( mS * ( 0.44 - mX ), 0.44 - vMonP.y, -0.84 - vMonP.z ), mN, 0.14 );
          vec3 mC = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.33 ) ) ), 0.6 ) + 0.02;
          totalEmissiveRadiance += mC * ( uMonA * ( mD + mO ) + uMonB * mB );
        }`);
  });
}
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, W = shapeFor('vela-e').cabinW;
  // (clones: the shared hides of a colour may be another car's, and are lit differently there)
  const own = (from: THREE.Material, set?: (m: THREE.MeshPhysicalMaterial) => void) => { const src = from as THREE.MeshPhysicalMaterial, m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.side = THREE.DoubleSide; set?.(m); nearLines(m, W); return m; };
  const c = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  Object.values(CELLS).forEach(([hex, rough, metal], i) => { c.set([hex >> 16, hex >> 8 & 255, hex & 255, 255], i * 4); r.set([255, Math.round(rough * 255), metal * 255, 255], i * 4); });
  const px = (d: Uint8Array, srgb: boolean) => { const t = new THREE.DataTexture(d, N, N); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }, rm = px(r, false), s = sheet(), qm = quilt(high ? 256 : 128);
  // (light lying on what it lights, as a road decal does on the road: Retro puts away additive films that lie on nothing)
  const lit = (name: string, map: THREE.Texture | null) => Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true, map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { name });
  const m: Record<string, THREE.Material> = {
    hide: own(M.leather(q, 0x1d1a30, { tile: 0.13, sheen: 0.3 }), (x) => { x.envMapIntensity = 0.5; x.normalScale.setScalar(0.9); x.specularIntensity = 0.7; }),
    quilt: own(M.leather(q, 0x1d1a30, { tile: 0.13, sheen: 0.3 }), (x) => { x.color.setHex(0xffffff); x.map = qm.map; x.normalMap = qm.normalMap; x.roughnessMap = null; x.roughness = 0.52; x.envMapIntensity = 0.6; x.normalScale.setScalar(0.78); }),
    suede: own(M.alcantara(q, 0x15131f, 0.08), (x) => { x.envMapIntensity = 0.3; x.normalScale.setScalar(0.7); x.shadowSide = THREE.BackSide; }),
    ivory: own(M.leather(q, 0xd3c7b0, { tile: 0.13, sheen: 0.2 }), (x) => { x.envMapIntensity = 0.36; x.normalScale.setScalar(0.3); x.specularIntensity = 0.55; }),
    head: own(M.alcantara(q, 0x4b4560, 0.09), (x) => { x.envMapIntensity = 0.3; x.normalScale.setScalar(0.6); }),
    carpet: own(M.carpet(q), (x) => { x.color.setHex(0x3a3546); }),
    trim: nearLines(withAO(Object.assign(new THREE.MeshStandardMaterial({ map: px(c, true), roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, envMapIntensity: 0.95, side: THREE.DoubleSide }), { name: 'monarch-fittings' })), W),
    light: lit('monarch-light', null), cluster: lit('monarch-screen', s.tex),
    glass: M.glass('monarchScreen', 0.04, { env: 0.3 }), sideGlass: M.glass('monarchSide', 0.14, { env: 0.45 }), frit: M.gloss(0x040404), mirrorDim: M.chrome(0.03, 0x4a4d52),
  };
  return { m, s };
}
let cache: Map<boolean, ReturnType<typeof make>> | null = null;
const mats = (high: boolean) => { cache ??= new Map(); let m = cache.get(high); if (!m) cache.set(high, m = make(high)); return m; };

/** every line, wash and star: strips of corners across a line, each with its own share of the light. `at` runs 0 at the
 *  back of the doors to 1 before the driver, which is the way the light runs at a launch */
type Zone = 0 | 1 | 2;   // the first colour, the second, a star
class Lights {
  pos: number[] = []; idx: number[] = []; k: number[] = []; col: { a: number; n: number; zone: Zone; at: number; side: number; ph: number }[] = []; mesh!: THREE.Mesh; key = '';
  strip(rows: V3[][], ks: number[], zone: Zone, at: (i: number) => number, side: (i: number) => number, closed = false) {
    const base = this.pos.length / 3, n = ks.length;
    rows.forEach((r, i) => { this.col.push({ a: this.pos.length / 3, n, zone, at: at(i), side: side(i), ph: 0 }); const end = closed ? 1 : Math.min(1, Math.min(i, rows.length - 1 - i) / 2 + 0.05); r.forEach((p, j) => { this.pos.push(p.x, p.y, p.z); this.k.push(ks[j] * end); }); });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = base + i * n + j; this.idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  }
  star(p: V3, u: V3, w: V3, r: number, bright: number, tint: number, ph: number) {
    const a = this.pos.length / 3; this.col.push({ a, n: 7, zone: 2, at: tint, side: 0, ph }); this.pos.push(p.x, p.y, p.z); this.k.push(bright);
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2, q = p.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r); this.pos.push(q.x, q.y, q.z); this.k.push(0); this.idx.push(a, a + 1 + i, a + 1 + (i + 1) % 6); }
  }
  build(m: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.pos.length), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(this.idx); g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = name; this.mesh.renderOrder = 3; this.mesh.userData.noAO = true; return this.mesh;
  }
}

export function buildMonarchCockpit(o: CockpitOptions = {}): Cockpit {
  const high = (o.quality ?? 'high') === 'high', id = o.car ?? 'vela-e', P = shapeFor(id), B = bodyFor(id), D = P.cabinW, live = (o.mirrors ?? 'env') === 'live';
  const { body, wsPoint, wsXZ, WS, sgPoint, SG, MIRROR, mirrorGlassPlacement } = B, DX = WHEEL_AT.x;
  const group = new THREE.Group(); group.name = 'cockpit';
  const kit = new Kit(), dk = new Kit(), wk = new Kit(), glow = new Lights(), dglow = new Lights(), { m: mat0, s: page } = mats(high), use = { ...mat0 };
  const c = (cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4 | null, k = kit) => tone(k, cell, g, m);
  const seg = (hi: number, lo: number) => (high ? hi : lo), rbox = (w: number, h: number, d: number, r: number, s = 3) => new RoundedBoxGeometry(w, h, d, seg(s, 2), r);
  // light falls off: down into the footwell, under the screen and the dash's belly, into the corners by the doors
  kit.ao = dk.ao = (p, n) => {
    let a = 0.34 + 0.66 * sstep(0.2, 0.86, p.y);
    if (p.z < -0.55 && p.y <= 0.6) a *= 0.62;
    if (p.z < -0.6 && Math.abs(p.x) > D - 0.12) a *= 1 - 0.3 * sstep(D - 0.12, D, Math.abs(p.x));
    if (n.y < -0.5 && p.y > 1.0) a = 0.6;
    return clamp(a, 0.12, 1);
  };
  wk.ao = (p, n) => clamp(0.8 + 0.2 * n.y + p.z * 3, 0.5, 1);

  // ---------------------------------------------------------------- the shell: the windscreen, with a slim black edge
  const NS = seg(30, 18), NT = seg(18, 10), wsLen = wsPoint(0, 0).distanceTo(wsPoint(0, 1)), hwAt = (t: number) => WS.xb + (WS.xt - WS.xb) * t;
  kit.add('glass', gridGeo(range(0, 1, NT).map((t) => range(-1, 1, NS).map((s) => wsPoint(s, t, -0.006))), { flip: true }));
  for (const sd of [-1, 1]) kit.add('frit', gridGeo(range(0, 1, NT).map((t) => { const a = wsPoint(sd, t, -0.0068), b = wsPoint(sd * (1 - 0.026 / hwAt(t)), t, -0.0068); return sd < 0 ? [a, b] : [b, a]; }), { flip: true }));
  for (const [t0, t1] of [[0, 0.012 / wsLen], [1 - 0.034 / wsLen, 1]]) kit.add('frit', gridGeo([t0, t1].map((t) => range(-1, 1, seg(24, 16)).map((s) => wsPoint(s, t, -0.0068))), { flip: true }));

  // ---------------------------------------------------------------- the dash: a low suede cowl, the glass standing before it,
  // a ledge the light lies on, one quilted swell with gold above and below it
  const X1 = D - 0.001, xs = range(-X1, X1, seg(56, 30)), sl = Math.sin(SCREEN.lean), cl = Math.cos(SCREEN.lean), H2 = SCREEN.h / 2;
  const glassBase = (x: number): [number, number] => { const s = clamp(x / WS.xb, -1, 1), zb = wsXZ(s, 0)[1] + 0.012; return [zb, body.top(zb, Math.min(Math.abs(x), WS.xb - 0.005)) - 0.016]; };
  /** a point on the screen's face at x, q metres up it from the middle, e out of it */
  const onScreen = (x: number, q: number, e = 0) => v3(x, SCREEN.y + q * cl + e * sl, SCREEN.z - q * sl + e * cl + bow(x, D));
  const cowl = (x: number): [number, number][] => { const [zb, yb] = glassBase(x), w = bow(x, D); return [[zb, yb], [zb + 0.06, Math.min(yb + 0.01, 0.856)], [-0.9 + w * 0.5, 0.862], [-0.83 + w * 0.85, 0.8675], [-0.795 + w, 0.8685], [-0.778 + w, 0.8675], [-0.77 + w, 0.8625], [-0.767 + w, 0.852], [-0.744 + w, 0.7275]]; };
  const ledge: [number, number][] = [[-0.744, 0.7275], [-0.737, 0.7205], [-0.72, 0.719], [-0.702, 0.7185], [-0.691, 0.7172], [-0.684, 0.713], [-0.681, 0.7065]];
  const swell: [number, number][] = [[-0.685, 0.7], [-0.678, 0.6985], [-0.667, 0.6925], [-0.6575, 0.681], [-0.6525, 0.665], [-0.652, 0.647], [-0.6555, 0.629], [-0.663, 0.613], [-0.673, 0.602], [-0.683, 0.5985]];
  const belly: [number, number][] = [[-0.684, 0.592], [-0.677, 0.589], [-0.6755, 0.58], [-0.682, 0.555], [-0.7, 0.522], [-0.74, 0.482], [-0.81, 0.448], [-0.96, 0.41]];
  const bent = (l: [number, number][]) => (x: number) => l.map(([z, y]) => [z + bow(x, D), y] as [number, number]);
  kit.add('suede', loftX(xs, (x) => cowl(x).slice(4), true));   // (what lies further out is under the quilted top below)
  kit.add('hide', loftX(xs, bent(ledge), true)); kit.add('quilt', loftX(xs, bent(swell), true)); kit.add('suede', loftX(xs, bent(belly), true));
  const rod = (y: number, z: number, r: number, cell: Cell = 'gold') => c(cell, tubeGeo(xs.map((x) => v3(x, y, z + bow(x, D))), () => r, seg(7, 5)));
  rod(0.7022, -0.6825, 0.0026); rod(0.5955, -0.6835, 0.0022);
  for (const sd of [-1, 1]) {
    const sh = new THREE.Shape([...cowl(sd * X1), ...bent(ledge)(X1), ...bent(swell)(X1), ...bent(belly)(X1)].map(([z, y]) => new THREE.Vector2(z, y))), cap = new THREE.ShapeGeometry(sh, 1);
    cap.rotateY(-Math.PI / 2); cap.translate(sd * X1, 0, 0); kit.add('suede', cap, null, 0.12);
  }
  // the dash's top, out to the foot of the body's own glass (ultra/monarch.ts sets that further out than this one, over a plain shelf
  // that showed as a flat grey band by day): quilted leather, then a smooth roll at the driver's edge, a gold seam between them
  {
    const wide = range(-X1, X1, seg(34, 20)), top = (z: number) => 0.905 - 0.0305 * sstep(-1.2, -0.94, z) + 0.0035 * sstep(-1.2, -1.232, z), Z0 = -1.232, Z1 = -0.862, NZ = seg(5, 4);
    const back = (x: number, u: number): [number, number] => { const z = lerp(Z0, Z1 + bow(x, D), u); return [z, top(z)]; };
    kit.add('quilt', loftX(wide, (x) => range(0, 1, NZ).map((u) => back(x, u)), true));
    kit.add('hide', loftX(wide, (x) => { const w = bow(x, D) + Z1; return [[w, 0.8745], [w + 0.01, 0.8798], [w + 0.034, 0.8801], [w + 0.056, 0.8755], [w + 0.066, 0.866]]; }, true));
    c('gold', tubeGeo(wide.map((x) => v3(x, 0.8762, Z1 + bow(x, D) + 0.001)), () => (high ? 0.0019 : 0.0028), 4));
  }

  // ---------------------------------------------------------------- the screen: a curved sheet of smoked glass, a hair of gold round it
  {
    const XS = D - 0.022, sx = range(-XS, XS, seg(72, 40)), T = SCREEN.thick, r = 0.012, hh = (x: number) => { const d = Math.max(0, r - (XS - Math.abs(x))); return H2 - (r - Math.sqrt(Math.max(0, r * r - d * d))); };
    c('smoke', gridGeo(sx.map((x) => { const h = hh(x); return [onScreen(x, h, -T), onScreen(x, h, -0.001), onScreen(x, h - 0.0012, 0), onScreen(x, -h + 0.0012, 0), onScreen(x, -h, -0.001), onScreen(x, -h, -T)]; }), { flip: true }));
    const edge = [...sx.map((x) => onScreen(x, hh(x), -0.001)), ...[...sx].reverse().map((x) => onScreen(x, -hh(x), -0.001))]; edge.push(edge[0].clone());
    c('gold', tubeGeo(edge, () => 0.0013, seg(6, 4)));
  }
  // our O and C, small, in gold; the C stands wide open, or at this size the two read as a pair of rings
  const mark = (k: Kit, m: THREE.Matrix4, s: number, r: number, cell: Cell = 'gold') => { for (const sd of [-1, 1]) {
    const path = range(0, 1, seg(20, 12)).map((t) => { const p = (sd > 0 ? 0.31 : 0) * Math.PI + t * Math.PI * (sd > 0 ? 1.38 : 2); return v3((sd * 0.058 + (sd > 0 ? 0.006 : 0) - 0.048 * Math.cos(p) * (sd > 0 ? -1 : 1) - 0.009 * Math.sin(p)) * s, 0.033 * Math.sin(p) * s, 0); });
    c(cell, tubeGeo(path, () => r, seg(7, 5)), m, k);
  } };

  // ---------------------------------------------------------------- the wheel: midnight above, ivory below, two quilted spokes, a gold ring
  const wheel = new THREE.Group(); wheel.name = 'steering-wheel'; wheel.position.copy(WHEEL_AT); wheel.rotation.x = WHEEL_TILT; group.add(wheel);
  {
    // (the rim is the thin round one the hands close on, spec.ts THIN_RIM)
    const arc = (key: 'hide' | 'ivory' | Cell, a0: number, a1: number, n: number, grow = 0) => {
      const as = range(a0, a1, n), path = as.map((a) => v3(Math.cos(a) * RIM_R, Math.sin(a) * RIM_R, 0)), g = sweepGeo(path, as.map((a) => v3(Math.cos(a), Math.sin(a), 0)), as.map(() => v3(0, 0, 1)), () => THIN_RIM + grow, () => THIN_RIM + grow, seg(16, 9), { vScale: 0.13, around: 0.65 });
      if (key === 'hide' || key === 'ivory') wk.add(key, g); else c(key, g, null, wk);
    };
    const J = 0.3; arc('hide', -J + 0.02, Math.PI + J - 0.02, seg(60, 38)); arc('ivory', Math.PI + J + 0.02, Math.PI * 2 - J - 0.02, seg(48, 26));
    for (const a of [-J, Math.PI + J]) arc('gold', a - 0.024, a + 0.024, seg(4, 3), 0.0005);
    // the spokes: a broad soft wing each side, in one with the cushion
    const { x0: X0, half, yc, th } = SPOKES;
    const wx = range(-X0, X0, seg(60, 34)), e = 0.62, sect = (x: number, a: number, k = 1) => { const ca = Math.cos(a), sa = Math.sin(a); return v3(x, yc(x) + Math.sign(ca) * Math.abs(ca) ** e * half(x) * k, -0.004 + Math.sign(sa) * Math.abs(sa) ** e * th(x) * k); };
    wk.add('quilt', gridGeo(wx.map((x) => range(0.06, Math.PI - 0.06, seg(16, 10)).map((a) => sect(x, a))), { flip: true })); wk.add('hide', gridGeo(wx.map((x) => range(Math.PI - 0.06, Math.PI * 2 + 0.06, seg(8, 6)).map((a) => sect(x, a))), { flip: true, uScale: 0.13, vScale: 0.13 }));
    for (const s of [0, Math.PI]) c('gold', tubeGeo(wx.slice(1, -1).map((x) => sect(x, s, 1.0)), () => 0.0013, seg(6, 4)), null, wk);
    // the hub: a smooth boss in a brushed gold ring, our mark in it
    const zf = 0.0105, at = mat(0, -0.008, zf);
    wk.add('hide', latheGeo([[0.0395, -0.006], [0.039, 0.0005], [0.034, 0.0032], [0.02, 0.0048], [0, 0.0053]], seg(44, 22), 'z', { flip: false }), at);
    c('gold', latheGeo([[0.0455, -0.006], [0.0455, 0.0012], [0.044, 0.0034], [0.0415, 0.0037], [0.0392, 0.0018], [0.0388, -0.004]], seg(52, 26), 'z', { flip: false }), at, wk);
    mark(wk, mat(0, -0.008, zf + 0.0047), 0.29, 0.0012);
    const cm = mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT); c('stone', new THREE.CylinderGeometry(0.018, 0.027, 0.24, seg(24, 12)).rotateX(Math.PI / 2), cm.clone().multiply(mat(0, -0.018, -0.135)));
    c('gold', new THREE.CylinderGeometry(0.0212, 0.0212, 0.004, seg(28, 14)).rotateX(Math.PI / 2), cm.clone().multiply(mat(0, -0.018, -0.075)));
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
  // ---------------------------------------------------------------- the doors: quilted above, an ivory rest, a pocket; a line over each
  const sill = (z: number) => lerp(SG.fb[1], SG.rb[1], clamp((z - SG.fb[0]) / (SG.rb[0] - SG.fb[0]), 0, 1)) - 0.004;
  for (const sd of [-1, 1] as const) {
    const K = sd < 0 ? dk : kit, L = sd < 0 ? dglow : glow, flip = sd > 0, X = (x: number) => sd * x, nu = seg(22, 12), nv = seg(9, 5), W = D - 0.002;
    const [clear, frit] = splitGrid(gridGeo(range(0, 1, nv).map((v) => range(0, 1, nu).map((u) => sgInner(u, v, sd))), { flip }), nv + 1, nu + 1, (i, j) => i === nv - 1 || j === 0 || j === nu - 1);
    K.add('sideGlass', clear); K.add('frit', frit);
    const zs = range(-0.94, 0.5, seg(30, 16)), arm = (z: number) => sstep(-0.66, -0.4, z) * (1 - sstep(0.28, 0.46, z)), YM = 0.838, AR = 0.67;
    const wx = (z: number, y: number) => W - 0.012 - (0.058 * arm(z)) * Math.exp(-(((y - AR) / 0.04) ** 4));
    const run = (ys: number[]) => (z: number) => ys.map((y) => [X(wx(z, y)), y] as [number, number]);
    K.add('suede', loftZ(zs, () => [[X(W + 0.002), 0.2], [X(W - 0.002), 0.36], [X(W - 0.008), 0.5], [X(W - 0.012), LINES.low - 0.004]], flip));
    K.add('hide', loftZ(zs, run(range(LINES.low + 0.004, AR - 0.03, 3)), flip)); K.add('ivory', loftZ(zs, run(range(AR - 0.03, AR + 0.05, seg(12, 8))), flip));
    K.add('quilt', loftZ(zs, run([LINES.door + 0.005, 0.79, YM - 0.004]), flip)); K.add('hide', loftZ(zs, run([AR + 0.05, LINES.door - 0.005]), flip));
    for (const y of [LINES.door, LINES.low]) c('dark', loftZ(zs, () => [[X(W - 0.012), y - 0.005], [X(W - 0.008), y - 0.003], [X(W - 0.008), y + 0.003], [X(W - 0.012), y + 0.005]], flip), null, K);
    c('gold', loftZ(zs, () => range(0, 1, 5).map((s) => { const a = lerp(-1.6, 1.6, s); return [X(W - 0.0125 - Math.cos(a) * 0.0036), YM + Math.sin(a) * 0.0036] as [number, number]; }), flip), null, K);
    K.add('suede', loftZ(zs, (z) => { const ys = sill(z), gx2 = body.canopyX(z, ys + 0.012) - 0.008; return [[X(W - 0.012), YM + 0.003], [X(W - 0.016), YM + 0.014], [X(W - 0.02), ys - 0.026], [X(W - 0.026), ys - 0.008], [X(Math.min(W - 0.034, gx2 + 0.004)), ys + 0.003], [X(gx2 - 0.002), ys + 0.006]]; }, flip));
    // the pull: a gold blade let into the quilting
    { const h = range(0, 1, seg(14, 8)).map((t) => { const z = lerp(-0.58, -0.4, t); return v3(X(wx(z, 0.79) - 0.002 - 0.017 * Math.sin(Math.PI * t) ** 0.6), 0.79, z); }); c('gold', sweepGeo(h, h.map(() => v3(1, 0, 0)), h.map(() => v3(0, 1, 0)), () => 0.0026, () => 0.0062, seg(8, 6), {}), null, K); }
    // the two lines: a core in the groove, and what falls on the hide over and under it. (The wash's corners stand where the
    // door's own do, along it and down the swell of the rest: between other corners it would cut into the ivory)
    const lz = zs.filter((z) => z > -0.72), at = (i: number) => 0.78 * (1 - i / (lz.length - 1)), core = [0.0055, 0.0024, -0.0024, -0.0055];
    const line = (y0: number, zone: Zone, k: number, under: number[]) => { const ys = [0.05, 0.026, 0.011, ...core].map((d) => y0 + d).concat(under).reverse(), fall = (d: number) => (d > 0.045 ? 0 : 0.42 * Math.exp(-d / 0.0135)); L.strip(lz.map((z) => ys.map((y) => (Math.abs(y - y0) < 0.003 ? v3(X(W - 0.0135), y, z) : v3(X(wx(z, y) - 0.0014), y, z)))), ys.map((y) => k * (Math.abs(y - y0) < 0.003 ? 1 : fall(Math.abs(y - y0)))), zone, at, () => sd); };
    line(LINES.door, 0, 1, range(AR + 0.05, AR - 0.03, seg(12, 8)).filter((y) => y > LINES.door - 0.055)); line(LINES.low, 1, 0.8, [-0.011, -0.026, -0.05].map((d) => LINES.low + d));
  }

  // ---------------------------------------------------------------- the bridge between the seats: an ivory rest, a smoked tray, gold edges
  const y0 = 0.47, yAt = (z: number) => y0 + 0.055 * sstep(-0.3, -0.6, z), wz = (z: number) => 0.088 + 0.02 * sstep(-0.35, -0.66, z), tz = range(-0.98, 0.42, seg(26, 14));
  {
    for (const sd of [-1, 1]) {
      kit.add('hide', loftZ(tz, (z) => { const y = yAt(z), w = wz(z); return ([[w - 0.028, y], [w - 0.014, y - 0.006], [w - 0.004, y - 0.022], [w, y - 0.045], [w + 0.001, y - 0.062]] as [number, number][]).map(([a, b]) => [sd * a, b] as [number, number]); }, sd < 0 ? false : true));
      kit.add('suede', loftZ(tz, (z) => { const y = yAt(z), w = wz(z) - 0.007; return ([[w, y - 0.072], [w - 0.003, y - 0.12], [w - 0.003, 0.12]] as [number, number][]).map(([a, b]) => [sd * a, b] as [number, number]); }, sd > 0));
      c('gold', tubeGeo(tz.map((z) => v3(sd * (wz(z) - 0.029), yAt(z) + 0.0004, z)), () => 0.0018, seg(6, 4)));
      // the line under its lip, and the wash down its side
      glow.strip(tz.map((z) => { const y = yAt(z), w = wz(z); return [[w + 0.0012, -0.05], [w + 0.0022, -0.0615], [w + 0.0004, -0.064], [w - 0.0025, -0.069], [w - 0.0055, -0.073], [w - 0.0085, -0.092], [w - 0.0085, -0.135]].map(([a, b]) => v3(sd * a, y + b, z)); }), [0, 0.3, 1, 1, 0.34, 0.12, 0].map((v) => v * 0.9), 1, (i) => 0.72 * (1 - i / (tz.length - 1)) + 0.1, () => 0);
    }
    const top = (z0: number, z1: number, key: 'ivory' | 'hide', lift: number) => { const l = range(z0, z1, seg(14, 8)); kit.add(key, loftZ(l, (z) => { const y = yAt(z) + lift * Math.min(1, Math.min(z - z0, z1 - z) / 0.02) ** 0.5, w = wz(z) - 0.03; return [[-w, y - 0.004 - lift * 0.4], [-w * 0.8, y], [0, y + 0.002], [w * 0.8, y], [w, y - 0.004 - lift * 0.4]]; }, true)); };
    top(-0.98, -0.27, 'hide', 0); top(-0.05, 0.42, 'ivory', 0.014);
    // the smoked tray, a gold dial that has nothing to say left out: only its rim
    const tray = roundRect(0.106, 0.2, 0.018), ring = tray.getPoints(6), tm = mat(0, y0 + 0.0012, -0.16, -Math.PI / 2); ring.push(ring[0].clone()); c('smoke', new THREE.ShapeGeometry(tray, 6), tm); c('gold', tubeGeo(ring.map((p) => v3(p.x, p.y, 0.0006)), () => 0.0014, 5), tm);
    mark(kit, mat(0, y0 + 0.0022, -0.16, -Math.PI / 2), 0.36, 0.0011);
  }
  // ---------------------------------------------------------------- behind the seats, the seats
  {
    const z = 0.565, pts: [number, number][] = [[D, 0.2], [D, sill(z) - 0.01], ...range(body.canopyX(z, sill(z)) - 0.01, 0, 14).map((a) => [a, body.top(z, a) - 0.035] as [number, number])];
    const sh = new THREE.Shape([...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y))), hole = roundRect(1.0, 0.235, 0.06, 0, 1.068); sh.holes.push(hole);
    const put = (key: string, g: THREE.BufferGeometry, dz: number) => { g.rotateY(Math.PI); g.translate(0, 0, z + dz); kit.add(key, g, null, 0.12); };
    put('suede', new THREE.ShapeGeometry(sh, 4), 0); put('sideGlass', new THREE.ShapeGeometry(hole, 4), 0.006);
    const ring = new THREE.Shape(roundRect(1.032, 0.267, 0.074, 0, 1.068).getPoints(6)); ring.holes.push(new THREE.Path(hole.getPoints(6))); put('frit', new THREE.ShapeGeometry(ring, 4), -0.002);
  }
  for (const cx of [-0.37, 0.37]) {
    // ivory armchairs: broad upright flutes between soft bolsters, a cushion for the head
    const us = range(-0.265, 0.265, seg(40, 14)), form = (u: number) => { const a = Math.abs(u); return a > 0.17 ? 0.065 * Math.sin(Math.PI * clamp((a - 0.17) / 0.1, 0, 1) * 0.85) - (a > 0.255 ? 3 * (a - 0.255) : 0) : 0.01 * Math.sqrt(Math.abs(Math.sin((u / 0.34 + 0.5) * Math.PI * 7))); };
    const up = v3(0, Math.cos(0.38), Math.sin(0.38)), fwd = v3(0, Math.sin(0.38), -Math.cos(0.38)), base = v3(cx, 0.3, 0.28);
    const cush = range(-0.2, 0.28, seg(12, 7)).map((z) => { const f = sstep(-0.2, -0.12, z); return us.map((u) => v3(cx + u, 0.25 + 0.06 * f + form(u) * f, z)); });
    const back = range(0, 0.8, seg(16, 9)).map((h) => { const hd = sstep(0.52, 0.6, h); return us.map((u) => base.clone().addScaledVector(up, h).add(v3(u * (1 - 0.42 * hd), 0, 0)).addScaledVector(fwd, form(u) * (1 - 0.6 * hd) + 0.02 * Math.sin(Math.PI * h / 0.8))); });
    for (const g of [cush, back]) kit.add('ivory', gridGeo(g, { flip: true }), null, 0.12);
    kit.add('ivory', rbox(0.53, 0.14, 0.06, 0.025), mat(cx, 0.22, -0.2), 0.12);
    kit.add('hide', gridGeo(back.map((r) => [0, 0.25, 0.5, 0.75, 1].map((q) => r[Math.round(q * (us.length - 1))].clone().addScaledVector(fwd, -0.09)))), null, 0.12);
  }
  kit.add('carpet', new THREE.PlaneGeometry(1.74, 1.6).rotateX(-Math.PI / 2).translate(0, FLOOR, -0.25)); kit.add('carpet', new THREE.PlaneGeometry(1.74, 0.42).rotateX(-0.85).translate(0, FLOOR + 0.15, -1.12));
  // the footwell's sides ahead of the doors: without them the road showed through at the corner
  for (const sd of [-1, 1]) kit.add('suede', loftZ(range(-1.36, -0.9, 4), () => [0.16, 0.34, 0.52, 0.74].map((y) => [sd * (D - 0.003), y] as [number, number]), sd > 0));
  for (const cx of [-0.44, 0.44]) {   // a quilted mat bound in ivory, and light on the wool round it
    const W = 0.5, L = 0.56, s = roundRect(W, L, 0.05), e = s.getPoints(seg(8, 5)); e.push(e[0].clone()); const m = mat(cx, FLOOR + 0.007, -0.55, -Math.PI / 2), g = new THREE.ShapeGeometry(s, 6), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6);
    kit.add('quilt', g, m); kit.add('ivory', tubeGeo(e.map((p) => v3(p.x, p.y, 0)), () => 0.0042, seg(7, 4)), m);
    const ring = (d: number, y: number) => { const r = roundRect(W + 2 * d, L + 2 * d, 0.05 + d).getPoints(seg(8, 5)); r.push(r[0].clone()); return r.map((p) => v3(p.x, p.y, y).applyMatrix4(m)); }, rs = [ring(0.003, -0.0015), ring(0.0085, -0.004), ring(0.02, -0.0045), ring(0.05, -0.005)];
    glow.strip(rs[0].map((_, i) => rs.map((r) => r[i])), [0.62, 0.5, 0.15, 0], 1, (i) => 0.45 - 0.4 * (rs[0][i].z + 0.55) / 0.28, () => 0, true);
  }
  for (const [x, w] of [[-0.075, 0.1], [0.072, 0.062]] as const) {   // two pedals, gold-edged slabs on slim stems
    const pm = mat(DX + x, FLOOR + 0.09, -0.93, -0.66); c('goldDark', rbox(w, 0.13, 0.009, 0.004), pm);
    for (const i of [-1, 0, 1]) c('rubber', rbox(w * 0.76, 0.024, 0.003, 0.0014), pm.clone().multiply(mat(0, i * 0.036, 0.0052)));
    c('stone', new THREE.CylinderGeometry(0.006, 0.008, 1, 7), between(v3(DX + x, FLOOR + 0.11, -0.95), v3(DX + x, 0.5, -1.0)));
  }

  // ---------------------------------------------------------------- the mirrors: smoked shells with a fine gold edge
  const mirrors: CarMirror[] = [];
  const mount = wsPoint(live ? -0.36 : -0.05, 0.935, -0.008), inward = body.topNormal(mount.x, mount.z).negate(), mb = mount.clone().addScaledVector(inward, 0.03).add(v3(0, -0.034, 0.012));
  const nrm = EYE.clone().sub(mb).normalize().add((live ? v3(0, mb.y - 30 * Math.tan(2.5 * Math.PI / 180), 30) : v3(0, 0.75, 2.3)).sub(mb).normalize()).normalize();
  {
    const look = new THREE.Object3D(); look.position.copy(mb); look.lookAt(mb.clone().add(nrm)); look.updateMatrix();
    c('smoke', extrude(roundRect(0.258, 0.068, 0.0225), 0.02, 0.006, 8).translate(0, 0, -0.0215), look.matrix);
    c('gold', extrude(roundRect(0.256, 0.066, 0.0215), 0.003, 0.0008, 8).translate(0, 0, -0.0026), look.matrix);
    c('smoke', new THREE.CylinderGeometry(0.005, 0.006, 1, 10), between(mount, mb.clone().addScaledVector(nrm, -0.02)));
    if (!live) kit.add('mirrorDim', new THREE.ShapeGeometry(roundRect(0.248, 0.058, 0.018), 8), look.matrix.clone().multiply(mat(0, 0, 0.0007)));
    else {
      const rv = new CarMirror(0.244, 0.054, { res: high ? [512, 128] : [192, 48], tint: 0xc4c4c4, every: 2, phase: 0, far: 400 });
      rv.position.copy(mb).addScaledVector(nrm, 0.0009); rv.lookAt(rv.position.clone().add(nrm)); rv.name = 'rear-view-mirror'; group.add(rv); mirrors.push(rv);
    }
  }

  // ---------------------------------------------------------------- the light under the screen, over it, and the stars
  {
    const LX = D - 0.03, lx = range(-LX, LX, seg(96, 56)), at = (i: number) => 1 - 0.2 * Math.min(1, Math.abs(lx[i] - DX) / (lx[i] < DX ? LX + DX : LX - DX)), side = (i: number) => Math.sign(lx[i] - DX) * sstep(0.2, 0.3, Math.abs(lx[i] - DX)), [ly, lz] = LINES.dash;
    const p = (x: number, y: number, z: number) => v3(x, y, z + bow(x, D));
    glow.strip(lx.map((x) => [p(x, 0.7225, lz - 0.0145), p(x, ly - 0.0024, lz - 0.0075), p(x, ly - 0.0028, lz - 0.005), p(x, ly - 0.0032, lz + 0.001), p(x, 0.7198, lz + 0.0035), p(x, 0.7197, lz + 0.013), p(x, 0.7188, lz + 0.03), p(x, 0.7144, lz + 0.0395), p(x, 0.7065, lz + 0.0425)]), [0.3, 0.6, 1, 1, 0.5, 0.26, 0.15, 0.08, 0.02], 0, at, side);
    // (behind the glass: it shows over its upper edge, on the suede)
    glow.strip(lx.map((x) => { const w = bow(x, D); return [v3(x, 0.8697, -0.775 + w), v3(x, 0.8699, -0.795 + w), v3(x, 0.8689, -0.83 + w * 0.85), v3(x, 0.8634, -0.9 + w * 0.5)]; }), [0.62, 0.42, 0.13, 0], 0, at, side);
    glow.strip(lx.map((x) => [onScreen(x, H2 + 0.0004, -0.007), onScreen(x, H2 + 0.0019, -0.003), onScreen(x, H2 + 0.0004, 0.0006)]), [0.7, 0.32, 0], 0, at, side);   // (its lit edge)
  }
  {
    // the ceiling: on the lining, and on the visors where they lie under it. A few are larger, a few gold, a few blue
    let seed = 20261227; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = seg(540, 400);
    const visor = (x: number, z: number) => { const sd = Math.sign(x) || 1, xc = sd * 0.4, z0 = wsXZ(sd * 0.5, 1)[1] + 0.045, z1 = z0 + 0.165; if (Math.abs(x - xc) > 0.186 || z < z0 + 0.006 || z > z1 + 0.012) return 9; const ya = body.top(z0, 0.4) - 0.034, yb = body.top(z1, 0.4) - 0.034; return lerp(ya, yb, (z - z0) / (z1 - z0)) - 0.0135; };
    for (let i = 0; i < n; i++) {
      const s = rnd() * 2 - 1, zf = wsXZ(clamp(s, -1, 1), 1)[1] + 0.035, z = lerp(zf, 0.22, Math.pow(rnd(), 2.3)), x = s * (Math.abs(sgPoint(clamp((z - SG.ft[0]) / (SG.rt[0] - SG.ft[0]), 0, 1), 1, 1).x) - 0.05);
      const y = Math.min(body.top(z, Math.abs(x)) - 0.0305, visor(x, z)), dz = (body.top(z + 0.02, Math.abs(x)) - body.top(z - 0.02, Math.abs(x))) / 0.04, big = rnd() ** 5, tint = rnd();
      glow.star(v3(x, y, z), v3(1, 0, 0), v3(0, dz, 1).normalize(), 0.0011 + 0.0014 * big, 0.35 + 0.75 * rnd() + 0.6 * big, tint < 0.16 ? 1 : tint < 0.3 ? -1 : 0, rnd() * Math.PI * 2);
    }
  }

  // ---------------------------------------------------------------- build
  kit.build(use, group, { shadow: (k) => k === 'suede' });
  const door = new THREE.Group(); door.name = 'cockpit-door'; group.add(door); dk.build(use, door, { shadow: (k) => k === 'quilt' });
  wk.build(use, wheel, {});
  group.add(glow.build(use.light, 'light-lines')); door.add(dglow.build(use.light, 'door-lines'));
  if (live) {
    const { p, q } = mirrorGlassPlacement(-1, 0.0052), dm = new CarMirror(MIRROR.glass[0], MIRROR.glass[1], { res: high ? [256, 112] : [128, 56], tint: 0xc9ccd2, every: 2, phase: 1, dim: 0.35, far: 400 });
    dm.position.copy(p); dm.quaternion.copy(q); dm.name = 'door-mirror-left'; door.add(dm); mirrors.push(dm);
  }
  for (const k of ['glass', 'sideGlass']) for (const g of [group, door]) { const m = g.children.find((x) => x.name === k); if (m) { m.renderOrder = 2; m.castShadow = false; } }
  { const w = group.getObjectByName('glass'); if (w) w.name = 'windscreen'; }

  // ---------------------------------------------------------------- the screen's cards: each lies along the curve, a hair off the glass
  const CARDS = { d0: 1, d1: 1, d2: 1, revs: 4, gear: 3, radio: 4, beat: 3, way: 4, hour: 4 } as const; type Card = keyof typeof CARDS;
  const first = {} as Record<Card, number>, cols = Object.entries(CARDS); let nv = 0; const ci: number[] = [];
  for (const [k, n] of cols) { first[k as Card] = nv; for (let i = 0; i < n; i++) { const a = nv + i * 2; ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } nv += (n + 1) * 2; }
  const cg = new THREE.BufferGeometry(), cp = new Float32Array(nv * 3), cu = new Float32Array(nv * 2), cc = new Float32Array(nv * 3).fill(1), cluster = new THREE.Mesh(cg, use.cluster);
  cg.setAttribute('position', new THREE.BufferAttribute(cp, 3).setUsage(THREE.DynamicDrawUsage)); cg.setAttribute('uv', new THREE.BufferAttribute(cu, 2).setUsage(THREE.DynamicDrawUsage)); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3).setUsage(THREE.DynamicDrawUsage)); cg.setIndex(ci);
  cluster.name = 'cluster'; cluster.renderOrder = 4; cluster.frustumCulled = false; cluster.userData.noAO = true; group.add(cluster);
  /** place a card: its middle x and height on the glass, its size, its corner of the sheet */
  const card = (k: Card, x: number, q: number, w: number, h: number, [u0, v0, u1, v1]: readonly number[]) => {
    const n = CARDS[k], a = first[k];
    for (let i = 0; i <= n; i++) for (let j = 0; j < 2; j++) { const s = i / n, o2 = a + i * 2 + j, pt = onScreen(x + (s - 0.5) * w, q + (0.5 - j) * h, 0.0012); pt.toArray(cp, o2 * 3); cu[o2 * 2] = lerp(u0, u1, s) / SHEET.w; cu[o2 * 2 + 1] = 1 - (j ? v1 : v0) / SHEET.h; }
    cg.attributes.position.needsUpdate = true; cg.attributes.uv.needsUpdate = true;
  };
  const tintCard = (k: Card, r: number, g: number, b: number) => { const a = first[k] * 3; if (cc[a] === r && cc[a + 1] === g && cc[a + 2] === b) return; for (let i = 0; i < (CARDS[k] + 1) * 2; i++) { cc[a + i * 3] = r; cc[a + i * 3 + 1] = g; cc[a + i * 3 + 2] = b; } cg.attributes.color.needsUpdate = true; };
  for (const k of ['radio', 'way', 'hour'] as const) card(k, PARTS[k].x, PARTS[k].up, PARTS[k].w, PARTS[k].h, SHEET[k]);
  card('gear', DX, PARTS.gear.up, PARTS.gear.w, PARTS.gear.h, SHEET.gear);

  // ---------------------------------------------------------------- what it reads
  const dash = dashReadout() as DashReadout & { near?: number; beat?: number };
  const now = { night: 0, heat: 0, close: 0, stop: 0, beat: 0, amber: 0, revs: 0, side: 0, hour: 12 }, A = [0, 0, 0], B2 = [0, 0, 0], tint = new THREE.Color();
  let told = false, still = false, firstRun = true, wakeT = 99, runT = 99, stood = 0, t = 0, beatT = 0, station = -1, day = 1, winT = 1, speedShown = '', revsShown = -1, beatShown = -1, puffs = 0;
  const say = () => {
    const r = dash, sp = String(Math.min(999, Math.round(Math.abs(r.mph)))), low = !r.tcs && !r.abs ? 'TC AND ABS OFF' : !r.tcs ? 'TC OFF' : !r.abs ? 'ABS OFF' : r.gear === 'R' ? 'REVERSE' : '', unit = low || 'MPH';
    if (sp !== speedShown) { speedShown = sp; const px = PARTS.digit / 122, w = SHEET.cell * px, h = SHEET.digits * px, x0 = DX - (sp.length - 1) / 2 * PARTS.step; (['d0', 'd1', 'd2'] as const).forEach((k, i) => { const n = i < sp.length ? +sp[i] : -1; card(k, x0 + Math.max(0, n < 0 ? 0 : i) * PARTS.step, PARTS.up, n < 0 ? 0 : w, n < 0 ? 0 : h, n < 0 ? [0, 0, 0, 0] : [n * SHEET.cell, 0, (n + 1) * SHEET.cell, SHEET.digits]); }); }
    page.put('gear', unit, (_g, w, h, put) => { if (low) put(low, w / 2, h * 0.76, 66, low === 'REVERSE' ? CREAM : '#ffb347', 600, 'center'); else put('MPH', w / 2, h * 0.8, 62, DIM, 500, 'center'); });
    const on = !!r.station; page.put('radio', on ? `${r.call} ${r.station!.toFixed(1)}` : 'Radio off', (_g, w, _h, put) => { if (on) { put(r.call || 'FM', w / 2, 58, 46, GOLD, 600, 'center'); put(r.station!.toFixed(1), w / 2, 160, 112, CREAM, 300, 'center'); } else put('Radio off', w / 2, 128, 56, DIM, 400, 'center'); });
    const go = !!r.turn, to = r.navTo || r.dest || '', mi = go ? miles(r.nextMi) : '';
    page.put('way', go ? `${r.turn} ${mi} ${to}` : r.road || 'No route', (g, w, h, put) => {
      if (go) {
        g.strokeStyle = GOLD; g.lineWidth = 17; g.beginPath(); const s = r.turn === 'left' ? -1 : r.turn === 'right' ? 1 : 0, x = 56;
        if (!s) { g.moveTo(x, 118); g.lineTo(x, 26); g.moveTo(x - 30, 56); g.lineTo(x, 26); g.lineTo(x + 30, 56); } else { const a = x - s * 24; g.moveTo(a, 120); g.lineTo(a, 78); g.quadraticCurveTo(a, 50, a + s * 28, 50); g.lineTo(a + s * 58, 50); g.moveTo(a + s * 32, 22); g.lineTo(a + s * 60, 50); g.lineTo(a + s * 32, 78); } g.stroke();
        put(mi, 116, 102, 76, CREAM, 400, 'left', w - 122); put(to, w / 2, 186, 46, DIM, 500, 'center');
      } else {
        // no route: the road you are on, running ahead
        g.strokeStyle = GOLD; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2 - 74, 128); g.lineTo(w / 2 - 15, 18); g.moveTo(w / 2 + 74, 128); g.lineTo(w / 2 + 15, 18); g.stroke(); g.strokeStyle = CREAM; g.setLineDash([26, 20]); g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 128); g.lineTo(w / 2, 24); g.stroke(); g.setLineDash([]);
        put(r.road || 'No route', w / 2, 194, 56, CREAM, 500, 'center');
      } void h;
    });
    const temp = r.tempF ? `${Math.round(r.tempF)}°F` : '', trip = `${Math.max(0, r.tripMi).toFixed(1)} mi`;
    page.put('hour', `${r.clock} ${temp} ${trip}`, (_g, w, _h, put) => { put(r.clock.replace(/\s?[AP]M/i, ''), w / 2, 112, 108, CREAM, 300, 'center'); put([temp, trip].filter(Boolean).join('  ·  '), w / 2, 188, 58, GOLD, 500, 'center'); });
  };
  const bars = () => {
    // (by day the words are brighter than the sheet: under Ultra's exposure they read grey)
    const ink = 1 + Math.round(6 * (1 - now.night)) / 15; for (const k of ['d0', 'd1', 'd2', 'gear', 'radio', 'way', 'hour'] as const) tintCard(k, ink, ink, ink);
    const f = Math.round(clamp(now.revs, 0, 1) * 200) / 200, W = PARTS.bar.w; if (f !== revsShown) { revsShown = f; card('revs', DX, PARTS.bar.up, W * f, PARTS.bar.h, SHEET.white); }
    if (dash.redline) tintCard('revs', 1, 0.06, 0.03); else tintCard('revs', 0.82, 0.5, 0.2);
    // the radio's own line: it opens on each beat
    const b = Math.round((dash.station ? 0.3 + 0.7 * now.beat : 0) * 40) / 40; if (b !== beatShown) { beatShown = b; card('beat', PARTS.radio.x, -0.0345, 0.1 * b, 0.0024, SHEET.white); } tintCard('beat', A[0] * 0.9 + 0.1, A[1] * 0.9 + 0.1, A[2] * 0.9 + 0.1);
  };
  const follow = (dt: number, snap: boolean) => {
    const to = (k: 'night' | 'heat' | 'close' | 'stop' | 'revs', v: number, r: number) => { now[k] = snap ? v : damp(now[k], v, r, dt); if (Math.abs(now[k] - v) < 4e-4) now[k] = v; };
    const heat = clamp(dash.heat ?? 0, 0, 5), hi = Math.floor(heat), sh = HEAT.share; to('heat', lerp(sh[hi], sh[Math.min(5, hi + 1)], heat - hi), 2.2);
    to('close', heat > 0 && (dash.near ?? -1) >= 0 ? 1 - sstep(15, 170, dash.near!) : 0, 3); to('night', 1 - sstep(0.12, 0.95, day), 5); to('revs', dash.rpmFrac, 14); dash.redline = dash.rpmFrac >= 0.88;
    const v = Math.abs(dash.mph); if (v < 1) stood += dt; else { if (stood > 0.4 && v > 2.5 && (dash.gy ?? 0) > 0.08 && dash.gear !== 'R') { if (!still) { runT = 0; puffs++; } stood = 0; } else if (v > 4) stood = 0; }
    to('stop', v < 1 && stood > 0.5 ? 1 : 0, 1.6); if (runT < RUN) runT += dt;
    // the music: the radio's own place in it, or its station's tempo from the moment it came on
    const f = dash.station ?? 0; if (f !== station) { station = f; beatT = 0; } const bpm = f ? STATIONS.find((s) => Math.abs(+s.freq - f) < 0.05)?.bpm ?? 0 : 0; beatT += dt * bpm / 60;
    const pos = dash.beat ?? beatT, step = bpm / 60 > BEAT_MAX ? 2 : 1, ph = pos / step - Math.floor(pos / step); now.beat = f && bpm && !still ? sstep(0, 0.09, ph) * Math.exp(-3.4 * ph) * 1.3 : 0;
    const side = Math.sign(dash.signal ?? 0), lit = !!side && !!dash.blink; if (lit) now.side = side; now.amber = snap ? +lit : lit ? Math.min(1, now.amber + dt * 14) : Math.max(0, now.amber - dt * 7);
    const h = hourOf(dash.clock); if (h >= 0) { let d = h - now.hour; if (d > 12) d -= 24; if (d < -12) d += 24; now.hour = snap || !told || Math.abs(d) < 0.02 ? h : (now.hour + d * (1 - Math.exp(-1.5 * dt)) + 24) % 24; told = true; }
  };
  const rgb = [0, 0, 0];
  const paint = () => {
    const n = now.night, up = wakeT < WAKE ? wakeT / WAKE : 1, breath = now.stop && !still ? 1 - 0.42 * now.stop * (0.5 - 0.5 * Math.cos(t * Math.PI * 2 / BREATH)) : 1, pulse = still ? 1 : 1 - 0.2 * now.heat ** 3 * (0.5 - 0.5 * Math.cos(t * Math.PI * 1.7));
    colorsAt(now.hour, A, B2); const cool = sstep(0.5, 1, now.heat); for (let i = 0; i < 3; i++) { A[i] = lerp(A[i], HEAT.red[i], now.heat); B2[i] = lerp(lerp(B2[i], HEAT.red[i], Math.min(1, now.heat * 1.4)), HEAT.blue[i], cool); }
    const lift = lerp(0.2, 1, n) * breath * pulse * (1 + 0.3 * now.close), la = lift * (1 + 0.28 * now.beat), lb = lift * (1 + 0.75 * now.beat) * 0.85, run = runT < RUN ? runT / RUN : -1, tw = still ? 0 : Math.round(t * 12) / 12, star = sstep(0.35, 1, n) * sstep(0.55, 1, up);
    const key = [n, up, breath, pulse, la, lb, run, now.amber * now.side, star > 0 ? tw : 0, ...A, ...B2].map((v) => v.toFixed(3)).join();
    for (const L of [glow, dglow]) {
      if (L.key === key) continue; L.key = key; const attr = L.mesh.geometry.attributes.color as THREE.BufferAttribute, C = attr.array as Float32Array;
      for (const s of L.col) {
        if (s.zone === 2) { const v = star * (0.72 + 0.28 * Math.sin(tw * (0.7 + 0.5 * Math.abs(Math.sin(s.ph * 7))) + s.ph)); rgb[0] = v * (s.at < 0 ? 0.55 : 1); rgb[1] = v * (s.at > 0 ? 0.66 : s.at < 0 ? 0.75 : 0.9); rgb[2] = v * (s.at > 0 ? 0.3 : s.at < 0 ? 1 : 0.78); }
        else {
          const c0 = s.zone ? B2 : A; let v = s.zone ? lb : la;
          if (up < 1) { const f = sstep(0, 0.8, up) * 1.25, d = 1 - s.at; v *= sstep(d - 0.02, d + 0.25, f); }
          // a launch: two soft fronts, one behind the other, from the back of the doors to the screen
          let w = 0; if (run >= 0) for (const lag of [0, 0.36]) { const f = (run - lag) / 0.6 * 1.3 - 0.15; w += Math.exp(-(((s.at - f) / 0.11) ** 2)); } if (w) v = v * (1 - 0.3 * Math.sin(Math.PI * Math.min(1, run))) + w * lerp(0.35, 0.9, n);
          for (let i = 0; i < 3; i++) rgb[i] = v * lerp(c0[i], 1, Math.min(0.35, w * 0.35));
          const am = s.side && Math.sign(s.side) === now.side ? now.amber * Math.abs(s.side) * (s.zone ? 0 : 1) : 0; if (am > 0.004) for (let i = 0; i < 3; i++) rgb[i] = lerp(rgb[i], AMBER[i] * lerp(0.75, 1.1, n), am);
        }
        for (let j = 0; j < s.n; j++) { const o3 = (s.a + j) * 3, k = L.k[s.a + j]; C[o3] = rgb[0] * k; C[o3 + 1] = rgb[1] * k; C[o3 + 2] = rgb[2] * k; }
      }
      attr.needsUpdate = true;
    }
    const w = n * sstep(0.1, 1, up); GLOW.uMonA.value.set(A[0], A[1], A[2]).multiplyScalar(la * w * 3); GLOW.uMonB.value.set(B2[0], B2[1], B2[2]).multiplyScalar(lb * w * 2.4);
    tint.setRGB(A[0] * 0.6 + B2[0] * 0.4 + 0.12, A[1] * 0.6 + B2[1] * 0.4 + 0.1, A[2] * 0.6 + B2[2] * 0.4 + 0.1).multiplyScalar(0.34 * breath * Math.max(0.2, up));
  };
  const setHour = (k: number) => { day = k; };
  const setInstruments = (s: MonarchReadout) => { Object.assign(dash, s); };
  const update = (dt: number, held = false) => {
    if (held && !firstRun) { say(); return; }   // paused: the light stands where it was; the radio can still be tuned
    t += dt; if (wakeT < WAKE) wakeT += dt;
    follow(dt, firstRun); firstRun = false; if (!group.visible) return;
    paint(); bars(); if ((winT += dt) >= 1 / 15) { winT = 0; say(); }
  };
  const wake = (reduced = false) => { still = reduced; wakeT = reduced ? 99 : 0; if (reduced) runT = 99; };
  say(); follow(0, true); paint(); bars();

  group.userData.materials = { ...use, alu: use.trim };   // (PlayerCar.trimMaterials: Ultra's probe lights the fittings)
  group.userData.cabinFillAt = v3(DX + 0.1, 0.82, -0.62);
  group.userData.cabinFill = CABIN_FILL_NIGHT; group.userData.cabinTint = tint;
  group.userData.armsGlow = ARMS_GLOW;
  group.userData.cabinDay = CABIN_DAY_LEVEL; group.userData.cabinDayK = 0.7; group.userData.cabinOcc = 0.6;
  group.userData.dash = { main: page };
  /** (the suite) what it shows now, and the light's strips */
  group.userData.monarch = () => ({ speed: speedShown, words: { ...page.shown }, draws: page.draws, A: [...A], B: [...B2], runs: puffs, running: runT < RUN, waking: wakeT < WAKE, D: X1, lights: [glow, dglow], cards: first, ...now });
  cabinFill(group, new Set([use.frit]));
  return { group, wheel, update, setInstruments, setHour, wake, mirrors, door, rearView: { at: mb.clone(), normal: nrm.clone(), w: 0.258, h: 0.068 } };
}
