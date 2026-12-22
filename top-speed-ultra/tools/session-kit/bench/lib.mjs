import { build } from '/home/user/Claude/top-speed-ultra/node_modules/esbuild/lib/main.js';
import { writeFileSync } from 'node:fs';
export async function load(entry, name) {
  const b = await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.webp': 'dataurl', '.png': 'dataurl', '.jpg':'dataurl' }, define: {'import.meta.env':'{}'}, logLevel: 'error' });
  const f = `/tmp/claude-0/s/578810119474/scratchpad/schefin/${name}.gen.mjs`; writeFileSync(f, b.outputFiles[0].text); return import(f + '?' + Date.now());
}
