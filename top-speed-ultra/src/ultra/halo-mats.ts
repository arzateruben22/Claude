// The OC Halo's materials (halo.ts). As the OC Vespera's: everything solid is one material with a small palette of
// colour, roughness and metal, each part's uv set to its colour's cell, so the trim, the dark hull and the whole cabin are
// one draw call. The silver, the glass and the lights have their own.
import * as T from 'three';
import * as M from '../preview/car-mats';
import { drawOcMark } from '../preview/oc-mark';
import { withAO, type Kit } from '../preview/car-kit';

export type Cell = keyof typeof CELLS;
// sRGB, roughness, metal
const CELLS = {
  black: [0x050608, .14, 0], matt: [0x090a0c, .7, 0], graphite: [0x3d4149, .32, .8], hull: [0x3b4049, .25, .45], steel: [0x8f959e, .3, 1],
  bright: [0xeceff3, .1, 1], chrome: [0xe9ecef, .06, 1], mirror: [0xb9bfc6, .02, 1], champagne: [0xe6bf8a, .2, 1], champDark: [0x4a3826, .4, .6],
  rubyDark: [0x26040a, .16, 0], glassEdge: [0x5c7472, .12, .1], chamber: [0x07090d, .3, .2], chamberRed: [0x0c0306, .3, .2],
  // the cabin: matte white and pale grey, cream seats, one strip of bare metal
  white: [0xece9e2, .62, 0], pale: [0xc9c7c1, .7, 0], paleDark: [0x9a9892, .75, 0], cream: [0xe6d6b8, .52, 0], creamDark: [0xb39f7d, .6, 0], floor: [0x8b8780, .92, 0], alu: [0xc3c8ce, .3, 1],
} as const;
const NAMES = Object.keys(CELLS) as Cell[], N = 8;
/** file a part under the palette, all of it in one colour */
export function tone(k: Kit, cell: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null, key = 'trim') {
  if (!g) return;
  const i = NAMES.indexOf(cell), u = ((i % N) + .5) / N, v = (Math.floor(i / N) + .5) / N, n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) { uv[j * 2] = u; uv[j * 2 + 1] = v; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  k.add(key, g, m);
}
function palette() {
  const c = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  NAMES.forEach((k, i) => { const [hex, rough, metal] = CELLS[k]; c.set([hex >> 16, hex >> 8 & 255, hex & 255, 255], i * 4); r.set([255, Math.round(rough * 255), Math.round(metal * 255), 255], i * 4); });
  const mk = (d: Uint8Array, srgb: boolean) => { const t = new T.DataTexture(d, N, N); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(c, true), rm: mk(r, false) };
}
/** the lights' own map. Its bottom rows are a ramp (u 0 full .. 1 dark: the ring's spill onto its seat); the rest is the
 *  slow light: a low horizon, a fine bright line that bows in the middle over a wide haze, gone before the corners */
function lightMap() {
  const W = 256, H = 128, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), q = 2 * u - 1, t = (y / (H - 1) - .14) / .85, y0 = .3 + .16 * (1 - q * q);
    let k = u < .06 ? 1 : .5 * Math.max(0, 1 - (u - .06) / .94) ** 2.6;
    if (y / H >= .1) k = Math.max(0, 1 - q * q) ** 1.6 * (.75 * Math.exp(-(((t - y0) / .02) ** 2)) + .2 * Math.exp(-(((t - y0) / (t > y0 ? .2 : .06)) ** 2)));
    const j = (y * W + x) * 4, b = Math.round(255 * Math.min(1, k)); d[j] = d[j + 1] = d[j + 2] = b; d[j + 3] = 255;
  }
  const t = new T.DataTexture(d, W, H); t.magFilter = t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
/** the plate's sheet, whole */
export function plateUV(g: T.PlaneGeometry) { return g; }
function plateMap() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!, bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#eef0f2'); bg.addColorStop(1, '#d3d7dc'); g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#8d949d'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 116); drawOcMark(g, 186, 30, 140, 68, '#1b1e24');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export const SILVER = 0xd2d5db;
export type HaloMats = ReturnType<typeof make>;
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, p = palette(), L = lightMap();
  // (what burns behind the smoked panes is drawn after them, the slow light added on: the pane darkens the chamber, not the lamp)
  const lit = (name: string, behind = false, add = false) => Object.assign(new T.MeshBasicMaterial({ map: L, toneMapped: false, transparent: behind, depthWrite: !behind, blending: add ? T.AdditiveBlending : T.NormalBlending }), { name });
  return {
    paint: M.paint(SILVER, q, [], { key: 'halo', flake: .02, metal: .72, rough: .19, coatRough: .015, env: 1.15, night: .1 }),
    trim: withAO(Object.assign(new T.MeshStandardMaterial({ map: p.map, roughnessMap: p.rm, metalnessMap: p.rm, roughness: 1, metalness: 1 }), { name: 'halo-trim' })),
    print: Object.assign(new T.MeshStandardMaterial(typeof document !== 'undefined' ? { map: plateMap(), roughness: .4 } : { color: 0xe4e7ea }), { name: 'halo-plate' }),
    glass: M.glass('halo', .34, { env: .5 }), smoke: M.glass('halo-pane', .58, { env: .6 }),
    lights: { ring: lit('ring'), slow: lit('slow', true, true), head: lit('head', true), tail: lit('tail'), tailSlow: lit('tailSlow', true, true), brake: lit('brake', true), sig: lit('amber'), reverse: lit('reverse', true), lift: lit('lift') },
  };
}
const cache = new Map<boolean, HaloMats>();
export function haloMats(high: boolean) { let m = cache.get(high); if (!m) cache.set(high, m = make(high)); return m; }

/** what each lamp shows at each level (linear colour, over 1 is what the picture's bloom takes). `off`: parked and locked */
export type Level = 'off' | 'parked' | 'low' | 'high';
const ice: [number, number, number] = [.78, .93, 1], c = (rgb: [number, number, number], k: number) => new T.Color(rgb[0] * k, rgb[1] * k, rgb[2] * k);
export const LEVELS: Record<Level, Record<'ring' | 'slow' | 'head' | 'tail' | 'tailSlow', T.Color>> = {
  off: { ring: c(ice, .07), slow: c(ice, 0), head: c(ice, .16), tail: c([1, .06, .1], .09), tailSlow: c([1, .04, .08], 0) },
  parked: { ring: c(ice, .16), slow: c([.5, .8, 1], .1), head: c(ice, .16), tail: c([1, .06, .1], .17), tailSlow: c([1, .04, .08], .06) },
  low: { ring: c(ice, 2), slow: c([.3, .62, 1], .95), head: c([.95, .98, 1], 1.6), tail: c([1, .045, .085], 1.25), tailSlow: c([1, .03, .07], .6) },
  high: { ring: c(ice, 2.7), slow: c([.3, .62, 1], 1.1), head: c([1, 1, 1], 4), tail: c([1, .045, .085], 1.25), tailSlow: c([1, .03, .07], .6) },
};
export const LAMP = { brake: c([1, .06, .05], 3), brakeOff: c([1, .05, .08], .12), brakeTail: c([1, .034, .03], 3), amber: c([1, .27, .01], 1.5), reverse: c([.95, .98, 1], 1.9), lift: c([.3, .82, 1], 2.4) };

/** the light on the road under it: a soft pool under each well (additive, no light source) */
export function poolMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 }, tint: { value: new T.Color(.16, .62, 1) } },
    vertexShader: 'varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 st;uniform float k;uniform vec3 tint;void main(){float r=length(st),p=max(0.,1.-r),w=exp(-pow((r-.34)/.05,2.))*.35+exp(-pow((r-.55)/.05,2.))*.12;gl_FragColor=vec4(tint*k*(.75*p*p*p+w*p),1.);}' });
}
