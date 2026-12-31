// Vega & Vinnie's materials (once Stoppage Time's), made once (the module map's mats.ts row: the bar never calls Lot 57's makeMats, which
// would build Lot 57's sign atlas and reader board). Surfaces use Lot 57's generic code-painted textures; props are
// vertex-coloured so a family of them is one draw call. Night light is baked per vertex (engine/geom.ts) on three
// channels: a the venue's own lights (the pergola, the facade's halo, the blade sign), b the street and lot lights,
// c the interior; setBarNight() sets their levels.
import * as THREE from 'three';
import * as T from '../../engine/tex';
import { GLOW, glowify, stepGround, stepPaint } from '../../engine/mats';
import * as Props from '../../../game/road/props';
import { ground } from '../../../game/textures';
import { wordmarkTex, bladeTex, testCardTex, signsAtlas, barFloorTex, barConcreteTex } from './tex';
import { streakTex, type StreetMats } from '../../engine/streets';
import { canvasTex } from '../../engine/geom';
import { leafAtlasTex } from './leaves';
import { clubGlass } from './blackout';

const WARM_A = new THREE.Color(1.0, 0.7, 0.42);      // the pergola's warm linear lights, about 2400 K
const WARM_B = new THREE.Color(1.0, 0.86, 0.68);     // 3000 K LED street and lot heads
const NIGHT_ASPHALT = new THREE.Color(0.1, 0.112, 0.155);
const WARM_C = new THREE.Color(1.0, 0.8, 0.6);       // 2700 K pendants inside

/** foliage: both faces of a leaf card take the light by the normal it was given (which points out of the plant). The
 *  double-sided flip lit every card seen from behind from below, so the pines and the hedges' tufts were near black */
function leafLight<M extends THREE.Material>(m: M): M {
  const own = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    own(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#undef DOUBLE_SIDED\n#include <normal_fragment_begin>')
      // (the atlas is black where it is clear, and the small mips mix that in: give a thin spray its own colour back)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 lf = fwidth( vMapUv ) * 512.0; diffuseColor.rgb /= mix( 1.0, clamp( diffuseColor.a, 0.4, 1.0 ), smoothstep( 0.7, 2.0, max( lf.x, lf.y ) ) ); }');
  };
  m.customProgramCacheKey = () => key + '|leaf';
  return m;
}
/** a lamp's pool on the asphalt: added light, but by the ground's own texture, and flattened in its middle (which had
 *  gone to plain white) while its far edge is lifted, so the crossing by the door stays as bright (tests/vv-court.mjs) */
function litGrain(grain: THREE.Texture, o: THREE.MeshBasicMaterialParameters) {
  const m = new THREE.MeshBasicMaterial(o);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position.xz / 6.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec2 vGrain;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1.75 / pow( 1.0 + 138.0 * diffuseColor.a * diffuseColor.a, 0.6 );\ndiffuseColor.rgb *= mix( 1.0, clamp( texture2D( uGrain, vGrain ).g / 0.068, 0.35, 1.9 ), 0.55 );');
  };
  m.customProgramCacheKey = () => 'bar-pool-grain';
  return m;
}

export function makeBarMats() {
  const std = (o: THREE.MeshStandardMaterialParameters) => glowify(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const offset = <M extends THREE.Material>(m: M, f: number): M => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f * 2; return m; };
  const g = ground();
  const concreteMap = barConcreteTex();                // (S4's second repair: the bar's own, finer grain)
  const asphaltMap = T.asphaltTex();                  // (shared with the lamps' pools, which light its grain)
  const blade = bladeTex(), card = testCardTex(), atlas = signsAtlas(), word = wordmarkTex();
  const m = {
    // the ground plane under everything (one 3200 m quad) is pushed back in depth: the lot's asphalt lies 4.2 cm over
    // it, and a triangle that large rasterises with depth error enough, at some views, to draw the ground over the
    // asphalt (seen at 844x390 on Low, S1)
    // (VV pass 4: the game's dry-grass ground under a khaki tint read as a mustard field at Low, in the foreground of
    // the view from the lot; the owner's lot photos have green lawn strips and hedges round the paving) a sage tint
    ground: offset(new THREE.MeshStandardMaterial({ map: g.map, normalMap: g.normalMap, color: 0x8fa880, roughness: 1 }), 4),
    asphalt: stepGround(offset(std({ map: asphaltMap, roughness: 0.9 }), -1), 'bar'),
    concrete: std({ map: concreteMap, roughness: 0.86 }),
    marking: stepPaint(offset(std({ roughness: 0.65, depthWrite: false }), -4)),   // (a decal: drawn after the ground, main.ts, and no depth of its own, so the lamps' sheet of light lies over it from every angle)
    bays: stepPaint(offset(std({ roughness: 0.65 }), -4)),   // (the accessible stalls' blue: a large fill, it keeps its depth, or by night the neon's reflection and the lamps' sheet lay over it and it was no longer blue)
    tilt: std({ map: T.tiltupTex(), roughness: 0.88 }),
    plainWall: std({ roughness: 0.9 }),
    roofs: std({ roughness: 0.92 }),
    bldGlass: glowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.6, envMapIntensity: 1.1 })),
    steel: std({ roughness: 0.5, metalness: 0.55 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.4, metalness: 0.4, emissive: 0xffe6c4, emissiveIntensity: 0, vertexColors: true }),
    farGlow: new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.4, metalness: 0.4, emissive: 0xffe6c4, emissiveIntensity: 0 }),
    chain: new THREE.MeshStandardMaterial({ map: T.chainTex(), alphaTest: 0.5, color: 0x9da2a6, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide }),
    wire: new THREE.LineBasicMaterial({ color: 0x17181a, transparent: true, opacity: 0.85 }),
    rail: std({ roughness: 0.8 }),
    landuse: offset(std({ map: T.turfTex(), roughness: 1 }), -0.5),
    water: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.2 }),
    walls: std({ map: T.blockTex(), roughness: 0.9 }),
    far: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
    // the bar
    floor: offset(std({ map: barFloorTex(), roughness: 0.3, envMapIntensity: 0.8, color: 0xb9b4ac }), -2),          // (S4's second repair: the bar's own, cleaner floor map)
    inlay: offset(new THREE.MeshStandardMaterial({ color: 0xf1efe7, roughness: 0.5 }), -6),
    oak: std({ map: T.woodTex(), roughness: 0.55 }),
    vinyl: std({ roughness: 0.42, metalness: 0.0 }),
    cloth: std({ roughness: 0.95 }),
    paint: std({ roughness: 0.62, metalness: 0.05 }),
    // the ceiling (S4's second repair: matte and less lit by the sky's environment, so it sits below the lights)
    interior: std({ roughness: 0.95, envMapIntensity: 0.35 }),
    facade: std({ map: concreteMap, roughness: 0.82 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fa8b8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    doorLeaf: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.15, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide }),
    screen: new THREE.MeshStandardMaterial({ map: card, emissiveMap: card, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.3 }),
    signs: glowify(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.7 })),
    signsLit: new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.5 }),
    exitSign: new THREE.MeshBasicMaterial({ map: atlas, color: 0xffffff }),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }),
    mirror: clubGlass(),                                 // (the blacked-out front, 2026-12-29)
    darkStone: std({ map: atlas, color: 0x4a4653, roughness: 0.7 }),
    slab: std({ roughness: 0.16, metalness: 0.15, envMapIntensity: 0.9 }),      // the patio's polished black stone
    wordmark: new THREE.MeshStandardMaterial({ map: word, emissiveMap: word, emissive: 0xffb487, emissiveIntensity: 0.1, transparent: true, alphaTest: 0.05, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    blade: new THREE.MeshStandardMaterial({ map: blade.tex, emissiveMap: blade.tex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.5 }),
    plant: std({ roughness: 0.85, side: THREE.DoubleSide }),
    // (vv-look r3) the HD-and-Ultra greenery's leaf atlas (leaves.ts): clipped hedge faces, needle, photinia and olive
    // sprays; alpha-tested, both sides, a little glossy
    leaves: leafLight(std({ map: leafAtlasTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.72 })),
    // (Vega & Vinnie's patio, HD and Ultra) the bistro chairs' black perforated steel: alpha-tested holes, both sides
    mesh: std({ map: perforatedTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.35 }),
    flame: new THREE.MeshStandardMaterial({ color: 0x30140a, emissive: 0xff7a2a, emissiveIntensity: 0 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x2a2833, roughness: 0.4, metalness: 0.5, emissive: 0xffd9a8, emissiveIntensity: 0, vertexColors: true }),
    // (vv-look r3) the strip's storefront glass: glossy and metal-backed so it mirrors the sky by day; lit bays glow
    // warm after dark by their own baked glow (venue.ts), not one flat emissive for every pane
    window: std({ roughness: 0.07, metalness: 0.7, envMapIntensity: 1.25 }),
    glow: new THREE.PointsMaterial({ map: T.glowTex(), size: 2.4, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff0d8, opacity: 0 }),
    // Neutral-white spill on asphalt (2026-12-23: a flat cream one read as sand at night), under the amber lamp cores;
    // litGrain keeps the asphalt's own grain in it and holds its middle back.
    pool: litGrain(asphaltMap, { map: T.poolTex(), color: 0xeef1f6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),   // (the asphalt's own depth offset and no more, so their heights alone decide: with none the light went under the street from 7 m on; with the paint's -4 it came in front of a low sill (the Rovente) and of shoes. The paint under it writes no depth)
    blob: new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: T.blobTex(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }),
    dots: new THREE.MeshBasicMaterial({ color: 0xc3f23a, transparent: true, opacity: 0.7, depthWrite: false }),
    // the I-5's lamps: soft streaks (S4's repair; their brightness by mode is look.ts's)
    streamHead: new THREE.MeshBasicMaterial({ color: 0xfff4dc, alphaMap: streakTex(), transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    streamTail: new THREE.MeshBasicMaterial({ color: 0xff3020, alphaMap: streakTex(), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    standin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }),
    palmTrunk: Props.mats.bark(), palmCrown: Props.mats.frond(), foliage: Props.mats.foliage(), trunk: Props.mats.trunk(),
  };
  m.glass.envMapIntensity = 1.2;
  // three.js draws a double-sided transparent material in two passes (back faces, then front) unless told not to: one
  // pass is enough for thin glass, and it halves these meshes' calls
  m.glass.forceSinglePass = true; m.doorLeaf.forceSinglePass = true;
  return { ...m, bladeSign: blade };
}
export type BarMats = ReturnType<typeof makeBarMats>;

export function streetMats(m: BarMats): StreetMats {
  return { roads: m.asphalt, walk: m.concrete, markings: m.marking, tilt: m.tilt, glass: m.bldGlass, roofs: m.roofs, plain: m.plainWall, steel: m.steel, lampHeads: m.lampHead, chain: m.chain, wires: m.wire, rail: m.rail, landuse: m.landuse, water: m.water, walls: m.walls, far: m.far, farGlow: m.farGlow };
}

/** the night lighting (k = 0 day .. 1 full night); open = the bar is open. Closed, the bar is dark but the exit signs */
export function setBarNight(m: BarMats, k: number, open: boolean, shaded = false) {
  // the venue's own lights (S4's repair: the pergola up from 0.5, so the patio at night reads past the rail)
  GLOW.a.value.copy(WARM_A).multiplyScalar(open ? k * 0.78 : 0);
  GLOW.b.value.copy(WARM_B).multiplyScalar(k * 0.5);
  // (owner, 2026-12-23: the lot in neon) the asphalt after dark is the drive's own dark, wet asphalt, not the pale grey
  // the lot heads made of it: the coloured light is what lights it now (game/lotNeon.ts)
  m.asphalt.color.setRGB(1, 1, 1).lerp(NIGHT_ASPHALT, k);
  // the interior: 0.26 by day to 0.68 after dark. (VV pass 4) `shaded` is HD and Ultra, whose sun has a shadow map: once
  // the roof cast into it (venue.ts), the sun no longer lit the floor through the roof by day, and the room read darker
  // at noon than at midnight (the bar's fixtures are the same lights by day). There the room keeps its night level by
  // day, and the windows' daylight adds to it; Low has no shadow map (its sun lights the room as ever): 0.26 by day
  GLOW.c.value.copy(WARM_C).multiplyScalar(open ? (shaded ? 0.68 : 0.26 + k * 0.42) : 0);
  m.lampHead.emissiveIntensity = k * 5; m.farGlow.emissiveIntensity = k * 5;
  m.lamp.emissiveIntensity = open ? 2.2 + k * 2 : 0;
  m.screen.emissiveIntensity = open ? 0.75 + k * 0.25 : 0;
  m.screen.color.setScalar(open ? 1 : 0.04);
  m.signsLit.emissiveIntensity = open ? 0.35 + k * 0.5 : 0.02;
  m.neon.color.setScalar(open ? 1.3 + k * 1.2 : 0.05);
  // (Vega & Vinnie's cream script: the 2026-11-23 art review found its night glow lime under the HD grade; the emissive
  // is tinted warm (the cream's own warm cast, its green lowest) and a little lower, so after dark it reads cream)
  m.wordmark.emissiveIntensity = 0.08 + k * 0.42;
  m.blade.emissiveIntensity = 0.3 + k * 1.4;
  // the patio's heaters (Vega & Vinnie's): lit while open, a low glow by day and bright after dark; the page flickers
  // them about this base on HD and Ultra
  m.flame.emissiveIntensity = open ? 0.7 + k * 3.0 : 0; m.flame.userData.base = m.flame.emissiveIntensity;
  m.glow.opacity = k * 0.55;
  // The wall and street lamps also share this pool on the way to the door.
  m.pool.opacity = k * 0.5;
  // At noon both additive passes are entirely transparent.
  m.glow.visible = m.pool.visible = k > 0;
}

/** the patio chairs' perforated steel (HD and Ultra): a 4 x 4 grid of round holes per tile, white where it's metal (the
 *  vertex colour gives the black), clear in the holes */
function perforatedTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(8 + i * 16 + (j % 2) * 8, 8 + j * 16, 5.2, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }, { repeat: true });
}
