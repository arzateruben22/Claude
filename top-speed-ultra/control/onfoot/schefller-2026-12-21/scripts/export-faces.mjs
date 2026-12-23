// node export-faces.mjs <out.json>: the shared plan's faces (shell, R sign, the ballpark bays the walking page draws),
// layers 0 and 1, as [group, kind, colour, corners] for preview.py. No browser.
import { createRequire } from 'node:module';
import path from 'node:path';
import { writeFileSync } from 'node:fs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const { build } = createRequire(path.join(ROOT, 'package.json'))('esbuild');
const r = await build({ entryPoints: [path.join(ROOT, 'src/onfoot/schefller/plan.ts')], bundle: true, format: 'esm', write: false, platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
const out = [];
const sink = (g) => ({ quad: (k, h, v) => out.push([g, k, h, v]), tri: (k, h, v) => out.push([g, k, h, v]) });
for (const L of [0, 1]) { m.shell(sink('shell'), L); m.rSign(sink('sign'), L); m.ballpark(sink('park'), L, m.WALK_BAYS[0], m.WALK_BAYS[1]); }
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length, 'faces');
