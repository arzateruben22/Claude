// Phase 5: gltfpack each exported tier and write the game's manifest. (2026-11-30)
//
//   node control/hypercar/phase5/scripts/pack.mjs <export_dir> <out_dir>
//
// <export_dir>/tier<N>/oc-hyper.gltf (export_glb.py) -> <out_dir>/oc-hyper-lod<N>.glb + <out_dir>/manifest.json.
// To put the car in the game's build, <out_dir> is public/car3d (or copy its files there): `npm run build` then
// inlines them into the single-file page (scripts/single-file.mjs).
//
// gltfpack (npm, free), with:
//   -cc   meshopt compression, the higher ratio (EXT_meshopt_compression; the game decodes with three's MeshoptDecoder)
//   -kn   keep named nodes: the game finds the wheels, lamps and anchors by name
//   -km   keep named materials: the game finds the painted skin and the glass by material name
//   -ke   keep extras: steers, radius_m, collision_box
//   -vp 14 -vt 12 -vn 8   quantization (14 bits over 4.72 m is 0.3 mm)
// No -si: the LODs are made in Blender, where the hidden layers are removed first. No -tc: KTX2 would need the Basis
// transcoder inlined in the page; the textures stay PNG/JPEG and are held to the tier's size by the export.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [src, out] = process.argv.slice(2).map((p) => path.resolve(p));
if (!src || !out) { console.error('usage: pack.mjs <export_dir> <out_dir>'); process.exit(2); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const bin = path.join(root, 'node_modules', '.bin', 'gltfpack');
const FILE_KB = { 0: 3072, 1: 1228, 2: 768 };                    // src/game/vehicle/car3d/budget.ts
mkdirSync(out, { recursive: true });
const lods = [];
for (const tier of [0, 1, 2]) {
  const gltf = path.join(src, `tier${tier}`, 'oc-hyper.gltf');
  if (!existsSync(gltf)) continue;
  const file = `oc-hyper-lod${tier}.glb`, dst = path.join(out, file);
  execFileSync(bin, ['-i', gltf, '-o', dst, '-cc', '-kn', '-km', '-ke', '-vp', '14', '-vt', '12', '-vn', '8'], { stdio: 'inherit' });
  const bytes = statSync(dst).size, info = JSON.parse(readFileSync(path.join(src, `tier${tier}`, 'export.json'), 'utf8'));
  const sha256 = createHash('sha256').update(readFileSync(dst)).digest('hex');
  lods.push({ tier, file, bytes, tris: info.tris, sha256 });
  console.log(`tier ${tier}: ${file} ${(bytes / 1024).toFixed(0)} KB (line ${FILE_KB[tier]} KB)${bytes > FILE_KB[tier] * 1024 ? '  OVER' : ''}, ${info.tris} tris`);
}
if (!lods.length) { console.error(`no tier<N>/oc-hyper.gltf under ${src}`); process.exit(1); }
writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ v: 1, car: 'oc-hyper', built: new Date().toISOString().slice(0, 10), source: 'control/hypercar/phase4/OC_Hypercar_P4.blend', lods }, null, 1) + '\n');
console.log(`manifest: ${path.join(out, 'manifest.json')}`);
process.exit(lods.some((l) => l.bytes > FILE_KB[l.tier] * 1024) ? 1 : 0);
