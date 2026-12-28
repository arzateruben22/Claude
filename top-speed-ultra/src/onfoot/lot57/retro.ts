// Lot 57's Low preset: the Retro look. Full resolution and crisp, drawn the way an early-2000s PC life sim looked:
// cel-shaded surfaces (a lit side, a narrow mid band, a shade side), saturated and simplified colour, hard one-step
// shadows, clean dark outlines round silhouettes and creases, a limited palette with a fine ordered dither, and a
// sky in flat bands. No bloom, no ambient occlusion, no reflections. Everything is built in code.
//
// Modelled on the driving game's Retro style (src/game/render/style.ts on the retro/port branch, not on this one,
// and the game's code stays unchanged in Phase 1): the same two parts, cut down to what this page needs.
//   Toon       swaps each physically based material under the given roots for a MeshToonMaterial that keeps its
//              colour, map (posterized), vertex and instance colours, emissive, transparency and the page's own small
//              shader patches (the baked night glow, the people's lamp fill), when those fit a toon shader. The
//              originals stay on the mesh and come back when Low is left. Kept in step every frame (the clock
//              changes emissive levels and opacities on the originals).
//   RetroPass  renders the scene into a half-float target with a depth texture, then one full-screen pass: the
//              exposure and tone map, a colour lift, ink where the depth bends (the second difference of 1/z, zero
//              across any plane, so walls and paving stay clean), the sky in flat luminance bands, and the palette
//              (16-bit colour, 5-6-5) with a 4x4 Bayer dither.
import { twinKey } from './retro-key';
import * as THREE from 'three';
import type { StepTone } from './mats';
import { STEP_HOLD, STEP_HOLD_GLSL, stepHoldMix } from '../../game/StepHold';
import { STEP_GLARE, STEP_LIFT, STEP_LIFT_GLSL, STEP_U } from '../../game/CabinStep';
import { RetroSkyOver, type RetroWorld } from '../../game/render/style';
import { LOT_NEON } from '../../game/lotNeon';
import { drawnFrom, isDrawn, ownPixels } from '../../game/render/own-pixels';

const PBR_ONLY = /\b(roughnessFactor|metalnessFactor|specularIntensityFactor|specularColorFactor|sheenSpecular\w*|clearcoatSpecular\w*|iridescence\w*|computeSpecularOcclusion)\b|\bmaterial\.(?!diffuseColor\b)[A-Za-z_]+/;
const DEFAULT_HOOK = THREE.Material.prototype.onBeforeCompile;

/** shared by every toon material: the shade side's skylight gain, the albedo's posterize levels */
const U = {
  uRetroAmbient: { value: 3.6 },
  uRetroPoster: { value: 9 },
  // (2026-12-22) the drive's night floor light, which the car paints' own patches read (car-mats.ts): zero here. Without
  // it the OC Hypercar's paint did not compile on this page and its body drew as nothing.
  uRetroFloor: { value: new THREE.Color(0, 0, 0) },
  uRetroStep: STEP_U.walk,   // (the step out of the car: how far the asphalt wears the drive's plain tone, STEP_LOOK.k)
};
/** the step out of the car and back in (2026-12-22): how much of the drive's light and sky the page wears this frame
 *  (CabinStep.sky; the pages set it), 0 on foot */
const BLACK = new THREE.Color(0);
export const STEP_LOOK = { k: 0, glare: 0, world: null as RetroWorld | null };
// the toon light: the gradient's steps for the sun, and the skylight lifted (a toon material has no environment map,
// which on HD lights a shaded wall to about half its sunlit side)
const LIGHTS_PARS = /* glsl */ `
varying vec3 vViewPosition;
uniform float uRetroAmbient;
uniform float uRetroPoster;
uniform vec3 uRetroFloor;
#ifdef RETRO_STEP
uniform float uRetroStep;
uniform vec3 uRetroStepTone;
#endif
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * uRetroAmbient * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
// the albedo (map x colour x vertex colour) posterized in display space: flat, simplified colour
const POSTER = /* glsl */ `
#ifdef RETRO_POSTER
  {
    // (in display space, by brightness only, so a colour keeps its hue: buff pavers stay buff, not pink and olive)
    vec3 pc = pow( max( diffuseColor.rgb, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );
    float pl = max( pc.r, max( pc.g, pc.b ) ), ql = ( floor( pl * uRetroPoster ) + 0.5 ) / uRetroPoster;
    pc *= ql / max( pl, 1e-3 );
    diffuseColor.rgb = pow( pc, vec3( 2.2 ) );
  }
#endif
#ifdef RETRO_STEP
  diffuseColor.rgb = mix( diffuseColor.rgb, RETRO_STEP, uRetroStep );
#endif
#include <alphamap_fragment>`;
// point lights (the string lights near you on HD and Ultra; none on Low today, but a toon pool should step, not ramp)
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_pars_begin
  .replace(/light\.color \*= getDistanceAttenuation\( lightDistance, (\w+)\.distance, (\w+)\.decay \);/g,
    'light.color *= retroBand( getDistanceAttenuation( lightDistance, $1.distance, $2.decay ) );')
  .replace('float getDistanceAttenuation(', 'float retroBand( float x ) { return x >= 1.0 ? x : floor( x * 4.0 + 0.35 ) * 0.25; }\nfloat getDistanceAttenuation(');

// Low's tiling surfaces (the pavers, the wood, the gravel, the asphalt, the brick...) sampled from shared atlas pages
// instead of a texture each (the plan's Low budget: 12 canvas textures at 512 px). Each page is 512 px with four 256
// px tiles; a tile is the surface's own canvas drawn at 240 px with an 8 px border wrapped round from its opposite
// edges, so filtering never reaches a neighbour. The shader repeats the tile itself (fract of the surface's own uv,
// with its own repeat and offset) and samples with the unwrapped uv's gradients, capped at a few mip levels so the
// far ground doesn't blend tiles.
const ATLAS_FRAG = /* glsl */ `
#ifdef RETRO_ATLAS
  {
    vec2 uvT = ( uRetroUV * vec3( vMapUv, 1.0 ) ).xy;
    vec2 f = fract( uvT ); f.y = mix( f.y, 1.0 - f.y, uRetroRect.w );
    vec2 gx = dFdx( uvT ) * uRetroRect.z, gy = dFdy( uvT ) * uRetroRect.z;
    float gm = max( length( gx ), length( gy ) ), cap = 6.0 / 512.0;
    if ( gm > cap ) { gx *= cap / gm; gy *= cap / gm; }
    vec4 sampledDiffuseColor = textureGrad( map, uRetroRect.xy + f * uRetroRect.z, gx, gy );
    #ifdef RETRO_CALM
    sampledDiffuseColor.rgb = mix( vec3( 0.068 ), sampledDiffuseColor.rgb, RETRO_CALM );
    #endif
    diffuseColor *= sampledDiffuseColor;
  }
#else
#include <map_fragment>
#if defined( RETRO_CALM ) && defined( USE_MAP )
  diffuseColor.rgb = mix( diffuse * 0.068, diffuseColor.rgb, RETRO_CALM );
#endif
#endif`;
class SurfaceAtlas {
  static readonly P = 512; static readonly T = 256; static readonly PAD = 8;
  readonly pages: THREE.Texture[] = [];
  private used = 0;
  private slots = new Map<THREE.Texture, { tex: THREE.Texture; rect: THREE.Vector4 }>();
  /** a surface's tile (made the first time it's asked for), or null if it isn't one to pack */
  get(src: THREE.Texture | null | undefined, mat: THREE.Material) {
    if (!src || !isDrawn(src)) return null;
    if (src.wrapS !== THREE.RepeatWrapping && src.wrapT !== THREE.RepeatWrapping) return null;     // a tiling surface
    if (src.colorSpace !== THREE.SRGBColorSpace || mat.alphaTest > 0 || mat.transparent) return null;   // colour, not a cut-out
    const hit = this.slots.get(src); if (hit) return hit;
    const { P, T, PAD } = SurfaceAtlas, I = T - 2 * PAD, per = (P / T) ** 2;
    const tile = ownPixels(T, T, (g) => drawnFrom(src, (im) => {
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g.drawImage(im, PAD + dx * I, PAD + dy * I, I, I);
    }));
    if (!tile) return null;   // (it keeps its own map)
    if (this.used % per === 0) {
      const t = new THREE.Texture(new ImageData(P, P));
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 2;
      t.name = `lot57-low-atlas-${this.pages.length}`; t.userData.drawn = true;   // (sent to the graphics card while the car stands parked: lot-warmup.ts)
      this.pages.push(t);
    }
    const page = this.pages[this.pages.length - 1], k = this.used++ % per, cols = P / T;
    const cx = (k % cols) * T, cy = Math.floor(k / cols) * T, to = (page.image as ImageData).data;
    for (let y = 0; y < T; y++) to.set(tile.data.subarray(y * T * 4, (y + 1) * T * 4), ((cy + y) * P + cx) * 4);
    page.needsUpdate = true;
    const slot = { tex: page, rect: new THREE.Vector4((cx + PAD) / P, 1 - (cy + PAD + I) / P, I / P, src.flipY ? 0 : 1) };
    this.slots.set(src, slot);
    return slot;
  }
}

type Lit = THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>;
interface Entry { orig: Lit; toon: Lit | THREE.MeshToonMaterial; atlas: boolean; drop: () => void }

/** your own car's shift inside its pixel this frame (clip space), while the picture settles (RetroPass.still) */
const HD_SHIFT = { value: new THREE.Vector2() };
// Your own car keeps its physically based lacquer, glass and metal, and its colour is lit as the lot's own toon paints are, without their
// steps: the sun wrapped round (a panel facing up under a low sun is as warm as the car beside it) and the skylight lifted by the same
// uRetroAmbient. A physically based white was half as bright as the white car in the next bay at noon, and mid grey in the last sun
const HD_PARS = /* glsl */ `#include <lights_physical_pars_fragment>
uniform float uLotNeon, uRetroAmbient;
vec3 hSun = vec3( 0.0 );
void RE_Direct_Hd( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = saturate( dot( geometryNormal, directLight.direction ) + 0.02 ), c = clamp( 0.45 * dot( directLight.direction, viewMatrix[ 1 ].xyz ), 0.03, 0.25 );
  hSun += directLight.color * 0.85 * nl * ( 1.0 + c ) / ( nl + c );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hd`;
// the sky it mirrors and stands under is a paler one by day than the page's: a white car stays white, not sky blue. hTrim: what is black on
// it (its trim, vents, carbon, screen borders; in its paint the masks and shut lines, far darker than the paint itself) stays black: in a noon
// sun that nothing shades on Low, the sheen of a satin black burned it to cream
const HD_SKY = /* glsl */ `#include <lights_fragment_maps>
float hNight = saturate( uLotNeon ), hSky = mix( 0.2, 0.45, hNight );
#ifdef HD_PAINT
float hTrim = smoothstep( 0.35, 0.12, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) / max( max( diffuse.r, max( diffuse.g, diffuse.b ) ), 0.05 ) );
#else
float hTrim = smoothstep( 0.09, 0.035, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );
#endif
#ifdef HD_DARK
hTrim = 1.0;
#endif
#ifdef HD_GLASS
hTrim = 0.0;
#endif
radiance = mix( vec3( luminance( radiance ) ), radiance, hSky ) * mix( 1.0, 0.3, hTrim );
irradiance = mix( vec3( luminance( irradiance ) ), irradiance, mix( 0.65, 1.0, hNight ) );
iblIrradiance = vec3( 0.0 );
#ifdef USE_CLEARCOAT
clearcoatRadiance = mix( vec3( luminance( clearcoatRadiance ) ), clearcoatRadiance, hSky ) * mix( 1.0, 0.4, hTrim ) * mix( 1.0, 0.6, hNight );
#endif`;
// the plain discs behind a wheel's spokes: a shaded brake and barrel, not a second bright face
const HD_DISC = /* glsl */ `
#ifdef HD_NEON_K
diffuseColor.rgb *= 0.1;
#endif
#include <lights_physical_fragment>`;
// (and what faces up within a foot of the ground is under the car and in its shade: Low's hard sun shadows come from the big shapes only, look.ts
// lowCasters, so the sun found the splitter under the nose and burned it white)
const HD_SHADE = /* glsl */ `
float hShade = 1.0 - saturate( 2.0 * dot( normal, viewMatrix[ 1 ].xyz ) ) * ( 1.0 - smoothstep( 0.12, 0.32, cameraPosition.y - dot( vViewPosition, viewMatrix[ 1 ].xyz ) ) );
#ifdef HD_PAINT
vec3 hOwn = diffuseColor.rgb; float hGlint = 0.1;
clearcoatSpecularDirect *= mix( 0.35, 0.8, hNight );
#else
vec3 hOwn = material.diffuseColor; float hGlint = 1.0;
#endif
reflectedLight.directDiffuse = hSun * RECIPROCAL_PI * hOwn * hShade;
reflectedLight.indirectDiffuse = irradiance * uRetroAmbient * RECIPROCAL_PI * hOwn;
hShade *= mix( 1.0, 0.06, hTrim );
reflectedLight.directSpecular *= hShade * hGlint; reflectedLight.indirectSpecular *= mix( hGlint, 1.0, hTrim );
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect *= hShade;
#endif
#ifdef HD_DARK
reflectedLight.directDiffuse *= HD_DARK;
#endif
#include <aomap_fragment>`;
// the lot's lines of light on your own car after dark (their level is game/lotNeon.ts's): the sky the car mirrors has none
// of them, so it stood there as a black shape. They lie in its lacquer, glass and metal as one soft band low all round (wide: a
// narrow line drew every kink in the low body's normals as a zigzag), cyan, magenta and amber by where it looks, over the
// violet of the lit ground, and light its own colour from below. HD_NEON_K: the wheels' discs behind the spokes stay dark
const HD_NEON = /* glsl */ `
if ( uLotNeon > 0.004 ) {
  vec3 nV = normalize( vViewPosition ), nN = inverseTransformDirection( normal, viewMatrix ), nR = inverseTransformDirection( reflect( - nV, normal ), viewMatrix );
  float nA = sin( nR.x * 2.1 + nR.z * 1.7 ), nW = 0.24 + 0.4 * material.roughness;
  vec3 nC = mix( mix( vec3( 0.05, 0.75, 0.95 ), vec3( 1.0, 0.1, 0.34 ), smoothstep( -0.6, 0.6, nA ) ), vec3( 1.0, 0.45, 0.12 ), 0.8 * smoothstep( -0.1, 1.0, sin( nR.z * 1.9 - nR.x * 1.3 ) ) );
  vec3 nL = nC * exp( - pow2( ( nR.y + 0.03 ) / nW ) ) * 0.12 / nW + vec3( 0.3, 0.14, 0.75 ) * smoothstep( -1.0, 0.1, nR.y ) * ( 1.0 - smoothstep( -0.3, 0.3, nR.y ) ) * 0.5;
  float nG = pow( 1.0 - saturate( dot( normal, nV ) ), 5.0 );
  vec3 nF = min( material.specularColor, 0.6 ) + max( vec3( 1.0 - material.roughness ) - material.specularColor, 0.0 ) * nG;
#ifndef HD_NEON_K
#define HD_NEON_K 1.0
#endif
#ifdef USE_CLEARCOAT
  outgoingLight += uLotNeon * HD_NEON_K * mix( 1.0, 0.35, hTrim ) * material.clearcoat * nC * exp( - pow2( ( nR.y + 0.03 ) / 0.34 ) ) * ( 0.06 + 0.3 * nG );
#endif
#ifdef HD_GLASS
  // (a raked screen looks up over the lines: their glow lies in it as a faint haze, or it is a black hole)
  outgoingLight += uLotNeon * ( nC * 0.6 + vec3( 0.3, 0.14, 0.75 ) * 0.4 ) * exp( - pow2( ( nR.y + 0.1 ) / 0.7 ) ) * ( 0.04 + 0.24 * nG );
#endif
  outgoingLight += uLotNeon * HD_NEON_K * ( nL * nF + diffuseColor.rgb * mix( vec3( 0.5, 0.36, 1.0 ), vec3( 0.9, 0.8, 1.0 ), 0.5 + 0.5 * nN.y ) * 0.075 );
}
#include <opaque_fragment>`;
/** what its glass leaves in the frame's alpha (the rest of it: 0; the world: 1) */
const HD_PANE = 0.2;
/** what a part of your own car is (lot.ts yourCar): most of it plain (true), and three that need telling */
type HdPart = true | 'vent' | 'badge' | 'disc';

export class Toon {
  private cache = new Map<THREE.Material, Entry>();
  private hd = new Map<THREE.Material, Entry>();
  /** the same entries as a plain array, so sync() walks it each frame without an iterator */
  private entries: Entry[] = [];
  private mine = new WeakSet<THREE.Material>();
  /** what each styled mesh wore before (kept here, not in userData, which a clone would copy as JSON) */
  private orig = new WeakMap<THREE.Mesh, THREE.Material>();
  /** a material found unconvertible on a mesh (tried again only if the mesh is given another one) */
  private skip = new WeakMap<THREE.Mesh, THREE.Material>();
  private styled = new Set<THREE.Mesh>();
  private gradient: THREE.DataTexture;
  readonly atlas = new SurfaceAtlas();
  readonly counts = { meshes: 0, materials: 0, kept: 0, caught: 0, atlased: 0 };
  constructor(private renderer: THREE.WebGLRenderer) {
    // the sun's steps over dot(N, L) from -1 to 1: shade, a narrow mid band past the terminator, then full light
    const steps = new Uint8Array([0, 0, 0, 0, 0, 96, 210, 210, 210, 210]);
    this.gradient = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
    this.gradient.minFilter = this.gradient.magFilter = THREE.NearestFilter;
    this.gradient.generateMipmaps = false;
    this.gradient.needsUpdate = true;
  }
  /**
   * give one mesh the look; true if its material changed. A mesh is converted again whenever it wears something
   * that is neither the toon this put on it nor a material already found unconvertible on it (a material the page
   * swapped in later: a parked car's lamps, a person's level of detail).
   */
  one(mesh: THREE.Mesh): boolean {
    const mat = mesh.material;
    if (Array.isArray(mat) || !mat || this.mine.has(mat) || this.skip.get(mesh) === mat) return false;
    const next = mesh.userData.hd ? this.showroom(mat as Lit, mesh.userData.hd) : this.convert(mat);
    if (next === mat) { this.skip.set(mesh, mat); return false; }
    this.orig.set(mesh, mat); mesh.material = next; this.styled.add(mesh);
    this.counts.meshes = this.styled.size;
    return true;
  }
  /** swap every lit mesh under root (idempotent); returns how many were swapped this time */
  style(root: THREE.Object3D) {
    let n = 0;
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh && this.one(o as THREE.Mesh)) n++; });
    return n;
  }
  /**
   * the meshes the last frame drew that don't wear the look yet (a person's body or a held cup arriving, a parked car
   * rebuilt): found in the renderer's own list of what it drew, so nothing walks the scene; they're drawn styled from
   * the next frame. `fresh` is told about each (Low's sun-shadow rule).
   */
  catchUp(list: { opaque: { object: THREE.Object3D }[]; transparent: { object: THREE.Object3D }[] }, fresh: (m: THREE.Mesh) => void) {
    let n = 0;
    for (let i = 0; i < list.opaque.length; i++) { const m = list.opaque[i].object as THREE.Mesh; if (m.isMesh && this.one(m)) { fresh(m); n++; } }
    for (let i = 0; i < list.transparent.length; i++) { const m = list.transparent[i].object as THREE.Mesh; if (m.isMesh && this.one(m)) { fresh(m); n++; } }
    this.counts.caught += n;
    return n;
  }
  /** put the originals back on every mesh styled (where it still wears what this put on it) */
  unstyle() {
    for (const mesh of this.styled) {
      const orig = this.orig.get(mesh);
      if (orig && this.mine.has(mesh.material as THREE.Material)) mesh.material = orig;
      this.orig.delete(mesh); this.skip.delete(mesh);
    }
    this.styled.clear(); this.counts.meshes = 0;
  }
  /** follow what the page changes on the originals as it runs (the night lights, the neon, opacities) */
  sync() {
    const E = this.entries;
    for (let i = 0; i < E.length; i++) {
      const o = E[i].orig, t = E[i].toon;
      t.color?.copy(o.color); t.emissive?.copy(o.emissive); t.emissiveIntensity = o.emissiveIntensity;
      t.opacity = o.opacity; t.visible = o.visible;
      if (!E[i].atlas && t.map !== (o.map ?? null)) { t.map = o.map ?? null; t.needsUpdate = true; }
    }
  }
  private convert(m: THREE.Material): THREE.Material {
    const hit = this.cache.get(m);
    if (hit) return hit.toon;
    const s = m as Lit;
    if (!s.isMeshStandardMaterial) return m;
    const hooked = m.onBeforeCompile !== DEFAULT_HOOK;
    if (hooked && !this.hookFits(m)) { this.counts.kept++; return m; }
    const t = new THREE.MeshToonMaterial();
    t.name = m.name; t.userData = { ...m.userData };
    t.gradientMap = this.gradient;
    t.color.copy(s.color); t.vertexColors = m.vertexColors;
    t.side = m.side; t.shadowSide = m.shadowSide;
    t.transparent = m.transparent; t.opacity = m.opacity; t.alphaTest = m.alphaTest; t.alphaHash = m.alphaHash;
    t.alphaMap = s.alphaMap ?? null;
    t.depthWrite = m.depthWrite; t.depthTest = m.depthTest; t.blending = m.blending;
    t.polygonOffset = m.polygonOffset; t.polygonOffsetFactor = m.polygonOffsetFactor; t.polygonOffsetUnits = m.polygonOffsetUnits;
    t.visible = m.visible; t.fog = s.fog; t.toneMapped = m.toneMapped;
    t.emissive.copy(s.emissive); t.emissiveIntensity = s.emissiveIntensity; t.emissiveMap = s.emissiveMap ?? null;
    t.map = s.map ?? null;
    const defines: Record<string, string> = {};
    // glass stays see-through and flat, and paving keeps its own fine grain (2026-12-27: in nine steps of brightness the
    // asphalt's grain ran together into camouflage patches round the parked car); everything else is posterized
    const calm = m.userData.calm as number | undefined;
    if (calm !== undefined) defines.RETRO_CALM = calm.toFixed(2);
    else if (!(m.transparent && m.opacity < 0.5)) defines.RETRO_POSTER = '';
    const step = m.userData.step as StepTone | undefined, stepTone = step ? { value: step.low } : null;
    if (step) defines.RETRO_STEP = step.paint ? 'diffuseColor.rgb * uRetroStepTone' : 'uRetroStepTone';
    // a tiling surface: its tile in the shared atlas
    const slot = this.atlas.get(s.map, m);
    let atlasU: { uRetroUV: { value: THREE.Matrix3 }; uRetroRect: { value: THREE.Vector4 } } | null = null;
    if (slot && s.map) {
      s.map.updateMatrix();
      t.map = slot.tex; defines.RETRO_ATLAS = '';
      atlasU = { uRetroUV: { value: s.map.matrix }, uRetroRect: { value: slot.rect } };
      this.counts.atlased++;
    }
    t.defines = defines;
    const own = hooked ? m.onBeforeCompile.bind(m) : null, ownKey = hooked ? m.customProgramCacheKey() : '';
    t.onBeforeCompile = (sh, r) => {
      own?.(sh, r);
      Object.assign(sh.uniforms, U);
      if (atlasU) Object.assign(sh.uniforms, atlasU);
      if (stepTone) sh.uniforms.uRetroStepTone = stepTone;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_pars_begin>', LIGHTS_BEGIN)
        .replace('#include <lights_toon_pars_fragment>', LIGHTS_PARS)
        .replace('#include <alphamap_fragment>', POSTER)
        .replace('#include <map_fragment>', ATLAS_FRAG)
        .replace('uniform float uRetroPoster;', 'uniform float uRetroPoster;\n#ifdef RETRO_ATLAS\nuniform mat3 uRetroUV;\nuniform vec4 uRetroRect;\n#endif');
    };
    const keyOf = (o: string) => 'lot57-retro|' + o + '|' + Object.keys(defines).join(',') + (calm ?? ''), rawKey = m.customProgramCacheKey();
    t.customProgramCacheKey = () => keyOf(ownKey);
    twinKey(t, (add) => keyOf(add(rawKey)));
    this.keep(this.cache, s, t, !!atlasU);
    return t;
  }
  /** your own parked car (2026-12-27, the owner: "make the car look smooth and keep rendering so it look ultra hd when
   *  parked"): it keeps its own physically based material, the sky in its paint and glass, and marks its pixels in the
   *  frame's alpha (0; everything else there is 1), which the pass leaves smooth. A copy, because the drive's own car
   *  and the garage share the original */
  private showroom(m: Lit, kind: HdPart): THREE.Material {
    const hit = this.hd.get(m);
    if (hit) return hit.toon;
    const t = m.clone() as Lit, key = m.customProgramCacheKey();
    if (m.blending === THREE.NormalBlending) { t.blendSrc = m.transparent ? THREE.SrcAlphaFactor : THREE.OneFactor; t.blendDst = m.transparent ? THREE.OneMinusSrcAlphaFactor : THREE.ZeroFactor; }
    if (m.blending !== THREE.AdditiveBlending) { t.blending = THREE.CustomBlending; t.blendSrcAlpha = t.blendDstAlpha = THREE.ZeroFactor; }
    const D = t.defines = { ...t.defines } as Record<string, string>;
    if (kind === 'vent') D.HD_DARK = '0.25'; else if (kind === 'badge') D.HD_DARK = '1.0'; else if (kind === 'disc') D.HD_NEON_K = '0.15';
    if (m.name === 'paint') { D.HD_PAINT = ''; t.clearcoatRoughness = Math.max(0.16, t.clearcoatRoughness ?? 0); }
    if (m.name.startsWith('glass')) { D.HD_GLASS = ''; if (m.blending !== THREE.AdditiveBlending) { t.blendSrcAlpha = THREE.ConstantAlphaFactor; t.blendAlpha = Math.min(1, HD_PANE / Math.max(0.01, m.opacity)); } }
    // (Low: the fine relief of its carbon, tyres and leather is finer than a pixel here: left out, some 3 MB of maps the page never had)
    if (!t.metalnessMap) { if (t.roughnessMap) t.roughness = m.metalness! > 0.5 ? 0.35 : 0.65; t.normalMap = t.roughnessMap = null; if (t.clearcoatNormalMap) t.clearcoatNormalMap = null; }
    t.onBeforeCompile = (sh, r) => {
      m.onBeforeCompile(sh, r);
      sh.uniforms.uHdShift = HD_SHIFT; sh.uniforms.uLotNeon = LOT_NEON.level; sh.uniforms.uRetroAmbient = U.uRetroAmbient;
      if (t.isMeshStandardMaterial) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', HD_PARS).replace('#include <lights_physical_fragment>', HD_DISC).replace('#include <lights_fragment_maps>', HD_SKY).replace('#include <aomap_fragment>', HD_SHADE).replace('#include <opaque_fragment>', HD_NEON);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uHdShift;').replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.xy += uHdShift * gl_Position.w;');
    };
    t.customProgramCacheKey = () => 'lot57-hd|' + key;
    this.keep(this.hd, m, t, false);
    return t;
  }
  /** a twin and its original, dropped together */
  private keep(map: Map<THREE.Material, Entry>, orig: Lit, twin: Entry['toon'], atlas: boolean) {
    // A car or street tree can outlive many visits. Its material must
    // not retain a retired renderer, even if the material is never disposed.
    const drop = () => {
      orig.removeEventListener('dispose', drop);
      const e = map.get(orig); if (!e) return;
      map.delete(orig); const k = this.entries.indexOf(e); if (k >= 0) this.entries.splice(k, 1); e.toon.dispose();
    };
    const entry: Entry = { orig, toon: twin, atlas, drop };
    map.set(orig, entry); this.entries.push(entry); this.mine.add(twin); this.counts.materials++;
    orig.addEventListener('dispose', drop);
  }
  /** a material's own patch carries over only if it touches nothing a toon shader lacks */
  private hookFits(m: THREE.Material) {
    try {
      const lib = THREE.ShaderLib.toon;
      const sh = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: THREE.UniformsUtils.clone(lib.uniforms), defines: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(sh, this.renderer);
      return !PBR_ONLY.test(sh.fragmentShader) && !PBR_ONLY.test(sh.vertexShader);
    } catch { return false; }
  }
  dispose() {
    this.unstyle();
    for (const e of this.entries) {
      e.orig.removeEventListener('dispose', e.drop);
      e.toon.dispose();
    }
    this.gradient.dispose();
    this.cache.clear(); this.hd.clear(); this.entries.length = 0; this.counts.materials = 0;
  }
}

/** your parked car while you stand still: the samples it takes, and the most pixels its mean may take
 *  (a phone's whole screen, 4.6 MB; it is made as tall as the car stands on the screen: 1.6 MB from the front). 0: no mean at all */
const STILL = 16, STILL_PIXELS = 1.2e6;
/** settled: how often it is asked whether some of the car in sight has no samples, how long whoever stood there has to walk clear, how far apart
 *  its samples are then taken, and how long they take to come in (frames) */
const ASK = 8, CLEAR = 90, APART = 4, FADE = 16;
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/** the retro frame: the scene into a target with depth, then tone map, ink, bands, palette and dither to the screen */
export class RetroPass {
  private rt: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  /** the same frame of your car alone, laid into the mean of the last ones (`still`) */
  private add: THREE.ShaderMaterial;
  gold = 0;
  private _c = new THREE.Color();
  /** the drive's sky over this page's, during the step (made with the warm-up, while parked) */
  private over: RetroSkyOver | null = null;
  readonly options = { ink: 0.022, inkFar: 140, saturation: 0.18, levels: [32, 64, 32] as [number, number, number], skyBands: 12, dither: 1 };
  constructor(private renderer: THREE.WebGLRenderer) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
    this.rt.texture.name = 'lot57-retro';
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture },
        uRes: { value: new THREE.Vector2(size.x, size.y) }, uNear: { value: 0.05 }, uFar: { value: 2600 },
        uExposure: { value: 1 }, uSat: { value: this.options.saturation }, uInk: { value: this.options.ink }, uInkFar: { value: this.options.inkFar },
        uInkColor: { value: new THREE.Color(0x1d1612) }, uLevels: { value: new THREE.Vector3(...this.options.levels) }, uBands: { value: this.options.skyBands },
        uCar: { value: new THREE.Vector4(2, 2, -1, -1) }, uHd: { value: 1 }, tStill: { value: null }, uStill: { value: new THREE.Vector3() }, uAdd: { value: 0 }, uMend: { value: 0 }, ...STEP_HOLD.uniforms,
        uStep: { value: 1 }, uDither: { value: this.options.dither }, uGold: { value: 0 }, uLift: { value: new THREE.Vector2() },
      },
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,   // (as `add`: one program)
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear, uFar, uExposure, uSat, uInk, uInkFar, uBands, uStep, uDither, uGold;
uniform vec2 uLift;
uniform vec3 uInkColor, uLevels;
uniform vec4 uCar;
uniform float uHd;
uniform float uAdd;      // 0 to the screen; into the mean: 1 its first frame, else one over the sample's weight
uniform float uMend;     // what the mean (or, 2 and 3, the mended one) in tStill says of a pixel. 1: draw only the car's without samples, to be counted;
                         // 2: this sample, only where there were none; 3: this frame, only where it is mended; 4: the mended one itself
uniform sampler2D tStill;
uniform vec3 uStill;     // the sample's number, the mean's first row on the screen, its rows (0: none)
varying vec2 vUv;
// three's ACES fit (as the renderer's own tone map on HD and Ultra)
vec3 RRTAndODTFit( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 aces( vec3 color ) {
  const mat3 ACESInputMat = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );
  const mat3 ACESOutputMat = mat3( vec3( 1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 ) );
  color *= uExposure / 0.6;
  color = ACESInputMat * color; color = RRTAndODTFit( color ); color = ACESOutputMat * color;
  return clamp( color, 0.0, 1.0 );
}
${STEP_LIFT_GLSL}
${STEP_HOLD_GLSL}
vec3 toSRGB( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 0.41666 ) ) - 0.055, step( 0.0031308, c ) ); }
// 1/z (view depth) from the depth buffer: linear across any plane on screen
float invZ( float d ) { return ( uFar - d * ( uFar - uNear ) ) / ( uNear * uFar ); }
float bayer( vec2 p ) {
  vec2 a = floor( mod( p, 4.0 ) ), b = floor( a * 0.5 ), c = a - 2.0 * b;
  return ( fract( dot( b, vec2( 0.5, b.y * 0.75 ) ) ) * 0.25 + fract( dot( c, vec2( 0.5, c.y * 0.75 ) ) ) ) - 0.46875;
}
// the frame's colour as it is shown, before the ink and the palette
vec3 shown( vec3 hdr ) {
  vec3 c = toSRGB( aces( hdr ) );
  // golden hour: the whole frame warmer while the sun is low (as HD's grade does)
  c *= mix( vec3( 1.0 ), vec3( 1.1, 0.98, 0.8 ), uGold * smoothstep( 0.15, 0.7, dot( c, vec3( 0.333 ) ) ) );
  // saturated, simplified colour: a vibrance lift (greys stay grey)
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  float sat = max( c.r, max( c.g, c.b ) ) - min( c.r, min( c.g, c.b ) );
  return clamp( mix( vec3( l ), c, 1.0 + uSat * ( 1.0 - sat ) ), 0.0, 1.0 );
}
// your parked car's edges (FXAA's search along the edge, on the frame before its tone map): how far toward the
// neighbour across the edge this pixel lies (0 to 0.5), and which neighbour
float tone( vec2 uv ) { float l = dot( texture2D( tColor, uv ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * uExposure; return sqrt( l / ( l + 0.6 ) ); }
float across( vec2 px, out vec2 to ) {
  to = vec2( 0.0 );
  float m = tone( vUv ), n = tone( vUv + vec2( 0.0, px.y ) ), s = tone( vUv - vec2( 0.0, px.y ) ), e = tone( vUv + vec2( px.x, 0.0 ) ), w = tone( vUv - vec2( px.x, 0.0 ) );
  float hi = max( m, max( max( n, s ), max( e, w ) ) ), range = hi - min( m, min( min( n, s ), min( e, w ) ) );
  if ( range < max( 0.03, hi * 0.1 ) ) return 0.0;
  float ne = tone( vUv + px ), sw = tone( vUv - px ), nw = tone( vUv + vec2( -px.x, px.y ) ), se = tone( vUv + vec2( px.x, -px.y ) );
  float eh = abs( n + s - 2.0 * m ) * 2.0 + abs( ne + se - 2.0 * e ) + abs( nw + sw - 2.0 * w );
  float ev = abs( e + w - 2.0 * m ) * 2.0 + abs( ne + nw - 2.0 * n ) + abs( se + sw - 2.0 * s );
  bool flat_ = eh >= ev;
  float a = flat_ ? s : w, b = flat_ ? n : e, ga = abs( a - m ), gb = abs( b - m );
  to = ( flat_ ? vec2( 0.0, px.y ) : vec2( px.x, 0.0 ) ) * ( ga >= gb ? -1.0 : 1.0 );
  float g = max( ga, gb ) * 0.25, mean = 0.5 * ( m + ( ga >= gb ? a : b ) );
  vec2 along = flat_ ? vec2( px.x, 0.0 ) : vec2( 0.0, px.y );
  float dp = 12.0, dn = 12.0, ep = 0.0, en = 0.0;
  for ( float i = 1.0; i <= 12.0; i += 1.0 ) { ep = 0.5 * ( tone( vUv + along * i ) + tone( vUv + along * i + to ) ) - mean; if ( abs( ep ) >= g ) { dp = i; break; } }
  for ( float i = 1.0; i <= 12.0; i += 1.0 ) { en = 0.5 * ( tone( vUv - along * i ) + tone( vUv - along * i + to ) ) - mean; if ( abs( en ) >= g ) { dn = i; break; } }
  float end = dp < dn ? ep : en;
  float k = ( end < 0.0 ) != ( m - mean < 0.0 ) ? 0.5 - min( dp, dn ) / ( dp + dn ) : 0.0;
  // (and what is thinner than a pixel, by the nine around it)
  float sub = clamp( abs( ( 2.0 * ( n + s + e + w ) + ne + nw + se + sw ) / 12.0 - m ) / range, 0.0, 1.0 );
  sub = sub * sub * ( 3.0 - 2.0 * sub );
  return max( k, sub * sub * 0.5 );
}
// your car's own pixels (Toon.showroom marks them in alpha), and the ground, a wall or the sky just outside its outline (never someone in front of it)
bool own( vec2 to ) { return texture2D( tColor, vUv + to ).a < 0.5; }
bool rim( vec2 to, float d0 ) { return own( to ) && texture2D( tDepth, vUv + to ).x <= d0; }
void main() {
  vec4 tx = texture2D( tColor, vUv );
  // your own parked car: no ink, no palette, its edges smoothed
  float hd = 0.0, k = 0.0, share = 0.0, d0 = texture2D( tDepth, vUv ).x; vec2 to = vec2( 0.0 ); bool yours = false, edge = false; vec4 st = vec4( 0.0 );
  if ( all( greaterThan( vUv, uCar.xy ) ) && all( lessThan( vUv, uCar.zw ) ) ) {
    vec2 p1 = 1.0 / uRes, ax = vec2( p1.x, 0.0 ), ay = vec2( 0.0, p1.y );
    hd = 1.0 - smoothstep( 0.3, 1.0, tx.a ); yours = hd > 0.5;
    if ( ! yours && uAdd < 2.0 ) edge = rim( ax, d0 ) || rim( - ax, d0 ) || rim( ay, d0 ) || rim( - ay, d0 );
    // standing still: the mean of the car alone (its colour, and in alpha how much of the pixel it covers), laid over what stands behind it now
    float row = gl_FragCoord.y - uStill.y;
    if ( row >= 0.0 && row < uStill.z ) { st = texelFetch( tStill, ivec2( gl_FragCoord.x, row ), 0 ); share = st.a > 0.03 ? min( 1.0, st.a * 1.13 ) : 0.0; }
    // (this frame's point of the pixel may put the outline one further in)
    if ( ! yours && ! edge && share > 0.0 && ! ( rim( 2.0 * ax, d0 ) || rim( -2.0 * ax, d0 ) || rim( 2.0 * ay, d0 ) || rim( -2.0 * ay, d0 ) ) ) share = 0.0;
    if ( uMend == 1.0 && ! ( yours && share == 0.0 ) ) discard;
    if ( ( yours || edge ) && uAdd < 2.0 && share < 1.0 ) k = across( p1, to );
    hd *= uHd; k *= uHd;
  } else if ( uMend == 1.0 ) discard;
  if ( uAdd > 0.0 ) {
    if ( uMend > 1.0 ) {
      vec4 had = texelFetch( tStill, ivec2( gl_FragCoord.xy ), 0 );
      if ( ( had.a > 0.03 ) == ( uMend == 2.0 ) ) discard;
      if ( uMend == 4.0 ) { gl_FragColor = had; return; }
    }
    // into the mean. A sample that misses the car takes its share away. The first is the smoothed frame a moving eye sees, so nothing jumps. (A byte a
    // channel, kept off both its ends: a sample's small share is rounded by chance, or the mean would stop short of the light it follows)
    float cover = yours ? 1.0 : 0.0; vec3 o = tx.rgb;
    if ( k > 0.0 ) { bool on = own( to ); vec3 q = texture2D( tColor, vUv + to ).rgb; if ( ! yours ) { cover = on ? k : 0.0; o = q; } else if ( ! on ) cover = 1.0 - k; else { gl_FragColor = vec4( 0.1 + 0.8 * mix( shown( o ), shown( q ), k ), 0.9 ); return; } }
    float grain = uAdd > 1.0 ? ( fract( sin( dot( gl_FragCoord.xy + uStill.x * 17.3, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * uAdd / 255.0 : 0.0;
    gl_FragColor = cover > 0.0 ? vec4( 0.1 + 0.8 * shown( o ), 0.9 ) * cover + grain : vec4( 0.0 );
    return;
  }
  vec3 c = shown( tx.rgb );
  if ( hd < 1.0 ) {
    vec3 smooth_ = c;
    if ( d0 >= 0.9999999 ) {
      // the sky in flat bands of luminance, keeping its hue
      float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), lq = ( floor( l * uBands ) + 0.5 ) / uBands;
      c = clamp( c * ( lq / max( l, 1e-3 ) ), 0.0, 1.0 );
    } else {
      if ( uLift.x + uLift.y > 0.0 ) c = stepLift( c, uLift );   // (the step out of the car: game/CabinStep.ts)
      // ink: the depth's second difference (relative), across and down, a pixel or two out; fades with distance
      vec2 px = uStep / uRes;
      vec4 d = vec4( texture2D( tDepth, vUv - vec2( px.x, 0.0 ) ).x, texture2D( tDepth, vUv + vec2( px.x, 0.0 ) ).x, texture2D( tDepth, vUv - vec2( 0.0, px.y ) ).x, texture2D( tDepth, vUv + vec2( 0.0, px.y ) ).x );
      float z0 = invZ( d0 ), zl = invZ( d.x ), zr = invZ( d.y ), zd = invZ( d.z ), zu = invZ( d.w );
      float e = max( abs( zl + zr - 2.0 * z0 ), abs( zd + zu - 2.0 * z0 ) ) / max( z0, 1e-6 );
      // a step outward (the far side of a silhouette): ink on the near side only, so lines are one pixel and sharp
      float near = max( max( zl, zr ), max( zd, zu ) );
      float edge = smoothstep( uInk, uInk * 1.8, e ) * step( near, z0 * 1.002 );
      // sky behind a silhouette counts as an edge too
      if ( any( greaterThanEqual( d, vec4( 0.9999999 ) ) ) ) edge = 1.0;
      float far = 1.0 / z0;
      edge *= 1.0 - smoothstep( uInkFar * 0.5, uInkFar, far );
      c = mix( c, uInkColor, edge * 0.9 );
    }
    // the palette: 16-bit colour with a fine ordered dither (only where colour actually ramps)
    vec3 dz = vec3( bayer( gl_FragCoord.xy ) * uDither );
    c = mix( floor( c * ( uLevels - 1.0 ) + 0.5 + dz ) / ( uLevels - 1.0 ), smooth_, hd );
  }
  vec3 raw = c;
  if ( k > 0.0 ) c = mix( c, shown( texture2D( tColor, vUv + to ).rgb ), k );
  if ( share > 0.0 ) {
    vec2 px = 1.0 / uRes; vec3 mean = ( st.rgb / st.a * 0.9 - 0.1 ) / 0.8;
    // (its glass: what is behind it may have moved on. Never further from what is there now than the nine pixels round it)
    if ( tx.a > 0.1 && tx.a < 0.3 ) {
      vec3 lo = tx.rgb, hi = tx.rgb;
      for ( float y = -1.0; y < 1.5; y += 1.0 ) for ( float x = -1.0; x < 1.5; x += 1.0 ) { vec3 q = texture2D( tColor, vUv + vec2( x, y ) * px ).rgb; lo = min( lo, q ); hi = max( hi, q ); }
      mean = clamp( mean, shown( lo ) - 0.03, shown( hi ) + 0.03 );
    }
    if ( yours && uStill.x < 1.5 ) {
      // (settled, and nothing to smooth here: this frame's own light, which has no byte's grain in it and moves with the day)
      float m = tone( vUv ), a = tone( vUv + vec2( px.x, 0.0 ) ), b = tone( vUv - vec2( px.x, 0.0 ) ), e = tone( vUv + vec2( 0.0, px.y ) ), f = tone( vUv - vec2( 0.0, px.y ) );
      mean = mix( mean, raw, 1.0 - smoothstep( 0.006, 0.02, max( m, max( max( a, b ), max( e, f ) ) ) - min( m, min( min( a, b ), min( e, f ) ) ) ) );
    }
    if ( ! yours ) c = raw;
    else if ( share < 1.0 ) {
      // (its outline: the rest of the pixel is what stands behind it. Where someone stood in front there are no samples yet: this frame's own pixel)
      vec4 at = vec4( 0.0 ); vec2 q;
      q = vec2( px.x, 0.0 ); if ( ! own( q ) && texture2D( tDepth, vUv + q ).x > d0 ) at = vec4( q, 1.0, 0.0 );
      q = - q; if ( ! own( q ) && texture2D( tDepth, vUv + q ).x > d0 ) at = vec4( q, 1.0, 0.0 );
      q = vec2( 0.0, px.y ); if ( ! own( q ) && texture2D( tDepth, vUv + q ).x > d0 ) at = vec4( q, 1.0, 0.0 );
      q = - q; if ( ! own( q ) && texture2D( tDepth, vUv + q ).x > d0 ) at = vec4( q, 1.0, 0.0 );
      if ( at.z > 0.0 ) c = mix( c, shown( texture2D( tColor, vUv + at.xy ).rgb ), smoothstep( 0.0, 0.5, share ) );
    }
    c = mix( c, mean, share );
  }
  ${stepHoldMix('c')}
  gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
}`,
    });
    this.add = new THREE.ShaderMaterial({ uniforms: this.mat.uniforms, vertexShader: this.mat.vertexShader, fragmentShader: this.mat.fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
  }
  setSize(w: number, h: number) {
    this.rt.setSize(w, h); this.still?.dispose(); this.still = null; this.n = 0; this.mended?.dispose(); this.mended = null;
    (this.mat.uniforms.uRes.value as THREE.Vector2).set(w, h);
    // a line about one CSS pixel wide at any pixel ratio
    this.mat.uniforms.uStep.value = Math.max(1, Math.round(this.renderer.getPixelRatio()));
  }
  // "keep rendering so it look ultra hd when parked": while the eye and your car both stand still, each frame draws the
  // car through another point of the pixel and adds it to a mean (`still`: display colour, one byte a channel, and in
  // alpha how much of the pixel it covers), so within STILL frames every edge and glint has sixteen samples; then nothing more is drawn for it.
  // A step, a turn, the door or the day moving on starts it again. (Rounds drawn again now and then, for the light, are gone: they
  // left a byte's grain in the paint, and where someone had stood in front of it the picture trembled with them.) Its
  // first frame is the smoothed one that a moving eye sees, at the weight of four samples, so nothing jumps.
  // (2026-12-28) Where someone stood in front of it while it settled, it stayed rough for good once they had left: the vents' thin lines
  // dashed. So the settled picture is asked now and then (an occlusion query: no wait for the GPU) whether some of the car in sight has no
  // samples. If so, and once they have had time to walk clear, sixteen are taken for those pixels alone, each in a drawing of its own that is
  // not shown (every fourth frame), into `mended`; then they fade in. The rest of the car is not touched: no grain, no trembling
  private mended: THREE.WebGLRenderTarget | null = null;
  private query: WebGLQuery | null = null; private asking = false; private wait = 0; private mend = 0;
  private still: THREE.WebGLRenderTarget | null = null;
  private n = 0; private was = new Float64Array(33); private lit = [0, 0, 0, 0, 0, 0, 0]; private sun?: THREE.DirectionalLight;
  private box = new THREE.Box3(); private v = new THREE.Vector3();
  /** where your car is on the screen (uCar; nowhere: none of this runs), and whether it, the eye and the light stand as they did last frame */
  private follow(scene: THREE.Scene, camera: THREE.PerspectiveCamera, car: THREE.Object3D | null) {
    const r = this.mat.uniforms.uCar.value as THREE.Vector4, b = this.box, v = this.v, w = this.was, m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    r.set(2, 2, -1, -1);
    if (!car?.visible) return false;
    car.updateMatrixWorld();
    let pose = 0; car.traverseVisible((o) => { const e = o.matrixWorld.elements; pose += e[4] + e[5] * 2 + e[6] * 3 + e[12] + e[13] * 2 + e[14] * 3; });
    let still = Math.abs(w[32] - pose) < 1e-4;
    // (its door swings: the box is its parts' own. Not the hidden stones of the step beside it, metres wide)
    if (!still) { b.makeEmpty(); car.traverseVisible((o) => { if (o.userData.hd) b.expandByObject(o); }); }
    if (b.isEmpty()) return false;
    for (let i = 0; i < 16 && still; i++) still = Math.abs(w[i] - m[i]) < 1e-4 && w[16 + i] === p[i];
    if (!still) { w.set(m, 0); w.set(p, 16); w[32] = pose; }
    // (the hour: another one, or the day moved on by some minutes since it settled)
    const l = this.lit, s = this.sun = this.sun?.parent ? this.sun : scene.getObjectByProperty('isDirectionalLight', true) as THREE.DirectionalLight | undefined, at = s ? v.copy(s.position).sub(s.target.position).normalize() : v.set(0, 0, 0);
    const now = [scene.environment?.id ?? 0, this.renderer.toneMappingExposure, LOT_NEON.level.value, at.x, at.y, at.z, s ? s.intensity * (s.color.r + s.color.g + s.color.b) / 12 : 0];
    if (!still || now.some((x, i) => Math.abs(x - l[i]) > 0.03)) { still = false; this.lit = now; }
    let behind = false;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -camera.near) { behind = true; continue; }
      v.applyMatrix4(camera.projectionMatrix);
      r.set(Math.min(r.x, v.x * 0.5 + 0.5), Math.min(r.y, v.y * 0.5 + 0.5), Math.max(r.z, v.x * 0.5 + 0.5), Math.max(r.w, v.y * 0.5 + 0.5));
    }
    if (behind && r.z >= 0) r.set(0, 0, 1, 1);   // (beside you: some of it behind the eye)
    if (r.x >= 1 || r.y >= 1 || r.z <= 0 || r.w <= 0) { r.set(2, 2, -1, -1); return false; }
    return still;
  }
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, car: THREE.Object3D | null = null) {
    const r = this.renderer, u = this.mat.uniforms;
    u.uNear.value = camera.near; u.uFar.value = camera.far; u.uExposure.value = r.toneMappingExposure; u.uGold.value = this.gold; u.uLift.value.set( STEP_LIFT * STEP_LOOK.k, STEP_GLARE * STEP_LOOK.glare );
    u.uHd.value = 1 - STEP_LOOK.k;
    const at = u.uCar.value as THREE.Vector4, w = this.rt.width, h = this.rt.height, most = Math.min(h, Math.floor(STILL_PIXELS / w));
    // (all of the car on the screen in the mean, or none: what it left out would tremble with the samples)
    const stands = this.follow(scene, camera, car), tall = Math.min(h, Math.ceil((Math.min(1, at.w) - Math.max(0, at.y)) * h) + 2), still = stands && STEP_LOOK.k === 0 && tall <= most;
    const n = this.n = still ? this.n + 1 : 0;
    const round = n <= STILL ? n : 0;
    if (round || !n) { this.wait = this.mend = 0; this.asking = false; }
    if (round > 1) HD_SHIFT.value.set((halton(round, 2) - 0.5) * 2 / w, (halton(round, 3) - 0.5) * 2 / h); else HD_SHIFT.value.set(0, 0);
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    // (2026-12-28) under the drive's light the sky is the drive's for the whole walk, not only for the step out: drawn over the
    // page's at the end, which is then left out here. After dark the stars are in this picture, on black, and show through it
    const world = STEP_LOOK.world, own = !!world?.asDrive && !!scene.fog, dark = own && world!.daylight < 0.45, back = scene.background;
    const sky = own ? [world!.sky, world!.clouds].filter((o) => o?.visible) as THREE.Object3D[] : [];
    for (const o of sky) o.visible = false;
    if (dark) scene.background = BLACK;
    try {
      if (n > STILL) this.repair(scene, camera);
      r.render(scene, camera);
    } finally { for (const o of sky) o.visible = true; scene.background = back; }
    const q = this.quad as unknown as THREE.Object3D, st = u.uStill.value as THREE.Vector3; st.x = round;
    if (this.mend > STILL * APART) this.fade();
    if (round) {
      if (n === 1 && (this.still?.height ?? 0) < tall) { this.still?.dispose(); this.still = new THREE.WebGLRenderTarget(w, Math.min(most, Math.ceil(tall / 256) * 256), { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
      const s = this.still!, rows = s.height;
      if (n === 1) st.y = Math.max(0, Math.min(h - rows, Math.floor(at.y * h)));
      const x = Math.max(0, Math.floor(at.x * w)), y = Math.max(0, Math.floor(at.y * h) - st.y);
      s.viewport.set(0, -st.y, w, h);
      s.scissor.set(x, y, Math.min(w, Math.ceil(at.z * w)) - x, Math.min(rows, Math.ceil(at.w * h) - st.y) - y); s.scissorTest = true;
      const weight = n === 1 ? 1 : 1 / (n + 3);
      this.add.blendAlpha = weight; u.uAdd.value = 1 / weight; st.z = 0; u.tStill.value = null; this.quad.material = this.add;
      r.setRenderTarget(s);
      if (n === 1) { const a = r.getClearAlpha(); r.getClearColor(this._c); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.setClearColor(this._c, a); }
      const auto = r.autoClear; r.autoClear = false; r.render(q, this.cam); r.autoClear = auto;
      u.uAdd.value = 0; this.quad.material = this.mat;
    }
    u.tStill.value = this.still?.texture ?? null; st.z = n && this.still ? this.still.height : 0;
    r.setRenderTarget(prev);
    if (n > STILL && !this.mend && !this.wait) this.missing(n);
    r.render(q, this.cam);
    if ((own || STEP_LOOK.k > 0.002) && world && scene.fog) (this.over ??= new RetroSkyOver()).render(r, camera, world, scene.fog.color, this.rt.depthTexture!, own ? 1 : STEP_LOOK.k, dark);
  }
  /** is some of your car in sight without samples? Asked every ASK frames, answered some frames later */
  private missing(n: number) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, u = this.mat.uniforms;
    if (this.asking) {
      if (!gl.getQueryParameter(this.query!, gl.QUERY_RESULT_AVAILABLE)) return;
      this.asking = false; if (gl.getQueryParameter(this.query!, gl.QUERY_RESULT)) this.wait = CLEAR;
    } else if (n % ASK === 0 && (this.query ??= gl.createQuery())) {
      // (drawn with the frame's own program where the frame itself covers it a moment later)
      u.uMend.value = 1; gl.beginQuery(gl.ANY_SAMPLES_PASSED, this.query); this.draw(this.mat); gl.endQuery(gl.ANY_SAMPLES_PASSED);
      u.uMend.value = 0; this.asking = true;
    }
  }
  private draw(m: THREE.ShaderMaterial) {
    const r = this.renderer, auto = r.autoClear; r.autoClear = false; this.quad.material = m;
    r.render(this.quad as unknown as THREE.Object3D, this.cam); this.quad.material = this.mat; r.autoClear = auto;
  }
  /** the samples for the pixels that have none: one more drawing of the scene every APART frames, never shown (this.rt is drawn over right after) */
  private repair(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.wait && !--this.wait) this.mend = 1; else if (this.mend) this.mend++;
    const i = (this.mend - 1) / APART + 1; if (!this.mend || i > STILL || i % 1) return;
    const r = this.renderer, u = this.mat.uniforms, st = u.uStill.value as THREE.Vector3, s = this.still!, w = s.width, h = this.rt.height, auto = r.shadowMap.autoUpdate;
    if (i === 1 && this.mended?.height !== s.height) { this.mended?.dispose(); this.mended = new THREE.WebGLRenderTarget(w, s.height, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    const m = this.mended!; m.viewport.copy(s.viewport);
    if (i > 1) HD_SHIFT.value.set((halton(i, 2) - 0.5) * 2 / w, (halton(i, 3) - 0.5) * 2 / h);
    r.shadowMap.autoUpdate = false; try { r.render(scene, camera); } finally { r.shadowMap.autoUpdate = auto; HD_SHIFT.value.set(0, 0); }
    r.setRenderTarget(m);
    if (i === 1) { const a = r.getClearAlpha(); r.getClearColor(this._c); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.setClearColor(this._c, a); }
    const weight = i === 1 ? 1 : 1 / (i + 3), z = st.z;
    this.add.blendAlpha = weight; u.uAdd.value = 1 / weight; u.uMend.value = 2; u.tStill.value = s.texture; st.x = i; st.z = 0; this.draw(this.add);
    u.uAdd.value = u.uMend.value = st.x = 0; st.z = z; r.setRenderTarget(this.rt);
  }
  /** and they come in: from the frame as it is shown, a little more each frame */
  private fade() {
    const r = this.renderer, u = this.mat.uniforms, st = u.uStill.value as THREE.Vector3, i = this.mend - STILL * APART - 1, s = this.still!;
    this.add.blendAlpha = i ? 1 / (FADE + 1 - i) : 1; u.uAdd.value = 1; u.uMend.value = i ? 4 : 3; u.tStill.value = this.mended!.texture; st.z = 0;
    r.setRenderTarget(s); this.draw(this.add); u.uAdd.value = u.uMend.value = 0;
    if (i === FADE) { this.mend = 0; this.mended!.dispose(); this.mended = null; }
  }
  /** (2026-12-20) the pass's own program, compiled ahead against the screen it draws to (lot-warmup.ts runs it while
   *  parked): it linked inside the first walking frame on Low, a 55 ms wait there at Vega & Vinnie's on the suite's
   *  software GPU (tests/_park-trace.mjs --quality=low --style=retro). Nothing is drawn. */
  warm() {
    const r = this.renderer, prev = r.getRenderTarget(), q = this.quad as unknown as THREE.Object3D;
    try {
      r.setRenderTarget(null); r.compile(q, this.cam); (this.over ??= new RetroSkyOver()).warm(r, this.cam as unknown as THREE.PerspectiveCamera);
      r.setRenderTarget(this.rt); this.quad.material = this.add; r.compile(q, this.cam);
    } finally { this.quad.material = this.mat; r.setRenderTarget(prev); }
  }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.still?.dispose(); this.mended?.dispose(); if (this.query) (this.renderer.getContext() as WebGL2RenderingContext).deleteQuery(this.query); this.add.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); this.over?.dispose(); this.over = null; STEP_LOOK.k = STEP_U.walk.value = STEP_LOOK.glare = 0; STEP_LOOK.world = null; }
}
