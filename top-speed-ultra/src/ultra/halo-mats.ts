// The OC Halo's materials (halo.ts). As the OC Vespera's: everything solid is one material with a small palette of
// colour, roughness and metal, each part's uv set to its colour's cell, so the trim, the dark hull and the whole cabin are
// one draw call. The silver, the glass and the lights have their own.
import * as T from 'three';
import * as M from '../preview/car-mats';
import { drawOcMark } from '../preview/oc-mark';
import { curve, withAO, type Kit } from '../preview/car-kit';
import { MIRROR_PLANE } from '../game/anaheim/Mirror';

export type Cell = keyof typeof CELLS;
// sRGB, roughness, metal
const CELLS = {
  black: [0x050608, .14, 0], matt: [0x090a0c, .7, 0], graphite: [0x3d4149, .32, .8], hull: [0x3b4049, .25, .45], steel: [0x8f959e, .3, 1],
  bright: [0xeceff3, .1, 1], chrome: [0xe9ecef, .06, 1], mirror: [0xb9bfc6, .02, 1], champagne: [0xe6bf8a, .2, 1], champDark: [0x9a7648, .36, .8],
  rubyDark: [0x26040a, .16, 0], glassEdge: [0x5c7472, .12, .1], chamber: [0x07090d, .3, .2], chamberRed: [0x0c0306, .3, .2],
  // the cabin: matte white and pale grey, cream seats, one strip of bare metal
  white: [0xece9e2, .62, 0], pale: [0xc9c7c1, .7, 0], paleDark: [0x9a9892, .75, 0], cream: [0xe6d6b8, .52, 0], creamDark: [0xb39f7d, .6, 0], floor: [0x8b8780, .92, 0], alu: [0xc3c8ce, .3, 1],
  // the plate on the sill, brushed: as bright metal it burnt out in the day's sun, right under the eye getting out
  sill: [0x9ba0a6, .5, 1],
  // the mirrors' housings: painted silver, not chrome (a mirror of a dark street is dark)
  pod: [0xdcdfe4, .14, .72],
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
  // (the bright metals keep a little light of their own: a hair-thin champagne line mirroring a dark street draws black; the pale seats a trace of the cabin's light, so the room behind the glass is not a black hole at night)
  const e = new Uint8Array(N * N * 4); NAMES.forEach((k, i) => { const [hex] = CELLS[k], b = k === 'champagne' ? 1 : k === 'pod' ? .72 : k === 'bright' || k === 'chrome' ? .55 : k === 'cream' || k === 'pale' ? .6 : 0; e.set([(hex >> 16) * b, (hex >> 8 & 255) * b, (hex & 255) * b, 255], i * 4); });
  const mk = (d: Uint8Array, srgb: boolean) => { const t = new T.DataTexture(d, N, N); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(c, true), rm: mk(r, false), em: mk(e, true) };
}
/** the lights' own map. Its bottom rows are a ramp (u 0 full .. 1 dark: the ring's spill onto its seat); the rest is the
 *  slow light: a low horizon, a fine bright line that bows in the middle over a wide haze, gone before the corners */
function lightMap() {
  const W = 256, H = 128, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), q = 2 * u - 1, t = (y / (H - 1) - .14) / .85, y0 = .3 + .16 * (1 - q * q);
    let k = u < .06 ? 1 : Math.max(0, 1 - (u - .06) / .94) ** 2.2;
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
/** the champagne line along the shoulder, inlaid in the paint (car-mats.ts PaintInlay): its height along the car */
export const champY = curve([[-2.4, .722], [-1.9, .757], [-1.4, .776], [-.6, .765], [.2, .757], [1, .768], [1.6, .772], [2.1, .742], [2.4, .70]]);
const CHAMPAGNE = () => ({ y: Array.from({ length: 25 }, (_, i) => champY(-2.4 + i * .2)), w: .0055, z: [-2.19, -1.95, 1.98, 2.2] as [number, number, number, number], color: 0xe6bf8a });
export type HaloMats = ReturnType<typeof make>;
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, p = palette(), L = lightMap();
  // (what burns behind the smoked panes is drawn after them, the slow light added on: the pane darkens the chamber, not the
  // lamp. The offset marks it a decal: the Retro look puts any other additive film away, render/style.ts)
  const lit = (name: string, behind = false, add = false) => Object.assign(new T.MeshBasicMaterial({ map: L, toneMapped: false, transparent: behind, depthWrite: !behind, blending: add ? T.AdditiveBlending : T.NormalBlending, ...(add ? { polygonOffset: true, polygonOffsetUnits: -1 } : {}) }), { name });
  return {
    paint: M.paint(SILVER, q, [], { key: 'halo', flake: .03, metal: .72, rough: .19, coatRough: .015, env: 1.15, night: .1, liquid: true, inlay: CHAMPAGNE(), seam: q === 'high' ? .0045 : .006 }),
    // (retroAlbedo: Retro darkens a metal by 0.82, and this sheet's cloth with it; retroExact: its colours as they are, not stepped)
    trim: withAO(Object.assign(new T.MeshStandardMaterial({ map: p.map, roughnessMap: p.rm, metalnessMap: p.rm, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveMap: p.em, emissiveIntensity: .16 }), { name: 'halo-trim', userData: { parked: true, retroAlbedo: 1.22, retroExact: true } })),
    print: Object.assign(new T.MeshStandardMaterial(typeof document !== 'undefined' ? { map: plateMap(), roughness: .4 } : { color: 0xe4e7ea }), { name: 'halo-plate' }),
    glass: M.glass('halo', .6, { env: .5, liquid: true }), smoke: M.glass('halo-pane', .58, { env: .6, liquid: true }),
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

/** the body as the wet street's mirror sees it: a lamp in its own colour, or (null) the silver, darker below, a lit horizon
 *  along the shoulder. The mirror counts pale light for a tenth of a coloured one's and deepens every colour (StreetMesh): this pale blue comes back as steel.
 *  Alpha: 1 + the height above the road, as everything in that picture writes it */
export function mirrorMaterial(lamp: T.Color | null) {
  return new T.ShaderMaterial({ side: T.DoubleSide, fog: false, toneMapped: false, uniforms: { c: { value: lamp ?? new T.Color(.75, .94, 1.3) }, plane: MIRROR_PLANE },
    vertexShader: 'varying vec3 n, q;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 p=modelViewMatrix*vec4(position,1.);q=p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: `varying vec3 n, q;uniform vec3 c;uniform vec4 plane;void main(){vec3 k=c;${lamp ? 'float m=max(k.r,max(k.g,k.b));k=k*k/max(m,.01);' : 'float y=n.y/max(length(n),1e-4);float u=(y-.32)/.3;k*=.12+.9*exp(-u*u)+.35*smoothstep(.5,1.,y);'}gl_FragColor=vec4(k,1.+clamp(dot(vec4(q,1.),plane),0.,200.));}` });
}

/** the road under it, in one sheet: the body's soft shadow (tighter and darker the nearer the keel), the wells' pools of
 *  light with their ripples, and the four rings mirrored in the surface, sharp and bright when it is wet, a broad faint
 *  sheen when it is dry. Colour is added, alpha darkens (no light source). The camera's ray is bent up off the road and met
 *  with the wells' own height, so the mirrored rings sit where a mirror would show them from anywhere */
export function poolMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { k: { value: 1 }, wet: { value: .25 }, gap: { value: .185 }, shade: { value: 1 }, t: { value: 0 }, tint: { value: new T.Color(.13, .56, 1) } },
    vertexShader: 'varying vec2 p,g;varying vec3 eye;void main(){p=position.xz;g=mod((modelMatrix*vec4(position,1.)).xz-modelMatrix[3].xz,1e4)+mod(modelMatrix[3].xz,64.);eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p,g;varying vec3 eye;uniform float k,wet,gap,shade,t;uniform vec3 tint;
float h(vec2 q){q=fract(q*vec2(.1031,.1030));q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){
  vec2 b=abs(p)-vec2(.72,2.05);float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.2,s=.06+gap*1.5;
  float dark=(1.-smoothstep(-s,s*1.7,d))*mix(.9,.6,smoothstep(.03,.18,gap))*shade;
  // the road's own stones: the light catches their tops and misses the gaps between them. Each size of them goes quiet before it is smaller than a dot of the screen
  float px=max(length(dFdx(g)),length(dFdy(g))),a1=1.-smoothstep(.006,.02,px),a2=1.-smoothstep(.02,.07,px);
  float stone=1.+(n(g*95.)-.5)*1.5*a1+(n(g*31.)-.5)*.9*a2;stone=mix(stone,1.,.72*wet);
  // (a wet road is never flat: the film on it bends what it mirrors, slowly)
  vec2 bend=vec2(sin(g.y*9.+t*.9)+.6*sin(g.y*23.-t*1.3+g.x*5.),sin(g.x*11.-t*.8)+.6*sin(g.x*27.+t*1.1))*.016*wet;
  vec3 R=vec3(p.x,0.,p.y)-eye;R.y=abs(R.y);float len=length(R),up=max(R.y/len,.02);vec2 dir=normalize(R.xz+1e-5),hit=p+bend+R.xz/len*(.215/up);
  float fres=.05+.95*pow(1.-up,4.),glow=0.,mir=0.,core=0.;
  for(int i=0;i<4;i++){
    vec2 c=vec2(i<2?-.765:.765,(i==0||i==2)?-1.42:1.42);
    float r=length(p+bend*.8-c),f=max(0.,1.-r/1.45);
    float wave=.5+.5*sin(r*30.-t*2.6);wave*=wave*smoothstep(.16,.4,r)*(1.-smoothstep(.5,1.05,r));
    glow+=f*f*f*(.42+.34*mix(.12,1.,wet)*wave)+.46*exp(-r*r*9.);
    vec2 q=hit-c;float al=dot(q,dir),ac=dot(q,vec2(-dir.y,dir.x));
    // (the lit ring in the surface: a fine core in a soft halo that runs out both ways, longer toward you, with no edge anywhere)
    float e=length(vec2(ac,al*.6)),ring=abs(e-.172);
    float sharp=mix(.12,.03,wet);mir+=.62*exp(-ring*ring/(sharp*sharp))+.42*exp(-ring/(sharp*2.6))+.2*exp(-e*e*30.);
    core+=exp(-abs(ac)*mix(5.,8.,wet))*exp(-abs(al)*1.3);
  }
  vec3 c=tint*glow*mix(.62,.6,wet)*stone+vec3(.30,.80,1.)*(mir*mix(.1,1.55,wet)+core*mix(.03,.55,wet))*fres*mix(stone,1.,.5);
  vec2 edge=smoothstep(vec2(2.7,4.1),vec2(1.7,3.),abs(p));c*=k*edge.x*edge.y;
  gl_FragColor=vec4(c,dark);
  #include <colorspace_fragment>
}` });
}
