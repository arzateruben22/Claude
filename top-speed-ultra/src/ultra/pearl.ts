// A single uniform and one cue per vehicle, never a timer per body panel.
// Retain the game's stock shut lines, dark carbon masks, clear coat and flakes.
import * as T from 'three';
import { carPaint, type Quality, type CarId } from '../preview/car';
import { patch } from '../preview/car-kit';

export const SWEEP_MS = 1200;
export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function pearlPhase(elapsed: number, motion: boolean) {
  return motion && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < SWEEP_MS ? elapsed / SWEEP_MS : -1;
}
function pearlPaint(id: CarId, quality: Quality, mirror: boolean, phase: T.IUniform<number>, reactive: boolean) {
  const basis = carPaint(0xffffff, quality, id, {
    metalness: .27, roughness: .36, clearcoat: 1, clearcoatRoughness: .07, flake: true,
  }, mirror);
  const material = basis.clone();
  material.onBeforeCompile = basis.onBeforeCompile;
  material.customProgramCacheKey = () => basis.customProgramCacheKey();
  material.name = 'aurora_wrap';
  material.userData.aurora = phase;
  // Slot our neutral-to-pearl multiplier BEFORE the donor shader's black and
  // shut-line masks. vOP/vON are untransformed panel coordinates in car space.
  patch(material, 'pearl-v1-' + (+reactive), sh => {
    sh.uniforms.auroraPhase = phase;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float auroraPhase;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dye = clamp(.47 + vOP.z*.137 + vOP.x*.12 + sin(vOP.z*2.4 + vOP.y*4.)*.14,0.,1.);
        float graze = 0.;
        ${reactive ? `graze = pow(1.-clamp(abs(dot(normalize(normalMatrix*vON),normalize(vViewPosition))),0.,1.),3.);
          dye = clamp(dye + graze*.23, 0., 1.);` : ''}
        vec3 pearl = mix(vec3(.058,.795,.495),vec3(.016,.47,.785),smoothstep(0.,.5,dye));
        pearl = mix(pearl,vec3(.493,.174,.844),smoothstep(.5,1.,dye));
        pearl = mix(pearl,vec3(.76,.91,.94),.2*graze);
        float streak = 1. - smoothstep(0.,.19,abs(vOP.y*.76 - mix(-.22,1.22,auroraPhase)));
        diffuseColor.rgb *= mix(pearl,vec3(.81,.95,.99),streak*.36);
      `);
  });
  return material;
}
const staticPaints = new Map<string,T.Material>();
// The paint each panel had before the pearl, for the showroom, where one stage goes through many colours.
const under = new WeakMap<T.Mesh, T.Material | T.Material[]>();
/** The panels back in their own paint, before another one is put on (preview/car.ts restyleCar only knows that paint). */
export function takePearlOff(car: T.Group) {
  for (const mesh of car.children as T.Mesh[]) {
    const paint = under.get(mesh);
    if (paint) { mesh.material = paint; under.delete(mesh); }
  }
}
export function applyPearl(car: T.Group, id: CarId, quality: Quality, reactive: boolean) {
  const phase = { value: -1 }, paints: T.Material[] = [];
  const moving=reactive && quality==='high';
  for (const mesh of car.children as T.Mesh[]) {
    if (!mesh.isMesh || (mesh.name !== 'paint' && mesh.name !== 'mirrorPaint')) continue;
    if (!under.has(mesh)) under.set(mesh, mesh.material);
    const key=id+'-'+quality+'-'+mesh.name;
    if (!moving && staticPaints.has(key)) mesh.material=staticPaints.get(key)!;
    else {
      mesh.material=pearlPaint(id,quality,mesh.name==='mirrorPaint',phase,moving);
      if(moving)paints.push(mesh.material);
      else staticPaints.set(key,mesh.material);
    }
  }
  return {
    frame(ms: number) { phase.value = pearlPhase(ms, moving); },
    dispose() { for (const p of paints) p.dispose(); },
  };
}
