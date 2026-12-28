// node tools/wheel-hands/cast.mjs: makes src/onfoot/blocky/wheel-cast-data.ts (where everybody else's bones lie on each rim) from cast.ts. About 11 minutes.
//   --check[=file.json]   changes nothing: how far each finished hand is from that person's own anatomy, and how it lies on the rim
import { build } from 'esbuild'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), file = path.join(root, 'src/onfoot/blocky/wheel-cast-data.ts'), check = process.argv.find((a) => a.startsWith('--check'));
if (!existsSync(file)) writeFileSync(file, `import type { WheelCast } from './cast-hands';\nexport const WHEEL_CAST = {} as WheelCast;\n`);
const load = async (name) => { const out = path.join(mkdtempSync(path.join(tmpdir(), 'wheel-hands-')), name + '.mjs'); await build({ entryPoints: [path.join(here, 'cast.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } }); return import(pathToFileURL(out).href); };
if (!check) await (await load('bake')).bakeCast(file);
await (await load('check')).checkCast(check?.split('=')[1]);   // (loaded again: it reads what was just written)
