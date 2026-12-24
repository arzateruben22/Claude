// node tools/figure-hands/bake.mjs [out folder] [step mm] [near triangles]: makes src/onfoot/blocky/hand-data.ts and decals/hand.webp from field.ts
import { build } from 'esbuild'; import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { mkdirSync, copyFileSync } from 'node:fs'; import { tmpdir } from 'node:os';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), out = path.resolve(process.argv[2] ?? path.join(tmpdir(), 'figure-hands')); mkdirSync(out, { recursive: true });
await build({ entryPoints: [path.join(here, 'bake.ts')], bundle: true, platform: 'node', format: 'esm', outfile: path.join(out, 'bake.out.mjs'), logLevel: 'error' });
execFileSync('node', [path.join(out, 'bake.out.mjs'), out, ...process.argv.slice(3)], { stdio: 'inherit' });
execFileSync('python3', ['-c', `from PIL import Image; import sys\nim=Image.frombytes('RGB',(512,512),open(sys.argv[1],'rb').read()).transpose(Image.FLIP_TOP_BOTTOM); im.save(sys.argv[2],quality=90,method=6)`, path.join(out, 'hand.rgb'), path.join(root, 'src/onfoot/blocky/decals/hand.webp')]);
copyFileSync(path.join(out, 'hand-data.ts'), path.join(root, 'src/onfoot/blocky/hand-data.ts'));
