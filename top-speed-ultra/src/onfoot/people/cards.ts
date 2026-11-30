// Strand cards (hair, brows, lashes): textures drawn once on a canvas, and a material with anisotropic highlights
// (Kajiya-Kay: a primary lobe shifted toward the root and a coloured secondary lobe toward the tip), the strand
// direction taken from the card's v coordinate so it follows skinning and morphs for free.
import * as THREE from 'three';
import { rng } from './math';
import { Quality } from './params';

const texCache = new Map<string, THREE.Texture>();

function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;   // channels are data: r = strand shade, a = coverage
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

/** hair: strands running along v (root at v=0), tapering and thinning toward the tips. kind 'curl' waves them */
export function hairTexture(kind: 'straight' | 'wavy' | 'curl' | 'lock' = 'straight') {
  return canvasTex('hair3-' + kind, 256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // (fifth pass) 'lock': one dense lock down the texture's middle (u 0.3..0.7), strands side by side with no gaps, its
    // sides and its tip thinning out: a ringlet's ribbon reads as a lock of hair, not as loose strands
    if (kind === 'lock') {
      const rl = rng(4177);
      for (let i = 0; i < 300; i++) {   // (repair 2026-11-16: every third strand is left out and the shades run darker, so a ribbon shows strands and gaps, not a flat strip)
        if (i % 3 === 2) { rl.next(); rl.next(); rl.next(); rl.next(); rl.next(); rl.next(); rl.next(); rl.next(); rl.next(); continue; }
        const u = (rl.next() + rl.next() + rl.next()) / 3, x0 = w * (0.27 + 0.46 * u), mid = 1 - Math.abs(u - 0.5) * 2;
        const shade = 0.22 + 0.78 * rl.next(), end = h * (0.55 + 0.45 * Math.min(1, mid * 1.6) * (0.75 + 0.25 * rl.next()));
        const amp = 1 + rl.next() * 2.5, fr = 0.01 + rl.next() * 0.012, ph = rl.next() * 6.28;
        g.beginPath();
        for (let y = 0; y <= end; y += 4) { const x = x0 + Math.sin(y * fr + ph) * amp; if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        const v = Math.round(shade * 255), grad = g.createLinearGradient(0, 0, 0, end);
        grad.addColorStop(0, `rgba(${v},${v},${v},1)`); grad.addColorStop(0.8, `rgba(${v},${v},${v},0.95)`); grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.strokeStyle = grad; g.lineWidth = 1.2 + rl.next() * 1.4; g.stroke();
      }
      return;
    }
    const r = rng(kind.length * 977);
    // a clump: strands bunched toward the middle, with gaps between them and ragged, thinning tips
    const n = kind === 'curl' ? 70 : 95;
    for (let i = 0; i < n; i++) {
      const x0 = w * (0.5 + (r.next() - 0.5) * (0.35 + 0.6 * r.next())), shade = 0.45 + 0.55 * r.next(), wd = 0.6 + r.next() * 1.1;
      const end = h * (0.45 + 0.55 * r.next());
      const amp = kind === 'curl' ? 7 + r.next() * 9 : kind === 'wavy' ? 2 + r.next() * 4 : r.next() * 1.2;
      const fr = kind === 'curl' ? 0.045 + r.next() * 0.03 : 0.012 + r.next() * 0.01, ph = r.next() * 6.28;
      const drift = (r.next() - 0.5) * 18;
      g.beginPath();
      for (let y = 0; y <= end; y += 4) {
        const x = x0 + Math.sin(y * fr + ph) * amp + (y / h) * drift;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      const v = Math.round(shade * 255), a0 = 0.75 + 0.25 * r.next();
      const grad = g.createLinearGradient(0, 0, 0, end);
      grad.addColorStop(0, `rgba(${v},${v},${v},${a0})`); grad.addColorStop(0.7, `rgba(${v},${v},${v},${a0 * 0.85})`); grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.strokeStyle = grad; g.lineWidth = wd; g.stroke();
    }
  });
}

/** lashes: dense tapered hairs along v, a little fanned */
export function lashTexture() {
  return canvasTex('lash', 256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(4242);
    for (let i = 0; i < 46; i++) {
      const x0 = (i + 0.5) / 46 * w + (r.next() - 0.5) * 5, len = h * (0.45 + 0.55 * r.next()), lean = (r.next() - 0.5) * 14;
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.6, 'rgba(255,255,255,0.8)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = grad; g.lineWidth = 1.1 + r.next() * 0.7;
      g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo(x0 + lean * 0.3, len * 0.5, x0 + lean, len); g.stroke();
    }
  });
}

/** brows: short hairs; at the medial end (u=0) they point up, along the rest they lie toward the tail (u=1) */
export function browTexture() {
  return canvasTex('brow', 512, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(777);
    // a soft underlying density (brows read as a tone at conversation distance before single hairs do)
    for (let i = 0; i < 40; i++) {
      const u = i / 39, cx = u * w, rr = h * (0.34 - 0.16 * Math.max(0, u - 0.2));
      const gr = g.createRadialGradient(cx, h * 0.52, 0, cx, h * 0.52, rr);
      gr.addColorStop(0, `rgba(255,255,255,${0.1 * (u < 0.1 ? u / 0.1 : 1)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(cx - rr, 0, rr * 2, h);
    }
    for (let i = 0; i < 2600; i++) {
      const u = r.next(), x = u * w, y = h * (0.1 + 0.8 * r.next());
      const edge = Math.min(1, Math.min(y, h - y) / (h * 0.25));
      const ang = u < 0.18 ? -Math.PI / 2 + (r.next() - 0.5) * 0.4 : -0.35 - (1 - u) * 0.35 + (r.next() - 0.5) * 0.3 + (y / h - 0.5) * 0.4;
      const L = (10 + r.next() * 14) * (u < 0.18 ? 0.8 : 1);
      g.strokeStyle = `rgba(255,255,255,${(0.35 + 0.5 * r.next()) * edge})`; g.lineWidth = 0.8 + r.next() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * L, y + Math.sin(ang) * L * 0.7); g.stroke();
    }
  });
}

export function hairLights(strength = 1) {
  // hair is not a GGX surface: the standard lobe and the environment's grazing reflection (a silver rim on dark hair)
  // are cut down; the Kajiya-Kay lobes below carry the highlights, the secondary one coloured by the hair
  return THREE.ShaderChunk.lights_physical_pars_fragment
    .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * 0.15;')
    .replace('reflectedLight.indirectSpecular += radiance * singleScattering;', 'reflectedLight.indirectSpecular += radiance * singleScattering * 0.3;')
    .replace('void RE_Direct_Physical(', 'vec3 gHairT = vec3(0.0, 1.0, 0.0); vec3 gHairSpec = vec3(1.0); float gHairShift = 0.0; float gHairS2 = 1.0;\nvoid RE_Direct_Physical(')
    .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', /* glsl */ `
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	{
	  vec3 Hh = normalize( directLight.direction + geometryViewDir );
	  vec3 T1 = normalize( gHairT + geometryNormal * ( 0.12 + gHairShift ) );
	  vec3 T2 = normalize( gHairT - geometryNormal * 0.08 );
	  float th1 = dot( T1, Hh ), th2 = dot( T2, Hh );
	  float s1 = pow( sqrt( max( 0.0, 1.0 - th1 * th1 ) ), 48.0 );
	  float s2 = pow( sqrt( max( 0.0, 1.0 - th2 * th2 ) ), 14.0 );
	  // lights on the far side of the head must not light the hair (a half-wrap let the string lights in front turn dark hair
	  // silver-beige from behind)
	  float wrap = smoothstep( -0.1, 0.55, dot( geometryNormal, directLight.direction ) );
	  reflectedLight.directSpecular += directLight.color * wrap * ( s1 * ${(0.12 * strength).toFixed(3)} * gHairSpec + s2 * ${(0.45 * strength).toFixed(3)} * gHairS2 * sqrt( material.diffuseColor ) );
	}`);
}

export interface CardMaterial extends THREE.MeshStandardMaterial { uniformsRef: Record<string, THREE.IUniform> }

/** strand-card material; `grey` mixes grey strands in by a per-strand hash */
export function cardMaterial(color: number, tex: THREE.Texture, quality: Quality, o: { grey?: number; greyColor?: number; alphaTest?: number; kk?: boolean; shift?: number; sheen?: number; /** (pack) a lighter colour toward the tips; null or unset: none */ tips?: number | null; /** (cast r2) alpha-to-coverage with the alpha sharpened to about a pixel (no 2- or 4-level coverage dither at a distance): the feathered styles' cards. Unset: exactly as before */ sharp?: boolean; /** (cast r2) the strands' tone evened out (no dark strands between light ones aliasing into stripes), times this (the cap's sheen lifts very dark hair more than its cards). Unset: as before */ even?: number; /** (hero test) the highlight's strand direction taken along the card's length (v); unset: as before */ along?: boolean; /** (hero test) how dark the card is at its root, 0.7 when unset (as before) */ root?: number; /** (f6) with `even`: how much of `tips` a card takes on toward its end, 0.25 when unset (as before) */ tipK?: number; /** (f6) coiled locks: the lighter colour and the tone come from the geometry's aTint attribute (x: the share of `tips`, y: the tone), and a ribbon's inner face is this much darker. Unset: as before */ coil?: number } = {}): CardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide, alphaTest: o.alphaTest ?? 0.42, transparent: false }) as CardMaterial;
  m.map = tex;
  const u: Record<string, THREE.IUniform> = {
    uCol: { value: new THREE.Color(color) }, uGrey: { value: o.grey ?? 0 }, uGreyCol: { value: new THREE.Color(o.greyColor ?? 0xbdb9b2) }, uShift: { value: o.shift ?? 0 },
    uTipCol: { value: new THREE.Color(o.tips ?? color) }, uTip: { value: o.tips != null ? 1 : 0 },
  };
  m.uniformsRef = u;
  m.alphaToCoverage = quality === 'high';
  const sharp = !!o.sharp && quality === 'high';
  if (sharp) m.alphaTest = 0.002;   // (the cut is in the sharpened alpha itself, below)
  const kk = o.kk ?? true;
  m.customProgramCacheKey = () => `card-${quality}-${kk ? 1 : 0}-${o.sheen ?? 1}` + (o.sharp ? '-sharp' : '') + (o.even ? '-even' + o.even + (o.tipK !== undefined ? 't' + o.tipK : '') : '') + (o.along ? '-al' : '') + (o.root !== undefined ? '-r' + o.root : '') + (o.coil !== undefined ? '-coil' + o.coil : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (o.coil !== undefined) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTint; varying vec2 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCol; uniform float uGrey; uniform vec3 uGreyCol; uniform float uShift; uniform vec3 uTipCol; uniform float uTip;' + (o.coil !== undefined ? '\nvarying vec2 vTint;' : ''))
      .replace('#include <lights_physical_pars_fragment>', kk ? hairLights(0.8) : THREE.ShaderChunk.lights_physical_pars_fragment)
      .replace('#include <map_fragment>', /* glsl */ `
vec4 st = texture2D( map, vMapUv );
float hsh = fract(sin(floor(vMapUv.x * 220.0) * 12.9898) * 43758.5453);
// (uTip 0: one colour, exactly as before; 1: the strand lightens toward its tip, some strands more than others)
vec3 hc = mix(uCol, uTipCol, uTip * smoothstep(0.3, 0.95, vMapUv.y) * (0.45 + 0.55 * hsh)) * (0.55 + 0.6 * st.r);
// (2026-11-12) one colour per strand, but where a strand column is under a pixel wide (a beard or a head of hair at
// game distance) the grey's mean share instead: the per-strand pick there aliased into white speckle. No grey: none
float gStep = step(1.0 - uGrey, hsh);
gStep = mix(gStep, uGrey, smoothstep(0.4, 1.0, fwidth(vMapUv.x * 220.0)));
hc = mix(hc, uGreyCol * (0.7 + 0.4 * st.r), gStep);
// darker toward the roots
hc *= ${(o.root ?? 0.7).toFixed(1)} + ${(1 - (o.root ?? 0.7)).toFixed(1)} * smoothstep(0.0, 0.35, vMapUv.y);
diffuseColor.rgb = hc;
diffuseColor.a = st.a;${o.coil !== undefined ? `
// (f6) a coiled lock: the lighter colour on its outer turns (more on some strands than others), the tone from the geometry,
// its inner face darker (the far side of the spring, seen between the turns)
diffuseColor.rgb = mix(uCol, uTipCol, clamp(vTint.x * (0.55 + 0.75 * hsh) * (0.7 + 0.4 * st.r), 0.0, 1.0)) * (0.82 + 0.26 * st.r) * vTint.y * (gl_FrontFacing ? 1.0 : ${o.coil.toFixed(3)});` : ''}${o.even ? `
// (cast r2) a feathered style's cards: the strands' tone evened out (dark strands between light ones aliased into stripes
// down a tail) and the shade toward the roots lighter, so a card reads as the cap's hair
diffuseColor.rgb = mix(uCol, uTipCol, uTip * (0.12 + ${(o.tipK ?? 0.25).toFixed(2)} * smoothstep(0.3, 0.95, vMapUv.y))) * (0.86 + 0.18 * st.r) * (0.88 + 0.12 * smoothstep(0.0, 0.35, vMapUv.y)) * ${(o.even ?? 1).toFixed(3)};` : ''}${sharp ? `
// (cast r2) alpha-to-coverage with the alpha sharpened to about one pixel (Golus): an anti-aliased cut, no coverage dither
diffuseColor.a = (st.a - ${(o.alphaTest ?? 0.42).toFixed(3)}) / max(fwidth(st.a), 1e-4) + 0.5;` : ''}`)
      .replace('#include <lights_fragment_end>', o.even || o.sharp ? '#include <lights_fragment_end>\nreflectedLight.directSpecular = clamp(reflectedLight.directSpecular, 0.0, 8.0);   // (cast r2) never negative: on thin cards it went below zero and drew them black' : '#include <lights_fragment_end>')
      .replace('#include <lights_fragment_begin>', !kk ? '#include <lights_fragment_begin>' : /* glsl */ `
{
  vec3 dpx = dFdx( -vViewPosition ), dpy = dFdy( -vViewPosition );
  vec2 dux = dFdx( vMapUv ), duy = dFdy( vMapUv );
  vec3 t = ${o.along ? 'dpy * dux.x - dpx * duy.x' : 'dpx * duy.y - dpy * dux.y'};
  gHairT = normalize( t - normal * dot( t, normal ) + 1e-6 );
  gHairSpec = mix( vec3(1.0, 0.95, 0.9), diffuseColor.rgb * 3.0, 0.55 ) * ${(o.sheen ?? 1).toFixed(3)};
  gHairShift = uShift;${o.coil !== undefined ? '\n  gHairS2 = 0.35;   // (f6, coiled locks: the broad coloured lobe lit every turn of every coil at once, a tan glow over dark hair)' : ''}
}
#include <lights_fragment_begin>`);
  };
  return m;
}
