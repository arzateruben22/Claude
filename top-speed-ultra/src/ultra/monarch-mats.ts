// The OC Monarch's materials (monarch.ts). As the OC Halo's: everything solid is one material over a small palette of colour,
// roughness and metal, each part's uv set to its colour's cell, so trim, hull and cabin are one draw call. The obsidian
// paint, the smoked glass and the lights have their own.
import * as T from 'three';
import * as M from '../preview/car-mats';
import { drawOcMark } from '../preview/oc-mark';
import { withAO, type Kit } from '../preview/car-kit';
import { MIRROR_PLANE } from '../game/anaheim/Mirror';
import { PADS_XZ } from './monarch-parts';

export type Cell = keyof typeof CELLS;
// sRGB, roughness, metal, how much of its colour it keeps in the dark
const CELLS = {
  black: [0x07060a, .1, 0, 0], matt: [0x070609, .75, 0, 0], graphite: [0x2b2733, .34, .7, 0], hull: [0x1a1722, .3, .5, 0], stone: [0x170d25, .2, .2, .1], champagne: [0xe6b678, .32, 1, .5], stoneUp: [0x35294d, .3, .3, .42],
  blade: [0xe6b67c, .22, 1, .5], glow: [0xffb469, .6, 0, 1],
  gold: [0xf0c088, .22, 1, .75], goldSoft: [0xb98c55, .42, .9, .16], mirror: [0xb9bfc6, .02, 1, 0],
  leather: [0x1b1826, .56, 0, .4], leatherSoft: [0x2a2536, .7, 0, .4], ivory: [0xf0e0c4, .5, 0, 1], ivoryDeep: [0xc2ab86, .6, 0, 1], carpet: [0x15121c, .95, 0, .2], screen: [0x0a0a12, .12, 0, 0],
} as const;
// (the ivory keeps the colour of the warm lines over it, not its own white: a lit room behind smoked glass)
const LAMPLIGHT = [1, .84, .6];
const NAMES = Object.keys(CELLS) as Cell[], N = 5;
/** file a part under the palette, all of it in one colour */
export function tone(k: Kit, cell: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null, key = 'trim') {
  if (!g) return;
  const i = NAMES.indexOf(cell), u = ((i % N) + .5) / N, w = (Math.floor(i / N) + .5) / N, n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) { uv[j * 2] = u; uv[j * 2 + 1] = w; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); k.add(key, g, m);
}
function palette(high: boolean) {
  const c = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4), e = new Uint8Array(N * N * 4);
  NAMES.forEach((k, i) => { const [hex, own, metal, glow] = CELLS[k], rough = !high && k.startsWith('stone') ? .7 : own, q = [hex >> 16, hex >> 8 & 255, hex & 255]; c.set([...q, 255], i * 4); r.set([255, Math.round(rough * 255), Math.round(metal * 255), 255], i * 4); e.set([...q.map((x, j) => x * glow * (k.startsWith('ivory') ? LAMPLIGHT[j] : 1)), 255], i * 4); });
  const mk = (d: Uint8Array, srgb: boolean) => { const t = new T.DataTexture(d, N, N); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(c, true), rm: mk(r, false), em: mk(e, true) };
}
/** the lights' own ramp: u 0 full .. 1 dark, soft at the end (a tube's edge, a pool's rim) */
function ramp() { const W = 64, d = new Uint8Array(W * 4); for (let x = 0; x < W; x++) { const b = Math.round(255 * (x < 6 ? 1 : Math.max(0, 1 - (x - 6) / (W - 7)) ** 1.7)); d.set([b, b, b, 255], x * 4); } const t = new T.DataTexture(d, W, 1); t.magFilter = t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }
export function plateUV(g: T.PlaneGeometry) { return g; }
function plateMap() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d')!, bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#17131f'); bg.addColorStop(1, '#0c0a12'); g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#b98c55'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 116); drawOcMark(g, 186, 30, 140, 68, '#e2b06a');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** obsidian: near black where you look straight at it, a deep purple wherever it catches light (the metal under the clear coat) */
export const OBSIDIAN = 0x3d1549;
export type MonarchMats = ReturnType<typeof make>;
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, p = palette(high), L = ramp();
  const lit = (name: string) => Object.assign(new T.MeshBasicMaterial({ map: L, toneMapped: false }), { name });
  // (nearly black, and a mirror: the sky's edge and the road's stand in it. The reflection itself is a cool violet, so the purple
  //  is in the lights and along the edges that turn away and not over the whole panel)
  const obsidian = (key: string, lift = high ? .24 : .34, env = 1.1) => { const m = M.paint(OBSIDIAN, q, [], { key, flake: .03, metal: .3, rough: .1, coatRough: .012, env, night: .1, lift, seam: high ? .0045 : .006 }) as T.MeshPhysicalMaterial; m.ior = 1.72; m.specularColor.set(0xe9d9ff); m.userData.hdCoat = .12; return m; };
  return {
    paint: lacquer(obsidian('monarch')), parkedPaint: lacquer(obsidian('monarch-parked', high ? .28 : .2, high ? 1.1 : .4)),
    trim: satin(withAO(Object.assign(new T.MeshStandardMaterial({ map: p.map, roughnessMap: p.rm, metalnessMap: p.rm, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveMap: p.em, emissiveIntensity: .55 }), { name: 'monarch-trim', userData: { parked: true, retroAlbedo: 1.22, retroExact: true } }))),
    print: Object.assign(new T.MeshStandardMaterial(typeof document !== 'undefined' ? { map: plateMap(), roughness: .4 } : { color: 0x17131f }), { name: 'monarch-plate' }),
    glass: smoked(M.glass('monarch', .7, { env: .8 })),
    lights: { head: lit('head'), tail: lit('tail'), brake: lit('brake'), sig: lit('amber'), reverse: lit('reverse'), lift: lit('lift'), warm: lit('warm') },
  };
}
/** two of the palette's cells answer to where they are seen from: the champagne has a satin sheen that runs along it, warm after
 *  dark too, and the front's cut stones catch violet on the faces that look up and out. (The Retro looks have their own light) */
function satin(m: T.Material): T.Material {
  const own = m.onBeforeCompile, key = m.customProgramCacheKey, at = (c: Cell) => { const i = NAMES.indexOf(c); return `step( abs( vMapUv.x - ${(((i % N) + .5) / N).toFixed(3)} ) + abs( vMapUv.y - ${((Math.floor(i / N) + .5) / N).toFixed(3)} ), 0.05 )`; };
  m.customProgramCacheKey = () => key.call(m) + '-satin';
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.uDark = M.LIQUID;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef STANDARD
      {
        vec3 saN = inverseTransformDirection( normal, viewMatrix ), saR = reflect( - inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), saN );
        float saK = ( saR.y - 0.16 ) / 0.17, saS = exp( - saK * saK ), champ = ${at('champagne')}, stone = ${at('stone')};
        totalEmissiveRadiance *= mix( vec3( 1.0 ), mix( vec3( 0.95, 0.84, 0.70 ), vec3( 1.55, 1.12, 0.74 ), uDark ) * ( 0.5 + 1.5 * saS ), champ );
        totalEmissiveRadiance += stone * vec3( 0.085, 0.034, 0.175 ) * pow( max( 0.0, normal.y * 1.5 + normal.x * 0.9 ), 1.5 );
      }
      #endif`);
  };
  return m;
}
/** smoked glass: from outside you see the room, never what stands behind the car. The pane nearest you is dark (the windscreen
 *  less), and the ones on the far side, seen from within, are nearly black. (From the seat none of it is drawn) */
function smoked(m: T.Material): T.Material {
  const key = m.customProgramCacheKey; m.customProgramCacheKey = () => key.call(m) + '-smoked';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = vec2( uv.x, - normal.z );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = vPane.x < 0.0 ? 0.96 : mix( 0.72, 0.5, smoothstep( 0.3, 0.6, vPane.y ) );')
      .replace('#include <opaque_fragment>', 'outgoingLight = vPane.x < 0.0 ? outgoingLight * 0.12 + vec3( 0.0045, 0.0022, 0.0085 ) : outgoingLight;\n#include <opaque_fragment>');
  };
  return m;
}
/** 1 while the bonnet and the doors are drawn from the driver's seat (monarch.ts), else 0 */
export const FROM_SEAT = { value: 0 };
/** black lacquer after dark mirrors a street. The sky map alone leaves it blank there, so what stands round it is drawn from the
 *  ray: a thin bright horizon and long soft columns of lamps and signs over it, the same again, dimmer, in the wet road under
 *  it. They slide along the flank as it drives. Purple only where the light grazes. In the Retro looks a darker flat tone and
 *  one clean line of light where the shoulder turns. The drive and the walking pages have the same paint (LIQUID: how dark it
 *  is, Game.ts and lot.ts yourCar); by day it adds nothing */
function lacquer(m: T.Material): T.Material {
  const own = m.onBeforeCompile, key = m.customProgramCacheKey; m.customProgramCacheKey = () => key.call(m) + '-lacquer';
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.uDark = M.LIQUID; sh.uniforms.uSeat = FROM_SEAT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark, uSeat;').replace('#include <opaque_fragment>', `
      { // black-violet by day too (a blue sky made it navy), and one violet line down the front corner and along the shoulder
        float cy = vOP.y + 0.04 * smoothstep( 0.9, 2.3, - vOP.z );
        #ifdef STANDARD
        outgoingLight *= vec3( 0.86, 0.66, 0.84 );
        // (from the seat the eye runs nearly flat along the bonnet and the coat mirrors the whole sky: pale pink at sunset. The
        //  sky is held to a deep violet there, and the sun's own glint keeps its light)
        float seL = dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) );
        outgoingLight = mix( outgoingLight, mix( outgoingLight * vec3( 0.07, 0.05, 0.10 ) + seL * vec3( 0.135, 0.07, 0.255 ), outgoingLight, smoothstep( 1.1, 3.0, seL ) ), uSeat * ( 1.0 - uDark ) );
        #endif
        // (the narrow edges round the nose, over and under the lamps, mirrored the sky as a short white line: a third lamp)
        float ed = ( smoothstep( 1.035, 1.05, cy ) * ( 1.0 - smoothstep( 1.135, 1.15, cy ) ) + 1.0 - smoothstep( 0.48, 0.5, vOP.y ) ) * smoothstep( 1.75, 1.95, - vOP.z );
        outgoingLight = mix( outgoingLight, min( outgoingLight, vec3( 0.085, 0.040, 0.150 ) ), ed );
        #ifdef STANDARD
        vec2 cq = vec2( abs( vOP.x ) - 0.889, vOP.z + 2.204 );
        float ln = exp( - dot( cq, cq ) / 0.0005 ) * smoothstep( 0.44, 0.56, vOP.y ) * ( 1.0 - smoothstep( 0.86, 1.02, vOP.y ) ) + 0.45 * exp( - pow( ( cy - 1.066 ) / 0.012, 2.0 ) ) * step( 0.5, abs( vOP.x ) );
        outgoingLight += vec3( 0.30, 0.085, 0.62 ) * ln * ( 1.0 - shutLine ) * mix( 0.20, 0.42, uDark );
        #endif
      }
      if ( uDark > 0.001 ) {
        vec3 laN = inverseTransformDirection( normal, viewMatrix ), laV = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
        vec3 laR = reflect( - laV, laN ), laP = cameraPosition - vViewPosition * mat3( viewMatrix );
        float laE = 1.0 - clamp( dot( laN, laV ), 0.0, 1.0 ), laF = laE * laE * laE, y = laR.y, h = abs( y ), a = atan( laR.x, laR.z ) + ( laP.x + laP.z ) * 0.045 + vOP.z * 0.15;   // (vOP: a flat side takes several lines, not one all over)
        #ifdef STANDARD
        outgoingLight *= mix( 1.0, 0.2, uDark );   // (the shared paint's even haze of neon, under the lines)
        float c1 = pow( 0.5 + 0.5 * sin( a * 9.0 ), 20.0 ), c2 = pow( 0.5 + 0.5 * sin( a * 17.0 + 1.7 ), 24.0 ), c3 = pow( 0.5 + 0.5 * sin( a * 7.0 + 4.0 ), 18.0 );
        vec3 st = vec3( 0.12, 0.34, 0.80 ) * c1 * ( 1.0 - smoothstep( 0.06, 0.42, h ) ) + vec3( 0.86, 0.14, 0.56 ) * c3 * 0.7 * ( 1.0 - smoothstep( 0.04, 0.36, h ) ) + vec3( 1.0, 0.72, 0.42 ) * c2 * ( 1.0 - smoothstep( 0.08, 0.50, h ) );
        st *= smoothstep( 0.0, 0.05, h ) * ( y < 0.0 ? 0.5 : 1.0 );
        st += vec3( 0.80, 0.74, 1.0 ) * 0.45 * exp( - pow( ( y - 0.045 ) / 0.03, 2.0 ) ) + vec3( 0.030, 0.022, 0.060 ) * smoothstep( 0.0, 0.5, y );
        outgoingLight += uDark * ( 1.0 - shutLine ) * ( st * vec3( 0.9, 0.7, 0.8 ) * ( 0.04 + 0.32 * laF ) + vec3( 0.30, 0.09, 0.52 ) * 0.22 * laF * laE * laE );
        #else
        float w = fwidth( laN.y ) + 0.01, line = smoothstep( 0.42 - w, 0.42 + w, laN.y ) * ( 1.0 - smoothstep( 0.62 - w, 0.62 + w, laN.y ) );
        outgoingLight = outgoingLight * mix( 1.0, 0.34, uDark ) + uDark * ( vec3( 0.0050, 0.0018, 0.0085 ) + line * vec3( 0.105, 0.070, 0.170 ) );
        #endif
      }
      #ifdef STANDARD
      { // (a street's green and blue signs lay over the front as a fog: after dark what is left of them turns to violet)
        float laG = max( 0.0, outgoingLight.g - 0.62 * outgoingLight.r ) * uDark; outgoingLight.g -= 0.8 * laG; outgoingLight.b -= 0.35 * laG; outgoingLight.r += 0.12 * laG;
      }
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}
const cache = new Map<boolean, MonarchMats>();
export function monarchMats(high: boolean) { let m = cache.get(high); if (!m) cache.set(high, m = make(high)); return m; }

export type Level = 'off' | 'parked' | 'low' | 'high';
const c = (r: number, g: number, b: number, k: number) => new T.Color(r * k, g * k, b * k);
export const LEVELS: Record<Level, Record<'head' | 'tail' | 'warm', T.Color>> = {
  off: { head: c(.85, .92, 1, .1), tail: c(1, .05, .08, .09), warm: c(1, .72, .4, 0) },
  parked: { head: c(.85, .92, 1, .18), tail: c(1, .05, .08, .17), warm: c(1, .7, .38, .5) },
  low: { head: c(.88, .94, 1, 1.12), tail: c(1, .04, .07, 1.2), warm: c(1, .7, .38, 2.6) },
  high: { head: c(.9, .95, 1, 1.3), tail: c(1, .04, .07, 1.3), warm: c(1, .7, .38, 3.2) },
};
export const LAMP = { brake: c(1, .05, .04, 3), brakeOff: c(1, .04, .07, .9), brakeTail: c(1, .034, .03, 2.8), amber: c(1, .27, .01, 1.6), reverse: c(.95, .98, 1, 1.9), lift: c(1, .6, .22, 2.1) };

/** the body as the wet street's mirror sees it: a lamp in its own colour, or (null) dark violet panes under a lit edge */
export function mirrorMaterial(lamp: T.Color | null) {
  return new T.ShaderMaterial({ side: T.DoubleSide, fog: false, toneMapped: false, uniforms: { c: { value: lamp ?? new T.Color(.5, .26, .95) }, plane: MIRROR_PLANE },
    vertexShader: 'varying vec3 n, q;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 p=modelViewMatrix*vec4(position,1.);q=p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: `varying vec3 n, q;uniform vec3 c;uniform vec4 plane;void main(){vec3 k=c;${lamp ? 'float m=max(k.r,max(k.g,k.b));k=k*k/max(m,.01);' : 'float y=n.y/max(length(n),1e-4);float u=(y-.3)/.3;k*=.07+.5*exp(-u*u)+.2*smoothstep(.5,1.,y);'}gl_FragColor=vec4(k,1.+clamp(dot(vec4(q,1.),plane),0.,200.));}` });
}
/** the road under it, one sheet: the body's soft shadow, the four pads' square pools of gold, their frames mirrored in a wet
 *  road, and a breath of mist that creeps out from under it. Colour is added, alpha darkens */
export function poolMaterial() {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    uniforms: { k: { value: 1 }, wet: { value: .25 }, gap: { value: .19 }, shade: { value: 1 }, t: { value: 0 } },
    vertexShader: 'varying vec2 p,g;varying vec3 eye;void main(){p=position.xz;g=mod((modelMatrix*vec4(position,1.)).xz-modelMatrix[3].xz,1e4)+mod(modelMatrix[3].xz,64.);eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p,g;varying vec3 eye;uniform float k,wet,gap,shade,t;
float h(vec2 q){q=fract(q*vec2(.1031,.1030));q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float bx(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void main(){
  float d=bx(p,vec2(.95,2.28),.2),s=.05+gap*1.4;
  float dark=(1.-smoothstep(-s,s*1.7,d))*mix(.92,.66,smoothstep(.03,.2,gap))*shade;
  float px=max(length(dFdx(g)),length(dFdy(g))),a1=1.-smoothstep(.006,.02,px),a2=1.-smoothstep(.02,.07,px);
  float stone=1.+(n(g*95.)-.5)*1.4*a1+(n(g*31.)-.5)*.8*a2;stone=mix(stone,1.,.72*wet);
  vec2 bend=vec2(sin(g.y*9.+t*.9)+.6*sin(g.y*23.-t*1.3+g.x*5.),sin(g.x*11.-t*.8)+.6*sin(g.x*27.+t*1.1))*.013*wet;
  vec3 R=vec3(p.x,0.,p.y)-eye;R.y=abs(R.y);float len=length(R),up=max(R.y/len,.02);vec2 hit=p+bend+R.xz/len*(gap/up);
  float fres=.05+.95*pow(1.-up,4.),glow=0.,mir=0.,mist=0.;
  // (the mist has a depth: three thin sheets of it over the road, each seen where the eye's own line crosses it)
  for(int j=0;j<3;j++){float y=.05+.075*float(j);vec2 a=p-R.xz/len*min(y/up,.9);float o=smoothstep(.75,0.,abs(bx(a,vec2(.86,2.0),.3)))*smoothstep(1.5,.2,abs(abs(a.y)-1.42));mist+=o*(1.-.22*float(j))*smoothstep(.28,.85,.65*n(a*2.6+vec2(t*.13+y*9.,-t*.17))+.45*n(a*6.1-vec2(t*.21,t*.1-y*7.)));}
  for(int i=0;i<4;i++){
    vec2 c=vec2(i<2?-${PADS_XZ[0]}:${PADS_XZ[0]},(i==0||i==2)?-${PADS_XZ[1]}:${PADS_XZ[1]});
    float q=max(0.,bx(p+bend*.8-c,vec2(.31,.25),.06));glow+=.6*exp(-q*5.2)+.24*exp(-q*2.1);
    float e=bx(hit-c,vec2(.3,.24),.05);float sharp=mix(.1,.022,wet);mir+=.8*exp(-e*e/(sharp*sharp))+.35*exp(-abs(e)/(sharp*3.));
  }
  vec3 c=vec3(1.,.52,.17)*glow*.72*stone+vec3(1.,.7,.34)*mir*mix(.08,1.3,wet)*fres+vec3(1.,.66,.36)*mist*.2;
  vec2 edge=smoothstep(vec2(2.7,4.1),vec2(1.6,2.9),abs(p));c*=k*edge.x*edge.y;
  gl_FragColor=vec4(c,dark);
  #include <colorspace_fragment>
}` });
}
