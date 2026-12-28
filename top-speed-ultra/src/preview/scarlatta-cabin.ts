// The Rossini Scarlatta's cabin (pass 3, owner-refs/briefs/brief-scarlatta.md "COCKPIT" and the owner's interior
// picture): its own trim over the hypercar's cockpit shell, and the light its bronze mirrors.
//
// THE TRIM: cockpit.ts builds the parts and files them under the hypercar's material keys; scarlattaCabinMats() gives
// this car's material for each key: oxblood leather for the dash top, the door tops and the armrests, a brighter
// burgundy for the panels that run from the dash's ends into the doors and for the seats' bolsters, cream perforated
// leather for the seats' centres, brushed bronze for every trim line, vent surround, knob and buckle, a black
// headliner and pillars, and an amber ambient line. The carbon stays the cabin's dark twill.
//
// THE BRONZE BY DAY: polished metal has no colour of its own, it shows what it mirrors. In the game's cabin that is the
// sky's environment, the same for the whole scene: by day a bright dome over a bright ground, so every facet of the
// bronze mirrored the same pale light and it read as flat tan paint; by night a black dome, so it read as dull brown.
// A polished part in a real cabin mirrors the CABIN: the windscreen's bright band, the side windows, the dark
// headliner and pillars between them, the lap in shadow. So the bronze carries its own small environment, a picture
// of a cabin drawn in the car's frame (cabinEnv below: by day the glass bright, by night the glass dark and the
// amber lines and the displays lit), and its reflection lookup is turned into the car's frame (uCabinRot) so the
// windscreen stays ahead whichever way the car points. Each facet then mirrors something different, bright against
// dark, which is what reads as polished copper-gold. scarlattaCabinLight(day) swaps the two pictures and scales
// them; the game must call it from PlayerCar.setCabinLight when the car goes in (the previews do).
import * as THREE from 'three';
import { patch } from './car-kit';
import { once } from './car-tex';
import * as M from './car-mats';

type Quality = 'phone' | 'high';

// ------------------------------------------------------------------------------------------------ the cabin's light
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a soft box in azimuth (degrees from straight ahead, right +) and elevation (degrees): 1 inside, feathered by f
const box = (az: number, el: number, a0: number, a1: number, e0: number, e1: number, f: number) =>
  sm(a0 - f, a0 + f, az) * (1 - sm(a1 - f, a1 + f, az)) * sm(e0 - f, e0 + f, el) * (1 - sm(e1 - f, e1 + f, el));
type RGB = [number, number, number];
const add = (o: RGB, c: RGB, k: number) => { o[0] += c[0] * k; o[1] += c[1] * k; o[2] += c[2] * k; };

/** what a polished part in this cabin mirrors, toward (az, el) in the car's frame: linear light, 1 = a lit white card */
function cabinLight(az: number, el: number, night: boolean): RGB {
  const A = Math.abs(az), o: RGB = [0, 0, 0];
  // the trim itself: oxblood leather low down, black suede overhead, the cream seats behind
  const low = 1 - sm(-12, 6, el);
  add(o, [0.11, 0.022, 0.02], (night ? 0.12 : 1) * low);
  add(o, [0.02, 0.019, 0.018], (night ? 0.2 : 1) * (1 - low));
  add(o, [0.5, 0.42, 0.3], (night ? 0.05 : 0.5) * box(A, el, 128, 180, -40, 6, 9));
  if (!night) {
    // the windscreen: the sky, paler toward the horizon, the dash's dark edge under it; the sun's glint high in it
    const ws = box(A, el, -1, 52, 5, 34, 3);
    add(o, [3.0 + 2.2 * sm(34, 5, el), 3.4 + 2.0 * sm(34, 5, el), 4.3 + 1.2 * sm(34, 5, el)], ws);
    add(o, [38, 33, 24], Math.exp(-((az - 16) ** 2 + (el - 27) ** 2) / 18));
    // the side windows (the A-pillars between them and the windscreen stay dark), the quarter lights behind, the
    // glass roof's tinted panel, and the engine bay's window behind the seats
    add(o, [2.4, 2.7, 3.2], box(A, el, 64, 112, 4, 26, 3));
    add(o, [1.3, 1.45, 1.7], box(A, el, 122, 146, 8, 26, 3));
    add(o, [0.75, 0.82, 0.95], box(A, el, -1, 150, 56, 91, 6));
    add(o, [1.9, 1.9, 1.9], box(A, el, 156, 181, 12, 32, 4));
  } else {
    // night: the glass a deep blue, a few lamps going by in it
    add(o, [0.03, 0.045, 0.085], box(A, el, -1, 52, 5, 34, 3) + box(A, el, 64, 112, 4, 26, 3));
    for (const [a, e, k] of [[-31, 15, 5], [22, 19, 7], [84, 14, 4], [-93, 17, 3]]) add(o, [1.0, 0.72, 0.4], k * Math.exp(-((az - a) ** 2 + (el - e) ** 2) / 7));
    // the amber lines along the dash and the doors, the driver's display and the console's screen
    add(o, [1.7, 0.85, 0.26], box(A, el, -1, 150, -9, -5, 1.6));
    add(o, [0.9, 0.36, 0.28], Math.exp(-((az + 2) ** 2 / 300 + (el + 16) ** 2 / 60)));
    add(o, [0.6, 0.42, 0.3], Math.exp(-((az - 48) ** 2 / 160 + (el + 26) ** 2 / 90)));
    // and their glow on the seats and the headliner behind (what the wheel's flat faces mirror)
    add(o, [0.075, 0.04, 0.02], box(A, el, 110, 181, -20, 50, 14));
  }
  return o;
}
// the picture as an equirectangular map (three's own lookup: u = atan(z, x) / 2 pi + 0.5, v = asin(y) / pi + 0.5; the
// car's forward is -z)
function cabinEnv(night: boolean): THREE.DataTexture {
  return once('scarCabinEnv' + night, () => {
    const W = 256, H = 128, d = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI, lat = ((j + 0.5) / H - 0.5) * Math.PI;
      const x = Math.cos(lat) * Math.cos(phi), z = Math.cos(lat) * Math.sin(phi);
      const c = cabinLight(Math.atan2(x, -z) * 180 / Math.PI, lat * 180 / Math.PI, night), o = (j * W + i) * 4;
      d[o] = h(c[0]); d[o + 1] = h(c[1]); d[o + 2] = h(c[2]); d[o + 3] = h(1);
    }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping);
    t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.name = 'scar-cabin-' + (night ? 'night' : 'day'); t.needsUpdate = true;
    return t;
  });
}

// the materials that mirror the cabin: m, its reflection's strength by day and by night, its glow by day and by night
interface Lit { m: THREE.MeshStandardMaterial; day: number; night: number; eDay: number; eNight: number }
const lit: Lit[] = [];
let dayNow = 1;
// world to car, for the lookup: set per draw from the mesh's cockpit (the identity outside one: the studio page)
const uCabinRot = { value: new THREE.Matrix3() };
const roots = new WeakMap<THREE.Object3D, THREE.Object3D | null>();
const CHUNK = THREE.ShaderChunk.envmap_physical_pars_fragment;
const N0 = 'inverseTransformDirection( normal, viewMatrix )', R0 = 'inverseTransformDirection( reflectVec, viewMatrix )';
const canTurn = CHUNK.includes(N0) && CHUNK.includes(R0);
/** m mirrors the cabin's light (see the header). day/night: its strength; eDay/eNight: its own glow */
export function cabinLit<T extends THREE.MeshStandardMaterial>(m: T, o: { day?: number; night?: number; eDay?: number; eNight?: number } = {}): T {
  if (lit.some((l) => l.m === m)) return m;
  lit.push({ m, day: o.day ?? 1, night: o.night ?? 1, eDay: o.eDay ?? m.emissiveIntensity, eNight: o.eNight ?? m.emissiveIntensity });
  // (if a later three words the chunk differently the picture is still used, fixed to the world's axes)
  if (canTurn) {
    patch(m, 'cabinRot', (sh) => {
      sh.uniforms.uCabinRot = uCabinRot;
      sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', 'uniform mat3 uCabinRot;\n' + CHUNK.split(N0).join('uCabinRot * ' + N0).split(R0).join('uCabinRot * ' + R0));
    });
    // (three calls a material's onBeforeRender before each draw, after the mesh's own; its types leave it out)
    (m as unknown as { onBeforeRender: (r: unknown, s: unknown, c: unknown, g: unknown, obj: THREE.Object3D) => void }).onBeforeRender = (_r, _s, _c, _g, obj) => {
      let root = roots.get(obj);
      if (root === undefined) { let p: THREE.Object3D | null = obj; while (p && p.name !== 'cockpit') p = p.parent; root = p; roots.set(obj, root); }
      if (root) uCabinRot.value.setFromMatrix4(root.matrixWorld).transpose(); else uCabinRot.value.identity();
    };
  }
  apply(lit[lit.length - 1]);
  return m;
}
function apply(l: Lit) {
  const night = dayNow < 0.35, k = night ? 1 - dayNow / 0.35 * 0.4 : 0.55 + 0.45 * sm(0.35, 1, dayNow);
  const env = cabinEnv(night);
  if (l.m.envMap !== env) { l.m.envMap = env; l.m.needsUpdate = true; }
  l.m.envMapIntensity = (night ? l.night : l.day) * k;
  l.m.emissiveIntensity = night ? l.eNight : l.eDay;
}
// the leather at night: a little of its own colour as light, the amber lines' and the displays' glow on it (the game
// lights no cabin at night: without it the red rim and the seats went black round the lit bronze)
const glows: { m: THREE.MeshStandardMaterial; e: number }[] = [];
export function cabinGlow<T extends THREE.Material>(m0: T, e = 0.04): T {
  const m = m0 as unknown as THREE.MeshStandardMaterial;
  if (!glows.some((g) => g.m === m)) { m.emissive.copy(m.color); glows.push({ m, e }); m.emissiveIntensity = e * (1 - sm(0.1, 0.45, dayNow)); }
  return m0;
}
/** the cabin's light for the hour: day 1 = full daylight, 0 = night (PlayerCar.setCabinLight's own scale) */
export function scarlattaCabinLight(day: number) {
  dayNow = Math.min(1, Math.max(0, day));
  for (const l of lit) apply(l);
  for (const g of glows) g.m.emissiveIntensity = g.e * (1 - sm(0.1, 0.45, dayNow));
}
/** for a page with its own light (the studio close-up): the materials mirror the scene's environment again */
export function scarlattaCabinOff() {
  for (const l of lit) { l.m.envMap = null; l.m.needsUpdate = true; }
  lit.length = 0;
}

// ------------------------------------------------------------------------------------------------ the bronze
// (the car graphics pass, 2026-12-07) THE BRONZE ON RETRO: the Retro style draws polished metal (metalness over 0.8,
// roughness under 0.25) as chrome, a band of the sky and the ground added to its light, and its hard specular spot,
// both uncoloured (render/style.ts RETRO_CHROME, RETRO_SPEC): right for chrome, wrong for bronze, whose reflections
// take the metal's own colour. So the wheel's castings and bezel and the blade read cream-white from the seat on Retro
// Low (sRGB about 239 227 222) where Ultra's read bronze. The Retro (toon) twin carries this hook and takes its light
// through the bronze's colour, as a metal's reflection is (its F0); Ultra's material compiles without it (STANDARD).
function retroBronze<T extends THREE.Material>(m: T): T {
  patch(m, 'retroBronze', (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#ifndef STANDARD\noutgoingLight *= diffuseColor.rgb;\n#endif\n#include <opaque_fragment>');
  });
  return m;
}
/** polished bronze: the wheel's castings and bezel, the paddles */
export function polishedBronze(): THREE.MeshPhysicalMaterial {
  return once('scarBronzeP', () => retroBronze(cabinLit(new THREE.MeshPhysicalMaterial({
    color: 0xd9a066, metalness: 1, roughness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.06, emissive: 0x7a4a22, emissiveIntensity: 0.05, name: 'bronze',
  }), { day: 1, night: 1, eDay: 0.05, eNight: 0.05 })));
}
/** the blade emblem's brighter bronze */
export function bladeBronze(): THREE.MeshPhysicalMaterial {
  return once('scarBronzeB', () => retroBronze(cabinLit(new THREE.MeshPhysicalMaterial({
    color: 0xf0bd84, metalness: 1, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xd08a4a, emissiveIntensity: 0.22, name: 'bronze-blade',
  }), { day: 1.1, night: 1.1, eDay: 0.22, eNight: 0.3 })));
}
/** satin bronze: the paddles' faces, inside their polished bevels (lit a little: they stand in the rim's shadow) */
export function satinBronze(): THREE.MeshPhysicalMaterial {
  return once('scarBronzeT', () => cabinLit(new THREE.MeshPhysicalMaterial({
    color: 0xd6a070, metalness: 1, roughness: 0.36, emissive: 0x8a5a2c, emissiveIntensity: 0.14, name: 'bronze-satin',
  }), { day: 1.25, night: 1.2, eDay: 0.14, eNight: 0.14 }));
}
/** brushed bronze: the cabin's trim lines, vent surrounds, knobs and buckles */
export function brushedBronze(q: Quality): THREE.MeshPhysicalMaterial {
  return once('scarBronzeS' + q, () => {
    const m = M.brushed(q, 0xcf9a62, { key: 'scarBronze', rough: 0.62, aniso: 0.7 }) as THREE.MeshPhysicalMaterial;
    m.emissive.set(0x6a3f1c);
    return cabinLit(m, { day: 1.15, night: 1.1, eDay: 0.04, eNight: 0.05 });
  });
}

// ------------------------------------------------------------------------------------------------ the trim
/** the Scarlatta's materials for the hypercar cockpit's keys */
export function scarlattaCabinMats(q: Quality): Record<string, THREE.Material> {
  return once('scarCabinMats' + q, () => {
    const both = <T extends THREE.Material>(m: T) => { m.side = THREE.DoubleSide; return m; };
    // oxblood leather: the dash top and its hood, the door tops, the lip, the armrests (the hypercar's black suede)
    const ox = cabinGlow(both(M.leather(q, 0x4c0a12, { tile: 0.11, sheen: 0.5 })));
    // burgundy leather: the panels from the dash's ends into the doors, the seats' bolsters (the hypercar's white)
    const burg = cabinGlow(both(M.leather(q, 0x6e0f1b, { tile: 0.12, sheen: 0.5 })));
    // the seats' shells and fronts, a shade under the bolsters; their centres cream and perforated
    const seat = cabinGlow(both(M.leather(q, 0x5c0c16, { tile: 0.12, sheen: 0.45 })));
    const cream = cabinGlow(both(M.leather(q, 0xd6c6a6, { perforated: true, tile: 0.09, sheen: 0.4 })), 0.02);
    // the amber ambient line (the hypercar's, in this car's colour: added light, a soft glow round a bright core)
    const amb = M.led(0xffc070, 0xe8821e, q, 0x8a3c08).clone();
    amb.emissiveIntensity = q === 'high' ? 1.25 : 0.9; amb.side = THREE.DoubleSide; amb.color.set(0x000000); amb.transparent = true; amb.blending = THREE.AdditiveBlending;
    // (the offset: fixed, as cockpit.ts says)
    amb.depthWrite = false; amb.fog = false; amb.polygonOffset = true; amb.polygonOffsetFactor = 0; amb.polygonOffsetUnits = -8;
    // the headliner, the pillars and the visors: black suede with little of the nap's sheen (at the A-pillar's grazing
    // angle the full sheen lit it khaki by day)
    const head = both(M.alcantara(q, 0x131314, 0.08)) as THREE.MeshPhysicalMaterial; head.sheen = 0.3;
    // (the cockpit interiors pass, 2026-12-07) the corner shrouds at the windscreen's foot (cockpit.ts cornerShroud): the
    // dash top's oxblood as a suede, with a fifth of the nap's sheen. In the headliner's near-black (Sunday's pass B) the
    // panel's outline, where it dips under the dash top, stood against the oxblood as a torn black shape; in the dash
    // top's own leather its sheen drew the folds. A matte panel in the dash's colour does neither
    const shroud = cabinGlow(both(M.alcantara(q, 0x4c0a12, 0.08))) as THREE.MeshPhysicalMaterial; shroud.sheen = 0.2;
    return { alc: ox, dashTop: ox, white: burg, tan: seat, tanPerf: cream, alu: brushedBronze(q), amb, head, shroud };
  });
}
