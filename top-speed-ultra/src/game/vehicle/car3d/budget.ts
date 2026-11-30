// The GLB car's budget and its flag (PROJECT_OC_HYPERCAR.md section 13 has the measurements behind every number).
//
// The OC Hypercar can be drawn from a GLB asset (the Blender model in control/hypercar) instead of the code-built car
// (src/preview/car-body.ts, cockpit.ts). The code-built car is the default and the fallback: the GLB is used only when
// the flag is on, the build carries the asset, and the asset fits the tier's budget below. Anything else (no asset, a
// decode error, WebAssembly blocked, an over-budget file, a lost context) leaves or puts back the code-built car.
//
// Three tiers, one GLB each, picked from the chosen graphics preset and the device (never from the governor's live
// step, so a tier never changes mid-drive):
//   tier 0  "Ultra"  a desktop on Ultra or High
//   tier 1  "HD"     a phone on Ultra or High (render/budget.ts caps those), a desktop on Medium
//   tier 2  "Low"    Retro Low, and standard Low on anything
// Measured on a phone (393 x 852 @3, tests/gpu-mem-car.mjs, 2026-11-30): the code-built hypercar is 281k triangles,
// 114 draw calls, 16.3 MB of geometry and 56.6 MB of textures on Ultra (the page at 318 MB of the 350 MB budget), and
// 159k triangles, 113 calls, 10.4 MB + 14.5 MB on Retro Low. Every tier below is under the code-built car it replaces.
import type { Settings } from '../../settings';
import { retroOn } from '../../settings';
import type { DeviceClass } from '../../render/budget';

export type Car3dTier = 0 | 1 | 2;
export interface Car3dBudget {
  tris: number;        // triangles, the whole car (body, glass, wheels, cockpit, lamps)
  calls: number;       // draw calls (meshes x materials)
  fileKB: number;      // the .glb, meshopt-compressed (it is inlined into the single-file page as base64: x 1.33)
  gpuMB: number;       // geometry + textures as the GPU holds them (RGBA8 with mips, the model tests/gpu-mem.mjs counts)
  texture: number;     // the longest texture edge; a larger image in the file is scaled down at decode
  textures: number;    // how many textures the file may carry
}
export const CAR3D_BUDGET: Record<Car3dTier, Car3dBudget> = {
  0: { tris: 110_000, calls: 70, fileKB: 3072, gpuMB: 64, texture: 2048, textures: 8 },
  1: { tris: 60_000, calls: 55, fileKB: 1228, gpuMB: 16, texture: 1024, textures: 6 },
  2: { tris: 42_000, calls: 55, fileKB: 768, gpuMB: 5, texture: 512, textures: 3 },
};
// a file may run this far over its triangle or draw-call line before it is refused (the memory lines are hard)
export const CAR3D_SLACK = 1.15;
// the whole single-file page stays under this with the tiers it inlines (the artifact host's limit is 16 MB; the page
// is 6.0 MB without the car): scripts/single-file.mjs refuses a build over it. By default it inlines tiers 1 and 2
// only (VITE_CAR3D_TIERS): a phone never wants tier 0, and base64 makes every inlined byte 1.33 on the wire. A build
// without a tier gives the next one down (a desktop on Ultra then wears tier 1).
export const PAGE_MAX_KB = 12_288;

export function car3dTier(s: Pick<Settings, 'quality' | 'style'>, dev: DeviceClass): Car3dTier {
  if (retroOn(s) || s.quality === 'low') return 2;
  if (dev.phone || s.quality === 'medium') return 1;
  return 0;
}

// The flag. Off unless asked for: `?car3d=1` on the address (or `?car3d=0` to force it off), else the device's saved
// choice (localStorage tsu.car3d = '1' or '0'; Game.setCar3d writes it), else the build's own default. A build without
// the asset ignores it.
// The build's default is off. VITE_CAR3D_DEFAULT=1 at build time makes a page whose flag starts on: a test link for the
// owner's phone, where the artifact viewer gives no way to put ?car3d=1 on the game's own address (the page that
// carries public/car3d, never the main link: PROJECT_OC_DECISIONS.md, 2026-11-30).
const KEY = 'tsu.car3d';
const DEFAULT_ON = (() => { try { return String((import.meta.env as unknown as Record<string, unknown>).VITE_CAR3D_DEFAULT ?? '').trim() === '1'; } catch { return false; } })();
export function car3dFlag(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('car3d');
    if (q === '1' || q === '0') return q === '1';
  } catch { /* no query */ }
  try { const v = localStorage.getItem(KEY); return v === '1' || (v !== '0' && DEFAULT_ON); } catch { return DEFAULT_ON; }
}
export function saveCar3dFlag(on: boolean) { try { if (on) localStorage.setItem(KEY, '1'); else if (DEFAULT_ON) localStorage.setItem(KEY, '0'); else localStorage.removeItem(KEY); } catch { /* storage off */ } }
