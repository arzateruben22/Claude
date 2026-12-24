// node tools/wheel-hands/bake.mjs: makes src/onfoot/blocky/wheel-hand-data.ts (Luna's and Chad's hands at the wheel) from bake.ts. About a minute
import { build } from 'esbuild'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), out = path.join(mkdtempSync(path.join(tmpdir(), 'wheel-hands-')), 'bake.mjs');
await build({ entryPoints: [path.join(here, 'bake.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
await (await import(pathToFileURL(out).href)).bake(path.join(root, 'src/onfoot/blocky/wheel-hand-data.ts'));
