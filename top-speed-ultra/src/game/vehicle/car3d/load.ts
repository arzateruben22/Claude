// One tier of the GLB car, from bytes to a bound model, checked against its budget. Reached only through a dynamic
// import (Car3d.ts), with gltf.ts and model.ts: together the lazy chunk.
import { carById } from '../../cars';
import { CAR3D_BUDGET, CAR3D_SLACK } from './budget';
import type { Car3dTier } from './budget';
import { car3dBytes, yieldTask } from './assets';
import type { BytesLog, Car3dLod } from './assets';
import { parseGlb } from './gltf';
import type { ParseLog } from './gltf';
import { bindCar3d } from './model';
import type { Car3dModel } from './model';

export interface LoadLog { tier: Car3dTier; file: string; fileKB: number; bytes: BytesLog; parseMs: number; bindMs: number; totalMs: number }

export async function loadCar3d(lod: Car3dLod, log: { last: LoadLog | null }): Promise<Car3dModel> {
  const t0 = performance.now(), B = CAR3D_BUDGET[lod.tier];
  const bl: BytesLog = { ms: 0, slices: 0, sliceMaxMs: 0, from: 'inline' };
  const bytes = await car3dBytes(lod, bl);
  if (bytes.byteLength > B.fileKB * 1024) throw new Error(`${lod.file} is ${(bytes.byteLength / 1024).toFixed(0)} KB, over tier ${lod.tier}'s ${B.fileKB} KB`);
  await yieldTask();
  const pl: ParseLog = { parseMs: 0, textures: [] };
  const gltf = await parseGlb(bytes, B.texture, pl);
  await yieldTask();
  const t1 = performance.now();
  const model = bindCar3d(gltf, lod.tier, pl.textures);
  try {
    const s = model.stats, over: string[] = [];
    if (s.tris > B.tris * CAR3D_SLACK) over.push(`${s.tris} triangles (${B.tris})`);
    if (s.calls > B.calls * CAR3D_SLACK) over.push(`${s.calls} draw calls (${B.calls})`);
    if (s.gpuMB > B.gpuMB) over.push(`${s.gpuMB} MB on the GPU (${B.gpuMB})`);
    if (s.textures.length > B.textures) over.push(`${s.textures.length} textures (${B.textures})`);
    if (s.textures.some((t) => Math.max(t.w, t.h) > B.texture)) over.push(`a texture over ${B.texture} px`);
    if (over.length) throw new Error(`${lod.file} is over tier ${lod.tier}'s budget: ${over.join(', ')}`);
    // the asset's own collision box against the physics' (cars.ts halfL, halfW): the car the physics moves is the car drawn
    const c = carById('oc-hyper'), L = 2 * (c.halfL ?? 0), W = 2 * (c.halfW ?? 0);
    if (model.box && (Math.abs(model.box.length - L) > 0.02 || Math.abs(model.box.width - W) > 0.02)) throw new Error(`the asset's collision box is ${model.box.length} x ${model.box.width} m, the physics' is ${L} x ${W} m`);
  } catch (e) { model.dispose(); throw e; }
  log.last = { tier: lod.tier, file: lod.file, fileKB: Math.round(bytes.byteLength / 1024), bytes: bl, parseMs: Math.round(pl.parseMs), bindMs: Math.round(performance.now() - t1), totalMs: Math.round(performance.now() - t0) };
  return model;
}
